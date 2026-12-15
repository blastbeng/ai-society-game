/**
 * The single exit point to the models: everything in the game that needs a
 * language model talks to an OpenAI-compatible gateway through this
 * configuration, and nothing else in the tree names a provider or a model.
 *
 * A chain is a list of **groups**; inside a group the order is shuffled on every
 * request, and the groups are tried in the order they are written. That is the
 * shape the constitution asks for: interchangeable primaries first, the cheap
 * fallbacks next, and a small deterministic model last.
 *
 *   LLM_CHAIN='groq/qwen/qwen3.8-27b|openrouter/free,gpt4free/qwen-3.8-27b,synthetic/syn:small:text'
 *
 * Two chains exist because two questions exist. `chain` (the world, the bodies,
 * the deliberations) may take seconds; `fastChain` is the one-to-one chat and
 * puts the small model before the slow free providers.
 *
 * A group entry that still carries a `*` names a *provider surface* — every
 * model that provider serves (`groq/*`, `ollama-cloud/*`). A surface is not a
 * model id and is never sent to the gateway as one: the client asks the
 * gateway's own catalogue which ids live behind the surface, keeps the ones
 * that are chat-capable (and, for the vision chain, the ones the gateway
 * declares vision-capable), and tries them in a randomized order on every
 * request. A model that fails is blacklisted by its own id — never by the
 * surface — so one sick model does not take its provider down with it.
 */

export interface LlmModel {
  /** Model id exactly as the gateway knows it, or `surface/*`. */
  id: string;
  /**
   * Set when `id` is a provider surface: the prefix that `/models` ids are
   * matched against. Never a model the client sends.
   */
  surface?: string;
  /** Overrides the client-wide base URL for this model. */
  baseUrl?: string;
  /**
   * The key this model's endpoint takes.
   *
   * A key belongs to the endpoint it was written for, and this field follows
   * that rule: `undefined` means "ask the endpoint" — the gateway's own key when
   * the endpoint *is* the gateway, nothing at all when it is somebody else's
   * host. `''` means **send no Authorization header**, which is how a local
   * OpenAI-compatible server is addressed. The gateway's key is never sent to a
   * host that is not the gateway: it is a secret of this deployment, and a
   * provider added to the panel has no business receiving it.
   */
  apiKey?: string;
}

export interface LlmConfig {
  baseUrl: string;
  apiKey: string;
  timeoutMs: number;
  /** Model requests allowed per real minute. A budget of the *engine*, never of the world. */
  budgetPerMinute: number;
  maxTokens: number;
  /** Groups tried in order; within a group the order is shuffled per request. */
  chain: LlmModel[][];
  /** The cheap chain of the one-to-one chat, tried in the same way. */
  fastChain: LlmModel[][];
  /** The chain of a question that carries an image, tried in the same way. */
  visionChain: LlmModel[][];
  /** The raw specs, kept so the admin can edit what was actually parsed. */
  chainSpec: string;
  fastChainSpec: string;
  visionChainSpec: string;
  /** Extra request headers. The cache policy of each call is added on top. */
  headers: Record<string, string>;
  /** Ask for a JSON object; dropped for the process if a model rejects the field. */
  jsonMode: boolean;
}

/** What the deployment writes, and what the master admin edits. */
export interface LlmOverrides {
  baseUrl: string;
  timeoutMs: number;
  budgetPerMinute: number;
  maxTokens: number;
  jsonMode: boolean;
  chain: string;
  fastChain: string;
  visionChain: string;
  headers: Record<string, string>;
  /** Per-model endpoints; keys are kept out of this shape and persisted apart. */
  models: Record<string, { baseUrl?: string }>;
}

/**
 * Caching is worth having, and it has to be aimed at the right question.
 *
 * A cache answers *a question that has already been asked*. That is exactly what
 * a world wants for a **fact** — the catalogue of models, a health probe, a fixed
 * handbook line — and exactly what it must never do for an **act**: an utterance,
 * a decision, a name being invented. An act is a different act every time it is
 * made, even when the words come out the same, and answering the second one with
 * the first one's sentence is what "the NPC always says the same thing" looked
 * like on screen.
 *
 * The gateway caches both exactly and *semantically*, so its cache can answer a
 * question that was never asked (`"name an animal"` and `"which animal would you
 * name?"` are one entry). Measured against the deployed gateway on 2026-11-20:
 * `Cache-Control: cache` prices a repeat of any wording at 120–280 ms against
 * 1 200–1 800 ms for the model, and the match is semantic — a paraphrase of an
 * already-answered question hit as well. A custom `x-litellm-cache-key` does
 * **not** namespace either the exact or the semantic cache there (a never-seen
 * key hit anyway), so the only per-request lever is on/off, and pretending
 * otherwise would be security theatre in a header.
 *
 * Hence two policies, chosen by the caller and never by a global default:
 * - `fresh` — `no-cache, no-store`: do not read an answer for this, do not keep
 *   one. Every act of the world uses this. Writing is refused too, because an
 *   act's sentence left in the cache is bait for the next semantically similar
 *   act of somebody else.
 * - `reuse` — `cache`: the same words legitimately mean the same answer, so the
 *   gateway may serve it. Facts only.
 *
 * `fresh` is the default because a new call site is far more likely to be an act
 * than a fact, and a wrong default there breaks the world silently.
 *
 * The provider's cache configuration is not ours to change, and is untouched:
 * this is the client deciding, per question, whether a memory of an answer is an
 * answer.
 */
