import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createServer, worldPaths, type ServerContext } from '../src/app';

/**
 * Where the files of a world live, and who is allowed to reach them.
 *
 * A server used to resolve everything that is not the world database from
 * `DATA_DIR` alone. Every suite names its own `dbFile` — that is how a test
 * world is made — and still got the store of the directory it was run from for
 * its bodies' memories. On the machine this game runs on that directory is
 * `./data`, which is the deployed world mounted at `/data`, so `npm test` wrote
 * into a living world and `forgetWorld` deleted from it: 844 records became 6
 * (session 75, recorded in the README).
 *
 * The rule now is that **a world's files are beside that world's database**. One
 * database, one memory store, one secret, all in the same directory: a store
 * opened on one file cannot reach another world's state, and a test that points
 * at a temporary directory cannot reach a deployed one.
 *
 * This file is that rule as a test: it was written first, it failed first (all
 * ten cases, against the code that had the hole), and it passes against the one
 * that closes it.
 */

const dirs: string[] = [];
const contexts: ServerContext[] = [];

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'ais-paths-'));
  dirs.push(dir);
  return dir;
}

/** A secret long enough for the store's own policy, and never a real one. */
const TEST_SECRET = 'test-secret-value-0123456789abcdef';

async function open(dir: string, opts: { memFile?: string; seedFile?: string } = {}): Promise<ServerContext> {
  const server = await createServer({
    dbFile: join(dir, 'world.db'),
    appSecret: TEST_SECRET,
    logger: false,
    ...opts,
  });
  contexts.push(server);
  return server;
}

