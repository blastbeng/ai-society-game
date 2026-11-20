import { createServer, type Server } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { LlmClient, LlmUnavailable, jsonFromText } from '../src/client';
import {
  DEFAULT_CHAIN, DEFAULT_FAST_CHAIN, DEFAULT_VISION_CHAIN,
  composeLlmConfig, loadLlmConfig, parseChain, parseChainDetailed, resolveApiKey, validateChain,
} from '../src/config';

interface Reply {
  status?: number;
  /** The `choices[0].message.content` of a 200. */
  content?: string;
  /**
   * What a *reasoning* model writes first: the thinking, in its own field. A
   * model that runs out of room mid-thought answers an empty `content` and a
   * full `reasoning_content`, which is the shape this deployment met on every
   * reasoning model it had.
   */
  reasoning?: string;
  /** `stop`, or `length` when the answer was cut off by the token budget. */
  finishReason?: string;
  delayMs?: number;
  /** Raw body for a non-200, to exercise a provider's error shape. */
  raw?: unknown;
}

interface Fake {
  url: string;
  counts: Record<string, number>;
  /** The `max_tokens` of every request, in order: the room a model was given. */
  rooms: number[];
  /** The model id of every request, in order: the walk the chain actually took. */
  order: string[];
  close: () => Promise<void>;
  /** Requests that carried `response_format`. */
  jsonRequests: number;
  /** The headers of every request, in order: the cache policy travels with each one. */
  headers: Record<string, string>[];
}

const open: Fake[] = [];

interface GatewayOpts {
  /** The ids `/v1/models` answers. */
  models?: string[];
  /** What `/model/info` declares about capability; absent means "not said". */
  info?: { id: string; mode?: string; supports_vision?: boolean }[];
}

async function gateway(
  route: (model: string, n: number, body: Record<string, unknown>) => Reply,
  opts: GatewayOpts = {},
): Promise<Fake> {
  const counts: Record<string, number> = {};
  const rooms: number[] = [];
  const order: string[] = [];
  const fake: Fake = { url: '', counts, rooms, order, jsonRequests: 0, headers: [], close: async () => undefined };
  const server: Server = createServer((req, res) => {
    fake.headers.push(Object.fromEntries(Object.entries(req.headers).map(([k, v]) => [k, String(v)])));
    if (req.method === 'GET' && (req.url || '').endsWith('/models')) {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ data: (opts.models ?? ['model-a', 'model-b']).map((id) => ({ id })) }));
      return;
    }
    if (req.method === 'GET' && (req.url || '').endsWith('/model/info')) {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({
        data: (opts.info ?? []).map((entry) => ({
          model_name: entry.id,
          model_info: { mode: entry.mode ?? null, supports_vision: entry.supports_vision ?? null },
        })),
      }));
      return;
    }
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      const body = JSON.parse(raw || '{}') as Record<string, unknown> & { model?: string };
      const model = String(body.model || '');
      counts[model] = (counts[model] || 0) + 1;
      order.push(model);
      rooms.push(Number(body.max_tokens ?? 0));
      if (body.response_format) fake.jsonRequests++;
      const reply = route(model, counts[model], body);
      const send = (): void => {
        const status = reply.status ?? 200;
        res.statusCode = status;
        res.setHeader('content-type', 'application/json');
        if (status === 200) {
          res.end(JSON.stringify({
            choices: [{
              message: { content: reply.content ?? '', ...(reply.reasoning != null ? { reasoning_content: reply.reasoning } : {}) },
              finish_reason: reply.finishReason ?? 'stop',
            }],
          }));
        } else {
          res.end(JSON.stringify(reply.raw ?? { error: { message: `status ${status}` } }));
        }
      };
      if (reply.delayMs) setTimeout(send, reply.delayMs);
      else send();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  fake.url = `http://127.0.0.1:${port}/v1`;
  fake.close = () => new Promise<void>((resolve) => server.close(() => resolve()));
  open.push(fake);
  return fake;
}

function client(fake: Fake, overrides: Record<string, unknown> = {}, deps: Record<string, unknown> = {}): LlmClient {
  return new LlmClient(
    {
      baseUrl: fake.url,
      apiKey: 'test-key',
      timeoutMs: 2_000,
      budgetPerMinute: 60,
      maxTokens: 64,
      chain: parseChain('model-a|model-b,model-c'),
      fastChain: parseChain('model-a'),
      visionChain: parseChain('model-a'),
      jsonMode: true,
      ...overrides,
    },
    deps,
  );
}

const ask = (c: LlmClient): Promise<unknown> => c.complete([{ role: 'user', content: 'what next' }], { json: true });

afterEach(async () => {
  while (open.length) await open.pop()!.close();
});

describe('the chain is configuration, not code', () => {
  it('carries the constitution\'s chains as written, and a surface is a surface', () => {
    const cfg = loadLlmConfig({});
    expect(cfg.chain.length).toBeGreaterThanOrEqual(1);
    expect(cfg.baseUrl).toContain('http');
    // The documented defaults are the ones the constitution names, group by
    // group: one provider per group, in this order, and synthetic as the last
    // word. The groups are providers, so a wildcard is *all* of a provider's
    // models and is spent before the next provider is reached.
    expect(DEFAULT_CHAIN).toBe(
      'openrouter/free,ollama-cloud/*,groq/*,gemini/*,synthetic/syn:small:text|synthetic/syn:small:vision',
    );
    expect(DEFAULT_FAST_CHAIN).toBe(
      'openrouter/free,ollama-cloud/*,groq/*,gemini/*,synthetic/syn:small:text',
    );
    expect(DEFAULT_VISION_CHAIN).toBe(
      'openrouter/free,ollama-cloud/*,groq/*,gemini/*,synthetic/syn:small:vision',
    );
    // Every default is a chain the server accepts: five groups, nothing empty.
    for (const spec of [DEFAULT_CHAIN, DEFAULT_FAST_CHAIN, DEFAULT_VISION_CHAIN]) {
      expect(validateChain(spec)).toEqual({ ok: true });
      expect(parseChain(spec).length).toBe(5);
    }
    // A surface is kept, flagged, and never confused with a model id.
    const parsed = parseChain('openrouter/free|ollama-cloud/*|groq/*,gpt4free/auto|gpt4free/free,synthetic/syn:small:text');
    expect(parsed.map((g) => g.map((m) => m.id))).toEqual([
      ['openrouter/free', 'ollama-cloud/*', 'groq/*'],
      ['gpt4free/auto', 'gpt4free/free'],
      ['synthetic/syn:small:text'],
    ]);
    expect(parsed[0][1]).toEqual({ id: 'ollama-cloud/*', surface: 'ollama-cloud' });
    // The surfaces are reported to the panel, not silently dropped.
    expect(parseChainDetailed(DEFAULT_CHAIN).surfaces).toEqual(['ollama-cloud', 'groq', 'gemini']);
  });

  it('reads the deployment environment, because that is where the key lives', () => {
    // The bug this pins: the constructor used to call `loadLlmConfig({})`, so a
    // client built with no arguments — the one the server builds — answered "no
    // key" on every host and the will could never speak, whatever `.env` said.
    const deployed = new LlmClient({}, {
      env: {
        LITELLM_BASE_URL: 'http://litellm:4000/v1/',
        LITELLM_API_KEY: 'sk-virtual-key',
        LLM_CHAIN: 'openrouter/free|groq/qwen/qwen3.8-27b,synthetic/syn:small:text',
        LLM_MAX_TOKENS: '300',
      },
    });
    expect(deployed.enabled).toBe(true);
    const metrics = deployed.metrics();
    expect(metrics.chain).toEqual([
      ['openrouter/free', 'groq/qwen/qwen3.8-27b'],
      ['synthetic/syn:small:text'],
    ]);
    expect(metrics.enabled).toBe(true);

    // An environment without a key is still a world without a will, not an error.
    const bare = new LlmClient({}, { env: { LLM_CHAIN: 'openrouter/free' } });
    expect(bare.enabled).toBe(false);

    // An explicit argument still wins over the environment, which is what the
    // tests of the failure paths rely on.
    const overridden = new LlmClient({ apiKey: '' }, { env: { LITELLM_API_KEY: 'sk-virtual-key' } });
    expect(overridden.enabled).toBe(false);
  });

  it('lets a deployment override the endpoint and the key of one model', () => {
    const parsed = parseChain('a,b', { b: { baseUrl: 'http://other/v1', apiKey: 'k2' } });
    // A comma separates groups: `a` and then `b`, in that order.
    expect(parsed).toEqual([[{ id: 'a' }], [{ id: 'b', baseUrl: 'http://other/v1', apiKey: 'k2' }]]);
  });
});

