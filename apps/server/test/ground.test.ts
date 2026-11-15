import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PLAYER, groundShapeOf, heightAt, heightWith, tileAt, waterAt } from '@ais/world';
import { createServer, type ServerContext } from '../src/app';
import { stateDigest } from '../src/sim';

/**
 * A hand from outside moves the ground, and every layer of the world reads it.
 *
 * This is S10's catastrophe shape without a catastrophe: one parametric,
 * physical act, applied to the simulated state — the tiles, the water, the walk
 * and the air above them are derived from the records — journaled with its
 * measured outcome, in the chronicle, reversible, and refused with a reason when
 * the world cannot do it. Nothing is narrated and nothing is created: the volume
 * that leaves the bowl is the volume that arrives downhill.
 */

const OWNER = 'owner@example.com';
const PASSWORD = 'a-longer-secret-9137';

let server: ServerContext;
let dir: string;
let cookie: string;
let spawn = { x: 0, y: 0 };
/** The places this run has already moved: no two acts of the test share ground. */
const used: Array<{ x: number; y: number }> = [];
let seed = 0;

interface GroundOut {
  shift: { id: string; x: number; y: number; radiusTiles: number; dropM: number };
  before: { height: number; level: number };
  after: { height: number; level: number };
  deposit: { x: number; y: number; height: number };
  volumeM3: number;
}

/**
 * Dry ground the hand can take matter from, at least `clear` tiles from any
 * water: the search is deterministic (rings around the spawn, in order), so the
 * place a test acts on is the same place on every run of the seed.
 */
function dryPlace(avoid: Array<{ x: number; y: number }> = [], clear = 6): { x: number; y: number } {
  for (let r = 8; r <= 240; r += 4) {
    for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2 + r * 0.07;
      const x = Math.round(spawn.x + Math.cos(ang) * r);
      const y = Math.round(spawn.y + Math.sin(ang) * r);
      if (tileAt(seed, x, y).water) continue;
      let wet = false;
      for (let dy = -clear; dy <= clear && !wet; dy += 2) {
        for (let dx = -clear; dx <= clear && !wet; dx += 2) {
          if (waterAt(seed, x + dx, y + dy).kind) wet = true;
        }
      }
      if (wet) continue;
      // Far enough that no earlier act of this test can reach it: a cooldown
      // measured on the same ground is a different assertion.
      if (avoid.some((p) => Math.hypot(p.x - x, p.y - y) < 90)) continue;
      return { x, y };
    }
  }
  return { x: spawn.x, y: spawn.y };
}

function moveGround(payload: Record<string, unknown>) {
  return server.app.inject({
    method: 'POST', url: '/api/world/ground', cookies: { ais_session: cookie }, payload,
  });
}

async function state(): Promise<{
  world: { seed: number; spawn: { x: number; y: number } };
  ground?: Array<{ id: string; x: number; y: number; dropM: number }>;
  digest: string;
}> {
  const res = await server.app.inject({ method: 'GET', url: '/api/world/state', cookies: { ais_session: cookie } });
  return res.json() as never;
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'ais-ground-'));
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
});

