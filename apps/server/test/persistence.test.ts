import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WORLD } from '@ais/world';
import { createServer, type ServerContext } from '../src/app';
import {
  applySavedWorld, createRuntime, digestOf, freshSimState, hotState, journalDigest, nextSaveIntervalMs, partsToState,
  resetJournal, spawnFor, stateDigest, type JournalEntry, type WorldRuntime,
} from '../src/sim';

/**
 * What a save writes, and how often it may.
 *
 * Two things are held here, both measured on a real database:
 *
 * - **the journal is a table, not a member of the snapshot.** It is the largest
 *   part of a deep world (42.3 MB of 46.6 MB at tick 69 504, measured) and it is
 *   append-only, so a save rewrites only the hot state and appends the entries
 *   the world has produced since the last one. A save therefore stops growing
 *   with the age of the world, and the bytes it writes are the hot state's.
 * - **the cadence is a budget, not a constant.** `SAVE_SECONDS` is the floor,
 *   `SAVE_SECONDS_MAX` the ceiling, `WRITE_BUDGET_MB_PER_DAY` the money: a world
 *   twice as heavy is written half as often, and the day's writes stay inside the
 *   budget instead of following the state upwards without limit.
 */

const OWNER = 'owner@example.com';
const PASSWORD = 'a-longer-secret-9137';

let server: ServerContext;
let dir: string;
let rt: WorldRuntime;

/** A journal entry shaped like the ones a mind writes, padded to a real size. */
function entry(n: number, pad = 0): JournalEntry {
  return {
    tick: 1000 + n,
    bodyId: `b${(n % 7) + 1}`,
    kind: 'intention',
    model: 'test/one',
    latencyMs: 120 + n,
    via: 'outcome',
    input: { n, note: 'a'.repeat(pad) },
    answer: '{"action":"walk"}',
    intention: { kind: 'walk', x: n, y: n + 1 } as unknown as JournalEntry['intention'],
    accepted: true,
    reason: null,
  };
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'ais-persist-'));
  server = await createServer({
    dbFile: join(dir, 'world.db'),
    appSecret: 'test-secret-value-0123456789',
    seedFile: join(dir, 'no-seed-file.json'),
    logger: false,
  });
  const login = await server.app.inject({
    method: 'POST', url: '/api/auth/login', payload: { email: OWNER, password: 'default' },
  });
  const cookie = login.cookies.find((c) => c.name === 'ais_session')?.value ?? '';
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

