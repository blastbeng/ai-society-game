import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { openMemory } from '@ais/memory';
import { Store, freezeDatabase } from '../src/db';
import { Backup, backupOptions, type BackupOptions } from '../src/backup';

/**
 * The cloud copy of the world, proven without a cloud.
 *
 * `run` is the only thing that speaks to `rclone`, so a test gives it a
 * directory and gets the whole mechanism — names, ordering, rotation, restore
 * order — with no network and no binary. What is asserted is the promise that
 * matters on the hybrid deployment: **whatever the world lost from RAM comes
 * back byte for byte, and a failure never turns into a new empty world.**
 */

const SEED = join(tmpdir(), 'no-such-seed-file.json');
const REMOTE = 'drive:ais-society';

interface Remote {
  run: (args: string[]) => Promise<string>;
  calls: string[][];
  /** Turn the uplink off, as a household router does. */
  down: boolean;
  /** Fail this many calls, as a token fetch or a name that has not resolved yet. */
  failNext: number;
  /** Damage or delete an object, as a torn upload does. */
  path: (relative: string) => string;
  /**
   * A name the cloud holds *twice*. Google Drive has no unique names, so this is
   * what the real folder looked like after the move: two `world.db.gz`.
   */
  dupes: Set<string>;
}

function fakeRemote(root: string): Remote {
  const calls: string[][] = [];
  const remotePath = (raw: string): string => {
    // Any `<scheme>:` — `drive:`, `gdrive:`, or the S3 name one test uses to
    // prove that a backend without a bin is not sent a Drive flag.
    const scheme = /^[a-z0-9]+:/.exec(raw);
    if (!scheme) return raw;
    return join(root, raw.slice(scheme[0].length));
  };
  const state: Remote = {
    calls,
    down: false,
    failNext: 0,
    path: (relative) => join(root, 'ais-society', relative),
    dupes: new Set<string>(),
    run: async (args) => {
      calls.push(args);
      if (state.down) throw new Error('dial tcp 203.0.113.1:443: connect: network is unreachable');
      if (state.failNext > 0) {
        state.failNext -= 1;
        throw new Error('CRITICAL: Failed to create file system for "gdrive:ais-society": couldn\'t fetch token');
      }
      // `Backup` prefixes every call with its own flags (`--config`, `--retries`…)
      // and a delete carries a backend flag too. The test reads the call the way
      // rclone does: the command is the first word that is not a flag, and the
      // paths are the words after it that are not flags either.
      const known = new Set(['copyto', 'lsf', 'deletefile']);
      const at = args.findIndex((word) => known.has(word));
      const command = args[at === -1 ? 0 : at];
      const rest = args.slice((at === -1 ? 0 : at) + 1).filter((word) => !word.startsWith('-'));
      const [a, b] = rest;
      switch (command) {
        case 'copyto': {
          const to = remotePath(b);
          mkdirSync(dirname(to), { recursive: true });
          copyFileSync(remotePath(a), to);
          return '';
        }
        case 'lsf': {
          const dir = remotePath(a);
          const names = (() => {
            try {
              return readdirSync(dir);
            } catch {
              return [] as string[];
            }
          })();
          // A name held twice is listed twice at the root, which is what Drive
          // does — and what a restore has to be protected from.
          if (dir.endsWith('ais-society')) {
            for (const name of state.dupes) if (names.includes(name)) names.push(name);
          }
          return names.join('\n');
        }
        case 'deletefile': {
          const target = remotePath(a);
          const name = target.split('/').pop() ?? '';
          // One delete removes one object: a duplicate name survives the first.
          if (state.dupes.has(name)) {
            state.dupes.delete(name);
            return '';
          }
          if (!existsSync(target)) throw new Error(`directory not found: ${target}`);
          rmSync(target, { force: true });
          return '';
        }
        default:
          throw new Error(`unexpected rclone command: ${command}`);
      }
    },
  };
  return state;
}

interface Scene {
  dir: string;
  remote: Remote;
  backup: Backup;
  store: Store;
  memory: ReturnType<typeof openMemory>;
  clock: { now: number };
}

let scene: Scene | null = null;

