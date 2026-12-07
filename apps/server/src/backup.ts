import { spawn } from 'node:child_process';
import {
  copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync,
} from 'node:fs';
import { createReadStream, createWriteStream } from 'node:fs';
import { basename, join } from 'node:path';
import { createGunzip, createGzip, gunzipSync, gzipSync } from 'node:zlib';
import { pipeline } from 'node:stream/promises';
import { WORLD } from '@ais/world';
import { integrityCheck } from './db';

/**
 * The world's durable copy.
 *
 * On the hybrid deployment the live database sits in RAM and the only thing the
 * disk ever sees is what `rclone` uploads, so the question "is the world safe?"
 * is answered here and nowhere else. Four rules hold this file together:
 *
 * 1. **The cloud copy is a snapshot, never the live file.** `VACUUM INTO` freezes
 *    the open database into a consistent image with one read transaction; that
 *    image is gzipped and uploaded. Uploading the live file — through a FUSE
 *    mount, or by copying it while SQLite writes — would send whatever happened
 *    to be on disk between two writes, and a power cut in the middle of a
 *    checkpoint would make it unrecoverable.
 * 2. **A name that is never overwritten.** Each snapshot goes to `history/`
 *    under a new name, and only then is `world.db.gz` replaced by a server-side
 *    copy. A torn upload can therefore damage at most one object, never the
 *    "latest".
 * 3. **The world is never silently reborn.** `restore()` either returns a
 *    database that passed `PRAGMA integrity_check` — from the cloud, from the
 *    history, or from the last-resort copy on the SSD — or it throws, and the
 *    server refuses to start. An empty directory is not a new world: it is a
 *    failed restore.
 * 4. **What travels with the world travels with it.** The bodies' memory and the
 *    `app.secret` that signs the sessions are frozen beside the world in the same
 *    round, because a restored world whose sessions and memories are gone has
 *    lost state the simulation cannot recompute.
 *
 * Nothing here touches the tick. A snapshot is scheduled by the save clock, runs
 * asynchronously, and is single-flight: a slow uplink delays the next snapshot,
 * never the world.
 */

export interface BackupOptions {
  /** The directory holding the live database (`world.db`). */
  dir: string;
  /** `remote:path` of the cloud folder; empty disables the whole mechanism. */
  remote: string;
  /** Writes a consistent copy of the open database to a path. */
  vacuumInto?: (path: string) => void;
  /** Writes a consistent copy of the bodies' memory; absent means "nothing to freeze". */
  vacuumMemory?: (path: string) => void;
  /** Snapshot every this many real seconds. */
  everySeconds?: number;
  /** Snapshots kept beside the live database, in RAM. */
  keepLocal?: number;
  /** Snapshots kept in the cloud. Never more than `keepHistoryMax`. */
  keepHistory?: number;
  /**
   * The ceiling of `keepHistory`. It is a parameter of the code, not of the
   * environment: the owner's instruction is "keep at most three backups", and a
   * configuration that asked for twenty-four filled the Drive's quota with
   * trashed copies (2026-12-02).
   */
  keepHistoryMax?: number;
  /** Where a snapshot waits when the cloud is unreachable (an SSD, not the RAM). */
  fallbackDir?: string;
  /** The `rclone` binary. */
  bin?: string;
  /** The `rclone` configuration file, if it is not the default one. */
  config?: string;
  /** An upload ceiling, e.g. `2M` — the uplink is shared with a household. */
  bwlimit?: string;
  /**
   * The pause before a single push tries once more: a token fetch that failed
   * once is not a cloud that is away. Injected so a test need not wait 3 s.
   */
  pushDelayMs?: number;
  /** How long after a refused upload the same snapshot is offered again. */
  retrySeconds?: number;
  /** The ceiling of that wait, which doubles on every refusal. */
  retryMaxSeconds?: number;
  /** Runs `rclone`; injected so a test needs neither the binary nor a network. */
  run?: (args: string[]) => Promise<string>;
  /**
   * Told when the durable copy starts failing and when it comes back, **once
   * per episode**.
   *
   * The call is synchronous and must stay so: it is reached from the save clock,
   * and the world may not wait for a phone. The server hands this to
   * `AdminAlerts`, which queues the line and sends it from a clock of its own
   * (see `alerts.ts`). With no gateway the callback is absent and the same lines
   * go to the process log.
   */
  alert?: (line: string) => void;
  /** The clock, injected for the same reason. */
  now?: () => number;
  log?: (line: string) => void;
}

