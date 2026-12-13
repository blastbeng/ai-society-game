import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PLAYER, interpretClaim, ruleSignature, type ClaimContext, type Technique } from '@ais/world';
import { createServer, type ServerContext } from '../src/app';

/**
 * The player in the world: one person, one body, words and matter.
 *
 * What is proven here is the boundary the constitution draws, not a model's
 * prose: every account with access to the world can address any body; what comes
 * back is recorded as the body's memory and as a `WorldAction` with its outcome;
 * a refusal is an explained status, never a crash and never a silent success; and
 * a body's own stores decide what a gift can do — nothing is created for the
 * player. With no gateway configured (the test host has none) every answer is the
 * body layer's, which is also the proof that the chat works without the AI.
 */

const OWNER = 'owner@example.com';
const PASSWORD = 'a-longer-secret-9137';

let server: ServerContext;
let dir: string;
let cookie: string;
let giftedBody: string | null = null;

interface StateBody {
  id: string;
  alive: boolean;
  energy: number;
  water: number;
}

async function state(): Promise<{ bodies: StateBody[]; tick: number }> {
  const res = await server.app.inject({ method: 'GET', url: '/api/world/state', cookies: { ais_session: cookie } });
  return res.json() as { bodies: StateBody[]; tick: number };
}

function speak(bodyId: string, words: unknown, lang?: string) {
  return server.app.inject({
    method: 'POST', url: `/api/world/body/${bodyId}/speak`,
    cookies: { ais_session: cookie }, payload: { words, ...(lang ? { lang } : {}) },
  });
}

function gift(bodyId: string, kind: string) {
  return server.app.inject({
    method: 'POST', url: `/api/world/body/${bodyId}/gift`,
    cookies: { ais_session: cookie }, payload: { kind },
  });
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'ais-player-'));
  server = await createServer({
    dbFile: join(dir, 'world.db'),
    appSecret: 'test-secret-value-0123456789',
    seedFile: join(dir, 'no-seed-file.json'),
    logger: false,
  });
  const login = await server.app.inject({
    method: 'POST', url: '/api/auth/login', payload: { email: OWNER, password: 'default' },
  });
  cookie = login.cookies.find((c) => c.name === 'ais_session')?.value ?? '';
  // Past the onboarding gate: the world's routes answer only to a session that
  // has chosen its own password.
  const changed = await server.app.inject({
    method: 'POST', url: '/api/auth/password', cookies: { ais_session: cookie },
    payload: { currentPassword: 'default', newPassword: PASSWORD },
  });
  expect(changed.statusCode).toBe(200);
});

