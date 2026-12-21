import type { DatabaseSync as DatabaseSyncCtor } from 'node:sqlite';
type DatabaseSyncHandle = InstanceType<typeof DatabaseSyncCtor>;
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { dirname, join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { hashSeed } from '@ais/world';
import { hashPassword } from './auth';

/**
 * node:sqlite is loaded through `process.getBuiltinModule` instead of a static
 * import: bundlers and the test runner predate that builtin and would try to
 * resolve it as an npm package. The module is the same one Node ships.
 */
const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as {
  DatabaseSync: typeof DatabaseSyncCtor;
};

export interface UserRow {
  id: string;
  email: string;
  display_name: string;
  password_hash: string;
  role: 'admin' | 'user';
  status: string;
  must_change_password: number;
  totp_secret: string | null;
  totp_enabled: number;
  totp_pending: string | null;
  recovery_codes: string | null;
  created_at: number;
  /**
   * The master admin: the one account that owns the game's own configuration —
   * the model gateway above all — rather than one world. Kept in the database so
   * a future deployment can move it without a code change.
   */
  is_master: number;
}

export interface WorldRow {
  id: string;
  name: string;
  seed: number;
  owner_id: string;
  tick: number;
  speed: number;
  paused: number;
  sim_state: string;
  created_at: number;
  updated_at: number;
}

/**
 * One member of a world's hot state as it is stored: the JSON of one top-level
 * member (`bodies`, `policy`, `settlements`, …) and its place in the state's own
 * key order (`ord`).
 *
 * The order is kept so that a state read back from its parts serialises to the
 * same document, key for key and byte for byte, as the one document the old
 * layout held — which is what keeps the digest of the world unchanged across
 * the migration.
 */
export interface StatePart {
  part: string;
  ord: number;
  json: string;
}

export interface EventRow {
  id: number;
  world_id: string;
  tick: number;
  kind: string;
  severity: number;
  data: string;
  created_at: number;
}

/**
 * The two accounts a fresh world is bootstrapped with: one `admin` who owns the
 * initial world, one `user` who shares it.
 *
 * Who they are is **configuration, not code**: this repository is public, so it
 * ships placeholders (`owner@example.com`, `member@example.com`) and a
 * deployment names its own people in `.env` (`SEED_ADMIN_EMAIL`,
 * `SEED_ADMIN_NAME`, `SEED_MEMBER_EMAIL`, `SEED_MEMBER_NAME`). The addresses are
 * read on every bootstrap, and bootstrap is idempotent, so changing them
 * renames nobody: an account that already exists keeps its id, its password and
 * its role.
 */
function seedAccounts(): Array<{ email: string; displayName: string; role: 'admin' | 'user' }> {
  return [
    {
      email: (process.env.SEED_ADMIN_EMAIL || 'owner@example.com').toLowerCase(),
      displayName: process.env.SEED_ADMIN_NAME || 'owner',
      role: 'admin',
    },
    {
      email: (process.env.SEED_MEMBER_EMAIL || 'member@example.com').toLowerCase(),
      displayName: process.env.SEED_MEMBER_NAME || 'member',
      role: 'user',
    },
  ];
}

/** The two addresses a plain clone bootstraps when a deployment names none. */
const SEED_PLACEHOLDERS: ReadonlySet<string> = new Set(['owner@example.com', 'member@example.com']);

/**
 * The domains no message can ever reach: RFC 2606 and RFC 6761 reserve them for
 * documentation and tests, so an account whose address ends in one of them was
 * written by a harness, a fixture or a migration — never by a person who wanted
 * to sign in. `example.com` (and `.net`/`.org`) are here too: the two seed
 * placeholders live there, which is why the report below excludes the accounts
 * the world itself creates.
 */
function reservedAddress(email: string): boolean {
  const at = email.lastIndexOf('@');
  const domain = at >= 0 ? email.slice(at + 1).toLowerCase() : '';
  return domain === 'example.com' || domain === 'example.net' || domain === 'example.org'
    || domain === 'localhost'
    || /(?:^|\.)(?:example|invalid|test|localhost)$/.test(domain);
}

/**
 * An account the world did not create.
 *
 * The world creates accounts through its own door — bootstrap writes the seeded
 * pair with a timestamp, the API writes a registration with a timestamp — so a
 * row with `created_at = 0` was inserted by something that went around both, and
 * a row whose address is in a reserved TLD was inserted by a fixture. The
 * deployment found one on 2026-12-15 (`shot-user`, owner of the initial world,
 * inserted straight into the live database by a capture session); this report
 * exists so the next one is noticed the same day instead of months later. It
 * **reports**: it deletes nothing and changes nothing.
 */
export interface DebrisAccount {
  id: string;
  email: string;
  displayName: string;
  role: string;
  createdAt: number;
  reasons: Array<'created-at-zero' | 'reserved-address'>;
}

/** What the report means, in one sentence, said identically by the log, the API and the panel. */
export const DEBRIS_RULE =
  'an account of this world is created by its bootstrap or by its registration, never by a harness: '
  + 'remove these rows by hand (SQLite), and point the harness at a database of its own';

/**
 * How a `Store` is opened. `readOnly` is the *inspector's* door: a harness, a
 * probe or a verification script that has to read a world it does not own opens
 * it read-only, so reading a world can never become editing it (session 153).
 */
export interface StoreOptions {
  readOnly?: boolean;
}

/**
 * Addresses an account was once created under, and the address it is named by
 * now. They are the same person: a world bootstrapped before the spelling was
 * corrected holds the old row, and bootstrap would otherwise create a second
 * account for someone who already has one.
 *
 * Adoption renames the row in place — same id, same password hash, same role,
 * same status, same world membership — and only when the current address is not
 * already taken, so no second account is ever deleted.
 *
 * A deployment that had a misspelled address names it in
 * `SEED_MEMBER_LEGACY_EMAIL`; with nothing named, the pair is the documented
 * placeholder one and adoption is a no-op on a world that never had it.
 */
function legacyEmails(): ReadonlyArray<readonly [legacy: string, current: string]> {
  const legacy = (process.env.SEED_MEMBER_LEGACY_EMAIL || 'member.legacy@example.com').toLowerCase();
  const current = seedAccounts()[1].email;
  return legacy === current ? [] : [[legacy, current]];
}

/**
 * Open a world for reading and nothing else.
 *
 * A read-only store opens an existing database: it does not create the file, the
 * directory or the WAL, and it does not migrate or bootstrap. A missing file is
 * an error that names itself, because a caller that meant to copy a world and
 * mistyped the path must not believe it read one.
 */
function openReadOnly(dbFile: string): DatabaseSyncHandle {
  let db: DatabaseSyncHandle;
  try {
    db = new DatabaseSync(dbFile, { readOnly: true });
  } catch (err) {
    throw new Error(`cannot read ${dbFile}: ${(err as Error).message} — a read-only store opens a world that already exists and creates nothing`);
  }
  // The belt beside the braces: SQLite itself refuses a write, so a method of
  // this class that the caller should not have used fails loudly instead of
  // quietly changing a world somebody else is living in.
  db.exec('PRAGMA query_only=ON;');
  return db;
}

const INITIAL_WORLD_ID = 'society';

/** A row of JSON read back, with a broken row read as absent instead of fatal. */
function safeParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * How one decision-journal entry lives in the `entry` column of
 * `decision_journal`: the JSON string a replay reads, or its gzip when that is
 * smaller. A row written before session 134 is a plain string and is read as it
 * is, so making the durable world lighter is a *read* of two shapes and not a
 * rewrite of history.
 */
export type JournalCell = string | Uint8Array;

/**
 * The stored form of an entry's JSON: gzip when it pays, the text when it does
 * not (a short row would pay more in a gzip header than it saves). Lossless in
 * both directions, and the fold that makes the world's digest reads the decoded
 * text, so the bytes on disk never enter the hash — only the entry does.
 */
export function encodeJournalCell(json: string): JournalCell {
  const gz = gzipSync(Buffer.from(json, 'utf8'));
  return gz.length < Buffer.byteLength(json, 'utf8') ? gz : json;
}

/** The JSON an entry was written as, from either stored shape. */
export function decodeJournalCell(cell: JournalCell): string {
  return typeof cell === 'string' ? cell : gunzipSync(Buffer.from(cell)).toString('utf8');
}

/**
 * The `settings` row that holds how far the journal's re-encode has walked.
 *
 * It is a row and not a field of the runtime because it is a fact about the
 * *table*, not about the world: a boot that began at 0 would rescan the whole
 * record before it could say there was nothing left to do. It is storage
 * metadata — it is not in the snapshot and it is not in the digest, so a replay
 * of the same seed and journal produces the same state hash with it at any value.
 */
const JOURNAL_RECLAIM_CURSOR = 'journal.reclaim.cursor';

/**
 * How many rows of the journal one read of a reclaim pass takes at a time.
 *
 * It is not a knob: it is the granularity at which the pass can be *stopped*, and
 * it exists because a row can be 231 kB. A pass reads rows in chunks and asks the
 * clock between them, so the worst the clock can be overshot by is one chunk
 * (~7.4 MB read, ~0.3 s of gzip of the largest entries) and a pass that was
 * admitted always finishes at least one — the alternative, measured on the game
 * host, is a pass that spends its whole budget reading and reclaims nothing.
 */
const RECLAIM_CHUNK_ROWS = 32;

/** What one budgeted pass over the journal's plaintext history did. */
export interface JournalReclaim {
  /** The row window the pass set out to walk: `[from, to)`. */
  from: number;
  /** Where the next pass starts (the row after the last one examined). */
  to: number;
  /** Plaintext rows read. */
  examined: number;
  /** Rows whose text was replaced by a smaller gzip. */
  reclaimed: number;
  /** Rows left as text on purpose, because a gzip of them would be larger. */
  kept: number;
  /** Bytes the `entry` column lost: the text it held against the gzip it holds. */
  bytesSaved: number;
  /** Rows the record holds in all (its length, never a page). */
  rows: number;
  /** True when the pass reached the end of the record. */
  done: boolean;
}

function readSeedHashes(path: string | undefined): Record<string, string> {
  if (!path || !existsSync(path)) return {};
  try {
    const raw = JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>;
    // The file is written by hand (or by an account tool), so both shapes are
    // read: `{ "someone@example.org": "scrypt$…" }` and the wrapped
    // `{ "users": { … } }`. A wrapper that is silently skipped is the same as a
    // seed file that is not there — the hash would lose to a generated password
    // and nobody would know why.
    const table = isSeedTable(raw.users) ? raw.users : raw;
    const out: Record<string, string> = {};
    for (const [email, value] of Object.entries(table)) {
      if (typeof value === 'string' && value.startsWith('scrypt$')) out[email.toLowerCase()] = value;
    }
    return out;
  } catch {
    return {};
  }
}

function isSeedTable(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * The HS256 key and the key that encrypts TOTP secrets, read from or created at
 * `file`. A deployment sets `APP_SECRET`; a development run keeps a generated
 * secret beside its own world's database, mode 600, and reuses it so a restart
 * does not invalidate its sessions or its encrypted TOTP secrets.
 *
 * The file is named by the caller (`worldPaths`) rather than by `DATA_DIR`, so a
 * run that points at its own database cannot read or write the secret of the
 * world it is only testing.
 */
export function loadAppSecret(file: string): string {
  if (process.env.APP_SECRET && process.env.APP_SECRET.length >= 16) return process.env.APP_SECRET;
  mkdirSync(dirname(file), { recursive: true });
  if (existsSync(file)) {
    try {
      const value = readFileSync(file, 'utf8').trim();
      if (value.length >= 32) return value;
    } catch {
      /* fall through to a fresh secret */
    }
  }
  const secret = randomBytes(48).toString('base64');
  writeFileSync(file, secret, { mode: 0o600 });
  try { chmodSync(file, 0o600); } catch { /* best effort on odd filesystems */ }
  return secret;
}

export class Store {
  readonly db: DatabaseSyncHandle;
  readonly dataDir: string;
  readonly seedFile: string | undefined;
  /** Opened through the inspector's door: reads a world, can never write it. */
  readonly readOnly: boolean;

  /**
   * `seedFile` is the caller's, not the process's. A server used to write the
   * option into `process.env.USERS_SEED_FILE`, which made one instance's seed
   * file the seed file of every store the process opened afterwards — the same
   * fault as resolving a world's paths from the environment instead of from the
   * database. A deployment still names it in the environment, which is the
   * fallback when no caller names it.
   */
  constructor(dbFile: string, seedFile?: string, opts: StoreOptions = {}) {
    this.dataDir = dirname(dbFile);
    this.readOnly = opts.readOnly === true;
    this.seedFile = seedFile ?? process.env.USERS_SEED_FILE;
    /**
     * The inspector's door.
     *
     * A harness, a probe or a verification script reads a world it does not own
     * (`scripts/probe-llm.ts` asks the chain the question the deployment's own
     * saved settings would ask), and a world opened for *reading* must not be
     * written by the act of opening it. The normal door creates the directory,
     * sets WAL, migrates and runs bootstrap — every one of them a write, and
     * bootstrap is the one that once handed a world to `owner@example.com` on a
     * plain boot. This door creates nothing: no directory, no pragma, no
     * migration, no bootstrap, and `query_only` makes SQLite itself refuse every
     * statement that would change a row, so no method of this class can write by
     * being called.
     */
    if (this.readOnly) {
      this.db = openReadOnly(dbFile);
      return;
    }
    mkdirSync(this.dataDir, { recursive: true });
    this.db = new DatabaseSync(dbFile);
    this.db.exec('PRAGMA journal_mode=WAL;');
    this.db.exec('PRAGMA synchronous=NORMAL;');
    this.db.exec('PRAGMA foreign_keys=ON;');
    /**
     * The WAL file is truncated to this size after a checkpoint.
     *
     * Without it the file only ever grows to its high-water mark and stays there:
     * the deployed store held a **98.5 MB** `world.db-wal` beside its 100 MB
     * database (measured 2026-11-27, session 94), because every save appended a
     * 46 MB snapshot and the autocheckpoint reset the frames without shrinking the
     * file. The size of the file is not the cost of a write, but a WAL that is
     * always maximally long makes every recovery and every backup pay for a past
     * the world no longer writes. 16 MB is four frames of the largest save the
     * budget allows, and the checkpoint after a write brings the file back to it.
     */
    this.db.exec('PRAGMA journal_size_limit=16777216;');
    this.migrate();
    this.bootstrap();
  }

  private migrate(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active',
        must_change_password INTEGER NOT NULL DEFAULT 0,
        totp_secret TEXT,
        totp_enabled INTEGER NOT NULL DEFAULT 0,
        totp_pending TEXT,
        recovery_codes TEXT,
        created_at INTEGER NOT NULL,
        is_master INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS worlds (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        seed INTEGER NOT NULL,
        owner_id TEXT NOT NULL,
        tick REAL NOT NULL DEFAULT 0,
        speed REAL NOT NULL DEFAULT 1,
        paused INTEGER NOT NULL DEFAULT 0,
        sim_state TEXT NOT NULL DEFAULT '{}',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS world_access (
        world_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        role TEXT NOT NULL,
        PRIMARY KEY (world_id, user_id)
      );
      CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        world_id TEXT NOT NULL,
        tick REAL NOT NULL,
        kind TEXT NOT NULL,
        severity REAL NOT NULL,
        data TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS events_world_tick ON events(world_id, tick);
      -- The two ways the chronicle is paged: the record in its own order, and one
      -- kind of it. A page reads an index range; without these SQLite sorts the
      -- whole world's history to answer "the next ten, older than this one".
      CREATE INDEX IF NOT EXISTS events_world_id ON events(world_id, id);
      CREATE INDEX IF NOT EXISTS events_world_kind_id ON events(world_id, kind, id);
      CREATE TABLE IF NOT EXISTS audit (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        world_id TEXT,
        user_id TEXT,
        action TEXT NOT NULL,
        details TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      -- What was said to one body and what it answered: the inhabitant's own
      -- episodic memory of being addressed. It is history and it is *not* state:
      -- no body's decision reads it, so a replay of the same seed and journal
      -- reproduces the world without it. A world reset does not erase it.
      CREATE TABLE IF NOT EXISTS conversations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        world_id TEXT NOT NULL,
        body_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        tick REAL NOT NULL,
        said TEXT NOT NULL,
        answer TEXT NOT NULL,
        model TEXT,
        via TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS conversations_body ON conversations(world_id, body_id, id);
      -- Every act of the player on the world, as the constitution requires it:
      -- who, when, what, on whom, what it produced, and whether it can be undone.
      -- The matter a gift moved *is* state, so this table is also the journal a
      -- replay needs: seed + decision journal + these rows is the world again.
      CREATE TABLE IF NOT EXISTS world_actions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        world_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        tick REAL NOT NULL,
        kind TEXT NOT NULL,
        body_id TEXT,
        params TEXT NOT NULL,
        outcome TEXT NOT NULL,
        reversible INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS world_actions_world ON world_actions(world_id, id);
      -- The journal of the policy's training steps (S5): when a step was taken,
      -- on how many experiences, the spread of what they gave, and the weights
      -- hash before and after. It is *history*, not state: the weights live in
      -- the snapshot, and a replay is the same function of the same outcomes.
      -- A world with the gateway, the models and this table gone learns exactly
      -- the same way, which is why the journal is a witness and not an input.
      CREATE TABLE IF NOT EXISTS policy_steps (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        world_id TEXT NOT NULL,
        tick REAL NOT NULL,
        steps INTEGER NOT NULL,
        samples INTEGER NOT NULL,
        advantage REAL NOT NULL,
        hash_before TEXT NOT NULL,
        hash_after TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        kind TEXT NOT NULL DEFAULT 'step',
        body_id TEXT,
        reason TEXT,
        batch TEXT,
        lr REAL
      );
      CREATE INDEX IF NOT EXISTS policy_steps_world ON policy_steps(world_id, id);
      -- The decision journal: every answer a model gave that the world used, one
      -- row per entry, appended and never rewritten.
      --
      -- It is state — a replay reads it instead of a network, and the world's
      -- digest covers it — but it is *append-only*, and that is the point. As a
      -- member of worlds.sim_state it was 42 MB of the 46.6 MB blob rewritten on
      -- every save (measured at 556 MB/min of card writes, session 93) while being
      -- the one part of the state that never changes once written. seq is the
      -- entry's index in the world's journal: the order a replay reads is the
      -- order the world wrote, and a second append of the same rows is a no-op.
      CREATE TABLE IF NOT EXISTS decision_journal (
        world_id TEXT NOT NULL,
        seq INTEGER NOT NULL,
        tick REAL NOT NULL,
        kind TEXT NOT NULL,
        entry TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        PRIMARY KEY (world_id, seq)
      ) WITHOUT ROWID;
      -- The hot state, one row per member (session 182, S7 issue #14).
      --
      -- Until this table a save rewrote worlds.sim_state whole — 11.5 MB on
      -- the deployed world, stringified and updated in place on every save — so
      -- the bytes written grew with the age of the world. The members of the
      -- state move at their own rates: bodies every tick, policy every hour, a
      -- settlement once in its life and never again. Each member is a row here
      -- and a save writes only the rows whose JSON changed. ord is the
      -- member's place in the state's key order, so a load reconstructs the
      -- same document and the digest is unchanged. A snapshot written before
      -- this table holds its state in worlds.sim_state and migrates on its
      -- first save; worlds.sim_state stays in the schema for that and is
      -- stored empty beside parts.
      CREATE TABLE IF NOT EXISTS world_parts (
        world_id TEXT NOT NULL,
        part TEXT NOT NULL,
        ord INTEGER NOT NULL,
        json TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (world_id, part)
      ) WITHOUT ROWID;
    `);
    // A database written before the master admin existed keeps its users: the
    // column is added in place, never with a table rebuild.
    const columns = this.db.prepare('PRAGMA table_info(users)').all() as unknown as { name: string }[];
    if (!columns.some((c) => c.name === 'is_master')) {
      this.db.exec('ALTER TABLE users ADD COLUMN is_master INTEGER NOT NULL DEFAULT 0;');
    }
    // A training journal written before rollbacks had their own rows carries the
    // world's steps only: the new columns are added in place, with the defaults
    // of a world step, never with a table rebuild.
    const policyColumns = this.db.prepare('PRAGMA table_info(policy_steps)').all() as unknown as { name: string }[];
    const have = new Set(policyColumns.map((c) => c.name));
    if (!have.has('kind')) this.db.exec("ALTER TABLE policy_steps ADD COLUMN kind TEXT NOT NULL DEFAULT 'step';");
    if (!have.has('body_id')) this.db.exec('ALTER TABLE policy_steps ADD COLUMN body_id TEXT;');
    if (!have.has('reason')) this.db.exec('ALTER TABLE policy_steps ADD COLUMN reason TEXT;');
    if (!have.has('batch')) this.db.exec('ALTER TABLE policy_steps ADD COLUMN batch TEXT;');
    if (!have.has('lr')) this.db.exec('ALTER TABLE policy_steps ADD COLUMN lr REAL;');
  }

  /** How many accounts this database holds: what tells a first boot from a world already in use. */
  private countUsers(): number {
    const row = this.db.prepare('SELECT COUNT(*) AS n FROM users').get() as unknown as { n: number };
    return row.n;
  }

  private bootstrap(): void {
    this.adoptLegacyEmails();
    const accounts = seedAccounts();
    // The placeholders are a *fresh install* default, not an account to add to
    // a world that already has people: a deployment that named its own two
    // accounts wrote their rows on its first boot, and a later boot — with the
    // plain repository's placeholders and no `SEED_*` named — must not hand a
    // world to `owner@example.com` with a generated password. Naming the
    // accounts (or opening an empty database) is what creates them.
    const named = Boolean(process.env.SEED_ADMIN_EMAIL || process.env.SEED_MEMBER_EMAIL);
    const alreadyPeopled = named ? false : this.countUsers() > 0;
    const seeds = readSeedHashes(this.seedFile);
    const now = Date.now();
    const ids = new Map<string, string>();
    for (const account of accounts) {
      const existing = this.getUserByEmail(account.email);
      if (existing) {
        ids.set(account.email, existing.id);
        continue;
      }
      if (alreadyPeopled && SEED_PLACEHOLDERS.has(account.email)) continue;
      const id = `u_${randomBytes(8).toString('hex')}`;
      const provided = seeds[account.email];
      const passwordHash = provided ?? hashPassword('default');
      this.db.prepare(`
        INSERT INTO users (id, email, display_name, password_hash, role, status, must_change_password, totp_enabled, created_at)
        VALUES (?, ?, ?, ?, ?, 'active', ?, 0, ?)
      `).run(id, account.email, account.displayName, passwordHash, account.role, 1, now);
      ids.set(account.email, id);
    }

    const ownerId = ids.get(accounts[0].email);
    const memberId = ids.get(accounts[1].email);
    const seed = process.env.WORLD_SEED ? hashSeed(process.env.WORLD_SEED) : hashSeed(INITIAL_WORLD_ID);

    const existingWorld = this.getWorld(INITIAL_WORLD_ID);
    if (!existingWorld && ownerId) {
      this.db.prepare(`
        INSERT INTO worlds (id, name, seed, owner_id, tick, speed, paused, sim_state, created_at, updated_at)
        VALUES (?, ?, ?, ?, 0, 1, 0, '{}', ?, ?)
      `).run(INITIAL_WORLD_ID, INITIAL_WORLD_ID, seed, ownerId, now, now);
    }
    if (ownerId) {
      this.db.prepare('INSERT OR IGNORE INTO world_access (world_id, user_id, role) VALUES (?, ?, ?)')
        .run(INITIAL_WORLD_ID, ownerId, 'owner');
    }
    if (memberId) {
      this.db.prepare('INSERT OR IGNORE INTO world_access (world_id, user_id, role) VALUES (?, ?, ?)')
        .run(INITIAL_WORLD_ID, memberId, 'member');
    }

    // Exactly one master admin, named by the deployment. Idempotent: running it
    // twice changes nothing; it never touches a password and never duplicates an
    // account. The default is the first seed account — and a master is only
    // named when that address is an account of this world, so a plain
    // placeholders-and-nothing-named boot never clears the flag of a real one
    // (the SQL below sets it to 0 on every other row).
    const masterEmail = (process.env.MASTER_ADMIN_EMAIL || accounts[0].email).toLowerCase();
    if (this.getUserByEmail(masterEmail)) {
      this.db.prepare('UPDATE users SET is_master = CASE WHEN lower(email) = ? THEN 1 ELSE 0 END').run(masterEmail);
    }
  }

  /**
   * Give a row that carries an old address the address it is named by now.
   *
   * Idempotent and non-destructive: it runs on every open, does nothing once the
   * row is renamed, and never touches a row when the current address already has
   * an owner (two accounts are two people until a human says otherwise).
   */
  private adoptLegacyEmails(): void {
    for (const [legacy, current] of legacyEmails()) {
      if (this.getUserByEmail(current)) continue;
      this.db.prepare('UPDATE users SET email = ? WHERE lower(email) = lower(?)').run(current, legacy);
    }
  }

  getSetting(key: string): string | null {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as unknown as { value: string } | undefined;
    return row?.value ?? null;
  }

  setSetting(key: string, value: string): void {
    this.db.prepare(`
      INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `).run(key, value, Date.now());
  }

  renameWorld(worldId: string, name: string): void {
    this.db.prepare('UPDATE worlds SET name = ?, updated_at = ? WHERE id = ?').run(name, Date.now(), worldId);
  }

  getUserByEmail(email: string): UserRow | null {
    return (this.db.prepare('SELECT * FROM users WHERE lower(email) = lower(?)').get(email) as unknown as UserRow) ?? null;
  }

  getUserById(id: string): UserRow | null {
    return (this.db.prepare('SELECT * FROM users WHERE id = ?').get(id) as unknown as UserRow) ?? null;
  }

  /**
   * The accounts of this world that the world did not create.
   *
   * A read, on any door (a read-only store answers it too): the log says it once
   * at boot, `GET /api/admin/debris` serves it to an administrator and Admin →
   * Diagnostics puts it on the screen. Nothing here is deleted: a report is a
   * report, and what a deployment does about its own rows is its owner's
   * decision, taken by hand.
   */
  debrisAccounts(): DebrisAccount[] {
    // The accounts the world creates itself, by bootstrap: its two seeded people
    // and the master a deployment names. `created_at` is written with them, so
    // their addresses being placeholders is not evidence of anything.
    const created = new Set(seedAccounts().map((account) => account.email));
    const master = (process.env.MASTER_ADMIN_EMAIL || '').toLowerCase();
    if (master) created.add(master);
    for (const legacy of legacyEmails()) created.add(legacy[0]);
    const rows = this.db
      .prepare('SELECT id, email, display_name, role, created_at FROM users ORDER BY created_at, id')
      .all() as unknown as Array<{ id: string; email: string; display_name: string; role: string; created_at: number }>;
    const out: DebrisAccount[] = [];
    for (const row of rows) {
      if (created.has(row.email.toLowerCase())) continue;
      const reasons: DebrisAccount['reasons'] = [];
      // Bootstrap and the registration route both write `Date.now()`; a row that
      // says 0 was written by something that went around both doors.
      if (!row.created_at) reasons.push('created-at-zero');
      if (reservedAddress(row.email)) reasons.push('reserved-address');
      if (reasons.length === 0) continue;
      out.push({
        id: row.id,
        email: row.email,
        displayName: row.display_name,
        role: row.role,
        createdAt: row.created_at,
        reasons,
      });
    }
    return out;
  }

  setPassword(id: string, passwordHash: string, mustChange: boolean): void {
    this.db.prepare('UPDATE users SET password_hash = ?, must_change_password = ? WHERE id = ?')
      .run(passwordHash, mustChange ? 1 : 0, id);
  }

  setTotpPending(id: string, encrypted: string | null): void {
    this.db.prepare('UPDATE users SET totp_pending = ? WHERE id = ?').run(encrypted, id);
  }

  enableTotp(id: string, encrypted: string, recoveryJson: string): void {
    this.db.prepare('UPDATE users SET totp_secret = ?, totp_enabled = 1, totp_pending = NULL, recovery_codes = ? WHERE id = ?')
      .run(encrypted, recoveryJson, id);
  }

  disableTotp(id: string): void {
    this.db.prepare('UPDATE users SET totp_enabled = 0, totp_secret = NULL, totp_pending = NULL, recovery_codes = NULL WHERE id = ?')
      .run(id);
  }

  getWorld(id: string): WorldRow | null {
    return (this.db.prepare('SELECT * FROM worlds WHERE id = ?').get(id) as unknown as WorldRow) ?? null;
  }

  getInitialWorld(): WorldRow | null {
    return this.getWorld(INITIAL_WORLD_ID);
  }

  listWorldsFor(userId: string): WorldRow[] {
    return this.db.prepare(`
      SELECT w.* FROM worlds w
      JOIN world_access a ON a.world_id = w.id
      WHERE a.user_id = ?
      ORDER BY w.created_at ASC
    `).all(userId) as unknown as WorldRow[];
  }

  canAccess(user: UserRow, worldId: string): boolean {
    if (user.role === 'admin') return true;
    const row = this.db.prepare('SELECT 1 AS ok FROM world_access WHERE world_id = ? AND user_id = ?').get(worldId, user.id);
    return !!row;
  }

  /**
   * The parts of a world's hot state, in the state's own key order.
   *
   * A world saved before this layout existed has none: its state is the one
   * document in `worlds.sim_state`, and `createRuntime` reads that instead. An
   * empty list is how it knows.
   */
  readWorldParts(worldId: string): StatePart[] {
    return this.db.prepare('SELECT part, ord, json FROM world_parts WHERE world_id = ? ORDER BY ord, part')
      .all(worldId) as unknown as StatePart[];
  }

  /**
   * Write the world's row and the parts of its state that moved.
   *
   * `worlds.sim_state` is stored empty: an empty document beside parts is how a
   * load knows the state lives in `world_parts`. Only the parts handed in are
   * written, so a save that changed one member of the state touches one part
   * row and the small world row — never the whole state.
   */
  saveWorldParts(world: WorldRow, parts: ReadonlyArray<StatePart>): void {
    const now = Date.now();
    this.db.prepare(`
      UPDATE worlds SET tick = ?, speed = ?, paused = ?, sim_state = '', updated_at = ? WHERE id = ?
    `).run(world.tick, world.speed, world.paused ? 1 : 0, now, world.id);
    if (!parts.length) return;
    const upsert = this.db.prepare(`
      INSERT INTO world_parts (world_id, part, ord, json, updated_at) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(world_id, part) DO UPDATE SET ord = excluded.ord, json = excluded.json, updated_at = excluded.updated_at
    `);
    for (const p of parts) upsert.run(world.id, p.part, p.ord, p.json, now);
  }

  /** Drop parts of a state that no longer exist as members (a schema key retired). */
  deleteWorldParts(worldId: string, parts: ReadonlyArray<string>): void {
    if (!parts.length) return;
    const drop = this.db.prepare('DELETE FROM world_parts WHERE world_id = ? AND part = ?');
    for (const part of parts) drop.run(worldId, part);
  }

  /**
   * A reset is a *new world under the same name*: the seed goes, and with it the
   * band, the terrain, the weather history and the chronicle. Keeping the seed
   * and clearing the state — what this did before — was a rewind of the same
   * people to their first day, not a new world.
   */
  resetWorld(worldId: string, seed: number, by: string | null = null): void {
    this.db.prepare('DELETE FROM events WHERE world_id = ?').run(worldId);
    // The journal is the record of the world that is gone: a reset is a new world
    // under the same name, and its answers are not the new one's.
    this.db.prepare('DELETE FROM decision_journal WHERE world_id = ?').run(worldId);
    // The parts of the state go with the world: the next save writes the new
    // world's own parts, never a row of the world that is gone.
    this.db.prepare('DELETE FROM world_parts WHERE world_id = ?').run(worldId);
    this.db.prepare('UPDATE worlds SET seed = ?, tick = 0, speed = 1, paused = 0, sim_state = \'{}\', updated_at = ? WHERE id = ?')
      .run(seed, Date.now(), worldId);
    // The journal keeps what the world that is gone did — the audit reads it, and
    // a reset does not rewrite history. But it must not be read as this world's
    // clock either: a place that was painted in the world before the reset is not
    // "still settling" in the world after it. So the reset is itself journaled as
    // an act of the world, and every cooldown reads only what comes after the
    // last one. `user_id` may be empty when the store resets itself.
    this.db.prepare(`
      INSERT INTO world_actions (world_id, user_id, tick, kind, body_id, params, outcome, reversible, created_at)
      VALUES (?, ?, 0, 'world.reset', NULL, ?, '{}', 1, ?)
    `).run(worldId, by ?? '', JSON.stringify({ seed }), Date.now());
  }

  insertEvent(worldId: string, tick: number, kind: string, severity: number, data: unknown): EventRow {
    const result = this.db.prepare(`
      INSERT INTO events (world_id, tick, kind, severity, data, created_at) VALUES (?, ?, ?, ?, ?, ?)
    `).run(worldId, tick, kind, severity, JSON.stringify(data), Date.now());
    const id = Number(result.lastInsertRowid);
    return { id, world_id: worldId, tick, kind, severity, data: JSON.stringify(data), created_at: Date.now() };
  }

  listEvents(worldId: string, limit = 100): EventRow[] {
    return this.pageEvents(worldId, { limit });
  }

  /**
   * One page of the chronicle, read backwards through the record.
   *
   * The record is the table and it is never cut: what is bounded here is a *view*
   * (a page of a payload, like the chunk streamer's and the atlas's budgets), and
   * a reader that wants more asks for the next page with the cursor this one
   * answers (`before` = its oldest row). A page is a window of one question, so a
   * filter is part of the page: the question is asked of the whole table, not of
   * whatever the reader had already loaded.
   *
   * `before` is the row id the page walks back from (exclusive), never included.
   * The order is the record's own (`id DESC`): the row a world wrote first is the
   * last one a reader reaches, and no page can reorder history.
   */
  pageEvents(worldId: string, opts: { kind?: string | null; before?: number | null; limit?: number } = {}): EventRow[] {
    const kind = opts.kind ?? null;
    const before = Number.isFinite(opts.before) ? (opts.before as number) : null;
    return this.db.prepare(`
      SELECT * FROM events
      WHERE world_id = ?
        AND (? IS NULL OR kind = ?)
        AND (? IS NULL OR id < ?)
      ORDER BY id DESC
      LIMIT ?
    `).all(worldId, kind, kind, before, before, Math.max(1, Math.min(500, Math.floor(opts.limit ?? 100)))) as unknown as EventRow[];
  }

  /**
   * One page of the chronicle over a set of kinds, in the record's own order.
   *
   * The climate history (S7, issue #13) is a reader of several kinds at once:
   * rain, snow, storm, fog, clear, frost, heat, wind, flood, drought and a
   * hand's perturbation of the air. The record is the events table and it is
   * never cut — what is bounded here is one page, walked back with the same
   * `before` cursor the chronicle pages under.
   */
  pageEventsOfKinds(
    worldId: string,
    kinds: readonly string[],
    opts: { before?: number | null; limit?: number } = {},
  ): EventRow[] {
    if (kinds.length === 0) return [];
    const before = Number.isFinite(opts.before) ? (opts.before as number) : null;
    const limit = Math.max(1, Math.min(500, Math.floor(opts.limit ?? 100)));
    const placeholders = kinds.map(() => '?').join(', ');
    return this.db.prepare(`
      SELECT * FROM events
      WHERE world_id = ? AND kind IN (${placeholders})
        AND (? IS NULL OR id < ?)
      ORDER BY id DESC
      LIMIT ?
    `).all(worldId, ...kinds, before, before, limit) as unknown as EventRow[];
  }

  /** How many events of the named kinds this world's chronicle holds. */
  countEventsOfKinds(worldId: string, kinds: readonly string[]): number {
    if (kinds.length === 0) return 0;
    const placeholders = kinds.map(() => '?').join(', ');
    const row = this.db.prepare(`
      SELECT COUNT(*) AS n FROM events WHERE world_id = ? AND kind IN (${placeholders})
    `).get(worldId, ...kinds) as unknown as { n: number } | undefined;
    return row?.n ?? 0;
  }

  /** How many of those events are older than the cursor (the exact `hasMore`). */
  countEventsOfKindsOlder(worldId: string, kinds: readonly string[], before: number): number {
    if (kinds.length === 0) return 0;
    const placeholders = kinds.map(() => '?').join(', ');
    const row = this.db.prepare(`
      SELECT COUNT(*) AS n FROM events
      WHERE world_id = ? AND kind IN (${placeholders}) AND id < ?
    `).get(worldId, ...kinds, before) as unknown as { n: number } | undefined;
    return row?.n ?? 0;
  }

  /**
   * The last events of one kind: a page of a view, never a deletion of rows.
   * A decision taken together (S4) lives in the chronicle, because it is history
   * and not a quantity the simulation reads back; the page is how the Codex shows
   * the latest of them without touching the state.
   */
  listEventsOfKind(worldId: string, kind: string, limit = 20): EventRow[] {
    return this.db.prepare(`
      SELECT * FROM events WHERE world_id = ? AND kind = ? ORDER BY id DESC LIMIT ?
    `).all(worldId, kind, Math.max(1, Math.min(200, limit))) as unknown as EventRow[];
  }

  /**
   * Append the journal entries a world has produced since its last write.
   *
   * `from` is the index of the first one, so the rows keep the world's order and
   * a repeated call is a no-op (`OR IGNORE`): a save that already wrote them
   * does not duplicate a decision, and a world that is rolled back to an older
   * snapshot finds its rows still there instead of a second copy of its past.
   */
  appendJournal(worldId: string, from: number, entries: ReadonlyArray<unknown>, at: number): void {
    if (!entries.length) return;
    const stmt = this.db.prepare(`
      INSERT OR IGNORE INTO decision_journal (world_id, seq, tick, kind, entry, created_at) VALUES (?, ?, ?, ?, ?, ?)
    `);
    this.db.exec('BEGIN');
    try {
      entries.forEach((entry, i) => {
        const e = (entry ?? {}) as { tick?: unknown; kind?: unknown };
        stmt.run(
          worldId,
          from + i,
          typeof e.tick === 'number' ? e.tick : 0,
          typeof e.kind === 'string' ? e.kind : 'intention',
          // Gzipped when that is smaller: the entry is the whole durable cost of
          // an answer, and the fold reads the decoded text, so the digest is the
          // same whether the bytes lie on disk compressed or not.
          encodeJournalCell(JSON.stringify(entry ?? null)),
          at,
        );
      });
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  /** The journal of a world, in the order it was written: what a replay reads. */
  readJournal(worldId: string): unknown[] {
    const rows = this.db.prepare('SELECT entry FROM decision_journal WHERE world_id = ? ORDER BY seq')
      .all(worldId) as unknown as { entry: JournalCell }[];
    return rows.map((row) => safeParse(decodeJournalCell(row.entry)));
  }

  /**
   * The last `limit` entries of the journal, in the order they were written: the
   * window a runtime keeps in memory.
   *
   * The table is the record and is never truncated; what a boot reads whole is
   * the tail, so a world that has lived for months costs the same memory as one
   * that has lived for a day. A subquery around `seq DESC` reads the end of the
   * index backwards instead of sorting the whole table.
   */
  readJournalTail(worldId: string, limit: number): unknown[] {
    const rows = this.db.prepare(`
      SELECT entry FROM (
        SELECT seq, entry FROM decision_journal WHERE world_id = ? ORDER BY seq DESC LIMIT ?
      ) ORDER BY seq ASC
    `).all(worldId, Math.max(1, Math.floor(limit))) as unknown as { entry: JournalCell }[];
    return rows.map((row) => safeParse(decodeJournalCell(row.entry)));
  }

  /**
   * One page of the decision journal, read backwards through the record.
   *
   * The table is the record and is never cut: what is bounded here is a *view*
   * (a page of a payload, like the chronicle's), and a reader that wants more
   * asks for the next page with the cursor this one answers (`before` = its
   * oldest `seq`, exclusive). The order is the record's own (`seq DESC`), so the
   * first decision a world ever used is the last one a reader reaches, and no
   * page can reorder history.
   *
   * The runtime holds only the tail of this table (`WORLD.JOURNAL_TAIL_ENTRIES`)
   * and the entries it produced since the last save are not rows yet: a caller
   * that shows a live world merges those itself (they are newer than any row),
   * and this method answers only what the record holds.
   */
  pageJournal(worldId: string, opts: { before?: number | null; limit?: number } = {}): Array<{ seq: number; tick: number; kind: string; entry: unknown }> {
    const before = Number.isFinite(opts.before) ? (opts.before as number) : null;
    const rows = this.db.prepare(`
      SELECT seq, tick, kind, entry FROM decision_journal
      WHERE world_id = ? AND (? IS NULL OR seq < ?)
      ORDER BY seq DESC
      LIMIT ?
    `).all(worldId, before, before, Math.max(1, Math.min(200, Math.floor(opts.limit ?? 25)))) as unknown as Array<{
      seq: number; tick: number; kind: string; entry: JournalCell;
    }>;
    return rows.map((r) => ({ seq: r.seq, tick: r.tick, kind: r.kind, entry: safeParse(decodeJournalCell(r.entry)) }));
  }

  /**
   * How many rows of the record are older than `before` (exclusive): the exact
   * answer to "is there a further page", because a page the size asked is not
   * proof that nothing older exists.
   */
  countJournalOlder(worldId: string, before: number): number {
    const row = this.db.prepare(
      'SELECT COUNT(*) AS n FROM decision_journal WHERE world_id = ? AND seq < ?',
    ).get(worldId, Math.max(0, Math.floor(before))) as unknown as { n: number };
    return row?.n ?? 0;
  }

  /**
   * The journal hash a boot continues from: the fold of `fold` over the rows in
   * `[from, to)`, read in pages so the whole history never sits in memory at
   * once.
   *
   * It is the same fold `journalDigest` performs in memory — one
   * `sha256(prev | entry | '\n')` per row, in `seq` order — and a save that
   * appends the entries the boot did not read continues it exactly
   * (`journalDigest(rt.journalHash, fresh)`). Pages keep the statement's result
   * small however long the journal is; the rows are folded as text and never
   * parsed.
   */
  foldJournal(worldId: string, from: number, to: number, fold: (prev: string, entries: string[]) => string): string {
    // A page of rows, not a window of the table: the largest entry measured on
    // the deployed world is 231 KB, so even a page of pathological entries is
    // ~15 MB and an ordinary one ~1 MB. The whole history is never materialised.
    const page = 64;
    const stmt = this.db.prepare(
      'SELECT seq, entry FROM decision_journal WHERE world_id = ? AND seq >= ? AND seq < ? ORDER BY seq ASC LIMIT ?',
    );
    let hash = '';
    let at = Math.max(0, Math.floor(from));
    const end = Math.max(at, Math.floor(to));
    while (at < end) {
      const rows = stmt.all(worldId, at, end, page) as unknown as { seq: number; entry: JournalCell }[];
      if (!rows.length) break;
      // Fold the decoded text, never the stored bytes: the digest of a world is a
      // function of its entries, so it is the same with or without the gzip.
      hash = fold(hash, rows.map((r) => decodeJournalCell(r.entry)));
      // The next page starts after the last `seq` read, never after a count of
      // rows: a number of rows is only the position if there is no hole, and a
      // fold that re-read an entry would hash a different world.
      at = rows[rows.length - 1].seq + 1;
    }
    return hash;
  }

  countJournal(worldId: string): number {
    const row = this.db.prepare('SELECT COUNT(*) AS n FROM decision_journal WHERE world_id = ?').get(worldId) as unknown as { n: number };
    return row?.n ?? 0;
  }

  /**
   * Rewrite one budgeted window of the journal's plaintext rows as gzip.
   *
   * `appendJournal` writes an entry compressed when that is smaller (session
   * 134), but a row written before that change is a JSON string, and SQLite
   * never shrinks a page by itself: the history only gets lighter if it is
   * **rewritten**, and only `VACUUM INTO` — which the backup already takes —
   * turns the freed pages into a smaller file. This method is that rewrite, in
   * slices small enough to live inside a save.
   *
   * Three properties make it safe to call on every save:
   *
   * - **The digest does not move.** `foldJournal` and every reader decode the
   *   cell (`decodeJournalCell`), so the state hash is a function of the entry's
   *   text — the same bytes before and after. Only the storage changes.
   * - **It resumes, and it never looks at a row twice.** The cursor is a row of
   *   `settings` (`JOURNAL_RECLAIM_CURSOR`), written in the same transaction as
   *   the rewrites it accounts for: a crash between them replays one window,
   *   which is idempotent, and a boot continues where the last save stopped
   *   instead of walking a 382 MB record to find nothing to do. A row a gzip
   *   cannot shrink (a short entry would pay the header and save nothing) stays
   *   text and is passed over once, not every save.
   * - **It is bounded twice, and it always does work.** At most
   *   `budget.rows` rows are examined and the pass stops at `budget.ms`; the
   *   caller (`saveNow`) passes `WORLD.JOURNAL_RECLAIM_ROWS` /
   *   `WORLD.JOURNAL_RECLAIM_MS`, both documented. The record is read in chunks
   *   of `RECLAIM_CHUNK_ROWS` and the clock is consulted **between** chunks, not
   *   inside one: an entry is up to 231 kB, so the read of a window is part of
   *   its cost, and a pass whose clock ran out while reading its first rows
   *   would advance the cursor by nothing — measured on the game host, that is a
   *   pass of `~2 rows/minute`, an hour to walk a window. The chunk makes the
   *   overshoot bounded (32 rows) and the pass always finishes at least one.
   *
   * The record is never cut: this changes the *shape* of an entry on disk, never
   * whether the world still has it.
   */
  reclaimJournal(worldId: string, budget: { rows: number; ms: number }): JournalReclaim {
    const startedAt = Date.now();
    const window = Math.max(1, Math.floor(budget.rows));
    const ms = Math.max(0, budget.ms);
    const rows = this.countJournal(worldId);
    const held = Number(this.getSetting(`${JOURNAL_RECLAIM_CURSOR}.${worldId}`));
    const from = Number.isFinite(held) ? Math.max(0, Math.min(rows, Math.floor(held))) : 0;
    const stop = Math.min(rows, from + window);
    const out: JournalReclaim = {
      from, to: from, examined: 0, reclaimed: 0, kept: 0, bytesSaved: 0, rows, done: from >= rows,
    };
    if (stop <= from) return out;
    /**
     * The chunk's *shape* first, payload second: rows already compressed are not
     * materialised, and `typeof(entry)` is enough to tell the two apart. The row
     * body is fetched only for the rows that are text — exactly the ones being
     * fixed — so the read of a chunk is one index range plus what it rewrites.
     */
    const shapes = this.db.prepare(`
      SELECT seq, typeof(entry) AS ty FROM decision_journal
      WHERE world_id = ? AND seq >= ? AND seq < ? ORDER BY seq
    `);
    const fetch = this.db.prepare('SELECT entry FROM decision_journal WHERE world_id = ? AND seq = ?');
    const rewrite = this.db.prepare('UPDATE decision_journal SET entry = ? WHERE world_id = ? AND seq = ?');
    let at = from;
    this.db.exec('BEGIN');
    try {
      while (at < stop) {
        const chunk = shapes.all(worldId, at, Math.min(stop, at + RECLAIM_CHUNK_ROWS)) as unknown as
          Array<{ seq: number; ty: string }>;
        if (!chunk.length) break;
        for (const shape of chunk) {
          at = shape.seq + 1;
          if (shape.ty !== 'text') continue;
          const row = fetch.get(worldId, shape.seq) as unknown as { entry: string } | undefined;
          // A text row reads as its own JSON string; any other shape is not this
          // pass's business (a value written by a future version is left alone).
          if (!row || typeof row.entry !== 'string') continue;
          out.examined++;
          const gz = encodeJournalCell(row.entry);
          if (typeof gz === 'string') {
            out.kept++;
          } else {
            rewrite.run(gz, worldId, shape.seq);
            out.reclaimed++;
            out.bytesSaved += Buffer.byteLength(row.entry, 'utf8') - gz.length;
          }
        }
        if (Date.now() - startedAt >= ms) break;
      }
      this.setSetting(`${JOURNAL_RECLAIM_CURSOR}.${worldId}`, String(at));
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
    out.to = at;
    out.done = at >= rows;
    return out;
  }

  /**
   * How many rows the record holds, with the same filter the page was asked with
   * (`null` = the whole chronicle). It is the number beside the list, so it is the
   * record's length and never the page's.
   */
  countEvents(worldId: string, kind: string | null = null): number {
    const row = this.db.prepare(
      'SELECT COUNT(*) AS n FROM events WHERE world_id = ? AND (? IS NULL OR kind = ?)',
    ).get(worldId, kind, kind) as unknown as { n: number };
    return row?.n ?? 0;
  }

  /**
   * How many rows of the same filter are strictly older than `before`. It is the
   * exact answer to "is there a further page", which a full page cannot answer by
   * itself: a page that happens to be exactly the size asked is not the last one.
   */
  countEventsOlder(worldId: string, kind: string | null, before: number): number {
    const row = this.db.prepare(
      'SELECT COUNT(*) AS n FROM events WHERE world_id = ? AND (? IS NULL OR kind = ?) AND id < ?',
    ).get(worldId, kind, kind, Math.floor(before)) as unknown as { n: number };
    return row?.n ?? 0;
  }

  audit(worldId: string | null, userId: string | null, action: string, details: unknown): void {
    this.db.prepare('INSERT INTO audit (world_id, user_id, action, details, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(worldId, userId, action, JSON.stringify(details ?? {}), Date.now());
  }

  /** One row of the policy's training journal (S5): a witness of a step, never an input. */
  recordPolicyStep(
    worldId: string, tick: number, steps: number, samples: number, advantage: number,
    hashBefore: string, hashAfter: string,
  ): void {
    this.db.prepare(`
      INSERT INTO policy_steps (world_id, tick, steps, samples, advantage, hash_before, hash_after, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(worldId, tick, steps, samples, advantage, hashBefore, hashAfter, Date.now());
  }

  /**
   * One rolled-back personal step (S5, per-body checkpoint): whose policy was
   * restored, why (`non-finite`, `out-of-bounds`, `invalid-action`), the batch it
   * read (sample keys, JSON), the learning rate and the effective weights hash
   * before and after (equal). A witness like the step rows, never an input.
   */
  recordPolicyRollback(
    worldId: string, bodyId: string, tick: number, reason: string, lr: number,
    batch: readonly string[], hashBefore: string, hashAfter: string,
  ): void {
    this.db.prepare(`
      INSERT INTO policy_steps
        (world_id, tick, steps, samples, advantage, hash_before, hash_after, created_at, kind, body_id, reason, batch, lr)
      VALUES (?, ?, 0, ?, 0, ?, ?, ?, 'rollback', ?, ?, ?, ?)
    `).run(
      worldId, tick, batch.length, hashBefore, hashAfter, Date.now(), bodyId, reason,
      JSON.stringify(batch), lr,
    );
  }

  /** The last steps of a world's training, newest first. */
  listPolicySteps(worldId: string, limit = 20): Array<{
    id: number; world_id: string; tick: number; steps: number; samples: number;
    advantage: number; hash_before: string; hash_after: string; created_at: number;
    kind: string; body_id: string | null; reason: string | null; batch: string | null; lr: number | null;
  }> {
    return this.db.prepare('SELECT * FROM policy_steps WHERE world_id = ? ORDER BY id DESC LIMIT ?')
      .all(worldId, Math.max(1, Math.min(200, limit))) as unknown as Array<{
        id: number; world_id: string; tick: number; steps: number; samples: number;
        advantage: number; hash_before: string; hash_after: string; created_at: number;
        kind: string; body_id: string | null; reason: string | null; batch: string | null; lr: number | null;
      }>;
  }

  /**
   * One thing said to a body, and what it answered. Kept per body because it is
   * that body's memory of being addressed — the next question gives the last few
   * lines back to it, which is what makes a second conversation a continuation
   * and not a first meeting.
   */
  insertConversation(
    worldId: string, bodyId: string, userId: string, tick: number,
    said: string, answer: string, model: string | null, via: string,
  ): void {
    this.db.prepare(`
      INSERT INTO conversations (world_id, body_id, user_id, tick, said, answer, model, via, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(worldId, bodyId, userId, tick, said, answer, model, via, Date.now());
  }

  /** The last lines of a conversation, oldest first: a page, never a deletion. */
  listConversations(worldId: string, bodyId: string, limit = 20): Array<{
    id: number; tick: number; said: string; answer: string; model: string | null; via: string; created_at: number;
  }> {
    const rows = this.db.prepare(`
      SELECT * FROM conversations WHERE world_id = ? AND body_id = ? ORDER BY id DESC LIMIT ?
    `).all(worldId, bodyId, Math.max(1, Math.min(200, limit))) as unknown as Array<{
      id: number; tick: number; said: string; answer: string; model: string | null; via: string; created_at: number;
    }>;
    return rows.reverse();
  }

  /** The minute the last act of a kind touched this body, or null. */
  lastActionTick(worldId: string, bodyId: string, kind: string): number | null {
    const row = this.db.prepare(`
      SELECT tick FROM world_actions WHERE world_id = ? AND body_id = ? AND kind = ? ORDER BY id DESC LIMIT 1
    `).get(worldId, bodyId, kind) as unknown as { tick: number } | undefined;
    if (row) return row.tick;
    if (kind !== 'speak') return null;
    const spoke = this.db.prepare(`
      SELECT tick FROM conversations WHERE world_id = ? AND body_id = ? ORDER BY id DESC LIMIT 1
    `).get(worldId, bodyId) as unknown as { tick: number } | undefined;
    return spoke?.tick ?? null;
  }

  insertWorldAction(
    worldId: string, userId: string, tick: number, kind: string, bodyId: string | null,
    params: unknown, outcome: unknown, reversible: boolean,
  ): number {
    const result = this.db.prepare(`
      INSERT INTO world_actions (world_id, user_id, tick, kind, body_id, params, outcome, reversible, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(worldId, userId, tick, kind, bodyId, JSON.stringify(params ?? {}), JSON.stringify(outcome ?? {}), reversible ? 1 : 0, Date.now());
    return Number(result.lastInsertRowid);
  }

  /**
   * The minute of the last act of a kind whose *place* is within `radius` tiles
   * of a point. An act on the ground has no body to be keyed by — its place is
   * its target — so the place is read out of the parameters the act was stored
   * with, which is the same journal that makes the act auditable.
   *
   * The read stops at the last reset of this world, and ignores any row the
   * clock has not reached: a reset puts the clock back to zero and throws the
   * ground away, while the journal keeps what the old world's hands did. Without
   * those two sentences a hand that reset its world would be told the earth is
   * "still settling" for the minutes of a life the world no longer has — a dead
   * end right after the one act whose meaning is *start again*. The rows are
   * still history (the audit reads them); they are simply not this world's clock.
   */
  lastPlaceActionTick(worldId: string, kind: string, x: number, y: number, radius: number, now: number): number | null {
    const rows = this.db.prepare(`
      SELECT tick, params FROM world_actions
       WHERE world_id = ? AND kind = ?
         AND id > COALESCE((SELECT MAX(id) FROM world_actions WHERE world_id = ? AND kind = 'world.reset'), 0)
       ORDER BY id DESC LIMIT 200
    `).all(worldId, kind, worldId) as unknown as Array<{ tick: number; params: string }>;
    let last: number | null = null;
    for (const row of rows) {
      if (row.tick > now) continue;
      try {
        const p = JSON.parse(row.params) as { x?: number; y?: number; radiusTiles?: number };
        if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
        const reach = radius + (Number.isFinite(p.radiusTiles) ? Number(p.radiusTiles) : 0);
        if (Math.hypot(Number(p.x) - x, Number(p.y) - y) > reach) continue;
        if (last == null || row.tick > last) last = row.tick;
      } catch { /* a row written by another version says nothing */ }
    }
    return last;
  }

  /** How many fires one world has been given since a simulated minute. */
  firesSince(worldId: string, sinceTick: number): number {
    const row = this.db.prepare(
      "SELECT COUNT(*) AS n FROM world_actions WHERE world_id = ? AND kind = 'fire' AND tick >= ?",
    ).get(worldId, sinceTick) as unknown as { n: number };
    return row?.n ?? 0;
  }

  /** Metres cubed a world's ground has moved since a simulated minute. */
  shiftedVolumeSince(worldId: string, sinceTick: number): number {
    const rows = this.db.prepare(`
      SELECT outcome FROM world_actions WHERE world_id = ? AND kind = 'shift' AND tick >= ?
    `).all(worldId, sinceTick) as unknown as Array<{ outcome: string }>;
    let total = 0;
    for (const row of rows) {
      try {
        const out = JSON.parse(row.outcome) as { volumeM3?: number };
        if (Number.isFinite(out.volumeM3)) total += Number(out.volumeM3);
      } catch { /* a row written by another version says nothing */ }
    }
    return total;
  }

  /** How much food a world has received from outside since a simulated minute. */
  giftedKcalSince(worldId: string, sinceTick: number): number {
    const rows = this.db.prepare(`
      SELECT outcome FROM world_actions WHERE world_id = ? AND kind = 'gift' AND tick >= ?
    `).all(worldId, sinceTick) as unknown as Array<{ outcome: string }>;
    let total = 0;
    for (const row of rows) {
      try {
        const out = JSON.parse(row.outcome) as { absorbedKcal?: number };
        if (Number.isFinite(out.absorbedKcal)) total += Number(out.absorbedKcal);
      } catch { /* a row written by another version says nothing */ }
    }
    return total;
  }

  /** The last acts of the player on one world, for the admin's audit view. */
  listWorldActions(worldId: string, limit = 20): Array<{
    id: number; tick: number; kind: string; body_id: string | null; user_id: string;
    params: string; outcome: string; reversible: number; created_at: number;
  }> {
    return this.db.prepare(`
      SELECT * FROM world_actions WHERE world_id = ? ORDER BY id DESC LIMIT ?
    `).all(worldId, Math.max(1, Math.min(200, limit))) as unknown as Array<{
      id: number; tick: number; kind: string; body_id: string | null; user_id: string;
      params: string; outcome: string; reversible: number; created_at: number;
    }>;
  }

  /**
   * Freeze the whole database into a file of its own.
   *
   * `VACUUM INTO` is a single read transaction that writes a **consistent** copy:
   * no WAL to replay, no torn page, no half-checkpoint. That is the whole reason
   * the cloud copy is a snapshot and not the live file — an upload of a moving
   * database is an upload of whatever happened to be on disk between two writes,
   * and a power cut in the middle of a checkpoint makes it unrecoverable.
   *
   * The copy is taken from the open connection, so the world keeps running; the
   * call itself is synchronous and blocks this process for as long as the copy
   * takes (measured: ~150 ms for 60 MB on tmpfs).
   */
  snapshotTo(path: string): void {
    this.db.prepare('VACUUM INTO ?').run(path);
  }

  close(): void {
    try { this.db.close(); } catch { /* already closed */ }
  }
}

/**
 * Freeze any other database of this world into a file of its own.
 *
 * The bodies' memory is a second SQLite file, opened by its own module and
 * written between ticks; `VACUUM INTO` from a connection of our own takes one
 * read transaction across the WAL and writes a consistent image without stopping
 * whoever is writing. Same reason as `Store.snapshotTo`: the cloud copy must be a
 * frozen image, never a file that is being written.
 */
export function freezeDatabase(file: string, out: string): void {
  if (!existsSync(file)) throw new Error(`${file} does not exist`);
  let db: DatabaseSyncHandle | null = null;
  try {
    db = new DatabaseSync(file);
    db.prepare('VACUUM INTO ?').run(out);
  } finally {
    try { db?.close(); } catch { /* nothing to close */ }
  }
}

/**
 * Is this file a database SQLite is willing to open?
 *
 * A download that is truncated, a gzip that stopped halfway or a snapshot from a
 * future schema all look like a file. `PRAGMA integrity_check` is the only answer
 * that costs a full read — and a restore is exactly the moment to pay it.
 */
export function integrityCheck(file: string): { ok: boolean; detail: string } {
  let db: InstanceType<typeof DatabaseSyncCtor> | null = null;
  try {
    db = new DatabaseSync(file, { readOnly: true });
    const row = db.prepare('PRAGMA integrity_check').get() as { integrity_check?: string } | undefined;
    const detail = row?.integrity_check ?? 'no answer';
    return { ok: detail === 'ok', detail };
  } catch (err) {
    return { ok: false, detail: err instanceof Error ? err.message : String(err) };
  } finally {
    try { db?.close(); } catch { /* nothing to close */ }
  }
}