describe('degradation is the normal condition', () => {
  it('falls through the chain to the model that answers', async () => {
    const fake = await gateway((model) => (model === 'model-a' ? { status: 500 } : { content: '{"action":"idle"}' }));
    // Two groups, so the order is fixed: the first model fails, the second answers.
    const c = client(fake, { chain: parseChain('model-a,model-b') });
    const out = await ask(c) as { content: string; model: string };
    expect(out.model).toBe('model-b');
    expect(out.content).toContain('idle');
    const m = c.metrics();
    expect(m.ok).toBe(1);
    expect(m.failed).toBeGreaterThan(0);
  });

  it('retries a model once and then blacklists it for a TTL that doubles', async () => {
    const fake = await gateway(() => ({ status: 503 }));
    let now = 1_000_000;
    const c = client(fake, { chain: parseChain('model-a') }, { now: () => now, random: () => 0.99 });
    await expect(ask(c)).rejects.toBeInstanceOf(LlmUnavailable);
    // One request, one retry: the specification's two attempts per model.
    expect(fake.counts['model-a']).toBe(2);
    const health = c.metrics().models['model-a'];
    expect(health.failures).toBe(2);
    expect(health.blacklistedUntil).toBeGreaterThan(now);

    // While the sentence lasts the model is not even called.
    now += 1_000;
    await expect(ask(c)).rejects.toBeInstanceOf(LlmUnavailable);
    expect(fake.counts['model-a']).toBe(2);
  });

  it('makes the sentence exponential: a model that keeps failing is left alone for hours', async () => {
    // The bug this pins: a couple of successes used to reset the TTL to zero, so
    // a provider answering 500 every other request was retried every 30 s
    // forever and the engine spent its whole budget learning the same failure.
    const fake = await gateway(() => ({ status: 503 }));
    let now = 1_000_000;
    const c = client(fake, { chain: parseChain('model-a') }, { now: () => now, random: () => 0.1 });
    const spans: number[] = [];
    for (let cycle = 0; cycle < 12; cycle++) {
      await expect(ask(c)).rejects.toBeInstanceOf(LlmUnavailable);
      const health = c.metrics().models['model-a'];
      spans.push(health.ttlMs);
      // Past the sentence and its jitter, so the next cycle is a new offence.
      now += Math.ceil(health.ttlMs * 1.25) + 1_000;
    }
    // Exponential from the documented base, and monotonically increasing.
    expect(spans[0]).toBe(30_000);
    expect(spans[1]).toBe(60_000);
    expect(spans[2]).toBe(120_000);
    expect(spans[6]).toBeGreaterThanOrEqual(30 * 60_000);
    expect(spans[11]).toBe(12 * 3_600_000);
    for (let i = 1; i < spans.length; i++) expect(spans[i]).toBeGreaterThanOrEqual(spans[i - 1]);
    // Twelve hours: the ceiling of a chronic offender, not a permanent ban.
    const health = c.metrics().models['model-a'];
    expect(health.strikes).toBe(12);
    expect(health.ttlMs).toBe(12 * 3_600_000);
  });

  it('does not forgive a flapping model: the record survives a couple of successes', async () => {
    const fake = await gateway((_model, n) => (n <= 2 || n >= 5 ? { status: 503 } : { status: 200, content: '{"ok":true}' }));
    let now = 1_000_000;
    const c = client(fake, { chain: parseChain('model-a') }, { now: () => now, random: () => 0.1 });
    await expect(ask(c)).rejects.toBeInstanceOf(LlmUnavailable);
    let health = c.metrics().models['model-a'];
    expect(health.strikes).toBe(1);
    // The sentence is served, the model answers twice — the bench is over, the
    // strike is not.
    now += health.ttlMs + 1_000;
    // Two different questions: an identical one is a cache hit, not an answer.
    await c.complete([{ role: 'user', content: 'one' }]);
    await c.complete([{ role: 'user', content: 'two' }]);
    health = c.metrics().models['model-a'];
    expect(health.blacklistedUntil).toBe(0);
    expect(health.strikes).toBe(1);

    // A failure an hour later does not start from 30 s again: the record is
    // still there, because the model has not been healthy for an hour yet.
    now += 60_000;
    await expect(c.complete([{ role: 'user', content: 'three' }])).rejects.toBeInstanceOf(LlmUnavailable);
    expect(c.metrics().models['model-a'].strikes).toBe(2);
    expect(c.metrics().models['model-a'].ttlMs).toBe(60_000);
  });

  it('spends a provider before opening the next one, and still asks the last word', async () => {
    // The rule the constitution states: `provider/*` means *every model behind
    // that provider*, so the walk is depth first — one group at a time, in the
    // order the operator wrote. Two things had to survive that: a surface of
    // thirty-six ids must not be able to spend the whole question (the attempt
    // ceiling is what bounds it), and `synthetic/syn:small:text` — the model
    // that always answers — must still be asked even when the ceiling was spent
    // before the walk reached it.
    const fake = await gateway(
      () => ({ status: 500 }),
      { models: Array.from({ length: 12 }, (_, i) => `surf/id-${i}`) },
    );
    const c = client(fake, {
      chain: parseChain('surf/*,synthetic/syn:small:text'),
      fastChain: parseChain('surf/*,synthetic/syn:small:text'),
    }, { random: () => 0.1 });
    const err = await ask(c).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(LlmUnavailable);
    // Every id of the surface before it, then the last word: no interleaving.
    // (`fake.order` counts *requests*, and a failing model is retried once, so
    // the ids — not the calls — are what shows the walk.)
    const firstFallback = fake.order.indexOf('synthetic/syn:small:text');
    expect(firstFallback).toBeGreaterThan(1);
    const surfIds = new Set(fake.order.slice(0, firstFallback));
    expect([...surfIds].every((id) => id.startsWith('surf/'))).toBe(true);
    // The ceiling bounded the surface (8 attempts by default), minus the one
    // attempt the group behind it keeps: seven ids of the surface, then the last
    // word. The surface is deep, and depth is bounded by the chain behind it, not
    // by itself.
    expect(surfIds.size).toBe(7);
    // And the last word of the chain was asked, which is the whole point of it.
    expect(fake.order).toContain('synthetic/syn:small:text');
    expect((err as LlmUnavailable).code).toBe('no-answer');
  });

  it('never lets a deep provider eat the providers behind it', async () => {
    // The failure this guards: a surface of thirty ids whose models all refuse
    // spent the whole ceiling, so the walk never descended and the chain was
    // three providers long on paper and one in practice. Each provider behind the
    // one being walked keeps one attempt, so a single question touches all of
    // them — and it is still depth first: every id of `a/*` before any of `b/*`.
    const fake = await gateway(
      () => ({ status: 500 }),
      { models: ['a/1', 'a/2', 'a/3', 'a/4', 'a/5', 'b/1', 'b/2', 'b/3', 'b/4', 'b/5', 'cheap'] },
    );
    const c = client(fake, {
      chain: parseChain('a/*,b/*,cheap'),
      fastChain: parseChain('a/*,b/*,cheap'),
    }, { random: () => 0.1 });
    const err = await ask(c).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(LlmUnavailable);
    const distinct = [...new Set(fake.order)];
    expect(distinct.some((id) => id.startsWith('a/'))).toBe(true);
    expect(distinct.some((id) => id.startsWith('b/'))).toBe(true);
    expect(distinct).toContain('cheap');
    // Depth first: no `b/` request is made before the last `a/` one.
    const lastA = fake.order.reduce((at, id, i) => (id.startsWith('a/') ? i : at), -1);
    const firstB = fake.order.findIndex((id) => id.startsWith('b/'));
    expect(lastA).toBeGreaterThanOrEqual(0);
    expect(firstB).toBeGreaterThan(lastA);
  });

  it('asks the cheap last group even when the head of the chain spends the whole deadline', async () => {
    // Measured on the deployment: the chat asked the fast chain with a deadline
    // of twenty seconds, the surface at its head held a slow reasoning model, and
    // the question was reported as a deadline with `synthetic/syn:small:text`
    // never asked — four times in a row, on a gateway where that model answers in
    // 5.6 s. The clock of a question is divided; a group cannot eat the turn of
    // the ones behind it.
    const fake = await gateway((model) => {
      if (model === 'slow') return { status: 200, content: 'late', delayMs: 5_000 };
      return { status: 200, content: '{"say":"here"}' };
    });
    const c = client(fake, {
      chain: parseChain('slow,cheap'),
      fastChain: parseChain('slow,cheap'),
      timeoutMs: 20_000,
    });
    const out = await c.complete([{ role: 'user', content: 'are you there?' }], {
      chain: 'fast',
      deadlineMs: 4_000,
      maxTokens: 40,
    }) as { content: string; model: string };
    // The slow head was cut at its share of the clock, and the cheap group
    // answered — which is the whole point of the walk.
    expect(out.model).toBe('cheap');
    expect(out.content).toContain('here');
    expect(fake.counts.slow).toBe(1);
  });

  it('asks an id that cannot serve a chat completion once, and leaves it alone after that', async () => {
    // A speech model answers 400, a prompt-guard classifier 413 — to every chat
    // completion, for ever. Two attempts later the chain must know: the id is not
    // sick, it cannot hold the role.
    let now = 0;
    const fake = await gateway((model) => {
      if (model === 'speech') return { status: 400 };
      if (model === 'guard') return { status: 413 };
      return { status: 200, content: '{"say":"here"}' };
    });
    const c = client(fake, {
      chain: parseChain('speech,guard,good'),
      fastChain: parseChain('speech,guard,good'),
    }, { now: () => now, random: () => 0.99 });
    const first = await c.complete([{ role: 'user', content: 'one' }], { chain: 'fast', maxTokens: 40 }) as { model: string };
    expect(first.model).toBe('good');
    expect(fake.counts.speech).toBe(1);
    expect(fake.counts.guard).toBe(1);
    expect(c.metrics().unfit?.map((entry) => entry.id).sort()).toEqual(['guard', 'speech']);

    now += 1_000;
    await c.complete([{ role: 'user', content: 'two' }], { chain: 'fast', maxTokens: 40 });
    // The second question never asked them again: the chain learnt the capability.
    expect(fake.counts.speech).toBe(1);
    expect(fake.counts.guard).toBe(1);

    // The record expires — it is a measurement, not a permanent verdict — and an
    // id that answers wipes it.
    now += 11 * 60_000;
    await c.complete([{ role: 'user', content: 'three' }], { chain: 'fast', maxTokens: 40 });
    expect(fake.counts.speech).toBe(2);
  });

  it('does not spend the minute on requests no model ever saw', async () => {
    // Measured: a walk over four ids that answer "not a chat model" filled the
    // window to "21 requests, cap 20", and the next chat line was refused with
    // **no request made at all** — the one silence a player cannot tell apart
    // from a broken chain. A rejection that spent nothing must cost nothing.
    let now = 0;
    const fake = await gateway((model) => {
      if (model.startsWith('junk/')) return { status: 400 };
      return { status: 200, content: 'ok' };
    }, { models: ['junk/1', 'junk/2', 'junk/3', 'good'] });
    const c = client(fake, {
      budgetPerMinute: 3,
      chain: parseChain('junk/*,good'),
      fastChain: parseChain('junk/*,good'),
    }, { now: () => now, random: () => 0.1 });
    // Three questions whose head is junk: they answer, and none of them spends
    // the window that a fourth question needs.
    for (let i = 0; i < 3; i++) {
      now += 1_000;
      const out = await c.complete([{ role: 'user', content: `q${i}` }], { chain: 'fast', maxTokens: 40 }) as { content: string };
      expect(out.content).toBe('ok');
    }
    expect(c.metrics().budgetWindow).toBe(3);
    now += 1_000;
    const refused = await c.complete([{ role: 'user', content: 'q-last' }], { chain: 'fast', maxTokens: 40 }).catch((e: unknown) => e);
    // The window is spent by the three *answers*, which is a real budget.
    expect(refused).toBeInstanceOf(LlmUnavailable);
    expect((refused as LlmUnavailable).code).toBe('budget');
  });

  it('does not blacklist a model for a 429 or for a refused connection', async () => {
    const fake = await gateway(() => ({ status: 429 }));
    const c = client(fake, { chain: parseChain('model-a') }, { random: () => 0.99 });
    await expect(ask(c)).rejects.toBeInstanceOf(LlmUnavailable);
    expect(c.metrics().models['model-a'].blacklistedUntil).toBe(0);

    const dead = new LlmClient({
      baseUrl: 'http://127.0.0.1:1/v1', apiKey: 'k', timeoutMs: 400, chain: parseChain('model-a'), budgetPerMinute: 60,
    });
    await expect(ask(dead)).rejects.toBeInstanceOf(LlmUnavailable);
    expect(dead.metrics().models['model-a'].blacklistedUntil).toBe(0);
  });

  it('treats a timeout as the model\'s fault and opens the breaker after repeated failures', async () => {
    const fake = await gateway(() => ({ status: 200, content: '{"action":"idle"}', delayMs: 250 }));
    let now = 0;
    const c = client(fake, { timeoutMs: 40, chain: parseChain('model-a') }, { now: () => now, random: () => 0.99 });
    for (let i = 0; i < 6; i++) {
      now += 10_000;
      await expect(ask(c)).rejects.toBeInstanceOf(LlmUnavailable);
    }
    const metrics = c.metrics();
    expect(metrics.models['model-a'].failures).toBeGreaterThanOrEqual(2);
    expect(metrics.breaker).toBe('open');
    // The breaker answers without touching the network.
    const before = fake.counts['model-a'];
    now += 1_000;
    await expect(ask(c)).rejects.toBeInstanceOf(LlmUnavailable);
    expect(fake.counts['model-a']).toBe(before);
  });

  it('stops at the budget, and an identical question is asked again when it speaks', async () => {
    // The world asks the same words twice all the time — two people greeting each
    // other in the same weather — and the answer must be a *new* answer, not the
    // sentence of the previous meeting. So a generation asks to be fresh even
    // when the words are identical, and the budget is spent on both.
    const fake = await gateway((_model, n) => ({ status: 200, content: `{"n":${n}}` }));
    const c = client(fake, { budgetPerMinute: 2, chain: parseChain('model-a') });
    const first = await ask(c) as { via: string; content: string };
    expect(first.via).toBe('network');
    const second = await ask(c) as { via: string; content: string };
    expect(second.via).toBe('network');
    expect(second.content).not.toBe(first.content);
    expect(fake.counts['model-a']).toBe(2);
    // A different question is a different request; the budget is a real ceiling.
    await expect(c.complete([{ role: 'user', content: 'another' }])).rejects.toBeInstanceOf(LlmUnavailable);
  });

  it('answers an identical question from the cache only when the caller reuses it', async () => {
    const fake = await gateway(() => ({ status: 200, content: '{"ok":true}' }));
    const c = client(fake, { budgetPerMinute: 5, chain: parseChain('model-a') });
    const first = await c.complete([{ role: 'user', content: 'catalogue' }], { cache: 'reuse' }) as { via: string };
    const second = await c.complete([{ role: 'user', content: 'catalogue' }], { cache: 'reuse' }) as { via: string };
    expect(first.via).toBe('network');
    expect(second.via).toBe('cache');
    expect(fake.counts['model-a']).toBe(1);
  });

  it('drops response_format for a model that rejects it, and keeps the answer', async () => {
    let seen = 0;
    const fake = await gateway((_model, _n, body) => {
      if (body.response_format) { seen++; return { status: 400 }; }
      return { status: 200, content: '{"action":"forage","x":1,"y":2,"minutes":5}' };
    });
    const c = client(fake, { chain: parseChain('model-a') });
    const out = await ask(c) as { content: string };
    expect(seen).toBe(1);
    expect(jsonFromText(out.content)).toMatchObject({ action: 'forage' });
  });

  it('refuses to ask at all without a key, and says why', async () => {
    const c = new LlmClient({ apiKey: '', chain: parseChain('model-a') });
    expect(c.enabled).toBe(false);
    await expect(ask(c)).rejects.toThrow(/not-configured/);
  });

  it('counts an empty answer as the model failing, because an empty answer is not one', async () => {
    const fake = await gateway(() => ({ status: 200, content: '   ', finishReason: 'stop' }));
    const c = client(fake, { chain: parseChain('model-a') });
    await expect(ask(c)).rejects.toBeInstanceOf(LlmUnavailable);
    // One attempt: an empty answer that stopped on its own is not retried.
    expect(c.metrics().models['model-a'].failures).toBe(1);
    await expect(ask(c)).rejects.toBeInstanceOf(LlmUnavailable);
    expect(c.metrics().models['model-a'].failures).toBe(2);
    expect(c.metrics().models['model-a'].blacklistedUntil).toBeGreaterThan(0);
  });

  it('grows the room of an answer that was cut off mid-thought, and does not bench the model for it', async () => {
    // The defect the player reported: a chat line asked for 160 tokens, every
    // reasoning model spent them thinking and returned an empty `content` with
    // `finish_reason: length` — and the client called that "empty answer",
    // blamed the model and benched it. Two questions later the chain was empty.
    let seen = 0;
    const fake = await gateway((_model, n, body) => {
      seen++;
      // The first room is too small: the model thinks and is cut off.
      if (Number(body.max_tokens) <= 200) return { status: 200, content: '', reasoning: 'thinking…', finishReason: 'length' };
      return { status: 200, content: '{"say":"there"}', reasoning: 'thinking…' };
    });
    const c = client(fake, { chain: parseChain('model-a') });
    // The room a chat line now asks for is still small on purpose: the client
    // must grow it by itself.
    const out = await c.complete([{ role: 'user', content: 'are you there?' }], { maxTokens: 120 }) as { content: string };
    expect(out.content).toContain('there');
    expect(seen).toBe(2);
    // The second request was asked with the reasoning floor, not with 120.
    expect(fake.rooms[1]).toBeGreaterThanOrEqual(600);
    expect(c.metrics().models['model-a'].failures).toBe(0);
    expect(c.metrics().models['model-a'].blacklistedUntil).toBe(0);
  });

  it('does not send the grow when the question has no time left for it', async () => {
    // Measured on the deployment: a truncated model was re-asked with twice the
    // room even when its share of the clock held a second and a half — a request
    // that could not be answered, aborted, charged to a healthy model. Under the
    // grow floor the truncation is simply this model's answer to this question
    // and the walk moves to the next group.
    const fake = await gateway((model) => (model === 'head'
      ? { status: 200, content: '', reasoning: 'thinking…', finishReason: 'length', delayMs: 900 }
      : { status: 200, content: '{"say":"here"}' }));
    const c = client(fake, {
      chain: parseChain('head,cheap'),
      fastChain: parseChain('head,cheap'),
    });
    const out = await c.complete([{ role: 'user', content: 'are you there?' }], {
      chain: 'fast',
      maxTokens: 120,
      deadlineMs: 3_000,
    }) as { model: string; content: string };
    expect(out.model).toBe('cheap');
    // One request and no retry: the room was never doubled on borrowed time.
    expect(fake.counts.head).toBe(1);
    // No verdict is written about it either: a request that never had room to
    // be answered is not evidence that the model cannot answer.
    expect(c.metrics().models.head?.failures ?? 0).toBe(0);
    expect(c.metrics().models.head?.blacklistedUntil ?? 0).toBe(0);
  });

  it('reads the answer a reasoning model leaves in reasoning_content', async () => {
    const fake = await gateway(() => ({ status: 200, content: '', reasoning: 'The human asks. Answer: {"action":"drink"}' }));
    const c = client(fake, { chain: parseChain('model-a') });
    const out = await c.complete([{ role: 'user', content: 'what next' }], { json: true }) as { content: string };
    expect(out.content).toContain('drink');
    expect(c.metrics().models['model-a'].failures).toBe(0);
  });
});

