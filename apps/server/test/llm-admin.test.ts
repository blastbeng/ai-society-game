import { createServer as createHttpServer, type Server } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type ServerContext } from '../src/app';
import { hashPassword } from '../src/auth';
import { Store } from '../src/db';

const OWNER = 'owner@example.com';
const OWNER_PASSWORD = 'a-longer-secret-owner-1';
const MEMBER = 'member@example.com';
const MEMBER_PASSWORD = 'a-longer-secret-member-2';
const WORLD_ADMIN = 'world-admin@example.test';
const WORLD_ADMIN_PASSWORD = 'a-longer-secret-admin-3';

let server: ServerContext;
let dir: string;
let dbFile: string;
let fake: { url: string; headers: Record<string, string>[]; close: () => Promise<void> };
let ownerCookie = '';
let memberCookie = '';
let worldAdminCookie = '';

async function login(email: string, password: string): Promise<{ status: number; cookie?: string; body: any }> {
  const res = await server.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password } });
  const cookie = res.cookies.find((c) => c.name === 'ais_session');
  return { status: res.statusCode, cookie: cookie?.value, body: res.json() };
}

async function onboard(email: string, password: string): Promise<string> {
  const first = await login(email, 'default');
  const changed = await server.app.inject({
    method: 'POST', url: '/api/auth/password',
    cookies: { ais_session: first.cookie! },
    payload: { currentPassword: 'default', newPassword: password },
  });
  expect(changed.statusCode).toBe(200);
  const second = await login(email, password);
  expect(second.status).toBe(200);
  return second.cookie!;
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'ais-llm-admin-'));
  dbFile = join(dir, 'world.db');
  server = await createServer({
    dbFile,
    appSecret: 'test-secret-value-0123456789',
    seedFile: join(dir, 'no-seed-file.json'),
    logger: false,
  });

  // A real OpenAI-compatible endpoint, so the test proves the header and the
  // probe end to end instead of trusting the client in isolation.
  const headers: Record<string, string>[] = [];
  const http: Server = createHttpServer((req, res) => {
    headers.push(Object.fromEntries(Object.entries(req.headers).map(([k, v]) => [k, String(v)])));
    if (req.method === 'GET' && (req.url || '').endsWith('/models')) {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ data: [{ id: 'probe-model' }, { id: 'second-model' }] }));
      return;
    }
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      const body = JSON.parse(raw || '{}') as { model?: string };
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ ok: true, model: body.model }) } }] }));
    });
  });
  await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve));
  const address = http.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  fake = {
    url: `http://127.0.0.1:${port}/v1`,
    headers,
    close: () => new Promise<void>((resolve) => http.close(() => resolve())),
  };

  // An administrator of a world who is not the master: it can run its world,
  // it cannot touch the game's own configuration.
  server.store.db.prepare(`
    INSERT INTO users (id, email, display_name, password_hash, role, status, must_change_password, totp_enabled, created_at, is_master)
    VALUES (?, ?, ?, ?, 'admin', 'active', 0, 0, ?, 0)
  `).run('u_world_admin', WORLD_ADMIN, 'World Admin', hashPassword(WORLD_ADMIN_PASSWORD), Date.now());

  ownerCookie = await onboard(OWNER, OWNER_PASSWORD);
  memberCookie = await onboard(MEMBER, MEMBER_PASSWORD);
  const adminLogin = await login(WORLD_ADMIN, WORLD_ADMIN_PASSWORD);
  expect(adminLogin.status).toBe(200);
  worldAdminCookie = adminLogin.cookie!;
}, 120_000);