export const CACHE_HEADERS: Readonly<Record<'reuse' | 'fresh', Record<string, string>>> = Object.freeze({
  reuse: Object.freeze({ 'Cache-Control': 'cache' }),
  fresh: Object.freeze({ 'Cache-Control': 'no-cache, no-store' }),
});

/** Which of the two policies a request asks for. See `CACHE_HEADERS`. */
export type CachePolicy = 'reuse' | 'fresh';

/** An endpoint is its address without the trailing slashes: one spelling per host. */
export function normalizeBase(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

/** Where a request's key comes from: the model, the gateway, or nowhere. */
export type KeySource = 'own' | 'gateway' | 'none';

/**
 * The one place that decides which secret a request carries.
 *
 * The gateway's key is a secret of *this deployment*: it is sent to the
 * gateway's own address and to no other host. A model pointed at somebody
 * else's OpenAI-compatible endpoint therefore carries its own key or none — the
 * previous rule (`model.apiKey ?? config.apiKey`) sent the gateway's key to any
 * provider an admin added without one, which is exactly the leak this function
 * exists to prevent. An explicit `''` is honoured literally: the endpoint is
 * called without an `Authorization` header at all.
 */
export function resolveApiKey(
  model: Pick<LlmModel, 'baseUrl' | 'apiKey'>,
  config: Pick<LlmConfig, 'baseUrl' | 'apiKey'>,
): { key: string; source: KeySource } {
  if (model.apiKey !== undefined) {
    return model.apiKey ? { key: model.apiKey, source: 'own' } : { key: '', source: 'none' };
  }
  if (normalizeBase(model.baseUrl ?? config.baseUrl) !== normalizeBase(config.baseUrl)) {
    return { key: '', source: 'none' };
  }
  return config.apiKey ? { key: config.apiKey, source: 'gateway' } : { key: '', source: 'none' };
}

/**
 * The documented default chain — the constitution's, verbatim. Overridable in
 * full by `LLM_CHAIN`.
 *
 * **One provider per group, in this order**: `openrouter/free`, then
 * `ollama-cloud/*`, then `groq/*`, then `gemini/*`, and `synthetic` as the last
 * word. The groups are the providers, and what a group holds is tried before
 * the next provider is reached: the `*` is not a single model but *every model
 * behind that surface*, read from the gateway's own catalogue at request time —
 * so a model a provider retires cannot linger here as a dead id, and a model it
 * adds is usable without a deployment.
 *
 * Inside a group the order is evidence, not typing (`ordered`/`shuffled` in the
 * client): the models that answered most are asked first, the ones that have
 * never answered are asked last or not at all, and a model that refuses is
 * benched with a TTL that grows with its failures. The order the operator wrote
 * decides *who is asked before whom*, never *which model of a provider speaks*.
 *
 * `syn:small:text` is the deterministic-shaped last resort: small, cheap,
 * always present, and its job is to answer rather than to be clever.
 */
export const DEFAULT_CHAIN =
  'openrouter/free,ollama-cloud/*,groq/*,gemini/*,synthetic/syn:small:text|synthetic/syn:small:vision';

/**
 * The documented default fast chain: the same providers in the same order, and
 * the same last word — a one-to-one line of dialogue is waited for by a human
 * eye, so the chain ends at the small text model rather than at a surface that
 * answers slowly. If everything fails the caller's deterministic line speaks.
 */
export const DEFAULT_FAST_CHAIN =
  'openrouter/free,ollama-cloud/*,groq/*,gemini/*,synthetic/syn:small:text';

/**
 * The documented default vision chain. A question that carries an image can
 * only be asked of a model the gateway declares vision-capable, so the same
 * surfaces are kept but filtered by that capability, and `syn:small:vision` is
 * the guaranteed fallback. If every model fails there is no answer at all and
 * the caller's deterministic rule speaks instead — never a screenshot taken
 * outside the isometric world.
 */
export const DEFAULT_VISION_CHAIN =
  'openrouter/free,ollama-cloud/*,groq/*,gemini/*,synthetic/syn:small:vision';

function num(value: string | number | undefined, fallback: number, min: number, max: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

/**
 * Per-model endpoints and keys, for the day a model does not live behind the
 * same gateway as its neighbours: `LLM_MODEL_CONFIG='{"id":{"baseUrl":…,"apiKey":…}}'`.
 */
function modelOverrides(env: NodeJS.ProcessEnv): Record<string, { baseUrl?: string; apiKey?: string }> {
  const raw = env.LLM_MODEL_CONFIG;
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, { baseUrl?: string; apiKey?: string }>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * Parse a chain spec. A `surface/*` entry is kept as a surface, not as a model:
 * the client expands it from the gateway's catalogue at request time. Nothing is
 * silently dropped — a chain that asks for something the catalogue cannot
 * answer is visible in the metrics, not missing from them.
 */
export function parseChain(
  spec: string,
  overrides: Record<string, { baseUrl?: string; apiKey?: string }> = {},
): LlmModel[][] {
  return parseChainDetailed(spec, overrides).groups;
}

/** `groq/*` → `groq`; `openrouter/free` → null (a model id may contain a slash). */
export function surfaceOf(id: string): string | null {
  if (!id.endsWith('/*')) return null;
  const prefix = id.slice(0, -2);
  if (!prefix || prefix.includes('*') || /\s/.test(prefix)) return null;
  return prefix;
}

export function parseChainDetailed(
  spec: string,
  overrides: Record<string, { baseUrl?: string; apiKey?: string }> = {},
): { groups: LlmModel[][]; surfaces: string[] } {
  const groups: LlmModel[][] = [];
  const surfaces: string[] = [];
  for (const group of spec.split(',')) {
    const models: LlmModel[] = [];
    for (const raw of group.split('|')) {
      const id = raw.trim();
      if (!id) continue;
      const surface = surfaceOf(id);
      if (surface) {
        if (!surfaces.includes(surface)) surfaces.push(surface);
        // A per-model endpoint makes no sense for a surface: its ids are named
        // by the catalogue, so the override map is consulted after expansion.
        models.push({ id, surface });
        continue;
      }
      models.push({ id, ...(overrides[id] || {}) });
    }
    if (models.length) groups.push(models);
  }
  return { groups, surfaces };
}

/**
 * Strict parser for the admin panel: a typo must be refused where it is typed,
 * not silently swallowed into a shorter chain. `provider/*` is accepted — it is
 * the documented way to say "every model of that provider" — but nothing else
 * with a `*` in it is.
 */
export function validateChain(spec: string): { ok: true } | { ok: false; error: string } {
  const groups = spec.split(',');
  if (!spec.trim()) return { ok: false, error: 'empty chain' };
  let total = 0;
  for (const [index, group] of groups.entries()) {
    const ids = group.split('|').map((s) => s.trim()).filter(Boolean);
    if (!ids.length) return { ok: false, error: `group ${index + 1} is empty` };
    for (const id of ids) {
      if (/\s/.test(id)) return { ok: false, error: `model "${id}" contains whitespace` };
      if (id.includes('*') && !surfaceOf(id)) {
        return { ok: false, error: `"${id}" is not a provider surface; write it as "provider/*"` };
      }
      total++;
    }
  }
  if (!total) return { ok: false, error: 'no model in the chain' };
  return { ok: true };
}

function headerOverrides(env: NodeJS.ProcessEnv): Record<string, string> {
  const raw = env.LLM_HEADERS;
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const [key, value] of Object.entries(parsed || {})) {
      if (typeof value === 'string' && key.trim()) out[key.trim()] = value;
    }
    return out;
  } catch {
    return {};
  }
}

/**
 * The headers of a request: the configurable ones, then the cache decision of
 * the caller, so the policy always wins whatever an operator typed in a
 * differently-cased variant of the same name — a deployment cannot accidentally
 * hand a conversation the cache by adding `Cache-Control` to `LLM_HEADERS`.
 */
export function headersFor(
  extra: Record<string, string> = {},
  cache: CachePolicy = 'fresh',
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(extra)) {
    if (!key.trim()) continue;
    if (key.toLowerCase() === 'cache-control') continue;
    out[key] = value;
  }
  for (const [key, value] of Object.entries(CACHE_HEADERS[cache])) out[key] = value;
  return out;
}