describe('a silence says which silence it was', () => {
  it('names the code: budget, all-benched, no-models and deadline are four different facts', async () => {
    // A window of one: the second question in the same minute is not a broken
    // chain, it is a budget. An operator who reads "no model answered" looks in
    // the wrong place.
    const fake = await gateway(() => ({ status: 200, content: 'ok' }));
    const tiny = client(fake, { budgetPerMinute: 1, chain: parseChain('model-a') });
    await tiny.complete([{ role: 'user', content: 'one' }]);
    const budget = await tiny.complete([{ role: 'user', content: 'two' }]).catch((e: unknown) => e);
    expect(budget).toBeInstanceOf(LlmUnavailable);
    expect((budget as LlmUnavailable).code).toBe('budget');

    // Every id of the chain benched is not a chain without models.
    const failing = await gateway(() => ({ status: 503 }));
    let now = 1_000;
    const benched = client(failing, { chain: parseChain('model-a') }, { now: () => now, random: () => 0.99 });
    await expect(ask(benched)).rejects.toBeInstanceOf(LlmUnavailable);
    now += 1_000;
    const second = await ask(benched).catch((e: unknown) => e);
    expect((second as LlmUnavailable).code).toBe('all-benched');
    expect((second as LlmUnavailable).tried).toEqual([]);

    // A surface whose ids the gateway does not serve is a chain with no model,
    // not a model that refused.
    const empty = await gateway(() => ({ status: 200, content: 'ok' }), { models: [] });
    const nobody = client(empty, { chain: parseChain('surf/*') });
    const none = await ask(nobody).catch((e: unknown) => e);
    expect((none as LlmUnavailable).code).toBe('no-models');

    // And a question that runs out of time is a deadline — including when the
    // first model is simply slow. One attempt may not outlive the deadline of
    // the whole question: with a five-second timeout and a quarter-second
    // deadline, the slow model is cut at the deadline instead of being waited
    // on, and the silence is named a deadline, not the model's fault.
    const slow = await gateway(() => ({ status: 200, content: 'late', delayMs: 2_000 }));
    const hurry = client(slow, { chain: parseChain('model-a,model-b'), timeoutMs: 5_000 });
    const ran = await hurry.complete([{ role: 'user', content: 'hurry' }], { deadlineMs: 250 }).catch((e: unknown) => e);
    expect(ran).toBeInstanceOf(LlmUnavailable);
    expect((ran as LlmUnavailable).code).toBe('deadline');
    // The model was cut, but a refusal is a deadline and not the model's fault:
    // it is not benched for the next question.
    expect(slow.rooms.length).toBe(1);
  });

  it('keeps a reserve of the window for the chain a person is waiting on', async () => {
    // The band's will asks all day; a player asks once and looks at the screen.
    // Ten requests a minute with four reserved: six may be deliberations, and a
    // chat line still gets its answer.
    const fake = await gateway(() => ({ status: 200, content: 'ok' }));
    const c = client(fake, { budgetPerMinute: 10, chain: parseChain('model-a'), fastChain: parseChain('model-a') });
    for (let i = 0; i < 6; i++) await c.complete([{ role: 'user', content: `deliberation ${i}` }]);
    const refused = await c.complete([{ role: 'user', content: 'deliberation 7' }]).catch((e: unknown) => e);
    expect(refused).toBeInstanceOf(LlmUnavailable);
    expect((refused as LlmUnavailable).code).toBe('budget');
    // The reserved part is still there for the chat.
    const answer = await c.complete([{ role: 'user', content: 'hello' }], { chain: 'fast' }) as { content: string };
    expect(answer.content).toBe('ok');
    expect(c.metrics().budgetCap).toEqual({ fast: 10, other: 6 });
  });

  it('asks the model that answered before, first', async () => {
    // A chain whose good model is behind three dead ids must not depend on the
    // shuffle for every question: evidence outranks luck, and providers are
    // interleaved so one unpaid account cannot take the first draws.
    const fake = await gateway((model) => (model === 'surf/good' ? { status: 200, content: 'ok' } : { status: 500 }), {
      models: ['surf/bad', 'surf/good', 'other/bad'],
    });
    const c = client(fake, { chain: parseChain('surf/*|other/*') }, { random: () => 0.5 });
    await c.complete([{ role: 'user', content: 'first' }]);
    const out = await c.complete([{ role: 'user', content: 'second' }]) as { tried: string[]; model: string };
    expect(out.model).toBe('surf/good');
    expect(out.tried[0]).toBe('surf/good');
  });
});

