import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Store, encodeJournalCell } from '../src/db';
import { journalDigestOf } from '../src/sim';

/**
 * The 382 MB the deployed world carried lived in the plaintext rows of
 * `decision_journal` — entries written before session 134, which only changed
 * what *new* entries look like. SQLite never shrinks a page by itself, so the
 * history gets lighter only if it is rewritten, and `VACUUM INTO` (which the
 * backup already takes) is what turns the freed pages into a smaller file.
 *
 * `Store.reclaimJournal` is that rewrite, one budgeted window of rows per save.
 * These tests pin the four properties that make it safe to run inside a save:
 *
 * - **lossless**: every entry still reads back as the exact JSON it was written
 *   as, and the fold that produces the world's digest does not move — a replay is
 *   the same world before and after;
 * - **bounded**: a pass examines at most the window asked, stops at the clock, and
 *   resumes from a cursor that is a row of `settings`, so a boot does not rescan
 *   the record;
 * - **it does not thrash**: a row a gzip cannot shrink is left text and passed
 *   over once, not looked at again on every save;
 * - **nothing is cut**: the number of rows never changes.
 */

/** An entry shaped like a real deliberation: a long normalized input and answer. */
function bigEntry(n: number): unknown {
  return {
    tick: n * 10,
    bodyId: `b${n}`,
    kind: 'intention',
    model: 'openrouter/free',
    input: { seen: Array.from({ length: 40 }, (_, i) => `body-${i}`), prose: 'the body is thirsty. '.repeat(40) },
    answer: 'walk toward the water and drink. '.repeat(20),
    intention: { verb: 'drink' },
    accepted: true,
  };
}

