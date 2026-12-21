// What the hot state costs to save and to load — as it grows with the simulated
// years that made it (S7, issue #14, session 182).
//
//   npx tsx scripts/measure-hot-state.ts --seed 1234 --days 400 --sample 100 --scale 1,10,100
//
// The question the issue asks: `worlds.sim_state` was one JSON document, parsed
// and re-serialised on every save, fine for 350 000 simulated minutes and not
// obviously fine for 1 000 years. This harness answers it with numbers:
//
//   * it grows one real band with the server's own step (the gateway off, as
//     every measurement here runs) and takes a point every `--sample` days:
//     the hot state's bytes, how long the one-document save and load take and
//     how many bytes the save leaves in the WAL (`save ms`, `load ms`, `bytes
//     written per save`);
//   * the scaled points (`--scale`, multiples of the end state) put the same
//     records in the shape a longer world would have — the record arrays
//     repeated proportionally, references kept — and measure the same three
//     numbers on them, so the table reads against the size a world of N
//     simulated years carries and not only against the day the run stopped on;
//   * every point is measured twice where the size allows it: the single
//     document the world wrote before session 182 (the old UPDATE, kept here as
//     the control) and the parts the world writes since (`applySavedWorld` into
//     `world_parts`, only the changed rows; a full first save, a steady save
//     after a real save interval of simulated minutes, and a load).
//
// The bytes written are read from the database's own WAL file: a checkpoint
// truncates it, the timed save runs with `wal_autocheckpoint=0`, and the file's
// size afterwards is the bytes the save put on the device (page frames and all).
// The digest of the parts and the digest of the one document are compared at
// every point (`sameDigest`): the split must not change the state hash.
//
// It writes only inside its own temporary directory and changes no state
// outside this process.

import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WORLD } from '@ais/world';
import { Deliberator } from '../apps/server/src/deliberate';
import { Store, type WorldRow } from '../apps/server/src/db';
import {
  applySavedWorld, createRuntime, digestOf, digestOfParts, hotState, stateParts, stepRuntime,
  type SimState, type WorldRuntime,
} from '../apps/server/src/sim';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const SEED = Number(arg('seed', '1234'));
const DAYS = Number(arg('days', '400'));
const STEP = Number(arg('step', '4'));
const SAMPLE_DAYS = Math.max(1, Number(arg('sample', '100')));
/** Timing repetitions of one operation, where the state is small enough for them. */
const REPS = Math.max(1, Number(arg('reps', '2')));
const SCALES = arg('scale', '1,10,100')
  .split(',')
  .map((s) => Number(s.trim()))
  .filter((n) => Number.isFinite(n) && n >= 1);

const MINUTES_PER_DAY = WORLD.MINUTES_PER_DAY;
/** One save interval at 1x, in simulated minutes: what a steady save covers. */
const SAVE_INTERVAL_MINUTES = WORLD.SAVE_SECONDS * WORLD.SIM_MINUTES_PER_REAL_SECOND;
const STEADY_STEPS = Math.max(1, Math.round(SAVE_INTERVAL_MINUTES / STEP));

const msSince = (t0: bigint): number => Number(process.hrtime.bigint() - t0) / 1e6;
const round = (n: number, digits = 2): number => {
  const m = 10 ** digits;
  return Math.round(n * m) / m;
};

const flush = (): Promise<void> => new Promise<void>((resolve) => setImmediate(resolve));

let DB_FILE = '';

function walBytes(): number {
  try { return statSync(`${DB_FILE}-wal`).size; } catch { return 0; }
}

function checkpoint(store: Store): void {
  store.db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
}

/** Run `fn` up to `reps` times and return the best wall clock and the operation's side effect. */
function timed<T>(reps: number, fn: () => T): { ms: number; value: T } {
  let best = Infinity;
  let last = undefined as unknown as T;
  for (let i = 0; i < reps; i += 1) {
    const t0 = process.hrtime.bigint();
    last = fn();
    best = Math.min(best, msSince(t0));
  }
  return { ms: best, value: last };
}

