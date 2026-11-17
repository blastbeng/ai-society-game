import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WORLD, eruptionInBucket, eruptionsBorn, heightAt, heightWith, ventDeltaAt } from '@ais/world';
import { createServer, type ServerContext } from '../src/app';
import { stepRuntime, type WorldRuntime } from '../src/sim';

/**
 * An eruption, opened by a hand and opened by the world.
 *
 * The act invents no state: a vent is a `GroundShift` with a cone in it, so the
 * mountain is in the elevation field every reader already reads — the tiles, the
 * water, the walk, the drawing — and it can be taken back through the ground's
 * own route. What is checked here is that contract: a cone that stands *up* with
 * a summit cut out of its own top, the apron that runs down the fall line, the
 * ledger the record keeps, the wound at the mouth, the refusals, and the world
 * opening its own vents from the seed alone on ground its own generator called
 * volcanic.
 */

const OWNER = 'owner@example.com';
const PASSWORD = 'a-longer-secret-9137';

let server: ServerContext;
let dir: string;
let cookie: string;
let rt: WorldRuntime;
let spawn = { x: 0, y: 0 };
let seed = 0;

interface StateOut {
  world: { seed: number; spawn: { x: number; y: number }; tick: number };
  ground?: Array<{
    id: string; x: number; y: number; dropM: number;
    vent?: { coneM: number; craterM: number; liftedM3: number; returnedM3: number; flowDX: number; flowDY: number };
  }>;
  digest: string;
}

interface EruptOut {
  eruption: { x: number; y: number; liftedM3: number };
  shift: { id: string; x: number; y: number; dropM: number };
  field: { cx: number; cy: number; coneM: number; coneTiles: number; craterM: number; flowX: number; flowY: number; flowTiles: number };
  fires: Array<{ id: string }>;
  hits: Array<{ bodyId: string; injury: number }>;
}

async function state(): Promise<StateOut> {
  const res = await server.app.inject({ method: 'GET', url: '/api/world/state', cookies: { ais_session: cookie } });
  return res.json() as never;
}

function erupt(payload: Record<string, unknown>) {
  return server.app.inject({
    method: 'POST', url: '/api/world/erupt', cookies: { ais_session: cookie }, payload,
  });
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'ais-erupt-'));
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
  // This world is moulded on a seed measured to hold volcanic ground inside its
  // own reach (7 331: seventeen vents over four hundred days, the first on day
  // 62). The world's own mouth is the planet's answer, and a world whose region
  // holds none is a world that does not erupt — which is a fact about that
  // world, not a thing to fake. The shipped world is one of those; this test
  // needs a world that does.
  const reset = await server.app.inject({
    method: 'POST', url: '/api/world/reset', cookies: { ais_session: cookie }, payload: { seed: 7_331 },
  });
  expect(reset.statusCode).toBe(200);
  const st = await state();
  seed = st.world.seed;
  spawn = { x: st.world.spawn.x, y: st.world.spawn.y };
  rt = server.runtimes.get('society')!;
  expect(rt).toBeTruthy();
});

