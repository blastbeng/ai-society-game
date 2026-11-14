/**
 * The OpenAI-compatible client of the model gateway.
 *
 * It exists outside the tick and it is allowed to fail: the world never waits on
 * a deliberation, and every caller has a deterministic fallback. What this file
 * owes the rest of the project is therefore not "an answer" but *honest
 * behaviour under degradation*: one timeout per model, one retry, a per-model
 * blacklist whose TTL doubles, a global breaker, a per-minute budget, and
 * numbers for all of it.
 *
 * Failure taxonomy (the constitution's, not this file's invention):
 *  - a 429 or a network error is *not* the model's fault: it does not blacklist;
 *  - a timeout, a 4xx that names a model (400/404), a 5xx from the provider, an
 *    empty body or an unusable schema *is* attributable to the model;
 *  - two attributable failures in a row blacklist it for `LLM_BLACKLIST_BASE_MS`
 *    (30 s); every further offence doubles the sentence, up to
 *    `LLM_BLACKLIST_MAX_MS` (12 h) with a little jitter. A model that keeps
 *    answering 500 is therefore asked less and less, not once per minute;
 *  - the verdict is *cumulative*: a couple of successes do not wipe the record.
 *    A model only earns its slate back after `LLM_BLACKLIST_FORGIVE_MS` (1 h)
 *    without a single failure, and even then one strike at a time;
 *  - one question never spends the whole budget on a catalogue of dead ids: at
 *    most `LLM_ATTEMPTS_PER_GROUP` (2) attempts per chain group and
 *    `LLM_ATTEMPTS_PER_ASK` (6) per question, with one attempt always reserved
 *    for the last group (the deterministic fallback);
 *  - the blacklist is memory: it must never enter the snapshot, because it is a
 *    property of the network and not of the world.
 *
 * Every request carries `Cache-Control: cache` (plus whatever the master admin
 * configured), so the gateway can answer a repeated question from its own cache.
 */

import {
  DEFAULT_CHAIN, DEFAULT_FAST_CHAIN, DEFAULT_VISION_CHAIN,
  headersFor, loadLlmConfig, llmConfigured, maskSecret, resolveApiKey,
  type KeySource, type LlmConfig, type LlmModel,
} from './config';

/** The OpenAI-compatible content parts. Only text and an image URL are used. */
export type ContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string | ContentPart[];
}

export interface Completion {
  content: string;
  model: string;
  latencyMs: number;
  /** `cache` when an identical request had already been answered in this process. */
  via: 'network' | 'cache';
  /** The models actually attempted, in order: the exact chain the request generated. */
  tried: string[];
}

export type ChainName = 'primary' | 'fast' | 'vision';

/**
 * What the gateway says it serves, and what it says each id can do. `mode` and
 * `vision` come from LiteLLM's `/model/info`; both are best effort, because a
 * gateway that only answers `/models` is still a usable gateway.
 */
export interface Catalogue {
  models: string[];
  /** Subset of `models` that is chat-capable (not an embedding or media model). */
  chat: string[];
  /** Subset that the gateway declares vision-capable. */
  vision: string[];
  error: string | null;
  fetchedAt: number | null;
  /**
   * This read saw **fewer** models than the previous one. A gateway that is
   * still loading its provider catalogues after a restart answers a partial
   * list; the panel must not call a real id "not in the gateway list" because it
   * asked too early. A warming list is cached for seconds, not minutes.
   */
  warming: boolean;
}

export class LlmUnavailable extends Error {
  constructor(readonly reasons: string[]) {
    super(`llm unavailable: ${reasons.join('; ')}`);
    this.name = 'LlmUnavailable';
  }
}

export interface ModelHealth {
  /** Consecutive attributable failures since the last success. */
  failures: number;
  successes: number;
  blacklistedUntil: number;
  /** The sentence last served, in ms. */
  ttlMs: number;
  /**
   * How many times this model has been benched, ever. The strike is what makes
   * the sentence exponential: it survives successes and is only earned back by
   * a long healthy stretch. `ttlMs` alone could not do it, because a model that
   * answers once between two failures would restart from the base sentence.
   */
  strikes: number;
  /** When the last attributable failure happened (0 = never). */
  lastFailureAt: number;
  reason: string;
}

/** One line of the observable history of the gateway. Never a prompt. */
export interface LlmRequestLog {
  at: number;
  kind: 'ask' | 'probe';
  chain: ChainName | 'probe';
  /** The model that answered, or the one that was asked. */
  model: string | null;
  /** The models attempted, in order — the chain this request generated. */
  tried: string[];
  ok: boolean;
  latencyMs: number;
  status: number | null;
  via: 'network' | 'cache' | 'none';
  reason: string | null;
}

export interface LlmProbeResult {
  model: string;
  ok: boolean;
  latencyMs: number;
  answer: string | null;
  error: string | null;
  status: number | null;
}

export interface LlmModelView {
  id: string;
  baseUrl: string | null;
  /** Kept for the rows that read it: true when the model carries a key of its own. */
  hasKey: boolean;
  /** Which secret a request to this model actually carries. */
  keySource: KeySource;
}

