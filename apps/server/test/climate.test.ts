import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PLAYER, weatherAt } from '@ais/world';
import { createServer, type ServerContext } from '../src/app';
import { createRuntime, prepareSave, stepRuntime } from '../src/sim';

/**
 * A hand from outside pushes the air of a place.
 *
 * What is proven here is the boundary and the trace, not a weather name: the act
 * is accepted only within the documented ceilings, it enters the *state* (so the
 * sky the server reports is the sky it simulates), it is a `WorldAction` with a
 * reversible flag and a chronicle event, it can be taken back by the hand that
 * made it or by an administrator, and it ends by itself when its time is over.
 * The body of the world reads the same air (proved in
 * `packages/world/test/climate.test.ts`); nothing here needs a model.
 */

const OWNER = 'owner@example.com';
const MEMBER = 'member@example.com';
const PASSWORD = 'a-longer-secret-9137';

let server: ServerContext;
let dir: string;
let cookie: string;
let memberCookie: string;

interface WorldStateOut {
  weather: { temperature: number; precipitation: number; cloud: number };
  forcings?: Array<{ id: string; field: string; delta: number; until: number }>;
  tick: number;
}

async function state(cookies = cookie): Promise<WorldStateOut> {
  const res = await server.app.inject({ method: 'GET', url: '/api/world/state', cookies: { ais_session: cookies } });
  return res.json() as WorldStateOut;
}

function force(payload: Record<string, unknown>, cookies = cookie) {
  return server.app.inject({ method: 'POST', url: '/api/world/force', cookies: { ais_session: cookies }, payload });
}

function unforce(id: string, cookies = cookie) {
  return server.app.inject({ method: 'DELETE', url: `/api/world/force/${encodeURIComponent(id)}`, cookies: { ais_session: cookies } });
}

async function login(email: string): Promise<string> {
  const res = await server.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password: 'default' } });
  const value = res.cookies.find((c) => c.name === 'ais_session')?.value ?? '';
  // Past the onboarding gate: the world's routes answer only to a session that
  // has chosen its own password.
  const changed = await server.app.inject({
    method: 'POST', url: '/api/auth/password', cookies: { ais_session: value },
    payload: { currentPassword: 'default', newPassword: PASSWORD },
  });
  expect(changed.statusCode).toBe(200);
  return value;
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'ais-climate-'));
  server = await createServer({
    dbFile: join(dir, 'world.db'),
    appSecret: 'test-secret-value-0123456789',
    seedFile: join(dir, 'no-seed-file.json'),
    logger: false,
  });
  cookie = await login(OWNER);
  memberCookie = await login(MEMBER);
});