describe('a catalogue that is still loading is not a verdict on an id', () => {
  it('marks a list that shrank as warming, and re-reads it in half a minute', async () => {
    // Measured on the deployment: LiteLLM answered 284 ids a few minutes after a
    // restart and 821 later, because it loads the provider catalogues in the
    // background. The panel read the 284 one, cached it for five minutes and
    // called `openrouter/free` — a model that answers — "not in the gateway list".
    const opts = { models: ['openrouter/free', 'synthetic/syn:small:text', 'gpt4free/auto'] };
    const fake = await gateway(() => ({ status: 200, content: '{"ok":true}' }), opts);
    let now = 1_000_000;
    const c = client(fake, {}, { now: () => now });
    const first = await c.catalogue();
    expect(first.models).toContain('openrouter/free');
    expect(first.warming).toBe(false);

    // The gateway has restarted and answers only its static ids for a moment.
    opts.models = ['synthetic/syn:small:text'];
    now += 6 * 60_000;
    const shrunk = await c.catalogue();
    expect(shrunk.models).toEqual(['synthetic/syn:small:text']);
    expect(shrunk.warming).toBe(true);

    // A warming list is trusted for half a minute, not five: the next read sees
    // the full catalogue and the panel no longer calls a real id unknown.
    opts.models = ['openrouter/free', 'synthetic/syn:small:text', 'gpt4free/auto'];
    now += 31_000;
    const warm = await c.catalogue();
    expect(warm.models.length).toBe(3);
    expect(warm.warming).toBe(false);
  });
});