function insertWorld(store: Store, id: string, seed: number): void {
  const now = Date.now();
  store.db.prepare(`
    INSERT OR IGNORE INTO worlds (id, name, seed, owner_id, tick, speed, paused, sim_state, created_at, updated_at)
    VALUES (?, ?, ?, 'bench', 0, 1, 0, '{}', ?, ?)
  `).run(id, id, seed, now, now);
}

/**
 * Move a member so that its JSON differs from the bytes already on disk.
 *
 * Shallow copies only: the measurement times a write, it does not build a
 * second copy of the world. SQLite skips the write of a row whose cell bytes
 * are identical to the ones already stored (0 bytes to the WAL), so a timed
 * save that writes the same state twice measures the second one as a no-op.
 */
function bumpMember(value: unknown): unknown {
  if (Array.isArray(value)) return value.length ? [bumpMember(value[0]), ...value.slice(1)] : value;
  if (value && typeof value === 'object') return { ...(value as Record<string, unknown>), __measure: 1 };
  if (typeof value === 'number') return value + 1;
  if (typeof value === 'string') return `${value} `;
  return value;
}

/**
 * The old single-document save: `worlds.sim_state` rewritten whole, the control.
 *
 * Each repetition writes a record that differs from the one the last repetition
 * left in the table — the tick moves, the clock moves and the payload shifts —
 * because an unchanged cell (or unchanged overflow pages, when only the small
 * columns move) is skipped by SQLite and reports kilobytes for a megabyte row.
 * The shifted payload is a leading space: still valid JSON, and every byte
 * after it moves to a different offset so the whole overflow chain is written.
 */
function writeSingle(store: Store, row: WorldRow, reps: number): { ms: number; wal: number } {
  const stmt = store.db.prepare(`
    UPDATE worlds SET tick = ?, speed = ?, paused = ?, sim_state = ?, updated_at = ? WHERE id = ?
  `);
  let best = Infinity;
  let bytes = 0;
  const baseUpdated = Date.now();
  for (let i = 0; i < reps; i += 1) {
    checkpoint(store);
    const before = walBytes();
    const t0 = process.hrtime.bigint();
    const variant = i === 0 ? row.sim_state : `${' '.repeat(i)}${row.sim_state}`;
    stmt.run(row.tick + i, row.speed, row.paused ? 1 : 0, variant, baseUpdated + i + 1, row.id);
    const dt = msSince(t0);
    if (dt < best) best = dt;
    bytes = Math.max(0, walBytes() - before);
  }
  checkpoint(store);
  return { ms: best, wal: bytes };
}

interface Point {
  type: 'point';
  day: number;
  years: number;
  scale: number;
  stateBytes: number;
  bodies: number;
  alive: number;
  arrays: Record<string, { n: number; bytes: number }>;
  serializeMs: number;
  digestMs: number;
  singleWriteMs: number;
  singleWalBytes: number;
  singleLoadMs: number;
  partsFullWriteMs: number;
  partsFullWalBytes: number;
  partsLoadMs: number;
  partsDigestMs: number;
  steadyMs: number | null;
  steadyWalBytes: number | null;
  steadyParts: string[];
  steadyMoved: string[];
  steadyBytes: number | null;
  sameDigest: boolean;
  digest: string;
}

function memberSizes(
  sim: SimState,
  parts: ReadonlyArray<{ part: string; ord: number; json: string }>,
): Record<string, { n: number; bytes: number }> {
  const state = sim as unknown as Record<string, unknown>;
  const out: Record<string, { n: number; bytes: number }> = {};
  for (const p of parts) {
    const value = state[p.part];
    out[p.part] = { n: Array.isArray(value) ? value.length : 0, bytes: Buffer.byteLength(p.json) };
  }
  return out;
}

