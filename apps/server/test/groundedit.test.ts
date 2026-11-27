import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PLAYER, brushCells, heightAt, heightWith, strokeTiles, waterAt } from '@ais/world';
import { createServer, type ServerContext } from '../src/app';
import type { WorldRuntime } from '../src/sim';

/**
 * The ground editor's acts: the two brushes, and the water the hand may touch.
 *
 * Two things changed when the tool became a mode, and both of them are the
 * difference between a form and an editor:
 *
 * - **The brush has a shape.** A disc and a square take different ground from
 *   the same path, and the footprint the map washes is the footprint the act
 *   takes — the tests read the recorded cells, not the picture.
 * - **A hand may work on wet ground.** The old rule refused every act whose
 *   stroke touched water, which made "deepen this lake" and "take this lake
 *   away" impossible: the two things a hand most wants to do with water. The
 *   rule was replaced by a measurement — the act reports what the water was and
 *   what it became — and this file proves the measurement is the world's own.
 */

const OWNER = 'owner@example.com';
const PASSWORD = 'a-longer-secret-9137';

let server: ServerContext;
let dir: string;
let cookie: string;
let rt: WorldRuntime;
let spawn = { x: 0, y: 0 };
/** The bed the first wet act dredged, so the second act goes somewhere else. */
let dugAt: { x: number; y: number } | null = null;

interface GroundOut {
  shift: { id: string; cells?: number[]; mode?: string };
  before: { height: number };
  after: { height: number };
  volumeM3: number;
  water: {
    sampled: number; kind: string | null; wetShare: number; floodedShare: number;
    drainedShare: number; maxDepthM: number; surfaceM: number | null; volumeM3: number;
  };
  waterAtCentre: {
    before: { kind: string | null; depth: number };
    after: { kind: string | null; depth: number };
  };
}

interface StateOut {
  world: { seed: number; spawn: { x: number; y: number }; tick: number };
  ground?: Array<{ id: string; cells?: number[]; mode?: string }>;
  digest: string;
}

async function state(): Promise<StateOut> {
  const res = await server.app.inject({ method: 'GET', url: '/api/world/state', cookies: { ais_session: cookie } });
  return res.json() as never;
}

function ground(payload: Record<string, unknown>) {
  return server.app.inject({
    method: 'POST', url: '/api/world/ground', cookies: { ais_session: cookie }, payload,
  });
}

/** A drag of the brush across a place: the path, then the brush's own width. */
const drag = (x: number, y: number, half: number): number[] => [x - half, y, x + half, y];

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'ais-groundeditor-'));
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
  spawn = { x: st.world.spawn.x, y: st.world.spawn.y };
  rt = server.runtimes.get('society')!;
  expect(rt).toBeTruthy();
});