export function loadLlmConfig(env: NodeJS.ProcessEnv = process.env): LlmConfig {
  const overrides = modelOverrides(env);
  const chainSpec = env.LLM_CHAIN || DEFAULT_CHAIN;
  const fastChainSpec = env.LLM_CHAIN_FAST || DEFAULT_FAST_CHAIN;
  const visionChainSpec = env.LLM_CHAIN_VISION || DEFAULT_VISION_CHAIN;
  const primary = parseChainDetailed(chainSpec, overrides);
  const fast = parseChainDetailed(fastChainSpec, overrides);
  const vision = parseChainDetailed(visionChainSpec, overrides);
  return {
    // The default is loopback: a gateway listening beside the server answers
    // there, and every real deployment names its own in `LITELLM_BASE_URL`
    // (a published port on the host, never a container alias and never a
    // hostname that resolves on one machine only — such a name answered nothing
    // and every request was a network error no blacklist could learn from).
    baseUrl: (env.LITELLM_BASE_URL || 'http://127.0.0.1:4000/v1').replace(/\/+$/, ''),
    apiKey: env.LITELLM_API_KEY || '',
    timeoutMs: num(env.LLM_TIMEOUT_MS, 30_000, 500, 120_000),
    budgetPerMinute: num(env.LLM_BUDGET_PER_MINUTE, 12, 1, 600),
    maxTokens: num(env.LLM_MAX_TOKENS, 700, 32, 4_096),
    chain: primary.groups,
    fastChain: fast.groups,
    visionChain: vision.groups,
    chainSpec,
    fastChainSpec,
    visionChainSpec,
    headers: headerOverrides(env),
    jsonMode: env.LLM_JSON_MODE !== '0',
  };
}

