import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { Store } from '../src/db';

/**
 * The inspector's door: a world opened for reading cannot be written.
 *
 * The defect this file is written against happened on 2026-12-15. The live
 * database held an account nobody had made through the product — `shot-user`,
 * `created_at` 0, address in a reserved TLD, owner of the initial world — and it
 * had been inserted by a *diagnostic* that opened `data/world.db` with the
 * ordinary `Store`: that constructor creates the directory, sets WAL, migrates
 * and runs bootstrap, so merely looking at a world was an edit of it.
 *
 * So there are two rules here, and each is a test:
 *
 * 1. **A read-only store reads what exists and writes nothing** — not the file,
 *    not a row, not a migration, not a bootstrap (a missing seed account is not
 *    put back) — and it creates nothing at all, not even a directory.
 * 2. **Writing through it fails at SQLite**, not at a caller's discipline:
 *    `query_only` refuses the statement, so no method of `Store` can change a
 *    world by being called.
 */

const NO_SEEDS = '';
const dirs: string[] = [];

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'ais-readonly-'));
  dirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function userCount(store: Store): number {
  const row = store.db.prepare('SELECT count(*) AS n FROM users').get() as unknown as { n: number };
  return row.n;
}

describe('a world opened for reading', () => {
  it('reads the world as it is and does not write one byte of it', () => {
    const dir = tempDir();
    const file = join(dir, 'world.db');
    const writer = new Store(file, NO_SEEDS);
    expect(userCount(writer)).toBe(2);
    // One account taken out by hand, so a bootstrap on the next open would put it
    // back: what the reader must not do is exactly what the ordinary door does.
    writer.db.prepare('DELETE FROM users WHERE email = ?').run('member@example.com');
    writer.close();
    const bytes = readFileSync(file);
    const mtime = statSync(file).mtimeMs;

    const reader = new Store(file, NO_SEEDS, { readOnly: true });
    expect(reader.readOnly).toBe(true);
    // The account that is gone stays gone, and the account that is there is read.
    expect(userCount(reader)).toBe(1);
    expect(reader.getUserByEmail('owner@example.com')?.role).toBe('admin');
    expect(reader.getWorld('society')?.seed).toBeTypeOf('number');
    // The report a reader exists for is a read too.
    expect(reader.debrisAccounts()).toEqual([]);
    reader.close();

    expect(readFileSync(file).equals(bytes)).toBe(true);
    expect(statSync(file).mtimeMs).toBe(mtime);
  });

  it('creates nothing at all, not even the directory it was pointed at', () => {
    const dir = tempDir();
    const missing = join(dir, 'never-created', 'world.db');
    expect(() => new Store(missing, NO_SEEDS, { readOnly: true }))
      .toThrow(/cannot read .*never-created.*world\.db/);
    expect(existsSync(join(dir, 'never-created'))).toBe(false);
  });

  it('refuses a write at SQLite, so no method of Store can edit the world', () => {
    const dir = tempDir();
    const file = join(dir, 'world.db');
    new Store(file, NO_SEEDS).close();
    const reader = new Store(file, NO_SEEDS, { readOnly: true });
    try {
      const owner = reader.getUserByEmail('owner@example.com')!;
      expect(() => reader.setPassword(owner.id, 'scrypt$salt$hash', true)).toThrow(/readonly/i);
      expect(() => reader.db.prepare('DELETE FROM users').run()).toThrow(/readonly/i);
      expect(() => reader.setSetting('a-key', 'a-value')).toThrow(/readonly/i);
    } finally {
      reader.close();
    }
  });
});