describe('a save writes the hot state, and appends the journal', () => {
  it('does not grow with the journal: 2 MB of entries, kilobytes of snapshot', () => {
    const before = rt.sim.journal.length;
    for (let i = 0; i < 2_000; i += 1) rt.sim.journal.push(entry(i, 900));
    const whole = JSON.stringify(rt.sim).length;
    const hot = JSON.stringify(hotState(rt.sim)).length;
    expect(whole - hot).toBeGreaterThan(1_800_000);

    applySavedWorld(server.store, rt);
    const row = server.store.getWorld(rt.row.id)!;
    // Since session 182 the hot state is stored as parts, one row per member
    // (`world_parts`), and the single-document column is empty. The parts are
    // the hot state's own bytes — a tenth of `whole` here, and the ratio grows
    // with the age of the world.
    const parts = server.store.readWorldParts(rt.row.id);
    expect(row.sim_state).toBe('');
    expect(parts.length).toBeGreaterThan(10);
    const storedBytes = parts.reduce((n, p) => n + Buffer.byteLength(p.json), 0);
    expect(storedBytes).toBeLessThan(whole / 10);
    expect(server.store.countJournal(rt.row.id)).toBe(before + 2_000);
    // Put back together in their stored order, the parts are the same document
    // the old layout wrote, and the journal is its empty part.
    expect(JSON.stringify(partsToState(parts))).toBe(JSON.stringify(hotState(rt.sim)));
    expect((JSON.parse(parts.find((p) => p.part === 'journal')!.json) as unknown[])).toEqual([]);
    // And the window in memory is a window: the table kept 2 000 entries, the
    // runtime a tail of them (the deployed journal was 12 967 entries and 276 MB,
    // and holding it whole is what killed the process on 2026-12-05).
    expect(rt.sim.journal.length).toBeLessThanOrEqual(WORLD.JOURNAL_TAIL_ENTRIES * 2);
    expect(rt.sim.journal.length).toBeGreaterThan(0);
  });

  it('rewrites only the parts of the state that moved', () => {
    // The state is on disk as parts (the test above saved it). Change one
    // scalar member: a save must touch the world's own row and that one part,
    // not the bodies, the camps or the archive that stand where they were.
    const before = server.store.readWorldParts(rt.row.id);
    const changes = (): number => (server.store.db.prepare('SELECT total_changes() AS n').get() as { n: number }).n;
    applySavedWorld(server.store, rt);
    const base = changes();
    rt.sim.soil = rt.sim.soil > 0.5 ? rt.sim.soil - 0.1 : rt.sim.soil + 0.1;
    applySavedWorld(server.store, rt);
    // One UPDATE of `worlds` and one changed part (`soil`): nothing else.
    expect(changes() - base).toBe(2);
    const after = server.store.readWorldParts(rt.row.id);
    expect(after.map((p) => p.part)).toEqual(before.map((p) => p.part));
    const moved = after.filter((p, i) => p.json !== before[i].json).map((p) => p.part);
    expect(moved).toEqual(['soil']);
  });

  it('keeps the order of the world, and a second save appends nothing', () => {
    const rows = server.store.readJournal(rt.row.id) as JournalEntry[];
    // The table is the whole record; `rt.sim.journal` is the tail of it.
    expect(rows.length).toBe(server.store.countJournal(rt.row.id));
    expect(rows.slice(-WORLD.JOURNAL_TAIL_ENTRIES).map((e) => e.tick)).toEqual(rt.sim.journal.map((e) => e.tick));

    const count = server.store.countJournal(rt.row.id);
    const last = rt.sim.journal.at(-1)!;
    applySavedWorld(server.store, rt);
    expect(server.store.countJournal(rt.row.id)).toBe(count);
    // Nothing is rewritten either: the tail is the tail.
    const again = server.store.readJournal(rt.row.id) as JournalEntry[];
    expect(again.at(-1)).toEqual(last);
  });

  it('appends only what the world produced since the last save', () => {
    const before = server.store.countJournal(rt.row.id);
    const loaded = rt.journalLoaded;
    // The window holds 128 entries and all of them are rows already; the three
    // pushed here are the only ones a save may write.
    expect(loaded).toBe(rt.sim.journal.length);
    for (let i = 0; i < 3; i += 1) rt.sim.journal.push(entry(rt.sim.journal.length + i, 10));
    applySavedWorld(server.store, rt);
    // The table grows by exactly the three new entries; the tail the boot read
    // is not appended a second time, and it is not renumbered from its length.
    expect(server.store.countJournal(rt.row.id)).toBe(before + 3);
    expect(rt.journalSaved).toBe(before + 3);
    expect(rt.journalLoaded).toBe(loaded + 3);
  });

  it('reads the journal back from the table, in order, on the next boot', () => {
    const all = server.store.readJournal(rt.row.id) as JournalEntry[];
    expect(all.length).toBeGreaterThan(WORLD.JOURNAL_TAIL_ENTRIES);
    const reopened = createRuntime(server.store.getWorld(rt.row.id)!, server.store);
    // A boot reads the *tail* of the journal (`WORLD.JOURNAL_TAIL_ENTRIES`), never
    // the whole history: the deployed journal was 12 967 entries and 276 MB, and a
    // boot that read it whole died of OOM. The table is still the whole record.
    expect(reopened.sim.journal).toHaveLength(WORLD.JOURNAL_TAIL_ENTRIES);
    expect(reopened.sim.journal.map((e) => e.tick)).toEqual(all.slice(-WORLD.JOURNAL_TAIL_ENTRIES).map((e) => e.tick));
    expect(reopened.journalSaved).toBe(server.store.countJournal(rt.row.id));
    expect(reopened.journalLoaded).toBe(reopened.sim.journal.length);
    // The hash the boot folded in pages from the table is the hash of the whole
    // journal: a window does not change the digest of the world.
    expect(reopened.journalHash).toBe(journalDigest('', all));
    // And the window is a window, not a copy: the entries the boot did not read
    // are rows, and the next save continues the stream from their count.
    expect(reopened.journalSaved).toBe(all.length);
  });

  it('migrates a snapshot written before the split: inline journal -> table', () => {
    // A row as the previous build wrote it: the journal inside `sim_state`, and a
    // table that has never seen this world.
    const seed = 424_242;
    const inline = [entry(1, 20), entry(2, 20), entry(3, 20), entry(4, 20), entry(5, 20)];
    const legacySim = { ...freshSimState(seed, spawnFor(seed), 1000), journal: inline };
    const now = Date.now();
    server.store.db.prepare(`
      INSERT INTO worlds (id, name, seed, owner_id, tick, speed, paused, sim_state, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run('legacy', 'legacy', seed, rt.row.owner_id, 1000, 1, 0, JSON.stringify(legacySim), now, now);

    const legacy = createRuntime(server.store.getWorld('legacy')!, server.store);
    // Nothing of it is on the table, and it is kept whole: its first save is the
    // migration of every entry.
    expect(legacy.sim.journal).toHaveLength(inline.length);
    expect(legacy.journalSaved).toBe(0);
    expect(legacy.journalLoaded).toBe(0);
    expect(legacy.journalHash).toBe('');
    // The digest the old single-document save wrote for this world.
    const oldDigest = digestOf(legacy.row, JSON.stringify(hotState(legacySim)), journalDigest('', inline), 0);

    applySavedWorld(server.store, legacy);
    expect(server.store.countJournal('legacy')).toBe(inline.length);
    // The first save migrates the one document into `world_parts`: every member
    // becomes a row, the single-document column is emptied, and the digest is
    // the one the old layout wrote, to the character.
    expect(server.store.getWorld('legacy')!.sim_state).toBe('');
    const parts = server.store.readWorldParts('legacy');
    expect(parts.length).toBeGreaterThan(10);
    expect((JSON.parse(parts.find((p) => p.part === 'journal')!.json) as unknown[])).toEqual([]);
    expect(legacy.digest).toBe(oldDigest);
    expect(legacy.journalHash).toBe(journalDigest('', inline));
    // A repeated first save is not a second copy of the past, and rewrites no
    // part: only the world's own row (its clock) changes.
    const changes = (): number => (server.store.db.prepare('SELECT total_changes() AS n').get() as { n: number }).n;
    const base = changes();
    applySavedWorld(server.store, legacy);
    expect(server.store.countJournal('legacy')).toBe(inline.length);
    expect(changes() - base).toBe(1);
    // A boot from the parts reads the same world back: same state, same digest.
    const reopened = createRuntime(server.store.getWorld('legacy')!, server.store);
    expect(JSON.stringify(hotState(reopened.sim))).toBe(JSON.stringify(partsToState(parts)));
    expect(stateDigest(reopened.row, reopened.sim, 0, reopened.journalHash)).toBe(oldDigest);
  });

  it('a reset starts the journal over: the dead world is not in the new digest', () => {
    for (let i = 0; i < 4; i += 1) rt.sim.journal.push(entry(9_000 + i, 10));
    applySavedWorld(server.store, rt);
    const dead = rt.journalHash;
    expect(dead).not.toBe('');

    // What the reset endpoint does to the runtime it holds: the seed stays, so
    // the world is the same kind of place, but the journal table is emptied with
    // the world that wrote it.
    const seed = rt.row.seed;
    server.store.resetWorld(rt.row.id, seed);
    // The dead world's parts are rows of the world that is gone: deleted with it.
    expect(server.store.readWorldParts(rt.row.id)).toEqual([]);
    rt.row = server.store.getWorld(rt.row.id)!;
    rt.sim = freshSimState(seed, rt.spawn, 0);
    resetJournal(rt);
    applySavedWorld(server.store, rt);

    // The digest of the running world is the digest its own reboot computes: a
    // runtime that kept the dead `journalHash` hashed the new world with the old
    // record, and the value changed the moment the process reopened.
    expect(server.store.readWorldParts(rt.row.id).length).toBeGreaterThan(10);
    const reopened = createRuntime(server.store.getWorld(rt.row.id)!, server.store);
    expect(reopened.journalHash).toBe('');
    expect(digestOf(reopened.row, JSON.stringify(hotState(reopened.sim)), reopened.journalHash,
      server.store.countEvents(rt.row.id))).toBe(rt.digest);
    expect(rt.journalHash).not.toBe(dead);
  });
});

describe('the cadence spends a budget instead of following the state', () => {
  const floor = WORLD.SAVE_SECONDS * 1000;
  const ceil = WORLD.SAVE_SECONDS_MAX * 1000;
  const budget = WORLD.WRITE_BUDGET_MB_PER_DAY * 1024 * 1024;
  /** The rate the budget allows: bytes per millisecond of one day. */
  const target = budget / 86_400_000;

  it('never returns an interval outside the floor and the ceiling', () => {
    for (const rate of [0, target / 100, target, target * 100]) {
      for (const prev of [1, floor, floor * 7, ceil, ceil * 10]) {
        const ms = nextSaveIntervalMs(prev, rate, budget, floor, ceil);
        expect(ms).toBeGreaterThanOrEqual(floor);
        expect(ms).toBeLessThanOrEqual(ceil);
      }
    }
  });

  it('writes less often when the card is written faster than the budget, and more often when slower', () => {
    expect(nextSaveIntervalMs(10_000, target * 2, budget, floor, ceil)).toBe(20_000);
    // Half the budget from the floor is still the floor: the floor is a floor.
    expect(nextSaveIntervalMs(10_000, target / 2, budget, floor, ceil)).toBe(10_000);
    expect(nextSaveIntervalMs(60_000, target / 2, budget, floor, ceil)).toBe(30_000);
    expect(nextSaveIntervalMs(10_000, target, budget, floor, ceil)).toBe(10_000);
    // One step is a doubling or a halving, never a jump: an expensive save cannot
    // pin the cadence at the ceiling in one go.
    expect(nextSaveIntervalMs(10_000, target * 50, budget, floor, ceil)).toBe(20_000);
    expect(nextSaveIntervalMs(600_000, target / 50, budget, floor, ceil)).toBe(300_000);
    // No measurement is no change.
    expect(nextSaveIntervalMs(42_000, 0, budget, floor, ceil)).toBe(42_000);
  });

  it('settles a world inside the budget: simulate the loop on a measured cost', () => {
    // A 4 MB snapshot plus a slow background of chronicle and memory rows: the
    // rate the ledger sees is what the saves add to what the world writes anyway.
    const costBytes = 4 * 1024 * 1024;
    const backgroundBytesPerSecond = 2_000;
    let interval = floor;
    for (let i = 0; i < 400; i += 1) {
      const rate = (costBytes + (backgroundBytesPerSecond * interval) / 1000) / interval;
      interval = nextSaveIntervalMs(interval, rate, budget, floor, ceil);
    }
    const rate = (costBytes + (backgroundBytesPerSecond * interval) / 1000) / interval;
    const perDay = rate * 86_400_000;
    expect(interval).toBeGreaterThan(floor);
    expect(interval).toBeLessThan(ceil);
    expect(perDay).toBeLessThanOrEqual(budget * 1.02);
    // And it is the arithmetic of the world, not a coincidence: the equilibrium is
    // the cost divided by what the budget leaves for it.
    const expected = costBytes / (target - backgroundBytesPerSecond / 1000);
    expect(Math.abs(interval - expected) / expected).toBeLessThan(0.05);
  });

  it('holds the ceiling when the state alone is heavier than the day allows, and says so', () => {
    // 40 MB a save: no cadence inside the ceiling can fit the budget, so the world
    // is written every ten minutes and `/api/status` reports a day above the budget
    // instead of hiding it.
    const costBytes = 40 * 1024 * 1024;
    let interval = floor;
    for (let i = 0; i < 400; i += 1) interval = nextSaveIntervalMs(interval, costBytes / interval, budget, floor, ceil);
    expect(interval).toBe(ceil);
    expect((costBytes / interval) * 86_400_000).toBeGreaterThan(budget);
  });

  it('is the number the running world reports', async () => {
    const status = await server.app.inject({ method: 'GET', url: '/api/status' });
    expect(status.statusCode).toBe(200);
    const writes = (status.json() as {
      writes?: { budgetMbPerDay: number; cadenceSeconds: number; measuredMbPerDay: number; lastSaveMb: number; journalEntries: number };
    }).writes;
    expect(writes).toBeTruthy();
    expect(writes!.budgetMbPerDay).toBe(WORLD.WRITE_BUDGET_MB_PER_DAY);
    expect(writes!.cadenceSeconds).toBeGreaterThanOrEqual(Math.round(floor / 1000));
    expect(writes!.cadenceSeconds).toBeLessThanOrEqual(Math.round(ceil / 1000));
    expect(writes!.measuredMbPerDay).toBeGreaterThanOrEqual(0);
    expect(writes!.lastSaveMb).toBeGreaterThanOrEqual(0);
    expect(writes!.journalEntries).toBe(server.store.countJournal(rt.row.id));
  });
});
