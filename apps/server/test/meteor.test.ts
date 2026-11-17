import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WORLD, craterOf, fallInBucket, fallsBorn } from '@ais/world';
import { createServer, type ServerContext } from '../src/app';
import { stepRuntime, type WorldRuntime } from '../src/sim';

/**
 * A fall from the sky, called by a hand and called by the world.
 *
 * The act writes no new kind of state: a crater is a `GroundShift`, the fire it
 * starts is a `Fire`, and the wounded carry their own injury — the records the
 * world already keeps, which is why the ground can be walked, wetted, drawn and
 * taken back afterwards. What is checked here is that contract, the blast, the
 * refusals, and that the world strikes its own ground from the seed alone.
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
  ground?: Array<{ id: string; x: number; y: number; radiusTiles: number; dropM: number }>;
  fires?: Array<{ id: string; x: number; y: number }>;
  digest: string;
}

async function state(): Promise<StateOut> {
  const res = await server.app.inject({ method: 'GET', url: '/api/world/state', cookies: { ais_session: cookie } });
  return res.json() as never;
}

function strike(payload: Record<string, unknown>) {
  return server.app.inject({
    method: 'POST', url: '/api/world/meteor', cookies: { ais_session: cookie }, payload,
  });
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'ais-meteor-'));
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

describe('matter arrives, and the world it lands on reads it', () => {
  it('digs a crater that is a record of the ground, and the chronicle keeps it', async () => {
    const before = await state();
    const res = await strike({ x: spawn.x + 12, y: spawn.y + 12, energyT: 5_000 });
    expect(res.statusCode).toBe(200);
    const out = res.json() as {
      shift: { id: string; radiusTiles: number; dropM: number };
      crater: { radiusTiles: number; depthM: number; blastRadiusTiles: number };
      fires: Array<{ id: string }>;
      hits: Array<{ bodyId: string; injury: number }>;
    };
    const c = craterOf(5_000);
    expect(out.shift.id).toBeTruthy();
    expect(out.shift.radiusTiles).toBe(Math.max(1, Math.round(c.radiusTiles)));
    expect(out.shift.dropM).toBeGreaterThan(0);
    expect(out.crater.blastRadiusTiles).toBeGreaterThan(out.crater.radiusTiles);
    expect(out.fires.length).toBeLessThanOrEqual(WORLD.FALL_FIRES_MAX);

    const after = await state();
    // The crater is in the state the ground already reports, and in the digest.
    expect((after.ground ?? []).some((s) => s.id === out.shift.id)).toBe(true);
    expect(after.digest).not.toBe(before.digest);
    for (const fire of out.fires) {
      expect((after.fires ?? []).some((f) => f.id === fire.id)).toBe(true);
    }
    // Its history: a WorldAction of kind meteor with what it produced, and one
    // chronicle event that a person can read.
    const acts = server.store.listWorldActions(rt.row.id, 20);
    const act = acts.find((a) => a.kind === 'meteor');
    expect(act).toBeTruthy();
    const events = server.store.listEventsOfKind(rt.row.id, 'fall', 5);
    expect(events.length).toBeGreaterThan(0);
    const data = JSON.parse(events[0].data) as { energyT?: number; radiusTiles?: number; by?: string };
    expect(data.energyT).toBe(5_000);
    expect(data.radiusTiles).toBe(Math.round(c.radiusTiles));
    expect(data.by).toBeTruthy();
  });

  it('takes the crater back through the ground’s own route, and the fires are not the crater', async () => {
    const st = await state();
    const crater = (st.ground ?? []).find((s) => s.id.startsWith('ground-'));
    expect(crater).toBeTruthy();
    const res = await server.app.inject({
      method: 'DELETE', url: `/api/world/ground/${encodeURIComponent(crater!.id)}`, cookies: { ais_session: cookie },
    });
    expect(res.statusCode).toBe(200);
    const after = await state();
    expect((after.ground ?? []).some((s) => s.id === crater!.id)).toBe(false);
    expect(after.digest).not.toBe(st.digest);
  });

  it('breaks the bodies the blast reaches, and says how many', async () => {
    const body = rt.sim.bodies.find((b) => !b.cause);
    expect(body).toBeTruthy();
    const keep = { x: body!.x, y: body!.y, injury: body!.injury, health: body!.health };
    body!.x = spawn.x + 30;
    body!.y = spawn.y + 30;
    body!.injury = 0;
    body!.health = 1;
    const res = await strike({ x: spawn.x + 30, y: spawn.y + 30, energyT: 20_000 });
    expect(res.statusCode).toBe(200);
    const out = res.json() as { hits: Array<{ bodyId: string; injury: number; health: number }> };
    expect(out.hits.some((h) => h.bodyId === body!.id)).toBe(true);
    // The wound is on the body: the physiology decides whether it kills.
    expect(body!.injury).toBeGreaterThan(0);
    expect(body!.health).toBeLessThan(1);
    // Restored: a burned body would change what the tests after it see.
    body!.x = keep.x;
    body!.y = keep.y;
    body!.injury = keep.injury;
    body!.health = keep.health;
  });

  it('refuses an energy the hand may not bring, and a place out of reach', async () => {
    const tooSmall = await strike({ x: spawn.x, y: spawn.y, energyT: 1 });
    expect(tooSmall.statusCode).toBe(400);
    expect((tooSmall.json() as { error: string }).error).toBe('FALL_ENERGY');

    const tooBig = await strike({ x: spawn.x, y: spawn.y, energyT: 1e9 });
    expect(tooBig.statusCode).toBe(400);
    expect((tooBig.json() as { error: string }).error).toBe('FALL_ENERGY');

    const far = await strike({ x: spawn.x + 50_000, y: spawn.y, energyT: 1_000 });
    expect(far.statusCode).toBe(400);
    expect((far.json() as { error: string }).error).toBe('FALL_TOO_FAR');
  });

  it('strikes its own ground on the minute it crosses into the bucket, with nobody acting', async () => {
    const storms = fallsBorn(seed, rt.row.tick, rt.row.tick + 400 * 1440, spawn);
    expect(storms.length).toBeGreaterThan(0);
    const next = storms[0];
    const bucket = Math.round(next.tick / WORLD.FALL_BUCKET_MINUTES);
    expect(fallInBucket(seed, bucket, spawn)?.tick).toBe(next.tick);
    rt.row.tick = next.tick - 0.01;
    const events = stepRuntime(rt);
    const struck = events.find((e) => e.kind === 'fall');
    expect(struck).toBeTruthy();
    expect((struck!.data as { by?: string }).by).toBe('world');
    const id = `fall-${seed.toString(36)}-${bucket}`;
    const shift = rt.sim.ground.find((s) => s.id === id);
    expect(shift).toBeTruthy();
    expect(shift!.dropM).toBeGreaterThan(0);
    // Nothing of the hand is in it.
    const acts = server.store.listWorldActions(rt.row.id, 40);
    expect(acts.some((a) => a.kind === 'meteor' && (a.outcome as { shiftId?: string } | null)?.shiftId === id)).toBe(false);

    // And one more step inside the same bucket does not strike the same ground twice.
    rt.row.tick = next.tick + 0.01;
    stepRuntime(rt);
    expect(rt.sim.ground.filter((s) => s.id === id)).toHaveLength(1);
  });

  it('sends the ground and the fronts with the tick, so a crater struck by the world reaches the screen', async () => {
    const stop = server.startTicker();
    const ws = await server.app.injectWS('/ws', { headers: { cookie: `ais_session=${cookie}` } });
    const frame = await new Promise<{ type?: string; ground?: unknown[]; fires?: unknown[] }>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('no tick frame in 10 s')), 10_000);
      ws.on('message', (raw: Buffer | string) => {
        const m = JSON.parse(String(raw)) as { type?: string; ground?: unknown[]; fires?: unknown[] };
        if (m.type !== 'tick') return;
        clearTimeout(timer);
        resolve(m);
      });
    });
    expect(Array.isArray(frame.ground)).toBe(true);
    expect(Array.isArray(frame.fires)).toBe(true);
    ws.close();
    stop();
  });
});
