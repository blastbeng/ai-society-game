// What the journal's plaintext history costs, and what rewriting it gives back —
// the instrument of session 136, measured, never asserted.
//
//   npx tsx scripts/measure-journal-reclaim.ts \
//     --rows 15099 --kb 24.6 --budget-rows 512 --budget-ms 120 \
//     --dir /db/run --snap-dir /m/run
//
// The decision journal is the durable cost of a world: measured on the deployed
// world (2026-12-09) 15 099 entries, 24.6 kB each, **382 MB of 433 MB**, all of
// them plaintext because they were written before session 134 taught the store
// to keep an entry gzipped when that is smaller. SQLite never shrinks a page by
// itself, so the history only gets lighter if the rows are *rewritten* — and the
// backup's `VACUUM INTO` is what turns the freed pages into a smaller file.
//
// This script builds a record of that shape (the default is the deployed one),
// then runs the budgeted rewrite exactly as `saveNow` runs it — one window of
// `WORLD.JOURNAL_RECLAIM_ROWS` rows, cut at `WORLD.JOURNAL_RECLAIM_MS` — and
// prints what it cost and what it gave back:
//
//   the `entry` column's bytes before and after, the `VACUUM INTO` file the
//   backup would upload before and after, the number of passes a save needs to
//   walk the record, the wall clock of a pass, its rows, and the world's digest
//   folded from the record before and after (they must be the same string: a
//   replay of the same seed and journal is the same world).
//
// It writes only inside its own throwaway directory and changes no state
// outside this process; the directory is removed unless `--keep` is given.

import { mkdirSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../apps/server/src/db';
import { journalDigestOf } from '../apps/server/src/sim';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const flag = (name: string): boolean => process.argv.includes(`--${name}`);

/** The deployed journal's shape: 15 099 rows, 24.6 kB each (measured 2026-12-09). */
const ROWS = Math.max(1, Math.floor(Number(arg('rows', '15099'))));
/** The average size of an entry's JSON, in kB. */
const KB = Math.max(1, Number(arg('kb', '24.6')));
/** The window one pass may walk — `WORLD.JOURNAL_RECLAIM_ROWS`. */
const BUDGET_ROWS = Math.max(1, Math.floor(Number(arg('budget-rows', '512'))));
/** The clock one pass may spend — `WORLD.JOURNAL_RECLAIM_MS`. */
const BUDGET_MS = Math.max(0, Number(arg('budget-ms', '120')));
const KEEP = flag('keep');
const DIR = arg('dir', '') || mkdtempSync(join(tmpdir(), 'ais-reclaim-'));
/**
 * Where the `VACUUM INTO` copies are written — the files the backup uploads.
 *
 * The live database is `--dir`, and on the deployment that directory is a RAM
 * tmpfs while the copies land on disk, so a run that wants the real numbers on
 * the real filesystems points the two at different places (`--dir` on tmpfs,
 * `--snap-dir` on the SSD). A single directory is a run of both on one medium.
 */
const SNAP_DIR = arg('snap-dir', '') || DIR;

const mb = (bytes: number): number => Math.round((bytes / 1_000_000) * 10) / 10;

/** The kind of prose a real deliberation carries, long enough for one entry. */
const PROSE = 'the body is thirsty and the bank is down the slope, across the meadow. '.repeat(400);

/** An entry shaped like a real deliberation, sized to about `kb` kilobytes. */
function entryOf(n: number, kb: number): string {
  const seen = Array.from({ length: 40 }, (_, i) => `body-${(n * 7 + i) % 97}`);
  const base = {
    tick: n * 10,
    bodyId: `b${n}`,
    kind: 'intention',
    model: 'openrouter/free',
    latencyMs: 400 + (n % 900),
    via: 'model',
    input: { need: 'water', place: { x: 120 + (n % 300), y: -44 }, seen, prose: '' },
    answer: '',
    intention: { verb: 'drink', place: { x: 120 + (n % 300), y: -44 } },
    accepted: n % 5 !== 0,
    reason: null,
  };
  // Sized in one pass: the prose is cut to what the JSON is missing, so building
  // the record is linear and the run measures the rewrite, not `JSON.stringify`.
  const missing = Math.max(0, Math.round(kb * 1000) - JSON.stringify(base).length);
  base.input.prose = PROSE.slice(0, Math.floor(missing * 0.8));
  base.answer = PROSE.slice(0, missing - Math.floor(missing * 0.8));
  return JSON.stringify(base);
}

/** The bytes the `entry` column holds (characters counted as bytes via CAST). */
function entryBytes(store: Store, worldId: string): number {
  const row = store.db
    .prepare('SELECT SUM(length(CAST(entry AS BLOB))) AS n FROM decision_journal WHERE world_id = ?')
    .get(worldId) as unknown as { n: number | null };
  return row?.n ?? 0;
}

/** How many rows are still the old plaintext shape. */
function plaintextRows(store: Store, worldId: string): number {
  const row = store.db
    .prepare("SELECT COUNT(*) AS n FROM decision_journal WHERE world_id = ? AND typeof(entry) = 'text'")
    .get(worldId) as unknown as { n: number };
  return row?.n ?? 0;
}

mkdirSync(DIR, { recursive: true });
mkdirSync(SNAP_DIR, { recursive: true });
const store = new Store(join(DIR, 'world.db'), undefined);
const world = 'society';
const at = Date.now();

process.stdout.write(`rows ${ROWS} x ~${KB} kB, budget ${BUDGET_ROWS} rows / ${BUDGET_MS} ms\n`);

// The record as a world before session 134 wrote it: plain JSON in `entry`.
{
  const insert = store.db.prepare(
    'INSERT INTO decision_journal (world_id, seq, tick, kind, entry, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  );
  store.db.exec('BEGIN');
  for (let i = 0; i < ROWS; i++) insert.run(world, i, i * 10, 'intention', entryOf(i, KB), at);
  store.db.exec('COMMIT');
}

const bytesBefore = entryBytes(store, world);
const digestBefore = store.foldJournal(world, 0, store.countJournal(world), journalDigestOf);
store.snapshotTo(join(SNAP_DIR, 'before.db'));
const fileBefore = statSync(join(SNAP_DIR, 'before.db')).size;

// The rewrite, exactly as a save runs it.
let passes = 0;
let msTotal = 0;
let msWorst = 0;
let rowsReclaimed = 0;
let kept = 0;
for (let guard = 0; guard < 10_000; guard++) {
  const started = Date.now();
  const pass = store.reclaimJournal(world, { rows: BUDGET_ROWS, ms: BUDGET_MS });
  const cost = Date.now() - started;
  passes++;
  msTotal += cost;
  msWorst = Math.max(msWorst, cost);
  rowsReclaimed += pass.reclaimed;
  kept += pass.kept;
  if (pass.done) break;
}

const bytesAfter = entryBytes(store, world);
const digestAfter = store.foldJournal(world, 0, store.countJournal(world), journalDigestOf);
const remainingText = plaintextRows(store, world);
store.snapshotTo(join(SNAP_DIR, 'after.db'));
const fileAfter = statSync(join(SNAP_DIR, 'after.db')).size;
const check = store.db.prepare('PRAGMA integrity_check').get() as unknown as { integrity_check?: string };

const pct = (before: number, after: number): string => `${Math.round((1 - after / before) * 1000) / 10} %`;
const report = [
  `entry column   ${mb(bytesBefore)} MB -> ${mb(bytesAfter)} MB  (${pct(bytesBefore, bytesAfter)} smaller)`,
  `vacuum file    ${mb(fileBefore)} MB -> ${mb(fileAfter)} MB  (${pct(fileBefore, fileAfter)} smaller)`,
  `rows           ${ROWS} rewritten ${rowsReclaimed}, left text on purpose ${kept}, still text ${remainingText}`,
  `passes         ${passes} saves (window ${BUDGET_ROWS} rows, clock ${BUDGET_MS} ms)`,
  `pass cost      mean ${Math.round((msTotal / passes) * 10) / 10} ms, worst ${msWorst} ms, total ${(msTotal / 1000).toFixed(1)} s`,
  `throughput     ${Math.round((rowsReclaimed / Math.max(1, msTotal)) * 1000)} rows/s`,
  `digest         ${digestBefore === digestAfter ? 'unchanged' : 'MOVED — a replay would read a different world'}`,
  `integrity      ${check?.integrity_check ?? 'no answer'}`,
].join('\n');
process.stdout.write(`${report}\n`);

if (!KEEP) {
  try { store.close(); } catch { /* already closed */ }
  rmSync(DIR, { recursive: true, force: true });
} else {
  try { store.close(); } catch { /* already closed */ }
  process.stdout.write(`kept ${DIR}\n`);
}
