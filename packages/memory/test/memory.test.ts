import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { memoryId, openMemory, searchTerms, type MemoryRecord, type MemoryStore } from '../src/index';

/**
 * The episodic memory of a body, as a store.
 *
 * What is proven here is the four things the world asks of a mind's memory: a
 * record can be written and read back whole; a search finds it by its words and
 * only for the body that holds it; an empty (or hostile) query is not an error;
 * and a mind's memory survives the process that wrote it.
 */

let dir: string;
let store: MemoryStore;

function record(over: Partial<MemoryRecord> = {}): MemoryRecord {
  const base = {
    worldId: 'w1',
    bodyId: 'b1',
    at: 100,
    kind: 'talk',
    about: 'b2',
    place: { x: 12, y: 30 },
    text: 'the other one asked for water and gave none',
    salience: 0.4,
    provenance: 'talk',
  } as Omit<MemoryRecord, 'id'>;
  const merged = { ...base, ...over };
  return { id: memoryId(merged), ...merged };
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'ais-memory-'));
  store = openMemory(join(dir, 'memory.db'));
});

afterEach(() => {
  store.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('a body remembers what happened to it', () => {
  it('writes a memory and reads it back whole, place and provenance included', () => {
    const rec = record();
    store.remember(rec);
    const back = store.read(rec.id);
    expect(back).toEqual(rec);
    expect(store.count('b1')).toBe(1);
    expect(store.count()).toBe(1);
  });

  it('finds a memory by a word in it, and only for the body that holds it', () => {
    store.remember(record({ bodyId: 'b1', text: 'a wolf at the water' }));
    store.remember(record({ bodyId: 'b2', at: 200, text: 'a wolf at the water' }));
    store.remember(record({ bodyId: 'b1', at: 300, text: 'a long drink at noon' }));

    const mine = store.recall('b1', 'wolf');
    expect(mine).toHaveLength(1);
    expect(mine[0].bodyId).toBe('b1');
    expect(store.recall('b2', 'wolf')).toHaveLength(1);
    expect(store.recall('b3', 'wolf')).toHaveLength(0);
  });

  it('breaks a tie between equally matching memories by what mattered, then by when', () => {
    store.remember(record({ at: 10, text: 'the river in the rain', salience: 0.2 }));
    store.remember(record({ at: 20, text: 'the river in the rain', salience: 0.9 }));
    store.remember(record({ at: 30, text: 'the river in the rain', salience: 0.2 }));
    const hits = store.recall('b1', 'river');
    expect(hits).toHaveLength(3);
    expect(hits[0].salience).toBe(0.9);
    expect(hits[1].at).toBe(30);
    expect(hits[2].at).toBe(10);
  });

  it('answers an empty query with the most recent, not with an error', () => {
    store.remember(record({ at: 5, text: 'first' }));
    store.remember(record({ at: 50, text: 'last' }));
    const recent = store.recall('b1', '   ');
    expect(recent.map((r) => r.text)).toEqual(['last', 'first']);
    expect(store.recent('b1')[0].text).toBe('last');
  });

  it('never lets the query reach the index as syntax', () => {
    store.remember(record({ text: 'ash on the wind' }));
    // A quote, a star, a paren and a boolean operator: all of it is words or
    // nothing, and none of it can throw.
    expect(() => store.recall('b1', '"ash" OR * NEAR( AND (')).not.toThrow();
    expect(store.recall('b1', '"ash" OR * NEAR( AND (')[0]?.text).toBe('ash on the wind');
    expect(store.recall('b1', '*** ( ( ( ')).toHaveLength(1);
    expect(searchTerms('*** ( ( ( ')).toBeNull();
    expect(searchTerms('ash wind')).toBe('"ash"* OR "wind"*');
  });

  it('writes the same memory twice as one memory', () => {
    const rec = record();
    store.remember(rec);
    store.remember({ ...rec, id: rec.id, salience: 0.7 });
    expect(store.count('b1')).toBe(1);
    // The last write wins: a memory recalled more strongly is the same memory.
    expect(store.read(rec.id)?.salience).toBe(0.7);
    // The id is what the memory is: a different sentence is a different memory.
    store.remember(record({ text: 'a different sentence' }));
    expect(store.count('b1')).toBe(2);
  });

  it('writes a batch in one transaction, and writes nothing when the batch is empty', () => {
    store.rememberAll([record({ at: 1 }), record({ at: 2 }), record({ at: 3, kind: 'death' })]);
    expect(store.count('b1')).toBe(3);
    expect(store.recall('b1', 'water', { kinds: ['death'] })).toHaveLength(1);
    expect(store.recall('b1', 'water', { kinds: ['injury'] })).toHaveLength(0);
    store.rememberAll([]);
    expect(store.count()).toBe(3);
  });

  it('filters by kind without inventing a vocabulary for it', () => {
    store.remember(record({ kind: 'death', text: 'the one who fell' }));
    store.remember(record({ kind: 'talk', text: 'the one who fell' }));
    expect(store.recall('b1', 'fell', { kinds: ['death'] })).toHaveLength(1);
    expect(store.recall('b1', 'fell', { kinds: ['death', 'talk'] })).toHaveLength(2);
    // An unknown kind is a kind with no records, not an error.
    expect(store.recall('b1', 'fell', { kinds: ['anything'] })).toHaveLength(0);
  });

  it('forgets one memory, or everything a body knew', () => {
    const one = record({ at: 1 });
    store.remember(one);
    store.remember(record({ at: 2 }));
    store.remember(record({ bodyId: 'b2', at: 3 }));
    store.forget(one.id);
    expect(store.read(one.id)).toBeNull();
    expect(store.count('b1')).toBe(1);
    store.forgetBody('b1');
    expect(store.count('b1')).toBe(0);
    expect(store.count('b2')).toBe(1);
  });

  /**
   * A world that was reset is another world, and its people's lives go with it.
   *
   * A body's id is the seed and its index, so a reset to the same seed brings the
   * same ids back: a new band would open a sheet and read the death of somebody
   * who never lived in that world. The deployed store held rows of four
   * incarnations of the same world when this was found (session 75).
   */
  it('forgets a whole world, and only that world', () => {
    store.remember(record({ worldId: 'w1', bodyId: 'b1', at: 1 }));
    store.remember(record({ worldId: 'w1', bodyId: 'b2', at: 2 }));
    store.remember(record({ worldId: 'w2', bodyId: 'b1', at: 3 }));
    expect(store.count('b1')).toBe(2);
    store.forgetWorld('w1');
    expect(store.read(record({ worldId: 'w1', bodyId: 'b1', at: 1 }).id)).toBeNull();
    // The other world keeps everything it lived, under the very same body id.
    expect(store.count()).toBe(1);
    expect(store.recent('b1')[0].worldId).toBe('w2');
    // And a forgotten world's own search is empty, not an error.
    expect(store.recall('b2', 'water')).toHaveLength(0);
  });

  it('survives the process that wrote it', () => {
    const file = join(dir, 'persist.db');
    const first = openMemory(file);
    first.remember(record({ text: 'a night in the cold' }));
    first.close();
    const second = openMemory(file);
    expect(second.recall('b1', 'cold')[0]?.text).toBe('a night in the cold');
    second.close();
  });
});

/**
 * A memory is a **fact** and the sentence is the reader's.
 *
 * The store used to hold `"Aru died of thirst"` and nothing else, so an Italian
 * reading the sheet of their own person met an English line: the language of the
 * world was decided once, at the write, for every reader it would ever have. The
 * record now carries the facts (`{ name, cause, sex }`) next to the sentence, and
 * the interface composes the words. What is proven here is the store's half of
 * that contract: the bag is written and read back whole, a row without one is
 * honestly without one, and a store from before the bag gains the column without
 * losing a single row of it.
 */
describe('a memory keeps the facts, not only the sentence', () => {
  it('writes the bag and reads it back whole, through every road into the store', () => {
    const rec = record({
      kind: 'death',
      text: 'Aru died of dehydration',
      facts: { name: 'Aru', cause: 'dehydration', sex: 'female' },
    });
    store.remember(rec);
    const bag = { name: 'Aru', cause: 'dehydration', sex: 'female' };
    expect(store.read(rec.id)?.facts).toEqual(bag);
    expect(store.recent('b1')[0].facts).toEqual(bag);
    // The search still reads the sentence: the facts are not an index, and a
    // reader's language is not a search key.
    expect(store.recall('b1', 'dehydration')[0].facts).toEqual(bag);
    expect(store.recall('b1', 'Aru')[0].facts).toEqual(bag);
  });

  it('has no facts when none were written, and does not invent one', () => {
    const rec = record();
    store.remember(rec);
    expect(store.read(rec.id)?.facts).toBeUndefined();
    expect(store.recent('b1')[0].facts).toBeUndefined();
  });

  it('replaces the bag when the same memory is written again', () => {
    const rec = record({ kind: 'death', facts: { cause: 'cold' } });
    store.remember(rec);
    store.remember({ ...rec, facts: { cause: 'hypothermia', name: 'Aru' } });
    expect(store.count('b1')).toBe(1);
    expect(store.read(rec.id)?.facts).toEqual({ cause: 'hypothermia', name: 'Aru' });
  });

  it('keeps the facts of one body out of another body\'s search', () => {
    store.remember(record({ bodyId: 'b1', kind: 'death', facts: { name: 'Aru', cause: 'age' } }));
    store.remember(record({ bodyId: 'b2', kind: 'death', facts: { name: 'Nemi', cause: 'cold' } }));
    expect(store.recent('b2')[0].facts?.name).toBe('Nemi');
    expect(store.recent('b1')[0].facts?.name).toBe('Aru');
  });

  it('adds the column to a store written before it existed, and loses nothing', () => {
    // The table as the previous build made it: no `facts`, one row in it.
    const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as {
      DatabaseSync: new (file: string) => {
        exec(sql: string): void;
        prepare(sql: string): { run(...args: unknown[]): unknown };
        close(): void;
      };
    };
    const file = join(dir, 'legacy.db');
    const old = new DatabaseSync(file);
    old.exec(`
      CREATE TABLE memory (
        id TEXT PRIMARY KEY, world TEXT NOT NULL, body TEXT NOT NULL, at INTEGER NOT NULL,
        kind TEXT NOT NULL, about TEXT, place TEXT NOT NULL DEFAULT '',
        salience REAL NOT NULL DEFAULT 0, provenance TEXT NOT NULL DEFAULT '', text TEXT NOT NULL
      );
      CREATE VIRTUAL TABLE memory_fts USING fts5(text, content='memory', content_rowid='rowid');
    `);
    old.prepare(
      `INSERT INTO memory (id, world, body, at, kind, about, place, salience, provenance, text)
       VALUES ('old-1', 'w1', 'b1', 60, 'death', 'b2', '', 0.5, 'death', 'Nemi died of the cold')`,
    ).run();
    old.close();

    const upgraded = openMemory(file);
    const kept = upgraded.read('old-1');
    expect(kept?.text).toBe('Nemi died of the cold');
    // A row written before the bag has none: the interface falls back to the
    // sentence, and the store does not rewrite a life it was not asked to.
    expect(kept?.facts).toBeUndefined();
    upgraded.remember(record({ bodyId: 'b1', kind: 'death', facts: { name: 'Aru', cause: 'age' } }));
    expect(upgraded.recent('b1')[0].facts).toEqual({ name: 'Aru', cause: 'age' });
    expect(upgraded.count('b1')).toBe(2);
    upgraded.close();
  });
});
