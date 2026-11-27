import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WORLD } from '@ais/world';
import { createServer, type ServerContext } from '../src/app';
import {
  applySavedWorld, createRuntime, hotState, prepareSave, saveCadenceMs, type JournalEntry, type WorldRuntime,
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

  it('never writes more often than the floor, nor later than the ceiling', () => {
    for (const bytes of [1, 10_000, 512 * 1024, 4 * 1024 * 1024, 46 * 1024 * 1024, 10 * 1024 ** 3]) {
      const ms = saveCadenceMs(bytes, floor, ceil, budget);
      expect(ms).toBeGreaterThanOrEqual(floor);
      expect(ms).toBeLessThanOrEqual(ceil);
    }
  });

  it('spaces a heavier world further apart, and keeps the day inside the budget', () => {
    const small = saveCadenceMs(128 * 1024, floor, ceil, budget);
    const heavy = saveCadenceMs(4 * 1024 * 1024, floor, ceil, budget);
    expect(heavy).toBeGreaterThan(small);
    // While below the ceiling, the chosen interval spends the budget exactly.
    for (const bytes of [256 * 1024, 1024 * 1024, 2 * 1024 * 1024]) {
      const ms = saveCadenceMs(bytes, floor, ceil, budget);
      if (ms < ceil) expect((bytes * 86_400_000) / ms).toBeLessThanOrEqual(budget * 1.001);
    }
    // The ceiling is what a state too heavy for the budget is given: it is not
    // written less often than this, and the README says what that costs.
    expect(saveCadenceMs(46 * 1024 * 1024, floor, ceil, budget)).toBe(ceil);
    expect(saveCadenceMs(46 * 1024 * 1024, floor, ceil, budget)).toBe(WORLD.SAVE_SECONDS_MAX * 1000);
  });

  it('is the number the running world reports', async () => {
    const status = await server.app.inject({ method: 'GET', url: '/api/status' });
    expect(status.statusCode).toBe(200);
    const writes = (status.json() as { writes?: { budgetMbPerDay: number; bytesPerSave: number; cadenceSeconds: number; bytesPerDay: number; journalEntries: number } }).writes;
    expect(writes).toBeTruthy();
    expect(writes!.budgetMbPerDay).toBe(WORLD.WRITE_BUDGET_MB_PER_DAY);
    expect(writes!.bytesPerSave).toBeGreaterThan(0);
    expect(writes!.cadenceSeconds).toBeGreaterThanOrEqual(Math.round(floor / 1000));
    expect(writes!.cadenceSeconds).toBeLessThanOrEqual(Math.round(ceil / 1000));
    expect(writes!.journalEntries).toBe(server.store.countJournal(rt.row.id));
  });
});
