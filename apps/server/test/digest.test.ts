import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WORLD, fedBy } from '@ais/world';
import { createServer, type ServerContext } from '../src/app';
import type { WorldRow } from '../src/db';
import {
  applySavedWorld, createRuntime, digestOf, digestOfParts, hotState, journalDigest, journalTotal, liveJournalHash,
  partsToState, prepareSave, stateDigest, stateParts, stepRuntime, type SimState, type WorldRuntime,
} from '../src/sim';

/**
 * The digest of a world, and the pieces it is computed from.
 *
 * The digest covers the whole state, and the whole state of a deep world is tens
 * of megabytes — but it is no longer one string, and no longer one hash. The
 * journal (42.3 MB of the 46.6 MB at tick 69 504, measured) is append-only and
 * lives in its own table, so its digest is carried forward entry by entry
 * (`journalDigest`) and only the hot state is walked on every save. Three things
 * are held here: the digest is a function of the whole state and of nothing else;
 * it is the same value whether the save that wrote it or the boot that read it
 * computed it; and a poll of the world never computes it from the live state.
 */

const OWNER = 'owner@example.com';
const PASSWORD = 'a-longer-secret-9137';

let server: ServerContext;
let dir: string;
let cookie: string;
let rt: WorldRuntime;

/**
 * The same digest, computed from the pieces a save has in hand: the hot JSON it
 * wrote and the hash of the entries it appended. It is the definition of "the
 * digest of what was written", and `stateDigest` must agree with it.
 */
function writtenDigest(row: WorldRow, sim: SimState, eventCount: number): string {
  return digestOf(row, JSON.stringify(hotState(sim)), journalDigest('', sim.journal ?? []), eventCount);
}

function safeParse(text: string): unknown {
  try { return JSON.parse(text); } catch { return null; }
}

function rowOf(seed: number, tick: number): WorldRow {
  return { id: 'society', name: 'society', seed, tick, speed: 1, paused: false, sim_state: '{}' } as unknown as WorldRow;
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'ais-digest-'));
  server = await createServer({
    dbFile: join(dir, 'world.db'),
    appSecret: 'test-secret-value-0123456789',
    seedFile: join(dir, 'no-seed-file.json'),
    logger: false,
  });
  const login = await server.app.inject({
    method: 'POST', url: '/api/auth/login', payload: { email: OWNER, password: 'default' },
  });
  cookie = login.cookies.find((c) => c.name === 'ais_session')?.value ?? '';
  const changed = await server.app.inject({
    method: 'POST', url: '/api/auth/password', cookies: { ais_session: cookie },
    payload: { currentPassword: 'default', newPassword: PASSWORD },
  });
  expect(changed.statusCode).toBe(200);
  rt = server.runtimes.get('society')!;
  expect(rt).toBeTruthy();
});