function make(overrides: Partial<BackupOptions> = {}): Scene {
  const dir = mkdtempSync(join(tmpdir(), 'ais-backup-'));
  const remote = fakeRemote(join(dir, 'cloud'));
  const store = new Store(join(dir, 'world.db'), SEED);
  const memory = openMemory(join(dir, 'memory.db'));
  const clock = { now: 1_700_000_000_000 };
  const backup = new Backup({
    dir,
    remote: REMOTE,
    vacuumInto: (out) => store.snapshotTo(out),
    vacuumMemory: (out) => freezeDatabase(join(dir, 'memory.db'), out),
    run: remote.run,
    now: () => clock.now,
    // The 3 s pause a real uplink gets before one more try is a kindness to a
    // token fetch; here it would only make the suite slower.
    pushDelayMs: 1,
    ...overrides,
  });
  scene = { dir, remote, backup, store, memory, clock };
  return scene;
}

afterEach(() => {
  if (!scene) return;
  try { scene.store.close(); } catch { /* already closed */ }
  try { scene.memory.close(); } catch { /* already closed */ }
  rmSync(scene.dir, { recursive: true, force: true });
  scene = null;
});

/** Wait for a snapshot that runs off the save clock, without guessing a delay. */
async function until(done: () => boolean, timeoutMs = 10_000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (done()) return true;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return done();
}

/** Remove the live database, as a cold boot of the RAM deployment does. */
function wipeRam(dir: string): void {
  for (const name of ['world.db', 'world.db-wal', 'world.db-shm', 'memory.db', 'memory.db-wal', 'memory.db-shm']) {
    rmSync(join(dir, name), { force: true });
  }
}

