/**
 * The OpenAI-compatible client of the LiteLLM gateway.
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
 *    (30 s), doubling up to 15 min with a little jitter;
 *  - the blacklist is memory: it must never enter the snapshot, because it is a
 *    property of the network and not of the world.
 */

import { loadLlmConfig, llmConfigured, type LlmConfig, type LlmModel } from './config';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface Completion {
  content: string;
  model: string;
  latencyMs: number;
  /** `cache` when an identical request had already been answered in this process. */
  via: 'network' | 'cache';
}

export class LlmUnavailable extends Error {
  constructor(readonly reasons: string[]) {
    super(`llm unavailable: ${reasons.join('; ')}`);
    this.name = 'LlmUnavailable';
  }
}

export interface ModelHealth {
  failures: number;
  successes: number;
  blacklistedUntil: number;
  ttlMs: number;
  reason: string;
}

export interface LlmMetrics {
  enabled: boolean;
  chain: string[][];
  calls: number;
  ok: number;
  failed: number;
  cacheHits: number;
  skippedWildcards: number;
  budgetWindow: number;
  breaker: 'closed' | 'open' | 'half';
  breakerUntil: number;
  lastModel: string | null;
  lastError: string | null;
  models: Record<string, ModelHealth>;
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
const BLACKLIST_MAX_MS = 900_000;
const BLACKLIST_THRESHOLD = 2;
const BREAKER_THRESHOLD = 6;
const BREAKER_BASE_MS = 30_000;
const BREAKER_MAX_MS = 600_000;
const CACHE_MAX = 128;
const BUDGET_WINDOW_MS = 60_000;

/** HTTP statuses that say something about the *model*, not about the network. */
function modelFault(status: number): boolean {
  return status === 400 || status === 404 || status >= 500;
}

export class LlmClient {
  private readonly config: LlmConfig;
  private readonly fetchImpl: typeof fetch;
  private readonly now: () => number;
  private readonly random: () => number;

  private readonly health = new Map<string, ModelHealth>();
  private readonly cache = new Map<string, { content: string; model: string }>();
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
  private skippedWildcards = 0;
  private lastModel: string | null = null;
  private lastError: string | null = null;

  constructor(config: Partial<LlmConfig> = {}, deps: LlmDeps = {}) {
    // The environment is where a deployment puts the key and the chain, so it is
    // what a client built with no arguments must read. `loadLlmConfig({})` would
    // quietly answer "no key" on every host, which is a will that never speaks.
    const base = loadLlmConfig(deps.env ?? process.env);
    this.config = { ...base, ...config };
    this.fetchImpl = deps.fetchImpl || ((...args) => fetch(...args));
    this.now = deps.now || (() => Date.now());
    this.random = deps.random || (() => Math.random());
    this.jsonMode = this.config.jsonMode;
  }

  get enabled(): boolean {
    return llmConfigured(this.config);
  }

  metrics(): LlmMetrics {
    const models: Record<string, ModelHealth> = {};
    for (const [id, h] of this.health) models[id] = { ...h };
    const now = this.now();
    this.window = this.window.filter((t) => now - t < BUDGET_WINDOW_MS);
    return {
      enabled: this.enabled,
      chain: this.config.chain.map((g) => g.map((m) => m.id)),
      calls: this.calls,
      ok: this.ok,
      failed: this.failed,
      cacheHits: this.cacheHits,
      skippedWildcards: this.skippedWildcards,
      budgetWindow: this.window.length,
      breaker: this.breakerState,
      breakerUntil: this.breakerUntil,
      lastModel: this.lastModel,
      lastError: this.lastError,
      models,
    };
  }

