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

/**
 * Why a question went unanswered.
 *
 * The *code* is what a screen may say ("the budget", "every model is resting",
 * "nobody answered in time"); the *reasons* are the per-model sentences an
 * operator reads in the panel and in the journal. A single sentence for every
 * silence — "llm unavailable" — is how a chain with six working models came to
 * look exactly like a chain with none.
 */
export type LlmErrorCode =
  | 'not-configured'
  | 'budget'
  | 'breaker'
  | 'no-models'
  | 'all-benched'
  | 'deadline'
  | 'no-answer';

export class LlmUnavailable extends Error {
  constructor(
    readonly code: LlmErrorCode,
    readonly reasons: string[],
    /** The models this request actually asked, in the order it asked them. */
    readonly tried: string[] = [],
  ) {
    super(`llm unavailable (${code}): ${reasons.join('; ')}`);
    this.name = 'LlmUnavailable';
  }
}

export interface ModelHealth {
  /** Consecutive attributable failures since the last success. */
  failures: number;
  successes: number;
  /**
   * Answers this model gave that the caller could not use — a line that repeated
   * itself, an answer that left the world, a schema it never filled. It is not a
   * failure of the protocol (the gateway answered 200) but a failure of the
   * *role*, and it is measured per model so that the chain stops offering the
   * task to a model that cannot do it. Two counters, both kept: a model with one
   * refusal is not demoted, a model that refuses as often as it is kept is.
   */
  refused: number;
  kept: number;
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
  /** The window a chain may spend, per minute: the fast chain keeps a reserve. */
  budgetCap: { fast: number; other: number };
  /** How long one question may spend on the network. */
  deadlineMs: number;
  /** The token room a truncated answer is re-asked with. */
  reasoningFloor: number;
  /** The least time left for that re-ask to be worth sending. */
  growMinMs: number;
  breaker: 'closed' | 'open' | 'half';
  breakerUntil: number;
  lastModel: string | null;
  lastError: string | null;
  models: Record<string, ModelHealth>;
  /** What the gateway answers when `groq/*` and friends have to become ids. */
  catalogue: { models: number; chat: number; vision: number; fetchedAt: number | null; error: string | null };
  /** Surfaces rested because the provider refused everybody: credit or key, not a model. */
  refusedSurfaces: { surface: string; until: number; reason: string }[];
  /** Ids the chain has learnt cannot serve a chat completion, and until when. */
  unfit: { id: string; until: number; reason: string }[];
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
 * A question may not walk a whole provider catalogue of dead ids, so the count
 * stays as a ceiling — but the rule that decides *when to stop* is the clock:
 * the caller waits a bounded time, and every refusal that costs 150 ms is worth
 * one more draw. A count of two per group, measured on this deployment, drew two
 * dead ids out of thirty-six (a speech model and a provider without credit) and
 * answered the player with a reflex while `openrouter/free` was never asked.
 */
const ATTEMPTS_PER_ASK = 8;
/**
 * How long one question may spend on the network before it reports a deadline.
 * The chain is not asked to answer *fast*; it is asked to answer *within a time
 * somebody can wait*. The number is measured, not wished: the cheap cloud model
 * at the end of every chain answers in 5.6 s (383 tokens of thinking), a
 * provider that is merely slow takes 10–20 s, and a question must have room for
 * the whole walk — primaries, the surface behind gpt4free, and the last word.
 */
const ASK_DEADLINE_MS = 90_000;
/**
 * How much room a model gets to think before it has to have *said* something.
 * A reasoning model spends the budget in `reasoning_content` first: a limit that
 * only pays for the answer truncates it in the middle of the thinking and
 * returns an empty `content`, which on this deployment happened to *every*
 * reasoning model at the 160 tokens a chat line used to ask for.
 */
const REASONING_FLOOR_TOKENS = 600;
/**
 * The least time left in a question for the *grow* — asking a truncated model
 * again with twice the room — to be worth doing.
 *
 * A truncation says "the answer did not fit", and the retry doubles the budget,
 * so it needs roughly double the time. Measured on this deployment: a question
 * whose share of the clock was nearly spent sent that retry anyway, with the
 * 1.5 s floor left of an attempt — a request that could not possibly be
 * answered, charged to a model that was never sick, and a walk cut short. Under
 * this floor the truncation is simply the answer this model gave to this
 * question, and the round moves on.
 */
const GROW_MIN_MS = 8_000;
/**
 * The share of the window the fast chain keeps for itself. The band's will asks
 * all day; a person asks once. Without a reservation the thinking empties the
 * window and every conversation in the world answers with a reflex.
 */
const FAST_RESERVE_SHARE = 0.4;
/**
 * The shortest request worth sending. One attempt is bounded by what is left of
 * the question's deadline, so that a hanging model cannot spend the whole
 * deadline alone — but a question with 40 ms left must not send a request that
 * is certain to be aborted: past this floor the walk stops instead.
 */
const ATTEMPT_FLOOR_MS = 1_500;
/** How long a surface expansion may trust the gateway's catalogue. */
const CATALOGUE_TTL_MS = 300_000;
/** How long a failed catalogue read is remembered before asking again. */
const CATALOGUE_RETRY_MS = 30_000;
/**
 * A provider that answers 401/402/403 is not a sick model, it is a provider
 * without credentials or credit: every id behind it will answer the same thing.
 * Such a surface is rested and retried then — it is **not** a blacklist, it
 * never touches the per-model health, and a single model that answers while the
 * rest of the surface is refused is still reachable, because the refusal is set
 * only by a refusal.
 *
 * Measured: `ollama-cloud/*` is twenty-five ids and every one of them answers
 * 402 in **6.3 s**. Two minutes of rest therefore meant one 402 every two
 * minutes for as long as the deployment ran, each one a fifth of a chat line's
 * clock spent on an account that has no credit. A bill is not a condition that
 * changes in two minutes, so the rest is five.
 */
const SURFACE_REFUSAL_TTL_MS = 300_000;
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
  return status === 400 || status === 404 || status === 413 || status === 422 || status >= 500;
}

