import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BODY } from '@ais/world';
import { createServer, type ServerContext } from '../src/app';
import type { WorldRuntime } from '../src/sim';

/**
 * The world can lose everybody, and it stays a world.
 *
 * What is checked here is the second way out of an empty world: a band that
 * **arrives** in the world that is already here. The seed, the ground, the water,
 * the weather, the records and the chronicle must be exactly what they were — the
 * point of the act is that it is not a reset — while people who have never lived
 * in this run walk in at the spawn, on the day the world has reached, and the
 * whole thing is journaled, chronicled and audited like every other act of a hand.
 */

const OWNER = 'owner@example.com';
const PASSWORD = 'a-longer-secret-9137';

let server: ServerContext;
let dir: string;
let cookie: string;
let rt: WorldRuntime;

interface StateOut {
  world: { id?: string; seed: number; tick: number; spawn: { x: number; y: number } };
  bodies: Array<{ id: string; alive: boolean }>;
  events: number;
  digest: string;
}

async function state(): Promise<StateOut> {
  const res = await server.app.inject({ method: 'GET', url: '/api/world/state', cookies: { ais_session: cookie } });
  return res.json() as StateOut;
}

function repopulate() {
  return server.app.inject({
    method: 'POST', url: '/api/world/repopulate', cookies: { ais_session: cookie }, payload: {},
  });
}

/** Kill everybody the way the world does: a cause, and the minute they fell. */
function dieOut(): void {
  const tick = rt.row.tick;
  for (const body of rt.sim.bodies) {
    if (body.cause) continue;
    body.cause = 'age';
    body.diedAt = tick;
    body.health = 0;
  }
  rt.sim.bodies = [...rt.sim.bodies];
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'ais-extinct-'));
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
  // The onboarding flag stands between a fresh account and the world; the
  // password act is what clears it (`default` is never a usable password).
  const changed = await server.app.inject({
    method: 'POST', url: '/api/auth/password', cookies: { ais_session: cookie },
    payload: { currentPassword: 'default', newPassword: PASSWORD },
  });
  expect(changed.statusCode).toBe(200);
  const st = await state();
  rt = server.runtimes.get(st.world.id ?? 'society')!;
  expect(rt).toBeTruthy();
  // A world with a band is not an empty world: the act must be refused.
  expect(st.bodies.some((b) => b.alive)).toBe(true);
});

afterAll(async () => {
  await server.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('an empty world is given people, and stays the world it was', () => {
  it('refuses to bring a band while somebody is still breathing', async () => {
    const res = await repopulate();
    expect(res.statusCode).toBe(409);
    expect((res.json() as { error: string }).error).toBe('NOT_EXTINCT');
  });

  it('walks a new band in, and touches nothing but the people', async () => {
    const before = await state();
    expect(before.bodies.every((b) => b.alive)).toBe(true);
    dieOut();
    // The state the client reads is the state the world has: nobody breathing.
    const dead = await state();
    expect(dead.bodies.every((b) => !b.alive)).toBe(true);
    const priorIds = new Set(dead.bodies.map((b) => b.id));
    const deadCount = dead.bodies.length;

    const res = await repopulate();
    expect(res.statusCode).toBe(200);
    const out = res.json() as { count: number; bodyIds: string[] };
    expect(out.count).toBe(BODY.BAND_SIZE);

    const after = await state();
    // People: the dead are still where they fell (the world does not erase its
    // history) and the new band is alive beside them.
    expect(after.bodies.length).toBe(deadCount + BODY.BAND_SIZE);
    expect(after.bodies.filter((b) => b.alive).length).toBe(BODY.BAND_SIZE);
    // The world itself: same seed, same clock, same chronicle — plus one arrival.
    expect(after.world.seed).toBe(before.world.seed);
    expect(after.world.tick).toBe(before.world.tick);
    expect(after.events).toBe(dead.events + 1);
    expect(after.digest).not.toBe(dead.digest);
    // The newcomers are people this run has never had, not the first band
    // breathing again under the same ids.
    for (const id of out.bodyIds) expect(priorIds.has(id)).toBe(false);
    expect(new Set(after.bodies.map((b) => b.id)).size).toBe(after.bodies.length);
  });

  it('records the arrival with its size, its place and the day it happened', () => {
    const events = server.store.listEventsOfKind(rt.row.id, 'arrival', 5);
    expect(events.length).toBe(1);
    const data = JSON.parse(events[0].data) as {
      size?: number; at?: { x: number; y: number }; day?: number; year?: number; actionId?: number;
    };
    expect(data.size).toBe(BODY.BAND_SIZE);
    expect(data.at).toEqual({ x: rt.spawn.x, y: rt.spawn.y });
    expect(typeof data.day).toBe('number');
    expect(typeof data.year).toBe('number');
    // The act is in the hand's journal with what it produced, and in the audit.
    const acts = server.store.listWorldActions(rt.row.id, 20);
    const arrival = acts.find((a) => a.kind === 'repopulate');
    expect(arrival).toBeTruthy();
    expect(JSON.parse(arrival!.outcome).count).toBe(BODY.BAND_SIZE);
    expect(data.actionId).toBe(arrival!.id);
  });

  it('refuses a second band once the world has people again', async () => {
    const res = await repopulate();
    expect(res.statusCode).toBe(409);
    expect((res.json() as { error: string }).error).toBe('NOT_EXTINCT');
  });
});