/**
 * Measure one state in both layouts: serialise, write, load, digest.
 *
 * `steadyParts` is the set of members a steady save is known to move (measured
 * on a real band). The steady point loads the state just written, moves those
 * members (`bumpMember`) and saves again, so the rows written are the rows that
 * really changed on disk and not a rewrite of identical bytes SQLite would skip.
 *
 * Each timed write targets a record that differs from the one the previous
 * repetition left: the single document moves its tick and clock, the parts are
 * written to a scratch world per repetition (`bench-parts-0`, `bench-parts-1`,
 * …). Without that a repetition re-writes identical cells, SQLite writes 0 bytes
 * to the WAL, and the "best of N" reports the no-op — which is what the first
 * version of this harness measured (session 183).
 */
function measurePoint(
  store: Store,
  baseRow: WorldRow,
  sim: SimState,
  day: number,
  scale: number,
  steadyParts: string[],
): Point {
  const base = { ...baseRow, speed: 1, paused: 0 };
  const serialize = timed(1, () => JSON.stringify(hotState(sim)));
  const hotJson = serialize.value;
  const stateBytes = Buffer.byteLength(hotJson);
  const reps = stateBytes > 24_000_000 ? 1 : REPS;

  // --- the single document (the old layout, the control) ------------------
  const singleRow: WorldRow = { ...base, id: 'bench-single', sim_state: hotJson };
  const singleWrite = writeSingle(store, singleRow, reps);
  const singleLoad = timed(reps, () => createRuntime({ ...singleRow }, store));
  const loaded = singleLoad.value;
  const singleDigest = timed(reps, () => digestOf(singleRow, hotJson, '', 0));
  // The document is not needed after its own load and digest: let it go before
  // the parts side builds its own strings.
  singleRow.sim_state = '';

  // --- the parts (session 182) --------------------------------------------
  const partsNow = stateParts(loaded.sim);
  let partsFullWriteMs = Infinity;
  let partsFullWalBytes = 0;
  let partsId = '';
  for (let i = 0; i < reps; i += 1) {
    // Every repetition is a first save again, into its own scratch world: an
    // empty cache writes every row, and a scratch world per point means the
    // rows are new (an INSERT, never a skipped identical cell) no matter what
    // the previous point left behind.
    const id = `bench-parts-${day}-${scale}-${i}`;
    partsId = id;
    insertWorld(store, id, base.seed);
    loaded.row = { ...base, id, sim_state: '' };
    loaded.parts = null;
    loaded.journalSaved = 0;
    loaded.journalLoaded = 0;
    loaded.journalHash = '';
    checkpoint(store);
    const before = walBytes();
    const t0 = process.hrtime.bigint();
    applySavedWorld(store, loaded);
    const dt = msSince(t0);
    partsFullWriteMs = Math.min(partsFullWriteMs, dt);
    partsFullWalBytes = Math.max(0, walBytes() - before);
  }
  checkpoint(store);

  const storedRow = store.getWorld(partsId)!;
  const partsLoad = timed(reps, () => createRuntime({ ...storedRow }, store));
  const partsDigest = timed(reps, () => digestOfParts(storedRow, partsNow, '', 0));

  // Steady save at this size: the members a real save interval moves. The
  // state on disk is the one just written; a fresh runtime holds it the way the
  // server holds it, the members that move are moved, and the save writes the
  // rows whose bytes differ from the stored ones.
  let steadyMs: number | null = null;
  let steadyWalBytes: number | null = null;
  let steadyBytes: number | null = null;
  let steadyMoved: string[] = [];
  if (steadyParts.length) {
    const steadyRt = createRuntime({ ...storedRow }, store);
    const state = steadyRt.sim as unknown as Record<string, unknown>;
    for (const name of steadyParts) state[name] = bumpMember(state[name]);
    checkpoint(store);
    const before = walBytes();
    const t0 = process.hrtime.bigint();
    applySavedWorld(store, steadyRt);
    steadyMs = msSince(t0);
    steadyWalBytes = Math.max(0, walBytes() - before);
    const saved = new Map(partsNow.map((p) => [p.part, p.json]));
    const after = stateParts(steadyRt.sim);
    steadyMoved = after.filter((p) => saved.get(p.part) !== p.json).map((p) => p.part);
    steadyBytes = after.filter((p) => steadyMoved.includes(p.part)).reduce((n, p) => n + Buffer.byteLength(p.json), 0);
    checkpoint(store);
  }

  const point: Point = {
    type: 'point',
    day,
    years: round(day / WORLD.DAYS_PER_YEAR, 3),
    scale,
    stateBytes,
    bodies: sim.bodies.length,
    alive: sim.bodies.filter((b) => !b.cause).length,
    arrays: memberSizes(sim, partsNow),
    serializeMs: round(serialize.ms),
    digestMs: round(singleDigest.ms),
    singleWriteMs: round(singleWrite.ms),
    singleWalBytes: singleWrite.wal,
    singleLoadMs: round(singleLoad.ms),
    partsFullWriteMs: round(partsFullWriteMs),
    partsFullWalBytes,
    partsLoadMs: round(partsLoad.ms),
    partsDigestMs: round(partsDigest.ms),
    steadyMs: steadyMs == null ? null : round(steadyMs),
    steadyWalBytes,
    steadyParts,
    steadyMoved,
    steadyBytes,
    sameDigest: singleDigest.value === partsDigest.value,
    digest: singleDigest.value,
  };
  console.log(JSON.stringify(point));
  return point;
}