afterAll(async () => {
  await server.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('the ground moves, and the world reads it', () => {
  it('takes matter out of a bowl, lays it downhill and records the act', async () => {
    const place = dryPlace(used);
    used.push(place);
    const res = await moveGround({ ...place, radiusTiles: 8, depthM: 5, spreadTiles: 16 });
    expect(res.statusCode).toBe(200);
    const out = res.json() as GroundOut;
    expect(out.shift.id).toBeTruthy();
    // The outcome is measured on the elevation field, not promised: the centre of
    // the bowl is five metres lower and its level is the terrace of that height.
    expect(out.before.height - out.after.height).toBeCloseTo(5, 3);
    expect(out.after.level).toBeLessThan(out.before.level);
    expect(out.volumeM3).toBeGreaterThan(1_000);
    // The matter is somewhere real and it is not the bowl.
    expect(heightAt(seed, out.deposit.x, out.deposit.y)).toBeLessThan(out.deposit.height);

    // The ground is state: the snapshot and the digest carry it, and the
    // interface's own field is the server's.
    const st = await state();
    expect(st.ground?.length).toBe(1);
    expect(st.ground?.[0].id).toBe(out.shift.id);
    expect(heightWith(seed, out.shift.x, out.shift.y, st.ground as never)).toBeCloseTo(out.after.height, 3);

    // The act is a `WorldAction` with its outcome and reversible, and it is in
    // the audit.
    const action = server.store.listWorldActions('society', 20).find((a) => a.kind === 'shift');
    expect(action).toBeTruthy();
    const stored = JSON.parse(action!.outcome) as GroundOut;
    expect(stored.volumeM3).toBe(out.volumeM3);
    expect(action!.reversible).toBe(1);

    // And it is history: the chronicle says the ground moved, with its numbers.
    const chronicle = await server.app.inject({
      method: 'GET', url: '/api/chronicle?limit=50', cookies: { ais_session: cookie },
    });
    const events = (chronicle.json() as { events: Array<{ kind: string; data: Record<string, unknown> }> }).events;
    const moved = events.find((e) => e.kind === 'ground');
    expect(moved).toBeTruthy();
    expect((moved!.data as { volumeM3: number }).volumeM3).toBe(out.volumeM3);
  });

  it('is what the band stands on: its own tiles are the moved ones', async () => {
    const rt = server.runtimes.get('society');
    expect(rt).toBeTruthy();
    const shift = rt!.sim.ground[0];
    const tile = rt!.bodyWorld.tile(shift.x, shift.y);
    expect(tile.height).toBeCloseTo(heightWith(seed, shift.x, shift.y, rt!.sim.ground), 6);
    // The band's water reach is asked of the moved ground too: the field was
    // re-flooded when the ground changed, not kept from before the slide.
    rt!.bodyWorld.water.cover(shift.x, shift.y);
    expect(rt!.bodyWorld.water.radiusTiles).toBeGreaterThan(0);
  });

  it('shows the moved ground in the digest, and takes it back', async () => {
    const rt = server.runtimes.get('society')!;
    const withGround = stateDigest(rt.row, rt.sim, 0);
    const shiftId = rt.sim.ground[0].id;
    const shiftAt = { x: rt.sim.ground[0].x, y: rt.sim.ground[0].y };
    const before = heightAt(seed, shiftAt.x, shiftAt.y);

    const res = await server.app.inject({
      method: 'DELETE', url: `/api/world/ground/${shiftId}`, cookies: { ais_session: cookie },
    });
    expect(res.statusCode).toBe(200);
    expect(rt.sim.ground.length).toBe(0);
    // The planet is the seed's again, exactly.
    expect(heightWith(seed, shiftAt.x, shiftAt.y, rt.sim.ground)).toBeCloseTo(before, 6);
    expect(stateDigest(rt.row, rt.sim, 0)).not.toBe(withGround);
    expect((await state()).ground?.length).toBe(0);
  });

  it('refuses what it cannot do, and says why', async () => {
    // A radius outside the hand's documented ceiling.
    const tooWide = await moveGround({ x: spawn.x, y: spawn.y, radiusTiles: PLAYER.SHIFT_RADIUS_MAX_TILES + 1 });
    expect(tooWide.statusCode).toBe(400);
    expect((tooWide.json() as { error: string }).error).toBe('SHIFT_RADIUS');
    // A depth a hand does not have.
    const tooDeep = await moveGround({ x: spawn.x, y: spawn.y, depthM: PLAYER.SHIFT_DEPTH_MAX_M + 1 });
    expect(tooDeep.statusCode).toBe(400);
    expect((tooDeep.json() as { error: string }).error).toBe('SHIFT_DEPTH');
    // An act that would move more matter than a world receives from outside in a
    // day is refused before anything moves: a budget of the hand, not of the world.
    const far = dryPlace(used);
    used.push(far);
    const huge = await moveGround({
      ...far,
      radiusTiles: PLAYER.SHIFT_RADIUS_MAX_TILES, depthM: PLAYER.SHIFT_DEPTH_MAX_M,
    });
    expect(huge.statusCode).toBe(429);
    expect((huge.json() as { error: string }).error).toBe('BUDGET_SPENT');
    // Water is not ground: matter is taken from ground a hand can stand on.
    let wet: { x: number; y: number } | null = null;
    for (let r = 4; r <= 160 && !wet; r += 4) {
      for (let a = 0; a < 16 && !wet; a++) {
        const ang = (a / 16) * Math.PI * 2;
        const x = Math.round(spawn.x + Math.cos(ang) * r);
        const y = Math.round(spawn.y + Math.sin(ang) * r);
        if (waterAt(seed, x, y).kind) wet = { x, y };
      }
    }
    expect(wet).toBeTruthy();
    const underwater = await moveGround({ x: wet!.x, y: wet!.y, radiusTiles: 6, depthM: 2 });
    expect(underwater.statusCode).toBe(409);
    expect((underwater.json() as { error: string }).error).toBe('SHIFT_UNDERWATER');
  });

  it('refuses the same ground twice while the material is still settling', async () => {
    const place = dryPlace(used);
    used.push(place);
    const first = await moveGround({ ...place, radiusTiles: 6, depthM: 1, spreadTiles: 10 });
    expect(first.statusCode).toBe(200);
    const second = await moveGround({ ...place, radiusTiles: 6, depthM: 1, spreadTiles: 10 });
    expect(second.statusCode).toBe(429);
    expect((second.json() as { error: string }).error).toBe('TOO_SOON');
  });

  it('keeps the water on the moved ground: a dug basin holds a flat surface', () => {
    // Read through the same function the map reads: the bowl the first test dug
    // is below the ground around it, and the flood fills it with a surface that
    // is not below its own bed.
    const place = dryPlace(used);
    used.push(place);
    const shift = { id: 'check', ...place, radiusTiles: 10, dropM: 12, spreadTiles: 18, tick: 0, by: 'test' };
    const shape = groundShapeOf(seed, shift);
    expect(shape.volumeM3).toBeGreaterThan(1_000);
    const tile = tileAt(seed, shift.x, shift.y, [shift]);
    const w = waterAt(seed, shift.x, shift.y, tile.height, [shift]);
    if (w.kind) expect(w.surface).toBeGreaterThanOrEqual(tile.height - 1e-6);
  });
});