/** A row written the way the world wrote them before session 134: plain JSON. */
function writeLegacy(store: Store, worldId: string, seq: number, entry: unknown): void {
  store.db
    .prepare('INSERT INTO decision_journal (world_id, seq, tick, kind, entry, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(worldId, seq, 0, 'intention', JSON.stringify(entry), Date.now());
}

/** How an `entry` cell is stored: `text` (the old shape) or `blob` (the gzip). */
function shapeOf(store: Store, worldId: string, seq: number): string {
  const row = store.db
    .prepare('SELECT typeof(entry) AS ty FROM decision_journal WHERE world_id = ? AND seq = ?')
    .get(worldId, seq) as unknown as { ty: string };
  return row.ty;
}

/** The state hash a boot would continue from: the fold of the record's text. */
function digest(store: Store, worldId: string): string {
  return store.foldJournal(worldId, 0, store.countJournal(worldId), journalDigestOf);
}

describe('the journal’s plaintext history is rewritten in budgeted windows', () => {
  let dir: string;
  let store: Store;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'ais-journal-reclaim-'));
    store = new Store(join(dir, 'world.db'));
  });

  afterEach(() => {
    try { store.close(); } catch { /* already closed */ }
    rmSync(dir, { recursive: true, force: true });
  });

  it('rewrites a legacy row smaller and leaves the record — and the digest — identical', () => {
    for (let i = 0; i < 6; i++) writeLegacy(store, 'w', i, bigEntry(i));
    const before = {
      digest: digest(store, 'w'),
      rows: store.readJournal('w'),
      shapes: [0, 1, 2, 3, 4, 5].map((seq) => shapeOf(store, 'w', seq)),
    };
    expect(before.shapes.every((s) => s === 'text')).toBe(true);

    const pass = store.reclaimJournal('w', { rows: 100, ms: 5_000 });

    expect(pass.examined).toBe(6);
    expect(pass.reclaimed).toBe(6);
    expect(pass.kept).toBe(0);
    expect(pass.bytesSaved).toBeGreaterThan(0);
    expect(pass.done).toBe(true);
    // Every row is now the gzip, and each one is genuinely smaller on disk.
    for (let seq = 0; seq < 6; seq++) {
      expect(shapeOf(store, 'w', seq)).toBe('blob');
      const cell = store.db
        .prepare('SELECT length(entry) AS len FROM decision_journal WHERE world_id = ? AND seq = ?')
        .get('w', seq) as unknown as { len: number };
      expect(cell.len).toBeLessThan(Buffer.byteLength(JSON.stringify(bigEntry(seq)), 'utf8'));
    }
    // Lossless, and the same world: the entries read back equal and the fold a
    // boot continues from has not moved by a byte.
    expect(store.readJournal('w')).toEqual(before.rows);
    expect(digest(store, 'w')).toBe(before.digest);
    // Never a deletion: the record is the same length.
    expect(store.countJournal('w')).toBe(6);
  });

  it('examines at most the window it is given, and the next pass continues after it', () => {
    for (let i = 0; i < 5; i++) writeLegacy(store, 'w', i, bigEntry(i));
    const first = store.reclaimJournal('w', { rows: 2, ms: 5_000 });
    expect(first.from).toBe(0);
    expect(first.to).toBe(2);
    expect(first.examined).toBe(2);
    expect(first.reclaimed).toBe(2);
    expect(first.done).toBe(false);
    // The rows the window did not reach are untouched.
    expect(shapeOf(store, 'w', 2)).toBe('text');

    const second = store.reclaimJournal('w', { rows: 2, ms: 5_000 });
    expect(second.from).toBe(2);
    expect(second.to).toBe(4);

    const third = store.reclaimJournal('w', { rows: 2, ms: 5_000 });
    expect(third.to).toBe(5);
    expect(third.done).toBe(true);
    for (let seq = 0; seq < 5; seq++) expect(shapeOf(store, 'w', seq)).toBe('blob');
    // A world whose record is fully reclaimed has nothing left to do: no rows
    // examined, nothing written, and it stays done.
    const idle = store.reclaimJournal('w', { rows: 2, ms: 5_000 });
    expect(idle.examined).toBe(0);
    expect(idle.done).toBe(true);
  });

  it('stops at the clock between chunks, keeps what it did, and loses no work', () => {
    // More rows than one chunk: the pass reads the record in chunks of 32 and
    // consults the clock between them, so a pass is stopped on a chunk boundary
    // — never after a read that reclaimed nothing (the defect measured on the
    // game host: ~2 rows a minute, an hour to walk a window).
    for (let i = 0; i < 100; i++) writeLegacy(store, 'w', i, bigEntry(i));
    // A zero budget is the hardest clock: one whole chunk, then stop.
    const stopped = store.reclaimJournal('w', { rows: 100, ms: 0 });
    expect(stopped.examined).toBe(32);
    expect(stopped.reclaimed).toBe(32);
    expect(stopped.to).toBe(32);
    expect(stopped.done).toBe(false);
    expect(shapeOf(store, 'w', 31)).toBe('blob');
    expect(shapeOf(store, 'w', 32)).toBe('text');
    // The next pass starts at the row after the last chunk examined: the work the
    // clock cut short is never redone and never skipped.
    const next = store.reclaimJournal('w', { rows: 25, ms: 5_000 });
    expect(next.from).toBe(32);
    expect(next.reclaimed).toBe(25);
    expect(next.to).toBe(57);
  });

  it('leaves a row a gzip cannot shrink as text, and never looks at it twice', () => {
    const tiny = { n: 1, kind: 'intention' };
    writeLegacy(store, 'w', 0, tiny);
    writeLegacy(store, 'w', 1, bigEntry(1));
    const pass = store.reclaimJournal('w', { rows: 10, ms: 5_000 });
    expect(pass.examined).toBe(2);
    expect(pass.kept).toBe(1);
    expect(pass.reclaimed).toBe(1);
    // The short row is left exactly as it was — a gzip header would cost more
    // than it saves — and the record still reads back.
    expect(shapeOf(store, 'w', 0)).toBe('text');
    expect((store.readJournal('w') as unknown[])[0]).toEqual(tiny);
    // And it is behind the cursor: the next pass does not examine it again.
    const after = store.reclaimJournal('w', { rows: 10, ms: 5_000 });
    expect(after.examined).toBe(0);
    expect(after.done).toBe(true);
  });

  it('resumes after a boot from the cursor it put in the record, instead of rescanning it', () => {
    for (let i = 0; i < 6; i++) writeLegacy(store, 'w', i, bigEntry(i));
    expect(store.reclaimJournal('w', { rows: 2, ms: 5_000 }).to).toBe(2);
    store.close();

    const reopened = new Store(join(dir, 'world.db'));
    try {
      const pass = reopened.reclaimJournal('w', { rows: 2, ms: 5_000 });
      // The cursor is a row of `settings`, so a boot continues where the last
      // save stopped — it does not walk the reclaimed prefix again.
      expect(pass.from).toBe(2);
      expect(pass.to).toBe(4);
      // A failover that re-runs a committed window is idempotent: rewriting a
      // blob's row is not attempted, and the digest stays the same.
      const d = digest(reopened, 'w');
      reopened.reclaimJournal('w', { rows: 10, ms: 5_000 });
      expect(digest(reopened, 'w')).toBe(d);
    } finally {
      reopened.close();
    }
  });

  it('does nothing at all on a record that has no entries', () => {
    const pass = store.reclaimJournal('empty', { rows: 10, ms: 5_000 });
    expect(pass).toMatchObject({ from: 0, to: 0, examined: 0, reclaimed: 0, rows: 0, done: true });
    expect(store.getSetting('journal.reclaim.cursor.empty')).toBeNull();
  });

  it('keeps a save-compressed row alone: it is already the shape the pass wants', () => {
    // The shape `appendJournal` writes since session 134 — nothing to rewrite.
    const entry = bigEntry(9);
    store.appendJournal('w', 0, [entry], Date.now());
    expect(shapeOf(store, 'w', 0)).toBe('blob');
    const d = digest(store, 'w');
    const pass = store.reclaimJournal('w', { rows: 10, ms: 5_000 });
    expect(pass.examined).toBe(0);
    expect(pass.reclaimed).toBe(0);
    expect(digest(store, 'w')).toBe(d);
    // A sanity check on the encoder the pass relies on, for the same entry.
    expect(typeof encodeJournalCell(JSON.stringify(entry))).not.toBe('string');
  });
});