export interface BackupStatus {
  enabled: boolean;
  /** When the last upload succeeded. */
  lastPushAt: number | null;
  /** The last failure, as the remote described it. */
  lastError: string | null;
  /** Snapshots uploaded since boot. */
  uploaded: number;
  /** Bytes of the last gzipped world. */
  lastBytes: number;
  /** Bytes of the last gzipped memory. */
  lastMemoryBytes: number;
  /** How long freezing the database took, in ms. */
  lastSnapshotMs: number;
  /** Snapshots waiting in RAM. */
  snapshots: number;
  /** Snapshots in the cloud's history, as of the last prune. */
  history: number;
  /** When the last-resort copy was last written on the SSD. */
  fallbackAt: number | null;
}

export interface RestoredWorld {
  file: string;
  /** Where it came from: the RAM already, the `latest`, a `history` entry, or the SSD. */
  from: 'kept' | 'latest' | 'history' | 'fallback';
}

const LATEST = 'world.db.gz';
const LATEST_MEMORY = 'memory.db.gz';
const SECRET = 'app.secret';

/**
 * An rclone failure on one line, and **its end**, which is where the reason is.
 *
 * rclone prints its `NOTICE` lines first and the diagnosis last, so the first
 * 300 characters of a failure are a banner about a client_id and nothing about
 * what went wrong — which is exactly how the first real deploy reported
 * `x509: certificate signed by unknown authority` as `CRITICAL: Failed to create
 * f`. A long message keeps its tail.
 */
function short(err: unknown): string {
  const text = (err instanceof Error ? err.message : String(err)).replace(/\s+/g, ' ').trim();
  return text.length <= 600 ? text : `…${text.slice(-600)}`;
}

/** Runs the real `rclone`, with the timeouts a hung uplink needs. */
function spawnRclone(bin: string): (args: string[]) => Promise<string> {
  return (args) => new Promise<string>((resolve, reject) => {
    const child = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error(`rclone timed out after 300 s: ${args.slice(0, 2).join(' ')}`));
    }, 300_000);
    child.stdout.on('data', (chunk: Buffer) => { out += chunk.toString('utf8'); });
    child.stderr.on('data', (chunk: Buffer) => { err += chunk.toString('utf8'); });
    child.on('error', (e) => { clearTimeout(timer); reject(e); });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(out);
      else reject(new Error(err.trim() || `rclone exited ${code}`));
    });
  });
}

/** Numbers out of the environment, with the parameters of the world as defaults. */
function num(raw: string | undefined, fallback: number, min: number): number {
  const n = Number(raw);
  return Number.isFinite(n) && n >= min ? Math.round(n) : fallback;
}

export function backupOptions(dir: string, env: NodeJS.ProcessEnv = process.env): BackupOptions {
  return {
    dir,
    remote: (env.BACKUP_REMOTE || '').trim(),
    everySeconds: num(env.BACKUP_SNAPSHOT_SECONDS, WORLD.SNAPSHOT_SECONDS, 30),
    keepLocal: num(env.BACKUP_KEEP_LOCAL, WORLD.SNAPSHOT_KEEP, 1),
    keepHistory: num(env.BACKUP_KEEP_HISTORY, WORLD.SNAPSHOT_HISTORY, 1),
    keepHistoryMax: WORLD.SNAPSHOT_HISTORY_MAX,
    retrySeconds: num(env.BACKUP_RETRY_SECONDS, WORLD.SNAPSHOT_RETRY_SECONDS, 5),
    retryMaxSeconds: num(env.BACKUP_RETRY_MAX_SECONDS, WORLD.SNAPSHOT_RETRY_MAX_SECONDS, 30),
    fallbackDir: (env.BACKUP_FALLBACK_DIR || '').trim(),
    bin: env.RCLONE_BIN || 'rclone',
    config: env.RCLONE_CONFIG || '',
    bwlimit: env.BACKUP_BWLIMIT || '',
  };
}

