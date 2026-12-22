import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import cookie from '@fastify/cookie';
import websocket from '@fastify/websocket';
import QRCode from 'qrcode';
import { randomInt } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { z } from 'zod';
import { openMemory, type MemoryStore } from '@ais/memory';
import {
  BRUSH_SHAPES, BodyWorld, PLAYER, POLICY, WORLD, bodySheetView, codexOf, currentCamp, heightWith, latitudeAt,
  moonEphemeris, moonIllumination, openCohorts, spawnBand, sunEphemeris, weatherAt, weatherCategory, worldTime,
  type Camp,
} from '@ais/world';
import { LlmClient, composeLlmConfig, normalizeBase, resolveApiKey } from '@ais/llm';
import { McpClient, loadMcpConfig, type McpConfig } from '@ais/mcp';
import { DEBRIS_RULE, Store, freezeDatabase, loadAppSecret, type JournalReclaim, type UserRow, type WorldRow } from './db';
import { Backup, backupOptions } from './backup';
import { AdminAlerts } from './alerts';
import { Deliberator } from './deliberate';
import { deathMemories } from './remember';
import { PlayerActions, PlayerError } from './player';
import { loadLlmRuntime, saveLlmRuntime, validateOverrides, type LlmSecrets } from './llm-settings';
import { StallWatch, stallOptions, sweepStalls, type StallWorld } from './stall';
import {
  checkPasswordPolicy, decryptSecret, deriveKey, encryptSecret, generateRecoveryCodes, generateTotpSecret,
  hashPassword, signJwt, totpUri, verifyJwt, verifyPassword, verifyTotp,
} from './auth';
import {
  applySavedWorld, bodiesView, createRuntime, detectEvent, digestOf, freshSimState, hotState, journalTotal,
  liveJournalHash, maxLiveSpeed, nextSaveIntervalMs, placeNameOf, placeSettlementOf, placeView, policySummary, publicWorld, resetJournal, spawnFor,
  stateDigest, stepRuntime, tickIntervalMs, type SimEvent,
  type SimState, type WorldRuntime,
} from './sim';
import {
  CLIMATE_KINDS, CLIMATE_PAGE_ROWS, CLIMATE_PAGE_ROWS_MAX,
  climateEventView, climateHistoryOfStore, isClimateKind,
} from './climate-history';
import { eraHistoryOfStore } from './era-history';
import { buildPeoplesDocument } from './peoples';

const COOKIE = 'ais_session';
const SESSION_DAYS = 7;
const ONBOARDING_ALLOWED = new Set([
  '/api/auth/me',
  '/api/auth/logout',
  '/api/auth/password',
  '/api/auth/totp/setup',
  '/api/auth/totp/activate',
  '/api/auth/totp/skip',
]);
// Registration is switched off by decision, so the endpoint answers its
// explicit 403 before authentication: an anonymous browser that finds the old
// form gets the reason, not an unrelated 401.
const PUBLIC_PATHS = new Set([
  '/api/health', '/api/status', '/api/public/world', '/api/auth/login', '/api/auth/register',
]);

type SocketLike = {
  send(data: string): void;
  close(code?: number, reason?: string): void;
  on(event: 'close' | 'error', cb: (err?: unknown) => void): void;
  readyState: number;
};

declare module 'fastify' {
  interface FastifyRequest {
    user?: UserRow;
    cookies: Record<string, string | undefined>;
  }
}

export interface ServerOptions {
  dbFile?: string;
  /**
   * Where the bodies' episodic memory lives. Default: `memory.db` beside
   * `dbFile`, because the memories belong to the world in that database and to
   * no other (see `worldPaths`).
   */
  memFile?: string;
  appSecret?: string;
  logger?: boolean;
  seedFile?: string;
  /**
   * The MCP gateway this server may use. Omitted means "read the environment",
   * which is what the deployment does; `null` is an explicit "off" for a test
   * that must not be affected by whatever the machine happens to export.
   */
  mcp?: McpConfig | null;
}

/**
 * The files one world owns, and where they are.
 *
 * A world is a directory, not a path argument: its database, its bodies'
 * memories and the key that decrypts its users' TOTP secrets sit side by side,
 * so naming one database names all three. This matters for two reasons.
 *
 * One: a body's memories never travel, so two databases opened in one process
 * must not be handed one store — a body id is derived from its seed and index,
 * and two worlds can produce the same id for two different people.
 *
 * Two: the deployed world is `DATA_DIR` (the container mounts `./data` at
 * `/data`), while every test names a temporary `dbFile`. When the other files
 * were resolved from `DATA_DIR` alone, a test run wrote its bodies' memories
 * into the world it ships and `forgetWorld` deleted from it. The paths now come
 * from the database, so a run that points somewhere else writes somewhere else.
 */
export interface WorldPaths {
  /** The authoritative state: worlds, snapshots, events, users, the Codex. */
  dbFile: string;
  /** The bodies' episodic memory: FTS5, its own file. */
  memFile: string;
  /** The HS256 key and the AES key derived from it, created on first run. */
  secretFile: string;
}

export function worldPaths(opts: ServerOptions = {}, env: NodeJS.ProcessEnv = process.env): WorldPaths {
  const dbFile = opts.dbFile || env.DB_FILE || join(env.DATA_DIR || './data', 'world.db');
  const dir = dirname(dbFile);
  return {
    dbFile,
    memFile: opts.memFile || env.MEMORY_FILE || join(dir, 'memory.db'),
    secretFile: join(dir, 'app.secret'),
  };
}

export interface ServerContext {
  app: FastifyInstance;
  store: Store;
  /** The bodies' episodic memory: a file of its own, not part of the snapshot. */
  memory: MemoryStore;
  runtimes: Map<string, WorldRuntime>;
  /**
   * The age of each world's last advance, in real time: the watched half of "is
   * the world moving". Exposed here because the status endpoint, the process's
   * own check and the tests all read the same watch.
   */
  stalls: Map<string, StallWatch>;
  /** The durable copy outside this machine, or `null` when the disk is it. */
  backup: Backup | null;
  /** The MCP gateway, or `null` when this deployment has none (the default). */
  mcp: McpClient | null;
  /** The queue that carries the world's warnings to the gateway, if there is one. */
  alerts: AdminAlerts | null;
  startTicker: () => () => void;
  close: () => Promise<void>;
}

const loginSchema = z.object({ email: z.string().email().max(200), password: z.string().min(1).max(400), code: z.string().max(12).optional() });
const passwordSchema = z.object({ currentPassword: z.string().min(1).max(400), newPassword: z.string().min(1).max(400) });
const totpCodeSchema = z.object({ code: z.string().min(4).max(12) });
// The ladder the header offers runs 1× … `WORLD.MAX_SPEED` in doublings; the API accepts
// anything between a quarter of real time and `WORLD.MAX_SPEED`, because a
// client is not the only possible caller and a slower look is a legitimate one.
const speedSchema = z.object({ speed: z.number().min(0.25).max(WORLD.MAX_SPEED), paused: z.boolean() });
const renameSchema = z.object({ name: z.string().trim().min(1).max(60) });
// A reset may be asked for with a seed the player chose, or with none: an empty
// one is a new world the engine picks for itself.
const resetSchema = z.object({ seed: z.union([z.number(), z.string().max(20)]).optional() });

/**
 * Rows of the chronicle one page answers. It bounds a *payload* — the same class
 * of number as a chunk, an atlas or an LLM context — and never the record: the
 * `events` table holds every row the world wrote and the reader reaches the rest
 * with the cursor (`?before=`) this route answers. The ceiling is the store's own
 * (`Math.min(500, …)`), so one page cannot be asked for the whole world at once.
 */
const CHRONICLE_PAGE_ROWS = 100;

/**
 * Rows of the decision journal the administrator's will view asks per page, and
 * the ceiling a caller may ask for. The journal is the `decision_journal` table
 * and is never cut; these bound one response, and the reader reaches the rest
 * with the cursor (`?before=`, the oldest `seq` shown, exclusive). The runtime's
 * window (`WORLD.JOURNAL_TAIL_ENTRIES`, 128) is only what the process holds, and
 * a page must not stop where the window stops (session 110).
 */
const WILL_PAGE_ROWS = 25;
const WILL_PAGE_ROWS_MAX = 100;

/**
 * The journal entries a runtime produced since its last save, with the `seq` the
 * record will give them: the live head of the journal, oldest first.
 *
 * A save writes `sim.journal.slice(journalLoaded)` starting at `journalSaved`
 * (`applySavedWorld`), so these are exactly the entries of the array that are
 * not rows yet — newer than anything the table can answer.
 */
function liveJournal(rt: WorldRuntime): Array<{ seq: number; entry: unknown }> {
  const start = rt.journalLoaded ?? 0;
  const fresh = start < rt.sim.journal.length ? rt.sim.journal.slice(start) : [];
  const base = rt.journalSaved ?? 0;
  return fresh.map((entry, i) => ({ seq: base + i, entry }));
}

/** A seed is a 32-bit unsigned integer; `null` is a seed this build cannot take. */
function parseSeed(raw: number | string | undefined): number | null {
  if (raw === undefined || raw === '') return randomInt(0, 2 ** 32);
  const n = typeof raw === 'number' ? raw : Number(raw.trim());
  if (!Number.isFinite(n)) return null;
  const seed = Math.trunc(n);
  if (seed < 0 || seed > 0xffffffff) return null;
  return seed;
}
/** The gateway is deployment-wide configuration: a typo is refused where it is typed. */
const llmSaveSchema = z.object({
  baseUrl: z.string().url().max(300),
  timeoutMs: z.number().int().min(500).max(120_000),
  budgetPerMinute: z.number().int().min(1).max(600),
  maxTokens: z.number().int().min(32).max(4_096),
  jsonMode: z.boolean(),
  chain: z.string().min(1).max(12_000),
  fastChain: z.string().min(1).max(12_000),
  // Optional so a panel built before the vision chain existed can still save;
  // the chain it does not know about keeps the value the deployment has.
  visionChain: z.string().min(1).max(12_000).optional(),
  // `Cache-Control` is required and always sent; these are the additional ones.
  headers: z.record(z.string().max(100), z.string().max(1_000)).optional(),
  models: z.array(z.object({
    id: z.string().min(1).max(200),
    baseUrl: z.string().max(300).optional(),
    apiKey: z.string().max(1_000).optional(),
  })).max(300).optional(),
  // A provider is an address with one key: the panel saves the key of an
  // endpoint once, and every model living behind it is addressed with it —
  // including the models added after the key was written.
  endpoints: z.array(z.object({
    baseUrl: z.string().url().max(300),
    apiKey: z.string().max(1_000).optional(),
  })).max(300).optional(),
  apiKey: z.string().max(1_000).optional(),
});
const llmProbeSchema = z.object({ models: z.array(z.string().min(1).max(200)).max(12).optional() });
/**
 * A provider other than the shared gateway: an OpenAI-compatible base URL and
 * (optionally) its own key. The URL is validated where it is typed and fetched
 * server-side, so the browser never talks to a third party and no key leaves
 * this process. The response is the provider's own `/models` list.
 */
const llmProviderModelsSchema = z.object({
  baseUrl: z.string().url().max(300),
  apiKey: z.string().max(1_000).optional(),
});
/**
 * What a player may say to a body, and what one hand may carry. The numbers are
 * `PLAYER`'s, so the API cannot accept a line the engine would not have written
 * nor a gift bigger than the world's own documentation allows.
 */
const speakSchema = z.object({
  words: z.string().trim().min(1).max(PLAYER.SPEAK_MAX_CHARS),
  lang: z.enum(['it', 'en']).optional(),
});
const giftSchema = z.object({
  kind: z.enum(['food', 'water']),
  amount: z.number().finite().positive().optional(),
});
/**
 * What a hand may push in the air. The field is a physical variable of the
 * weather model and not a weather: the ceiling, the radius and the duration are
 * the `PLAYER`'s numbers, so a request can never ask for more than the engine's
 * own documentation allows — and `radiusTiles: null` is the whole planet.
 */
const forceSchema = z.object({
  field: z.enum(['temperature', 'humidity', 'precipitation', 'wind']),
  delta: z.number().finite(),
  x: z.number().finite(),
  y: z.number().finite(),
  radiusTiles: z.number().finite().nullable().optional(),
  minutes: z.number().finite().optional(),
});

/**
 * What a hand may move in the ground: a place, the width of the bowl, how deep
 * it goes and how wide the matter is laid. The limits are `PLAYER`'s numbers —
 * the schema only says that they are numbers.
 */
const groundSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  radiusTiles: z.number().finite().optional(),
  depthM: z.number().finite().optional(),
  spreadTiles: z.number().finite().optional(),
  /** The path the hand dragged, flat pairs of tiles: the brush's footprint. */
  stroke: z.array(z.number().finite()).optional(),
  brushRadius: z.number().finite().optional(),
  /** Which of the two brushes the hand holds: a disc, or a square with edges. */
  shape: z.enum(['disc', 'square']).optional(),
  mode: z.enum(['dig', 'raise', 'level', 'fill', 'smooth', 'pour', 'drain']).optional(),
  /** How hard a `smooth` rakes, 0..1: `PLAYER.BRUSH_STRENGTH_MIN..MAX`. */
  strength: z.number().finite().optional(),
  /** Metres cubed of water a `pour` sets down or a `drain` takes away. */
  volumeM3: z.number().finite().optional(),
});