afterAll(async () => {
  await fake?.close();
  await server.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('the master admin owns the gateway', () => {
  it('marks exactly one account as master, and says so in the session', async () => {
    const owner = await server.app.inject({ method: 'GET', url: '/api/auth/me', cookies: { ais_session: ownerCookie } });
    expect(owner.json().user.master).toBe(true);
    expect(owner.json().user.role).toBe('admin');
    const member = await server.app.inject({ method: 'GET', url: '/api/auth/me', cookies: { ais_session: memberCookie } });
    expect(member.json().user.master).toBe(false);
  });

  it('refuses the panel to a member and to a world administrator', async () => {
    for (const cookie of [memberCookie, worldAdminCookie]) {
      const res = await server.app.inject({ method: 'GET', url: '/api/admin/llm', cookies: { ais_session: cookie } });
      expect(res.statusCode).toBe(403);
      expect(res.json().error).toBe('MASTER_ONLY');
      const save = await server.app.inject({
        method: 'PUT', url: '/api/admin/llm', cookies: { ais_session: cookie },
        payload: { baseUrl: 'http://127.0.0.1:1/v1', timeoutMs: 1000, budgetPerMinute: 1, maxTokens: 64, jsonMode: true, chain: 'a', fastChain: 'a' },
      });
      expect(save.statusCode).toBe(403);
    }
  });

  it('lets the master save the configuration, and stores the key encrypted', async () => {
    const res = await server.app.inject({
      method: 'PUT', url: '/api/admin/llm', cookies: { ais_session: ownerCookie },
      payload: {
        baseUrl: fake.url,
        timeoutMs: 5_000,
        budgetPerMinute: 20,
        maxTokens: 700,
        jsonMode: true,
        chain: 'probe-model|second-model',
        fastChain: 'second-model',
        headers: { 'X-Test': '1', 'Cache-Control': 'no-store' },
        models: [{ id: 'probe-model', baseUrl: fake.url }],
        apiKey: 'sk-live-test-key-0123456789',
      },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.config.baseUrl).toBe(fake.url);
    expect(body.config.apiKeySet).toBe(true);
    expect(JSON.stringify(body)).not.toContain('sk-live-test-key-0123456789');
    // The required header cannot be turned off from the panel.
    expect(body.config.headers['Cache-Control']).toBeUndefined();
    expect(body.cachePolicy.generation).toBe('no-cache, no-store');
    expect(body.cachePolicy.catalogue).toBe('cache');
    expect(body.config.chainSpec).toBe('probe-model|second-model');

    // The key is at rest encrypted, not as plaintext in the settings table.
    const stored = server.store.getSetting('llm.secret') ?? '';
    expect(stored).not.toContain('sk-live-test-key-0123456789');
    expect(stored.startsWith('v1:')).toBe(true);
  });

  it('shares the configuration across worlds, present and future', async () => {
    server.store.db.prepare(`
      INSERT INTO worlds (id, name, seed, owner_id, tick, speed, paused, sim_state, created_at, updated_at)
      VALUES ('second', 'second', 7, 'u_world_admin', 0, 1, 0, '{}', ?, ?)
    `).run(Date.now(), Date.now());
    const res = await server.app.inject({ method: 'GET', url: '/api/admin/llm', cookies: { ais_session: ownerCookie } });
    expect(res.statusCode).toBe(200);
    expect(res.json().scope.shared).toBe(true);
    expect(res.json().scope.worlds).toBeGreaterThanOrEqual(2);

    // A second connection to the same database — what a restart sees — reads the
    // same setting: it is not held in the memory of one world.
    const other = new Store(dbFile);
    expect(other.getSetting('llm.config')).toContain('probe-model');
    other.close();
  });

  it('sends the cache header and probes a model through the API', async () => {
    fake.headers.length = 0;
    const res = await server.app.inject({
      method: 'POST', url: '/api/admin/llm/probe', cookies: { ais_session: ownerCookie },
      payload: { models: ['probe-model'] },
    });
    expect(res.statusCode).toBe(200);
    const result = res.json().results[0];
    expect(result.ok).toBe(true);
    expect(result.model).toBe('probe-model');
    // A probe is a generation: it must be a fresh answer, or it says nothing
    // about whether the model is answering at all.
    const sent = fake.headers.find((h) => h['cache-control'] === 'no-cache, no-store');
    expect(sent).toBeTruthy();
    expect(sent?.authorization).toBe('Bearer sk-live-test-key-0123456789');
    expect(sent?.['x-test']).toBe('1');
  });

  it('reads the catalogue from the OpenAI-compatible /models route', async () => {
    const res = await server.app.inject({ method: 'GET', url: '/api/admin/llm/catalogue', cookies: { ais_session: ownerCookie } });
    expect(res.statusCode).toBe(200);
    expect(res.json().models).toEqual(['probe-model', 'second-model']);
    expect(res.json().source).toContain('/models');
  });

  it('keeps a log the master can read, without prompts', async () => {
    const res = await server.app.inject({ method: 'GET', url: '/api/admin/llm/logs?limit=5', cookies: { ais_session: ownerCookie } });
    expect(res.statusCode).toBe(200);
    const entries = res.json().entries;
    expect(entries.length).toBeGreaterThan(0);
    expect(entries[0]).toHaveProperty('model');
    expect(JSON.stringify(entries)).not.toContain('sk-live-test-key');
  });

  it('keeps a provider surface as a surface, and refuses a wildcard that is not one', async () => {
    // A surface is legitimate configuration — it is expanded from the gateway's
    // own catalogue at request time (session 23) — so the panel must be able to
    // save one and get it back verbatim, unexpanded and unresolved.
    const ok = await server.app.inject({
      method: 'PUT', url: '/api/admin/llm', cookies: { ais_session: ownerCookie },
      payload: {
        baseUrl: fake.url, timeoutMs: 1000, budgetPerMinute: 1, maxTokens: 64, jsonMode: true,
        chain: 'groq/*', fastChain: 'second-model',
      },
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().config.chainSpec).toContain('groq/*');

    // What is refused is a wildcard that is not a surface at all: a `*` glued to
    // a name would reach the gateway as nothing and shorten the chain silently.
    const bad = await server.app.inject({
      method: 'PUT', url: '/api/admin/llm', cookies: { ais_session: ownerCookie },
      payload: {
        baseUrl: fake.url, timeoutMs: 1000, budgetPerMinute: 1, maxTokens: 64, jsonMode: true,
        chain: 'groq*', fastChain: 'second-model',
      },
    });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().error).toBe('INVALID_CHAIN');
  });

  it('keeps a provider key on its endpoint, and lets it go without lending the gateway key', async () => {
    // A second host, so "the provider" is really somebody else's endpoint and
    // not the gateway wearing another URL.
    const seen: Record<string, string>[] = [];
    const http: Server = createHttpServer((req, res) => {
      seen.push(Object.fromEntries(Object.entries(req.headers).map(([k, v]) => [k, String(v)])));
      let raw = '';
      req.on('data', (chunk) => { raw += chunk; });
      req.on('end', () => {
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }));
      });
    });
    await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve));
    const address = http.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    const providerUrl = `http://127.0.0.1:${port}/v1`;
    const table = [
      { id: 'probe-model', baseUrl: fake.url },
      { id: 'far-model', baseUrl: providerUrl },
    ];
    const base = {
      baseUrl: fake.url, timeoutMs: 5_000, budgetPerMinute: 20, maxTokens: 700, jsonMode: true,
      chain: 'probe-model|far-model', fastChain: 'second-model', models: table,
    };
    try {
      const save = await server.app.inject({
        method: 'PUT', url: '/api/admin/llm', cookies: { ais_session: ownerCookie },
        payload: { ...base, apiKey: 'sk-live-test-key-0123456789', endpoints: [{ baseUrl: providerUrl, apiKey: 'sk-provider-key' }] },
      });
      expect(save.statusCode).toBe(200);
      const rows = save.json().config.models as { id: string; keySource: string }[];
      expect(rows.find((row) => row.id === 'far-model')).toMatchObject({ keySource: 'own' });
      // The panel is told a key exists; the key itself never comes back.
      expect(JSON.stringify(save.json())).not.toContain('sk-provider-key');

      seen.length = 0;
      const probed = await server.app.inject({
        method: 'POST', url: '/api/admin/llm/probe', cookies: { ais_session: ownerCookie },
        payload: { models: ['far-model'] },
      });
      expect(probed.json().results[0].ok).toBe(true);
      expect(seen[0]?.authorization).toBe('Bearer sk-provider-key');

      // Removing the provider's key is a real operation: the endpoint is then
      // called without one, and the gateway's secret is not what it falls back to.
      const cleared = await server.app.inject({
        method: 'PUT', url: '/api/admin/llm', cookies: { ais_session: ownerCookie },
        payload: { ...base, endpoints: [{ baseUrl: providerUrl }] },
      });
      expect(cleared.statusCode).toBe(200);
      const after = cleared.json().config.models as { id: string; keySource: string }[];
      expect(after.find((row) => row.id === 'far-model')).toMatchObject({ keySource: 'none' });

      seen.length = 0;
      const keyless = await server.app.inject({
        method: 'POST', url: '/api/admin/llm/probe', cookies: { ais_session: ownerCookie },
        payload: { models: ['far-model'] },
      });
      expect(keyless.json().results[0].ok).toBe(true);
      expect(seen[0]?.authorization).toBeUndefined();
      expect(JSON.stringify(seen)).not.toContain('sk-live-test-key');
    } finally {
      await new Promise<void>((resolve) => http.close(() => resolve()));
    }
  }, 60_000);
});

describe('a world is run by its own administrator', () => {
  it('lets the owner rename the world and refuses a mere member', async () => {
    const member = await server.app.inject({
      method: 'POST', url: '/api/world/rename', cookies: { ais_session: memberCookie },
      payload: { name: 'not mine' },
    });
    expect(member.statusCode).toBe(403);

    const owner = await server.app.inject({
      method: 'POST', url: '/api/world/rename', cookies: { ais_session: ownerCookie },
      payload: { name: 'the green valley' },
    });
    expect(owner.statusCode).toBe(200);
    expect(owner.json().name).toBe('the green valley');
  });

  it('shows the world administrator that the will speaks, but not what it dials', async () => {
    const res = await server.app.inject({ method: 'GET', url: '/api/admin/will', cookies: { ais_session: worldAdminCookie } });
    expect(res.statusCode).toBe(200);
    expect(res.json().status.llm.chain).toEqual([]);
    expect(res.json().status.llm.models).toEqual({});
  });
});