describe('the gateway is configuration the deployment shares', () => {
  it('asks the gateway for a fresh answer, plus the admin headers', async () => {
    const fake = await gateway((_model, n) => ({ status: 200, content: `{"n":${n}}` }));
    // An operator's own cache-control is dropped and replaced by the policy of
    // the call: the cache decision belongs to the question, not to the panel.
    const c = client(fake, { headers: { 'X-World': 'society', 'cache-control': 'cache' } });
    await ask(c);
    await ask(c);
    expect(fake.headers[0]['cache-control']).toBe('no-cache, no-store');
    expect(fake.headers[1]['cache-control']).toBe('no-cache, no-store');
    expect(fake.headers[0]['x-world']).toBe('society');
    // Both the read and the write are refused: an act's sentence left in the
    // cache is bait for the next semantically similar act of somebody else.
    expect(fake.headers[0]['x-litellm-cache-key']).toBeUndefined();
  });

  it('asks with the cache reused when the answer is a fact, because its answer is its words', async () => {
    const fake = await gateway(() => ({ status: 200, content: '{"ok":true}' }));
    const c = client(fake);
    // Two different facts, so both really travel: an identical one would be
    // answered by our own cache and never reach the gateway.
    await c.complete([{ role: 'user', content: 'list the models' }], { cache: 'reuse' });
    await c.complete([{ role: 'user', content: 'list the chains' }], { cache: 'reuse' });
    expect(fake.headers[0]['cache-control']).toBe('cache');
    expect(fake.headers[1]['cache-control']).toBe('cache');
  });

  it('answers a fact from its own cache, and never answers an act from one', async () => {
    const fake = await gateway((_model, n) => ({ status: 200, content: `{"n":${n}}` }));
    const c = client(fake, { chain: parseChain('model-a') });
    const fact = [{ role: 'user' as const, content: 'handbook' }];
    const first = await c.complete(fact, { cache: 'reuse', json: true });
    const again = await c.complete(fact, { cache: 'reuse', json: true });
    expect(again.content).toBe(first.content);
    expect(again.via).toBe('cache');
    expect(fake.counts['model-a']).toBe(1);

    const act = [{ role: 'user' as const, content: 'good evening' }];
    const one = await c.complete(act, { json: true });
    const two = await c.complete(act, { json: true });
    expect(two.content).not.toBe(one.content);
    expect(two.via).not.toBe('cache');
    expect(fake.counts['model-a']).toBe(3);
  });

  it('uses the fast chain for the one-to-one chat', async () => {
    const fake = await gateway((model) => ({ status: 200, content: `{"m":"${model}"}` }));
    const c = client(fake, { chain: parseChain('primary-a'), fastChain: parseChain('fast-a') });
    const out = await c.complete([{ role: 'user', content: 'hi' }], { chain: 'fast' }) as { model: string };
    expect(out.model).toBe('fast-a');
    expect(fake.counts['primary-a']).toBeUndefined();
  });

  it('reconfigures a live client and forgets the verdicts about the old endpoints', async () => {
    const fake = await gateway(() => ({ status: 200, content: '{"ok":true}' }));
    const c = client(fake, { chain: parseChain('old') });
    await ask(c);
    expect(c.metrics().models['old']).toBeDefined();
    c.reconfigure({ chain: parseChain('new'), apiKey: 'another-key' });
    const out = await ask(c) as { model: string };
    expect(out.model).toBe('new');
    expect(c.metrics().models['old']).toBeUndefined();
  });

  it('probes one model, reports its latency, and lands in the log', async () => {
    const fake = await gateway((model) => (model === 'good' ? { status: 200, content: '{"ok":true}' } : { status: 404 }));
    const c = client(fake, { chain: parseChain('good|bad') });
    const good = await c.probe('good');
    expect(good.ok).toBe(true);
    expect(good.latencyMs).toBeGreaterThanOrEqual(0);
    const bad = await c.probe('bad');
    expect(bad.ok).toBe(false);
    expect(bad.status).toBe(404);
    const logs = c.recentLogs(10);
    expect(logs[0].kind).toBe('probe');
    expect(logs.some((l) => l.ok)).toBe(true);
    // A probe never blacklists: it is a question about the network, not a verdict.
    expect(c.metrics().models['bad']?.blacklistedUntil ?? 0).toBe(0);
  });

  it('reads the catalogue from the OpenAI-compatible /models route, never the key', async () => {
    const fake = await gateway(() => ({ status: 200, content: '{"ok":true}' }));
    const c = client(fake);
    const cat = await c.catalogue();
    expect(cat.error).toBeNull();
    expect(cat.models).toEqual(['model-a', 'model-b']);
    // Every id is chat-capable and none is vision-capable until the gateway says so.
    expect(cat.chat).toEqual(['model-a', 'model-b']);
    expect(cat.vision).toEqual([]);
    const summary = c.summary();
    expect(summary.apiKeySet).toBe(true);
    expect(summary.apiKeyMasked).not.toBe('test-key');
    expect(JSON.stringify(summary)).not.toContain('test-key');
  });

  it('accepts a provider surface and a real chain, and refuses a nonsense wildcard', () => {
    expect(validateChain('groq/*')).toEqual({ ok: true });
    expect(validateChain('*')).toMatchObject({ ok: false });
    expect(validateChain('gro*q/x')).toMatchObject({ ok: false });
    expect(validateChain('a,b|c')).toEqual({ ok: true });
    expect(validateChain('a,,b')).toMatchObject({ ok: false });
  });
});

