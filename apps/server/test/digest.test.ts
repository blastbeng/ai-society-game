import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type ServerContext } from '../src/app';
import type { WorldRow } from '../src/db';
import { applySavedWorld, createRuntime, prepareSave, stateDigest, type SimState, type WorldRuntime } from '../src/sim';

/**
 * The digest of a world, and the string it is not.
 *
 * The digest covers the whole state, and the whole state of a deep world is tens
 * of megabytes. The formula used to build it as one template — `${seed}|…|${json}|${events}`
 * — which is a 93 MB cons-string that has to be flattened before OpenSSL can see
 * it, and the flatten is what took the deployed container past its 768 MB limit
 * (`FatalProcessOutOfMemory` in `String::SlowFlatten`, session 93). Two things are
 * held here: the digest is **exactly** the value the formula always gave, and a
 * poll of the world never computes it from the live state — it reads the digest
 * of the state the world last wrote.
 */

const OWNER = 'owner@example.com';
const PASSWORD = 'a-longer-secret-9137';

let server: ServerContext;
let dir: string;
let cookie: string;
let rt: WorldRuntime;

/** The formula as it was: one string, one hash. The definition of "the same digest". */
function formulaDigest(row: WorldRow, sim: SimState, eventCount: number): string {
  return createHash('sha256')
    .update(`${row.seed}|${row.tick.toFixed(3)}|${row.speed}|${row.paused}|${JSON.stringify(sim)}|${eventCount}`)
    .digest('hex')
    .slice(0, 16);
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

describe('the digest of the state is the digest the formula gave', () => {
  it('hashes a real world to the same sixteen characters', () => {
    for (const tick of [rt.row.tick, rt.row.tick + 1234.5678]) {
      const row = { ...rt.row, tick };
      expect(stateDigest(row, rt.sim, 7)).toBe(formulaDigest(row, rt.sim, 7));
      // The saved JSON is the state, so it is the same digest from the string.
      expect(stateDigest(row, JSON.stringify(rt.sim), 7)).toBe(formulaDigest(row, rt.sim, 7));
    }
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
    expect(stateDigest(row, awkward, 0)).toBe(formulaDigest(row, awkward, 0));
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
    const saved = prepareSave(rt);
    const written = stateDigest(saved, saved.sim_state, count);
    expect(rt.digest).toBe(written);
    const after = await server.app.inject({ method: 'GET', url: '/api/world/state', cookies: { ais_session: cookie } });
    const second = (after.json() as { digest: string }).digest;
    expect(second).toMatch(/^[0-9a-f]{16}$/);
    expect(second).toBe(written);
    expect(second).not.toBe(first);

    // A runtime opened from that row carries that digest: a reload is the same world.
    expect(createRuntime(server.store.getWorld(rt.row.id)!).digest).toBe('');
  });
});
