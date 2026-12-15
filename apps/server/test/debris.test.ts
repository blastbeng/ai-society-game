import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { Store } from '../src/db';

/**
 * An account the world did not create is a report, and it is reported.
 *
 * The deployment found one on 2026-12-15 — `shot-user`, `created_at` 0, address
 * `shot@local.invalid`, owner of the initial world — and the only way it could
 * have been noticed was a `select` somebody thought of running months later. The
 * world creates accounts through two doors (bootstrap, with a timestamp; the
 * registration route, with a timestamp), so a row that has no creation time, or
 * that is addressed somewhere no message can reach (RFC 2606/6761), was written
 * by something that went around both. These tests are the definition:
 *
 * - a bootstrapped world reports **nothing**, including its own placeholder
 *   accounts (they live at `example.com`, which is reserved — so the report has
 *   to know which accounts the world itself creates);
 * - a row with `created_at` 0 is reported, with that reason;
 * - a row in a reserved TLD is reported, with that reason;
 * - an ordinary account with a real address and a real timestamp is not;
 * - nothing is deleted: the report is a read.
 */

const NO_SEEDS = '';
const dirs: string[] = [];
const env = { ...process.env };

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'ais-debris-'));
  dirs.push(dir);
  return dir;
}

function restoreEnv(): void {
  for (const key of ['SEED_ADMIN_EMAIL', 'SEED_MEMBER_EMAIL', 'SEED_ADMIN_NAME', 'SEED_MEMBER_NAME', 'MASTER_ADMIN_EMAIL']) {
    if (env[key] === undefined) delete process.env[key];
    else process.env[key] = env[key];
  }
}

/** An account inserted the way a harness inserts one: straight into `users`. */
function insertAccount(store: Store, id: string, email: string, createdAt: number, role = 'user'): void {
  store.db.prepare(`
    INSERT INTO users (id, email, display_name, password_hash, role, status, must_change_password, totp_enabled, created_at)
    VALUES (?, ?, ?, ?, ?, 'active', 0, 0, ?)
  `).run(id, email, id, 'scrypt$c2FsdA$aGFzaA', role, createdAt);
}

afterEach(() => {
  restoreEnv();
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('the accounts this world did not create', () => {
  it('reports nothing for a world the world itself bootstrapped', () => {
    const store = new Store(join(tempDir(), 'world.db'), NO_SEEDS);
    try {
      // Both seed accounts live at `example.com`, a reserved domain: the report
      // has to exclude the accounts the world creates, or every fresh install
      // would open with a warning about its own two people.
      expect(store.getUserByEmail('owner@example.com')).not.toBeNull();
      expect(store.debrisAccounts()).toEqual([]);
    } finally {
      store.close();
    }
  });

  it('reports a row with no creation time, and a row in a reserved TLD', () => {
    const store = new Store(join(tempDir(), 'world.db'), NO_SEEDS);
    try {
      insertAccount(store, 'shot-user', 'shot@local.invalid', 0);
      insertAccount(store, 'aged-row', 'somebody@example.org', Date.now());
      // An address on no reserved domain at all: whatever else it is, it is not
      // this report's business. No public suffix, so it is nobody's real address.
      insertAccount(store, 'real-person', 'person@intranet', Date.now());
      // A real person's account: not debris, however it got here.
      insertAccount(store, 'guest', 'guest@mailbox.invalid-not.example.com', Date.now());
      const report = store.debrisAccounts();
      expect(report.map((a) => a.id)).toEqual(['shot-user', 'aged-row']);
      expect(report[0]).toMatchObject({
        id: 'shot-user',
        email: 'shot@local.invalid',
        role: 'user',
        createdAt: 0,
        reasons: ['created-at-zero', 'reserved-address'],
      });
      expect(report[1].reasons).toEqual(['reserved-address']);
      // It reports: the rows are all still there.
      expect(store.getUserById('shot-user')).not.toBeNull();
      expect(store.getUserById('aged-row')).not.toBeNull();
    } finally {
      store.close();
    }
  });

  it('reads a world it is only allowed to read', () => {
    const dir = tempDir();
    const file = join(dir, 'world.db');
    const writer = new Store(file, NO_SEEDS);
    insertAccount(writer, 'shot-user', 'shot@local.invalid', 0);
    writer.close();
    const reader = new Store(file, NO_SEEDS, { readOnly: true });
    try {
      expect(reader.debrisAccounts().map((a) => a.id)).toEqual(['shot-user']);
    } finally {
      reader.close();
    }
  });

  it('takes the accounts a deployment names as its own', () => {
    // A deployment that names its people may name them anywhere — including a
    // documented example domain. They are the world's people, not debris.
    process.env.SEED_ADMIN_EMAIL = 'administrator@example.org';
    process.env.SEED_MEMBER_EMAIL = 'companion@example.org';
    const store = new Store(join(tempDir(), 'world.db'), NO_SEEDS);
    try {
      expect(store.getUserByEmail('administrator@example.org')).not.toBeNull();
      expect(store.debrisAccounts()).toEqual([]);
    } finally {
      store.close();
    }
  });
});