describe('the world has a copy outside this machine', () => {
  it('gives back the same world it froze', async () => {
    const s = make();
    s.memory.remember({
      id: 'm1', worldId: 'w1', bodyId: 'b1', at: 1, kind: 'saw', about: null,
      place: null, text: 'the river rose', salience: 1, provenance: 'tick 1',
    });
    s.store.insertEvent('society', 10, 'rain', 1, { mm: 4 });
    await s.backup.snapshotAndPush(4242);

    expect(s.remote.path('world.db.gz')).toSatisfy(existsSync);
    expect(s.remote.path('memory.db.gz')).toSatisfy(existsSync);

    s.store.close();
    s.memory.close();
    wipeRam(s.dir);

    const restored = await s.backup.restore();
    expect(restored.from).toBe('latest');

    const again = new Store(join(s.dir, 'world.db'), SEED);
    expect(again.countEvents('society')).toBe(1);
    again.close();

    // The bodies' memory travelled with the world: a mind without its past is
    // not the same mind, and the simulation cannot recompute it.
    expect(existsSync(join(s.dir, 'memory.db'))).toBe(true);
    const minds = openMemory(join(s.dir, 'memory.db'));
    expect(minds.count('b1')).toBe(1);
    minds.close();
  });

  it('leaves the RAM alone when the RAM already holds a world', async () => {
    const s = make();
    await s.backup.snapshotAndPush(10);
    const restored = await s.backup.restore();
    expect(restored.from).toBe('kept');
    expect(restored.file).toBe(join(s.dir, 'world.db'));
  });

  it('skips a poisoned latest and takes the history', async () => {
    const s = make();
    await s.backup.snapshotAndPush(100);
    s.clock.now += 1000;
    await s.backup.snapshotAndPush(200);

    // A torn upload of the alias: a file, but not a database.
    writeFileSync(s.remote.path('world.db.gz'), Buffer.from('not a database, just bytes'));
    s.store.close();
    s.memory.close();
    wipeRam(s.dir);

    const restored = await s.backup.restore();
    expect(restored.from).toBe('history');
    expect(existsSync(join(s.dir, 'world.db'))).toBe(true);
  });

  it('does not start from nothing: with no copy anywhere, restore refuses', async () => {
    const s = make();
    s.store.close();
    s.memory.close();
    wipeRam(s.dir);
    await expect(s.backup.restore()).rejects.toThrow(/no world to restore/);
    expect(existsSync(join(s.dir, 'world.db'))).toBe(false);
  });

  it('keeps one copy on the SSD when the uplink is dead', async () => {
    const fallbackDir = join(mkdtempSync(join(tmpdir(), 'ais-fallback-')), 'keep');
    const s = make({ fallbackDir });
    s.remote.down = true;
    await expect(s.backup.snapshotAndPush(777)).rejects.toThrow(/network is unreachable/);
    expect(s.backup.status().lastError).toMatch(/network is unreachable/);
    expect(existsSync(join(fallbackDir, 'world.db.gz'))).toBe(true);

    s.store.close();
    s.memory.close();
    wipeRam(s.dir);

    const restored = await s.backup.restore();
    expect(restored.from).toBe('fallback');
    rmSync(dirname(fallbackDir), { recursive: true, force: true });
  });

  it('can never leave two databases under one name', async () => {
    const s = make();
    await s.backup.snapshotAndPush(1);
    // The real folder looked exactly like this after the move: two objects
    // called `world.db.gz`, eight megabytes apart, and a restore would have had
    // to guess which one of them was the world.
    s.remote.dupes.add('world.db.gz');
    expect(readdirSync(s.remote.path('')).includes('world.db.gz')).toBe(true);

    s.clock.now += 60_000;
    await s.backup.snapshotAndPush(2);

    expect([...s.remote.dupes]).toHaveLength(0);
    // And the alias a restore reads is the one just written, not the older one.
    s.store.close();
    s.memory.close();
    wipeRam(s.dir);
    const restored = await s.backup.restore();
    expect(restored.from).toBe('latest');
    expect(existsSync(join(s.dir, 'world.db'))).toBe(true);
  });

  it('rotates the cloud history and never grows without a bound', async () => {
    const s = make({ keepHistory: 2, keepLocal: 2 });
    for (const tick of [1, 2, 3, 4]) {
      s.clock.now += 60_000;
      await s.backup.snapshotAndPush(tick);
    }
    const history = readdirSync(s.remote.path('history')).filter((n) => n.endsWith('.db.gz') && !n.endsWith('.mem.db.gz'));
    expect(history).toHaveLength(2);
    expect(s.backup.status().history).toBe(2);
    expect(readdirSync(join(s.dir, 'snapshots')).filter((n) => n.endsWith('.db.gz') && !n.endsWith('.mem.db.gz'))).toHaveLength(2);
  });

  it('tries the remote again once when it could not be opened at all', async () => {
    const s = make();
    // The first real deploy failed exactly here: a remote that cannot be built
    // never reaches rclone's own retries, and a quarter of an hour of the world
    // went unbacked for a token that failed to fetch once.
    s.remote.failNext = 1;
    await s.backup.snapshotAndPush(11);
    expect(s.backup.status().uploaded).toBe(1);
    expect(s.backup.status().lastError).toBe(null);
  });

  it('offers the frozen world again while the cloud is throttled, and freezes another meanwhile', async () => {
    const s = make({ everySeconds: 60, retrySeconds: 1, retryMaxSeconds: 8, pushDelayMs: 1 });
    const freezes = (): number =>
      readdirSync(join(s.dir, 'snapshots')).filter((n) => n.endsWith('.db.gz') && !n.endsWith('.mem.db.gz')).length;

    // The first real save after the move met Google Drive's `403
    // rateLimitExceeded`: every rclone in the world shares one client id, so the
    // uplink is throttled by somebody else's traffic for a minute at a time.
    s.remote.down = true;
    s.backup.maybeSnapshot(1);
    expect(await until(() => s.backup.status().lastError !== null)).toBe(true);
    expect(s.backup.status().uploaded).toBe(0);
    expect(freezes()).toBe(1);

    // Before the wait it has earned, the clock is not spent on another try.
    s.clock.now += 200;
    s.backup.maybeSnapshot(2);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(s.backup.status().lastError).not.toBe(null);

    // The uplink comes back a minute later: the *same* frozen world is offered
    // again — no second `VACUUM INTO`, no second gzip — and it is accepted.
    // The one refusal already doubled the wait: the base is 1 s, so the second
    // offer is due at 2 s, not at 1 s.
    s.remote.down = false;
    s.clock.now += 2_500;
    s.backup.maybeSnapshot(3);
    expect(await until(() => s.backup.status().uploaded === 1)).toBe(true);
    expect(s.backup.status().lastError).toBe(null);
    expect(freezes()).toBe(1);

    // An hour of refusal does not starve the RAM of a newer world: the freeze
    // keeps its own pace while the upload lags, and the wait stops growing.
    s.remote.down = true;
    s.clock.now += 61_000;
    s.backup.maybeSnapshot(4);
    expect(await until(() => s.backup.status().lastError !== null)).toBe(true);
    expect(freezes()).toBe(2);
    for (let i = 0; i < 20; i += 1) s.clock.now += 61_000;
    s.remote.down = false;
    s.backup.maybeSnapshot(5);
    expect(await until(() => s.backup.status().uploaded === 2, 20_000)).toBe(true);
    expect(s.backup.status().lastError).toBe(null);
  });

  it('uploads a snapshot that is already running only once at a time', async () => {
    const s = make();
    const first = s.backup.snapshotAndPush(5);
    const second = s.backup.snapshotAndPush(5);
    await Promise.all([first, second]);
    expect(s.backup.status().uploaded).toBe(1);
  });

  it('freezes on its own clock, and a save that comes too early does nothing', async () => {
    const s = make({ everySeconds: 60 });
    s.backup.maybeSnapshot(1);
    expect(await until(() => s.backup.status().uploaded === 1)).toBe(true);
    s.clock.now += 30_000;
    s.backup.maybeSnapshot(2);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(s.backup.status().uploaded).toBe(1);
    s.clock.now += 40_000;
    s.backup.maybeSnapshot(3);
    expect(await until(() => s.backup.status().uploaded === 2)).toBe(true);
  });

  it('freezes onto the disk, not into the RAM the world already fills', async () => {
    // The second full copy `VACUUM INTO` needs is the one that does not fit: on
    // the hybrid deployment `/data` is a tmpfs charged to the same cgroup as the
    // heap, so an image written there doubles the resident cost of a snapshot.
    const disk = mkdtempSync(join(tmpdir(), 'ais-backup-disk-'));
    const images: string[] = [];
    try {
      const s = make({
        fallbackDir: disk,
        vacuumInto: (out) => {
          images.push(out);
          writeFileSync(out, 'a frozen image, real enough for this question');
        },
      });
      await s.backup.snapshot(7);
      expect(images).toHaveLength(1);
      expect(images[0].startsWith(disk)).toBe(true);
      expect(existsSync(join(s.dir, '.snapshot.db'))).toBe(false);
    } finally {
      rmSync(disk, { recursive: true, force: true });
    }
  });

  it('throws away the scratch an earlier version froze into the world directory', () => {
    // The image moved to the disk in session 118; the one written before the
    // move did not move with it, and a 422 MB leftover in a tmpfs the world also
    // lives in is the ceiling this whole change was about.
    const disk = mkdtempSync(join(tmpdir(), 'ais-backup-disk-'));
    try {
      const s = make({ fallbackDir: disk });
      writeFileSync(join(s.dir, '.snapshot.db'), 'an image from the version before the move');
      writeFileSync(join(s.dir, '.restore-4242.db'), 'an unpack that never finished');
      s.backup.reapScratch();
      expect(existsSync(join(s.dir, '.snapshot.db'))).toBe(false);
      expect(existsSync(join(s.dir, '.restore-4242.db'))).toBe(false);
      // Nothing that is a world is touched: only scratch has these names.
      expect(existsSync(join(s.dir, 'world.db'))).toBe(true);
    } finally {
      rmSync(disk, { recursive: true, force: true });
    }
  });

  it('is off, not degraded, when no remote is named', async () => {
    const s = make({ remote: '' });
    await s.backup.snapshotAndPush(1);
    expect(s.backup.status().enabled).toBe(false);
    expect(s.remote.calls).toHaveLength(0);
    expect(s.backup.status().uploaded).toBe(0);
  });
});