/**
 * Where a hand sets the ground alight: a place and nothing else. The size of
 * the front is not a parameter of the act — it is what the air and the ground
 * do with the spark, minute after minute.
 */
const fireSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
});

/**
 * A request for work: a place, and the idea the band already holds. The schema
 * says only that both are there — whether the world has that idea, whether it
 * raises anything and whether the earth will take it are answers of the act
 * itself, with their own codes.
 */
const orderSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  idea: z.string().min(1).max(120),
});

/**
 * A storm a hand raises: a place, a strength, a radius and a life. The schema
 * says only that they are numbers — the ceilings are `PLAYER`'s, checked by the
 * act itself — and the path is not a parameter at all: the wind of the place
 * decides where a storm goes, which is why a hand raises weather and not a
 * weather script.
 */
const stormSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  strength: z.number().finite().optional(),
  radiusTiles: z.number().finite().optional(),
  minutes: z.number().finite().optional(),
});

/**
 * A fall from the sky called by a hand: a place and an energy. Everything the
 * impact *is* — the bowl, the ejecta, the blast, the ring that can take a spark —
 * is derived from the energy by `fall.ts`, so the schema has nothing else to say
 * and no ceiling of its own: the `PLAYER.FALL_*` block has them.
 */
const meteorSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  energyT: z.number().finite().optional(),
});

/**
 * An eruption called by a hand: a place and how much matter comes to the
 * surface. Everything the vent *is* — the cone, the summit hollow, the apron and
 * the ground the apron runs down — is derived from that volume by `eruption.ts`,
 * so the schema has nothing else to say and the ceilings are `PLAYER.ERUPT_*`,
 * checked by the act itself.
 */
const eruptSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  liftedM3: z.number().finite().optional(),
});

/**
 * A rupture called by a hand: a place, a throw and how long the line runs. The
 * strike is deliberately absent — the grain of the ground at that point decides
 * which way it breaks, as the wind of a place decides where a storm goes — and
 * the ceilings are `PLAYER.FAULT_*`, checked by the act itself.
 */
const quakeSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  throwM: z.number().finite().optional(),
  lengthTiles: z.number().finite().optional(),
});

function round(v: number, digits = 2): number {
  const m = 10 ** digits;
  return Math.round(v * m) / m;
}

