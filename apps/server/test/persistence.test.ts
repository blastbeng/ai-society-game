import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WORLD } from '@ais/world';
import { createServer, type ServerContext } from '../src/app';
import {
  applySavedWorld, createRuntime, hotState, nextSaveIntervalMs, prepareSave, type JournalEntry, type WorldRuntime,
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
    // The row is the hot state's size, not the world's: a tenth of it here, and
    // the ratio grows with the age of the world.
    expect(row.sim_state.length).toBeLessThan(whole / 10);
    expect(server.store.countJournal(rt.row.id)).toBe(before + 2_000);
    // The row on disk is a state with no journal at all: the state's own bytes,
    // not a copy of the table next to it.
    expect((JSON.parse(row.sim_state) as { journal: unknown[] }).journal).toEqual([]);
  });

  it('keeps the order of the world, and a second save appends nothing', () => {
    const rows = server.store.readJournal(rt.row.id) as JournalEntry[];
    expect(rows.length).toBe(rt.sim.journal.length);
    expect(rows.map((e) => e.tick)).toEqual(rt.sim.journal.map((e) => e.tick));

    const count = server.store.countJournal(rt.row.id);
    const last = rt.sim.journal.at(-1)!;
    applySavedWorld(server.store, rt);
    expect(server.store.countJournal(rt.row.id)).toBe(count);
    // Nothing is rewritten either: the tail is the tail.
    const again = server.store.readJournal(rt.row.id) as JournalEntry[];
    expect(again.at(-1)).toEqual(last);
  });

  it('appends only what the world produced since the last save', () => {
    const from = rt.sim.journal.length;
    for (let i = 0; i < 3; i += 1) rt.sim.journal.push(entry(from + i, 10));
    rt.journalSaved = from;
    applySavedWorld(server.store, rt);
    expect(server.store.countJournal(rt.row.id)).toBe(from + 3);
    expect(rt.journalSaved).toBe(from + 3);
  });

  it('reads the journal back from the table, in order, on the next boot', () => {
    const reopened = createRuntime(server.store.getWorld(rt.row.id)!, server.store);
    expect(reopened.sim.journal).toHaveLength(rt.sim.journal.length);
    expect(reopened.sim.journal.map((e) => e.tick)).toEqual(rt.sim.journal.map((e) => e.tick));
    expect(reopened.journalSaved).toBe(server.store.countJournal(rt.row.id));
  });

  it('migrates a snapshot written before the split: inline journal -> table', () => {
    const before = rt.sim.journal.length;
    for (let i = 0; i < 5; i += 1) rt.sim.journal.push(entry(before + i, 20));
    // A row as the previous build wrote it: the journal inside `sim_state`.
    const legacy = createRuntime(prepareSave(rt));
    expect(legacy.sim.journal.length).toBe(before + 5);
    // Opened without a store it cannot see the table, so nothing is known to be
    // written: its first save is the migration.
    expect(legacy.journalSaved).toBe(0);

    applySavedWorld(server.store, legacy);
    expect(server.store.countJournal(rt.row.id)).toBe(before + 5);
    expect((JSON.parse(server.store.getWorld(rt.row.id)!.sim_state) as { journal: unknown[] }).journal).toEqual([]);
    // A repeated first save is not a second copy of the past.
    applySavedWorld(server.store, legacy);
    expect(server.store.countJournal(rt.row.id)).toBe(before + 5);
    rt.journalSaved = before + 5;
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