afterEach(async () => {
  // The directories go only after the stores are closed: a file deleted under an
  // open SQLite connection leaves a WAL the next test cannot read.
  for (const server of contexts.splice(0)) await server.close();
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('the files a world owns', () => {
  it('the memory store and the secret sit beside the database that names them', () => {
    const paths = worldPaths({ dbFile: '/worlds/far/world.db' }, {});
    expect(paths.dbFile).toBe('/worlds/far/world.db');
    expect(paths.memFile).toBe('/worlds/far/memory.db');
    expect(paths.secretFile).toBe('/worlds/far/app.secret');
  });

  it('a database named without a directory still puts its files in that directory', () => {
    const paths = worldPaths({ dbFile: 'world.db' }, {});
    expect(paths.memFile).toBe('memory.db');
    expect(paths.secretFile).toBe('app.secret');
  });

  it('DATA_DIR is the world the server is deployed to: its database and its stores', () => {
    const paths = worldPaths({}, { DATA_DIR: '/data' });
    expect(paths.dbFile).toBe('/data/world.db');
    expect(paths.memFile).toBe('/data/memory.db');
    expect(paths.secretFile).toBe('/data/app.secret');
  });

  it('MEMORY_FILE and DB_FILE name the files a deployment wants elsewhere', () => {
    const paths = worldPaths({}, { DATA_DIR: '/data', DB_FILE: '/mnt/big/world.db', MEMORY_FILE: '/mnt/mem/memory.db' });
    expect(paths.dbFile).toBe('/mnt/big/world.db');
    expect(paths.memFile).toBe('/mnt/mem/memory.db');
    // The secret follows the database, not `DATA_DIR`: a deployment that moved
    // its world moved the key that decrypts its TOTP secrets with it.
    expect(paths.secretFile).toBe('/mnt/big/app.secret');
  });

  it('an option beats the environment, so a caller is never overridden by the shell', () => {
    const paths = worldPaths(
      { dbFile: '/tmp/a/world.db', memFile: '/tmp/a/mine.db' },
      { DATA_DIR: '/data', MEMORY_FILE: '/data/memory.db' },
    );
    expect(paths.dbFile).toBe('/tmp/a/world.db');
    expect(paths.memFile).toBe('/tmp/a/mine.db');
  });

  it('a server given only a database never resolves the directory it was run from', () => {
    // This is the exact shape every suite uses, and the exact line that used to
    // open the deployed store: `./data/memory.db`, relative to the cwd.
    const dir = tempDir();
    const runDirStore = resolve('data', 'memory.db');
    const paths = worldPaths({ dbFile: join(dir, 'world.db') }, {});
    expect(resolve(paths.memFile)).not.toBe(runDirStore);
    expect(dirname(paths.memFile)).toBe(dir);
    expect(isAbsolute(paths.memFile)).toBe(true);
  });

  it('a server opened on its own database writes its memories there and nowhere else', async () => {
    const dir = tempDir();
    const server = await open(dir);
    expect(server.memory.file).toBe(join(dir, 'memory.db'));
    expect(existsSync(server.memory.file)).toBe(true);
    // The world database and the memory store are the two files of one world,
    // and they are in the same place as each other.
    expect(server.store.dataDir).toBe(dir);
  });

  it('two worlds opened in one process do not share one memory store', async () => {
    const a = await open(tempDir());
    const b = await open(tempDir());
    expect(a.memory.file).not.toBe(b.memory.file);

    a.memory.remember({
      id: 'world-a:body-a:death',
      worldId: 'w-a',
      bodyId: 'b-a',
      at: 1_440,
      kind: 'death',
      about: 'b-a',
      place: { x: 40, y: 60 },
      facts: { name: 'Aru', cause: 'thirst' },
      text: 'Aru died of thirst.',
      salience: 1,
      provenance: 'death',
    });

    expect(a.memory.count('b-a')).toBe(1);
    expect(a.memory.recall('b-a', 'Aru')).toHaveLength(1);
    // The other world's bodies' ids can collide with these by construction — a
    // body's id is derived from its seed and index — and that collision must
    // read as nobody, not as somebody else's memory.
    expect(b.memory.count('b-a')).toBe(0);
    expect(b.memory.recall('b-a', 'Aru')).toHaveLength(0);
    expect(b.memory.recent('b-a')).toHaveLength(0);
  });

  it('forgetting a world empties its own store and leaves the other one whole', async () => {
    const a = await open(tempDir());
    const b = await open(tempDir());
    const record = (worldId: string, bodyId: string, name: string) => ({
      id: `${worldId}:${bodyId}:death`,
      worldId,
      bodyId,
      at: 2_000,
      kind: 'death',
      about: bodyId,
      place: null,
      facts: { name, cause: 'cold' },
      text: `${name} died of cold.`,
      salience: 1,
      provenance: 'death',
    });
    a.memory.rememberAll([record('w-a', 'b-a1', 'Aru'), record('w-a', 'b-a2', 'Ino')]);
    b.memory.remember(record('w-b', 'b-b1', 'Oca'));

    a.memory.forgetWorld('w-a');
    expect(a.memory.count()).toBe(0);
    expect(b.memory.count()).toBe(1);
    expect(b.memory.recall('b-b1', 'Oca')).toHaveLength(1);
  });

  it('a seed file belongs to the server that named it, not to the process', async () => {
    // The option used to be written into `process.env.USERS_SEED_FILE`, so the
    // next server a process opened inherited the previous one's seed file — the
    // same fault as the paths, one field over.
    const seed = join(tempDir(), 'users.seed.json');
    writeFileSync(seed, JSON.stringify({ 'owner@example.com': 'scrypt$aa$bb' }));
    const named = await open(tempDir(), { seedFile: seed });
    const plain = await open(tempDir());
    expect(named.store.seedFile).toBe(seed);
    expect(plain.store.seedFile).not.toBe(seed);
    // What a server without a seed file gets is the deployment's, and only that.
    expect(plain.store.seedFile).toBe(process.env.USERS_SEED_FILE);
  });

  it('a memory store named by an option is used instead of the one beside the database', async () => {
    const dir = tempDir();
    const memFile = join(tempDir(), 'memory.db');
    const server = await open(dir, { memFile });
    expect(server.memory.file).toBe(memFile);
    expect(existsSync(memFile)).toBe(true);
    expect(existsSync(join(dir, 'memory.db'))).toBe(false);
  });
});