describe('a provider surface is every model behind it', () => {
  it('expands `surface/*` from the gateway catalogue and never sends the surface as a model', async () => {
    const fake = await gateway(
      (model) => (model === 'surf/ok' ? { status: 200, content: '{"ok":true}' } : { status: 500 }),
      { models: ['surf/bad', 'surf/ok', 'surf/sick'] },
    );
    // A fixed draw keeps the catalogue's own order, so the expansion is what is
    // measured, not the luck of the shuffle. One question draws two ids from the
    // group (the request's budget), and the second one answers.
    const c = client(fake, { chain: parseChain('surf/*') }, { random: () => 0.9 });
    const out = await ask(c) as { model: string; tried: string[] };
    expect(out.model).toBe('surf/ok');
    expect(out.tried.length).toBeGreaterThanOrEqual(2);
    expect(out.tried.every((id) => id.startsWith('surf/'))).toBe(true);
    expect(fake.counts['surf/*']).toBeUndefined();
    // The failures belong to the models that failed, not to the surface: the
    // provider is still in the chain, and the id that answered is not benched.
    const models = c.metrics().models;
    expect(Object.keys(models)).toContain('surf/bad');
    expect(Object.keys(models)).not.toContain('surf/*');
    expect(models['surf/ok'].blacklistedUntil).toBe(0);
    const again = await ask(c) as { model: string };
    expect(again.model).toBe('surf/ok');
  });

  it('keeps embedding and media models out of a text chain', async () => {
    const fake = await gateway(
      () => ({ status: 200, content: '{"ok":true}' }),
      {
        models: ['surf/chat', 'surf/embed', 'surf/picture'],
        info: [{ id: 'surf/embed', mode: 'embedding' }, { id: 'surf/picture', mode: 'image_generation' }],
      },
    );
    const c = client(fake, { chain: parseChain('surf/*') });
    const out = await ask(c) as { model: string };
    expect(out.model).toBe('surf/chat');
    expect(fake.counts['surf/embed']).toBeUndefined();
    expect(fake.counts['surf/picture']).toBeUndefined();
  });

  it('explains an unanswerable surface instead of pretending the chain was empty', async () => {
    // No key means no catalogue: the surface cannot become ids, and the reason
    // says exactly that rather than "no model in the chain".
    const c = new LlmClient({ apiKey: '', chain: parseChain('surf/*') });
    await expect(ask(c)).rejects.toThrow(/not-configured/);
  });
});