export interface LlmSummary {
  baseUrl: string;
  apiKeySet: boolean;
  apiKeyMasked: string;
  timeoutMs: number;
  budgetPerMinute: number;
  maxTokens: number;
  jsonMode: boolean;
  chain: string[][];
  fastChain: string[][];
  visionChain: string[][];
  headers: Record<string, string>;
  models: LlmModelView[];
}

export interface LlmMetrics {
  enabled: boolean;
  chain: string[][];
  fastChain: string[][];
  visionChain: string[][];
  /** Provider surfaces the chains ask the catalogue to expand. */
  surfaces: string[];
  calls: number;
  ok: number;
  failed: number;
  cacheHits: number;
  budgetWindow: number;
  breaker: 'closed' | 'open' | 'half';
  breakerUntil: number;
  lastModel: string | null;
  lastError: string | null;
  models: Record<string, ModelHealth>;
  /** What the gateway answers when `groq/*` and friends have to become ids. */
  catalogue: { models: number; chat: number; vision: number; fetchedAt: number | null; error: string | null };
  /** Surfaces rested because the provider refused everybody: credit or key, not a model. */
  refusedSurfaces: { surface: string; until: number; reason: string }[];
  /** The documented chains, so the panel can offer to restore them. */
  defaults: { chain: string; fastChain: string; visionChain: string };
}

export interface LlmDeps {
  fetchImpl?: typeof fetch;
  /** Wall clock, injected so the tests can move it. Never read by the simulation. */
  now?: () => number;
  /** Random source for the shuffle and the jitter; injected for determinism in tests. */
  random?: () => number;
  /**
   * Where the configuration is read from. It defaults to `process.env`, which is
   * what a deployment has; the tests inject their own so they never depend on
   * the machine they run on.
   */
  env?: NodeJS.ProcessEnv;
}

const BLACKLIST_BASE_MS = 30_000;
/**
 * The ceiling of a chronic offender: twelve hours. A model that has been
 * benched again and again is not asked once per minute — the sentence doubles
 * at every offence and this is where it stops.
 */
const BLACKLIST_MAX_MS = 12 * 3_600_000;
/**
 * `synthetic/*` is the chain's last word: it is never taken out of service for
 * long, because a world whose last model is benched has no will at all. Its
 * sentence is capped far below the general ceiling — and it is still only a
 * pause, never a permanent ban.
 */
const BLACKLIST_SYNTHETIC_MAX_MS = 60_000;
/** Strikes at which the benefit of the doubt is gone: one failure benches again. */
const BLACKLIST_THRESHOLD = 2;
/**
 * A model earns its record back only after this long without a single failure:
 * the occasional success between two 500s is not health, it is flapping.
 */
const BLACKLIST_FORGIVE_MS = 3_600_000;
/** The exponent ceiling, so the arithmetic stays far from `Infinity`. */
const BLACKLIST_MAX_STRIKES = 12;
/**
 * A question must not walk a whole provider catalogue of dead ids: two attempts
 * per chain group, six per question, and one of them always reserved for the
 * last group (the deterministic fallback). The budget is the engine's, and a
 * single question must not spend it.
 */
const ATTEMPTS_PER_GROUP = 2;
const ATTEMPTS_PER_ASK = 6;
/** How long a surface expansion may trust the gateway's catalogue. */
const CATALOGUE_TTL_MS = 300_000;
/** How long a failed catalogue read is remembered before asking again. */
const CATALOGUE_RETRY_MS = 30_000;
/**
 * A provider that answers 401/402/403 is not a sick model, it is a provider
 * without credentials or credit: every id behind it will answer the same thing.
 * Such a surface is rested for two minutes and retried then — it is **not** a
 * blacklist, it never touches the per-model health, and a single model that
 * answers while the rest of the surface is refused is still reachable, because
 * the refusal is set only by a refusal.
 */
const SURFACE_REFUSAL_TTL_MS = 120_000;
const BREAKER_THRESHOLD = 6;
const BREAKER_BASE_MS = 30_000;
const BREAKER_MAX_MS = 600_000;
const CACHE_MAX = 128;
const BUDGET_WINDOW_MS = 60_000;
/** Telemetry only: the log is a window on the network, never the state of a world. */
const LOG_MAX = 200;

/**
 * The modes the gateway may declare for an id that cannot answer a chat
 * request. It is a classification of *the protocol*, not a list of models: any
 * provider's embedding or media endpoint falls into one of these.
 */
const NON_CHAT_MODES = new Set([
  'embedding', 'image_generation', 'audio_speech', 'audio_transcription',
  'realtime', 'rerank', 'moderation', 'video_generation', 'image_edit',
]);

/** HTTP statuses that say something about the *model*, not about the network. */
function modelFault(status: number): boolean {
  return status === 400 || status === 404 || status >= 500;
}

/**
 * The shape of a sentence, read from the deployment environment. These are
 * knobs of the *network* — how long a sick model is left alone — and they are
 * deployment-level on purpose: the admin panel edits what the gateway serves,
 * not how the engine protects its own budget from it.
 */
interface BlacklistPolicy {
  baseMs: number;
  maxMs: number;
  forgiveMs: number;
  maxStrikes: number;
  attemptsPerGroup: number;
  attemptsPerAsk: number;
}