afterAll(async () => {
  await server.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('the digest is a function of the whole state, computed in pieces', () => {
  it('hashes a real world to the value its pieces give', () => {
    for (const tick of [rt.row.tick, rt.row.tick + 1234.5678]) {
      const row = { ...rt.row, tick };
      expect(stateDigest(row, rt.sim, 7)).toBe(writtenDigest(row, rt.sim, 7));
      // The hot row is a state without its journal, and it hashes as one.
      expect(stateDigest(row, JSON.stringify(hotState(rt.sim)), 7)).toBe(
        digestOf(row, JSON.stringify(hotState(rt.sim)), journalDigest('', []), 7),
      );
    }
  });

  it('carries the journal forward entry by entry: append in pieces or all at once, same hash', () => {
    // A journal shaped like the world's own (a decision, its intention, an
    // outcome), not read from the runtime: the property belongs to the function.
    const all = [
      { kind: 'decision', at: 960.5, body: 'b1', action: { kind: 'walk', x: 12, y: 7 } },
      { kind: 'intention', at: 961, body: 'b1', text: 'go to the water', source: 'llm' },
      { kind: 'outcome', at: 961, body: 'b1', reward: -0.25, note: 'the bank was steeper than it looked' },
      { kind: 'decision', at: 962, body: 'b2', action: { kind: 'rest', x: 12, y: 7 } },
      { kind: 'outcome', at: 963, body: 'b2', reward: 0.5, note: 'slept under the tree' },
    ];
    expect(all.length).toBeGreaterThan(2);
    const cut = Math.floor(all.length / 2);
    let carried = '';
    for (const entry of all.slice(0, cut)) carried = journalDigest(carried, [entry]);
    expect(journalDigest(carried, all.slice(cut))).toBe(journalDigest('', all));
    // An entry that changes changes the hash, and the order is the world's.
    const [a, b] = all;
    expect(journalDigest('', [a, b])).not.toBe(journalDigest('', [b, a]));
  });

  it('follows JSON in the awkward corners: holes, escapes, non-finite numbers, signs', () => {
    const row = rowOf(42, 960.5);
    const awkward = {
      hole: undefined,
      nothing: null,
      nan: Number.NaN,
      inf: Number.POSITIVE_INFINITY,
      negativeZero: -0,
      tiny: 1e-7,
      big: 1e21,
      quoted: 'a"b\\c\nd\te\u00e9\u001f',
      list: [1, undefined, Number.NaN, 'x', null, { inner: [true, false] }],
      emptyList: [] as unknown[],
      emptyObject: {},
      nested: { a: { b: { c: [0, -1, 2.5] } } },
    } as unknown as SimState;
    expect(stateDigest(row, awkward, 0)).toBe(writtenDigest(row, awkward, 0));
  });

  it('hashes a state written as parts to the same digest as the one document', () => {
    // Session 182: the hot state is stored one member at a time (`world_parts`),
    // and the digest is still the hash of the same document — byte for byte.
    const row = rowOf(42, 960.5);
    const journal = journalDigest('', rt.sim.journal ?? []);
    expect(digestOfParts(row, stateParts(rt.sim), journal, 3))
      .toBe(digestOf(row, JSON.stringify(hotState(rt.sim)), journal, 3));

    const awkward = {
      hole: undefined,
      nothing: null,
      nan: Number.NaN,
      inf: Number.POSITIVE_INFINITY,
      quoted: 'a"b\\c\nd\te\u00e9\u001f',
      list: [1, undefined, Number.NaN, 'x', null, { inner: [true, false] }],
      emptyList: [] as unknown[],
    } as unknown as SimState;
    expect(digestOfParts(row, stateParts(awkward), '', 0)).toBe(stateDigest(row, awkward, 0));
    // And put back together the parts are the same document, key for key.
    expect(JSON.stringify(partsToState(stateParts(awkward)))).toBe(JSON.stringify(hotState(awkward)));
  });

  it('is a function of the chronicle too, and of nothing that is not the state', () => {
    const row = rowOf(42, 960.5);
    const one = stateDigest(row, rt.sim, 1);
    expect(stateDigest(row, rt.sim, 2)).not.toBe(one);
    expect(stateDigest({ ...row, tick: row.tick + 1 }, rt.sim, 1)).not.toBe(one);
    expect(stateDigest({ ...row, seed: row.seed + 1 }, rt.sim, 1)).not.toBe(one);
    expect(one).toMatch(/^[0-9a-f]{16}$/);
  });
});

describe('a poll reads the digest of what the world wrote', () => {
  it('never builds the state as one string to answer', async () => {
    const seen: unknown[] = [];
    const real = JSON.stringify;
    (JSON as unknown as { stringify: typeof JSON.stringify }).stringify = (value: unknown, ...rest: unknown[]) => {
      if (value && typeof value === 'object' && (value as { digestProbe?: boolean }).digestProbe) seen.push(value);
      return (real as (...a: unknown[]) => string)(value, ...rest);
    };
    (rt.sim as unknown as { digestProbe?: boolean }).digestProbe = true;
    try {
      const state = await server.app.inject({ method: 'GET', url: '/api/world/state', cookies: { ais_session: cookie } });
      expect(state.statusCode).toBe(200);
      const status = await server.app.inject({ method: 'GET', url: '/api/status' });
      expect(status.statusCode).toBe(200);
      // The probe is on the state itself: a stringify of the state would see it.
      expect(seen).toHaveLength(0);
    } finally {
      delete (rt.sim as unknown as { digestProbe?: boolean }).digestProbe;
      (JSON as unknown as { stringify: typeof JSON.stringify }).stringify = real;
    }
  });

  it('answers with the digest of the last write, and moves when the world moves', async () => {
    const before = await server.app.inject({ method: 'GET', url: '/api/world/state', cookies: { ais_session: cookie } });
    const first = (before.json() as { digest: string }).digest;
    expect(first).toBe(rt.digest);
    expect(first).toMatch(/^[0-9a-f]{16}$/);

    // A change that is only in memory is not a change of what was written.
    rt.sim.wetRun += 1;
    const same = await server.app.inject({ method: 'GET', url: '/api/world/state', cookies: { ais_session: cookie } });
    expect((same.json() as { digest: string }).digest).toBe(first);

    // The write is what the digest follows, and it follows it to the character.
    const count = server.store.countEvents(rt.row.id);
    applySavedWorld(server.store, rt);
    const written = digestOf(rt.row, JSON.stringify(hotState(rt.sim)), liveJournalHash(rt), count);
    expect(rt.digest).toBe(written);
    // And what is on disk is the hot state split into its parts: the journal is
    // a table, not a member (its part is the empty list), and the single
    // document the old layout wrote is emptied.
    const row = server.store.getWorld(rt.row.id)!;
    const parts = server.store.readWorldParts(rt.row.id);
    expect(row.sim_state).toBe('');
    expect(safeParse(parts.find((p) => p.part === 'journal')!.json)).toEqual([]);
    // The table is the whole journal; the runtime holds its window (`journalTotal`
    // counts the rows plus what this runtime has produced since it was opened).
    expect(server.store.countJournal(rt.row.id)).toBe(journalTotal(rt));
    const after = await server.app.inject({ method: 'GET', url: '/api/world/state', cookies: { ais_session: cookie } });
    const second = (after.json() as { digest: string }).digest;
    expect(second).toMatch(/^[0-9a-f]{16}$/);
    expect(second).toBe(written);
    expect(second).not.toBe(first);

    // A runtime opened from that row reads the same state and the same journal
    // back: the boot recomputes the digest the save wrote, to the character. It
    // holds the journal's *tail* and hashes the whole table it folded in pages,
    // so the digest does not depend on how much of the history is in memory.
    const reopened = createRuntime(server.store.getWorld(rt.row.id)!, server.store);
    expect(reopened.sim.journal.map((e) => e.tick)).toEqual(rt.sim.journal.map((e) => e.tick));
    expect(reopened.journalSaved).toBe(server.store.countJournal(rt.row.id));
    expect(liveJournalHash(reopened)).toBe(reopened.journalHash);
    expect(stateDigest(reopened.row, reopened.sim, count, reopened.journalHash)).toBe(second);
  });
});

describe('a snapshot is not a rewrite of the state', () => {
  it('comes back to the same bytes, so the digest of a world and of its own save agree', () => {
    // The digest is the hash of the JSON a save writes. A reload that rebuilt a
    // record in another key order would hash the same world differently — which
    // is what two suites caught in session 101, on a bond whose clock the
    // runtime had appended at the end and the normaliser rebuilt in the middle.
    const built = createRuntime(rowOf(1234, 0));
    const end = WORLD.MINUTES_PER_DAY;
    while (built.row.tick < end) stepRuntime(built);
    const [eater, giver] = built.sim.bodies;
    expect(fedBy(eater, giver.id, 300, built.row.tick)).toBe(true);
    const before = JSON.stringify(hotState(built.sim));
    const back = createRuntime(prepareSave(built));
    expect(JSON.stringify(hotState(back.sim))).toBe(before);
    expect(stateDigest(back.row, back.sim, 0)).toBe(stateDigest(built.row, built.sim, 0));
  }, 300_000);
});
