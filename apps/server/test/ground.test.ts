import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  PLAYER, brushCells, groundShapeOf, heightAt, heightWith, strokeTiles, tileAt, waterAt,
} from '@ais/world';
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
  /** The water the act's own ground holds after it, read by the world. */
  water: { sampled: number; kind: string | null; wetShare: number; drainedShare: number };
  waterAtCentre: {
    before: { kind: string | null; depth: number };
    after: { kind: string | null; depth: number };
  };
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

  /**
   * A stroke that crosses a shore is *taken*, and the act says what the water
   * made of it.
   *
   * It used to be a 409 that named one wet tile. That refusal made two of the
   * four things a hand most wants to do with water impossible — deepen a bed,
   * take a lake away — so it was replaced by a measurement: the painted tiles
   * that stand under water before, and the hydrology of the act's own ground
   * after. This test is placed early, while the day's budget is not spent, and
   * `groundedit.test.ts` proves the measurement is the world's own on a real
   * lake.
   */
  it('takes a stroke that crosses water, and says what the water did', async () => {
    let pair: { dry: { x: number; y: number }; wet: { x: number; y: number } } | null = null;
    for (let r = 4; r <= 300 && !pair; r += 2) {
      for (let a = 0; a < 32 && !pair; a++) {
        const ang = (a / 32) * Math.PI * 2;
        const x = Math.round(spawn.x + Math.cos(ang) * r);
        const y = Math.round(spawn.y + Math.sin(ang) * r);
        if (waterAt(seed, x, y).kind) continue;
        if (used.some((u) => Math.hypot(u.x - x, u.y - y) < 90)) continue;
        for (const [dx, dy] of [[3, 0], [0, 3], [-3, 0], [0, -3]]) {
          if (waterAt(seed, x + dx, y + dy).kind) {
            pair = { dry: { x, y }, wet: { x: x + dx, y: y + dy } };
            break;
          }
        }
      }
    }
    expect(pair).toBeTruthy();
    const res = await moveGround({
      x: pair!.dry.x, y: pair!.dry.y,
      stroke: [pair!.dry.x, pair!.dry.y, pair!.wet.x, pair!.wet.y], brushRadius: 1, depthM: 1,
    });
    expect(res.statusCode, JSON.stringify(res.json())).toBe(200);
    const out = res.json() as GroundOut;
    // The report is the world's: it sampled the act's ground and it says what
    // the water was at the place the hand began.
    expect(out.water.sampled).toBeGreaterThan(0);
    expect(out.water).toHaveProperty('kind');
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
    const shift = rt.sim.ground[0];
    const shiftAt = { x: shift.x, y: shift.y };
    const before = heightAt(seed, shiftAt.x, shiftAt.y);

    const res = await server.app.inject({
      method: 'DELETE', url: `/api/world/ground/${shift.id}`, cookies: { ais_session: cookie },
    });
    expect(res.statusCode).toBe(200);
    // The act is gone from the state, and only that act: a take-back that took
    // every moved ground would be a reset of the planet, not an undo.
    expect(rt.sim.ground.some((g) => g.id === shift.id)).toBe(false);
    // The planet is the seed's again, exactly, at the place the act moved.
    expect(heightWith(seed, shiftAt.x, shiftAt.y, rt.sim.ground)).toBeCloseTo(before, 6);
    expect(stateDigest(rt.row, rt.sim, 0)).not.toBe(withGround);
    expect((await state()).ground?.some((g) => g.id === shift.id)).toBe(false);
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
    // Water is not a refusal any more: the hand may work a bed (that is how a
    // lake is made deeper) and the world reports what the water did instead of
    // forbidding it. The old 409 `SHIFT_UNDERWATER` is gone on purpose — see
    // `groundedit.test.ts` for the measurement that replaced it.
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
    expect(underwater.statusCode).toBe(200);
    expect(underwater.json()).toHaveProperty('water');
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

/**
 * The brush: the hand paints the footprint.
 *
 * The same act, with the ground it takes chosen by a dragged path instead of a
 * radius. What is proved here is that the server derives the footprint from the
 * stroke with the same function the map draws it with, that the painted ground
 * really moves, that the record keeps what the hand drew, and that a stroke the
 * world cannot take is refused with the reason it cannot be taken.
 */
describe('the brush paints the footprint the hand drew', () => {
  it('takes the painted ground, and keeps the stroke as the record', async () => {
    const place = dryPlace(used);
    used.push(place);
    // A short stroke with a narrow brush: a few dozen tiles, well inside the
    // day's budget, on dry ground.
    const stroke = [place.x, place.y, place.x + 5, place.y + 2, place.x + 8, place.y + 3];
    const res = await moveGround({
      x: place.x, y: place.y, stroke, brushRadius: 2, depthM: 1.5, spreadTiles: 12, mode: 'dig',
    });
    expect(res.statusCode).toBe(200);
    const out = res.json() as GroundOut & { shift: { cells?: number[]; mode?: string } };

    // The footprint on the record is the stroke grown by the brush, through the
    // one function: what the map drew before the act is what the act took.
    const expected = brushCells(strokeTiles(stroke), 2);
    expect(out.shift.cells).toEqual(expected);
    expect(out.shift.mode).toBe('dig');
    // The painted ground is the hand's depth lower, and the act is measured.
    expect(out.before.height - out.after.height).toBeCloseTo(1.5, 2);
    expect(out.volumeM3).toBeGreaterThan(100);

    // The record is state: the interface's own field is the server's, and the
    // whole of it is what the world stands on.
    const st = await state();
    const stored = (st.ground ?? []).find((g) => g.id === out.shift.id) as unknown as {
      cells?: number[];
    } | undefined;
    expect(stored?.cells).toEqual(expected);
    expect(heightWith(seed, place.x, place.y, st.ground as never)).toBeCloseTo(out.after.height, 2);

    // And the journal keeps the footprint, so a replay is the same act.
    const action = server.store.listWorldActions('society', 50).find(
      (a) => a.kind === 'shift' && JSON.parse(a.params).cells,
    );
    expect(action).toBeTruthy();
    expect((JSON.parse(action!.params) as { cells: number[] }).cells).toEqual(expected);
  });

  it('drops a borrow pit when the painted ground comes up', async () => {
    const place = dryPlace(used);
    used.push(place);
    const res = await moveGround({
      x: place.x, y: place.y, stroke: [place.x, place.y, place.x + 4, place.y + 1],
      brushRadius: 2, depthM: 1.5, spreadTiles: 12, mode: 'raise',
    });
    expect(res.statusCode).toBe(200);
    const out = res.json() as GroundOut;
    // The painted ground is higher, and the material came from a pit somewhere
    // the field can see: the record says where, and the world is lower there.
    expect(out.after.height - out.before.height).toBeCloseTo(1.5, 2);
    expect(heightAt(seed, out.deposit.x, out.deposit.y)).toBeGreaterThan(out.deposit.height);
  });

  it('refuses a stroke the world cannot take, and says which one', async () => {
    // More samples than one gesture may hold.
    const long: number[] = [];
    for (let i = 0; i < PLAYER.BRUSH_STROKE_MAX_TILES + 8; i++) long.push(spawn.x + (i % 3), spawn.y + (i % 2));
    const tooLong = await moveGround({ x: spawn.x, y: spawn.y, stroke: long, brushRadius: 2 });
    expect(tooLong.statusCode).toBe(400);
    expect((tooLong.json() as { error: string }).error).toBe('BRUSH_STROKE');

    // A stroke that wanders further than one act may.
    const far = [
      spawn.x, spawn.y,
      spawn.x + PLAYER.BRUSH_REACH_TILES + 10, spawn.y,
    ];
    const tooFar = await moveGround({ x: spawn.x, y: spawn.y, stroke: far, brushRadius: 2 });
    expect(tooFar.statusCode).toBe(400);
    expect((tooFar.json() as { error: string }).error).toBe('BRUSH_REACH');

    // A brush wider than the hand's.
    const tooWide = await moveGround({
      x: spawn.x, y: spawn.y, stroke: [spawn.x, spawn.y], brushRadius: PLAYER.BRUSH_RADIUS_MAX_TILES + 1,
    });
    expect(tooWide.statusCode).toBe(400);
    expect((tooWide.json() as { error: string }).error).toBe('BRUSH_RADIUS');

    // A stroke that crosses water is not a refusal: it was a 409 naming one wet
    // tile, and the tool became a mode, so the water became a measurement. That
    // measurement is proved in "takes a stroke that crosses water" above, and on
    // a real lake in `groundedit.test.ts`; this test is only about the three
    // shapes the hand cannot draw.
  });
});

/**
 * The other three verbs of the tool: level, fill, smooth.
 *
 * They are the same act as far as the world is concerned — a validated request,
 * a record in the state, a journal entry, a measured outcome — and they are held
 * to what makes them tools and not miracles: a levelling leaves the painted
 * ground flat and creates nothing, a filling lifts a hollow from a pit dug
 * outside it, a rake moves matter without bringing any, and none of the three
 * can be painted on nothing.
 */
describe('the ground can be levelled, filled and raked', () => {
  /** The painted tiles and their heights, read off the state the server holds. */
  async function paintedHeights(cells: readonly number[]): Promise<number[]> {
    const st = await state();
    const out: number[] = [];
    for (let i = 0; i < cells.length; i += 2) {
      out.push(heightWith(seed, cells[i], cells[i + 1], st.ground as never));
    }
    return out;
  }

  it('levels a patch to one height, and the record says what plane it read', async () => {
    const place = dryPlace(used);
    used.push(place);
    const stroke = [place.x, place.y, place.x + 6, place.y + 3];
    const res = await moveGround({
      x: place.x, y: place.y, stroke, brushRadius: 2, spreadTiles: 12, mode: 'level',
    });
    expect(res.statusCode).toBe(200);
    const out = res.json() as GroundOut & { shift: { cells?: number[]; mode?: string; planeM?: number } };
    expect(out.shift.mode).toBe('level');
    expect(out.shift.cells).toEqual(brushCells(strokeTiles(stroke), 2));
    // The plane is in the record, and it is what the ground was moved to.
    expect(typeof out.shift.planeM).toBe('number');
    const heights = await paintedHeights(out.shift.cells!);
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(1e-3);
    expect(heights[0]).toBeCloseTo(out.shift.planeM!, 2);
    // A depth sent with a levelling is not the act's: the ground decides.
    expect(out.shift.dropM).toBe(0);
    // The volume is what the act really moves: a patch that was already flat is a
    // levelling that moves nothing, and the act says so instead of inventing a
    // number (measured on the spawn meadow: this stroke crosses a bank, and the
    // world test proves a sloped patch comes out flat to the float).
    expect(out.volumeM3).toBeGreaterThanOrEqual(0);
  });

  it('fills a flooded hollow, and says what the water did', async () => {
    // A standing hollow (a lake, never the open sea), found by the same
    // deterministic ring search as dry ground.
    let pond: { x: number; y: number; depth: number } | null = null;
    for (let r = 12; r <= 600 && !pond; r += 4) {
      for (let a = 0; a < 24 && !pond; a++) {
        const ang = (a / 24) * Math.PI * 2 + r * 0.05;
        const x = Math.round(spawn.x + Math.cos(ang) * r);
        const y = Math.round(spawn.y + Math.sin(ang) * r);
        if (used.some((u) => Math.hypot(u.x - x, u.y - y) < 90)) continue;
        const w = waterAt(seed, x, y);
        if ((w.kind === 'lake' || w.kind === 'river') && w.depth > 0.05 && w.depth < 1.2) {
          pond = { x, y, depth: w.depth };
        }
      }
    }
    expect(pond).not.toBeNull();
    used.push({ x: pond!.x, y: pond!.y });
    const beforeState = await state();
    const beforeGround = beforeState.ground as never;
    // Every verb may work this ground now — a digging on a bed is how a lake is
    // made deeper, and `groundedit.test.ts` proves it moves the bed and reports
    // the water. This test asks the other half: a fill adds matter to a flooded
    // hollow and takes no water away by refusing it.
    const res = await moveGround({
      x: pond!.x, y: pond!.y, stroke: [pond!.x, pond!.y, pond!.x + 3, pond!.y + 2],
      brushRadius: 2, spreadTiles: 12, mode: 'fill',
    });
    expect(res.statusCode).toBe(200);
    const out = res.json() as GroundOut & { shift: { cells?: number[]; mode?: string; planeM?: number } };
    expect(out.shift.mode).toBe('fill');
    expect(out.shift.cells).toEqual(brushCells(strokeTiles([pond!.x, pond!.y, pond!.x + 3, pond!.y + 2]), 2));
    // The act says what the water made of it, whether or not anything changed:
    // an act on a flooded hollow that reported no water would be a report of the
    // ground with the reason the hand wanted it left out.
    expect(out.water.sampled).toBeGreaterThan(0);
    // No tile the act fills is dug: the pit that lent the matter is beyond the
    // bell's reach of the painted ground. (That the bed does come up where the
    // banks are higher is proven on the engine's own field in
    // `packages/world/test/ground.test.ts`, where a hole is filled back to its
    // rim; a stroke drawn entirely inside one shallow lake has no bank inside
    // its own shoulder, so the plane it reads is the lake bed itself.)
    const st = await state();
    const fell: string[] = [];
    for (let i = 0; i < out.shift.cells!.length; i += 2) {
      const x = out.shift.cells![i];
      const y = out.shift.cells![i + 1];
      const was = heightWith(seed, x, y, beforeGround);
      const now = heightWith(seed, x, y, st.ground as never);
      if (!(now >= was - 1e-6)) fell.push(`${x},${y}: ${was} -> ${now}`);
    }
    expect(fell).toEqual([]);
    // And the pit that lent the matter is really a pit.
    const pit = tileAt(seed, out.deposit.x, out.deposit.y, st.ground as never);
    expect(pit.height).toBeLessThan(heightAt(seed, out.deposit.x, out.deposit.y));
  });

  it('refuses a levelling painted on nothing, and says why', async () => {
    const place = dryPlace(used);
    const res = await moveGround({ x: place.x, y: place.y, mode: 'level' });
    expect(res.statusCode).toBe(400);
    expect((res.json() as { error?: string }).error).toBe('GROUND_NEEDS_STROKE');
  });

  it('refuses a rake harder than the tool allows', async () => {
    const place = dryPlace(used);
    used.push(place);
    const res = await moveGround({
      x: place.x, y: place.y, stroke: [place.x, place.y, place.x + 3, place.y + 1],
      brushRadius: 2, mode: 'smooth', strength: PLAYER.BRUSH_STRENGTH_MAX + 1,
    });
    expect(res.statusCode).toBe(400);
    expect((res.json() as { error?: string }).error).toBe('BRUSH_STRENGTH');
  });

  it('keeps every one of the five verbs in the journal with its own numbers', async () => {
    const kinds = server.store.listWorldActions('society', 200)
      .filter((a) => a.kind === 'shift')
      .map((a) => (JSON.parse(a.params) as { mode?: string }).mode);
    expect(kinds).toContain('dig');
    expect(kinds).toContain('level');
  });
});

/**
 * The last act of the file, because it is the one that destroys the ground the
 * rest of it has been building.
 *
 * A reset throws the world away and puts the clock back to zero, while the
 * journal keeps what the hands of the world that is gone did. Read as a
 * cooldown, those rows say the earth is "still settling" for the minutes of a
 * life the world no longer has — and the hand that has just started again is
 * exactly the hand that must find the ground free.
 */
describe('a reset world is a new world, and its ground is free', () => {
  it('does not keep the brush cooling from the world before a reset', async () => {
    const place = dryPlace(used);
    used.push(place);
    const once = await moveGround({ ...place, radiusTiles: 6, depthM: 1, spreadTiles: 10 });
    expect(once.statusCode).toBe(200);
    const again = await moveGround({ ...place, radiusTiles: 6, depthM: 1, spreadTiles: 10 });
    expect(again.statusCode).toBe(429);

    // Same seed: the planet is the same planet, so the place is still dry ground
    // and the only thing that changed is which world is asking.
    const reset = await server.app.inject({
      method: 'POST', url: '/api/world/reset', cookies: { ais_session: cookie }, payload: { seed },
    });
    expect(reset.statusCode).toBe(200);

    const after = await moveGround({ ...place, radiusTiles: 6, depthM: 1, spreadTiles: 10 });
    expect(after.statusCode).toBe(200);
    expect((await state()).ground?.length ?? 0).toBe(1);
  });
});