/**
 * Build the effective configuration from the deployment defaults, the overrides
 * an admin saved, and the secrets that belong with them. Kept pure so the merge
 * can be tested without a server.
 */
export function composeLlmConfig(
  overrides: LlmOverrides,
  apiKey: string,
  modelKeys: Record<string, string> = {},
  endpointKeys: Record<string, string> = {},
): LlmConfig {
  const modelConfig: Record<string, { baseUrl?: string; apiKey?: string }> = {};
  for (const [id, model] of Object.entries(overrides.models || {})) {
    // A key belongs to the endpoint it was written for. A key saved on one model
    // id wins (that is how `.env`'s `LLM_MODEL_CONFIG` speaks), then the key of
    // the endpoint the row points at, and an empty string is a real answer —
    // "this host is called without a key" — not a missing one.
    const own = Object.prototype.hasOwnProperty.call(modelKeys, id);
    const base = model.baseUrl ? normalizeBase(model.baseUrl) : '';
    const byEndpoint = base && Object.prototype.hasOwnProperty.call(endpointKeys, base)
      ? endpointKeys[base]
      : undefined;
    const key = own ? modelKeys[id] : byEndpoint;
    modelConfig[id] = {
      ...(model.baseUrl ? { baseUrl: model.baseUrl } : {}),
      ...(key !== undefined ? { apiKey: key } : {}),
    };
  }
  const primary = parseChainDetailed(overrides.chain, modelConfig);
  const fast = parseChainDetailed(overrides.fastChain, modelConfig);
  const vision = parseChainDetailed(overrides.visionChain || DEFAULT_VISION_CHAIN, modelConfig);
  return {
    baseUrl: (overrides.baseUrl || 'http://127.0.0.1:4000/v1').replace(/\/+$/, ''),
    apiKey,
    timeoutMs: num(overrides.timeoutMs, 30_000, 500, 120_000),
    budgetPerMinute: num(overrides.budgetPerMinute, 12, 1, 600),
    maxTokens: num(overrides.maxTokens, 700, 32, 4_096),
    chain: primary.groups,
    fastChain: fast.groups,
    visionChain: vision.groups,
    chainSpec: overrides.chain,
    fastChainSpec: overrides.fastChain,
    visionChainSpec: overrides.visionChain || DEFAULT_VISION_CHAIN,
    headers: overrides.headers || {},
    jsonMode: overrides.jsonMode !== false,
  };
}

/** The deployment's own defaults, in the editable shape. */
export function overridesFromEnv(env: NodeJS.ProcessEnv = process.env): LlmOverrides {
  const cfg = loadLlmConfig(env);
  const models: Record<string, { baseUrl?: string }> = {};
  for (const [id, model] of Object.entries(modelOverrides(env))) {
    if (model.baseUrl) models[id] = { baseUrl: model.baseUrl };
  }
  return {
    baseUrl: cfg.baseUrl,
    timeoutMs: cfg.timeoutMs,
    budgetPerMinute: cfg.budgetPerMinute,
    maxTokens: cfg.maxTokens,
    jsonMode: cfg.jsonMode,
    chain: cfg.chainSpec,
    fastChain: cfg.fastChainSpec,
    visionChain: cfg.visionChainSpec,
    headers: cfg.headers,
    models,
  };
}

/** True when a client can be built at all: without a key, the gateway answers 401. */
export function llmConfigured(cfg: LlmConfig): boolean {
  return cfg.apiKey.trim().length > 0 && cfg.chain.length > 0;
}

/** A secret, safe to show to the person allowed to hold it. */
export function maskSecret(value: string | undefined): string {
  if (!value) return '';
  if (value.length <= 8) return '••••';
  return `${value.slice(0, 4)}…${value.slice(-4)}`;
}
