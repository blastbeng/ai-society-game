/**
 * The episodic memory of a body: what happened, to whom, where, and when.
 *
 * This package knows nothing about the world. It stores *records* — a body, a
 * minute of the world, a kind, a few words of text, a place — and it answers two
 * questions about them: "what of this body is about X" (a word search) and "what
 * did this body live last" (in order). Everything that gives a record meaning is
 * written by the caller: `kind` is a free string and not an enum, because the
 * kinds of thing that can happen to a person are the world's business, and a
 * table of them in the engine would be cultural content written by hand.
 *
 * It is a separate file from the world's own database, and deliberately so: the
 * snapshot is the world and must stay small and whole, while a mind's memories
 * grow with the life it lives, every hour of it, for a population with no cap.
 * The two have different shapes of growth and different reasons to be rewritten,
 * so they are two files.
 *
 * The words are indexed by SQLite's FTS5, the same one that makes the chronicle
 * searchable, in its *external content* form: the table is the truth and the
 * index is a shadow of it, kept in step by triggers. That is what lets a memory
 * be found in a body's store with a normal key lookup rather than by scanning.
 */

import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { DatabaseSync as DatabaseSyncCtor } from 'node:sqlite';

type DatabaseSyncHandle = InstanceType<typeof DatabaseSyncCtor>;

/**
 * `node:sqlite` is loaded through `process.getBuiltinModule` for the same reason
 * the server does it: bundlers and the test runner predate the builtin and would
 * try to resolve it as a package. It is the module Node ships.
 */
const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as {
  DatabaseSync: typeof DatabaseSyncCtor;
};

/** One thing that happened to one body, as that body keeps it. */
export interface MemoryRecord {
  /**
   * A stable id. Two records with the same id are one memory: writing it again
   * replaces it, which is what lets a caller build an id out of what the memory
   * *is* (see `memoryId`) instead of tracking a counter.
   */
  id: string;
  /** The world it happened in. A memory belongs to one world and never moves. */
  worldId: string;
  /** Whose memory it is. */
  bodyId: string;
  /** The simulated minute of the world it happened at. */
  at: number;
  /**
   * What kind of thing it was, in the caller's own vocabulary ('death', 'talk',
   * 'injury', or anything the world comes to call it). Free text on purpose: an
   * enum here would be a catalogue of experiences written into the engine.
   */
  kind: string;
  /** Who or what it was about — usually a body's id, sometimes a place's. */
  about: string | null;
  /** Where the body was, in tiles, or null when it does not matter. */
  place: { x: number; y: number } | null;
  /**
   * The facts the memory is *about*, as short strings in the engine's own
   * vocabulary — never a sentence. A death is `{ name, cause, sex }`, an exchange
   * is `{ name, said }`.
   *
   * It exists because a sentence has a language and a reader has one too: the
   * store used to hold `"Aru died of thirst"` and an Italian reader met an
   * English line about their own person. `text` is not gone — it is what the
   * search index is made of, and what a row written before this bag existed
   * still says — but a reader that finds the facts composes its own words from
   * them, and the store never again decides which language the world is read in.
   */
  facts?: Record<string, string>;
  /** The memory in the body's own terms: a sentence the caller composed. */
  text: string;
  /**
   * How much it mattered, 0..1. It is a *retrieval* weight — what a mind reaches
   * for first — and never a score for anybody: nothing accumulates it, nothing
   * grades it, and forgetting a thing does not make the world smaller.
   */
  salience: number;
  /** Which mechanism wrote it, so a record can be explained: 'death', 'talk', 'llm'. */
  provenance: string;
}

/** What a search may ask for. */
export interface RecallOptions {
  /** How many records at most. */
  limit?: number;
  /** Keep only records of these kinds. */
  kinds?: readonly string[];
}

/** The store, as the server sees it. */
export interface MemoryStore {
  /**
   * The file this store is open on, as it was given.
   *
   * A body's memories never travel, so which file a store is open on is part of
   * what a caller has to know: it is how a process can see that two worlds were
   * not handed one store, and how a deployment can check that a test run did not
   * open the store of the world it ships.
   */
  readonly file: string;
  /** Write one memory. The same id twice is the same memory. */
  remember(record: MemoryRecord): void;
  /** Write several, in one transaction: a death is one act, not N writes. */
  rememberAll(records: readonly MemoryRecord[]): void;
  /**
   * What this body remembers about `query`, best match first. An empty query is
   * not an error and not a full scan of the world: it returns the most recent,
   * which is what a mind reaches for when it is not looking for anything.
   */
  recall(bodyId: string, query: string, opts?: RecallOptions): MemoryRecord[];
  /** The last things this body lived, newest first. */
  recent(bodyId: string, opts?: RecallOptions): MemoryRecord[];
  /** How many memories this body has, or how many the store holds. */
  count(bodyId?: string): number;
  /** Drop one memory by id (a memory can be wrong, and a mind can lose it). */
  forget(id: string): void;
  /** Drop everything one body remembers — a life that ended with nobody to tell. */
  forgetBody(bodyId: string): void;
  /**
   * Drop everything a **world** remembers — every mind in it.
   *
   * A world that was reset is a new world: its seed, its ground, its band and its
   * chronicle are new, and the memories of the people who lived there belonged to
   * a life the new one has not lived. They must go with it, because a body's id is
   * derived from the seed and the index — reset a world to the same seed and the
   * same ids come back, so the new band would open the sheet of a person and read
   * the death of somebody who never existed here. (Found in session 75, in the
   * deployed store: 844 rows of several incarnations of the same world.)
   */
  forgetWorld(worldId: string): void;
  /** One record by id, or null: how a caller explains what a body holds. */
  read(id: string): MemoryRecord | null;
  close(): void;
}