/**
 * A state multiplied in size without changing its record mix: every top-level
 * array (except the journal, which the hot state does not carry) grows in its
 * own proportion until the document reaches `factor` times its bytes. Items are
 * appended by reference, so building the scaled state is cheap; the JSON a save
 * would write is the full repeated document and the load pays for what it reads.
 */
function scaleState(baseSim: SimState, factor: number): SimState {
  if (factor === 1) return baseSim;
  const hot = JSON.parse(JSON.stringify(hotState(baseSim))) as unknown as Record<string, unknown>;
  const baseBytes = Buffer.byteLength(JSON.stringify(hot));
  const target = Math.round(baseBytes * factor);
  const sizes = new Map<string, { bytes: number; n: number }>();
  for (const key of Object.keys(hot)) {
    if (key === 'journal' || !Array.isArray(hot[key])) continue;
    const arr = hot[key] as unknown[];
    if (!arr.length) continue;
    sizes.set(key, { bytes: Buffer.byteLength(JSON.stringify(arr)), n: arr.length });
  }
  let total = baseBytes;
  // Always grow the largest array first: the document keeps its proportions.
  for (let guard = 0; guard < 256 && total < target && sizes.size; guard += 1) {
    const [key, size] = [...sizes.entries()].sort((a, b) => b[1].bytes - a[1].bytes)[0];
    const arr = hot[key] as unknown[];
    const need = target - total;
    if (need <= 0) break;
    const per = size.bytes / Math.max(1, size.n);
    const take = Math.min(arr.length, Math.max(1, Math.ceil(need / per)));
    for (let i = 0; i < take; i += 1) arr.push(arr[i]);
    const added = Math.round(take * per);
    size.bytes += added;
    size.n += take;
    total += added;
  }
  return hot as unknown as SimState;
}