export async function createServer(opts: ServerOptions = {}): Promise<ServerContext> {
  // Every file of this world comes from one database, so a caller that names a
  // database has named all of them and cannot reach another world's files.
  const paths = worldPaths(opts);
  // The seed file is passed, never written into the process's environment: one
  // server's option must not become the next server's state.
  const store = new Store(paths.dbFile, opts.seedFile);
  const appSecret = opts.appSecret || process.env.APP_SECRET || loadAppSecret(paths.secretFile);
  const encKey = deriveKey(`${appSecret}:totp`);

  const app = Fastify({
    logger: opts.logger === false ? false : { level: process.env.LOG_LEVEL || 'info' },
    trustProxy: true,
    bodyLimit: 1_048_576,
  });
  await app.register(cookie);
  await app.register(websocket);

  const sockets = new Set<SocketLike>();
  /**
   * One place that speaks to every open screen. It is defined here, before
   * anything that can call it at construction time (the recorder, the player's
   * hand), because a `const` arrow used before its line is a crash at startup
   * and not at the moment of the call.
   */
  const broadcast = (message: Record<string, unknown>): void => {
    // Nobody is looking: the world still lives, but nothing is written for a
    // screen that is not there. A world with no open screen was paying for the
    // whole body view (thousands of records over every mind) and a JSON string
    // of it, once a second, forever — 10 % of this host's CPU for a picture
    // nobody asked for. The state is untouched; the first screen to open asks
    // for the world and is answered in full (`/api/world/state`, then this feed).
    if (sockets.size === 0) return;
    const data = JSON.stringify(message);
    for (const socket of sockets) {
      try {
        if (socket.readyState === 1) socket.send(data);
      } catch {
        sockets.delete(socket);
      }
    }
  };
  /**
   * The episodic memory of the bodies: a file of its own, beside the world's.
   *
   * It is not in the snapshot on purpose. The snapshot is the world and must
   * stay small and whole (see `WORLD.SAVE_SECONDS`: it is rewritten every few
   * seconds), while a memory store grows with every hour every body lives and
   * has no cap. The two are queried differently, they grow differently, and a
   * mind's past does not need to travel with the digest of the world.
   */
  const memory = openMemory(paths.memFile);
  /**
   * The MCP gateway: an optional exit, and the only way the world can tell the
   * person who keeps it that something is wrong while nobody is looking at it.
   *
   * It is created here, before the backup, because the backup is its first
   * caller — but nothing in the tick may reach it: the alert the backup pushes
   * is a line in a queue, and `AdminAlerts` sends it from a clock of its own
   * (`alerts.ts`). With `MCP_ENABLED` unset — the default, and every test —
   * `mcp` is `null`, the queue does not exist, and the world is identical.
   */
  const mcpConfig = opts.mcp === undefined ? loadMcpConfig(process.env) : opts.mcp;
  const mcp = mcpConfig?.enabled
    ? new McpClient({ config: mcpConfig, log: (line) => app.log.warn(line) })
    : null;
  const alerts = mcp
    ? new AdminAlerts({
      client: mcp,
      cooldownMs: mcpConfig?.alertCooldownMs,
      log: (line) => app.log.warn(line),
    })
    : null;
  const stopAlerts = alerts ? alerts.start() : () => { /* no gateway, no clock */ };
  /**
   * The durable copy of the world.
   *
   * On the hybrid deployment the live database is in RAM, so this is the only
   * thing standing between a power cut and the loss of everything since boot
   * (see `backup.ts`). Beside the world it freezes the bodies' memory and the
   * session secret: a restored world whose minds and sessions are gone has lost
   * state the simulation cannot recompute. With `BACKUP_REMOTE` unset — the
   * deployed single-host layout, and every test — the disk *is* the durable copy
   * and this whole mechanism is off, not degraded.
   */
  const backup = (process.env.BACKUP_REMOTE || '').trim()
    ? new Backup({
      ...backupOptions(dirname(paths.dbFile)),
      vacuumInto: (out) => store.snapshotTo(out),
      vacuumMemory: (out) => freezeDatabase(paths.memFile, out),
      log: (line) => app.log.info(line),
      // A failing durable copy is the one warning this world cannot afford to
      // keep to itself: it is queued here and sent off the tick.
      alert: alerts ? (line) => alerts.push(line) : undefined,
    })
    : null;
  // An image a previous version froze into the RAM directory is dead weight in
  // the same ceiling the world lives under (see `Backup.reapScratch`).
  backup?.reapScratch();
  const runtimes = new Map<string, WorldRuntime>();
  /**
   * How long each world has held its tick, and the episode it is in (session
   * 154). It is real-time bookkeeping of the process — never state of the world:
   * it is not in the snapshot, not in the digest and no simulation reads it. Its
   * own module (`stall.ts`) holds the rule; this map holds one watch per world.
   */
  const stalls = new Map<string, StallWatch>();
  const stallOpts = stallOptions(process.env);
  /**
   * Open a world, and know the digest of the row it was opened from.
   *
   * The digest is *not* rebuilt from the live state by whoever asks: it is the
   * digest of the last state written (see `WorldRuntime.digest`), kept up to date
   * by `applySavedWorld`. At boot the row's own JSON is hashed once — 80 ms for a
   * 46 MB world, against the 2.6 s a rebuild per poll used to cost.
   */
  const openRuntime = (row: WorldRow): WorldRuntime => {
    const rt = createRuntime(row, store);
    // The runtime opened with the journal's *tail* in memory and the hash of the
    // whole table folded from it in pages (`createRuntime`): never a boot that
    // reads 12 967 entries and 276 MB into memory and hashes them as one string
    // — that is what put the deployed container past its 1.28 GB ceiling and
    // into a restart loop on 2026-12-05. Only the chronicle's length is still
    // the server's to count.
    rt.digest = digestOf(row, JSON.stringify(hotState(rt.sim)), rt.journalHash, store.countEvents(row.id));
    // A world opened now is a world that has just been heard from: its watch
    // starts from the present, so a boot is never read as a stall.
    stalls.set(row.id, new StallWatch(stallOpts));
    return rt;
  };
  const allWorlds = store.db.prepare('SELECT * FROM worlds').all() as unknown as WorldRow[];
  for (const row of allWorlds) {
    runtimes.set(row.id, openRuntime(row));
  }

  // The will of the world. One client for the process: the budget, the blacklist
  // and the breaker are properties of the network, not of a world, and they are
  // never written to a snapshot. Without a key the client is inert and the
  // reflex layer is the whole mind — the game is identical, as required.
  //
  // Its configuration is read from the deployment's `settings` (encrypted key),
  // falling back to the environment: the gateway is shared by every world, so a
  // world created tomorrow inherits it without copying anything.
  const llmRuntime = loadLlmRuntime(store, encKey);
  let currentLlm = llmRuntime;
  const llm = new LlmClient(llmRuntime.config);
  /**
   * The save clock, and the bytes it is allowed to spend.
   *
   * A snapshot is the hot state — the journal is a table now (see
   * `Store.appendJournal`) — but it is still rewritten whole, so the cadence is
   * what keeps the deployment's card alive. Three numbers set it:
   *
   * - `WORLD.SAVE_SECONDS` is the *floor*: a small world is written at least this
   *   often, and this is the loss a hard kill can cost.
   * - `WORLD.SAVE_SECONDS_MAX` is the *ceiling*: a world too heavy for the budget
   *   is still written this often, so the loss window stays a known number.
   * - `WORLD.WRITE_BUDGET_MB_PER_DAY` is the money. The process measures the bytes
   *   it actually handed to the block device (`/proc/self/io`, the real bytes —
   *   snapshot, journal, chronicle, WAL, everything) over a trailing window and
   *   spaces the saves so the day stays inside it (`nextSaveIntervalMs`).
   *
   * Measured before the split (session 93): a 46.6 MB state written every ten
   * seconds was 556 MB/min, ~780 GB/day, and a card lasts a few weeks at that.
   * The budget is the number that makes the value of the world independent of the
   * age of the world; an act of the player still saves at once through
   * `applySavedWorld`, whatever the clock says.
   */
  const saveFloorMs = Math.max(1000, Math.round(WORLD.SAVE_SECONDS * 1000));
  const saveCeilMs = Math.max(saveFloorMs, Math.round(WORLD.SAVE_SECONDS_MAX * 1000));
  const writeBudgetBytes = Math.max(1, WORLD.WRITE_BUDGET_MB_PER_DAY) * 1024 * 1024;
  /** Bytes the process has handed to the block device since it started. */
  const diskWritten = (): number => {
    try {
      const io = readFileSync('/proc/self/io', 'utf8');
      const hit = /(?:^|\n)write_bytes:\s*(\d+)/.exec(io);
      return hit ? Number(hit[1]) : 0;
    } catch {
      return 0;
    }
  };
  /**
   * The ledger the rate is measured on: what the process had written at a moment,
   * kept for a trailing window. It is the process's own writes — every world, the
   * journal, the chronicle, the WAL — because the card does not care which table
   * the bytes belong to.
   */
  const ledger: Array<{ at: number; bytes: number }> = [{ at: Date.now(), bytes: diskWritten() }];
  const LEDGER_WINDOW_MS = 30 * 60 * 1000;
  const ledgerRate = (): number => {
    const now = Date.now();
    while (ledger.length > 2 && now - ledger[1].at > LEDGER_WINDOW_MS) ledger.shift();
    const first = ledger[0];
    const last = ledger[ledger.length - 1];
    const elapsed = last.at - first.at;
    return elapsed > 0 ? Math.max(0, last.bytes - first.bytes) / elapsed : 0;
  };
  /** Per world: the interval it is living by, and when it was last written. */
  const intervals = new Map<string, number>();
  const savedAt = new Map<string, { at: number; tick: number; cost: number }>();
  /**
   * What the last pass over the journal's plaintext history did, per world.
   *
   * The loop that runs it lives here (a save is the only place that may spend
   * storage time), so the numbers it produces are kept beside the save ledger
   * and published in `/api/status`: how far the rewrite has walked, how many
   * rows it made smaller and how many bytes it took out of the `entry` column.
   * It is the only way to see, from outside, that the 382 MB of history the
   * deployed world carried is going down instead of only growing slower.
   */
  const reclaimed = new Map<string, JournalReclaim>();
  const intervalOf = (id: string): number => intervals.get(id) ?? saveFloorMs;
  const saveNow = (rt: WorldRuntime): void => {
    const before = diskWritten();
    applySavedWorld(store, rt);
    /**
     * The journal's own history, a window at a time (session 136).
     *
     * Rows written before session 134 are plaintext and every one of them is
     * durable cost; the rewrite is spread over saves so no boot and no save
     * spikes (`Store.reclaimJournal`, `WORLD.JOURNAL_RECLAIM_ROWS` /
     * `_MS`). It is maintenance of storage: it reads and writes the journal
     * table only, never the state, and a failure to rewrite a row is a smaller
     * file the world did not get — never a reason for a save to fail.
     */
    try {
      reclaimed.set(rt.row.id, store.reclaimJournal(rt.row.id, {
        rows: WORLD.JOURNAL_RECLAIM_ROWS,
        ms: WORLD.JOURNAL_RECLAIM_MS,
      }));
    } catch { /* the next save retries from the cursor that was last committed */ }
    const after = diskWritten();
    const at = Date.now();
    ledger.push({ at, bytes: after });
    if (ledger.length > 4096) ledger.shift();
    const cost = Math.max(0, after - before);
    intervals.set(rt.row.id, nextSaveIntervalMs(intervalOf(rt.row.id), ledgerRate(), writeBudgetBytes, saveFloorMs, saveCeilMs));
    savedAt.set(rt.row.id, { at, tick: rt.row.tick, cost });
    // The save clock is also the backup clock: the state is now on disk *and*
    // freezable, so a snapshot taken here is a world that is already written.
    // It runs on its own cadence, asynchronously, and never blocks this call.
    backup?.maybeSnapshot(rt.row.tick);
  };
  /**
   * Save if the clock says so. Events are already durable in their own table when
   * this is called: what waits for the clock is the state, never the chronicle.
   */
  const saveIfDue = (rt: WorldRuntime): void => {
    const last = savedAt.get(rt.row.id);
    if (last && Date.now() - last.at < intervalOf(rt.row.id)) return;
    try { saveNow(rt); } catch { /* a failed write must never stop the world; the next one retries */ }
  };
  // One place decides how an event enters the chronicle, whether it came out of
  // the tick or out of a mind answering between two ticks.
  const record = (event: SimEvent, rt: WorldRuntime): void => {
    const stored = store.insertEvent(rt.row.id, rt.row.tick, event.kind, event.severity, event.data);
    // The event is on disk; the state follows on the save clock. Writing the
    // snapshot per event is what turned a quiet hour into 556 MB/min of writes.
    saveIfDue(rt);
    rememberDeath(event, rt);
    broadcast({
      type: 'event',
      event: { id: stored.id, tick: stored.tick, kind: stored.kind, severity: stored.severity, data: event.data },
    });
  };
  /**
   * A death is remembered by everybody who knew the one who died or saw it
   * happen — in their own store, with the minute and the place of it.
   *
   * This is not a display: a body's memories are the material its mind reaches
   * for (the store is queried with the body's own words, and the sheet shows
   * what it holds), and it is the only way a death outlives the instant it
   * happened. What is *not* here is any narrative: the record holds the bare
   * facts — who, of what, where — and no meaning is put on them by the engine.
   * Meaning, if there is any, is the band's business; the words are the
   * reader's, and `remember.ts` composes them from the facts (§session 75).
   */
  const rememberDeath = (event: SimEvent, rt: WorldRuntime): void => {
    if (event.kind !== 'death') return;
    const data = event.data as { bodyId?: string; cause?: string; x?: number; y?: number };
    const deadId = typeof data.bodyId === 'string' ? data.bodyId : '';
    if (!deadId) return;
    const cause = typeof data.cause === 'string' ? data.cause : 'unknown';
    const records = deathMemories(rt.row.id, rt.row.tick, rt.sim.bodies, deadId, cause);
    if (!records.length) return;
    try {
      memory.rememberAll(records);
    } catch { /* a memory that cannot be written must not stop the world */ }
  };
  const deliberator = new Deliberator({
    client: llm,
    emit: record,
    // A conversation the world holds has to reach the screens alive: the words
    // are written between two ticks and the map has to show them where they
    // happened, over the heads of the two who said them.
    broadcast,
    // The language the people of this world are *heard* in. One exchange is
    // stored once, so it is a property of the deployment and not of the viewer —
    // the same convention by which the chronicle tells its events in the
    // reader's language while the world's invented words are never translated.
    talkLang: process.env.WORLD_SPEECH_LANG === 'en' ? 'en' : 'it',
    // What the people of this world keep of the hours they live. Without a
    // store the world is exactly as it was before there was one.
    memory,
  });
  /**
   * The player's hand: speech and matter, outside the tick and never awaited by
   * it. It shares the one gateway client with the will — the budget, the
   * blacklist and the breaker belong to the network, not to the feature.
   */
  const player = new PlayerActions({ store, client: llm, emit: record, broadcast });

  /** The one account allowed to change the game's own configuration. */
  const masterOf = (user: UserRow | null | undefined): boolean => !!user?.is_master;

  const initialWorld = (): WorldRow => {
    const row = store.getInitialWorld();
    if (!row) throw new Error('initial world is missing');
    return row;
  };

  const sessionPayload = (user: UserRow): Record<string, unknown> => {
    const row = initialWorld();
    const rt = runtimes.get(row.id)!;
    return {
      user: {
        id: user.id,
        email: user.email,
        displayName: user.display_name,
        role: user.role,
        // The master admin owns the game above the worlds; the interface hides
        // the gateway panel from everybody else, and the API enforces it again.
        master: !!user.is_master,
      },
      world: publicWorld(rt.row, rt.spawn, rt.sim),
      mustChangePassword: !!user.must_change_password,
      totpEnabled: !!user.totp_enabled,
      // A world's own administration (its name, its reset) is the owner's; the
      // game's configuration above the worlds belongs to the master alone.
      canAdmin: user.role === 'admin' || rt.row.owner_id === user.id,
    };
  };

  const authenticate = (req: FastifyRequest): UserRow | null => {
    const token = req.cookies?.[COOKIE];
    if (!token) return null;
    const payload = verifyJwt(token, appSecret);
    if (!payload || typeof payload.sub !== 'string') return null;
    const user = store.getUserById(payload.sub);
    if (!user || user.status !== 'active') return null;
    return user;
  };

  const issueSession = (reply: FastifyReply, user: UserRow): void => {
    const token = signJwt(
      { sub: user.id, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400 },
      appSecret,
    );
    reply.setCookie(COOKIE, token, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.COOKIE_SECURE === '1',
      maxAge: SESSION_DAYS * 86400,
    });
  };

  app.addHook('preHandler', async (req, reply) => {
    const path = (req.raw.url || '').split('?')[0];
    if (!path.startsWith('/api/')) return;
    const user = authenticate(req);
    if (user) req.user = user;
    if (PUBLIC_PATHS.has(path)) return;
    if (!user) {
      await reply.code(401).send({ error: 'UNAUTHENTICATED' });
      return;
    }
    if (user.must_change_password && !ONBOARDING_ALLOWED.has(path)) {
      await reply.code(428).send({ error: 'ONBOARDING_REQUIRED', code: 'ONBOARDING_REQUIRED' });
    }
  });

  // -------------------------------------------------------------------------
  // Public
  // -------------------------------------------------------------------------

  app.get('/api/health', async () => {
    let dbOk = false;
    try {
      store.db.prepare('SELECT 1 AS ok').get();
      dbOk = true;
    } catch {
      dbOk = false;
    }
    /**
     * `ok` still means "this process answers and its database reads". A world
     * that is up but has stopped moving is *not* the same fault as a dead
     * process — the host probe names it "stalled" from `/api/status`, with the
     * tick and the age — but a machine that only reads this endpoint must not be
     * blind to it either (session 154, issue #20).
     */
    const now = Date.now();
    let stalled = false;
    for (const [id, rt] of runtimes) {
      const watch = stalls.get(id);
      if (watch && watch.view(now, { paused: !!rt.row.paused }).stalled) stalled = true;
    }
    return { ok: dbOk, version: '0.1.0', db: dbOk ? 'ok' : 'error', worlds: runtimes.size, stalled };
  });

  app.get('/api/status', async () => {
    const rt = runtimes.get(initialWorld().id)!;
    /**
     * The row the ticker advances, never the row of the last *save*.
     *
     * `initialWorld()` answers the row `worlds` holds, and a save writes that row
     * every `intervalOf()` — so between two saves the clock of the record stands
     * still and then jumps. Read from there, this endpoint reported a world that
     * was not moving (session 150 measured it frozen for 24 s and then +8.05
     * minutes) while the ticker advanced smoothly, and every deploy gate and
     * idle-run reading printed that endpoint. `rt.row` is the same world's living
     * clock, and the weather below is derived from the same minute: one state,
     * one answer (session 151).
     */
    const live = rt.row;
    const weather = weatherAt(live.seed, live.tick, rt.spawn.x, rt.spawn.y, rt.spawn.height);
    return {
      ok: true,
      version: '0.1.0',
      uptimeSeconds: Math.round(process.uptime()),
      world: { id: live.id, name: live.name, tick: live.tick, speed: live.speed, paused: !!live.paused },
      /**
       * Whether the tick is moving, and for how long it has held (session 154).
       *
       * `paused` above says the world was stopped on purpose; this says whether
       * the world is *moving*. A probe that reads only the first cannot tell a
       * paused world from a wedged one, and that difference is the whole
       * difference between a legitimate observation and a defect.
       */
      stall: (() => {
        const watch = stalls.get(live.id);
        if (!watch) return null;
        const view = watch.view(Date.now(), { paused: !!live.paused });
        return {
          cadenceMs: view.cadenceMs,
          thresholdSeconds: view.thresholdSeconds,
          unmovedSeconds: round(view.unmovedSeconds, 1),
          stalled: view.stalled,
        };
      })(),
      events: store.countEvents(live.id),
      weather: { category: weatherCategory(weather), temperature: round(weather.temperature, 1), precipitation: round(weather.precipitation, 2) },
      digest: rt.digest,
      /**
       * What the world costs its disk, measured: the bytes a save leaves on the
       * block device (smoothed), the cadence that follows from the day's budget,
       * and the budget itself. It is the number that says whether a run can last
       * — a save writes the hot state whole, and the journal never again.
       */
      writes: {
        budgetMbPerDay: WORLD.WRITE_BUDGET_MB_PER_DAY,
        cadenceSeconds: Math.round(intervalOf(rt.row.id) / 1000),
        measuredMbPerDay: Math.round((ledgerRate() * 86_400_000) / 1_000_000),
        lastSaveMb: Number(((savedAt.get(rt.row.id)?.cost ?? 0) / 1_000_000).toFixed(1)),
        // The world's whole journal, not the window a boot holds in memory.
        journalEntries: journalTotal(rt),
        /**
         * The history the world already carried before it was written
         * compressed, being rewritten a window at a time (`reclaimed` above).
         * `to`/`rows` is the position in the record, `bytesSaved` the bytes the
         * `entry` column has given back since this process started, `done` the
         * end of the record — after which nothing here moves again, because
         * every new entry is written gzip already.
         */
        journalReclaim: reclaimed.get(rt.row.id) ?? null,
      },
      will: (() => {
        const status = deliberator.status(journalTotal(rt), rt.sim.policy);
        return { enabled: status.enabled, asked: status.asked, accepted: status.accepted, refused: status.refused, journal: status.journal };
      })(),
      /**
       * Whether the world has a copy outside this machine, and how old it is.
       * On the RAM deployment this is the number that matters most: `lastPushAt`
       * far behind is the size of the hole a power cut would leave.
       */
      backup: backup ? backup.status() : { enabled: false },
      /**
       * The optional exit, and what it has done: a gateway that is on but never
       * answers is visible here instead of being suspected from a silence.
       */
      mcp: mcp ? mcp.status() : { enabled: false },
      alerts: alerts ? alerts.status() : null,
    };
  });

  app.get('/api/public/world', async () => {
    const row = initialWorld();
    const rt = runtimes.get(row.id)!;
    return publicWorld(rt.row, rt.spawn, rt.sim);
  });

  // -------------------------------------------------------------------------
  // Auth
  // -------------------------------------------------------------------------

  const loginAttempts = new Map<string, { count: number; resetAt: number }>();

  app.post('/api/auth/login', async (req, reply) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
    const email = parsed.data.email.trim().toLowerCase();
    const now = Date.now();
    const attempt = loginAttempts.get(email);
    if (attempt && attempt.resetAt > now && attempt.count >= 12) {
      return reply.code(429).send({ error: 'TOO_MANY_ATTEMPTS' });
    }
    const user = store.getUserByEmail(email);
    if (!user || user.status !== 'active' || !verifyPassword(parsed.data.password, user.password_hash)) {
      const next = attempt && attempt.resetAt > now ? { count: attempt.count + 1, resetAt: attempt.resetAt } : { count: 1, resetAt: now + 5 * 60_000 };
      loginAttempts.set(email, next);
      return reply.code(401).send({ error: 'INVALID_CREDENTIALS' });
    }
    if (user.totp_enabled) {
      const secret = user.totp_secret ? decryptSecret(user.totp_secret, encKey) : null;
      if (!parsed.data.code) return reply.code(401).send({ error: 'TOTP_REQUIRED', code: 'TOTP_REQUIRED' });
      if (!secret || !verifyTotp(secret, parsed.data.code)) return reply.code(401).send({ error: 'TOTP_INVALID', code: 'TOTP_INVALID' });
    }
    loginAttempts.delete(email);
    issueSession(reply, user);
    store.audit(initialWorld().id, user.id, 'auth.login', {});
    return sessionPayload(user);
  });

  app.get('/api/auth/me', async (req, reply) => {
    if (!req.user) return reply.code(401).send({ error: 'UNAUTHENTICATED' });
    return sessionPayload(req.user);
  });

  app.post('/api/auth/logout', async (req, reply) => {
    reply.clearCookie(COOKIE, { path: '/' });
    if (req.user) store.audit(initialWorld().id, req.user.id, 'auth.logout', {});
    return { ok: true };
  });

  app.post('/api/auth/password', async (req, reply) => {
    const user = req.user!;
    const parsed = passwordSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
    if (!verifyPassword(parsed.data.currentPassword, user.password_hash)) {
      return reply.code(401).send({ error: 'CURRENT_PASSWORD_INVALID' });
    }
    const policy = checkPasswordPolicy(parsed.data.newPassword, user.email);
    if (!policy.ok) return reply.code(400).send({ error: policy.reason ?? 'PASSWORD_POLICY', code: policy.reason });
    const fresh = hashPassword(parsed.data.newPassword);
    store.setPassword(user.id, fresh, false);
    const updated = store.getUserById(user.id)!;
    store.audit(initialWorld().id, user.id, 'auth.password.change', {});
    issueSession(reply, updated);
    return sessionPayload(updated);
  });

  app.post('/api/auth/totp/setup', async (req, reply) => {
    const user = req.user!;
    const secret = generateTotpSecret();
    store.setTotpPending(user.id, encryptSecret(secret, encKey));
    const uri = totpUri(user.email, secret);
    const qr = await QRCode.toDataURL(uri, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 220,
      color: { dark: '#0b1220', light: '#eaf3f3' },
    });
    store.audit(initialWorld().id, user.id, 'auth.totp.setup', {});
    return { secret, uri, qr };
  });

  app.post('/api/auth/totp/activate', async (req, reply) => {
    const user = req.user!;
    const parsed = totpCodeSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
    if (!user.totp_pending) return reply.code(400).send({ error: 'NO_TOTP_SETUP' });
    const secret = decryptSecret(user.totp_pending, encKey);
    if (!secret) return reply.code(400).send({ error: 'NO_TOTP_SETUP' });
    if (!verifyTotp(secret, parsed.data.code)) return reply.code(400).send({ error: 'TOTP_INVALID', code: 'TOTP_INVALID' });
    const recovery = generateRecoveryCodes();
    store.enableTotp(user.id, encryptSecret(secret, encKey), JSON.stringify(recovery.hashes));
    store.audit(initialWorld().id, user.id, 'auth.totp.enable', {});
    return { ok: true, recoveryCodes: recovery.plain };
  });

  app.post('/api/auth/totp/skip', async (req, reply) => {
    const user = req.user!;
    store.setTotpPending(user.id, null);
    store.audit(initialWorld().id, user.id, 'auth.totp.skip', {});
    return { ok: true };
  });

  app.post('/api/auth/register', async (_req, reply) => {
    return reply.code(403).send({ error: 'REGISTRATION_DISABLED' });
  });

  // -------------------------------------------------------------------------
  // World
  // -------------------------------------------------------------------------

  const requireWorldAccess = (req: FastifyRequest, reply: FastifyReply): WorldRuntime | null => {
    const row = initialWorld();
    if (!req.user || !store.canAccess(req.user, row.id)) {
      reply.code(403).send({ error: 'WORLD_FORBIDDEN' });
      return null;
    }
    return runtimes.get(row.id)!;
  };

  /**
   * Configuration of the game itself — the model gateway above all — belongs to
   * the master admin, not to the administrator of a single world. The role is
   * checked, the master flag decides, and the answer never says which check
   * failed to a caller who should not see the panel anyway.
   */
  const requireMaster = (req: FastifyRequest, reply: FastifyReply): boolean => {
    if (!req.user || !masterOf(req.user)) {
      reply.code(403).send({ error: 'MASTER_ONLY' });
      return false;
    }
    return true;
  };

  /** The gateway as the panel may see it: no secret, ever. */
  const llmPayload = (): Record<string, unknown> => {
    const runtime = currentLlm;
    const config = llm.summary();
    // Every id the chains name *and* every id that has its own endpoint: a
    // provider model can be configured before it is placed in a chain, and it
    // must not disappear from the panel in the meantime.
    const modelIds = new Set([
      ...config.chain.flat(), ...config.fastChain.flat(), ...config.visionChain.flat(),
      ...Object.keys(runtime.overrides.models),
    ]);
    const models = [...modelIds].map((id) => {
      const baseUrl = runtime.overrides.models[id]?.baseUrl ?? null;
      // Which secret a request to this id would carry, decided by the same
      // function the client uses: the id's own key, else the key of the
      // endpoint it lives on, else the gateway's (only on the gateway), else
      // none. A key typed in the panel is written once and never returned.
      const endpoint = baseUrl ? normalizeBase(baseUrl) : '';
      const ownKey = Object.prototype.hasOwnProperty.call(runtime.secrets.models, id)
        ? runtime.secrets.models[id]
        : endpoint && Object.prototype.hasOwnProperty.call(runtime.secrets.endpoints, endpoint)
          ? runtime.secrets.endpoints[endpoint]
          : undefined;
      const { source } = resolveApiKey(
        { baseUrl: baseUrl ?? undefined, ...(ownKey !== undefined ? { apiKey: ownKey } : {}) },
        runtime.config,
      );
      return {
        id,
        baseUrl,
        hasKey: source === 'own',
        keySource: source,
        keyMasked: source === 'own' ? '••••' : '',
      };
    });
    return {
      config: {
        ...config,
        chainSpec: runtime.overrides.chain,
        fastChainSpec: runtime.overrides.fastChain,
        visionChainSpec: runtime.overrides.visionChain,
        headers: runtime.overrides.headers,
        models,
      },
      // Not a header any more but a decision of the client, published so the
      // panel can say what it is: a generation never reads or writes a cache
      // (see `CachePolicy` in packages/llm), a catalogue may.
      cachePolicy: { generation: 'no-cache, no-store', catalogue: 'cache' },
      metrics: llm.metrics(),
      // The configuration is not per world: say so where the admin reads it, and
      // count the worlds in the database, not only those already ticking.
      scope: {
        worlds: (store.db.prepare('SELECT COUNT(*) AS n FROM worlds').get() as unknown as { n: number }).n,
        shared: true,
      },
    };
  };

  app.get('/api/world/state', async (req, reply) => {
    const rt = requireWorldAccess(req, reply);
    if (!rt) return;
    const spawnHeight = rt.sim.ground.length
      ? heightWith(rt.row.seed, rt.spawn.x, rt.spawn.y, rt.sim.ground)
      : rt.spawn.height;
    const weather = weatherAt(rt.row.seed, rt.row.tick, rt.spawn.x, rt.spawn.y, spawnHeight, rt.sim.forcings);
    const clock = worldTime(rt.row.tick);
    const sun = sunEphemeris(rt.row.tick, latitudeAt(rt.spawn.y));
    const moon = moonEphemeris(rt.row.tick, latitudeAt(rt.spawn.y));
    const count = store.countEvents(rt.row.id);
    const current = currentCamp(rt.sim.camps, rt.sim.bodies);
    return {
      world: publicWorld(rt.row, rt.spawn, rt.sim),
      weather,
      clock,
      sun,
      moon,
      moonIllumination: moonIllumination(rt.row.tick),
      events: count,
      // The digest the world last wrote, never a rebuild of the live state: see
      // `WorldRuntime.digest` and `applySavedWorld`.
      digest: rt.digest,
      // The band, as a person standing beside them would see it: never the
      // internal state of a body, always what is on the ground.
      bodies: bodiesView(rt),
      // The world's model of itself: every record somebody holds, folded out of
      // the bodies that hold it. Empty at t=0, and empty in a world whose people
      // have not yet worked anything out — which is a state, not a gap.
      codex: codexOf(rt.sim.bodies),
      // Decisions taken together (S4), as the chronicle recorded them: the last
      // page, with who took them and what was at stake. The rows stay in the
      // chronicle — this is a view of history, not a copy of the state.
      collectives: store.listEventsOfKind(rt.row.id, 'collective', 12).map((e) => ({
        tick: e.tick,
        severity: e.severity,
        ...(safeJson(e.data) as Record<string, unknown>),
      })),
      // The perturbations the world is under, so the browser's own field is the
      // server's field: the sky the player sees is the sky that is simulated.
      forcings: player.forcings(rt),
      // The ground this world has moved: the browser's own field is the
      // server's, so a moved hill is drawn where the water finds it.
      ground: player.groundMoved(rt),
      // The fronts this world has burning, and the ground they burnt: the map
      // tints the tiles from these records, so the scar on the screen is the
      // scar the bodies forage on.
      fires: player.fires(rt),
      // The ground the band has eaten: the map thins the ground cover from these
      // marks with the same regrowth the body layer senses, so a meadow on the
      // screen is a meadow the feet standing on it would find.
      foraged: rt.sim.foraged,
      // The herds the band has taken from: the browser derives the animals from
      // the seed and these marks, so the herd on the screen is the herd the feet
      // standing there would find, and a meal is a fact the world keeps.
      herds: rt.sim.herds,
      // The heaps the band has raised: the map draws what stands on the ground
      // from these records, so the shelter a body walks into on the screen is
      // the shelter the body layer reads on the tick. No kind is written in the
      // code — `kindId` is the id of the concept the world invented.
      structures: rt.sim.structures,
      // The requests a hand has left on the ground (session 149): the world's
      // answer so far — written, taken by a body, or answered by a heap — so the
      // screen can show an ask where it stands and take back its own. They are
      // state, and no request exists in a world nobody has touched.
      orders: rt.sim.orders,
      // The place the world reports as current and every place it holds or has
      // left (S6): the ground a group keeps its life on, each with the world's
      // own dates. Since session 119 a world can hold more than one at once, so
      // `place` is the held one with the most living people under it — a fact
      // derived from the bodies, never a stored "capital". Each place also
      // carries its settlement record (the measured site and the footprint on
      // the ground, when it was founded under this record) and the word the
      // world has given it, read off the lexicons of its people — never a
      // settlement name written in the code. The Codex shows what the world
      // has, and nothing else.
      place: placeView(
        current,
        current ? placeSettlementOf(rt, current.id) : null,
        current ? placeNameOf(rt, current.id) : null,
      ),
      places: rt.sim.camps.map((camp) => placeView(
        camp,
        placeSettlementOf(rt, camp.id),
        placeNameOf(rt, camp.id),
      )),
      // The cohorts (S7, issue #13): the people of a ground farther than
      // `COHORT.WATCH_TILES` from the world's current place, lived at the cohort
      // clock instead of full frequency. The record is the clock and the place;
      // who stands in it is read off the bodies here (their `campId` is their
      // place), never stored, so the count and the people can never disagree.
      // Nothing is graded and nothing is assigned: it is how much of the world
      // is lived at a coarse grain.
      cohorts: openCohorts(rt.sim.cohorts).map((cohort) => {
        const camp = rt.sim.camps.find((c) => c.id === cohort.campId) ?? null;
        let people = 0;
        for (const body of rt.sim.bodies) if (!body.cause && body.campId === cohort.campId) people += 1;
        return {
          id: cohort.id,
          campId: cohort.campId,
          since: cohort.since,
          lastStepTick: cohort.lastStepTick,
          people,
          x: camp ? camp.x : null,
          y: camp ? camp.y : null,
          sinceClock: worldTime(cohort.since),
          clock: worldTime(cohort.lastStepTick),
        };
      }),
      cohortsClosed: rt.sim.cohorts.length - openCohorts(rt.sim.cohorts).length,
      // What the band has learned from living (S5): the state of the shared
      // policy and, per body, whether its own outcomes prove it has changed.
      // The journal rows are the witness of the last steps, not a copy of them.
      policy: { ...policySummary(rt), journal: store.listPolicySteps(rt.row.id, 8) },
    };
  });

  /**
   * What one body remembers, by the words it remembers them by.
   *
   * A mind's store, read for the sheet: the last things this body lived, or the
   * ones that mention what the viewer asks about. It is not a view of the world
   * and not a chronicle of it — the same death is in the chronicle once, and in
   * the store of everyone who was there, each with its own weight. Nothing here
   * is a score: a memory is not a point, and no total of them grades anybody.
   */
  app.get('/api/world/body/:id/memories', async (req, reply) => {
    const rt = requireWorldAccess(req, reply);
    if (!rt) return;
    const params = z.object({ id: z.string().min(1).max(120) }).safeParse(req.params);
    if (!params.success) return reply.code(400).send({ error: 'BAD_REQUEST' });
    const query = z.object({
      q: z.string().max(200).optional(),
      limit: z.coerce.number().int().min(1).max(100).optional(),
    }).safeParse(req.query);
    if (!query.success) return reply.code(400).send({ error: 'BAD_REQUEST' });
    const body = rt.sim.bodies.find((b) => b.id === params.data.id);
    if (!body) return reply.code(404).send({ error: 'NO_BODY' });
    const text = (query.data.q ?? '').trim();
    const limit = query.data.limit ?? 40;
    const memories = text
      ? memory.recall(body.id, text, { limit })
      : memory.recent(body.id, { limit });
    return {
      bodyId: body.id,
      worldId: rt.row.id,
      query: text,
      total: memory.count(body.id),
      at: rt.row.tick,
      memories,
    };
  });

  /**
   * The sheet of one body, fetched when a body is selected.
   *
   * The live feed carries what a map draws (a body's position, shape, needs and
   * bonds) and never the records it has worked out: a mind holds a couple of
   * hundred of them, and a sheet is open on one body at most. So the heavy half
   * of the view is read here, on demand, from the same derived function the tick
   * would have used (`bodySheetView`) — the wire format cannot drift from the
   * simulation, and opening a sheet is one small request instead of thousands of
   * records a second to every screen.
   */
  app.get('/api/world/body/:id/sheet', async (req, reply) => {
    const rt = requireWorldAccess(req, reply);
    if (!rt) return;
    const params = z.object({ id: z.string().min(1).max(120) }).safeParse(req.params);
    if (!params.success) return reply.code(400).send({ error: 'BAD_REQUEST' });
    const body = rt.sim.bodies.find((b) => b.id === params.data.id);
    if (!body) return reply.code(404).send({ error: 'NO_BODY' });
    return { bodyId: body.id, worldId: rt.row.id, at: rt.row.tick, body: bodySheetView(body, rt.row.tick) };
  });

  /**
   * The pace of time is not a world's property and not a viewer's: a visitor
   * observes a world that keeps running, so pause and speed belong to the site
   * administrator alone. Access to the world is checked first (403
   * `WORLD_FORBIDDEN` for a stranger), then the role (403 `ADMIN_ONLY`): an
   * account that can watch a world still cannot freeze it.
   */
  app.post('/api/world/speed', async (req, reply) => {
    const rt = requireWorldAccess(req, reply);
    if (!rt) return;
    if (req.user!.role !== 'admin') return reply.code(403).send({ error: 'ADMIN_ONLY' });
    const parsed = speedSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
    /**
     * The request is answered with the fastest rung this host can actually
     * live: above it the calendar would have to run ahead of the band, and a
     * history its people did not live is not a faster world but a false one
     * (see `maxLiveSpeed`). The stored speed — and therefore the header — is the
     * pace the world is really being lived at.
     */
    rt.row.speed = Math.min(parsed.data.speed, maxLiveSpeed());
    rt.row.paused = parsed.data.paused ? 1 : 0;
    applySavedWorld(store, rt);
    store.audit(rt.row.id, req.user!.id, 'world.speed', { ...parsed.data, applied: rt.row.speed });
    broadcast({ type: 'tick', tick: rt.row.tick, speed: rt.row.speed, paused: !!rt.row.paused });
    return publicWorld(rt.row, rt.spawn, rt.sim);
  });

  app.post('/api/world/reset', async (req, reply) => {
    const rt = requireWorldAccess(req, reply);
    if (!rt) return;
    // A world is reset by the person who owns it, or by the site administrator:
    // it is a property of that world, not of the game.
    if (rt.row.owner_id !== req.user!.id && req.user!.role !== 'admin') return reply.code(403).send({ error: 'ADMIN_ONLY' });
    const parsed = resetSchema.safeParse(req.body ?? {});
    if (!parsed.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
    const seed = parseSeed(parsed.data.seed);
    if (seed === null) return reply.code(400).send({ error: 'INVALID_SEED' });
    // A reset is a new world: new seed, therefore a new spawn and a new band,
    // the clock back to its first tick, speed back to real time, and the old
    // chronicle gone with the world that produced it. Everything derived from
    // the old seed — the spawn, the tile and weather caches of the band — is
    // rebuilt here, so the running simulation never reads a tile of the world
    // that no longer exists.
    store.resetWorld(rt.row.id, seed, req.user!.id);
    // The minds of the world that no longer exists go with it. A body's id is
    // made of the seed and its index, so a reset to the same seed brings the
    // same ids back: without this, the new band would open the sheet of a
    // person and read the death of somebody who never lived here (session 75;
    // the deployed store held 844 rows from several incarnations).
    try {
      memory.forgetWorld(rt.row.id);
    } catch { /* a store that cannot be written must not stop the world being reset */ }
    rt.row = store.getWorld(rt.row.id)!;
    rt.spawn = spawnFor(seed);
    rt.bodyWorld = new BodyWorld(seed);
    rt.sim = freshSimState(seed, rt.spawn, 0);
    // The table the runtime was holding is gone with the world that wrote it:
    // the journal restarts at its first entry, hashed from nothing.
    resetJournal(rt);
    const first = detectEvent(seed, rt.spawn, rt.sim, 0);
    if (first) store.insertEvent(rt.row.id, 0, first.kind, first.severity, first.data);
    // The new world goes to disk now, not at the next cadence: the reset answers
    // with it, so the digest the screen reads next is the digest of this world.
    applySavedWorld(store, rt);
    store.audit(rt.row.id, req.user!.id, 'world.reset', { seed });
    const world = publicWorld(rt.row, rt.spawn, rt.sim);
    broadcast({ type: 'reset', world });
    return world;
  });

  /**
   * A band arrives in the world that is already here.
   *
   * This is the second of the two ways out of an empty world, and it is the one
   * that does not touch the world: the seed, the ground, the water, the weather,
   * the records and the chronicle stay exactly as they are, and `FIRE`-less
   * people who have never lived in this run walk in at the spawn on the day the
   * world has reached. It is a **physical** act of the hand, so any account with
   * access may take it — the world's own reset, which throws the world away and
   * begins another, stays the owner's and the administrator's.
   *
   * Refused while somebody is still breathing: a band is not a bonus, it is the
   * answer to an empty world. Refused codes: `NOT_EXTINCT`, `NO_BODIES`.
   */
  app.post('/api/world/repopulate', async (req, reply) => {
    const rt = requireWorldAccess(req, reply);
    if (!rt) return;
    if (rt.sim.bodies.length === 0) return reply.code(409).send({ error: 'NO_BODIES' });
    if (rt.sim.bodies.some((b) => !b.cause)) return reply.code(409).send({ error: 'NOT_EXTINCT' });
    const tick = rt.row.tick;
    // The first index this world has never used for a body of the first kind: a
    // band that started again at 0 would be the same eighteen people reliving the
    // same lives, and a child's id is its mother's plus the minute it was born, so
    // that pattern is the only one a band's number can collide with.
    const prefix = `${(rt.row.seed >>> 0).toString(36)}-`;
    let first = 0;
    for (const b of rt.sim.bodies) {
      if (!b.id.startsWith(prefix)) continue;
      const n = Number(b.id.slice(prefix.length));
      if (Number.isInteger(n) && n >= first) first = n + 1;
    }
    const arrived = spawnBand(rt.row.seed, rt.spawn, tick, rt.bodyWorld, first);
    // A new array, never a mutation: the body layer, the client and the digest all
    // compare the list by reference.
    rt.sim.bodies = [...rt.sim.bodies, ...arrived];
    rt.sim.lastBodyTick = tick;
    const actionId = store.insertWorldAction(
      rt.row.id, req.user!.id, tick, 'repopulate', null,
      { count: arrived.length, first }, { count: arrived.length, ids: arrived.map((b) => b.id) }, false,
    );
    const event = store.insertEvent(rt.row.id, tick, 'arrival', 0.5, {
      size: arrived.length,
      at: { x: rt.spawn.x, y: rt.spawn.y },
      // The day the world had reached: the reason this is not a reset.
      day: worldTime(tick).dayOfYear,
      year: worldTime(tick).year,
      actionId,
    });
    store.audit(rt.row.id, req.user!.id, 'world.repopulate', { count: arrived.length, actionId });
    applySavedWorld(store, rt);
    broadcast({
      type: 'event',
      event: { id: event.id, tick: event.tick, kind: event.kind, severity: event.severity, data: event.data },
    });
    broadcast({ type: 'tick', tick: rt.row.tick, speed: rt.row.speed, paused: !!rt.row.paused, bodies: bodiesView(rt) });
    return {
      count: arrived.length,
      bodyIds: arrived.map((b) => b.id),
      ids: arrived.map((b) => b.id),
      actionId,
      tick,
      eventId: event.id,
    };
  });

  app.post('/api/world/rename', async (req, reply) => {
    const rt = requireWorldAccess(req, reply);
    if (!rt) return;
    const parsed = renameSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
    if (rt.row.owner_id !== req.user!.id && req.user!.role !== 'admin') return reply.code(403).send({ error: 'OWNER_ONLY' });
    store.renameWorld(rt.row.id, parsed.data.name);
    /**
     * Only the name moves: the row on disk is the last **save**, so re-reading it
     * here would take the tick, the speed and the paused flag of a world that has
     * lived on since — a rename would rewind the calendar by up to one save
     * interval, and the band would then live those minutes a second time. The
     * name is persisted by `renameWorld` above and the rest by the next save
     * (session 151).
     */
    rt.row.name = parsed.data.name;
    store.audit(rt.row.id, req.user!.id, 'world.rename', { name: parsed.data.name });
    broadcast({ type: 'world', world: publicWorld(rt.row, rt.spawn, rt.sim) });
    return publicWorld(rt.row, rt.spawn, rt.sim);
  });

  /* ------------------------------------------------------------------------ */
  /* The player in the world (S10)                                            */
  /* ------------------------------------------------------------------------ */
  /* Every account with access to a world is a player in it: the sandbox is not */
  /* a ladder, so there is no rank that unlocks a conversation. What a visitor */
  /* may not do is change the pace of time or the world itself, which stays the */
  /* administrator's (§`/api/world/speed`, `/api/world/reset`).                 */

  /** A refusal from the player's hand is an answer, not a crash. */
  const playerRefusal = (reply: FastifyReply, err: unknown, worldId: string): void => {
    if (err instanceof PlayerError) {
      // The refusal carries the numbers the interface needs to say *why*: how long
      // to wait, what is left of a budget, which painted tile the world would not
      // give. A detail that is not in this list is not a contract.
      const detail = err.detail as {
        minutes?: number; max?: number; left?: number; kcal?: number; perMinute?: number;
        min?: number; maxTiles?: number; at?: { x: number; y: number }; kind?: string; depth?: number;
      };
      reply.code(err.status).send({
        error: err.code,
        minutes: detail.minutes, max: detail.max, min: detail.min, left: detail.left,
        kcal: detail.kcal, perMinute: detail.perMinute, maxTiles: detail.maxTiles,
        at: detail.at, kind: detail.kind, depth: detail.depth,
      });
      return;
    }
    store.audit(worldId, null, 'player.failed', { message: err instanceof Error ? err.message : String(err) });
    reply.code(500).send({ error: 'INTERNAL_ERROR' });
  };

  app.get('/api/world/body/:bodyId/conversation', async (req, reply) => {
    const rt = requireWorldAccess(req, reply);
    if (!rt) return;
    const { bodyId } = req.params as { bodyId: string };
    if (!rt.sim.bodies.some((b) => b.id === bodyId)) return reply.code(404).send({ error: 'BODY_NOT_FOUND' });
    const q = req.query as { limit?: string };
    const limit = q.limit ? Number(q.limit) : 20;
    return { bodyId, exchanges: player.conversation(rt, bodyId, Number.isFinite(limit) ? limit : 20) };
  });

  app.post('/api/world/body/:bodyId/speak', async (req, reply) => {
    const rt = requireWorldAccess(req, reply);
    if (!rt) return;
    const { bodyId } = req.params as { bodyId: string };
    const parsed = speakSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
    try {
      // A model is asked here, in a request, and the world is not waiting: the
      // tick keeps running, and the answer lands as memory and as history.
      return await player.speak(rt, req.user!, bodyId, parsed.data.words, parsed.data.lang ?? 'en');
    } catch (err) {
      return playerRefusal(reply, err, rt.row.id);
    }
  });

  /**
   * Ask the band for work — the hand's only way to build, and only what the
   * world already knows how to raise. What is created is a **request** standing
   * on the ground (`sim.orders`), never a structure: a body of the band answers
   * it, of its own will, with its own hours, or the ask lapses.
   */
  app.post('/api/world/order', async (req, reply) => {
    const rt = requireWorldAccess(req, reply);
    if (!rt) return;
    const parsed = orderSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
    try {
      const result = player.commission(rt, req.user!, parsed.data);
      applySavedWorld(store, rt);
      return result;
    } catch (err) {
      return playerRefusal(reply, err, rt.row.id);
    }
  });

  /** Take back an ask nobody has answered yet: its author, or an administrator. */
  app.delete('/api/world/order/:id', async (req, reply) => {
    const rt = requireWorldAccess(req, reply);
    if (!rt) return;
    const { id } = req.params as { id: string };
    try {
      const result = player.cancelOrder(rt, req.user!, id);
      applySavedWorld(store, rt);
      return result;
    } catch (err) {
      return playerRefusal(reply, err, rt.row.id);
    }
  });

  app.post('/api/world/body/:bodyId/gift', async (req, reply) => {
    const rt = requireWorldAccess(req, reply);
    if (!rt) return;
    const { bodyId } = req.params as { bodyId: string };
    const parsed = giftSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
    try {
      return player.gift(rt, req.user!, bodyId, parsed.data.kind, parsed.data.amount);
    } catch (err) {
      return playerRefusal(reply, err, rt.row.id);
    }
  });

  /**
   * Push the air of a place. Every account with access to a world may do it —
   * it is one of the physical means of §"The player in the world" — and the act
   * is a `WorldAction`, a chronicle event and a change of the simulated state,
   * never a narration of one.
   */
  app.post('/api/world/force', async (req, reply) => {
    const rt = requireWorldAccess(req, reply);
    if (!rt) return;
    const parsed = forceSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
    try {
      const result = player.force(rt, req.user!, parsed.data);
      applySavedWorld(store, rt);
      return result;
    } catch (err) {
      return playerRefusal(reply, err, rt.row.id);
    }
  });

  /**
   * Raise a storm. The hand gives the air a strength, a radius and a life; the
   * world gives it its path, because a storm travels with the wind of the place
   * it is born over. The act writes the same kind of state a perturbation does —
   * four field records sharing one drifting centre — so a replay meets the same
   * weather, and it can be taken back as a system through `/api/world/force/:id`.
   */
  app.post('/api/world/storm', async (req, reply) => {
    const rt = requireWorldAccess(req, reply);
    if (!rt) return;
    const parsed = stormSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
    try {
      const result = player.storm(rt, req.user!, parsed.data);
      applySavedWorld(store, rt);
      return result;
    } catch (err) {
      return playerRefusal(reply, err, rt.row.id);
    }
  });

  /**
   * Call down a fall from the sky. Matter arrives from outside the world and does
   * what matter does: a bowl where it struck, the same ground thrown downhill, a
   * blast that breaks what stands under it and, where the ground can take a
   * spark, fire. The act writes the records the world already keeps (`ground`,
   * `fires`) — never a new kind of state — so the crater is walked, wetted,
   * drawn and taken back by the machinery that was already there.
   */
  app.post('/api/world/meteor', async (req, reply) => {
    const rt = requireWorldAccess(req, reply);
    if (!rt) return;
    const parsed = meteorSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
    try {
      const result = player.meteor(rt, req.user!, parsed.data);
      applySavedWorld(store, rt);
      return result;
    } catch (err) {
      return playerRefusal(reply, err, rt.row.id);
    }
  });

  /**
   * Break the ground. A rupture is a line of it that moves — one side down, the
   * other up by the same amount — written as the record the ground already
   * keeps (`GroundShift`), so the scarp is drawn, walked, wetted and taken back
   * by the machinery that was already there. The hand gives the force and the
   * length; the strike is the ground's answer.
   */
  app.post('/api/world/quake', async (req, reply) => {
    const rt = requireWorldAccess(req, reply);
    if (!rt) return;
    const parsed = quakeSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
    try {
      const result = player.quake(rt, req.user!, parsed.data);
      applySavedWorld(store, rt);
      return result;
    } catch (err) {
      return playerRefusal(reply, err, rt.row.id);
    }
  });

  /**
   * Open a vent. An eruption is matter that **arrives** as well as leaves, and it
   * is written as the record the ground already keeps (`GroundShift`), so the
   * cone, the hollow and the apron are drawn, walked, wetted and taken back by
   * the machinery that was already there. The hand gives the volume; the volume
   * and the fall line of the ground give everything else.
   */
  app.post('/api/world/erupt', async (req, reply) => {
    const rt = requireWorldAccess(req, reply);
    if (!rt) return;
    const parsed = eruptSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
    try {
      const result = player.erupt(rt, req.user!, parsed.data);
      applySavedWorld(store, rt);
      return result;
    } catch (err) {
      return playerRefusal(reply, err, rt.row.id);
    }
  });

  /**
   * Move the ground of a place: matter leaves a bowl and is laid down downhill.
   * The moved ground is state — the tiles, the water, the walk and the air above
   * it all read it — so this is the same shape of act as a perturbation of the
   * air, on the other half of the world.
   */
  app.post('/api/world/ground', async (req, reply) => {
    const rt = requireWorldAccess(req, reply);
    if (!rt) return;
    const parsed = groundSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
    try {
      const result = player.moveGround(rt, req.user!, parsed.data);
      applySavedWorld(store, rt);
      return result;
    } catch (err) {
      return playerRefusal(reply, err, rt.row.id);
    }
  });

  /**
   * Set the ground of a place alight. The hand gives a spark; the world decides
   * how far it runs, because the rate of the front is read from the same air and
   * the same ground everything else reads. The act is a `WorldAction`, a
   * chronicle event and a change of the simulated state.
   */
  app.post('/api/world/fire', async (req, reply) => {
    const rt = requireWorldAccess(req, reply);
    if (!rt) return;
    const parsed = fireSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
    try {
      const result = player.lightFire(rt, req.user!, parsed.data);
      applySavedWorld(store, rt);
      return result;
    } catch (err) {
      return playerRefusal(reply, err, rt.row.id);
    }
  });

  /** Put a fire out, or take back one that has gone: its hand, or an administrator. */
  app.delete('/api/world/fire/:id', async (req, reply) => {
    const rt = requireWorldAccess(req, reply);
    if (!rt) return;
    const { id } = req.params as { id: string };
    try {
      const result = player.extinguish(rt, req.user!, id);
      applySavedWorld(store, rt);
      return result;
    } catch (err) {
      return playerRefusal(reply, err, rt.row.id);
    }
  });

  /** Take moved ground back: the hand that moved it, or an administrator. */
  app.delete('/api/world/ground/:id', async (req, reply) => {
    const rt = requireWorldAccess(req, reply);
    if (!rt) return;
    const { id } = req.params as { id: string };
    try {
      const result = player.unmoveGround(rt, req.user!, id);
      applySavedWorld(store, rt);
      return result;
    } catch (err) {
      return playerRefusal(reply, err, rt.row.id);
    }
  });

  /** Take a perturbation back: the hand that placed it, or an administrator. */
  app.delete('/api/world/force/:id', async (req, reply) => {
    const rt = requireWorldAccess(req, reply);
    if (!rt) return;
    const { id } = req.params as { id: string };
    try {
      const result = player.revoke(rt, req.user!, id);
      applySavedWorld(store, rt);
      return result;
    } catch (err) {
      return playerRefusal(reply, err, rt.row.id);
    }
  });

  /** How many acts this account has left this minute, for a button that says so. */
  app.get('/api/world/player', async (req, reply) => {
    const rt = requireWorldAccess(req, reply);
    if (!rt) return;
    return {
      budget: player.budget(req.user!.id),
      limits: {
        speakMaxChars: PLAYER.SPEAK_MAX_CHARS,
        speakCooldownMinutes: PLAYER.SPEAK_COOLDOWN_MINUTES,
        giftKcal: PLAYER.GIFT_KCAL,
        giftWaterL: PLAYER.GIFT_WATER_L,
        giftCooldownMinutes: PLAYER.GIFT_COOLDOWN_MINUTES,
        giftBudgetKcalPerDay: PLAYER.GIFT_BUDGET_KCAL_PER_DAY,
        forceTempMaxK: PLAYER.FORCE_TEMP_MAX_K,
        forceHumidityMax: PLAYER.FORCE_HUMIDITY_MAX,
        forcePrecipMaxMmH: PLAYER.FORCE_PRECIP_MAX_MM_H,
        forceWindMaxMps: PLAYER.FORCE_WIND_MAX_MPS,
        forceRadiusMinTiles: PLAYER.FORCE_RADIUS_MIN_TILES,
        forceRadiusMaxTiles: PLAYER.FORCE_RADIUS_MAX_TILES,
        forceRadiusTiles: PLAYER.FORCE_RADIUS_TILES,
        forceMinutesMin: PLAYER.FORCE_MINUTES_MIN,
        forceMinutesMax: PLAYER.FORCE_MINUTES_MAX,
        forceMinutes: PLAYER.FORCE_MINUTES,
        forceActiveMax: PLAYER.FORCE_ACTIVE_MAX,
        forceOverlapTiles: PLAYER.FORCE_OVERLAP_TILES,
        shiftRadiusMinTiles: PLAYER.SHIFT_RADIUS_MIN_TILES,
        shiftRadiusMaxTiles: PLAYER.SHIFT_RADIUS_MAX_TILES,
        shiftRadiusTiles: PLAYER.SHIFT_RADIUS_TILES,
        shiftDepthMinM: PLAYER.SHIFT_DEPTH_MIN_M,
        shiftDepthMaxM: PLAYER.SHIFT_DEPTH_MAX_M,
        shiftDepthM: PLAYER.SHIFT_DEPTH_M,
        shiftSpreadMinTiles: PLAYER.SHIFT_SPREAD_MIN_TILES,
        shiftSpreadMaxTiles: PLAYER.SHIFT_SPREAD_MAX_TILES,
        shiftSpreadTiles: PLAYER.SHIFT_SPREAD_TILES,
        shiftCooldownMinutes: PLAYER.SHIFT_COOLDOWN_MINUTES,
        shiftBudgetM3PerDay: PLAYER.SHIFT_BUDGET_M3_PER_DAY,
        // What today has already spent, so the editor says "3 200 of 80 000 m³
        // left today" instead of finding out with a refusal.
        shiftSpentTodayM3: Math.round(
          store.shiftedVolumeSince(
            rt.row.id,
            Math.floor(rt.row.tick / WORLD.MINUTES_PER_DAY) * WORLD.MINUTES_PER_DAY,
          ),
        ),
        brushRadiusMinTiles: PLAYER.BRUSH_RADIUS_MIN_TILES,
        brushRadiusMaxTiles: PLAYER.BRUSH_RADIUS_MAX_TILES,
        brushRadiusTiles: PLAYER.BRUSH_RADIUS_TILES,
        brushStrokeMaxTiles: PLAYER.BRUSH_STROKE_MAX_TILES,
        brushReachTiles: PLAYER.BRUSH_REACH_TILES,
        brushMaxTiles: PLAYER.BRUSH_MAX_TILES,
        // The tool's own vocabulary, served and not written into the screen: a
        // brush with two shapes and a set of sizes is the world's answer to
        // "what can this hand do", and the interface reads it from here so a
        // new shape or a retuned size needs no second copy in the browser.
        brushShapes: BRUSH_SHAPES,
        groundPresets: PLAYER.GROUND_PRESETS,
        // The water the same hand may carry: volumes, and the two verbs that
        // move water and no ground.
        waterPresets: PLAYER.WATER_PRESETS,
        waterVolumeMinM3: PLAYER.WATER_VOLUME_MIN_M3,
        waterVolumeMaxM3: PLAYER.WATER_VOLUME_MAX_M3,
        waterVolumeM3: PLAYER.WATER_VOLUME_M3,
        fireCooldownMinutes: PLAYER.FIRE_COOLDOWN_MINUTES,
        fireOverlapTiles: PLAYER.FIRE_OVERLAP_TILES,
        fireActiveMax: PLAYER.FIRE_ACTIVE_MAX,
        fireMaxPerDay: PLAYER.FIRE_MAX_PER_DAY,
      },
    };
  });

  app.get('/api/worlds', async (req) => {
    const worlds = store.listWorldsFor(req.user!.id).map((w) => {
      const rt = runtimes.get(w.id);
      return rt ? publicWorld(rt.row, rt.spawn, rt.sim) : { id: w.id, name: w.name, seed: w.seed, tick: w.tick, speed: w.speed, paused: !!w.paused };
    });
    return { worlds, canCreate: false };
  });

  app.post('/api/worlds', async (_req, reply) => {
    return reply.code(403).send({ error: 'WORLD_CREATION_DISABLED' });
  });

  app.get('/api/chronicle', async (req, reply) => {
    const rt = requireWorldAccess(req, reply);
    if (!rt) return;
    const q = req.query as { limit?: string; kind?: string; before?: string };
    const limit = Number.isFinite(Number(q.limit)) && Number(q.limit) > 0 ? Number(q.limit) : CHRONICLE_PAGE_ROWS;
    // The filter is part of the page, so it is asked of the record: a reader who
    // filters by kind is asking the whole chronicle, not the page they were shown.
    const kind = q.kind && q.kind !== 'all' ? String(q.kind) : null;
    // The cursor is a row id, exclusive; a cursor that cannot be read is the first
    // page, which is the same answer a missing cursor gives.
    const before = Number.isFinite(Number(q.before)) ? Number(q.before) : null;
    const rows = store.pageEvents(rt.row.id, { kind, before, limit });
    const events = rows.map((e) => ({
      id: e.id,
      tick: e.tick,
      kind: e.kind,
      severity: e.severity,
      data: safeJson(e.data),
    }));
    const last = events[events.length - 1];
    return {
      events,
      // The record's own length beside the page, so a reader knows how much of the
      // world's history they are looking at, and the exact answer to "is there a
      // further page" — a page the size asked is not proof that nothing is older.
      total: store.countEvents(rt.row.id, kind),
      hasMore: last ? store.countEventsOlder(rt.row.id, kind, last.id) > 0 : false,
      filter: { kind: kind ?? 'all' },
    };
  });

  /**
   * The world's climate history, exportable and comparable between runs (S7,
   * issue #13).
   *
   * It is read off the chronicle and nothing else: every climate event the
   * deterministic tick, the world's own storms or a hand's perturbation of the
   * air recorded, folded into one summary with provenance (world, seed, source,
   * the tick the reading was taken at and the span the record covers). The shape
   * is fixed (`ais-climate-history/1`) so two runs of different seeds compare on
   * the same numbers. `events` is one page of the record, newest first, with the
   * chronicle's own cursor contract (`?before=` the oldest id shown, exclusive;
   * `page.total` and `page.hasMore` answered by the store) — a payload budget,
   * never a cut of the record. `?download=1` names the file the same way the
   * snapshot export does. `?kind=` narrows the page to one climate kind; the
   * summary always covers the whole record.
   */
  app.get('/api/world/climate', async (req, reply) => {
    const rt = requireWorldAccess(req, reply);
    if (!rt) return;
    const q = req.query as { limit?: string; before?: string; kind?: string; download?: string };
    const limit = Math.max(1, Math.min(CLIMATE_PAGE_ROWS_MAX,
      Number.isFinite(Number(q.limit)) && Number(q.limit) > 0 ? Math.floor(Number(q.limit)) : CLIMATE_PAGE_ROWS));
    const kind = q.kind && q.kind !== 'all' ? String(q.kind) : null;
    if (kind && !isClimateKind(kind)) return reply.code(400).send({ error: 'INVALID_KIND' });
    const before = Number.isFinite(Number(q.before)) ? Number(q.before) : null;
    const kinds = kind ? [kind] : CLIMATE_KINDS;
    const history = climateHistoryOfStore(store, { world: rt.row.id, seed: rt.row.seed, tick: rt.row.tick });
    const rows = store.pageEventsOfKinds(rt.row.id, kinds, { before, limit });
    const events = rows.map(climateEventView);
    const last = events[events.length - 1];
    const total = store.countEventsOfKinds(rt.row.id, kinds);
    const hasMore = last ? store.countEventsOfKindsOlder(rt.row.id, kinds, last.id) > 0 : false;
    if (q.download === '1' || q.download === 'true') {
      reply.header('Content-Disposition', `attachment; filename="ais-climate-${rt.row.seed}-${Math.round(rt.row.tick)}.json"`);
    }
    return {
      ...history,
      events,
      page: { total, limit, cursor: last ? last.id : null, hasMore, filter: kind ?? 'all' },
    };
  });

  /**
   * The world's own eras (S7, issue #13).
   *
   * Read off the chronicle and nothing else: each era opens the first minute a
   * new generation is born into the world and its label is composed of the
   * world's own counts (lineage depth, lives begun and ended, ideas first seen,
   * lost and rediscovered, grounds taken, groups come apart). There is no
   * calendar of named ages and no authored label: the shape is fixed
   * (`ais-era-history/1`) so two seeds compare field by field, the record is
   * walked in `ERA_SCAN_PAGE` pages and never cut, and `?download=1` names the
   * file the same way the other exports do.
   */
  app.get('/api/world/eras', async (req, reply) => {
    const rt = requireWorldAccess(req, reply);
    if (!rt) return;
    const q = req.query as { download?: string };
    const history = eraHistoryOfStore(store, { world: rt.row.id, seed: rt.row.seed, tick: rt.row.tick });
    if (q.download === '1' || q.download === 'true') {
      reply.header('Content-Disposition', `attachment; filename="ais-eras-${rt.row.seed}-${Math.round(rt.row.tick)}.json"`);
    }
    return history;
  });

  /**
   * The peoples and what they hold (S7, issue #13, the "distinguishable by
   * lexicon and by what they do" clause).
   *
   * A reader over the state the world already keeps, never a new record: each
   * open people (the living bodies that stand in it) with the words they say,
   * the ideas they hold, the practices they keep, the grounds they claim and
   * the things they raised, and a pair-by-pair comparison of what differs. The
   * shape is fixed (`ais-peoples/1`) so two seeds compare field by field, and
   * `?download=1` names the file the same way the other exports do. Nothing
   * here is authored: no label, no threshold, no count that is not read off the
   * state, and the state hash is untouched.
   */
  app.get('/api/world/peoples', async (req, reply) => {
    const rt = requireWorldAccess(req, reply);
    if (!rt) return;
    const q = req.query as { download?: string };
    const doc = buildPeoplesDocument(
      {
        bodies: rt.sim.bodies,
        peoples: rt.sim.peoples,
        settlements: rt.sim.settlements,
        structures: rt.sim.structures,
      },
      { world: rt.row.id, seed: rt.row.seed, tick: rt.row.tick },
    );
    if (q.download === '1' || q.download === 'true') {
      reply.header('Content-Disposition', `attachment; filename="ais-peoples-${rt.row.seed}-${Math.round(rt.row.tick)}.json"`);
    }
    return doc;
  });

  /**
   * The accounts of this world that the world did not create.
   *
   * The report a deployment needed to read once and did not have: an account
   * inserted straight into the live database by a harness (2026-12-15) is a row
   * nothing in the product would ever have written, and the only place it could
   * be noticed was a `select` somebody thought of running. It is served to the
   * administrator of the world and to nobody else — an account list is not a
   * public fact — and it changes nothing: the log says it once at boot, the panel
   * shows it, and the rows are the owner's to delete by hand.
   */
  app.get('/api/admin/debris', async (req, reply) => {
    const rt = requireWorldAccess(req, reply);
    if (!rt) return;
    if (req.user!.role !== 'admin') return reply.code(403).send({ error: 'ADMIN_ONLY' });
    return { world: rt.row.id, accounts: store.debrisAccounts(), rule: DEBRIS_RULE };
  });

  app.get('/api/admin/will', async (req, reply) => {
    const rt = requireWorldAccess(req, reply);
    if (!rt) return;
    if (req.user!.role !== 'admin') return reply.code(403).send({ error: 'ADMIN_ONLY' });
    const status = deliberator.status(journalTotal(rt), rt.sim.policy);
    const q = req.query as { limit?: string; before?: string };
    const limit = Math.max(1, Math.min(WILL_PAGE_ROWS_MAX,
      Number.isFinite(Number(q.limit)) && Number(q.limit) > 0 ? Number(q.limit) : WILL_PAGE_ROWS));
    // The cursor is a `seq`, exclusive; a cursor that cannot be read is the first
    // page, which is the same answer a missing cursor gives.
    const before = Number.isFinite(Number(q.before)) ? Number(q.before) : null;
    // The live head: what the world decided since the last save is newer than any
    // row of the table and would otherwise be invisible until the next save.
    const live = liveJournal(rt).filter((e) => before === null || e.seq < before).reverse();
    const head = live.slice(0, limit);
    // The table answers the rest, walking back from the oldest live entry: every
    // row is older than the live head, and the cursor is the record's own order.
    const tableBefore = head.length ? head[head.length - 1].seq : (before ?? rt.journalSaved ?? 0);
    const rows = head.length >= limit ? [] : store.pageJournal(rt.row.id, { before: tableBefore, limit: limit - head.length });
    const entries = [
      ...head.map((e) => ({ seq: e.seq, ...(e.entry as Record<string, unknown>) })),
      ...rows.map((r) => ({ seq: r.seq, ...(r.entry as Record<string, unknown>) })),
    ];
    const last = entries[entries.length - 1];
    // A page the size asked is not proof that nothing older exists: the exact
    // answer counts the record rows below the oldest one shown, plus the live
    // entries the page cut away.
    const hasMore = last
      ? live.filter((e) => e.seq < last.seq).length + store.countJournalOlder(rt.row.id, last.seq) > 0
      : false;
    // The chain is the gateway's configuration, not a world's business: an
    // administrator of a world sees whether the will speaks, not what it dials.
    const visible = masterOf(req.user)
      ? status
      : { ...status, llm: { ...status.llm, chain: [], fastChain: [], models: {} } };
    return {
      status: visible,
      entries,
      // The record's own length beside the page (`status.journal` is the same
      // number), whether anything older exists, the cursor for the next page and
      // the window the process keeps in memory — a reader can see that the page
      // is a view of the table and not of the tail.
      page: { total: journalTotal(rt), hasMore, cursor: last ? last.seq : null, limit, inMemory: rt.sim.journal.length },
    };
  });

  // -------------------------------------------------------------------------
  // The gateway — master admin only, shared by every world
  // -------------------------------------------------------------------------

  app.get('/api/admin/llm', async (req, reply) => {
    if (!requireMaster(req, reply)) return;
    return llmPayload();
  });

  app.put('/api/admin/llm', async (req, reply) => {
    if (!requireMaster(req, reply)) return;
    const parsed = llmSaveSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'INVALID_INPUT', details: parsed.error.issues.map((i) => i.path.join('.') + ': ' + i.message) });
    }
    const body = parsed.data;
    const visionChain = (body.visionChain ?? currentLlm.overrides.visionChain).trim();
    const chains = { chain: body.chain.trim(), fastChain: body.fastChain.trim(), visionChain };
    if (validateOverrides(chains)) {
      return reply.code(400).send({ error: 'INVALID_CHAIN', details: validateOverrides(chains) });
    }

    // The lists are the complete model table: a row that was removed loses its
    // endpoint and its key, a row left in place keeps whatever is not retyped.
    const models: Record<string, { baseUrl?: string }> = {};
    const secrets: LlmSecrets = {
      apiKey: body.apiKey === undefined ? currentLlm.secrets.apiKey : body.apiKey.trim(),
      // Untouched endpoints keep their key: the panel sends the ones it edited.
      endpoints: { ...currentLlm.secrets.endpoints },
      models: {},
    };
    // An endpoint sent with an empty key means *this host takes no key*: it is
    // not stored at all, and the per-model keys its rows had are dropped too.
    // That is how a provider's key is removed — a panel that could only add
    // secrets could never take one back.
    const keyless = new Set<string>();
    for (const row of body.endpoints || []) {
      const base = normalizeBase(row.baseUrl);
      if (!base) continue;
      const key = (row.apiKey || '').trim();
      if (key) secrets.endpoints[base] = key;
      else {
        keyless.add(base);
        delete secrets.endpoints[base];
      }
    }
    for (const row of body.models || []) {
      const id = row.id.trim();
      if (!id) continue;
      const baseUrl = (row.baseUrl || '').trim();
      models[id] = baseUrl ? { baseUrl } : {};
      const onKeylessEndpoint = baseUrl !== '' && keyless.has(normalizeBase(baseUrl));
      if (row.apiKey !== undefined) {
        const key = row.apiKey.trim();
        if (key) secrets.models[id] = key;
      } else if (currentLlm.secrets.models[id] && !onKeylessEndpoint) {
        // Not retyped means unchanged — including the key that came from `.env`.
        secrets.models[id] = currentLlm.secrets.models[id];
      }
    }

    const extracted: Record<string, string> = {};
    for (const [key, value] of Object.entries(body.headers || {})) {
      const name = key.trim();
      if (!name || name.toLowerCase() === 'cache-control') continue;
      extracted[name] = value;
    }

    const overrides = {
      baseUrl: body.baseUrl.replace(/\/+$/, ''),
      timeoutMs: body.timeoutMs,
      budgetPerMinute: body.budgetPerMinute,
      maxTokens: body.maxTokens,
      jsonMode: body.jsonMode,
      chain: chains.chain,
      fastChain: chains.fastChain,
      visionChain: chains.visionChain,
      headers: extracted,
      models,
    };
    const config = composeLlmConfig(overrides, secrets.apiKey, secrets.models, secrets.endpoints);
    saveLlmRuntime(store, encKey, overrides, secrets);
    llm.reconfigure(config);
    currentLlm = { overrides, secrets, config };
    store.audit(initialWorld().id, req.user!.id, 'llm.config', {
      baseUrl: overrides.baseUrl,
      chain: overrides.chain,
      fastChain: overrides.fastChain,
      visionChain: overrides.visionChain,
      models: Object.keys(models),
      // Which endpoints have a key, never the key itself. An endpoint cleared
      // in this save appears here as absent, which is the honest record.
      endpoints: Object.keys(secrets.endpoints).sort(),
      keyChanged: body.apiKey !== undefined && body.apiKey.trim() !== '',
    });
    return llmPayload();
  });

  /**
   * The catalogue is read from the gateway's own OpenAI-compatible `/v1/models`
   * — never from a configuration file — so the panel edits what the deployment
   * actually serves and a retired model cannot linger in the chain.
   */
  app.get('/api/admin/llm/catalogue', async (req, reply) => {
    if (!requireMaster(req, reply)) return;
    // `refresh=1` is the button: a cached list is what a surface expansion wants,
    // but the admin who has just added a model on the gateway wants to see it now.
    const q = req.query as { refresh?: string };
    const result = await llm.catalogue(q.refresh === '1');
    return { ...result, source: `${llm.summary().baseUrl}/models` };
  });

  /**
   * "Which models does this provider serve?" — for an endpoint added in the
   * panel, before its ids can be typed into a chain. Master only, bounded, and
   * the key is only used for this one request: it is never stored by this route.
   */
  app.post('/api/admin/llm/provider/models', async (req, reply) => {
    if (!requireMaster(req, reply)) return;
    const parsed = llmProviderModelsSchema.safeParse(req.body ?? {});
    if (!parsed.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
    const base = parsed.data.baseUrl.replace(/\/+$/, '');
    let url: URL;
    try {
      url = new URL(base);
    } catch {
      return reply.code(400).send({ error: 'INVALID_INPUT' });
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return reply.code(400).send({ error: 'INVALID_INPUT' });
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    try {
      const res = await fetch(`${base}/models`, {
        headers: parsed.data.apiKey?.trim()
          ? { authorization: `Bearer ${parsed.data.apiKey.trim()}` }
          : {},
        signal: controller.signal,
      });
      if (!res.ok) return { models: [], error: `HTTP ${res.status}` };
      const payload = await res.json() as { data?: { id?: unknown }[] };
      const models = [...new Set((payload.data || [])
        .map((entry) => (typeof entry?.id === 'string' ? entry.id : ''))
        .filter((id): id is string => !!id))].sort();
      return { models, error: null };
    } catch (err) {
      const reason = (err as Error).name === 'AbortError' ? 'timeout' : (err as Error).message;
      return { models: [], error: reason.slice(0, 300) };
    } finally {
      clearTimeout(timer);
    }
  });

  app.post('/api/admin/llm/probe', async (req, reply) => {
    if (!requireMaster(req, reply)) return;
    const parsed = llmProbeSchema.safeParse(req.body ?? {});
    if (!parsed.success) return reply.code(400).send({ error: 'INVALID_INPUT' });
    const summary = llm.summary();
    const configured = [...summary.chain.flat(), ...summary.fastChain.flat(), ...summary.visionChain.flat()];
    const wanted = parsed.data.models?.length ? parsed.data.models : configured;
    // A surface is not a model: a probe of `groq/*` would be a probe of nothing.
    const models = [...new Set(wanted)].filter((id) => !id.includes('*')).slice(0, 12);
    const results = await Promise.all(models.map((id) => llm.probe(id)));
    return { results };
  });

  app.post('/api/admin/llm/health/reset', async (req, reply) => {
    if (!requireMaster(req, reply)) return;
    llm.clearHealth();
    store.audit(initialWorld().id, req.user!.id, 'llm.health.reset', {});
    return llmPayload();
  });

  app.get('/api/admin/llm/logs', async (req, reply) => {
    if (!requireMaster(req, reply)) return;
    const q = req.query as { limit?: string };
    const limit = Math.max(1, Math.min(200, Number(q.limit) || 50));
    return { entries: llm.recentLogs(limit) };
  });

  app.get('/api/world/snapshot', async (req, reply) => {
    const rt = requireWorldAccess(req, reply);
    if (!rt) return;
    if (req.user!.role !== 'admin') return reply.code(403).send({ error: 'ADMIN_ONLY' });
    const count = store.countEvents(rt.row.id);
    const events = store.listEvents(rt.row.id, 500).map((e) => ({
      id: e.id, tick: e.tick, kind: e.kind, severity: e.severity, data: safeJson(e.data),
    }));
    // The journal hash of the state in hand: the table's, continued by the
    // entries this runtime produced and has not written. Folding the tail alone
    // would hash a different world (see `stateDigest`).
    const journal = liveJournalHash(rt);
    const snapshot = {
      format: 'ais-world-snapshot/1',
      world: { ...publicWorld(rt.row, rt.spawn, rt.sim), simState: rt.sim },
      digest: stateDigest(rt.row, rt.sim, count, journal),
      /**
       * What the journal is, so that a file is not mistaken for the record: the
       * table is the record and holds every entry, the file carries the window
       * this runtime holds (its tail), and the hash covers all of it. An export
       * of a deep world is read from the database, not from the process.
       */
      journal: { entries: journalTotal(rt), inFile: rt.sim.journal.length, hash: journal },
      events,
      params: {
        tileMetres: WORLD.TILE_METRES,
        chunkTiles: WORLD.CHUNK_TILES,
        hydroCellTiles: WORLD.HYDRO_CELL_TILES,
        hydroBlockTiles: WORLD.HYDRO_BLOCK_TILES,
        minutesPerYear: WORLD.MINUTES_PER_YEAR,
      },
    };
    reply.header('Content-Disposition', `attachment; filename="ais-snapshot-${rt.row.tick}.json"`);
    return snapshot;
  });

  // -------------------------------------------------------------------------
  // WebSocket
  // -------------------------------------------------------------------------

  app.get('/ws', { websocket: true }, (socket: SocketLike, req: FastifyRequest) => {
    const user = authenticate(req);
    if (!user) {
      socket.close(1008, 'unauthorized');
      return;
    }
    sockets.add(socket);
    const rt = runtimes.get(initialWorld().id);
    if (rt) socket.send(JSON.stringify({ type: 'hello', tick: rt.row.tick, speed: rt.row.speed, paused: !!rt.row.paused }));
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => sockets.delete(socket));
  });

  let ticker: NodeJS.Timeout | null = null;
  /**
   * The timer of the stall watch (session 154).
   *
   * It is deliberately **not** the tick's own callback: a check written inside
   * the loop that stopped would never run. This timer only reads a clock and two
   * flags, so it costs nothing, and it is the half that makes a wedged world
   * say so instead of looking healthy for ever.
   */
  let stallTimer: NodeJS.Timeout | null = null;
  /**
   * The worlds a sweep may speak about, built lazily: the watch of a world that
   * was closed is not in the map, and a world without one has nothing to say.
   */
  function* watchedWorlds(): Generator<StallWorld> {
    for (const [id, rt] of runtimes) {
      const watch = stalls.get(id);
      if (watch) yield { id, paused: !!rt.row.paused, watch };
    }
  }
  /**
   * The last training step written to the journal, per world. It is a note of
   * the *writer*, not state of the world: the same world replayed writes its own
   * rows again from its own steps, and a restart simply starts the note at zero.
   */
  const policyJournals = new Map<string, number>();
  const startTicker = (): (() => void) => {
    if (ticker) return () => undefined;
    let counter = 0;
    ticker = setInterval(() => {
      counter++;
      for (const rt of runtimes.values()) {
        const before = rt.row.tick;
        for (const event of stepRuntime(rt)) record(event, rt);
        // The watch is told only when the tick really moved, so "how long has
        // this world held this minute" is a reading and not an assumption. A
        // paused world moves nothing; the watch anchors itself to the present
        // there, which is what keeps a resume from looking like a stall.
        if (rt.row.tick !== before) stalls.get(rt.row.id)?.note(rt.row.tick);
        // A training step changed the weights: the journal keeps the witness of
        // it (step count, size of the batch, what it gave, hash before and
        // after). One row per `POLICY.JOURNAL_STEPS` steps — the journal is
        // evidence, and evidence does not need a row per hour.
        const policy = rt.sim.policy;
        const written = policyJournals.get(rt.row.id) ?? 0;
        if (policy.steps > written && policy.steps - written >= POLICY.JOURNAL_STEPS) {
          try {
            store.recordPolicyStep(
              rt.row.id, rt.row.tick, policy.steps, policy.pool.length, policy.advantage,
              policy.prevHash, policy.hash,
            );
            policyJournals.set(rt.row.id, policy.steps);
          } catch { /* the journal is a witness: a failed write must never stop the world */ }
        }
        // A body's personal step that was rolled back to its own checkpoint
        // (S5): the journal keeps whose policy, why, the batch it read, the
        // learning rate and the effective weights hash before and after. Drained
        // on every tick, whether or not a world step is due.
        if (rt.bodyWorld.policyRollbacks.length) {
          const rollbacks = rt.bodyWorld.policyRollbacks.splice(0);
          for (const rb of rollbacks) {
            try {
              store.recordPolicyRollback(
                rt.row.id, rb.bodyId, rb.tick, rb.reason, rb.lr, rb.batch, rb.before, rb.after,
              );
            } catch { /* the journal is a witness: a failed write must never stop the world */ }
          }
        }
      }
      // The will is asked *after* the tick has completed, in its own turn of the
      // event loop, and never awaited: no model call happens inside the stepping
      // of the world, and the world never waits on one. The answer, if it ever
      // comes, lands on a body and in the journal between two ticks.
      setImmediate(() => {
        // The questions are asked in two turns of the event loop, and the reason
        // is measured: five calls fired together walk the same chain against the
        // same per-question deadline, and on this deployment the first naming
        // question after a restart lost that race — a whole band was named by the
        // reflex while the chain was answering the will. Splitting them by the
        // counter costs nothing (a cadence is twenty simulated minutes, a turn is
        // 250 ms) and no two questions compete for the same deadline.
        const askTheWill = counter % 2 === 0;
        for (const rt of runtimes.values()) {
          // Which questions a turn asks, and in which order, is the
          // deliberator's own business (`Deliberator.turn`): the rarest one is
          // asked first, because a question held back behind two that are
          // re-asked every half second is a question that never gets a slot.
          deliberator.turn(rt, askTheWill);
        }
      });
      if (counter % 4 === 0) {
        for (const rt of runtimes.values()) {
          // A paused world has nothing new to say: its minute does not move, its
          // bodies do not move, and the screen that shows it would re-render the
          // same picture four times a second. Everything that can change a
          // paused world — a pause, a speed, an act, a word — travels on its own
          // message, so nothing is lost by silence here.
          if (rt.row.paused) continue;
          // No screen is open: there is nobody to tell, and building the view is
          // the expensive half of telling (see `broadcast`).
          if (sockets.size === 0) continue;
          // Everything the map draws that the world itself can change travels
          // with the tick, because a storm the world raised, a crater it struck
          // and a fire it started have no act behind them: the only way the
          // screen can show the world the server simulates is to be told. The
          // three lists are content-signature guarded on the client, so an
          // unchanged sky, ground or fire costs nothing per second.
          broadcast({
            type: 'tick',
            tick: rt.row.tick,
            speed: rt.row.speed,
            paused: !!rt.row.paused,
            bodies: bodiesView(rt),
            // The conversations in force, so a screen that opens in the middle of
            // one shows it without waiting for the next word. The words themselves
            // travel when they are written, on their own message: a sentence is an
            // event, not a property of the tick.
            talks: rt.sim.talks,
            forcings: rt.sim.forcings,
            ground: rt.sim.ground,
            fires: rt.sim.fires,
          });
        }
      }
      // The snapshot, on its own clock: the interval the write budget allows
      // (never under `WORLD.SAVE_SECONDS`, never over `WORLD.SAVE_SECONDS_MAX`),
      // and never for a world that is paused and has not moved since the last
      // write. An act that changes the world saves at once on its own path, so
      // this timer only ever covers the world living by itself.
      for (const rt of runtimes.values()) {
        const last = savedAt.get(rt.row.id);
        // A paused world that has not moved since its last write has nothing new
        // to persist: the clock does not invent a write.
        if (last && last.tick === rt.row.tick && rt.row.paused) continue;
        saveIfDue(rt);
      }
    }, tickIntervalMs());
    /**
     * The other half: the world's progress is read on its own timer, outside the
     * loop whose silence is exactly what it is watching for. One line per
     * episode — `stalled` once when a running world holds its minute past
     * `WORLD_STALL_SECONDS`, `recovered` once when it moves again — and nothing
     * at all for a paused world (a pause is legitimate, and the admin may hold it
     * for hours).
     */
    stallTimer = setInterval(() => {
      // The rule lives in `stall.ts`, where it is a function of the worlds, a
      // logger and the time — so the timer here is the only part of it that
      // cannot be tested without waiting, and it holds no rule of its own.
      sweepStalls(watchedWorlds(), app.log);
    }, stallOpts.checkMs);
    return () => {
      if (ticker) clearInterval(ticker);
      ticker = null;
      if (stallTimer) clearInterval(stallTimer);
      stallTimer = null;
    };
  };

  app.setErrorHandler((err: Error, _req, reply) => {
    app.log.error({ err: { message: err.message } }, 'request failed');
    reply.code(500).send({ error: 'INTERNAL_ERROR' });
  });

  const close = async (): Promise<void> => {
    if (ticker) clearInterval(ticker);
    if (stallTimer) clearInterval(stallTimer);
    ticker = null;
    stallTimer = null;
    stopAlerts();
    let tick = 0;
    for (const rt of runtimes.values()) {
      try { applySavedWorld(store, rt); } catch { /* best effort */ }
      tick = Math.max(tick, rt.row.tick);
    }
    // The last chance for the durable copy, after the state is written: a restart
    // is exactly the moment a snapshot taken minutes ago becomes the difference
    // between a world and an empty directory. Bounded inside `flush`.
    await backup?.flush(tick);
    // What the shutdown itself discovered (a failed last upload) is offered to
    // the channel once, with a ceiling: a shutdown must not wait on a phone.
    if (alerts) {
      await Promise.race([
        alerts.flush(),
        new Promise<void>((resolve) => setTimeout(resolve, 10_000)),
      ]);
    }
    await mcp?.close();
    for (const socket of sockets) {
      try { socket.close(1001, 'server closing'); } catch { /* ignore */ }
    }
    sockets.clear();
    await app.close();
    memory.close();
    store.close();
  };

  return { app, store, memory, runtimes, stalls, backup, mcp, alerts, startTicker, close };
}

function safeJson(value: string): unknown {
  try { return JSON.parse(value); } catch { return {}; }
}