const COLUMNS = 'id, world, body, at, kind, about, place, salience, provenance, text, facts';

function rowToRecord(row: Record<string, unknown>): MemoryRecord {
  let place: { x: number; y: number } | null = null;
  if (typeof row.place === 'string' && row.place) {
    try { place = JSON.parse(row.place) as { x: number; y: number }; } catch { place = null; }
  }
  let facts: Record<string, string> | undefined;
  if (typeof row.facts === 'string' && row.facts) {
    try {
      const bag = JSON.parse(row.facts) as unknown;
      // A bag that is not a bag is not a memory's facts: the record is still
      // readable, and its text still says what it said.
      if (bag && typeof bag === 'object' && !Array.isArray(bag)) {
        facts = Object.fromEntries(
          Object.entries(bag as Record<string, unknown>)
            .filter(([, v]) => typeof v === 'string')
            .map(([k, v]) => [k, v as string]),
        );
        if (Object.keys(facts).length === 0) facts = undefined;
      }
    } catch { facts = undefined; }
  }
  const record: MemoryRecord = {
    id: String(row.id),
    worldId: String(row.world),
    bodyId: String(row.body),
    at: Number(row.at),
    kind: String(row.kind),
    about: row.about == null ? null : String(row.about),
    place,
    text: String(row.text),
    salience: Number(row.salience),
    provenance: String(row.provenance),
  };
  // Absent, not null: a row written before facts existed simply has none, and a
  // reader must be able to tell "no facts" from "facts that are empty".
  if (facts) record.facts = facts;
  return record;
}

/**
 * The search terms of a query, as an FTS5 expression.
 *
 * The user's text never reaches the query as syntax: quotes, `*`, `NEAR(` and
 * the operators of the index are stripped by keeping only the words, and each
 * word is quoted and prefix-matched. A query of nothing but punctuation asks for
 * nothing, and the caller falls back to the most recent memories.
 */
export function searchTerms(query: string): string | null {
  const words = query
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .map((w) => w.trim())
    .filter((w) => w.length >= 2)
    .slice(0, 12);
  if (!words.length) return null;
  return words.map((w) => `"${w}"*`).join(' OR ');
}

/**
 * An id built out of what a memory is, so writing the same memory twice is
 * writing it once: the same world, the same body, the same minute, the same
 * kind, the same words. It is a hash and not a counter, so a replay rebuilt from
 * the same history produces the same ids and a store can be compared across runs.
 */
export function memoryId(record: Omit<MemoryRecord, 'id'>): string {
  return createHash('sha1')
    .update(`${record.worldId}|${record.bodyId}|${Math.round(record.at)}|${record.kind}|${record.about ?? ''}|${record.text}`)
    .digest('hex')
    .slice(0, 24);
}

