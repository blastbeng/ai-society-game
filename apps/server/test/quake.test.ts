import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WORLD, heightAt, heightWith, quakeInBucket, quakesBorn } from '@ais/world';
import { createServer, type ServerContext } from '../src/app';
import { stepRuntime, type WorldRuntime } from '../src/sim';

/**
 * A rupture of the ground, called by a hand and called by the world.
 *
 * The act invents no state: a fault is a `GroundShift` with a line in it, so the
 * scarp is in the elevation field every reader already reads — the tiles, the
 * water, the walk, the drawing — and it can be taken back through the ground's
 * own route. What is checked here is that contract: a line whose two sides move
 * in opposite directions, the height field it really moves, the wound it leaves
 * on the bodies it reaches, the refusals, and the world breaking its own ground
 * from the seed alone, on ground that was already broken.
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
  ground?: Array<{ id: string; x: number; y: number; dropM: number; fault?: { dxTiles: number; dyTiles: number } }>;
  digest: string;
}

interface QuakeOut {
  quake: { x: number; y: number; bearing: number; lengthTiles: number; throwM: number };
  shift: { id: string; x: number; y: number; dropM: number };
  field: { cx: number; cy: number; nx: number; ny: number; widthTiles: number; fadeTiles: number; halfTiles: number };
  hits: Array<{ bodyId: string; injury: number }>;
}

async function state(): Promise<StateOut> {
  const res = await server.app.inject({ method: 'GET', url: '/api/world/state', cookies: { ais_session: cookie } });
  return res.json() as never;
}

function quake(payload: Record<string, unknown>) {
  return server.app.inject({
    method: 'POST', url: '/api/world/quake', cookies: { ais_session: cookie }, payload,
  });
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'ais-quake-'));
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
  rt = server.runtimes.get('society')!;
  expect(rt).toBeTruthy();
});

afterAll(async () => {
  await server.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('the ground breaks along a line, and the world reads the line it left', () => {
  it('writes a rupture into the state, the journal and the chronicle', async () => {
    const before = await state();
    const res = await quake({ x: spawn.x + 14, y: spawn.y - 9, throwM: 3, lengthTiles: 80 });
    expect(res.statusCode).toBe(200);
    const out = res.json() as QuakeOut;
    expect(out.shift.id).toBeTruthy();
    expect(out.shift.dropM).toBe(3);
    // The record is a line and not a bowl: it carries both halves of the strike.
    expect(out.shift.fault).toBeTruthy();
    expect(Math.hypot(out.shift.fault!.dxTiles, out.shift.fault!.dyTiles)).toBeCloseTo(40, 1);
    expect(out.field.halfTiles).toBeCloseTo(40, 1);
    expect(out.field.widthTiles).toBeGreaterThan(0);
    // The strike is the ground's answer, so it is a real direction and not zero.
    expect(Number.isFinite(out.quake.bearing)).toBe(true);
    expect(out.quake.lengthTiles).toBe(80);

    const after = await state();
    const shift = (after.ground ?? []).find((s) => s.id === out.shift.id);
    expect(shift).toBeTruthy();
    expect(shift!.fault).toBeTruthy();
    // The moved ground is in the digest, so a replay holds the same world.
    expect(after.digest).not.toBe(before.digest);

    const acts = server.store.listWorldActions(rt.row.id, 20);
    const act = acts.find((a) => a.kind === 'quake');
    expect(act).toBeTruthy();
    // The journal stores the outcome as it was written: the record the act made,
    // and the fact that the ground can be put back.
    const outcome = JSON.parse(act!.outcome) as { shiftId?: string; bearingDeg?: number; widthTiles?: number };
    expect(outcome.shiftId).toBe(out.shift.id);
    expect(typeof outcome.bearingDeg).toBe('number');
    expect(outcome.widthTiles).toBeGreaterThan(0);
    expect(act!.reversible).toBe(1);

    const events = server.store.listEventsOfKind(rt.row.id, 'quake', 5);
    expect(events.length).toBeGreaterThan(0);
    const data = JSON.parse(events[0].data) as { throwM?: number; lengthTiles?: number; bearingDeg?: number };
    expect(data.throwM).toBe(3);
    expect(data.lengthTiles).toBe(80);
    expect(typeof data.bearingDeg).toBe('number');
  });

  it('really moves the elevation field, one side down and the other up', async () => {
    // Two tiles across the strike from the middle of the rupture, at the width
    // of its belt: the side the normal points at goes down, its mirror comes up.
    const out = await quake({ x: spawn.x + 40, y: spawn.y + 40, throwM: 2, lengthTiles: 60 });
    const made = out.json() as QuakeOut;
    // Inside the belt, where the offset is at full strength: the two mirrors
    // differ by exactly the throw the hand asked for.
    const across = Math.max(1, Math.floor(made.field.widthTiles));
    const downX = Math.round(made.field.cx + made.field.nx * across);
    const downY = Math.round(made.field.cy + made.field.ny * across);
    const upX = Math.round(made.field.cx - made.field.nx * across);
    const upY = Math.round(made.field.cy - made.field.ny * across);
    const moved = rt.sim.ground;
    const down = heightWith(seed, downX, downY, moved) - heightAt(seed, downX, downY);
    const up = heightWith(seed, upX, upY, moved) - heightAt(seed, upX, upY);
    expect(down).toBeLessThan(0);
    expect(up).toBeGreaterThan(0);
    expect(up - down).toBeCloseTo(2, 1);
    // And beyond the belt the ground of the planet is untouched.
    const away = Math.ceil(made.field.widthTiles + made.field.fadeTiles) + 3;
    const farX = Math.round(made.field.cx + made.field.nx * away);
    const farY = Math.round(made.field.cy + made.field.ny * away);
    expect(heightWith(seed, farX, farY, moved)).toBeCloseTo(heightAt(seed, farX, farY), 6);
  });

  it('takes the scarp back through the ground’s own route', async () => {
    const st = await state();
    const shift = (st.ground ?? []).find((s) => s.fault)!;
    expect(shift).toBeTruthy();
    const res = await server.app.inject({
      method: 'DELETE', url: `/api/world/ground/${encodeURIComponent(shift.id)}`, cookies: { ais_session: cookie },
    });
    expect(res.statusCode).toBe(200);
    const after = await state();
    expect((after.ground ?? []).some((s) => s.id === shift.id)).toBe(false);
    expect(after.digest).not.toBe(st.digest);
  });

  it('throws down the bodies the line reaches, and says how many', async () => {
    const body = rt.sim.bodies.find((b) => !b.cause);
    expect(body).toBeTruthy();
    const keep = { x: body!.x, y: body!.y, injury: body!.injury, health: body!.health };
    body!.x = spawn.x + 70;
    body!.y = spawn.y + 70;
    body!.injury = 0;
    body!.health = 1;
    // The rupture's middle is the body's own tile: it is at distance zero.
    const res = await quake({ x: body!.x, y: body!.y, throwM: 1.5, lengthTiles: 40 });
    expect(res.statusCode).toBe(200);
    const out = res.json() as QuakeOut;
    expect(out.hits.some((h) => h.bodyId === body!.id)).toBe(true);
    expect(body!.injury).toBeGreaterThan(0);
    expect(body!.health).toBeLessThan(1);
    body!.x = keep.x;
    body!.y = keep.y;
    body!.injury = keep.injury;
    body!.health = keep.health;
  });

  it('refuses a slip or a length the hand may not bring, and a place out of reach', async () => {
    const tooSmall = await quake({ x: spawn.x, y: spawn.y, throwM: 0.01 });
    expect(tooSmall.statusCode).toBe(400);
    expect((tooSmall.json() as { error: string }).error).toBe('FAULT_THROW');

    const tooBig = await quake({ x: spawn.x, y: spawn.y, throwM: 1_000 });
    expect(tooBig.statusCode).toBe(400);
    expect((tooBig.json() as { error: string }).error).toBe('FAULT_THROW');

    const short = await quake({ x: spawn.x, y: spawn.y, lengthTiles: 1 });
    expect(short.statusCode).toBe(400);
    expect((short.json() as { error: string }).error).toBe('FAULT_LENGTH');

    const far = await quake({ x: spawn.x + 50_000, y: spawn.y });
    expect(far.statusCode).toBe(400);
    expect((far.json() as { error: string }).error).toBe('FAULT_TOO_FAR');
  });

  it('breaks its own ground on the minute it crosses into the bucket, with nobody acting', async () => {
    // The events of the next headless season: every one of them is on ground the
    // world had already broken, and none of them is the hand's.
    const quakes = quakesBorn(seed, rt.row.tick, rt.row.tick + 400 * 1_440, spawn);
    expect(quakes.length).toBeGreaterThan(0);
    const next = quakes[0];
    const bucket = Math.round(next.tick / WORLD.FAULT_BUCKET_MINUTES);
    expect(quakeInBucket(seed, bucket, spawn)?.tick).toBe(next.tick);

    const actsBefore = server.store.listWorldActions(rt.row.id, 100).length;
    rt.row.tick = next.tick - 0.01;
    const events = stepRuntime(rt);
    const broke = events.find((e) => e.kind === 'quake');
    expect(broke).toBeTruthy();
    expect((broke!.data as { by?: string }).by).toBe('world');
    const id = `fault-${seed.toString(36)}-${bucket}`;
    const shift = rt.sim.ground.find((s) => s.id === id);
    expect(shift).toBeTruthy();
    expect(shift!.fault).toBeTruthy();
    // Nothing of the hand is in it, and the world did not rewrite the journal.
    expect(server.store.listWorldActions(rt.row.id, 100).length).toBe(actsBefore);

    // One more step inside the same bucket does not break the same ground twice.
    rt.row.tick = next.tick + 0.01;
    stepRuntime(rt);
    expect(rt.sim.ground.filter((s) => s.id === id)).toHaveLength(1);
  });
});