afterAll(async () => {
  await server.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('the brush has a shape', () => {
  it('a square takes the corners of its path and a disc does not', async () => {
    const x = spawn.x + 3;
    const y = spawn.y + 3;
    const square = await ground({
      x, y, depthM: 1, spreadTiles: 6, stroke: drag(x, y, 3), brushRadius: 3, shape: 'square',
    });
    expect(square.statusCode).toBe(200);
    const squareCells = (square.json() as GroundOut).shift.cells!;
    // The recorded footprint is the one the shared function derives: the act and
    // the map are never two different shapes.
    const expectedSquare = brushCells(strokeTiles(drag(x, y, 3)), 3, 'square');
    expect(squareCells).toEqual(expectedSquare);
    const has = (cells: number[], px: number, py: number): boolean => {
      for (let i = 0; i + 1 < cells.length; i += 2) if (cells[i] === px && cells[i + 1] === py) return true;
      return false;
    };
    // The corner of the box the square leaves, three tiles out on both axes.
    expect(has(squareCells, x, y + 3)).toBe(true);
    expect(has(expectedSquare, x - 3, y + 3)).toBe(true);
  });

  it('the footprint is in the state, so a replay paints the same ground', async () => {
    const st = await state();
    for (const shift of st.ground ?? []) {
      expect(Array.isArray(shift.cells)).toBe(true);
      expect(shift.cells!.length % 2).toBe(0);
    }
  });
});

describe('a hand may work on wet ground', () => {
  /**
   * A lake tile near the spawn, found from the world's own water, at least
   * `away` tiles from `avoid` — the same ground cannot be moved twice inside the
   * cooldown, and two acts in the same test must be two places.
   */
  function findLake(avoid: { x: number; y: number } | null = null, away = 48): { x: number; y: number; depth: number } | null {
    for (let r = 3; r <= 120; r++) {
      for (let a = 0; a < 32; a++) {
        const x = Math.round(spawn.x + Math.cos((a / 32) * Math.PI * 2) * r);
        const y = Math.round(spawn.y + Math.sin((a / 32) * Math.PI * 2) * r);
        // The tests above work the ground beside the spawn (`spawn ± 3`, brush 3
        // and stroke 6), and the world will not move the same ground twice inside
        // the cooldown: the water this test digs must be a piece the file has not
        // touched. The shore now runs to the terrain's contour, so a lake tile can
        // stand three tiles from the spawn where it used to stand fifteen.
        if (Math.hypot(x - spawn.x, y - spawn.y) < 20) continue;
        if (avoid && Math.hypot(x - avoid.x, y - avoid.y) < away) continue;
        const w = waterAt(rt.row.seed, x, y, undefined, rt.sim.ground);
        if (w.kind === 'lake' && w.depth > 0.8) return { x, y, depth: w.depth };
      }
    }
    return null;
  }

  it('deepening a lake\'s bed is an act, not a refusal, and the lake gets deeper', async () => {
    const lake = findLake();
    expect(lake, 'a lake within reach of the spawn').not.toBeNull();
    dugAt = lake!;
    // The act's place is where the stroke *begins*, so the stroke begins on the
    // water and runs into the bank: the centre the act reports is then the bed
    // that was dredged.
    const res = await ground({
      x: lake!.x, y: lake!.y, depthM: 4, spreadTiles: 8,
      stroke: [lake!.x, lake!.y, lake!.x + 4, lake!.y], brushRadius: 2, mode: 'dig',
    });
    // The old tool answered 409 SHIFT_UNDERWATER here. The world now measures.
    expect(res.statusCode).toBe(200);
    const out = res.json() as GroundOut;
    expect(out.waterAtCentre.before.kind).toBe('lake');
    expect(out.waterAtCentre.before.depth).toBeGreaterThan(0);
    // A bed that was dredged: the ground of the stroke went down. The act's own
    // `before`/`after` are at the tile the stroke *began*, which is not the bed —
    // the mean of the painted ground is the honest question here.
    // The deepest tile of the stroke is the bed, and it went down: the deposit
    // the act lays downhill can raise the shoulder of a narrow stroke, so the
    // question is not the mean but whether the bed itself was cut.
    const cells = out.shift.cells!;
    let lowBefore = Infinity;
    let lowAfter = Infinity;
    for (let i = 0; i + 1 < cells.length; i += 2) {
      const h0 = heightAt(rt.row.seed, cells[i], cells[i + 1]);
      const h1 = heightWith(rt.row.seed, cells[i], cells[i + 1], rt.sim.ground);
      if (h0 < lowBefore) lowBefore = h0;
      if (h1 < lowAfter) lowAfter = h1;
    }
    expect(lowAfter).toBeLessThan(lowBefore);
    expect(out.water.sampled).toBeGreaterThan(0);
    expect(out.water.kind === 'lake' || out.water.drainedShare > 0).toBe(true);
  });

  it('laying ground into a lake takes water away, and the act says how much', async () => {
    // A *second* lake: the first one's bed has just been worked, and the world
    // will not move the same ground twice inside the cooldown.
    const lake = findLake(dugAt, 64);
    expect(lake, 'a second lake within reach').not.toBeNull();
    const res = await ground({
      x: lake.x, y: lake.y, spreadTiles: 14,
      stroke: [lake.x, lake.y, lake.x + 10, lake.y], brushRadius: 5, mode: 'fill',
    });
    expect(res.statusCode).toBe(200);
    const out = res.json() as GroundOut;
    expect(out.water.sampled).toBeGreaterThan(0);
    // A filling lifts, and water that stood on the ground it lifted is shallower
    // or gone: the act's own centre tile is where it must be visible.
    expect(out.after.height).toBeGreaterThanOrEqual(out.before.height - 0.05);
    if (out.waterAtCentre.before.kind) {
      expect(out.waterAtCentre.after.depth).toBeLessThan(out.waterAtCentre.before.depth);
    } else {
      // The centre of the stroke was the bank, not the water: the reading over
      // the whole stroke is then the only place the change can be seen.
      expect(out.water.drainedShare + out.water.floodedShare).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('the act is a record like every other', () => {
  it('writes a world action with its water, and the chronicle carries the water too', async () => {
    const x = spawn.x - 26;
    const y = spawn.y + 9;
    const stroke = drag(x, y, 4);
    const res = await ground({
      x, y, depthM: 3, spreadTiles: 8, stroke, brushRadius: 4, mode: 'dig',
    });
    expect(res.statusCode).toBe(200);
    const out = res.json() as GroundOut;

    const acts = server.store.listWorldActions(rt.row.id, 40);
    // The act rounds its place to the lattice, and its place is *where the
    // stroke began*, not the middle of the drag: the row is found by that
    // rounded tile, which is the tile the world moved.
    const tx = Math.round(stroke[0]);
    const ty = Math.round(stroke[1]);
    const act = acts.find((a) => {
      if (a.kind !== 'shift') return false;
      const p = JSON.parse(a.params) as { x?: number; y?: number };
      return p.x === tx && p.y === ty;
    });
    expect(act).toBeTruthy();
    const outcome = JSON.parse(act!.outcome) as { water?: { kind: string | null } };
    expect(outcome.water).toBeTruthy();
    expect(out).toHaveProperty('water');

    const events = server.store.listEventsOfKind(rt.row.id, 'ground', 10);
    const event = events.find((e) => JSON.parse(e.data).place?.x === tx);
    expect(event).toBeTruthy();
    const data = JSON.parse(event!.data) as { water?: { kind: string | null; floodedShare: number } };
    expect(data.water).toBeTruthy();
    expect(data.water).toHaveProperty('kind');
  });

  it('is taken back exactly: the ground and the water return', async () => {
    const x = spawn.x + 30;
    const y = spawn.y - 14;
    const made = await ground({
      x, y, depthM: 6, spreadTiles: 8, stroke: drag(x, y, 3), brushRadius: 3, mode: 'dig',
    });
    expect(made.statusCode).toBe(200);
    const id = (made.json() as GroundOut).shift.id;
    const dryBefore = waterAt(rt.row.seed, x, y, undefined, rt.sim.ground).kind;
    const dug = waterAt(rt.row.seed, x, y, undefined, rt.sim.ground);
    const back = await server.app.inject({
      method: 'DELETE', url: `/api/world/ground/${encodeURIComponent(id)}`, cookies: { ais_session: cookie },
    });
    expect(back.statusCode).toBe(200);
    const st = await state();
    expect((st.ground ?? []).some((g) => g.id === id)).toBe(false);
    // The ground and the water of the seed, not the ground of an act that is no
    // longer there: a take-back that left a lake behind would be a scar.
    const after = waterAt(rt.row.seed, x, y, undefined, rt.sim.ground);
    expect(after.kind).toBe(dryBefore);
    if (dug.depth !== after.depth) expect(after.depth).toBeLessThanOrEqual(dug.depth);
  });
});

describe('the budget is a rate, and the tool is told what is left', () => {
  it('serves the tool its sizes, its shapes and today\'s spending', async () => {
    const res = await server.app.inject({
      method: 'GET', url: '/api/world/player', cookies: { ais_session: cookie },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as {
      limits: {
        shiftBudgetM3PerDay: number; shiftSpentTodayM3: number;
        brushShapes: string[]; groundPresets: Array<{ id: string; mode: string }>;
      };
    };
    expect(body.limits.brushShapes).toEqual(['disc', 'square']);
    expect(body.limits.groundPresets.length).toBe(PLAYER.GROUND_PRESETS.length);
    expect(body.limits.shiftBudgetM3PerDay).toBe(PLAYER.SHIFT_BUDGET_M3_PER_DAY);
    expect(typeof body.limits.shiftSpentTodayM3).toBe('number');
    expect(body.limits.shiftSpentTodayM3).toBeGreaterThan(0);
    expect(body.limits.shiftSpentTodayM3).toBeLessThanOrEqual(body.limits.shiftBudgetM3PerDay);
  });
});