afterAll(async () => {
  await server.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('a vent brings matter up, and the world reads the mountain it leaves', () => {
  it('writes a vent into the state, the journal and the chronicle', async () => {
    const before = await state();
    const res = await erupt({ x: spawn.x + 16, y: spawn.y - 11, liftedM3: 3_000_000 });
    expect(res.statusCode).toBe(200);
    const out = res.json() as EruptOut;
    expect(out.shift.id).toBeTruthy();
    expect(out.eruption.liftedM3).toBe(3_000_000);
    // The record is a vent and not a bowl: it carries the cone, the hollow and
    // the apron, and the ground at the vent rose by what is left of the cone.
    expect(out.shift.dropM).toBeGreaterThan(0);
    expect(out.field.coneM).toBeGreaterThan(out.field.craterM);
    expect(out.field.coneTiles).toBeGreaterThan(1);
    expect(out.field.flowTiles).toBeGreaterThan(out.field.coneTiles);

    const after = await state();
    const shift = (after.ground ?? []).find((s) => s.id === out.shift.id);
    expect(shift).toBeTruthy();
    expect(shift!.vent).toBeTruthy();
    // The ledger is in the state: what came up, and what went back down.
    expect(shift!.vent!.liftedM3).toBe(3_000_000);
    expect(shift!.vent!.returnedM3).toBeGreaterThan(0);
    expect(shift!.vent!.returnedM3).toBeLessThan(3_000_000);
    // The moved ground is in the digest, so a replay holds the same world.
    expect(after.digest).not.toBe(before.digest);

    const acts = server.store.listWorldActions(rt.row.id, 20);
    const act = acts.find((a) => a.kind === 'erupt');
    expect(act).toBeTruthy();
    const outcome = JSON.parse(act!.outcome) as {
      shiftId?: string; coneM?: number; coneTiles?: number; returnedM3?: number; flowTiles?: number;
    };
    expect(outcome.shiftId).toBe(out.shift.id);
    expect(outcome.coneM).toBeGreaterThan(0);
    expect(outcome.coneTiles).toBeGreaterThan(1);
    expect(outcome.returnedM3).toBeGreaterThan(0);
    expect(act!.reversible).toBe(1);

    const events = server.store.listEventsOfKind(rt.row.id, 'vent', 5);
    expect(events.length).toBeGreaterThan(0);
    const data = JSON.parse(events[0].data) as { liftedM3?: number; coneM?: number; returnedM3?: number };
    expect(data.liftedM3).toBe(3_000_000);
    expect(data.coneM).toBeGreaterThan(0);
    expect(data.returnedM3).toBeGreaterThan(0);
  });

  it('really stands the ground up, and cuts its own summit out of the cone', async () => {
    const out = (await erupt({ x: spawn.x - 30, y: spawn.y + 24, liftedM3: 4_000_000 })).json() as EruptOut;
    // This vent alone: the ground the previous acts of this file left is their
    // own, and what is being measured here is one cone.
    const one = rt.sim.ground.filter((s) => s.id === out.shift.id);
    const { cx, cy } = out.field;
    const atVent = heightWith(seed, cx, cy, one) - heightAt(seed, cx, cy);
    // The ground at the mouth is the cone as it stands: the cone less the summit.
    expect(atVent).toBeGreaterThan(10);
    expect(atVent).toBeLessThanOrEqual(out.field.coneM + 0.001);
    // A tile on the cone's flank is lower than the mouth, and one at the rim of
    // the bell is the planet's own ground to the metre.
    const flank = Math.round(out.field.coneTiles * 0.6);
    expect(ventDeltaAt(out.field, cx + flank, cy)).toBeLessThan(atVent);
    const rim = Math.ceil(out.field.coneTiles) + 1;
    expect(ventDeltaAt(out.field, cx + rim, cy)).toBe(0);
    // And the apron is laid where the flow ran, thin and positive: the matter
    // that came out of the mouth is on the ground it crossed. (That it ran
    // *downhill* is the world test's, on ground that has a fall line; on a plain
    // the seed picks the direction, as it does for a storm's path.)
    const fx = Math.round(cx + out.field.flowX);
    const fy = Math.round(cy + out.field.flowY);
    const onApron = heightWith(seed, fx, fy, one) - heightAt(seed, fx, fy);
    expect(onApron).toBeGreaterThan(0);
    expect(onApron).toBeLessThan(atVent);
  });

  it('takes the mountain back through the ground’s own route', async () => {
    const st = await state();
    const shift = (st.ground ?? []).find((s) => s.vent)!;
    expect(shift).toBeTruthy();
    const heightBefore = heightWith(seed, shift.x, shift.y, rt.sim.ground);
    const res = await server.app.inject({
      method: 'DELETE', url: `/api/world/ground/${encodeURIComponent(shift.id)}`, cookies: { ais_session: cookie },
    });
    expect(res.statusCode).toBe(200);
    const after = await state();
    expect((after.ground ?? []).some((s) => s.id === shift.id)).toBe(false);
    // The ground is the planet's again where the cone stood.
    expect(heightWith(seed, shift.x, shift.y, rt.sim.ground)).toBeCloseTo(heightAt(seed, shift.x, shift.y), 6);
    expect(heightBefore).toBeGreaterThan(heightAt(seed, shift.x, shift.y) + 1);
  });

  it('wounds the bodies at the mouth, and says how many', async () => {
    const body = rt.sim.bodies.find((b) => !b.cause);
    expect(body).toBeTruthy();
    const keep = { x: body!.x, y: body!.y, injury: body!.injury, health: body!.health };
    body!.x = spawn.x + 90;
    body!.y = spawn.y + 90;
    body!.injury = 0;
    body!.health = 1;
    const res = await erupt({ x: body!.x, y: body!.y, liftedM3: 400_000 });
    expect(res.statusCode).toBe(200);
    const out = res.json() as EruptOut;
    expect(out.hits.some((h) => h.bodyId === body!.id)).toBe(true);
    expect(body!.injury).toBeGreaterThan(0);
    expect(body!.health).toBeLessThan(1);
    body!.x = keep.x;
    body!.y = keep.y;
    body!.injury = keep.injury;
    body!.health = keep.health;
  });

  it('refuses a volume the hand may not bring, and a place out of reach', async () => {
    const tooSmall = await erupt({ x: spawn.x, y: spawn.y, liftedM3: 1 });
    expect(tooSmall.statusCode).toBe(400);
    expect((tooSmall.json() as { error: string }).error).toBe('ERUPT_VOLUME');

    const tooBig = await erupt({ x: spawn.x, y: spawn.y, liftedM3: 1e12 });
    expect(tooBig.statusCode).toBe(400);
    expect((tooBig.json() as { error: string }).error).toBe('ERUPT_VOLUME');

    const far = await erupt({ x: spawn.x + 50_000, y: spawn.y });
    expect(far.statusCode).toBe(400);
    expect((far.json() as { error: string }).error).toBe('ERUPT_TOO_FAR');
  });

  it('opens its own vent on the minute it crosses into the bucket, with nobody acting', async () => {
    // Find a season that holds one: the world only erupts where its own ground
    // is volcanic, so whether a given season has a vent is the planet's answer.
    const eruptions = eruptionsBorn(seed, rt.row.tick, rt.row.tick + 400 * 1_440, spawn);
    expect(eruptions.length).toBeGreaterThan(0);
    const next = eruptions[0];
    const bucket = Math.round(next.tick / WORLD.ERUPT_BUCKET_MINUTES);
    expect(eruptionInBucket(seed, bucket, spawn)?.tick).toBe(next.tick);

    const actsBefore = server.store.listWorldActions(rt.row.id, 100).length;
    rt.row.tick = next.tick - 0.01;
    const events = stepRuntime(rt);
    const opened = events.find((e) => e.kind === 'vent');
    expect(opened).toBeTruthy();
    expect((opened!.data as { by?: string }).by).toBe('world');
    const id = `vent-${seed.toString(36)}-${bucket}`;
    const shift = rt.sim.ground.find((s) => s.id === id);
    expect(shift).toBeTruthy();
    expect(shift!.vent).toBeTruthy();
    // Nothing of the hand is in it, and the world did not rewrite the journal.
    expect(server.store.listWorldActions(rt.row.id, 100).length).toBe(actsBefore);

    // One more step inside the same bucket does not open the same vent twice.
    rt.row.tick = next.tick + 0.01;
    stepRuntime(rt);
    expect(rt.sim.ground.filter((s) => s.id === id)).toHaveLength(1);
  });
});