describe('a question that carries an image', () => {
  it('travels as a content part, uses the vision chain, and falls back to the small vision model', async () => {
    const sent: Record<string, unknown>[] = [];
    const fake = await gateway(
      (model, _n, body) => {
        sent.push(body);
        return model === 'synthetic/syn:small:vision'
          ? { status: 200, content: '{"water":true}' }
          : { status: 404 };
      },
      {
        models: ['vis/a', 'vis/b', 'text/c'],
        info: [{ id: 'vis/a', supports_vision: true }, { id: 'vis/b', supports_vision: true }, { id: 'text/c' }],
      },
    );
    const c = client(fake, { visionChain: parseChain('vis/*,synthetic/syn:small:vision') });
    const out = await c.complete([{ role: 'user', content: 'what is in this crop?' }], {
      chain: 'vision',
      images: ['data:image/png;base64,AAAA'],
    }) as { model: string; tried: string[] };
    expect(out.model).toBe('synthetic/syn:small:vision');
    // The surface was expanded by capability, and the chain that failed is
    // visible: one id of the head, then the cheap vision model — the fallback is
    // asked in the first round, not after the surface is spent.
    expect(out.tried[0].startsWith('vis/')).toBe(true);
    expect(out.tried[out.tried.length - 1]).toBe('synthetic/syn:small:vision');
    // The image went with every attempt: a vision question is not a text question.
    for (const body of sent) {
      const messages = body.messages as { role: string; content: unknown }[];
      const user = messages[messages.length - 1];
      expect(Array.isArray(user.content)).toBe(true);
      const parts = user.content as { type: string; image_url?: { url: string } }[];
      expect(parts.some((p) => p.type === 'image_url' && p.image_url?.url === 'data:image/png;base64,AAAA')).toBe(true);
    }
  });

  it('expands a surface in the vision chain only to models the gateway calls vision-capable', async () => {
    const fake = await gateway(
      () => ({ status: 200, content: '{"ok":true}' }),
      {
        models: ['vis/eye', 'vis/text-only'],
        info: [{ id: 'vis/eye', supports_vision: true }, { id: 'vis/text-only' }],
      },
    );
    const c = client(fake, { visionChain: parseChain('vis/*') });
    const out = await c.complete([{ role: 'user', content: 'look' }], { chain: 'vision', images: ['data:image/png;base64,AA'] }) as { model: string };
    expect(out.model).toBe('vis/eye');
    expect(fake.counts['vis/text-only']).toBeUndefined();
  });

  it('does not put an image into a question that has none', async () => {
    const bodies: Record<string, unknown>[] = [];
    const fake = await gateway((_m, _n, body) => { bodies.push(body); return { status: 200, content: '{"ok":true}' }; });
    const c = client(fake, { chain: parseChain('model-a') });
    await c.complete([{ role: 'user', content: 'plain' }], { chain: 'primary' });
    const messages = bodies[0].messages as { content: unknown }[];
    expect(typeof messages[messages.length - 1].content).toBe('string');
  });
});

describe('the last word of the chain is never benched for long', () => {
  it('caps a synthetic model\'s blacklist and logs the chain each request generated', async () => {
    const fake = await gateway(() => ({ status: 503 }));
    let now = 1_000_000;
    const c = client(fake, { chain: parseChain('synthetic/syn:small:text') }, { now: () => now, random: () => 0.99 });
    for (let cycle = 0; cycle < 4; cycle++) {
      await expect(ask(c)).rejects.toBeInstanceOf(LlmUnavailable);
      now += 61_000;
    }
    const health = c.metrics().models['synthetic/syn:small:text'];
    expect(health.ttlMs).toBeGreaterThan(0);
    expect(health.ttlMs).toBeLessThanOrEqual(60_000);
    // Every attempt is recorded with the chain that produced it; a request that
    // never left the house says so instead of inventing a model.
    const logs = c.recentLogs(20);
    expect(logs.some((l) => l.tried.includes('synthetic/syn:small:text'))).toBe(true);
    expect(logs[0].reason).toMatch(/benched|blacklisted|no model answered|HTTP/);
  });
});

describe('a provider that refuses everybody is rested, not blacklisted', () => {
  it('sets a surface refusal from a 402 and leaves every model clean', async () => {
    const fake = await gateway(() => ({ status: 402 }), { models: ['prov/a', 'prov/b'] });
    let now = 1_000_000;
    const c = client(fake, { chain: parseChain('prov/*') }, { now: () => now, random: () => 0.99 });
    await expect(ask(c)).rejects.toBeInstanceOf(LlmUnavailable);
    const refused = c.metrics().refusedSurfaces.find((entry) => entry.surface === 'prov');
    expect(refused).toBeTruthy();
    // The provider's credit is not the model's failure: no id is benched.
    expect(c.metrics().models['prov/a']?.failures ?? 0).toBe(0);
    expect(c.metrics().models['prov/b']?.failures ?? 0).toBe(0);

    // While the surface is rested its ids are not asked at all.
    const asked = Object.values(fake.counts).reduce((a, b) => a + b, 0);
    now += 1_000;
    await expect(ask(c)).rejects.toBeInstanceOf(LlmUnavailable);
    expect(Object.values(fake.counts).reduce((a, b) => a + b, 0)).toBe(asked);

    // And after the rest the surface is given another chance. The rest is five
    // minutes: a bill does not change in two, and each 402 on this deployment
    // costs 6.3 s of a chat line's clock.
    now += 301_000;
    await expect(ask(c)).rejects.toBeInstanceOf(LlmUnavailable);
    expect(Object.values(fake.counts).reduce((a, b) => a + b, 0)).toBeGreaterThan(asked);
  });
});

describe('a key belongs to the endpoint it was written for', () => {
  it('never sends the gateway key to a provider of its own', async () => {
    const gw = await gateway(() => ({ content: '{"ok":true}' }));
    const other = await gateway(() => ({ content: '{"ok":true}' }));
    const c = new LlmClient({
      baseUrl: gw.url,
      apiKey: 'sk-gateway-secret',
      timeoutMs: 2_000,
      budgetPerMinute: 60,
      maxTokens: 64,
      chain: [[{ id: 'far-model', baseUrl: other.url }]],
      fastChain: [],
      visionChain: [],
      jsonMode: true,
    }, { env: {} });
    await c.complete([{ role: 'user', content: 'hello' }], { json: true });
    expect(other.counts['far-model']).toBe(1);
    expect(other.headers).toHaveLength(1);
    // The stranger's host sees no Authorization header at all: the gateway's
    // key is a secret of this deployment, not a credential for somebody else.
    expect(other.headers[0].authorization).toBeUndefined();
    // And the panel is told the same truth the client acts on.
    const view = c.summary().models.find((m) => m.id === 'far-model');
    expect(view).toMatchObject({ keySource: 'none', hasKey: false });
    // Nothing of the gateway's key was sent anywhere in this run.
    expect(JSON.stringify(other.headers)).not.toContain('sk-gateway-secret');
  });

  it('sends the gateway key on the gateway, and an explicit empty key nowhere', async () => {
    const gw = await gateway(() => ({ content: '{"ok":true}' }));
    const onGateway = new LlmClient({
      baseUrl: gw.url,
      apiKey: 'sk-gateway-secret',
      timeoutMs: 2_000,
      budgetPerMinute: 60,
      maxTokens: 64,
      chain: parseChain('model-a'),
      fastChain: [],
      visionChain: [],
      jsonMode: true,
    }, { env: {} });
    await onGateway.complete([{ role: 'user', content: 'on the gateway' }], { json: true });
    expect(gw.headers[0].authorization).toBe('Bearer sk-gateway-secret');

    // `apiKey: ''` is a real answer — this endpoint takes no key — not a hole
    // through which the gateway's key falls.
    const keyless = new LlmClient({
      baseUrl: gw.url,
      apiKey: 'sk-gateway-secret',
      timeoutMs: 2_000,
      budgetPerMinute: 60,
      maxTokens: 64,
      chain: [[{ id: 'model-a', apiKey: '' }]],
      fastChain: [],
      visionChain: [],
      jsonMode: true,
    }, { env: {} });
    await keyless.complete([{ role: 'user', content: 'no key here' }], { json: true });
    const last = gw.headers[gw.headers.length - 1];
    expect(last.authorization).toBeUndefined();
  });

  it('composes an endpoint key onto every model that lives behind it', () => {
    const cfg = composeLlmConfig(
      {
        baseUrl: 'http://gw.example/v1',
        timeoutMs: 1_000,
        budgetPerMinute: 1,
        maxTokens: 64,
        jsonMode: true,
        chain: 'far-model,model-a',
        fastChain: 'model-a',
        visionChain: 'model-a',
        headers: {},
        models: { 'far-model': { baseUrl: 'http://far.example/v1/' } },
      },
      'sk-gateway',
      {},
      { 'http://far.example/v1': 'sk-far' },
    );
    const far = cfg.chain[0].find((m) => m.id === 'far-model');
    expect(far?.apiKey).toBe('sk-far');
    expect(resolveApiKey(far!, cfg)).toEqual({ key: 'sk-far', source: 'own' });
    // A model on the gateway still borrows the gateway's key, and only there.
    const local = cfg.chain[1][0];
    expect(resolveApiKey(local, cfg).source).toBe('gateway');
    expect(resolveApiKey({ id: 'far-model', baseUrl: 'http://far.example/v1' }, cfg))
      .toEqual({ key: '', source: 'none' });
    // An explicit empty key is literal, even on an endpoint that has one.
    expect(resolveApiKey({ id: 'far-model', baseUrl: 'http://far.example/v1', apiKey: '' }, cfg))
      .toEqual({ key: '', source: 'none' });
  });
});

