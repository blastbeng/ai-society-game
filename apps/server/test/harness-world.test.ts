import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  HARNESS_RULE, assertOwnDb, assertOwnDir, forgetWorldDir, ownedDirs, ownWorldDir, scratchEnv,
} from '../../../scripts/lib/harness-world.mjs';

/**
 * A harness never opens a world it did not create — as a rule the code enforces.
 *
 * `docs/operations.md` had the sentence before the incident of 2026-12-15 and it
 * did not prevent it: a capture session read the live database and left an
 * account in it. A rule that only lives in a document is advice. These tests are
 * what makes it a guard: the directory a harness may put a world in is one **it
 * created in this process**, the environment of a server it boots carries no
 * inherited path, and a direct SQLite read outside those directories is refused
 * with the rule in the message.
 */

const env = { ...process.env };
const extra: string[] = [];

function leftover(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  extra.push(dir);
  return dir;
}

afterEach(() => {
  for (const key of ['DB_FILE', 'DATA_DIR', 'MEMORY_FILE', 'USERS_SEED_FILE']) {
    if (env[key] === undefined) delete process.env[key];
    else process.env[key] = env[key];
  }
  for (const dir of extra.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('the door a harness gets its world through', () => {
  it('makes a directory under the temp directory of this run, and no other', () => {
    const dir = ownWorldDir('ais-harness-test-');
    try {
      expect(dir.startsWith(resolve(tmpdir()))).toBe(true);
      expect(existsSync(dir)).toBe(true);
      expect(ownedDirs()).toContain(dir);
      expect(assertOwnDir(dir)).toBe(dir);
    } finally {
      forgetWorldDir(dir);
    }
    expect(existsSync(dir)).toBe(false);
    expect(() => assertOwnDir(dir)).toThrow(HARNESS_RULE);
  });

  it('refuses a directory it did not create, however close its name is', () => {
    const mine = ownWorldDir('ais-harness-test-');
    const stranger = leftover('ais-harness-test-');
    try {
      // A sibling that merely starts with the same characters is not ours: a
      // prefix comparison would let `…-evil` pass for `…`.
      expect(() => assertOwnDb(join(mine, 'world.db'))).not.toThrow();
      expect(() => assertOwnDb(join(stranger, 'world.db'))).toThrow(HARNESS_RULE);
      expect(() => assertOwnDb(join(mine, '..', 'elsewhere', 'world.db'))).toThrow(HARNESS_RULE);
      // The deployment's own database is the one the rule exists for.
      expect(() => assertOwnDb('./data/world.db', 'capture.mjs'))
        .toThrow(/capture\.mjs tried to open .*data\/world\.db.*never opens a world it did not create/);
    } finally {
      forgetWorldDir(mine);
    }
  });

  it('builds the environment of a booted server inside that directory, and inherits no path', () => {
    // A shell that has been used on the deployment has these set; a harness that
    // paints them over `...process.env` would hand the real world to the server
    // it just booted. `scratchEnv` deletes them first.
    process.env.DB_FILE = '/somewhere/real/world.db';
    process.env.DATA_DIR = '/somewhere/real';
    process.env.MEMORY_FILE = '/somewhere/real/memory.db';
    process.env.USERS_SEED_FILE = '/somewhere/real/users.seed.json';
    const dir = ownWorldDir('ais-harness-test-');
    try {
      const built = scratchEnv(dir, { PORT: '1234' });
      expect(built.DATA_DIR).toBe(dir);
      expect(built.DB_FILE).toBe(join(dir, 'world.db'));
      expect(built.MEMORY_FILE).toBe(join(dir, 'memory.db'));
      expect(built.USERS_SEED_FILE).toBe(join(dir, 'no-seeds.json'));
      expect(built.PORT).toBe('1234');
      expect(JSON.stringify(built)).not.toContain('/somewhere/real');
    } finally {
      forgetWorldDir(dir);
    }
    // And an environment for a directory the harness did not make is refused.
    expect(() => scratchEnv(leftover('ais-harness-test-'))).toThrow(HARNESS_RULE);
  });
});