async function run(): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'ais-hot-state-'));
  DB_FILE = join(dir, 'bench.db');
  const store = new Store(DB_FILE);
  // The WAL is not auto-checkpointed between the save and the reading of its size.
  store.db.exec('PRAGMA wal_autocheckpoint=0;');
  for (const id of ['bench-live', 'bench-single']) insertWorld(store, id, SEED);

  const rt: WorldRuntime = createRuntime(store.getWorld('bench-live')!, store);
  const deliberator = new Deliberator({ client: null, minRealMs: 0 });
  let asked = 0;
  let tick = 0;
  const stepOnce = async (): Promise<void> => {
    rt.row.tick = tick;
    stepRuntime(rt);
    deliberator.turn(rt, ++asked % 2 === 0);
    await flush();
  };

  const totalTicks = Math.round(DAYS * MINUTES_PER_DAY);
  const sampleEvery = Math.round(SAMPLE_DAYS * MINUTES_PER_DAY);
  // The members a steady save moves, measured here on the real band (the cache
  // diff of one save interval) and then used for the scaled points.
  let steadyParts: string[] = [];

  const sample = async (): Promise<void> => {
    // The steady save is measured first on the live band: sync the cache (not
    // measured), let a save interval of simulated minutes pass, save and look at
    // which parts moved and what the save cost.
    checkpoint(store);
    applySavedWorld(store, rt);
    checkpoint(store);
    const startTick = tick;
    for (let k = 0; k < STEADY_STEPS && tick < totalTicks; k += 1) {
      await stepOnce();
      tick += STEP;
    }
    if (tick > startTick) {
      const beforeCache = new Map(rt.parts ?? []);
      checkpoint(store);
      const beforeWal = walBytes();
      const t0 = process.hrtime.bigint();
      applySavedWorld(store, rt);
      const steadyMs = msSince(t0);
      const steadyWal = Math.max(0, walBytes() - beforeWal);
      const moved: string[] = [];
      for (const [name, value] of rt.parts ?? []) {
        const old = beforeCache.get(name);
        if (!old || old.json !== value.json || old.ord !== value.ord) moved.push(name);
      }
      checkpoint(store);
      if (moved.length) steadyParts = moved;
      const partsNow = stateParts(rt.sim);
      const steadyBytes = partsNow.filter((p) => moved.includes(p.part)).reduce((n, p) => n + Buffer.byteLength(p.json), 0);
      console.log(JSON.stringify({
        type: 'live-steady',
        day: round(tick / MINUTES_PER_DAY, 2),
        moved,
        steadyMs: round(steadyMs),
        steadyWalBytes: steadyWal,
        steadyBytes,
        journalEntries: store.countJournal('bench-live'),
      }));
    }
    // Then the snapshot of the state at this sample: both layouts, full save,
    // load and digest.
    measurePoint(store, rt.row, rt.sim, Math.round(tick / MINUTES_PER_DAY), 1, steadyParts);
  };

  console.log(JSON.stringify({
    type: 'run',
    seed: SEED,
    days: DAYS,
    sampleDays: SAMPLE_DAYS,
    stepMinutes: STEP,
    steadySteps: STEADY_STEPS,
    saveIntervalMinutes: SAVE_INTERVAL_MINUTES,
    scales: SCALES,
  }));
  // Day 0: the world before it has lived.
  measurePoint(store, rt.row, rt.sim, 0, 1, []);
  while (tick < totalTicks) {
    await stepOnce();
    tick += STEP;
    const due = tick >= totalTicks || (tick % sampleEvery === 0 && tick < totalTicks);
    if (due) await sample();
  }

  // The scaled points: multiples of the state the run left behind.
  const baseRow = store.getWorld('bench-live')!;
  const baseBytes = Buffer.byteLength(JSON.stringify(hotState(rt.sim)));
  console.log(JSON.stringify({
    type: 'scaled-run',
    seed: SEED,
    days: DAYS,
    baseBytes,
    baseDays: DAYS,
    scales: SCALES,
    steadyParts,
  }));
  for (const factor of SCALES) {
    if (factor === 1) continue; // measured above at the last sample
    const scaled = scaleState(rt.sim, factor);
    const day = Math.round(DAYS * factor);
    measurePoint(store, baseRow, scaled, day, factor, steadyParts);
  }

  try { store.close(); } catch { /* already closed */ }
  rmSync(dir, { recursive: true, force: true });
}

void run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