describe('a truncation is the request being too small, never the gateway failing', () => {
  it('climbs the ladder until the answer fits, and never blames the model', async () => {
    // The operator's report: the panel kept saying "last error: truncated before
    // answering". It was not the gateway and it was not the model — a reasoning
    // model needs more room than a chat line asks for, and one doubling was not
    // always enough. The room is asked for again, twice if need be, and the
    // model keeps its health.
    const fake = await gateway((_model, _n, body) => (Number(body.max_tokens) >= 1_200
      ? { status: 200, content: '{"say":"here"}' }
      : { status: 200, content: '', reasoning: 'thinking…', finishReason: 'length' }));
    const c = client(fake, { chain: parseChain('model-a') });
    const out = await c.complete([{ role: 'user', content: 'are you there?' }], { maxTokens: 120 }) as { content: string };
    expect(out.content).toContain('here');
    // The first room, then the floor, then the second step of the ladder.
    expect(fake.rooms).toEqual([120, 600, 1_200]);
    expect(c.metrics().models['model-a'].failures).toBe(0);
    expect(c.metrics().models['model-a'].blacklistedUntil).toBe(0);
    expect(c.metrics().lastError).toBeNull();
  });

  it('remembers the room that was needed, so the next question is not cut off again', async () => {
    // The discovery was being paid for on every question: same chain, same
    // model, same three requests, for ever. The room a grown answer needed is
    // kept, and the next question starts there.
    const fake = await gateway((_model, _n, body) => (Number(body.max_tokens) >= 1_200
      ? { status: 200, content: '{"say":"here"}' }
      : { status: 200, content: '', reasoning: 'thinking…', finishReason: 'length' }));
    const c = client(fake, { chain: parseChain('model-a') });
    await c.complete([{ role: 'user', content: 'first' }], { maxTokens: 120 });
    await c.complete([{ role: 'user', content: 'second' }], { maxTokens: 120 });
    // Three requests for the first question, one for the second.
    expect(fake.rooms).toEqual([120, 600, 1_200, 1_200]);
  });

  it('gives up after the ladder, without benching the model and without a scare', async () => {
    const fake = await gateway(() => ({ status: 200, content: '', reasoning: '…', finishReason: 'length' }));
    const c = client(fake, { chain: parseChain('model-a') });
    const err = await c.complete([{ role: 'user', content: 'never fits' }], { maxTokens: 120 })
      .catch((e: unknown) => e) as LlmUnavailable;
    expect(err).toBeInstanceOf(LlmUnavailable);
    // Initial room plus two grows, and no more.
    expect(fake.rooms.length).toBe(3);
    expect(c.metrics().models['model-a'].failures).toBe(0);
    expect(c.metrics().models['model-a'].blacklistedUntil).toBe(0);
    // The sentence names the cause, not one model's line: this is a budget the
    // operator can raise, not a provider that is down.
    expect(err.summary).toMatch(/cut off/i);
    expect(err.summary).not.toMatch(/HTTP/);
  });

  it('treats a JSON answer cut off in the middle as a truncation, not as an answer', async () => {
    // A half-object parses to nothing and the schema of the caller refuses it a
    // moment later, one attempt wasted. It is the room, so it is grown.
    const fake = await gateway((_model, _n, body) => (Number(body.max_tokens) >= 600
      ? { status: 200, content: '{"action":"forage","x":3,"y":4,"minutes":5}' }
      : { status: 200, content: '{"action":"fora', finishReason: 'length' }));
    const c = client(fake, { chain: parseChain('model-a') });
    const out = await c.complete([{ role: 'user', content: 'what next' }], { json: true, maxTokens: 120 }) as { content: string };
    expect(jsonFromText(out.content)).toMatchObject({ action: 'forage' });
    expect(fake.rooms).toEqual([120, 600]);
  });

  it('does not keep a failure as the state of the gateway once a model answers', async () => {
    // What the panel showed: "last error: truncated before answering" hours
    // after a truncation, while the chain was answering every question. An
    // attempt that failed is a log line; an *unanswered question* is an error.
    const fake = await gateway((model) => (model === 'head' ? { status: 500 } : { status: 200, content: 'ok' }));
    const c = client(fake, { chain: parseChain('head,tail') }, { random: () => 0.999 });
    const out = await c.complete([{ role: 'user', content: 'hello' }]) as { model: string };
    expect(out.model).toBe('tail');
    expect(c.metrics().failed).toBe(1);
    expect(c.metrics().lastError).toBeNull();
  });

  it('says one sentence when a question ends unanswered, and the log keeps the autopsy', async () => {
    const fake = await gateway(() => ({ status: 503 }));
    const c = client(fake, { chain: parseChain('model-a') }, { random: () => 0.999 });
    const err = await c.complete([{ role: 'user', content: 'hello' }]).catch((e: unknown) => e) as LlmUnavailable;
    expect(err.summary).toMatch(/no model answered after 1 attempt/);
    expect(err.reasons[0]).toContain('HTTP 503');
    expect(c.metrics().lastError).toBe(err.summary);
    // A sentence, not a transcript: the panel shows it beside the state of the
    // gateway, and three models of detail in that line is unreadable.
    expect(c.metrics().lastError!.length).toBeLessThanOrEqual(240);
  });
});