describe('the cloud keeps three generations, and housekeeping does not use the bin', () => {
  it('clamps a configured history to the ceiling, and keeps it when it is lower', async () => {
    const over = make({ keepHistory: 24 });
    await over.backup.snapshotAndPush(1);
    // The ceiling is a parameter of the code, not of the environment.
    expect((over.backup as unknown as { keepHistory: number }).keepHistory).toBe(3);
    const under = make({ keepHistory: 2 });
    await under.backup.snapshotAndPush(1);
    expect((under.backup as unknown as { keepHistory: number }).keepHistory).toBe(2);
  });

  it('deletes for good: every deletefile asks the remote not to use the trash', async () => {
    // Drive's delete is a move to the trash, and the trash counts against the
    // quota: rewriting the alias on every save filled 5.7 GB of a 15 GB account.
    const s = make({ keepHistory: 1 });
    await s.backup.snapshotAndPush(1);
    await s.backup.snapshotAndPush(2);
    const deletes = s.remote.calls.filter((args) => args.includes('deletefile'));
    expect(deletes.length).toBeGreaterThan(0);
    for (const args of deletes) expect(args).toContain('--drive-use-trash=false');
  });

  it('does not send a Drive flag to a backend that has no bin', async () => {
    // `--drive-use-trash` is a flag of the drive backend: sent to another
    // remote it is an unknown flag, and every prune and alias rewrite would
    // fail — the folder would grow forever on a backend where a delete is
    // already final.
    const s = make({ remote: 's3:ais-society', keepHistory: 1 });
    await s.backup.snapshotAndPush(1);
    await s.backup.snapshotAndPush(2);
    const deletes = s.remote.calls.filter((args) => args.includes('deletefile'));
    expect(deletes.length).toBeGreaterThan(0);
    for (const args of deletes) expect(args).not.toContain('--drive-use-trash=false');
  });

  it('keeps three generations, each with its memory, and no orphan beside them', async () => {
    const s = make();
    for (let i = 1; i <= 6; i += 1) await s.backup.snapshotAndPush(i);
    const names = readdirSync(s.remote.path('history')).sort();
    const worlds = names.filter((n) => n.endsWith('.db.gz') && !n.endsWith('.mem.db.gz'));
    const memories = names.filter((n) => n.endsWith('.mem.db.gz'));
    expect(worlds.length).toBe(3);
    expect(memories.length).toBe(3);
    for (const mem of memories) expect(worlds).toContain(mem.replace(/\.mem\.db\.gz$/, '.db.gz'));
    // The newest generation is still the alias a cold boot reads first.
    expect(existsSync(s.remote.path('world.db.gz'))).toBe(true);
  });
});