export class Backup {
  private readonly dir: string;
  private readonly remote: string;
  /**
   * Whether the remote's delete parks the object in a bin that still counts
   * against the account — Google Drive does, every other backend rclone speaks
   * (S3, B2, a plain disk) does not. The pruning below is housekeeping of a
   * folder rewritten by design, so it is never undoable in a bin.
   */
  private readonly trashless: boolean;
  private readonly vacuumInto: ((path: string) => void) | null;
  private readonly vacuumMemory: ((path: string) => void) | null;
  private readonly everyMs: number;
  private readonly keepLocal: number;
  private readonly keepHistory: number;
  /** The ceiling of `keepHistory`, and of the cloud folder it prunes. */
  private readonly keepHistoryMax: number;
  private readonly retryBaseMs: number;
  private readonly retryMaxMs: number;
  private readonly pushDelayMs: number;
  private readonly fallbackDir: string;
  private readonly run: (args: string[]) => Promise<string>;
  private readonly now: () => number;
  private readonly log: (line: string) => void;
  /** Where an episode is announced; absent when no channel is configured. */
  private readonly alert: ((line: string) => void) | undefined;
  /** Whether the durable copy is currently failing (one announcement an episode). */
  private failing = false;
  private readonly snapshotsDir: string;
  private readonly dbFile: string;
  private readonly memoryFile: string;
  private readonly secretFile: string;

  private lastSnapshotAt = 0;
  /** The wait the next offer of an unconfirmed snapshot has earned. */
  private retryWaitMs: number;
  private lastAttemptAt = 0;
  private lastPushAt: number | null = null;
  private lastError: string | null = null;
  private uploaded = 0;
  private lastBytes = 0;
  private lastMemoryBytes = 0;
  private lastSnapshotMs = 0;
  private historyCount = 0;
  private fallbackAt: number | null = null;
  private seq = 0;
  private busy = false;
  private secretUploaded = false;
  /** The newest snapshot the cloud has not confirmed yet (shutdown pushes it). */
  private unconfirmed: string | null = null;

  constructor(opts: BackupOptions) {
    this.dir = opts.dir;
    this.remote = (opts.remote || '').trim();
    // `gdrive:` and its older alias `drive:` are the same backend, and the only
    // one of the documented targets whose delete goes to a bin. `--drive-use-trash`
    // is a flag of *that* backend: sent to an S3 remote it would be an unknown
    // flag, and every prune and every alias rewrite would fail.
    const provider = this.remote.split(':')[0].toLowerCase();
    this.trashless = provider === 'gdrive' || provider === 'drive';
    this.vacuumInto = opts.vacuumInto ?? null;
    this.vacuumMemory = opts.vacuumMemory ?? null;
    this.everyMs = Math.max(1, opts.everySeconds ?? WORLD.SNAPSHOT_SECONDS) * 1000;
    this.keepLocal = Math.max(1, opts.keepLocal ?? WORLD.SNAPSHOT_KEEP);
    this.keepHistoryMax = Math.max(1, opts.keepHistoryMax ?? WORLD.SNAPSHOT_HISTORY_MAX);
    this.keepHistory = Math.min(
      this.keepHistoryMax,
      Math.max(1, opts.keepHistory ?? WORLD.SNAPSHOT_HISTORY),
    );
    this.retryBaseMs = Math.max(1, opts.retrySeconds ?? WORLD.SNAPSHOT_RETRY_SECONDS) * 1000;
    this.retryMaxMs = Math.max(this.retryBaseMs, (opts.retryMaxSeconds ?? WORLD.SNAPSHOT_RETRY_MAX_SECONDS) * 1000);
    this.retryWaitMs = this.retryBaseMs;
    this.pushDelayMs = Math.max(0, opts.pushDelayMs ?? 3000);
    this.fallbackDir = (opts.fallbackDir || '').trim();
    this.now = opts.now ?? Date.now;
    this.log = opts.log ?? (() => { /* quiet by default: the caller has a logger */ });
    this.alert = opts.alert;
    this.snapshotsDir = join(this.dir, 'snapshots');
    this.dbFile = join(this.dir, 'world.db');
    this.memoryFile = join(this.dir, 'memory.db');
    this.secretFile = join(this.dir, SECRET);
    const base = opts.run ?? spawnRclone(opts.bin || 'rclone');
    const config = opts.config ? ['--config', opts.config] : [];
    const bwlimit = opts.bwlimit ? ['--bwlimit', opts.bwlimit] : [];
    this.run = (args) => base([...config, ...bwlimit, '--retries', '2', '--low-level-retries', '3', ...args]);
  }

  status(): BackupStatus {
    return {
      enabled: Boolean(this.remote),
      lastPushAt: this.lastPushAt,
      lastError: this.lastError,
      uploaded: this.uploaded,
      lastBytes: this.lastBytes,
      lastMemoryBytes: this.lastMemoryBytes,
      lastSnapshotMs: this.lastSnapshotMs,
      snapshots: this.localSnapshots().length,
      history: this.historyCount,
      fallbackAt: this.fallbackAt,
    };
  }

