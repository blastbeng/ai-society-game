import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Store, decodeJournalCell, encodeJournalCell } from '../src/db';

/**
 * The decision journal is the whole durable cost of an answer (the deployed
 * world measured 382 MB of 433 MB in this one table, 24.6 kB per entry), and the
 * `entry` column now stores the gzip of an entry's JSON when that is smaller.
 *
 * These tests pin the properties the storage must keep: an entry reads back to
 * the *exact* text it was written as (so a replay is unchanged), a plain string
 * row written before the change is still read as it is (so the migration is a
 * read of two shapes, never a rewrite of history), and a real save actually
 * writes the compressed cell. The digest of the world is the fold of that
 * decoded text — `persistence.test.ts` and `digest.test.ts` prove the fold
 * agrees with the in-memory `journalDigest` after a save and a boot, which is
 * the property this compression must not move.
 */

/** An entry shaped like a real deliberation: a long normalized input and answer. */
function bigEntry(n: number): string {
  return JSON.stringify({
    tick: n * 10,
    bodyId: `b${n}`,
    kind: 'intention',
    model: 'openrouter/free',
    latencyMs: 812,
    via: 'model',
    input: {
      need: 'water',
      place: { x: 120 + n, y: -44 },
      seen: Array.from({ length: 40 }, (_, i) => `body-${i}`),
      prose: 'the body is thirsty and the bank is down the slope, across the meadow. '.repeat(30),
    },
    answer: 'walk toward the water and drink. '.repeat(20),
    intention: { verb: 'drink', place: { x: 120 + n, y: -44 } },
    accepted: true,
    reason: null,
  });
}

describe('a decision-journal entry is stored losslessly', () => {
  it('keeps a big entry as gzip and gives back the exact text', () => {
    const json = bigEntry(1);
    const cell = encodeJournalCell(json);
    expect(cell).toBeInstanceOf(Uint8Array);
    // The whole point: the stored bytes are smaller than the text.
    expect((cell as Uint8Array).length).toBeLessThan(Buffer.byteLength(json, 'utf8'));
    // And lossless to the character — a replay reads the same JSON.
    expect(decodeJournalCell(cell)).toBe(json);
  });

  it('leaves a tiny entry as text, so a small row does not pay for a gzip header', () => {
    const json = JSON.stringify({ n: 1, kind: 'intention' });
    expect(typeof encodeJournalCell(json)).toBe('string');
  });

  it('reads a plain row written before compression as it is', () => {
    const json = bigEntry(2);
    expect(decodeJournalCell(json)).toBe(json);
  });

  it('round-trips every string, including non-ASCII and quotes', () => {
    const json = JSON.stringify({ said: 'il fiume è vicino «là» — 42\n\t"x"' });
    expect(decodeJournalCell(encodeJournalCell(json))).toBe(json);
  });
});

describe('a save writes the compressed cell, and the record still reads back', () => {
  let dir: string;
  let store: Store;

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'ais-journal-z-'));
    store = new Store(join(dir, 'world.db'));
  });

  afterAll(() => {
    try { store.db.close(); } catch { /* already closed */ }
    rmSync(dir, { recursive: true, force: true });
  });

  it('stores a big entry as a blob smaller than its text, and reads it back equal', () => {
    const entry = { tick: 10, kind: 'intention', input: { prose: 'x'.repeat(4_000) } };
    store.appendJournal('w', 0, [entry], Date.now());
    const row = store.db
      .prepare('SELECT typeof(entry) AS ty, length(entry) AS len FROM decision_journal WHERE world_id = ? AND seq = 0')
      .get('w') as unknown as { ty: string; len: number };
    expect(row.ty).toBe('blob');
    expect(row.len).toBeLessThan(Buffer.byteLength(JSON.stringify(entry), 'utf8'));
    // The record, read through the store, is the entry unchanged.
    expect((store.readJournal('w') as unknown[])[0]).toEqual(entry);
  });

  it('still reads a row written before compression as plain text', () => {
    const plain = JSON.stringify({ tick: 0, kind: 'intention' });
    store.db
      .prepare('INSERT INTO decision_journal (world_id, seq, tick, kind, entry, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run('legacy', 0, 0, 'intention', plain, Date.now());
    expect((store.readJournal('legacy') as unknown[])[0]).toEqual(JSON.parse(plain));
  });
});
