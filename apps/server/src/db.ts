import type { DatabaseSync as DatabaseSyncCtor } from 'node:sqlite';
type DatabaseSyncHandle = InstanceType<typeof DatabaseSyncCtor>;
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { dirname, join } from 'node:path';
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

export interface EventRow {
  id: number;
  world_id: string;
  tick: number;
  kind: string;
  severity: number;
  data: string;
  created_at: number;
}

const SEED_ACCOUNTS = [
  { email: 'owner@example.com', displayName: 'blastbeng', role: 'admin' as const },
  { email: 'member@example.com', displayName: 'Giuliobro88', role: 'user' as const },
];

const INITIAL_WORLD_ID = 'society';

function readSeedHashes(path: string | undefined): Record<string, string> {
  if (!path || !existsSync(path)) return {};
  try {
    const raw = JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const [email, value] of Object.entries(raw)) {
      if (typeof value === 'string' && value.startsWith('scrypt$')) out[email.toLowerCase()] = value;
    }
    return out;
  } catch {
    return {};
  }
}

export function loadAppSecret(dataDir: string): string {
  if (process.env.APP_SECRET && process.env.APP_SECRET.length >= 16) return process.env.APP_SECRET;
  const file = join(dataDir, 'app.secret');
  mkdirSync(dataDir, { recursive: true });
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

  constructor(dbFile: string) {
    this.dataDir = dirname(dbFile);
    mkdirSync(this.dataDir, { recursive: true });
    this.seedFile = process.env.USERS_SEED_FILE;
    this.db = new DatabaseSync(dbFile);
    this.db.exec('PRAGMA journal_mode=WAL;');
    this.db.exec('PRAGMA synchronous=NORMAL;');
    this.db.exec('PRAGMA foreign_keys=ON;');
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
      CREATE TABLE IF NOT EXISTS audit (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        world_id TEXT,
        user_id TEXT,
        action TEXT NOT NULL,
        details TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
    `);
    // A database written before the master admin existed keeps its users: the
    // column is added in place, never with a table rebuild.
    const columns = this.db.prepare('PRAGMA table_info(users)').all() as unknown as { name: string }[];
    if (!columns.some((c) => c.name === 'is_master')) {
      this.db.exec('ALTER TABLE users ADD COLUMN is_master INTEGER NOT NULL DEFAULT 0;');
    }
  }

  private bootstrap(): void {
    const seeds = readSeedHashes(this.seedFile);
    const now = Date.now();
    const ids = new Map<string, string>();
    for (const account of SEED_ACCOUNTS) {
      const existing = this.getUserByEmail(account.email);
      if (existing) {
        ids.set(account.email, existing.id);
        continue;
      }
      const id = `u_${randomBytes(8).toString('hex')}`;
      const provided = seeds[account.email];
      const passwordHash = provided ?? hashPassword('default');
      this.db.prepare(`
        INSERT INTO users (id, email, display_name, password_hash, role, status, must_change_password, totp_enabled, created_at)
        VALUES (?, ?, ?, ?, ?, 'active', ?, 0, ?)
      `).run(id, account.email, account.displayName, passwordHash, account.role, 1, now);
      ids.set(account.email, id);
    }

    const ownerId = ids.get(SEED_ACCOUNTS[0].email)!;
    const memberId = ids.get(SEED_ACCOUNTS[1].email)!;
    const seed = process.env.WORLD_SEED ? hashSeed(process.env.WORLD_SEED) : hashSeed(INITIAL_WORLD_ID);

    const existingWorld = this.getWorld(INITIAL_WORLD_ID);
    if (!existingWorld) {
      this.db.prepare(`
        INSERT INTO worlds (id, name, seed, owner_id, tick, speed, paused, sim_state, created_at, updated_at)
        VALUES (?, ?, ?, ?, 0, 1, 0, '{}', ?, ?)
      `).run(INITIAL_WORLD_ID, INITIAL_WORLD_ID, seed, ownerId, now, now);
    }
    this.db.prepare('INSERT OR IGNORE INTO world_access (world_id, user_id, role) VALUES (?, ?, ?)')
      .run(INITIAL_WORLD_ID, ownerId, 'owner');
    this.db.prepare('INSERT OR IGNORE INTO world_access (world_id, user_id, role) VALUES (?, ?, ?)')
      .run(INITIAL_WORLD_ID, memberId, 'member');

    // Exactly one master admin, named by the deployment. Idempotent: running it
    // twice changes nothing; it never touches a password and never duplicates an
    // account. The default is the first historical account.
    const masterEmail = (process.env.MASTER_ADMIN_EMAIL || SEED_ACCOUNTS[0].email).toLowerCase();
    this.db.prepare('UPDATE users SET is_master = CASE WHEN lower(email) = ? THEN 1 ELSE 0 END').run(masterEmail);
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

  saveWorld(world: WorldRow): void {
    this.db.prepare(`
      UPDATE worlds SET tick = ?, speed = ?, paused = ?, sim_state = ?, updated_at = ? WHERE id = ?
    `).run(world.tick, world.speed, world.paused ? 1 : 0, world.sim_state, Date.now(), world.id);
  }

  /**
   * A reset is a *new world under the same name*: the seed goes, and with it the
   * band, the terrain, the weather history and the chronicle. Keeping the seed
   * and clearing the state — what this did before — was a rewind of the same
   * people to their first day, not a new world.
   */
  resetWorld(worldId: string, seed: number): void {
    this.db.prepare('DELETE FROM events WHERE world_id = ?').run(worldId);
    this.db.prepare('UPDATE worlds SET seed = ?, tick = 0, speed = 1, paused = 0, sim_state = \'{}\', updated_at = ? WHERE id = ?')
      .run(seed, Date.now(), worldId);
  }

  insertEvent(worldId: string, tick: number, kind: string, severity: number, data: unknown): EventRow {
    const result = this.db.prepare(`
      INSERT INTO events (world_id, tick, kind, severity, data, created_at) VALUES (?, ?, ?, ?, ?, ?)
    `).run(worldId, tick, kind, severity, JSON.stringify(data), Date.now());
    const id = Number(result.lastInsertRowid);
    return { id, world_id: worldId, tick, kind, severity, data: JSON.stringify(data), created_at: Date.now() };
  }

  listEvents(worldId: string, limit = 100): EventRow[] {
    return this.db.prepare(`
      SELECT * FROM events WHERE world_id = ? ORDER BY id DESC LIMIT ?
    `).all(worldId, Math.max(1, Math.min(500, limit))) as unknown as EventRow[];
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

  countEvents(worldId: string): number {
    const row = this.db.prepare('SELECT COUNT(*) AS n FROM events WHERE world_id = ?').get(worldId) as unknown as { n: number };
    return row?.n ?? 0;
  }

  audit(worldId: string | null, userId: string | null, action: string, details: unknown): void {
    this.db.prepare('INSERT INTO audit (world_id, user_id, action, details, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(worldId, userId, action, JSON.stringify(details ?? {}), Date.now());
  }

  close(): void {
    try { this.db.close(); } catch { /* already closed */ }
  }
}