  /**
   * The durable copy started failing — said once, at the crossing.
   *
   * The channel is told when an episode *begins*, not on every retry: a cloud
   * that is throttled for an hour produces one line, not ninety. The line is
   * queued by `AdminAlerts` and leaves the machine from a clock of its own, so
   * the save clock never waits for it.
   */
  private announceFailure(err: unknown): void {
    if (this.failing) return;
    this.failing = true;
    this.alert?.(`[backup] the durable copy is failing: ${short(err)}`);
  }

  /** The next upload made it: the episode is closed, and said once. */
  private announceRecovered(): void {
    if (!this.failing) return;
    this.failing = false;
    this.alert?.(`[backup] the durable copy is back: uploads resume (${this.uploaded} since boot)`);
  }

  /**
   * Freeze the database and upload it, if the clock says a snapshot is due.
   * Never throws and never waits: the world is calling this from its save clock.
   */
  maybeSnapshot(tick: number): void {
    if (!this.remote || !this.vacuumInto) return;
    if (this.busy) return;
    // The world already holds a consistent image the cloud has not confirmed:
    // offer *that* again instead of freezing a newer world on every retry, which
    // would spend the SSD and the uplink to say the same thing. A throttled
    // cloud — `403 rateLimitExceeded`, which is what the first save after the
    // move met, because every rclone in the world shares one client id — clears
    // in a minute, and a quarter of an hour of the world is too much to wait for
    // it. The interval doubles on every refusal up to its ceiling.
    if (this.unconfirmed && this.now() - this.lastAttemptAt >= this.retryWaitMs) {
      this.lastAttemptAt = this.now();
      const file = this.unconfirmed;
      void this.retryUnconfirmed(file).catch((err) => this.log(`[backup] ${this.lastError ?? short(err)}`));
      return;
    }
    if (this.now() - this.lastSnapshotAt < this.everyMs) return;
    // A cloud that stays away must not cost the RAM its freshness: the freeze
    // goes on at its own pace, and the newest frozen world is what the next
    // upload (or the next restore) offers.
    this.lastSnapshotAt = this.now();
    this.lastAttemptAt = this.now();
    void this.snapshotAndPush(tick).catch((err) => this.log(`[backup] ${this.lastError ?? short(err)}`));
  }