describe('a failing durable copy is announced once per episode', () => {
  it('says it failed once, however many retries follow, and says it recovered once', async () => {
    const lines: string[] = [];
    const s = make({ alert: (line) => lines.push(line), retrySeconds: 1, everySeconds: 1 });
    s.remote.down = true;
    await expect(s.backup.snapshotAndPush(1)).rejects.toThrow();
    expect(lines.length).toBe(1);
    expect(lines[0]).toContain('failing');
    const uploads = (): number => s.remote.calls.filter((args) => args.includes('copyto')).length;
    // The uplink stays down for hours in production: that is one line, not one
    // per retry.
    await expect(s.backup.snapshotAndPush(2)).rejects.toThrow();
    // And the retry of the *same* frozen image — the path a throttled cloud
    // takes, from the save clock — is the same episode: it tries again and says
    // nothing new.
    const tried = uploads();
    s.clock.now += 60_000;
    s.backup.maybeSnapshot(2);
    expect(await until(() => uploads() > tried, 5_000)).toBe(true);
    expect(lines.length).toBe(1);
    // Back: the crossing is said once too. Which of the two lands first — the
    // retry of the frozen image the throttled cloud is still holding, or the
    // next freeze — is a race, so the loop waits for the word instead of
    // assuming that the first call after "the uplink is up" is the one that
    // gets through (`snapshotAndPush` answers early while the retry is in
    // flight, which is correct and must not be mistaken for a lost recovery).
    s.remote.down = false;
    for (let i = 0; i < 50 && lines.length < 2; i += 1) {
      await s.backup.snapshotAndPush(3);
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    expect(lines.length).toBe(2);
    expect(lines[1]).toContain('back');
  });

  it('stays quiet when the copy never failed', async () => {
    const lines: string[] = [];
    const s = make({ alert: (line) => lines.push(line) });
    await s.backup.snapshotAndPush(1);
    expect(lines).toEqual([]);
  });
});

describe('the parameters of the backup', () => {
  it('reads the environment, with the world\'s own defaults', () => {
    const plain = backupOptions('/data', {} as NodeJS.ProcessEnv);
    expect(plain.remote).toBe('');
    expect(plain.everySeconds).toBe(900);
    expect(plain.keepLocal).toBe(3);
    expect(plain.keepHistory).toBe(3);
    expect(plain.keepHistoryMax).toBe(3);

    const told = backupOptions('/data', {
      BACKUP_REMOTE: ' drive:ais-society ',
      BACKUP_SNAPSHOT_SECONDS: '300',
      BACKUP_KEEP_LOCAL: '2',
      BACKUP_KEEP_HISTORY: '8',
      BACKUP_FALLBACK_DIR: '/ssd/keep',
      RCLONE_CONFIG: '/etc/rclone/rclone.conf',
      BACKUP_BWLIMIT: '2M',
    } as NodeJS.ProcessEnv);
    expect(told.remote).toBe('drive:ais-society');
    expect(told.everySeconds).toBe(300);
    expect(told.keepLocal).toBe(2);
    // The environment may lower the history, never raise it above the ceiling:
    // twenty-four was what filled the Drive (2026-12-02).
    expect(told.keepHistory).toBe(8);
    expect(told.keepHistoryMax).toBe(3);
    expect(told.fallbackDir).toBe('/ssd/keep');
    expect(told.config).toBe('/etc/rclone/rclone.conf');
    expect(told.bwlimit).toBe('2M');
  });

  it('never accepts a cadence or a count below its floor', () => {
    const told = backupOptions('/data', { BACKUP_SNAPSHOT_SECONDS: '0', BACKUP_KEEP_LOCAL: '-4' } as NodeJS.ProcessEnv);
    expect(told.everySeconds).toBe(900);
    expect(told.keepLocal).toBe(3);
  });
});