afterAll(async () => {
  await server.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('the air of a place is state, and a hand may push it', () => {
  it('pushes the air the server reports, and leaves a record of the act', async () => {
    const rt = server.runtimes.get('society')!;
    const seed = rt.row.seed;
    const base = weatherAt(seed, 60, rt.spawn.x, rt.spawn.y, rt.spawn.height);

    const res = await force({ field: 'temperature', delta: 10, x: rt.spawn.x, y: rt.spawn.y, radiusTiles: 12, minutes: 180 });
    expect(res.statusCode).toBe(200);
    const out = res.json() as { forcing: { id: string; field: string; delta: number; until: number }; before: { temperature: number }; after: { temperature: number } };
    expect(out.forcing.field).toBe('temperature');
    expect(out.forcing.delta).toBe(10);
    // The published outcome is the air at full strength, not the ramp on the way.
    expect(out.after.temperature - out.before.temperature).toBeCloseTo(10, 3);

    // It is in the state, so the sky the browser is told to draw is pushed too.
    const listed = await state();
    expect(listed.forcings?.some((f) => f.id === out.forcing.id)).toBe(true);

    // Move the world to the middle of the perturbation: the air the state reports
    // is the base air plus the push, exactly as the world function computes it.
    rt.row.tick = 60;
    const moved = await state();
    expect(moved.weather.temperature).toBeCloseTo(base.temperature + 10, 3);

    // The act is a WorldAction with its provenance and its reversibility…
    const action = server.store.listWorldActions('society', 20).find((a) => a.kind === 'force');
    expect(action).toBeTruthy();
    expect(action!.reversible).toBe(1);
    expect(action!.user_id).toBeTruthy();
    const params = JSON.parse(action!.params) as { field: string; delta: number; x: number; y: number };
    expect(params).toMatchObject({ field: 'temperature', delta: 10, x: rt.spawn.x, y: rt.spawn.y });

    // …and it is history: the chronicle says the air was pushed, with what changed.
    const chronicle = await server.app.inject({ method: 'GET', url: '/api/chronicle?limit=50', cookies: { ais_session: cookie } });
    const events = (chronicle.json() as { events: Array<{ kind: string; data: Record<string, unknown> }> }).events;
    const climate = events.find((e) => e.kind === 'climate');
    expect(climate).toBeTruthy();
    expect(climate!.data.field).toBe('temperature');
    expect(climate!.data.delta).toBe(10);
  });

  it('refuses more air than a hand may push, and refuses the same air twice', async () => {
    const rt = server.runtimes.get('society')!;
    const at = { x: rt.spawn.x + 400, y: rt.spawn.y + 400 };
    const tooStrong = await force({ field: 'temperature', delta: PLAYER.FORCE_TEMP_MAX_K + 1, ...at });
    expect(tooStrong.statusCode).toBe(400);
    expect((tooStrong.json() as { error: string }).error).toBe('FORCE_TOO_STRONG');

    const tooSmall = await force({ field: 'wind', delta: 4, ...at, radiusTiles: PLAYER.FORCE_RADIUS_MIN_TILES - 1 });
    expect(tooSmall.statusCode).toBe(400);
    expect((tooSmall.json() as { error: string }).error).toBe('FORCE_RADIUS');

    const tooLong = await force({ field: 'wind', delta: 4, ...at, minutes: PLAYER.FORCE_MINUTES_MAX + 1 });
    expect(tooLong.statusCode).toBe(400);
    expect((tooLong.json() as { error: string }).error).toBe('FORCE_DURATION');

    const zero = await force({ field: 'wind', delta: 0, ...at });
    expect(zero.statusCode).toBe(400);

    const ok = await force({ field: 'wind', delta: 4, ...at });
    expect(ok.statusCode).toBe(200);
    const again = await force({ field: 'wind', delta: 4, ...at });
    expect(again.statusCode).toBe(429);
    expect((again.json() as { error: string }).error).toBe('FORCE_ALREADY');
    await unforce((ok.json() as { forcing: { id: string } }).forcing.id);
  });

  it('takes the perturbation back, and then the air is the planet’s again', async () => {
    const rt = server.runtimes.get('society')!;
    rt.row.tick = 600;
    const res = await force({ field: 'temperature', delta: -8, x: rt.spawn.x, y: rt.spawn.y });
    expect(res.statusCode).toBe(200);
    const id = (res.json() as { forcing: { id: string } }).forcing.id;
    // The first minutes are the ramp: move past it, and compare with the air the
    // same minute would have had without the push.
    rt.row.tick = 660;
    const base = weatherAt(rt.row.seed, 660, rt.spawn.x, rt.spawn.y, rt.spawn.height);
    expect((await state()).weather.temperature).toBeCloseTo(base.temperature - 8, 3);

    const back = await unforce(id);
    expect(back.statusCode).toBe(200);
    expect((await state()).forcings?.some((f) => f.id === id)).toBe(false);
    expect((await state()).weather.temperature).toBeCloseTo(base.temperature, 6);
    expect((await unforce(id)).statusCode).toBe(404);

    const action = server.store.listWorldActions('society', 40).find((a) => a.kind === 'unforce');
    expect(action).toBeTruthy();
  });

  it('only the hand that pushed it, or an administrator, may take it back', async () => {
    const rt = server.runtimes.get('society')!;
    const at = { x: rt.spawn.x + 900, y: rt.spawn.y - 900 };
    const res = await force({ field: 'humidity', delta: 0.2, ...at });
    expect(res.statusCode).toBe(200);
    const id = (res.json() as { forcing: { id: string } }).forcing.id;

    // A visitor who can watch the world is not the hand that pushed the air: an
    // act belongs to the hand that made it (or to the site administrator).
    const refused = await unforce(id, memberCookie);
    expect(refused.statusCode).toBe(403);
    expect((refused.json() as { error: string }).error).toBe('NOT_YOURS');

    expect((await unforce(id, cookie)).statusCode).toBe(200);
  });

  it('ends by itself when its time is over, and leaves no dead record in the state', async () => {
    const rt = server.runtimes.get('society')!;
    const at = { x: rt.spawn.x - 700, y: rt.spawn.y - 300 };
    const res = await force({ field: 'precipitation', delta: 12, ...at, minutes: PLAYER.FORCE_MINUTES_MIN });
    expect(res.statusCode).toBe(200);
    const id = (res.json() as { forcing: { id: string; until: number } }).forcing;
    // Past its end: the air is the seed's again and the record is swept by the
    // tick, because a perturbation that is over has no effect at all.
    rt.row.tick = id.until + 1;
    stepRuntime(rt);
    expect(rt.sim.forcings.some((f) => f.id === id.id)).toBe(false);
  });

  it('is in the snapshot: a reloaded world is under the same air', async () => {
    const rt = server.runtimes.get('society')!;
    rt.row.tick = 1200;
    const at = { x: rt.spawn.x + 120, y: rt.spawn.y + 120 };
    const res = await force({ field: 'temperature', delta: 5, ...at });
    expect(res.statusCode).toBe(200);
    const saved = prepareSave(rt);
    const reloaded = createRuntime(saved);
    expect(reloaded.sim.forcings).toEqual(rt.sim.forcings);
    expect(reloaded.sim.forceSeq).toBe(rt.sim.forceSeq);
    // And the air of the reloaded world at that place is the pushed air.
    const before = weatherAt(rt.row.seed, 1260, at.x, at.y);
    const after = weatherAt(rt.row.seed, 1260, at.x, at.y, undefined, reloaded.sim.forcings);
    expect(after.temperature - before.temperature).toBeCloseTo(5, 6);
  });
});