  /** Offer the frozen snapshot the cloud refused once more, at the pace it has earned. */
  private async retryUnconfirmed(file: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      await this.push(file);
      this.unconfirmed = null;
      this.retryWaitMs = this.retryBaseMs;
    } catch (err) {
      this.lastError = short(err);
      this.retryWaitMs = Math.min(this.retryWaitMs * 2, this.retryMaxMs);
      this.announceFailure(err);
      throw err;
    } finally {
      this.busy = false;
    }
  }

  /** Freeze, gzip, upload — in that order, with the world still running. */
  async snapshotAndPush(tick: number): Promise<void> {
    if (!this.remote || !this.vacuumInto) return;
    if (this.busy) return;
    this.busy = true;
    let file: string | null = null;
    try {
      file = await this.snapshot(tick);
      this.unconfirmed = file;
      await this.push(file);
      this.unconfirmed = null;
      this.retryWaitMs = this.retryBaseMs;
    } catch (err) {
      this.lastError = short(err);
      this.retryWaitMs = Math.min(this.retryWaitMs * 2, this.retryMaxMs);
      this.announceFailure(err);
      // The snapshot exists and is consistent even when the upload failed: the
      // SSD keeps one of them, so a dead uplink costs the cloud copy and not
      // the world (the RAM would lose everything on a power cut).
      if (file) this.writeFallback(file);
      throw err;
    } finally {
      this.busy = false;
    }
  }

  /**
   * Where `VACUUM INTO` writes its image: the durable disk if this deployment
   * has one, and the world's own directory only when it has not.
   *
   * `VACUUM INTO` needs a second full copy of the database on a real filesystem
   * before the gzip can even start. In `/data` — a tmpfs on the hybrid
   * deployment, charged to the same `mem_limit` as the heap — that copy doubled
   * the resident cost of a snapshot: measured on 2026-12-07, a world of 433 MB
   * took the container to **1.075 GiB of 1.25 GiB** on a cold boot, because the
   * first save after a restore froze the world while the restore was still warm.
   * The SSD is already mounted for the last-resort copy, so the image is written
   * there and only the 47 MB gzip lands in RAM.
   */
  private scratchDir(): string {
    if (!this.fallbackDir) return this.dir;
    try {
      mkdirSync(this.fallbackDir, { recursive: true });
      return this.fallbackDir;
    } catch {
      // A disk that cannot be written is not a reason to stop backing the world
      // up: the image goes where the world already is, as it always did.
      return this.dir;
    }
  }

  /**
   * Throw away scratch a previous process left in the world's own directory.
   *
   * Moving the image to the disk does not move the one already written: on
   * 2026-12-07, the deploy that made this change found a 422 MB `.snapshot.db`
   * from the version before it sitting in the tmpfs, and a leftover is not state
   * — it is the scratch of a save that ended. A restore that was interrupted
   * leaves the same kind of thing (`.restore-<pid>.db`), and a process that
   * starts in an empty directory never sees either, so this is cheap insurance
   * on the one boot where the directory is not empty. Nothing here can be a
   * world: the world is `world.db` plus its `-wal` and `-shm`.
   */
  reapScratch(): void {
    if (this.scratchDir() !== this.dir) rmSync(join(this.dir, '.snapshot.db'), { force: true });
    let names: string[];
    try {
      names = readdirSync(this.dir);
    } catch {
      return;
    }
    for (const name of names) {
      if (name.startsWith('.restore-') && name.endsWith('.db')) rmSync(join(this.dir, name), { force: true });
    }
  }

  /**
   * The consistent image itself: `VACUUM INTO`, then gzip, then prune the RAM.
   *
   * The name carries the wall-clock instant first and the tick second, so the
   * cloud's history sorts by *when the world was written*: a reset world that
   * starts again from tick 0 must never sort behind the world it replaced.
   */
  async snapshot(tick: number): Promise<string> {
    if (!this.vacuumInto) throw new Error('this backup has no database to freeze');
    mkdirSync(this.snapshotsDir, { recursive: true });
    this.seq = (this.seq + 1) % 10_000;
    const stamp = String(this.now()).padStart(15, '0');
    const at = String(Math.max(0, Math.trunc(tick))).padStart(12, '0');
    const stem = `world-${stamp}-${at}-${String(this.seq).padStart(4, '0')}`;
    const file = join(this.snapshotsDir, `${stem}.db.gz`);
    const raw = join(this.scratchDir(), '.snapshot.db');
    rmSync(raw, { force: true });
    const started = this.now();
    try {
      this.vacuumInto(raw);
      this.lastSnapshotMs = this.now() - started;
      await pipeline(createReadStream(raw), createGzip({ level: 6 }), createWriteStream(file));
    } finally {
      rmSync(raw, { force: true });
    }
    this.lastBytes = statSync(file).size;
    this.snapshotMemory(stem);
    this.pruneLocal();
    return file;
  }

  /** The bodies' memory, beside the world and in the same round. */
  private snapshotMemory(stem: string): void {
    if (!this.vacuumMemory) return;
    const raw = join(this.dir, '.snapshot-memory.db');
    const file = join(this.snapshotsDir, `${stem}.mem.db.gz`);
    try {
      rmSync(raw, { force: true });
      this.vacuumMemory(raw);
      writeFileSync(file, gzipSync(readFileSync(raw), { level: 6 }));
      this.lastMemoryBytes = statSync(file).size;
    } catch (err) {
      // A memory store that cannot be frozen must not cost the world its copy.
      this.log(`[backup] memory not frozen: ${short(err)}`);
      rmSync(file, { force: true });
    } finally {
      rmSync(raw, { force: true });
    }
  }

  /**
   * Push, and push again once if the remote could not even be opened.
   *
   * `rclone --retries` covers a transfer that has started. A remote that cannot
   * be *built* — a token fetch that fails, a certificate, a name that did not
   * resolve in the first seconds after a boot — fails before any retry exists,
   * and one attempt three seconds later is the difference between losing a
   * quarter of an hour of the world and losing nothing.
   */
  async push(file: string): Promise<void> {
    try {
      await this.upload(file);
    } catch {
      await new Promise((resolve) => setTimeout(resolve, this.pushDelayMs));
      await this.upload(file);
    }
  }

  /** A new name first, then the server-side copy that makes it "latest". */
  private async upload(file: string): Promise<void> {
    const name = basename(file);
    const stem = name.replace(/\.db\.gz$/, '');
    const mem = join(this.snapshotsDir, `${stem}.mem.db.gz`);
    const hasMemory = existsSync(mem);
    await this.run(['copyto', file, `${this.remote}/history/${name}`]);
    if (hasMemory) await this.run(['copyto', mem, `${this.remote}/history/${stem}.mem.db.gz`]);
    await this.alias(`${this.remote}/history/${name}`, LATEST);
    if (hasMemory) await this.alias(`${this.remote}/history/${stem}.mem.db.gz`, LATEST_MEMORY);
    await this.pushSecret();
    this.uploaded += 1;
    this.lastPushAt = this.now();
    this.lastError = null;
    this.announceRecovered();
    this.log(`[backup] ${name} (${(this.lastBytes / 1e6).toFixed(1)} MB gz) → ${this.remote}`);
    await this.pruneRemote();
  }

  /**
   * `app.secret` signs the sessions and derives the key that encrypts the TOTP
   * secrets: a world restored without it logs everybody out and locks the
   * second factor. It never changes, so it goes up once per boot.
   */
  private async pushSecret(): Promise<void> {
    if (this.secretUploaded || !existsSync(this.secretFile)) return;
    await this.run(['copyto', this.secretFile, `${this.remote}/${SECRET}`]);
    this.secretUploaded = true;
  }

  /** After a failure the SSD keeps one copy, at most one a day, never the live file. */
  private writeFallback(file: string): void {
    if (!this.fallbackDir) return;
    if (this.fallbackAt && this.now() - this.fallbackAt < 24 * 3600 * 1000) return;
    try {
      mkdirSync(this.fallbackDir, { recursive: true });
      copyFileSync(file, join(this.fallbackDir, LATEST));
      const mem = join(this.snapshotsDir, `${basename(file).replace(/\.db\.gz$/, '')}.mem.db.gz`);
      if (existsSync(mem)) copyFileSync(mem, join(this.fallbackDir, LATEST_MEMORY));
      if (existsSync(this.secretFile)) copyFileSync(this.secretFile, join(this.fallbackDir, SECRET));
      this.fallbackAt = this.now();
      this.log(`[backup] cloud unreachable: last-resort copy on disk (${(this.lastBytes / 1e6).toFixed(1)} MB)`);
    } catch (err) {
      this.log(`[backup] last-resort copy failed: ${short(err)}`);
    }
  }

  /** Names of the snapshots waiting in RAM, oldest first. */
  private localSnapshots(): string[] {
    try {
      return readdirSync(this.snapshotsDir)
        .filter((n) => n.endsWith('.db.gz') && !n.endsWith('.mem.db.gz'))
        .sort();
    } catch {
      return [];
    }
  }

  private pruneLocal(): void {
    const files = this.localSnapshots();
    for (const name of files.slice(0, Math.max(0, files.length - this.keepLocal))) {
      const stem = name.replace(/\.db\.gz$/, '');
      rmSync(join(this.snapshotsDir, name), { force: true });
      rmSync(join(this.snapshotsDir, `${stem}.mem.db.gz`), { force: true });
    }
  }

  /**
   * The alias a restore reads first: `world.db.gz`.
   *
   * Google Drive has no unique names — two objects may be called `world.db.gz`
   * and a `copyto` onto an existing one is not guaranteed to update *that* one.
   * The cloud was found exactly like that after the move: two databases under
   * one name, eight megabytes apart, and a restore would have had to guess which
   * of them was the world. So the alias is removed first and written once, and
   * `pruneRemote` collapses anything a race left behind.
   */
  private async alias(from: string, name: string): Promise<void> {
    const to = `${this.remote}/${name}`;
    // Delete until a delete reports that there is nothing left: one call is one
    // object, and the cloud had two.
    for (let tries = 0; tries < 3; tries += 1) {
      const empty = await this.del(to).then(() => false).catch(() => true);
      if (empty) break;
    }
    await this.run(['copyto', from, to]);
  }

  /**
   * Delete one object **for good**.
   *
   * Google Drive's own delete moves the object to the trash, where it still
   * counts against the account: the alias is rewritten on every save, so
   * deleting it before the copy put one whole database in the trash every
   * fifteen minutes — 912 objects and **5.7 GB of a 15 GB Drive** by 2026-12-02,
   * which is what made the account answer `storageQuotaExceeded` and left the
   * world with only the SSD fallback. Housekeeping of a folder that is rewritten
   * by design is not something to be undone, so it does not go to the bin.
   */
  private del(path: string): Promise<string> {
    return this.trashless
      ? this.run(['deletefile', '--drive-use-trash=false', path])
      : this.run(['deletefile', path]);
  }

  private async pruneRemote(): Promise<void> {
    try {
      const out = await this.run(['lsf', `${this.remote}/history`, '--files-only']);
      const names = out.split('\n')
        .map((s) => s.trim())
        .filter((n) => n.endsWith('.db.gz') && !n.endsWith('.mem.db.gz'))
        .sort();
      const old = names.slice(0, Math.max(0, names.length - this.keepHistory));
      for (const name of old) {
        const stem = name.replace(/\.db\.gz$/, '');
        await this.del(`${this.remote}/history/${name}`).catch(() => { /* already gone */ });
        await this.del(`${this.remote}/history/${stem}.mem.db.gz`).catch(() => { /* no companion */ });
      }
      this.historyCount = names.length - old.length;
      // One name, one object. A duplicate alias is not housekeeping to be left
      // for later: `restore` reads that name, and picking the older database of
      // two is the same as losing the newer one.
      const root = await this.run(['lsf', this.remote, '--max-depth', '1', '--files-only']).catch(() => '');
      const listed = root.split('\n').map((s) => s.trim()).filter(Boolean);
      for (const name of [LATEST, LATEST_MEMORY, SECRET]) {
        let count = listed.filter((n) => n === name).length;
        for (let tries = 0; count > 1 && tries < 3; tries += 1) {
          await this.del(`${this.remote}/${name}`).catch(() => { /* nothing to delete */ });
          count -= 1;
        }
      }
    } catch (err) {
      // Pruning is housekeeping: it never fails a backup, and it is never silent
      // either — a folder that is not pruned is a folder that fills the account.
      this.log(`[backup] history not pruned: ${short(err)}`);
    }
  }

  /**
   * Put the world back, from the best copy that passes an integrity check.
   *
   * Order: the RAM (the container restarted, the host did not), the cloud's
   * latest, its history newest-first, then the SSD's last-resort copy. A file
   * that fails `PRAGMA integrity_check` is not a world and is skipped — that
   * check is the reason a truncated download cannot become the present.
   */
  async restore(): Promise<RestoredWorld> {
    if (existsSync(this.dbFile)) {
      const check = integrityCheck(this.dbFile);
      if (check.ok) return { file: this.dbFile, from: 'kept' };
      const aside = `${this.dbFile}.corrupt-${this.now()}`;
      this.log(`[backup] the live database fails integrity_check (${check.detail}); moved aside to ${aside}`);
      try {
        renameSync(this.dbFile, aside);
      } catch {
        rmSync(this.dbFile, { force: true });
      }
      for (const suffix of ['-wal', '-shm']) rmSync(`${this.dbFile}${suffix}`, { force: true });
    }
    const problems: string[] = [];
    if (this.remote) {
      const tried: Array<{ name: string; from: 'latest' | 'history' }> = [{ name: LATEST, from: 'latest' }];
      for (const name of await this.remoteHistory()) tried.push({ name: `history/${name}`, from: 'history' });
      for (const candidate of tried) {
        try {
          const file = await this.fetch(candidate.name);
          this.lastError = null;
          await this.restoreCompanions(candidate.name);
          this.log(`[backup] restored ${candidate.name} (${candidate.from})`);
          return { file, from: candidate.from };
        } catch (err) {
          problems.push(`${candidate.name}: ${short(err)}`);
        }
      }
    }
    if (this.fallbackDir) {
      const local = join(this.fallbackDir, LATEST);
      if (existsSync(local)) {
        const file = await this.unpack(local);
        this.restoreFallbackCompanions();
        this.log('[backup] restored the last-resort copy (the cloud is unreachable)');
        return { file, from: 'fallback' };
      }
    }
    throw new Error(`no world to restore${problems.length ? ` (${problems.join('; ')})` : ''}`);
  }

  /** Newest first, so a poisoned "latest" costs one bad candidate and not the world. */
  private async remoteHistory(): Promise<string[]> {
    try {
      const out = await this.run(['lsf', `${this.remote}/history`, '--files-only']);
      return out.split('\n')
        .map((s) => s.trim())
        .filter((n) => n.endsWith('.db.gz') && !n.endsWith('.mem.db.gz'))
        .sort()
        .reverse();
    } catch {
      return [];
    }
  }

  /** Download one object, unpack it, and only then let it be the world. */
  private async fetch(name: string): Promise<string> {
    const gz = join(this.dir, '.download.gz');
    rmSync(gz, { force: true });
    try {
      await this.run(['copyto', `${this.remote}/${name}`, gz]);
      // Awaited before the `finally`: the archive is the input of a stream that
      // is still being read, and deleting it early tears the restore.
      return await this.unpack(gz);
    } finally {
      rmSync(gz, { force: true });
    }
  }

  /**
   * Unpack to a part file, prove it, and only then take the world's name.
   *
   * Streamed, not buffered. `gunzipSync(readFileSync(gz))` needed the archive,
   * its contents and the copy SQLite then opened, all at once: over half a
   * gigabyte for a world of 432 MB, and on 2026-12-07 that peak was what pushed
   * a cold boot past the container's memory ceiling — the process was killed
   * during the unpack, the restarted process started the same unpack again, and
   * the world stayed down for six hours in a restart loop. A stream costs
   * 16 KB of working set whatever the size of the world, so a restore that fits
   * on disk always fits in memory.
   */
  private async unpack(gz: string): Promise<string> {
    const part = join(this.dir, `.restore-${process.pid}.db`);
    rmSync(part, { force: true });
    await gunzipFile(gz, part);
    const check = integrityCheck(part);
    if (!check.ok) {
      rmSync(part, { force: true });
      throw new Error(`integrity check failed: ${check.detail}`);
    }
    for (const suffix of ['-wal', '-shm']) rmSync(`${this.dbFile}${suffix}`, { force: true });
    renameSync(part, this.dbFile);
    return this.dbFile;
  }

  /** The companions of the object we just restored, best effort. */
  private async restoreCompanions(worldName: string): Promise<void> {
    const stem = worldName.replace(/^history\//, '').replace(/\.db\.gz$/, '');
    if (!existsSync(this.memoryFile)) {
      for (const remote of [`${this.remote}/history/${stem}.mem.db.gz`, `${this.remote}/${LATEST_MEMORY}`]) {
        if (await this.fetchCompanion(remote, this.memoryFile, true)) break;
      }
    }
    if (!existsSync(this.secretFile)) {
      await this.fetchCompanion(`${this.remote}/${SECRET}`, this.secretFile, false);
    }
  }

  private restoreFallbackCompanions(): void {
    try {
      if (!existsSync(this.memoryFile)) {
        const gz = join(this.fallbackDir, LATEST_MEMORY);
        if (!gz || !existsSync(gz)) return;
        writeCompanion(gz, this.memoryFile);
      }
      if (!existsSync(this.secretFile)) {
        const copy = join(this.fallbackDir, SECRET);
        if (existsSync(copy)) writeFileSync(this.secretFile, readFileSync(copy));
      }
    } catch {
      /* a companion that cannot be restored must not block the world */
    }
  }

  private async fetchCompanion(remote: string, out: string, gzipped: boolean): Promise<boolean> {
    const part = `${out}.part`;
    rmSync(part, { force: true });
    try {
      await this.run(['copyto', remote, part]);
      if (gzipped) writeCompanion(part, out);
      else writeFileSync(out, readFileSync(part));
      return true;
    } catch {
      return false;
    } finally {
      rmSync(part, { force: true });
    }
  }

  /**
   * The last thing before the process dies: freeze and upload what the clock has
   * not sent yet. Bounded, because a shutdown must not hang on an uplink.
   */
  async flush(tick: number): Promise<void> {
    if (!this.remote || !this.vacuumInto) return;
    const work = (async () => {
      if (this.unconfirmed && !this.busy) {
        const pending = this.unconfirmed;
        await this.push(pending);
        this.unconfirmed = null;
      } else if (!this.busy) {
        await this.snapshotAndPush(tick);
      }
    })();
    const shutUp = work.catch((err) => this.log(`[backup] shutdown upload failed: ${short(err)}`));
    await Promise.race([shutUp, new Promise((resolve) => setTimeout(resolve, 30_000))]);
  }
}

/**
 * Gunzip a file into another without ever holding it.
 *
 * The stream is the point: `gunzipSync(readFileSync(...))` needs the compressed
 * bytes and the whole expanded world in memory at the same time, and on the
 * hybrid deployment the world is hundreds of megabytes. This writes through a
 * 16 KB pipe whatever the size, which is why a cold boot fits beside the copy it
 * is unpacking. Exported because it is the one part of a restore that can be
 * measured instead of believed.
 */
export async function gunzipFile(gz: string, out: string): Promise<void> {
  await pipeline(createReadStream(gz), createGunzip(), createWriteStream(out));
}

/** Unpack a gzipped database only if SQLite will agree it is one. */
function writeCompanion(gz: string, out: string): void {
  const data = gunzipSync(readFileSync(gz));
  const part = `${out}.part`;
  writeFileSync(part, data);
  const check = integrityCheck(part);
  if (!check.ok) {
    rmSync(part, { force: true });
    throw new Error(`integrity check failed: ${check.detail}`);
  }
  renameSync(part, out);
}