/** Open (or create) the memory store at `file`. */
export function openMemory(file: string): MemoryStore {
  mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode=WAL;');
  db.exec('PRAGMA synchronous=NORMAL;');
  // The table is the truth: one row per memory, keyed by id, with the two
  // orders a mind asks for (a body's last minutes, a body's kinds).
  db.exec(`
    CREATE TABLE IF NOT EXISTS memory (
      id TEXT PRIMARY KEY,
      world TEXT NOT NULL,
      body TEXT NOT NULL,
      at INTEGER NOT NULL,
      kind TEXT NOT NULL,
      about TEXT,
      place TEXT NOT NULL DEFAULT '',
      salience REAL NOT NULL DEFAULT 0,
      provenance TEXT NOT NULL DEFAULT '',
      text TEXT NOT NULL,
      facts TEXT NOT NULL DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS memory_body_at ON memory(body, at DESC);
    CREATE INDEX IF NOT EXISTS memory_body_kind ON memory(body, kind);
    CREATE VIRTUAL TABLE IF NOT EXISTS memory_fts USING fts5(
      text,
      content='memory',
      content_rowid='rowid',
      tokenize='unicode61 remove_diacritics 2'
    );
    CREATE TRIGGER IF NOT EXISTS memory_ai AFTER INSERT ON memory BEGIN
      INSERT INTO memory_fts(rowid, text) VALUES (new.rowid, new.text);
    END;
    CREATE TRIGGER IF NOT EXISTS memory_ad AFTER DELETE ON memory BEGIN
      INSERT INTO memory_fts(memory_fts, rowid, text) VALUES ('delete', old.rowid, old.text);
    END;
    CREATE TRIGGER IF NOT EXISTS memory_au AFTER UPDATE ON memory BEGIN
      INSERT INTO memory_fts(memory_fts, rowid, text) VALUES ('delete', old.rowid, old.text);
      INSERT INTO memory_fts(rowid, text) VALUES (new.rowid, new.text);
    END;
  `);
  // A store written by an older build has the same table without `facts`. The
  // column is added in place, and every existing row keeps an empty bag: it is
  // not rewritten, because a memory is what it was when it was lived, and the
  // sentence it already holds is still true — only no longer the only reading of
  // it. (The interface falls back to that sentence when there are no facts.)
  const columns = db.prepare('PRAGMA table_info(memory)').all() as Array<{ name?: unknown }>;
  if (!columns.some((column) => column.name === 'facts')) {
    db.exec("ALTER TABLE memory ADD COLUMN facts TEXT NOT NULL DEFAULT ''");
  }
  // An upsert and not `INSERT OR REPLACE`: a replace deletes the old row without
  // firing the delete trigger (SQLite only fires it with recursive_triggers on),
  // and the index would keep the words of the memory it replaced.
  const insert = db.prepare(`
    INSERT INTO memory (${COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      world = excluded.world, body = excluded.body, at = excluded.at, kind = excluded.kind,
      about = excluded.about, place = excluded.place, salience = excluded.salience,
      provenance = excluded.provenance, text = excluded.text, facts = excluded.facts
  `);
  const one = db.prepare(`SELECT ${COLUMNS} FROM memory WHERE id = ?`);
  const byBodyCount = db.prepare('SELECT COUNT(*) AS n FROM memory WHERE body = ?');
  const allCount = db.prepare('SELECT COUNT(*) AS n FROM memory');
  const drop = db.prepare('DELETE FROM memory WHERE id = ?');
  const dropBody = db.prepare('DELETE FROM memory WHERE body = ?');
  const dropWorld = db.prepare('DELETE FROM memory WHERE world = ?');

  const run = (record: MemoryRecord): void => {
    insert.run(
      record.id,
      record.worldId,
      record.bodyId,
      Math.round(record.at),
      record.kind,
      record.about,
      record.place ? JSON.stringify(record.place) : '',
      record.salience,
      record.provenance,
      record.text,
      record.facts && Object.keys(record.facts).length ? JSON.stringify(record.facts) : '',
    );
  };

  const kindsClause = (kinds: readonly string[] | undefined): string =>
    kinds && kinds.length ? ` AND m.kind IN (${kinds.map(() => '?').join(', ')})` : '';

  return {
    // Reported back so a caller can see which file a world's memories are in.
    file,
    remember(record) {
      run(record);
    },
    rememberAll(records) {
      if (!records.length) return;
      db.exec('BEGIN');
      try {
        for (const record of records) run(record);
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },
    recall(bodyId, query, opts = {}) {
      const limit = Math.max(1, Math.min(500, opts.limit ?? 20));
      const terms = searchTerms(query);
      if (!terms) return this.recent(bodyId, opts);
      const rows = db.prepare(`
        SELECT m.id, m.world, m.body, m.at, m.kind, m.about, m.place, m.salience, m.provenance, m.text, m.facts,
               bm25(memory_fts) AS rank
        FROM memory_fts JOIN memory m ON m.rowid = memory_fts.rowid
        WHERE memory_fts MATCH ? AND m.body = ?${kindsClause(opts.kinds)}
        ORDER BY rank ASC, m.salience DESC, m.at DESC, m.id ASC
        LIMIT ${limit}
      `).all(terms, bodyId, ...(opts.kinds ?? [])) as Array<Record<string, unknown>>;
      return rows.map(rowToRecord);
    },
    recent(bodyId, opts = {}) {
      const limit = Math.max(1, Math.min(500, opts.limit ?? 20));
      return (db.prepare(`
        SELECT m.id, m.world, m.body, m.at, m.kind, m.about, m.place, m.salience, m.provenance, m.text, m.facts
        FROM memory m WHERE m.body = ?${kindsClause(opts.kinds)}
        ORDER BY m.at DESC, m.salience DESC, m.id ASC
        LIMIT ${limit}
      `).all(bodyId, ...(opts.kinds ?? [])) as Array<Record<string, unknown>>).map(rowToRecord);
    },
    count(bodyId) {
      if (bodyId == null) return Number((allCount.get() as { n: number }).n);
      return Number((byBodyCount.get(bodyId) as { n: number }).n);
    },
    // `recall` with no terms calls `recent` through `this`, so the object is
    // built once and returned: a destructured copy would lose the method.
    forget(id) {
      drop.run(id);
    },
    forgetBody(bodyId) {
      dropBody.run(bodyId);
    },
    forgetWorld(worldId) {
      dropWorld.run(worldId);
    },
    read(id) {
      const row = one.get(id) as Record<string, unknown> | undefined;
      return row ? rowToRecord(row) : null;
    },
    close() {
      try { db.close(); } catch { /* already closed */ }
    },
  };
}
