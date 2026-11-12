/**
 * The single exit point to the models: everything in the game that needs a
 * language model talks to the LiteLLM gateway through this configuration, and
 * nothing else in the tree names a provider or a model.
 *
 * A chain is a list of **groups**; inside a group the order is shuffled on every
 * request, and the groups are tried in the order they are written. That is the
 * shape the constitution asks for: three interchangeable primaries first, the
 * cheap fallbacks next, and a small deterministic model last.
 *
 *   LLM_CHAIN='openrouter/free|ollama-cloud/*|groq/*,gpt4free/auto|gpt4free/free,synthetic/syn:small:text'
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
  /** Ask for a JSON object; dropped for the process if a model rejects the field. */
  jsonMode: boolean;
}

/** The documented default chain. Overridable in full by `LLM_CHAIN`. */
export const DEFAULT_CHAIN =
  'openrouter/free|ollama-cloud/*|groq/*,gpt4free/auto|gpt4free/free,synthetic/syn:small:text';

function num(value: string | undefined, fallback: number, min: number, max: number): number {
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

export function parseChain(spec: string, overrides: Record<string, { baseUrl?: string; apiKey?: string }> = {}): LlmModel[][] {
  const groups: LlmModel[][] = [];
  for (const group of spec.split(',')) {
    const models: LlmModel[] = [];
    for (const raw of group.split('|')) {
      const id = raw.trim();
      // A provider surface, not a model id: the deployment supplies real ids.
      if (!id || id.includes('*')) continue;
      models.push({ id, ...(overrides[id] || {}) });
    }
    if (models.length) groups.push(models);
  }
  return groups;
}

export function loadLlmConfig(env: NodeJS.ProcessEnv = process.env): LlmConfig {
  const overrides = modelOverrides(env);
  const chain = parseChain(env.LLM_CHAIN || DEFAULT_CHAIN, overrides);
  return {
    baseUrl: (env.LITELLM_BASE_URL || 'http://127.0.0.1:4000/v1').replace(/\/+$/, ''),
    apiKey: env.LITELLM_API_KEY || '',
    timeoutMs: num(env.LLM_TIMEOUT_MS, 12_000, 500, 120_000),
    budgetPerMinute: num(env.LLM_BUDGET_PER_MINUTE, 12, 1, 600),
    maxTokens: num(env.LLM_MAX_TOKENS, 300, 32, 4_096),
    chain,
    jsonMode: env.LLM_JSON_MODE !== '0',
  };
}

/** True when a client can be built at all: without a key, the gateway answers 401. */
export function llmConfigured(cfg: LlmConfig): boolean {
  return cfg.apiKey.trim().length > 0 && cfg.chain.length > 0;
}
