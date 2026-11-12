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
 * A group entry that still carries a `*` names a *provider surface* (every model
 * that provider exposes), not a model id: this client cannot enumerate them
 * without asking the gateway for its catalogue, so such an entry is a
 * deployment placeholder and is skipped with a metric rather than sent as a
 * nonsense model name. The deployment replaces it with the ids it wants.
 */

export interface LlmModel {
  /** Model id exactly as the gateway knows it. */
  id: string;
  /** Overrides the client-wide base URL for this model. */
  baseUrl?: string;
  /** Overrides the client-wide key for this model. */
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
  /** The raw specs, kept so the admin can edit what was actually parsed. */
  chainSpec: string;
  fastChainSpec: string;
  /** Extra request headers. `Cache-Control: cache` is always added on top. */
  headers: Record<string, string>;
  /** Ask for a JSON object; dropped for the process if a model rejects the field. */
  jsonMode: boolean;
  /** Entries dropped from the specs because they named a provider surface. */
  skippedWildcards: number;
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
  headers: Record<string, string>;
  /** Per-model endpoints; keys are kept out of this shape and persisted apart. */
  models: Record<string, { baseUrl?: string }>;
}

/**
 * LiteLLM turns its own response cache on when the caller asks for it with this
 * header. It is part of the protocol of this deployment, not a preference: every
 * request the game makes must carry it, so it is added *after* the configurable
 * headers and cannot be removed from the admin panel.
 */
export const REQUIRED_HEADERS: Readonly<Record<string, string>> = Object.freeze({
  'Cache-Control': 'cache',
});

/** The documented default chain. Overridable in full by `LLM_CHAIN`. */
/**
 * The documented default chain.
 *
 * Every id here is one that this deployment's `/v1/models` actually answers and
 * that replied inside `LLM_TIMEOUT_MS` when the defaults were last measured
 * (2026-11-12, session 19). The older defaults named `gpt4free/free`, which the
 * gateway does not serve at all, and `gemini/models/gemini-3.5-flash-lite`, which
 * had begun to hang past the timeout: a chain is a claim about what exists, and
 * a claim the catalogue contradicts is a bug, not a preference.
 */
export const DEFAULT_CHAIN =
  'groq/qwen/qwen3.8-27b|openrouter/free,gpt4free/qwen-3.8-27b|gpt4free/gemini-3.5-flash-lite,synthetic/syn:small:text';

/** The documented default fast chain. Overridable in full by `LLM_CHAIN_FAST`. */
export const DEFAULT_FAST_CHAIN =
  'groq/qwen/qwen3.8-27b|openrouter/free,synthetic/syn:small:text,gpt4free/qwen-3.8-27b|gpt4free/gemini-3.5-flash-lite';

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
 * Parse a chain spec. Wildcards are dropped — with the count kept, because a
 * silently shortened chain is a deployment accident that must be visible.
 */
export function parseChain(
  spec: string,
  overrides: Record<string, { baseUrl?: string; apiKey?: string }> = {},
): LlmModel[][] {
  return parseChainDetailed(spec, overrides).groups;
}

export function parseChainDetailed(
  spec: string,
  overrides: Record<string, { baseUrl?: string; apiKey?: string }> = {},
): { groups: LlmModel[][]; skipped: string[] } {
  const groups: LlmModel[][] = [];
  const skipped: string[] = [];
  for (const group of spec.split(',')) {
    const models: LlmModel[] = [];
    for (const raw of group.split('|')) {
      const id = raw.trim();
      if (!id) continue;
      // A provider surface, not a model id: the deployment supplies real ids.
      if (id.includes('*')) {
        skipped.push(id);
        continue;
      }
      models.push({ id, ...(overrides[id] || {}) });
    }
    if (models.length) groups.push(models);
  }
  return { groups, skipped };
}

/**
 * Strict parser for the admin panel: a typo must be refused where it is typed,
 * not silently swallowed into a shorter chain. The environment keeps the lenient
 * parser above, because a deployment may legitimately carry a wildcard.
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
      if (id.includes('*')) return { ok: false, error: `model "${id}" is a provider surface; name a real model id` };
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
 * The headers of a request: the configurable ones first, then the required ones,
 * so `Cache-Control: cache` always wins whatever an operator typed in a
 * differently-cased variant of the same name.
 */
export function headersFor(extra: Record<string, string> = {}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(extra)) {
    if (!key.trim()) continue;
    if (key.toLowerCase() === 'cache-control') continue;
    out[key] = value;
  }
  for (const [key, value] of Object.entries(REQUIRED_HEADERS)) out[key] = value;
  return out;
}

export function loadLlmConfig(env: NodeJS.ProcessEnv = process.env): LlmConfig {
  const overrides = modelOverrides(env);
  const chainSpec = env.LLM_CHAIN || DEFAULT_CHAIN;
  const fastChainSpec = env.LLM_CHAIN_FAST || DEFAULT_FAST_CHAIN;
  const primary = parseChainDetailed(chainSpec, overrides);
  const fast = parseChainDetailed(fastChainSpec, overrides);
  return {
    baseUrl: (env.LITELLM_BASE_URL || 'http://127.0.0.1:4000/v1').replace(/\/+$/, ''),
    apiKey: env.LITELLM_API_KEY || '',
    timeoutMs: num(env.LLM_TIMEOUT_MS, 12_000, 500, 120_000),
    budgetPerMinute: num(env.LLM_BUDGET_PER_MINUTE, 12, 1, 600),
    maxTokens: num(env.LLM_MAX_TOKENS, 700, 32, 4_096),
    chain: primary.groups,
    fastChain: fast.groups,
    chainSpec,
    fastChainSpec,
    headers: headerOverrides(env),
    jsonMode: env.LLM_JSON_MODE !== '0',
    skippedWildcards: primary.skipped.length + fast.skipped.length,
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
): LlmConfig {
  const modelConfig: Record<string, { baseUrl?: string; apiKey?: string }> = {};
  for (const [id, model] of Object.entries(overrides.models || {})) {
    modelConfig[id] = {
      ...(model.baseUrl ? { baseUrl: model.baseUrl } : {}),
      ...(modelKeys[id] ? { apiKey: modelKeys[id] } : {}),
    };
  }
  const primary = parseChainDetailed(overrides.chain, modelConfig);
  const fast = parseChainDetailed(overrides.fastChain, modelConfig);
  return {
    baseUrl: (overrides.baseUrl || 'http://127.0.0.1:4000/v1').replace(/\/+$/, ''),
    apiKey,
    timeoutMs: num(overrides.timeoutMs, 12_000, 500, 120_000),
    budgetPerMinute: num(overrides.budgetPerMinute, 12, 1, 600),
    maxTokens: num(overrides.maxTokens, 700, 32, 4_096),
    chain: primary.groups,
    fastChain: fast.groups,
    chainSpec: overrides.chain,
    fastChainSpec: overrides.fastChain,
    headers: overrides.headers || {},
    jsonMode: overrides.jsonMode !== false,
    skippedWildcards: primary.skipped.length + fast.skipped.length,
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