afterAll(async () => {
  await server.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('anybody with access to the world can speak to any body', () => {
  it('answers, and the exchange stays on the record', async () => {
    const bodies = (await state()).bodies.filter((b) => b.alive);
    expect(bodies.length).toBeGreaterThan(0);
    const target = bodies[0];

    const res = await speak(target.id, 'who are you?');
    expect(res.statusCode).toBe(200);
    const out = res.json() as { bodyId: string; said: string; answer: string; via: string; model: string | null; tick: number };
    expect(out.bodyId).toBe(target.id);
    expect(out.said).toBe('who are you?');
    expect(out.answer.length).toBeGreaterThan(0);
    // No gateway is configured on this host, so the body layer answered: the
    // conversation exists with the chain off, which is the contract.
    expect(out.via).toBe('fallback');
    expect(out.model).toBeNull();
    // A body cannot be told what it is: nothing said mentions the machinery.
    expect(out.answer).not.toMatch(/game|player|model|simulation|JSON/i);

    const conversation = await server.app.inject({
      method: 'GET', url: `/api/world/body/${target.id}/conversation`,
      cookies: { ais_session: cookie },
    });
    expect(conversation.statusCode).toBe(200);
    const rows = (conversation.json() as { exchanges: Array<{ said: string; answer: string }> }).exchanges;
    expect(rows.at(-1)!.said).toBe('who are you?');
    expect(rows.at(-1)!.answer).toBe(out.answer);

    // The act is a `WorldAction` with its outcome, not a line in a log.
    const action = server.store.listWorldActions('society', 10).find((a) => a.kind === 'speak' && a.body_id === target.id);
    expect(action).toBeTruthy();
    const outcome = JSON.parse(action!.outcome) as { answer: string; via: string };
    expect(outcome.answer).toBe(out.answer);
    expect(outcome.via).toBe('fallback');
    expect(action!.user_id).toBeTruthy();
    expect(action!.reversible).toBe(0);
  });

  it('refuses silence, an over-long line and a body that does not exist', async () => {
    const target = (await state()).bodies.find((b) => b.alive)!;
    expect((await speak(target.id, '   ')).statusCode).toBe(400);
    expect((await speak(target.id, 'x'.repeat(PLAYER.SPEAK_MAX_CHARS + 1))).statusCode).toBe(400);
    expect((await speak('no-such-body', 'hello')).statusCode).toBe(404);
  });

  it('asks one question at a time: the same body is not addressed twice in a minute', async () => {
    const bodies = (await state()).bodies.filter((b) => b.alive);
    const target = bodies.find((b) => b.id !== bodies[0].id) ?? bodies[1];
    const first = await speak(target.id, 'are you hungry?');
    // Whichever minute the world is in, the first word to this body is free.
    expect([200, 429]).toContain(first.statusCode);
    if (first.statusCode !== 200) return;
    const second = await speak(target.id, 'and now?');
    expect(second.statusCode).toBe(429);
    const refusal = second.json() as { error: string; minutes: number };
    expect(refusal.error).toBe('TOO_SOON');
    expect(refusal.minutes).toBeGreaterThanOrEqual(0);
  });

  it('is not open to a visitor without a session', async () => {
    const target = (await state()).bodies.find((b) => b.alive)!;
    const anon = await server.app.inject({
      method: 'POST', url: `/api/world/body/${target.id}/speak`, payload: { words: 'hello' },
    });
    expect(anon.statusCode).toBe(401);
  });

  it('publishes the limits it applies, so a control can say what it may do', async () => {
    const res = await server.app.inject({ method: 'GET', url: '/api/world/player', cookies: { ais_session: cookie } });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { budget: { left: number; perMinute: number }; limits: Record<string, number> };
    expect(body.limits.speakMaxChars).toBe(PLAYER.SPEAK_MAX_CHARS);
    expect(body.limits.giftCooldownMinutes).toBe(PLAYER.GIFT_COOLDOWN_MINUTES);
    expect(body.budget.perMinute).toBe(PLAYER.ACTIONS_PER_MINUTE);
    expect(body.budget.left).toBeGreaterThanOrEqual(0);
  });
});

/** An idea that raises matter but never fires on its own: held, not acted on. */
function raisingIdea(): Technique {
  const claim = {
    kind: 'raising',
    label: '',
    // Never true on the world, so the body simply holds it: the request is the
    // only thing that would make it build, which is exactly what is under test.
    when: { fact: 'air.temperature', op: 'gt', value: 999 },
    then: [{ op: 'create', record: 'structure', matterKg: 600, spanTiles: 1 }],
    cost: [{ target: 'energyKcal', amount: 40 }],
  };
  const ctx: ClaimContext = { id: 'claim-order-1', agent: 'test', tick: 0, place: { x: 0, y: 0 }, via: 'model', known: [] };
  const verdict = interpretClaim(claim, ctx);
  expect(verdict.reason).toBeNull();
  return verdict.technique!;
}

function order(payload: unknown) {
  return server.app.inject({
    method: 'POST', url: '/api/world/order', cookies: { ais_session: cookie }, payload: payload as object,
  });
}

describe('the hand can ask for work, and only for what the world already holds', () => {
  it('refuses an idea nobody invented instead of inventing it', async () => {
    const res = await order({ x: 0, y: 0, idea: 'no-such-idea' });
    expect(res.statusCode).toBe(404);
    expect((res.json() as { error: string }).error).toBe('NO_IDEA');
    // Malformed asks are refused by the schema before the act runs.
    expect((await order({ x: 1, y: 1 })).statusCode).toBe(400);
  });

  it('writes a standing request, refuses one too soon, and takes it back on demand', async () => {
    const rt = server.runtimes.get('society')!;
    const body = rt.sim.bodies.find((b) => !b.cause) ?? rt.sim.bodies[0];
    const idea = raisingIdea();
    body.techniques.push(idea);
    const signature = ruleSignature(idea.rule);
    const at = { x: Math.round(body.x), y: Math.round(body.y) };

    const res = await order({ ...at, idea: signature });
    expect(res.statusCode).toBe(200);
    const out = res.json() as { order: { id: string; signature: string; authorId: string }; plan: { matterKg: number } };
    expect(out.order.signature).toBe(signature);
    expect(out.order.authorId).toBeTruthy();
    expect(out.plan.matterKg).toBe(600);
    // The request is state: it is in the runtime the snapshot saves.
    expect(rt.sim.orders.some((o) => o.id === out.order.id)).toBe(true);

    // One hand asks at a time: the next ask this minute is refused as too soon.
    const tooSoon = await order({ ...at, idea: signature });
    expect(tooSoon.statusCode).toBe(429);
    expect((tooSoon.json() as { error: string }).error).toBe('TOO_SOON');

    // Taking it back removes the standing request; a gone one is a 404.
    const url = `/api/world/order/${encodeURIComponent(out.order.id)}`;
    const back = await server.app.inject({ method: 'DELETE', url, cookies: { ais_session: cookie } });
    expect(back.statusCode).toBe(200);
    expect(rt.sim.orders.some((o) => o.id === out.order.id)).toBe(false);
    const again = await server.app.inject({ method: 'DELETE', url, cookies: { ais_session: cookie } });
    expect(again.statusCode).toBe(404);
    expect((again.json() as { error: string }).error).toBe('ORDER_NOT_FOUND');
  });

  it('is not open to a visitor without a session', async () => {
    const anon = await server.app.inject({ method: 'POST', url: '/api/world/order', payload: { x: 0, y: 0, idea: 'x' } });
    expect(anon.statusCode).toBe(401);
  });
});

describe('a gift is matter, and the body decides what it can take', () => {
  it('fills a body that has room, and never more than the body holds', async () => {
    const bodies = (await state()).bodies.filter((b) => b.alive);
    const dry = bodies.find((b) => b.water < 0.9) ?? bodies[0];
    giftedBody = dry.id;
    const before = (await state()).bodies.find((b) => b.id === dry.id)!;

    const res = await gift(dry.id, 'water');
    expect(res.statusCode).toBe(200);
    const out = res.json() as { absorbed: number; unit: string; energy: number; water: number };
    expect(out.unit).toBe('l');
    expect(out.absorbed).toBeGreaterThan(0);
    expect(out.absorbed).toBeLessThanOrEqual(PLAYER.GIFT_WATER_L_MAX);
    // The body's stores moved, and never past what it can hold.
    const after = (await state()).bodies.find((b) => b.id === dry.id)!;
    expect(after.water).toBeGreaterThanOrEqual(before.water);
    expect(after.water).toBeLessThanOrEqual(1);

    // Matter is not repeatable on demand: the same body again is too soon.
    const again = await gift(dry.id, 'water');
    expect(again.statusCode).toBe(429);
    expect((again.json() as { error: string }).error).toBe('TOO_SOON');
  }, 60_000);

  it('will not put more into the world than the day allows', async () => {
    // One delivery per body per hour, food or water alike: the body that was
    // already given something is a body this loop must not count again.
    const bodies = (await state()).bodies.filter((b) => b.alive && b.energy < 0.9 && b.id !== giftedBody);
    const perGift = PLAYER.GIFT_KCAL;
    const maxGifts = Math.floor(PLAYER.GIFT_BUDGET_KCAL_PER_DAY / perGift);
    let fed = 0;
    let refusedForBudget = 0;
    for (const body of bodies.slice(0, maxGifts + 2)) {
      const res = await gift(body.id, 'food');
      if (res.statusCode === 200) {
        fed += 1;
        const out = res.json() as { absorbed: number; unit: string };
        expect(out.unit).toBe('kcal');
        expect(out.absorbed).toBeGreaterThan(0);
      } else {
        const code = (res.json() as { error: string }).error;
        expect(['BUDGET_SPENT', 'BODY_FULL', 'RATE_LIMITED', 'TOO_SOON']).toContain(code);
        if (code === 'BUDGET_SPENT') refusedForBudget += 1;
      }
    }
    // The budget is a ceiling on matter, not a suggestion: no more than a day's
    // calories can be handed over, whatever the number of bodies asking.
    expect(fed).toBeLessThanOrEqual(maxGifts);
    if (fed === maxGifts) expect(refusedForBudget).toBeGreaterThan(0);
  }, 120_000);
});

describe('a dead body takes nothing and says nothing', () => {
  it('refuses words and matter with the one reason there is', async () => {
    const rt = server.runtimes.get('society');
    expect(rt).toBeTruthy();
    const body = rt!.sim.bodies.find((b) => !b.cause)!;
    body.cause = 'exposure';
    const said = await speak(body.id, 'can you hear me?');
    expect(said.statusCode).toBe(409);
    expect((said.json() as { error: string }).error).toBe('BODY_DEAD');
    const matter = await gift(body.id, 'food');
    expect(matter.statusCode).toBe(409);
    expect((matter.json() as { error: string }).error).toBe('BODY_DEAD');
  });
});