/**
 * The statuses that say something stronger than "this model is sick": *this id
 * does not serve a chat completion at all*. A speech model answers 400, a
 * transcription model 400, a prompt-guard classifier 413 — every one of them to
 * every request, for ever. Measured on this deployment: a `groq/*` surface of
 * eleven ids holds four such ids, and a chain that keeps drawing them spends its
 * attempts, its clock and its minute on requests that were never going to be
 * answered while `synthetic/syn:small` — the one model that always answers —
 * was never asked.
 *
 * They are not a blacklist (a sentence that expires in half a minute) but a
 * *capability*: the id is rested for ten minutes, and every further refusal
 * doubles that, up to a day. The record lives in memory with the health of the
 * models — it is a property of the endpoints, never state of the world — and one
 * good answer wipes it, because an id that answered is an id that can answer.
 */
const UNFIT_STATUSES: ReadonlySet<number> = new Set([400, 404, 413, 422]);
const UNFIT_BASE_MS = 10 * 60_000;
const UNFIT_MAX_MS = 24 * 3_600_000;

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
  attemptsPerAsk: number;
  /** How long one question may spend on the network. */
  deadlineMs: number;
  /** The token room a truncated answer is re-asked with. */
  reasoningFloor: number;
  /** The least time left for that re-ask to be worth sending. */
  growMinMs: number;
  /** Requests per minute the fast chain keeps out of the common window. */
  fastReserve: number;
  /** How long an id that cannot serve a chat completion is left alone, at first. */
  unfitBaseMs: number;
  /** The ceiling of that rest, for an id that keeps refusing. */
  unfitMaxMs: number;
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
    attemptsPerAsk: envNumber(env, 'LLM_ATTEMPTS_PER_ASK', ATTEMPTS_PER_ASK, 1, 40),
    deadlineMs: envNumber(env, 'LLM_ASK_DEADLINE_MS', ASK_DEADLINE_MS, 2_000, 180_000),
    reasoningFloor: envNumber(env, 'LLM_REASONING_FLOOR_TOKENS', REASONING_FLOOR_TOKENS, 64, 8_000),
    growMinMs: envNumber(env, 'LLM_GROW_MIN_MS', GROW_MIN_MS, 1_000, 120_000),
    fastReserve: envNumber(env, 'LLM_FAST_RESERVE_PER_MINUTE', 0, 0, 10_000),
    unfitBaseMs: envNumber(env, 'LLM_UNFIT_BASE_MS', UNFIT_BASE_MS, 60_000, 24 * 3_600_000),
    unfitMaxMs: envNumber(env, 'LLM_UNFIT_MAX_MS', UNFIT_MAX_MS, 600_000, 7 * 24 * 3_600_000),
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
  /**
   * Ids that answered a chat completion with a rejection every time: they cannot
   * hold the role at all. Distinct from a blacklist, which is a sentence with an
   * end — this is a capability this endpoint does not have.
   */
  private readonly unfit = new Map<string, { until: number; reason: string; strikes: number }>();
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
    this.unfit.clear();
    this.breakerState = 'closed';
    this.breakerFailures = 0;
    this.breakerUntil = 0;
    this.breakerSpanMs = BREAKER_BASE_MS;
    this.window = [];
  }

  /**
   * Record a verdict on an answer a caller already has.
   *
   * The gateway answers, the protocol is right, and the answer is still not the
   * one the question asked for: a body that replies with a stock greeting to
   * every sentence, a name that is not a name. Only the caller can tell, because
   * only the caller knows what the answer was for; what the client does with the
   * verdict is general — a model whose answers are refused more often than kept
   * is offered last, so the chain learns which model can hold a role.
   *
   * It is in memory, like the health of a model: a measurement of the engine's
   * routing, never state of the world, and never in the snapshot.
   */
  noteAnswer(model: string, usable: boolean): void {
    if (!model) return;
    const health = this.health.get(model) || this.freshHealth();
    if (usable) health.kept++;
    else health.refused++;
    this.health.set(model, health);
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
      budgetCap: {
        fast: this.config.budgetPerMinute,
        other: Math.max(1, this.config.budgetPerMinute - (this.policy.fastReserve > 0
          ? this.policy.fastReserve
          : Math.round(this.config.budgetPerMinute * FAST_RESERVE_SHARE))),
      },
      deadlineMs: this.policy.deadlineMs,
      reasoningFloor: this.policy.reasoningFloor,
      growMinMs: this.policy.growMinMs,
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
      unfit: [...this.unfit.entries()]
        .filter(([, entry]) => entry.until > now)
        .map(([id, entry]) => ({ id, until: entry.until, reason: entry.reason })),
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
    opts: {
      json?: boolean; maxTokens?: number; chain?: ChainName; images?: string[];
      deadlineMs?: number;
      /**
       * Models this ask must not be offered to. It is how a caller retries a
       * question after an answer it could not use: the gateway is fine, the
       * protocol is fine, and the model simply played another role — asking it
       * again is asking the same model to be somebody else.
       */
      avoid?: readonly string[];
    } = {},
  ): Promise<Completion> {
    const chainName: ChainName =
      opts.chain === 'fast' ? 'fast' : opts.chain === 'vision' ? 'vision' : 'primary';
    if (!this.enabled) {
      this.log({ kind: 'ask', chain: chainName, model: null, tried: [], ok: false, latencyMs: 0, status: null, via: 'none', reason: 'not configured' });
      throw new LlmUnavailable('not-configured', ['LITELLM_API_KEY is empty']);
    }

    // A vision question carries the isometric crop of the map itself: the image
    // is part of the question, so it is part of what identifies the answer.
    const asked = opts.images?.length ? withImages(messages, opts.images) : messages;

    // An answer already in hand costs nothing: it is not a model request, so it
    // does not spend the budget and it is not stopped by an open breaker.
    const key = JSON.stringify([chainName, this.config.maxTokens, opts.json ?? false, asked]);
    // A retry that excludes a model is a retry *because the first answer could
    // not be used*: serving the same answer out of the cache would ask the same
    // model to be somebody else. The cache is read and written only when the
    // question is being asked of the whole chain.
    const hit = opts.avoid?.length ? undefined : this.cache.get(key);
    if (hit) {
      this.cacheHits++;
      this.log({ kind: 'ask', chain: chainName, model: hit.model, tried: [hit.model], ok: true, latencyMs: 0, status: null, via: 'cache', reason: null });
      return { content: hit.content, model: hit.model, latencyMs: 0, via: 'cache', tried: [hit.model] };
    }

    const now = this.now();
    this.window = this.window.filter((t) => now - t < BUDGET_WINDOW_MS);
    // The window has a reserved part. A deliberation may spend what the chat
    // does not need; it may never spend what the chat needs, because the band's
    // will asks all day and a person asks once and then looks at the screen.
    // A window of two requests cannot be divided: the reserve exists so that a
    // *busy* minute still has room for a person, and a tiny budget is already
    // all room.
    const reserve = this.config.budgetPerMinute < 6
      ? 0
      : this.policy.fastReserve > 0
        ? this.policy.fastReserve
        : Math.round(this.config.budgetPerMinute * FAST_RESERVE_SHARE);
    const cap = chainName === 'fast'
      ? this.config.budgetPerMinute
      : Math.max(1, this.config.budgetPerMinute - reserve);
    if (this.window.length >= cap) {
      this.log({ kind: 'ask', chain: chainName, model: null, tried: [], ok: false, latencyMs: 0, status: null, via: 'none', reason: 'budget' });
      throw new LlmUnavailable('budget', [
        `${this.window.length} requests in the last minute, cap ${cap} for the ${chainName} chain`
        + (chainName === 'fast' ? '' : ` (${reserve} reserved for the fast chain)`),
      ]);
    }

    if (this.breakerState === 'open') {
      if (now < this.breakerUntil) {
        this.log({ kind: 'ask', chain: chainName, model: null, tried: [], ok: false, latencyMs: 0, status: null, via: 'none', reason: 'breaker open' });
        throw new LlmUnavailable('breaker', ['the gateway answered nothing, resting until ' + this.breakerUntil]);
      }
      this.breakerState = 'half';
    }

    const reasons: string[] = [];
    const tried: string[] = [];
    const used = new Set<string>();
    // The chain this request generates: surfaces expanded against the gateway's
    // catalogue, ordered by evidence, and no id attempted twice.
    const groups = await this.resolveChain(chainName);
    /**
     * How the question walks the chain: **one round, one id of every group**.
     *
     * Three ways of starving the cheap fallback were measured on this
     * deployment, and all three ended the same way — `synthetic/syn:small:text`,
     * the model that always answers, never asked, while the chat line fell back
     * to a reflex:
     *
     *   - **the depth**: the walk spent every draw of the question inside the
     *     first group before the groups behind it were ever opened;
     *   - **the clock**: a slow or truncated id at the head spent the deadline
     *     the models behind it never saw;
     *   - **the lottery**: a surface is many ids of which few can answer a chat
     *     line (measured here: `groq/*` is eleven ids and four of them answer
     *     only 400/413, `ollama-cloud/*` is twenty-five ids with no credit), so
     *     two draws inside one surface almost never find a working model.
     *
     * The walk is therefore **breadth first**: the first round asks one id from
     * every group — the head of the chain, the cheap fallback, the surface
     * behind gpt4free — and only the second round asks a second id from each.
     * The fallback is asked by the second attempt of the question whatever the
     * head does, while a head that answers still answers first, so the order the
     * operator wrote is respected and only its *depth* is changed. The clock of
     * the question is divided between the attempts of the round, so no single id
     * can spend it alone, and the last group of a round is handed what is left —
     * it is the model the operator pays for precisely because it answers.
     */
    const budgetMs = opts.deadlineMs ?? this.policy.deadlineMs;
    const deadline = this.now() + budgetMs;
    const queues = groups.map((group) => this.ordered(group));
    const cursor = queues.map(() => 0);
    // The next id of one group that is worth a request, or nothing when the
    // group has none left. An id the caller asked to avoid, a benched model and
    // an id that cannot serve a chat completion are spent, not skipped: the
    // group never offers them again in this question.
    const nextIn = (index: number): LlmModel | null => {
      const queue = queues[index];
      while (cursor[index] < queue.length) {
        const model = queue[cursor[index]++];
        if (used.has(model.id)) continue;
        used.add(model.id);
        if (opts.avoid?.includes(model.id)) continue;
        if (!this.usable(model.id)) continue;
        if (this.unfitReason(model.id)) continue;
        return model;
      }
      return null;
    };
    let attempts = 0;
    let stopped: 'deadline' | 'ceiling' | null = null;
    rounds:
    while (attempts < this.policy.attemptsPerAsk) {
      let served = 0;
      for (let index = 0; index < queues.length; index++) {
        if (attempts >= this.policy.attemptsPerAsk) {
          stopped = 'ceiling';
          break rounds;
        }
        if (attempts > 0 && this.now() >= deadline) {
          stopped = 'deadline';
          break rounds;
        }
        const model = nextIn(index);
        if (!model) continue;
        served++;
        // What this attempt may spend: its share of the clock still ahead,
        // divided between itself and the groups that come after it in this
        // round. A hanging model is cut at its share and the round goes on.
        const shareMs = Math.max(
          ATTEMPT_FLOOR_MS,
          Math.floor((deadline - this.now()) / Math.max(1, queues.length - index)),
        );
        const attemptEnd = Math.min(deadline, this.now() + shareMs);
        attempts++;
        tried.push(model.id);
        try {
          const out = await this.askModel(model, asked, { ...opts, deadlineAt: attemptEnd });
          this.window.push(this.now());
          this.calls++;
          this.ok++;
          this.lastModel = model.id;
          this.recordSuccess(model.id);
          this.closeBreaker();
          if (!opts.avoid?.length) this.remember(key, out.content, model.id);
          this.log({ kind: 'ask', chain: chainName, model: model.id, tried, ok: true, latencyMs: out.latencyMs, status: 200, via: 'network', reason: null });
          return { content: out.content, model: model.id, latencyMs: out.latencyMs, via: 'network', tried };
        } catch (err) {
          const reason = err instanceof Error ? err.message : String(err);
          const status = (err as { status?: number } | null)?.status ?? null;
          reasons.push(`${model.id}: ${reason}`);
          this.lastError = reason;
          // A request that never reached a model — the id answered "I do not
          // serve chat completions" — spent nothing at the provider, so it must
          // not spend the minute's window. Measured: a walk over four such ids
          // filled the window to "21 requests, cap 20" and the next chat line was
          // refused **without a single request being made**, which is the one
          // silence a player cannot be told apart from a broken chain.
          if (!UNFIT_STATUSES.has(status ?? 0)) this.window.push(this.now());
          this.calls++;
          this.failed++;
          this.noteProviderRefusal(model.id, status);
          this.noteUnfit(model.id, status);
          this.log({
            kind: 'ask', chain: chainName, model: model.id, tried: [...tried], ok: false, latencyMs: 0,
            status, via: 'none', reason: reason.slice(0, 240),
          });
        }
      }
      // A round that found nothing to ask means every group is spent: the
      // remaining attempts could only repeat ids already used.
      if (served === 0) break;
    }
    // The breaker counts *questions the chain could not answer*, not attempts:
    // one unreachable gateway is one outage, however many models it held.
    this.noteBreakerFailure();
    // Four different silences, four different codes: a chain with no model at
    // all, a chain whose models are all serving a sentence, a question that ran
    // out of time, and a chain whose models were asked and refused. An operator
    // who reads "no model in the chain" while six models are benched will look
    // in the wrong place.
    const candidates = groups.reduce((n, group) => n + group.length, 0);
    // An id that cannot serve a chat completion is neither a candidate nor a
    // benched model: it is an id that should never have been in a text chain.
    const unfit = groups.reduce((n, group) => n + group.filter((m) => this.unfitReason(m.id)).length, 0);
    const benched = candidates - tried.length - unfit;
    const code: LlmErrorCode = candidates === 0 && tried.length === 0
      ? 'no-models'
      : tried.length === 0
        ? 'all-benched'
        : stopped === 'deadline'
          ? 'deadline'
          : 'no-answer';
    const silence = code === 'no-models'
      ? 'the chain has no model to ask: check the surfaces against the gateway catalogue'
      : code === 'all-benched'
        ? `every model in the chain is benched (${benched} of ${candidates}`
          + `${unfit ? `, and ${unfit} cannot serve a chat completion at all` : ''})`
        : code === 'deadline'
          ? `no answer within ${(opts.deadlineMs ?? this.policy.deadlineMs) / 1000} s: ${tried.length} models asked`
          : 'no model answered';
    this.log({ kind: 'ask', chain: chainName, model: null, tried, ok: false, latencyMs: 0, status: null, via: 'none', reason: reasons.join('; ').slice(0, 400) || silence });
    throw new LlmUnavailable(code, reasons.length ? reasons : [silence], tried);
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
   * The chain this deployment would generate for one name, expanded against the
   * gateway's catalogue — the same list a request walks. It exists so the panel
   * and the diagnostic script can show *what would actually be asked* instead of
   * the fifteen characters of `groq/*` that stand for eleven ids.
   */
  async expandedChain(name: ChainName): Promise<string[][]> {
    const groups = await this.resolveChain(name);
    return groups.map((group) => group.map((model) => model.id));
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
      // A probe asks the way a request asks — same retry, same room given to a
      // model cut off mid-thought — so that "does this model answer?" means what
      // it says. Asking once and without growing reported every reasoning model
      // as dead at the token limits this world uses.
      const probed = await this.askModel(model, opts.images?.length ? withImages(asked, opts.images) : asked, {
        json: true,
        maxTokens: opts.maxTokens ?? this.config.maxTokens,
        deadlineAt: started + this.config.timeoutMs * 2,
      });
      const answer = probed.content;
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

  /**
   * The order in which one group is asked.
   *
   * Not a lottery. A model that has answered before is worth more than one
   * nobody has ever heard from, and both are worth more than one that failed —
   * so the group is sorted into three tiers and each tier is shuffled, which
   * keeps a chain of two good models from depending on one of them. Inside a
   * tier the models of *different providers* are interleaved, because a provider
   * that refuses everybody (402, no credit) must not be able to take the first
   * two draws of a group: on this deployment that is exactly how a question met
   * a speech model and an unpaid account while a healthy model waited.
   */
  private ordered(group: LlmModel[]): LlmModel[] {
    const tiers: LlmModel[][] = [[], [], []];
    for (const model of group) {
      const health = this.health.get(model.id);
      // A model that answers but plays the wrong role is demoted like a model
      // that fails: the chain is ordered by what the world measured, not by the
      // order an operator typed once. Two refusals and nothing kept is enough.
      const wrongRole = !!health && health.refused >= 2 && health.refused > health.kept;
      const tier = wrongRole
        ? 2
        : health && health.successes > 0 && health.failures === 0
          ? 0
          : !health || (health.failures === 0 && health.strikes === 0)
            ? 1
            : 2;
      tiers[tier].push(model);
    }
    return tiers.flatMap((tier) => this.interleave(this.shuffled(tier)));
  }

  /** One model of each surface, then one more of each, until the list is spent. */
  private interleave(models: LlmModel[]): LlmModel[] {
    if (models.length < 2) return models;
    const buckets = new Map<string, LlmModel[]>();
    for (const model of models) {
      const key = this.surfaceOfModel(model.id) ?? model.id;
      const list = buckets.get(key) ?? [];
      list.push(model);
      buckets.set(key, list);
    }
    if (buckets.size === 1) return models;
    const lists = [...buckets.values()];
    const out: LlmModel[] = [];
    for (let i = 0; out.length < models.length; i++) {
      for (const list of lists) if (list[i]) out.push(list[i]);
    }
    return out;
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

  /**
   * Has this id said it cannot serve a chat completion, recently enough that it
   * is not worth asking again? The record is not a sentence with a fixed end:
   * an id that keeps refusing is rested for longer, up to a day.
   */
  private unfitReason(id: string): string | null {
    const entry = this.unfit.get(id);
    if (!entry || entry.until <= this.now()) return null;
    return entry.reason;
  }

  /**
   * Record a refusal that says *this id does not hold this role*: a speech model
   * answering 400 to a chat completion, a prompt-guard classifier answering 413,
   * an id the gateway does not serve (404). It is kept apart from the blacklist
   * because the two facts are different — one is "the model is sick today", the
   * other is "this model cannot do this" — and a chain that confuses them keeps
   * drawing the wrong ids every time a short sentence expires.
   */
  private noteUnfit(id: string, status: number | null): void {
    if (status == null || !UNFIT_STATUSES.has(status)) return;
    const entry = this.unfit.get(id) ?? { until: 0, reason: '', strikes: 0 };
    entry.strikes = Math.min(BLACKLIST_MAX_STRIKES, entry.strikes + 1);
    const span = Math.min(this.policy.unfitMaxMs, this.policy.unfitBaseMs * 2 ** (entry.strikes - 1));
    entry.reason = `HTTP ${status}`;
    entry.until = this.now() + span;
    this.unfit.set(id, entry);
  }

  private freshHealth(): ModelHealth {
    return {
      failures: 0, successes: 0, refused: 0, kept: 0,
      blacklistedUntil: 0, ttlMs: 0, strikes: 0, lastFailureAt: 0, reason: '',
    };
  }

  private recordSuccess(id: string): void {
    const now = this.now();
    const health = this.health.get(id) || this.freshHealth();
    health.failures = 0;
    health.successes++;
    // An id that answered is an id that can answer: the "cannot serve a chat
    // completion" record is a measurement, and it is wiped by the opposite one.
    this.unfit.delete(id);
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

  private async askModel(
    model: LlmModel,
    messages: ChatMessage[],
    opts: { json?: boolean; maxTokens?: number; deadlineAt?: number },
  ): Promise<{ content: string; latencyMs: number }> {
    let lastError: Error | null = null;
    const asked = opts.maxTokens ?? this.config.maxTokens;
    let tokens = asked;
    // Two attempts per model, as specified — plus one *grow* that is not a
    // retry at all: a model cut off in the middle of its thinking did not fail,
    // the request was too small, and asking it again with room to think is the
    // first attempt done properly. A truncation never costs a model its place.
    let failures = 0;
    let grown = false;
    while (true) {
      // A retry is not owed to a question that has already run out of time: the
      // model behind it deserves the next question instead.
      if (failures > 0 && this.now() >= (opts.deadlineAt ?? Infinity)) break;
      const started = this.now();
      // One attempt may never outlive the deadline of the whole question: a
      // model that hangs for the configured minute would otherwise spend a
      // chat's entire twenty seconds on its own, and the models behind it would
      // never be asked. The floor keeps a nearly-expired question from sending
      // a request that cannot possibly be answered.
      const timeoutMs = Math.min(
        this.config.timeoutMs,
        Math.max(ATTEMPT_FLOOR_MS, (opts.deadlineAt ?? Infinity) - this.now()),
      );
      try {
        const content = await this.once(model, messages, { ...opts, maxTokens: tokens, timeoutMs });
        return { content, latencyMs: this.now() - started };
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        if (!grown && (err as { truncation?: boolean } | null)?.truncation === true) {
          // Twice the room needs roughly twice the time. A question whose share
          // of the clock is nearly spent must not send that retry: it would be
          // aborted at the floor, charged to a healthy model, and the walk would
          // lose a turn it could have given to the next group.
          if ((opts.deadlineAt ?? Infinity) - this.now() < this.policy.growMinMs) break;
          grown = true;
          tokens = Math.max(this.policy.reasoningFloor, asked * 2);
          continue;
        }
        // Every other attempt is a failure of that model, and two in a row are
        // a blacklist. A request the model will answer the same way again (a
        // 4xx, a 429) is not retried: it would only spend the budget.
        this.recordFailure(model.id, lastError);
        if ((err as { noRetry?: boolean } | null)?.noRetry) break;
        failures++;
        if (failures >= 2) break;
      }
    }
    throw lastError || new Error('no answer');
  }

  private async once(
    model: LlmModel,
    messages: ChatMessage[],
    opts: { json?: boolean; maxTokens?: number; timeoutMs?: number },
  ): Promise<string> {
    const controller = new AbortController();
    const timeoutMs = opts.timeoutMs ?? this.config.timeoutMs;
    const timer = setTimeout(() => controller.abort(), timeoutMs);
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
      const payload = await res.json() as {
        choices?: { message?: { content?: unknown; reasoning_content?: unknown; reasoning?: unknown }; finish_reason?: unknown }[];
      };
      const choice = payload?.choices?.[0];
      const finish = typeof choice?.finish_reason === 'string' ? choice.finish_reason : null;
      // Where a model puts its answer, and where it puts its thinking. A
      // reasoning model writes the second first; with a token budget that only
      // pays for the answer it stops in the middle of the thinking and returns
      // an **empty** content. Reading only `content` therefore declared healthy
      // reasoning models "empty" and benched them, one chat line at a time.
      const contentText = firstText(choice?.message?.content);
      const reasoningText = firstText(choice?.message?.reasoning_content, choice?.message?.reasoning);
      // A *cut-off* thought is not an answer — the model was still thinking when
      // the room ran out — so `reasoning_content` is only read as the answer
      // when the model actually stopped.
      const text = contentText || (finish === 'length' ? '' : reasoningText);
      if (!text) {
        if (finish === 'length') {
          // Cut off before it said anything: the answer did not fit. The model
          // is fine, the request was too small — retried with room to think.
          throw Object.assign(new Error('truncated before answering'), { fault: false, noRetry: true, truncation: true });
        }
        // An empty answer that is not a truncation is not an answer: it is the
        // model failing, and it is attributable (the chain must move on).
        throw Object.assign(new Error('empty answer'), { fault: true, noRetry: true });
      }
      return text;
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        throw Object.assign(new Error(`timeout after ${timeoutMs} ms`), { fault: true });
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }
}

/**
 * The first non-empty text among the places an OpenAI-compatible answer may put
 * it: `content` for every model, `reasoning_content`/`reasoning` for the ones
 * that think first, and content parts for the gateways that answer with an array.
 */
function firstText(...values: unknown[]): string {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value;
    if (Array.isArray(value)) {
      const joined = value
        .map((part) => (part && typeof part === 'object' && typeof (part as { text?: unknown }).text === 'string'
          ? (part as { text: string }).text
          : ''))
        .join('');
      if (joined.trim()) return joined;
    }
  }
  return '';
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
