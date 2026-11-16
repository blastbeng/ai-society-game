import { mkdtempSync, rmSync } from 'node:fs';
import { createServer as createHttpServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type ServerContext } from '../src/app';

/**
 * Which mind answers a body, when one of them only says good morning.
 *
 * Measured live on the deployment: the fast chain's 7B model answered "chi sei e
 * dove posso trovare acqua?" with "Ciao, sono bene, grazie e tu?" — in the right
 * language, in character, and about nothing that was asked — while the same
 * model answered the same body's English question with the body's own remembered
 * cold night. What is proven here is the *choice*, not a model's taste: when a
 * line answers nothing, the next mind is asked and its answer is the one the
 * player reads; when no mind answers, the first line that at least spoke is kept
 * rather than replaced by a reflex; and a greeting answered by a greeting is an
 * answer, so nobody is asked twice for it.
 */

const OWNER = 'owner@example.com';
const PASSWORD = 'a-longer-secret-9137';

const COURTESY = 'Ciao, sono bene, grazie e tu?';
const ABOUT_WATER = "L'acqua è oltre la collina, dove il ruscello scende.";
const SHRUG = 'Va bene, ci vediamo.';

let server: ServerContext;
let dir: string;
let cookie: string;
let fake: { url: string; asked: string[]; close: () => Promise<void> };

async function speak(bodyId: string, words: string, lang = 'it') {
  return server.app.inject({
    method: 'POST', url: `/api/world/body/${bodyId}/speak`,
    cookies: { ais_session: cookie }, payload: { words, lang },
  });
}

async function bodies(): Promise<string[]> {
  const res = await server.app.inject({ method: 'GET', url: '/api/world/state', cookies: { ais_session: cookie } });
  return (res.json() as { bodies: Array<{ id: string; alive: boolean }> }).bodies.filter((b) => b.alive).map((b) => b.id);
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'ais-chat-'));
  server = await createServer({
    dbFile: join(dir, 'world.db'),
    appSecret: 'test-secret-value-0123456789',
    seedFile: join(dir, 'no-seed-file.json'),
    logger: false,
  });

  // A real OpenAI-compatible endpoint: two models, one that only greets and one
  // that answers about the water when it is asked about the water.
  const asked: string[] = [];
  const http: Server = createHttpServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      const body = JSON.parse(raw || '{}') as { model?: string; messages?: Array<{ content?: string }> };
      asked.push(String(body.model));
      const said = (body.messages ?? []).map((m) => m.content ?? '').join(' ');
      const content = body.model === 'answering-model'
        ? (/acqua/i.test(said) ? ABOUT_WATER : SHRUG)
        : (body.model === 'shrug-model' ? SHRUG : COURTESY);
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ choices: [{ message: { content }, finish_reason: 'stop' }] }));
    });
  });
  await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve));
  const address = http.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  fake = {
    url: `http://127.0.0.1:${port}/v1`,
    asked,
    close: () => new Promise<void>((resolve) => http.close(() => resolve())),
  };

  const login = await server.app.inject({
    method: 'POST', url: '/api/auth/login', payload: { email: OWNER, password: 'default' },
  });
  cookie = login.cookies.find((c) => c.name === 'ais_session')?.value ?? '';
  const changed = await server.app.inject({
    method: 'POST', url: '/api/auth/password', cookies: { ais_session: cookie },
    payload: { currentPassword: 'default', newPassword: PASSWORD },
  });
  expect(changed.statusCode).toBe(200);

  // Two *groups*, in order: the courtesy is asked first, always.
  const saved = await server.app.inject({
    method: 'PUT', url: '/api/admin/llm', cookies: { ais_session: cookie },
    payload: {
      baseUrl: fake.url,
      timeoutMs: 5_000,
      budgetPerMinute: 60,
      maxTokens: 700,
      jsonMode: true,
      chain: 'courtesy-model,answering-model',
      fastChain: 'courtesy-model,answering-model',
      models: [{ id: 'courtesy-model', baseUrl: fake.url }, { id: 'answering-model', baseUrl: fake.url }],
      apiKey: 'sk-test-key-0123456789',
    },
  });
  expect(saved.statusCode).toBe(200);
}, 180_000);

afterAll(async () => {
  await fake?.close();
  await server.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('a courtesy is not an answer to a question about water', () => {
  it('asks another mind, and shows what that one said', async () => {
    const [target] = await bodies();
    const res = await speak(target, 'chi sei e dove posso trovare acqua?');
    expect(res.statusCode).toBe(200);
    const out = res.json() as { answer: string; via: string; model: string | null; reason: string | null };
    expect(out.via).toBe('network');
    expect(out.model).toBe('answering-model');
    expect(out.answer).toBe(ABOUT_WATER);
    expect(out.answer).not.toBe(COURTESY);
    // Both minds were asked, in the order the chain gave them.
    expect(fake.asked.slice(-2)).toEqual(['courtesy-model', 'answering-model']);
  });

  it('keeps the first line that at least spoke when no mind answers', async () => {
    const [, second] = await bodies();
    const res = await speak(second, 'chi sei e dove posso trovare riparo?');
    expect(res.statusCode).toBe(200);
    const out = res.json() as { answer: string; via: string; model: string | null; reason: string | null };
    // No model shares a word with the question, so the courtesy is kept — the
    // chain answered, and its line is what the world has to say. A reflex would
    // be the engine's prose, not the body's conversation.
    expect(out.via).toBe('network');
    expect(out.model).toBe('courtesy-model');
    expect(out.answer).toBe(COURTESY);
    expect(out.reason).toBe('unanswered');
  });

  it('does not spend a second mind on a greeting answered by a greeting', async () => {
    const list = await bodies();
    const target = list[2] ?? list[0];
    const before = fake.asked.length;
    const res = await speak(target, 'ciao, come stai?');
    expect(res.statusCode).toBe(200);
    const out = res.json() as { answer: string; via: string; model: string | null };
    expect(out.via).toBe('network');
    expect(out.model).toBe('courtesy-model');
    expect(out.answer).toBe(COURTESY);
    // One question, one mind: the greeting had no long word to answer.
    expect(fake.asked.length - before).toBe(1);
  });
});