function envNumber(env: NodeJS.ProcessEnv, name: string, fallback: number, min: number, max: number): number {
  const raw = env[name];
  if (raw == null || !String(raw).trim()) return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function blacklistPolicy(env: NodeJS.ProcessEnv): BlacklistPolicy {
  return {
    baseMs: envNumber(env, 'LLM_BLACKLIST_BASE_MS', BLACKLIST_BASE_MS, 5_000, 600_000),
    maxMs: envNumber(env, 'LLM_BLACKLIST_MAX_MS', BLACKLIST_MAX_MS, 60_000, 7 * 24 * 3_600_000),
    forgiveMs: envNumber(env, 'LLM_BLACKLIST_FORGIVE_MS', BLACKLIST_FORGIVE_MS, 60_000, 7 * 24 * 3_600_000),
    maxStrikes: BLACKLIST_MAX_STRIKES,
    attemptsPerGroup: envNumber(env, 'LLM_ATTEMPTS_PER_GROUP', ATTEMPTS_PER_GROUP, 1, 20),
    attemptsPerAsk: envNumber(env, 'LLM_ATTEMPTS_PER_ASK', ATTEMPTS_PER_ASK, 1, 40),
  };
}

/**
 * A question with images. The OpenAI-compatible shape puts the parts of the
 * user's turn in one array; a chain that mixes text-only and vision models is
 * therefore expressible, and a model that cannot read the parts fails on its
 * own and is blacklisted by its own id.
 */
export function withImages(messages: ChatMessage[], images: string[]): ChatMessage[] {
  const parts: ContentPart[] = images
    .filter((url) => typeof url === 'string' && url.length > 0)
    .map((url) => ({ type: 'image_url', image_url: { url } }));
  if (!parts.length) return messages;
  const out = messages.map((m) => ({ ...m }));
  for (let i = out.length - 1; i >= 0; i--) {
    if (out[i].role !== 'user') continue;
    const content = out[i].content;
    out[i] = {
      role: 'user',
      content: typeof content === 'string'
        ? [{ type: 'text', text: content }, ...parts]
        : [...content, ...parts],
    };
    return out;
  }
  out.push({ role: 'user', content: parts });
  return out;
}

export class LlmClient {
  private config: LlmConfig;
  private readonly fetchImpl: typeof fetch;
  private readonly now: () => number;
  private readonly random: () => number;
  private readonly env: NodeJS.ProcessEnv;
  /** How long a sick model is left alone, and how many ids one question may ask. */
  private readonly policy: BlacklistPolicy;

  private readonly health = new Map<string, ModelHealth>();
  private readonly cache = new Map<string, { content: string; model: string }>();
  /** The gateway's catalogue, kept because expanding `groq/*` must not cost a round trip per request. */
  private catalogueCache: Catalogue | null = null;
  private catalogueFailedAt: number | null = null;
  /** Provider-wide refusals (no credit, bad key), keyed by surface. Never a model verdict. */
  private readonly surfaceRefusals = new Map<string, { until: number; reason: string }>();
  private logs: LlmRequestLog[] = [];
  private window: number[] = [];
  private breakerState: 'closed' | 'open' | 'half' = 'closed';
  private breakerFailures = 0;
  private breakerUntil = 0;
  private breakerSpanMs = BREAKER_BASE_MS;
  private jsonMode = true;

  private calls = 0;
  private ok = 0;
  private failed = 0;
  private cacheHits = 0;
  private lastModel: string | null = null;
  private lastError: string | null = null;

  constructor(config: Partial<LlmConfig> = {}, deps: LlmDeps = {}) {
    // The environment is where a deployment puts the key and the chain, so it is
    // what a client built with no arguments must read. `loadLlmConfig({})` would
    // quietly answer "no key" on every host, which is a will that never speaks.
    this.env = deps.env ?? process.env;
    this.policy = blacklistPolicy(this.env);
    const base = loadLlmConfig(this.env);
    this.config = { ...base, ...config };
    this.fetchImpl = deps.fetchImpl || ((...args) => fetch(...args));
    this.now = deps.now || (() => Date.now());
    this.random = deps.random || (() => Math.random());
    this.jsonMode = this.config.jsonMode;
  }

  get enabled(): boolean {
    return llmConfigured(this.config);
  }

  /**
   * Replace the live configuration without rebuilding the process. This is how
   * the master admin's save reaches a running world; the blacklist and the cache
   * belong to the old endpoints, so they are dropped.
   */
  reconfigure(overrides: Partial<LlmConfig>, opts: { resetHealth?: boolean } = {}): void {
    this.config = { ...this.config, ...overrides };
    this.jsonMode = this.config.jsonMode;
    if (opts.resetHealth !== false) this.clearHealth();
  }

  /** Forget every verdict about the network. The world is untouched. */
  clearHealth(): void {
    this.health.clear();
    this.cache.clear();
    this.catalogueCache = null;
    this.catalogueFailedAt = null;
    this.surfaceRefusals.clear();
    this.breakerState = 'closed';
    this.breakerFailures = 0;
    this.breakerUntil = 0;
    this.breakerSpanMs = BREAKER_BASE_MS;
    this.window = [];
  }

  /** The configuration as it may be shown: the key is masked, the rest is exact. */
  summary(): LlmSummary {
    const models = new Map<string, LlmModelView>();
    for (const group of [...this.config.chain, ...this.config.fastChain, ...this.config.visionChain]) {
      for (const model of group) {
        const { source } = resolveApiKey(model, this.config);
        models.set(model.id, {
          id: model.id,
          baseUrl: model.baseUrl ?? null,
          hasKey: source === 'own',
          keySource: source,
        });
      }
    }
    return {
      baseUrl: this.config.baseUrl,
      apiKeySet: !!this.config.apiKey,
      apiKeyMasked: maskSecret(this.config.apiKey),
      timeoutMs: this.config.timeoutMs,
      budgetPerMinute: this.config.budgetPerMinute,
      maxTokens: this.config.maxTokens,
      jsonMode: this.config.jsonMode,
      chain: this.config.chain.map((g) => g.map((m) => m.id)),
      fastChain: this.config.fastChain.map((g) => g.map((m) => m.id)),
      visionChain: this.config.visionChain.map((g) => g.map((m) => m.id)),
      headers: headersFor(this.config.headers),
      models: [...models.values()],
    };
  }

  /** The newest first. A window on the network for the admin panel. */
  recentLogs(limit = 50): LlmRequestLog[] {
    return this.logs.slice(-Math.max(1, Math.min(LOG_MAX, limit))).reverse();
  }

  metrics(): LlmMetrics {
    const models: Record<string, ModelHealth> = {};
    for (const [id, h] of this.health) models[id] = { ...h };
    const now = this.now();
    this.window = this.window.filter((t) => now - t < BUDGET_WINDOW_MS);
    const cat = this.catalogueCache;
    return {
      enabled: this.enabled,
      chain: this.config.chain.map((g) => g.map((m) => m.id)),
      fastChain: this.config.fastChain.map((g) => g.map((m) => m.id)),
      visionChain: this.config.visionChain.map((g) => g.map((m) => m.id)),
      surfaces: this.configuredSurfaces(),
      calls: this.calls,
      ok: this.ok,
      failed: this.failed,
      cacheHits: this.cacheHits,
      budgetWindow: this.window.length,
      breaker: this.breakerState,
      breakerUntil: this.breakerUntil,
      lastModel: this.lastModel,
      lastError: this.lastError,
      models,
      catalogue: {
        models: cat?.models.length ?? 0,
        chat: cat?.chat.length ?? 0,
        vision: cat?.vision.length ?? 0,
        fetchedAt: cat?.fetchedAt ?? null,
        error: cat?.error ?? (this.catalogueFailedAt ? 'last read failed' : null),
      },
      refusedSurfaces: [...this.surfaceRefusals.entries()]
        .filter(([, refusal]) => refusal.until > now)
        .map(([surface, refusal]) => ({ surface, until: refusal.until, reason: refusal.reason })),
      defaults: { chain: DEFAULT_CHAIN, fastChain: DEFAULT_FAST_CHAIN, visionChain: DEFAULT_VISION_CHAIN },
    };
  }

  /**
   * Ask a chain for one answer. Throws `LlmUnavailable` when every model is
   * unavailable or refused; it never hangs past `timeoutMs` per attempt and
   * never retries more than once per model.
   */
  async complete(
    messages: ChatMessage[],
    opts: { json?: boolean; maxTokens?: number; chain?: ChainName; images?: string[] } = {},
  ): Promise<Completion> {
    const chainName: ChainName =
      opts.chain === 'fast' ? 'fast' : opts.chain === 'vision' ? 'vision' : 'primary';
    if (!this.enabled) {
      this.log({ kind: 'ask', chain: chainName, model: null, tried: [], ok: false, latencyMs: 0, status: null, via: 'none', reason: 'not configured' });
      throw new LlmUnavailable(['not configured: LITELLM_API_KEY is empty']);
    }

    // A vision question carries the isometric crop of the map itself: the image
    // is part of the question, so it is part of what identifies the answer.
    const asked = opts.images?.length ? withImages(messages, opts.images) : messages;

    // An answer already in hand costs nothing: it is not a model request, so it
    // does not spend the budget and it is not stopped by an open breaker.
    const key = JSON.stringify([chainName, this.config.maxTokens, opts.json ?? false, asked]);
    const hit = this.cache.get(key);
    if (hit) {
      this.cacheHits++;
      this.log({ kind: 'ask', chain: chainName, model: hit.model, tried: [hit.model], ok: true, latencyMs: 0, status: null, via: 'cache', reason: null });
      return { content: hit.content, model: hit.model, latencyMs: 0, via: 'cache', tried: [hit.model] };
    }

    const now = this.now();
    this.window = this.window.filter((t) => now - t < BUDGET_WINDOW_MS);
    if (this.window.length >= this.config.budgetPerMinute) {
      this.log({ kind: 'ask', chain: chainName, model: null, tried: [], ok: false, latencyMs: 0, status: null, via: 'none', reason: 'budget' });
      throw new LlmUnavailable(['budget']);
    }

    if (this.breakerState === 'open') {
      if (now < this.breakerUntil) {
        this.log({ kind: 'ask', chain: chainName, model: null, tried: [], ok: false, latencyMs: 0, status: null, via: 'none', reason: 'breaker open' });
        throw new LlmUnavailable(['breaker open']);
      }
      this.breakerState = 'half';
    }

    const reasons: string[] = [];
    const tried: string[] = [];
    const used = new Set<string>();
    // The chain this request generates: surfaces expanded against the gateway's
    // catalogue, each group shuffled, and no id attempted twice.
    const groups = await this.resolveChain(chainName);
    // The budget of the request, not of the world: a chain whose first group is
    // a whole provider catalogue must not ask thirty dead ids to learn the same
    // 500. Each group gets a couple of draws and the last group always keeps one.
    let attempts = 0;
    for (const [index, group] of groups.entries()) {
      const lastGroup = index === groups.length - 1;
      const roomInGroup = this.policy.attemptsPerGroup;
      let askedInGroup = 0;
      for (const model of this.shuffled(group)) {
        if (used.has(model.id)) continue;
        if (askedInGroup >= roomInGroup) break;
        if (attempts >= this.policy.attemptsPerAsk) break;
        if (!lastGroup && attempts >= this.policy.attemptsPerAsk - 1) break;
        used.add(model.id);
        if (!this.usable(model.id)) continue;
        askedInGroup++;
        attempts++;
        tried.push(model.id);
        try {
          const out = await this.askModel(model, asked, opts);
          this.window.push(this.now());
          this.calls++;
          this.ok++;
          this.lastModel = model.id;
          this.recordSuccess(model.id);
          this.closeBreaker();
          this.remember(key, out.content, model.id);
          this.log({ kind: 'ask', chain: chainName, model: model.id, tried, ok: true, latencyMs: out.latencyMs, status: 200, via: 'network', reason: null });
          return { content: out.content, model: model.id, latencyMs: out.latencyMs, via: 'network', tried };
        } catch (err) {
          const reason = err instanceof Error ? err.message : String(err);
          const status = (err as { status?: number } | null)?.status ?? null;
          reasons.push(`${model.id}: ${reason}`);
          this.lastError = reason;
          this.window.push(this.now());
          this.calls++;
          this.failed++;
          this.noteProviderRefusal(model.id, status);
          this.log({
            kind: 'ask', chain: chainName, model: model.id, tried: [...tried], ok: false, latencyMs: 0,
            status, via: 'none', reason: reason.slice(0, 240),
          });
        }
      }
    }
    // The breaker counts *questions the chain could not answer*, not attempts:
    // one unreachable gateway is one outage, however many models it held.
    this.noteBreakerFailure();
    // Three different silences, three different sentences: a chain with no model
    // at all, a chain whose models are all serving a sentence, and a chain whose
    // models were asked and refused. An operator who reads "no model in the
    // chain" while six models are benched will look in the wrong place.
    const candidates = groups.reduce((n, group) => n + group.length, 0);
    const silence = candidates === 0
      ? 'the chain has no model to ask: check the surfaces against the gateway catalogue'
      : tried.length === 0
        ? 'every model in the chain is blacklisted or unavailable'
        : 'no model answered';
    this.log({ kind: 'ask', chain: chainName, model: null, tried, ok: false, latencyMs: 0, status: null, via: 'none', reason: reasons.join('; ').slice(0, 400) || silence });
    throw new LlmUnavailable(reasons.length ? reasons : [silence]);
  }

  /**
   * The groups of a chain with every `provider/*` replaced by the ids the
   * gateway serves behind that surface. A surface is a *claim about a provider*,
   * so it is answered by the provider's own catalogue and cached; a blacklist is
   * a verdict about one model and never about the surface, so expansion
   * deliberately happens before the blacklist is consulted.
   */
  private async resolveChain(name: ChainName): Promise<LlmModel[][]> {
    const groups =
      name === 'fast' ? this.config.fastChain
        : name === 'vision' ? this.config.visionChain
          : this.config.chain;
    if (!groups.some((group) => group.some((m) => m.surface))) return groups;
    const catalogue = await this.catalogue();
    const now = this.now();
    return groups.map((group) => {
      const expanded: LlmModel[] = [];
      for (const model of group) {
        if (!model.surface) {
          expanded.push(model);
          continue;
        }
        // A provider that has just refused everybody on credit or key is rested
        // for two minutes: its ids are not tried one by one to learn the same
        // sentence twenty-three times.
        const refusal = this.surfaceRefusals.get(model.surface);
        if (refusal && refusal.until > now) continue;
        const ids = name === 'vision' ? catalogue.vision : catalogue.chat;
        for (const id of ids) {
          if (!id.startsWith(`${model.surface}/`)) continue;
          expanded.push({ id });
        }
      }
      return expanded;
    });
  }

  /**
   * The surfaces the live chains actually name. Derived from the chains, never
   * from a separate list: a chain edited in the panel must not leave a stale
   * surface behind in the metrics or in the refusal bookkeeping.
   */
  private configuredSurfaces(): string[] {
    const out: string[] = [];
    for (const group of [...this.config.chain, ...this.config.fastChain, ...this.config.visionChain]) {
      for (const model of group) {
        if (model.surface && !out.includes(model.surface)) out.push(model.surface);
      }
    }
    return out;
  }

  /** The surface a model id came from, if it came from one. */
  private surfaceOfModel(id: string): string | null {
    for (const surface of this.configuredSurfaces()) {
      if (id.startsWith(`${surface}/`)) return surface;
    }
    return null;
  }

  /**
   * A provider-wide refusal, learnt from one of its ids, rests the surface —
   * and nothing else. `401`/`402`/`403` are about the account, not about the
   * model, so they never enter the per-model health and never blacklist an id.
   */
  private noteProviderRefusal(modelId: string, status: number | null): void {
    if (status !== 401 && status !== 402 && status !== 403) return;
    const surface = this.surfaceOfModel(modelId);
    if (!surface) return;
    this.surfaceRefusals.set(surface, {
      until: this.now() + SURFACE_REFUSAL_TTL_MS,
      reason: `HTTP ${status}: the provider refused every model`,
    });
  }

  /**
   * One honest request to one model, for the admin panel's "does this model
   * answer?" button. It spends a request from the window and appears in the log,
   * but it never blacklists: a probe is a question about the network, not the
   * world's verdict on it.
   */
  async probe(modelId: string, opts: { maxTokens?: number; images?: string[] } = {}): Promise<LlmProbeResult> {
    if (!this.enabled) {
      return { model: modelId, ok: false, latencyMs: 0, answer: null, error: 'not configured: LITELLM_API_KEY is empty', status: null };
    }
    const model = this.modelById(modelId);
    const started = this.now();
    this.window.push(started);
    try {
      const asked: ChatMessage[] = [
        { role: 'system', content: 'You answer only with a JSON object, no prose.' },
        { role: 'user', content: 'Reply with {"ok":true,"model":"your id"} and nothing else.' },
      ];
      const answer = await this.once(model, opts.images?.length ? withImages(asked, opts.images) : asked, {
        json: true,
        maxTokens: opts.maxTokens ?? this.config.maxTokens,
      });
      const latencyMs = this.now() - started;
      this.calls++;
      this.ok++;
      this.lastModel = model.id;
      this.log({ kind: 'probe', chain: 'probe', model: model.id, tried: [model.id], ok: true, latencyMs, status: 200, via: 'network', reason: null });
      return { model: model.id, ok: true, latencyMs, answer: answer.slice(0, 400), error: null, status: 200 };
    } catch (err) {
      const latencyMs = this.now() - started;
      const status = (err as { status?: number } | null)?.status ?? null;
      const reason = err instanceof Error ? err.message : String(err);
      this.calls++;
      this.failed++;
      this.lastError = reason;
      this.log({ kind: 'probe', chain: 'probe', model: model.id, tried: [model.id], ok: false, latencyMs, status, via: 'none', reason: reason.slice(0, 240) });
      return { model: model.id, ok: false, latencyMs, answer: null, error: reason.slice(0, 400), status };
    }
  }

  /**
   * The ids the gateway says it serves, and what it says each one can do, for
   * the admin who has to type a chain *and* for the surfaces that have to become
   * ids at request time.
   *
   * `/models` is the authority on what exists. LiteLLM's `/model/info` adds two
   * facts a chain needs: `mode` (an embedding or image model must never be sent
   * a chat request) and `supports_vision` (a vision question may only go to a
   * model that takes images). Both are best effort: a gateway that answers only
   * `/models` is still a usable gateway, and then every id is treated as
   * chat-capable and none as vision-capable.
   *
   * The result is cached, because expanding `groq/*` must not cost a round trip
   * per request; a failure is cached for a shorter time, so a gateway that comes
   * back is used within half a minute.
   */
  async catalogue(force = false): Promise<Catalogue> {
    if (!this.config.apiKey.trim()) {
      return { models: [], chat: [], vision: [], error: 'not configured: LITELLM_API_KEY is empty', fetchedAt: null, warming: false };
    }
    const now = this.now();
    // A warming list (smaller than the last one) is trusted for half a minute,
    // not five: the panel that opens just after a gateway restart must see the
    // full catalogue as soon as the gateway has finished loading it.
    const ttl = this.catalogueCache?.warming ? CATALOGUE_RETRY_MS : CATALOGUE_TTL_MS;
    if (!force && this.catalogueCache?.fetchedAt != null && now - this.catalogueCache.fetchedAt < ttl) {
      return this.catalogueCache;
    }
    if (!force && this.catalogueFailedAt != null && now - this.catalogueFailedAt < CATALOGUE_RETRY_MS) {
      return this.catalogueCache ?? { models: [], chat: [], vision: [], error: 'the gateway did not answer recently', fetchedAt: null, warming: false };
    }

    const [modelsRes, infoRes] = await Promise.all([
      this.getJson('/models'),
      this.getJson('/model/info'),
    ]);
    if (!modelsRes.ok) {
      this.catalogueFailedAt = now;
      return { models: [], chat: [], vision: [], error: modelsRes.error, fetchedAt: null, warming: false };
    }

    const ids = new Set<string>();
    for (const entry of modelsRes.body.data || []) {
      if (entry && typeof entry.id === 'string' && entry.id) ids.add(entry.id);
    }

    // Capability, as the gateway declares it. `null`/absent means "not said".
    const notChat = new Set<string>();
    const vision = new Set<string>();
    if (infoRes.ok) {
      for (const entry of infoRes.body.data || []) {
        const name = typeof entry?.model_name === 'string' ? entry.model_name : '';
        if (!name) continue;
        ids.add(name);
        const info = (entry.model_info || {}) as { mode?: unknown; supports_vision?: unknown };
        if (typeof info.mode === 'string' && NON_CHAT_MODES.has(info.mode)) notChat.add(name);
        if (info.supports_vision === true && !(typeof info.mode === 'string' && NON_CHAT_MODES.has(info.mode))) {
          vision.add(name);
        }
      }
    }

    const models = [...ids].sort();
    const chat = models.filter((id) => !notChat.has(id));
    const previous = this.catalogueCache?.models.length ?? null;
    const result: Catalogue = {
      models,
      chat,
      vision: chat.filter((id) => vision.has(id)),
      error: infoRes.ok ? null : `capabilities unavailable: ${infoRes.error}`,
      fetchedAt: now,
      // Measured on this deployment: LiteLLM answered 284 ids a few minutes
      // after a restart and 821 later, because it loads the provider catalogues
      // asynchronously. A list that shrank is a list that may still be loading.
      warming: previous != null && models.length < previous,
    };
    this.catalogueCache = result;
    this.catalogueFailedAt = null;
    return result;
  }

  /** One GET against the gateway, bounded by the configured timeout. */
  private async getJson(path: string): Promise<{ ok: true; body: { data?: Record<string, unknown>[] } } | { ok: false; error: string }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);
    try {
      const res = await this.fetchImpl(`${this.config.baseUrl}${path}`, {
        method: 'GET',
        headers: {
          ...(this.config.apiKey ? { authorization: `Bearer ${this.config.apiKey}` } : {}),
          ...headersFor(this.config.headers),
        },
        signal: controller.signal,
      });
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      const body = await res.json() as { data?: Record<string, unknown>[] };
      return { ok: true, body };
    } catch (err) {
      const reason = (err as Error).name === 'AbortError'
        ? `timeout after ${this.config.timeoutMs} ms`
        : (err instanceof Error ? err.message : String(err));
      return { ok: false, error: reason };
    } finally {
      clearTimeout(timer);
    }
  }

  private modelById(id: string): LlmModel {
    for (const group of [...this.config.chain, ...this.config.fastChain, ...this.config.visionChain]) {
      const found = group.find((m) => m.id === id);
      if (found) return found;
    }
    return { id };
  }

  private log(entry: Omit<LlmRequestLog, 'at'>): void {
    if (this.logs.length >= LOG_MAX) this.logs.shift();
    this.logs.push({ at: this.now(), ...entry });
  }

  private shuffled(group: LlmModel[]): LlmModel[] {
    const copy = group.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  /** Is this model worth a request right now? A half-open blacklist is a coin toss. */
  private usable(id: string): boolean {
    const health = this.health.get(id);
    if (!health || !health.blacklistedUntil) return true;
    const now = this.now();
    if (now < health.blacklistedUntil) return false;
    // Soft half-open: the model has served its sentence, but it must earn its
    // way back. Two successes restore it; a failure doubles the sentence.
    return this.random() < 0.5;
  }

  private freshHealth(): ModelHealth {
    return { failures: 0, successes: 0, blacklistedUntil: 0, ttlMs: 0, strikes: 0, lastFailureAt: 0, reason: '' };
  }

  private recordSuccess(id: string): void {
    const now = this.now();
    const health = this.health.get(id) || this.freshHealth();
    health.failures = 0;
    health.successes++;
    if (health.successes >= 2) {
      health.blacklistedUntil = 0;
      // A couple of answers in a row end the *sentence*, not the *record*: a
      // model that flaps must not restart from the base TTL at every success.
      // The strikes are earned back one at a time, and only after a stretch
      // with no failure at all.
      if (health.lastFailureAt > 0 && now - health.lastFailureAt >= this.policy.forgiveMs) {
        health.strikes = Math.max(0, health.strikes - 1);
        if (health.strikes === 0) {
          health.ttlMs = 0;
          health.reason = '';
        }
      }
    }
    this.health.set(id, health);
  }

  /**
   * The sentence of one model, exponential in the number of strikes it has
   * collected. The last word of the chain is never benched for long: a world
   * whose last model is out of service has no will at all.
   */
  private bench(id: string, health: ModelHealth, now: number): void {
    health.strikes = Math.min(this.policy.maxStrikes, health.strikes + 1);
    const ceiling = id.startsWith('synthetic/')
      ? Math.min(BLACKLIST_SYNTHETIC_MAX_MS, this.policy.maxMs)
      : this.policy.maxMs;
    const span = Math.min(ceiling, this.policy.baseMs * 2 ** (health.strikes - 1));
    health.ttlMs = span;
    // Jitter keeps a band of clients from retrying in lockstep.
    health.blacklistedUntil = now + span + Math.floor(this.random() * span * 0.2);
  }

  private recordFailure(id: string, err: unknown): void {
    // Only a failure the model can be blamed for costs it its place: an HTTP
    // status that names a model, a timeout, an empty body. A refused connection
    // or a 429 is the network's weather, and it is counted for the metrics only.
    const attributable = (err as { fault?: boolean } | null)?.fault === true;
    const now = this.now();
    const health = this.health.get(id) || this.freshHealth();
    health.reason = err instanceof Error ? err.message : String(err);
    if (!attributable) {
      this.health.set(id, health);
      return;
    }
    health.failures++;
    health.successes = 0;
    health.lastFailureAt = now;
    // A model already benched before does not get the benefit of the doubt any
    // more: one attributable failure is enough to bench it again. Two attempts
    // of the same request count once, because the model is already serving its
    // sentence when the retry fails.
    const threshold = health.strikes >= 2 ? 1 : BLACKLIST_THRESHOLD;
    if (health.failures >= threshold && now >= health.blacklistedUntil) this.bench(id, health, now);
    this.health.set(id, health);
  }

  private noteBreakerFailure(): void {
    this.breakerFailures++;
    if (this.breakerFailures >= BREAKER_THRESHOLD) {
      this.breakerState = 'open';
      this.breakerUntil = this.now() + this.breakerSpanMs;
      this.breakerSpanMs = Math.min(BREAKER_MAX_MS, this.breakerSpanMs * 2);
    }
  }

  private closeBreaker(): void {
    this.breakerFailures = 0;
    this.breakerSpanMs = BREAKER_BASE_MS;
    this.breakerState = 'closed';
    this.breakerUntil = 0;
  }

  private remember(key: string, content: string, model: string): void {
    if (this.cache.size >= CACHE_MAX) {
      const oldest = this.cache.keys().next();
      if (!oldest.done) this.cache.delete(oldest.value);
    }
    this.cache.set(key, { content, model });
  }

  private async askModel(model: LlmModel, messages: ChatMessage[], opts: { json?: boolean; maxTokens?: number }): Promise<{ content: string; latencyMs: number }> {
    let lastError: Error | null = null;
    // One retry per model, as specified: the second attempt is the same request.
    for (let attempt = 0; attempt < 2; attempt++) {
      const started = this.now();
      try {
        const content = await this.once(model, messages, opts);
        return { content, latencyMs: this.now() - started };
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        // Every attempt is a failure of that model, and two in a row are a
        // blacklist. A request the model will answer the same way again (a 4xx,
        // a 429) is not retried: it would only spend the budget.
        this.recordFailure(model.id, lastError);
        if ((err as { noRetry?: boolean } | null)?.noRetry) break;
      }
    }
    throw lastError || new Error('no answer');
  }

  private async once(model: LlmModel, messages: ChatMessage[], opts: { json?: boolean; maxTokens?: number }): Promise<string> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);
    const base = (model.baseUrl || this.config.baseUrl).replace(/\/+$/, '');
    // One rule for every request: the gateway's key goes to the gateway and
    // nowhere else, an endpoint of its own gets its own key or none
    // (`resolveApiKey`).
    const { key } = resolveApiKey(model, this.config);
    try {
      const body: Record<string, unknown> = {
        model: model.id,
        messages,
        temperature: 0.4,
        max_tokens: opts.maxTokens ?? this.config.maxTokens,
      };
      if (opts.json && this.jsonMode) body.response_format = { type: 'json_object' };
      const headers: Record<string, string> = {
        'content-type': 'application/json',
        // No key means no header at all. `Bearer ` with an empty secret is a
        // request no server should have to read: a local endpoint expects the
        // header to be absent, and a third-party host expects a key it was given.
        ...(key ? { authorization: `Bearer ${key}` } : {}),
        ...headersFor(this.config.headers),
      };
      let res = await this.fetchImpl(`${base}/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (!res.ok && opts.json && this.jsonMode && res.status === 400) {
        // Some OpenAI-compatible servers reject `response_format`. The engine
        // keeps working without it: the prompt already asks for JSON and the
        // answer is validated anyway.
        this.jsonMode = false;
        delete body.response_format;
        res = await this.fetchImpl(`${base}/chat/completions`, {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
          signal: controller.signal,
        });
      }
      if (!res.ok) {
        const failure = new Error(`HTTP ${res.status}`) as Error & { status?: number; fault?: boolean; noRetry?: boolean };
        failure.status = res.status;
        failure.fault = modelFault(res.status);
        failure.noRetry = res.status < 500;
        throw failure;
      }
      const payload = await res.json() as { choices?: { message?: { content?: unknown } }[] };
      const content = payload?.choices?.[0]?.message?.content;
      if (typeof content !== 'string' || !content.trim()) {
        // An empty answer is not an answer: it is the model failing, and it is
        // attributable (the chain must move on).
        throw Object.assign(new Error('empty answer'), { fault: true, noRetry: true });
      }
      return content;
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        throw Object.assign(new Error(`timeout after ${this.config.timeoutMs} ms`), { fault: true });
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }
}

/**
 * The first JSON object in an answer. Models wrap their JSON in prose and in
 * fences; the extractor is deliberately not a parser of prose — whatever comes
 * out is then validated by the caller's schema, and garbage is rejected there.
 */
export function jsonFromText(text: string): unknown {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}
