import { createServer, type Server } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { LlmClient, LlmUnavailable, jsonFromText } from '../src/client';
import { DEFAULT_CHAIN, loadLlmConfig, parseChain, validateChain } from '../src/config';

interface Reply {
  status?: number;
  /** The `choices[0].message.content` of a 200. */
  content?: string;
  delayMs?: number;
  /** Raw body for a non-200, to exercise a provider's error shape. */
  raw?: unknown;
}

interface Fake {
  url: string;
  counts: Record<string, number>;
  close: () => Promise<void>;
  /** Requests that carried `response_format`. */
  jsonRequests: number;
  /** The headers of every request, in order: the cache header must always be there. */
  headers: Record<string, string>[];
}

const open: Fake[] = [];

async function gateway(route: (model: string, n: number, body: Record<string, unknown>) => Reply): Promise<Fake> {
  const counts: Record<string, number> = {};
  const fake: Fake = { url: '', counts, jsonRequests: 0, headers: [], close: async () => undefined };
  const server: Server = createServer((req, res) => {
    fake.headers.push(Object.fromEntries(Object.entries(req.headers).map(([k, v]) => [k, String(v)])));
    if (req.method === 'GET' && (req.url || '').endsWith('/models')) {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ data: [{ id: 'model-a' }, { id: 'model-b' }] }));
      return;
    }
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      const body = JSON.parse(raw || '{}') as Record<string, unknown> & { model?: string };
      const model = String(body.model || '');
      counts[model] = (counts[model] || 0) + 1;
      if (body.response_format) fake.jsonRequests++;
      const reply = route(model, counts[model], body);
      const send = (): void => {
        const status = reply.status ?? 200;
        res.statusCode = status;
        res.setHeader('content-type', 'application/json');
        if (status === 200) {
          res.end(JSON.stringify({ choices: [{ message: { content: reply.content ?? '' } }] }));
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
  it('reads the documented chain and skips a provider surface as a model id', () => {
    const cfg = loadLlmConfig({});
    expect(cfg.chain.length).toBeGreaterThanOrEqual(1);
    expect(cfg.baseUrl).toContain('http');
    // The default names three groups; the wildcard groups are placeholders.
    expect(DEFAULT_CHAIN.split(',')).toHaveLength(3);
    const parsed = parseChain('openrouter/free|ollama-cloud/*|groq/*,gpt4free/auto|gpt4free/free,synthetic/syn:small:text');
    expect(parsed.map((g) => g.map((m) => m.id))).toEqual([
      ['openrouter/free'],
      ['gpt4free/auto', 'gpt4free/free'],
      ['synthetic/syn:small:text'],
    ]);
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

  it('stops at the budget, and an identical question is answered from the cache', async () => {
    const fake = await gateway(() => ({ status: 200, content: '{"action":"idle"}' }));
    const c = client(fake, { budgetPerMinute: 2, chain: parseChain('model-a') });
    const first = await ask(c) as { via: string };
    expect(first.via).toBe('network');
    const second = await ask(c) as { via: string };
    expect(second.via).toBe('cache');
    expect(fake.counts['model-a']).toBe(1);
    // A different question is a different request; the budget is a real ceiling.
    await c.complete([{ role: 'user', content: 'another' }]);
    await expect(c.complete([{ role: 'user', content: 'a third' }])).rejects.toBeInstanceOf(LlmUnavailable);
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
    await expect(ask(c)).rejects.toThrow(/not configured/);
  });

  it('counts an empty answer as a failure, because an empty answer is not one', async () => {
    const fake = await gateway(() => ({ status: 200, content: '   ' }));
    const c = client(fake, { chain: parseChain('model-a') });
    await expect(ask(c)).rejects.toBeInstanceOf(LlmUnavailable);
    // One attempt: an empty answer is not retried, it is a failure to move on from.
    expect(c.metrics().models['model-a'].failures).toBe(1);
    await expect(ask(c)).rejects.toBeInstanceOf(LlmUnavailable);
    expect(c.metrics().models['model-a'].failures).toBe(2);
    expect(c.metrics().models['model-a'].blacklistedUntil).toBeGreaterThan(0);
  });
});

describe('the gateway is configuration the deployment shares', () => {
  it('always sends Cache-Control: cache, plus the headers the admin configured', async () => {
    const fake = await gateway(() => ({ status: 200, content: '{"ok":true}' }));
    // A differently-cased attempt to turn the cache off is dropped: the header
    // is part of the protocol of this deployment, not a preference.
    const c = client(fake, { headers: { 'X-World': 'society', 'cache-control': 'no-store' } });
    await ask(c);
    expect(fake.headers[0]['cache-control']).toBe('cache');
    expect(fake.headers[0]['x-world']).toBe('society');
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
    const summary = c.summary();
    expect(summary.apiKeySet).toBe(true);
    expect(summary.apiKeyMasked).not.toBe('test-key');
    expect(JSON.stringify(summary)).not.toContain('test-key');
  });

  it('refuses a provider surface typed into the panel, and accepts a real chain', () => {
    expect(validateChain('groq/*')).toMatchObject({ ok: false });
    expect(validateChain('a,b|c')).toEqual({ ok: true });
    expect(validateChain('a,,b')).toMatchObject({ ok: false });
  });
});
