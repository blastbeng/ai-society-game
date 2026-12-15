/**
 * A harness never opens a world it did not create.
 *
 * On 2026-12-15 the live world was found holding an account nobody had made
 * through the product — `shot-user`, address in a reserved TLD, `created_at` 0,
 * owner of the initial world — inserted straight into the production database by
 * a capture session that had *read* the operator's own file. A written rule
 * ("a harness takes its own copy", `docs/operations.md`) did not stop it and
 * would not stop the next one, so the rule is here, as code every harness goes
 * through:
 *
 * - **`ownWorldDir()`** is the only way a harness gets a directory for a world.
 *   It is a `mkdtemp` under the OS temp directory, and this process remembers
 *   that it made it.
 * - **`scratchEnv(dir)`** is the only way a harness builds the environment of a
 *   server it boots: `DATA_DIR`, `DB_FILE`, `MEMORY_FILE` and `USERS_SEED_FILE`
 *   are forced inside that directory, and the inherited values are *deleted*
 *   first, so a deployment's own paths cannot leak in through `process.env`.
 * - **`assertOwnDb(file)`** is the door of every direct SQLite read: a file
 *   outside a directory this run created is refused, loudly, naming the rule.
 *   A harness that has to inspect a world it does not own reads it through
 *   `Store`'s read-only door instead (`StoreOptions.readOnly`), which cannot
 *   write a row.
 *
 * Copies are cheap and worlds are not: a world's lives are not a test fixture.
 */

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';

/** Said identically by the guard's error, `docs/operations.md` and the boot warning. */
export const HARNESS_RULE =
  'a harness never opens a world it did not create: it makes its own copy under the OS temp directory '
  + '(ownWorldDir) and boots the server with scratchEnv, so nothing of the deployment enters it';

/** Directories this process created, resolved, so a path is compared as a path. */
const owned = new Set();

/** A directory this run may put a world in. The only way a harness gets one. */
export function ownWorldDir(prefix = 'ais-harness-') {
  const dir = resolve(mkdtempSync(join(tmpdir(), prefix)));
  owned.add(dir);
  return dir;
}

/** The directories this run created — for a message that tells the truth about it. */
export function ownedDirs() {
  return [...owned];
}

/**
 * The environment of a server a harness boots: the world lives in `dir`, and
 * nothing of the deployment's paths or seed file is inherited.
 */
export function scratchEnv(dir, extra = {}) {
  const env = { ...process.env };
  for (const name of ['DB_FILE', 'DATA_DIR', 'MEMORY_FILE', 'USERS_SEED_FILE']) delete env[name];
  const owned = assertOwnDir(dir);
  return {
    ...env,
    DATA_DIR: owned,
    DB_FILE: join(owned, 'world.db'),
    MEMORY_FILE: join(owned, 'memory.db'),
    USERS_SEED_FILE: join(owned, 'no-seeds.json'),
    ...extra,
  };
}

/** `dir` must be one this run created. */
export function assertOwnDir(dir) {
  const where = resolve(dir);
  if (owned.has(where)) return where;
  throw new Error(`${HARNESS_RULE} — ${where} is not a directory this run created`
    + ` (${owned.size ? ownedDirs().join(', ') : 'none'})`);
}

/**
 * The door of a direct SQLite read: the file must live in a directory this run
 * created. `what` names the reader, so the message says who was refused.
 */
export function assertOwnDb(dbFile, what = 'this harness') {
  const file = resolve(dbFile);
  for (const dir of owned) {
    if (file.startsWith(dir + sep)) return file;
  }
  throw new Error(`${what} tried to open ${file}, which ${HARNESS_RULE}`);
}

/** Remove a directory this run created, once the run is over. */
export function forgetWorldDir(dir) {
  const where = resolve(dir);
  owned.delete(where);
  rmSync(where, { recursive: true, force: true });
}
