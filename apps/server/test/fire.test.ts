import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FIRE, PLAYER, fireShape, groundFood, ignitionRefusal, stepBodies, tileAt, waterAt } from '@ais/world';
import { createServer, type ServerContext } from '../src/app';
import { stepRuntime, type WorldRuntime } from '../src/sim';

/**
 * A hand from outside sets the ground alight, and the world does the rest.
 *
 * The act is a spark and a place: the front's rate is read from the same air and
 * the same ground everything else reads, so a fire grows, stops at water, dies
 * in the rain and burns a body that stands in it — without a script, a weather
 * name or a table. What is checked here is the contract of the *act*: it is
 * journaled with its outcome, in the chronicle, reversible, refused with a
 * reason when the world cannot do it, and it advances the state of the world.
 */

const OWNER = 'owner@example.com';
const PASSWORD = 'a-longer-secret-9137';

let server: ServerContext;
let dir: string;
let cookie: string;
let rt: WorldRuntime;
let spawn = { x: 0, y: 0 };
let seed = 0;
const used: Array<{ x: number; y: number }> = [];

interface FireOut {
  fire: { id: string; x: number; y: number; dx: number; dy: number; windSpeed: number; radii: number[] };
  fuel: number;
  windSpeed: number;
  humidity: number;
  category: string;
}

/** Ground that carries a flame, at least `clear` tiles from water. */
function burnable(avoid: Array<{ x: number; y: number }> = []): { x: number; y: number } {
  for (let r = 6; r <= 260; r += 3) {
    for (let a = 0; a < 20; a++) {
      const ang = (a / 20) * Math.PI * 2 + r * 0.11;
      const x = Math.round(spawn.x + Math.cos(ang) * r);
      const y = Math.round(spawn.y + Math.sin(ang) * r);
      const tile = tileAt(seed, x, y);
      if (tile.water) continue;
      if (groundFood(tile.biome, tile.moisture, false) < 0.25) continue;
      let wet = false;
      for (let dy = -4; dy <= 4 && !wet; dy += 2) {
        for (let dx = -4; dx <= 4 && !wet; dx += 2) {
          if (waterAt(seed, x + dx, y + dy).kind) wet = true;
        }
      }
      if (wet) continue;
      if (avoid.some((p) => Math.hypot(p.x - x, p.y - y) < 60)) continue;
      return { x, y };
    }
  }
  return { x: spawn.x, y: spawn.y };
}

/**
 * A minute at which the air over this place would take a spark, from the same
 * `ignitionRefusal` the act uses. The world is a planet with weather: the test
 * moves the clock to a dry hour instead of pretending the air is dry.
 */
function dryMinute(x: number, y: number): number {
  let tick = rt.row.tick;
  for (let i = 0; i < 4 * 24 * 30; i++) {
    if (!ignitionRefusal(seed, tick, x, y)) return tick;
    tick += 30;
  }
  throw new Error('no dry minute in a month of this place');
}

function lightFire(payload: Record<string, unknown>) {
  return server.app.inject({
    method: 'POST', url: '/api/world/fire', cookies: { ais_session: cookie }, payload,
  });
}

async function state(): Promise<{
  world: { seed: number; spawn: { x: number; y: number }; tick: number };
  fires?: Array<{ id: string; x: number; y: number; radii: number[]; until: number | null }>;
  digest: string;
}> {
  const res = await server.app.inject({ method: 'GET', url: '/api/world/state', cookies: { ais_session: cookie } });
  return res.json() as never;
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'ais-fire-'));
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
  const changed = await server.app.inject({
    method: 'POST', url: '/api/auth/password', cookies: { ais_session: cookie },
    payload: { currentPassword: 'default', newPassword: PASSWORD },
  });
  expect(changed.statusCode).toBe(200);
  const st = await state();
  seed = st.world.seed;
  spawn = { x: st.world.spawn.x, y: st.world.spawn.y };
  rt = server.runtimes.get(st.world.id ?? 'society')!;
  expect(rt).toBeTruthy();
});