  /**
   * Ask the chain for one answer. Throws `LlmUnavailable` when every model is
   * unavailable or refused; it never hangs past `timeoutMs` per attempt and
   * never retries more than once per model.
   */
  async complete(messages: ChatMessage[], opts: { json?: boolean; maxTokens?: number } = {}): Promise<Completion> {
    if (!this.enabled) throw new LlmUnavailable(['not configured: LITELLM_API_KEY is empty']);

    // An answer already in hand costs nothing: it is not a model request, so it
    // does not spend the budget and it is not stopped by an open breaker.
    const key = JSON.stringify([this.config.maxTokens, opts, messages]);
    const hit = this.cache.get(key);
    if (hit) {
      this.cacheHits++;
      return { content: hit.content, model: hit.model, latencyMs: 0, via: 'cache' };
    }

    const now = this.now();
    this.window = this.window.filter((t) => now - t < BUDGET_WINDOW_MS);
    if (this.window.length >= this.config.budgetPerMinute) throw new LlmUnavailable(['budget']);

    if (this.breakerState === 'open') {
      if (now < this.breakerUntil) throw new LlmUnavailable(['breaker open']);
      this.breakerState = 'half';
    }

    const reasons: string[] = [];
    for (const group of this.config.chain) {
      for (const model of this.shuffled(group)) {
        if (!this.usable(model.id)) continue;
        try {
          const out = await this.askModel(model, messages, opts);
          this.window.push(this.now());
          this.calls++;
          this.ok++;
          this.lastModel = model.id;
          this.recordSuccess(model.id);
          this.closeBreaker();
          this.remember(key, out.content, model.id);
          return { content: out.content, model: model.id, latencyMs: out.latencyMs, via: 'network' };
        } catch (err) {
          const reason = err instanceof Error ? err.message : String(err);
          reasons.push(`${model.id}: ${reason}`);
          this.lastError = reason;
          this.window.push(this.now());
          this.calls++;
          this.failed++;
        }
      }
    }
    // The breaker counts *questions the chain could not answer*, not attempts:
    // one unreachable gateway is one outage, however many models it held.
    this.noteBreakerFailure();
    throw new LlmUnavailable(reasons.length ? reasons : ['no model in the chain']);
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

  private recordSuccess(id: string): void {
    const health = this.health.get(id) || { failures: 0, successes: 0, blacklistedUntil: 0, ttlMs: 0, reason: '' };
    health.failures = 0;
    health.successes++;
    if (health.successes >= 2) {
      health.blacklistedUntil = 0;
      health.ttlMs = 0;
      health.reason = '';
    }
    this.health.set(id, health);
  }

  private recordFailure(id: string, err: unknown): void {
    const status = (err as { status?: number } | null)?.status;
    // Only a failure the model can be blamed for costs it its place: an HTTP
    // status that names a model, a timeout, an empty body. A refused connection
    // or a 429 is the network's weather, and it is counted for the metrics only.
    const attributable = (err as { fault?: boolean } | null)?.fault === true;
    const health = this.health.get(id) || { failures: 0, successes: 0, blacklistedUntil: 0, ttlMs: 0, reason: '' };
    health.reason = err instanceof Error ? err.message : String(err);
    // A 429 or a network error is the world's weather, not the model's: it is
    // counted for the metrics and it does not cost the model its place.
    if (!attributable) {
      this.health.set(id, health);
      return;
    }
    health.failures++;
    health.successes = 0;
    if (health.failures >= BLACKLIST_THRESHOLD) {
      const base = health.ttlMs ? Math.min(BLACKLIST_MAX_MS, health.ttlMs * 2) : BLACKLIST_BASE_MS;
      health.ttlMs = base;
      // Jitter keeps a band of clients from retrying in lockstep.
      health.blacklistedUntil = this.now() + base + Math.floor(this.random() * base * 0.2);
    }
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
    const key = model.apiKey ?? this.config.apiKey;
    try {
      const body: Record<string, unknown> = {
        model: model.id,
        messages,
        temperature: 0.4,
        max_tokens: opts.maxTokens ?? this.config.maxTokens,
      };
      if (opts.json && this.jsonMode) body.response_format = { type: 'json_object' };
      let res = await this.fetchImpl(`${base}/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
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
          headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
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