afterAll(async () => {
  await server.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('the ground burns, and the world reads it', () => {
  it('lights a fire from one place, and the record is state', async () => {
    const place = burnable(used);
    used.push(place);
    rt.row.tick = dryMinute(place.x, place.y);
    rt.sim.lastBodyTick = rt.row.tick;
    const before = await state();
    const res = await lightFire(place);
    expect(res.statusCode).toBe(200);
    const out = res.json() as FireOut;
    expect(out.fire.id).toBeTruthy();
    // The heading is the wind's, and it is a unit vector: the ellipse has a
    // direction because the air at the act had one.
    expect(Math.hypot(out.fire.dx, out.fire.dy)).toBeCloseTo(1, 6);
    expect(out.fire.radii).toHaveLength(FIRE.SECTORS);
    expect(Math.min(...out.fire.radii)).toBe(FIRE.SPARK_TILES);
    expect(out.fuel).toBeGreaterThan(FIRE.MIN_FUEL);
    const after = await state();
    expect(after.fires?.some((f) => f.id === out.fire.id)).toBe(true);
    // The state changed: the fire is in the digest.
    expect(after.digest).not.toBe(before.digest);
    // And it is history: the chronicle has the act, with the air it was lit in.
    const events = server.store.listEventsOfKind(rt.row.id, 'fire', 5);
    expect(events.length).toBeGreaterThan(0);
    expect((JSON.parse(events[0].data) as { state?: string }).state).toBe('lit');
    // The journal knows who, where and what it produced.
    const acts = server.store.listWorldActions(rt.row.id, 10);
    expect(acts.some((a) => a.kind === 'fire')).toBe(true);
  });

  it('refuses water, the same ground twice, and names the reason', async () => {
    const place = burnable(used);
    used.push(place);
    rt.row.tick = dryMinute(place.x, place.y);
    rt.sim.lastBodyTick = rt.row.tick;
    expect((await lightFire(place)).statusCode).toBe(200);
    // The same ground again, inside the cooldown. The minute has not moved, so
    // it is the act that is refused and not the weather.
    const again = await lightFire(place);
    expect(again.statusCode).toBe(429);
    expect((again.json() as { error: string }).error).toBe('TOO_SOON');

    // Water does not take a spark.
    let wet: { x: number; y: number } | null = null;
    for (let r = 2; r <= 300 && !wet; r += 2) {
      for (let a = 0; a < 24 && !wet; a++) {
        const ang = (a / 24) * Math.PI * 2;
        const x = Math.round(spawn.x + Math.cos(ang) * r);
        const y = Math.round(spawn.y + Math.sin(ang) * r);
        if (tileAt(seed, x, y).water) wet = { x, y };
      }
    }
    expect(wet).not.toBeNull();
    const res = await lightFire(wet!);
    expect(res.statusCode).toBe(409);
    expect((res.json() as { error: string }).error).toBe('WET_GROUND');
  });

  it('advances the front on its own, or puts it out with the weather', async () => {
    const live = rt.sim.fires.find((f) => f.until == null);
    expect(live).toBeTruthy();
    const before = Math.max(...live!.radii);
    let out: boolean = false;
    for (let i = 0; i < 240 && !out; i++) {
      const events = stepRuntime(rt);
      const fire = rt.sim.fires.find((f) => f.id === live!.id)!;
      if (fire.until != null) {
        out = true;
        // Going out is an event of the world, with the ground it took.
        const gone = events.find((e) => e.kind === 'fire');
        expect(gone).toBeTruthy();
        expect((gone!.data as { state?: string }).state).toBe('out');
      }
    }
    const fire = rt.sim.fires.find((f) => f.id === live!.id)!;
    // One of the two: the head moved, or the air stopped it. Never nothing.
    expect(fire.until != null || Math.max(...fire.radii) > before).toBe(true);
  });

  it('burns a body that stands in the flame front', () => {
    // A body placed on the ring of a running front, stepped one minute: the
    // physiology does the rest, and the chronicle is told once per burn.
    const place = burnable(used);
    used.push(place);
    rt.row.tick = dryMinute(place.x, place.y);
    const fire = {
      id: 'harness-fire', x: place.x, y: place.y, tick: rt.row.tick,
      dx: 1, dy: 0, windSpeed: 6, radii: new Array(FIRE.SECTORS).fill(6), until: null, by: 'test',
    };
    const body = rt.sim.bodies.find((b) => !b.cause);
    expect(body).toBeTruthy();
    const keep = { x: body!.x, y: body!.y, injury: body!.injury };
    // The head of the ellipse is `rAlong` tiles downwind; one tile behind it is
    // inside the flame front.
    const shape = fireShape(fire);
    const r = shape.reach - Math.min(1, FIRE.FRONT_TILES / 2);
    body!.x = fire.x + shape.dx * r;
    body!.y = fire.y + shape.dy * r;
    body!.injury = 0;
    rt.bodyWorld.now = rt.row.tick;
    rt.bodyWorld.setFires([fire]);
    expect(rt.bodyWorld.heatHere(Math.round(body!.x), Math.round(body!.y))).toBe(1);
    const events = stepBodies(rt.bodyWorld, [body!], rt.row.tick, 1);
    expect(body!.injury).toBeGreaterThan(0.02);
    expect(events.some((e) => e.kind === 'injury' && (e.data as { cause?: string }).cause === 'fire')).toBe(true);
    // Restored for the tests that follow: a burned body would change their state.
    body!.x = keep.x;
    body!.y = keep.y;
    body!.injury = keep.injury;
    body!.coreC = 37;
    body!.fear = 0;
    rt.bodyWorld.setFires(rt.sim.fires);
  });

  it('takes the fire back, and the ground is the ground the seed gives again', async () => {
    const fire = rt.sim.fires[0];
    expect(fire).toBeTruthy();
    const before = await state();
    const res = await server.app.inject({
      method: 'DELETE', url: `/api/world/fire/${encodeURIComponent(fire.id)}`, cookies: { ais_session: cookie },
    });
    expect(res.statusCode).toBe(200);
    const after = await state();
    expect(after.fires?.some((f) => f.id === fire.id)).toBe(false);
    // The act is journaled as reversed, and the ground it had taken is green again.
    const acts = server.store.listWorldActions(rt.row.id, 20);
    expect(acts.some((a) => a.kind === 'unfire')).toBe(true);
    const world = rt.bodyWorld;
    world.now = rt.row.tick;
    world.setFires(rt.sim.fires);
    expect(world.burntHere(fire.x, fire.y)).toBe(0);
    expect(after.digest).not.toBe(before.digest);
  });

  it('advertises the hand’s own limits, not the world’s', async () => {
    const res = await server.app.inject({ method: 'GET', url: '/api/world/player', cookies: { ais_session: cookie } });
    const payload = res.json() as { limits: Record<string, number> };
    expect(payload.limits.fireCooldownMinutes).toBe(PLAYER.FIRE_COOLDOWN_MINUTES);
    expect(payload.limits.fireActiveMax).toBe(PLAYER.FIRE_ACTIVE_MAX);
    expect(payload.limits.fireMaxPerDay).toBe(PLAYER.FIRE_MAX_PER_DAY);
  });
});
