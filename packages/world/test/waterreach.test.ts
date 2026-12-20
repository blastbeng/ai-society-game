import { describe, expect, it } from 'vitest';
import {
  BODY, BodyWorld, CAMP, WaterReach, canStep, findSpawn, groundShapeOf, spawnBand, stepBodies, tileAt, waterCapacity,
  type GroundShift,
} from '../src';

/**
 * The horizon of the water disc is a budget of the flood, not a property of the
 * ground.
 *
 * A body asking "where is the bank" used to be answered from a 48-tile disc and
 * from nothing else: a place twenty steps past the rim was told *there is no
 * water*, and the reflex layer fell back on "water in sight, else ten steps
 * downhill" — a rule that stops on the first flat terrace and points down faces
 * the legs may not take. Measured over 3 281 sampled places on seeds
 * 1234/42/7 (`scripts/measure-water.ts`): **3 034 arrived, 247 did not (92.5 %)**.
 * The histogram of the true walk on seed 42 showed 37 of 41 stranded places
 * needed 49–96 steps and exactly one needed more than 96, so the disc is
 * re-flooded once at `WATER_COVER_GROW_TILES` before a body is told it stands in
 * a desert. After: **3 248 of 3 281 (99.0 %)**, and the 33 that remain are more
 * than 384 m from a bank, which is the honest answer.
 */

/** The coordinates below were measured on 2026-11-14; the terrain is a pure
 *  function of the seed, so they are stable, and a change that moves them is a
 *  change of the ground and deserves a fresh measurement. */
const BEYOND_FORTY_EIGHT = { seed: 42, x: -2616, y: -912 };
const BEYOND_NINETY_SIX = { seed: 7, x: -1416, y: 1056 };

describe('the water disc grows when it comes up empty', () => {
  it('labels a place the 48-tile disc cannot, and keeps the wider field', () => {
    const { seed, x, y } = BEYOND_FORTY_EIGHT;
    const reach = new WaterReach(seed);
    reach.cover(x, y, BODY.WATER_COVER_RADIUS_TILES);
    // The disc as it was: no bank.
    expect(reach.distance(x, y, false)).toBe(-1);
    expect(reach.radiusTiles).toBe(BODY.WATER_COVER_RADIUS_TILES);
    // Asked as a body asks: the disc grows once and the answer is a walk.
    const walked = reach.distance(x, y);
    expect(walked).toBeGreaterThan(BODY.WATER_COVER_RADIUS_TILES);
    expect(reach.radiusTiles).toBe(BODY.WATER_COVER_GROW_TILES);
    // And the field it grew is the one it keeps: the same place, asked again,
    // is answered from the same flood and not re-made.
    expect(reach.distance(x, y)).toBe(walked);
    expect(reach.radiusTiles).toBe(BODY.WATER_COVER_GROW_TILES);
  }, 120_000);

  it('walks from there to a bank the flood can name', () => {
    const { seed, x, y } = BEYOND_FORTY_EIGHT;
    const world = new BodyWorld(seed);
    let at = { x, y };
    const start = world.water.distance(at.x, at.y);
    expect(start).toBeGreaterThan(0);
    for (let step = 0; step < BODY.WATER_PATH_STEPS; step++) {
      const next = world.nextWaterStep(at.x, at.y);
      if (!next) break;
      at = next;
    }
    // Following the field strictly lowers the count, so the walk ends on the
    // bank and not in a circle.
    expect(world.water.distance(at.x, at.y)).toBe(0);
    expect(world.local(at.x, at.y).waterNear).toBe(true);
  }, 120_000);

  it('still says no when the ground has no bank within the grown horizon', () => {
    const { seed, x, y } = BEYOND_NINETY_SIX;
    const reach = new WaterReach(seed);
    expect(reach.distance(x, y)).toBe(-1);
    // The refusal is only made after the full horizon has been tried.
    expect(reach.radiusTiles).toBe(BODY.WATER_COVER_GROW_TILES);
  }, 120_000);

  it('stops walking the eye alone and drinks, from a place the old disc refused', () => {
    const { seed, x, y } = BEYOND_FORTY_EIGHT;
    const spawn = findSpawn(seed);
    const world = new BodyWorld(seed);
    const body = spawnBand(seed, spawn, 0, world)[0];
    body.x = x;
    body.y = y;
    body.waterL = waterCapacity(body) * 0.1;
    body.action = 'drink';
    body.engaged = true;
    body.goalX = x;
    body.goalY = y;
    body.actionUntil = 0;
    const before = body.waterL;
    let tick = 0;
    // The bank lies 49–96 tiles off and the ten-minute day walks 0.140625 tiles
    // a simulated minute: 96 tiles straight take ~683 minutes, a routed way
    // round a headland more. The budget is 1 600 simulated minutes (225 tiles
    // of nominal ground). The body survives the wait: its health drains at most
    // 0.02 an hour under thirst, so even the longest walk costs half its health
    // and not its life (session 174).
    for (let i = 0; i < 800 && body.waterL <= before; i++) {
      tick += BODY.MAX_STEP_MINUTES ?? 2;
      stepBodies(world, [body], tick, 2);
    }
    expect(body.waterL, `still thirsty at ${body.x.toFixed(1)},${body.y.toFixed(1)} after ${tick} min`).toBeGreaterThan(before);
  }, 300_000);
});

describe('a place with no water at all is answered honestly', () => {
  it('does not invent a bank in the middle of dry country', () => {
    const { seed, x, y } = BEYOND_NINETY_SIX;
    const world = new BodyWorld(seed);
    const tile = tileAt(seed, x, y);
    expect(tile.water).toBeFalsy();
    expect(world.nextWaterStep(x, y)).toBeNull();
    expect(world.waterPath(x, y)).toBeNull();
  }, 120_000);
});

/**
 * The elevation field is a record, and every reader takes the records or it is
 * a defect (session 40). The walk to water was the one reader that did not: the
 * flood labelled the *moved* ground, but the step it offered was judged from the
 * planet's own height, so a thirsty body on a dug bowl or on a slide's deposit
 * was refused the step the field had just told it to take.
 *
 * Measured on seed 1234 (2026-11-15, before the fix): with a bowl of 30 m over
 * four tiles at (-3192,-1662), **89 of the 914 places the flood labelled had no
 * step at all**, and 35 of 74 sampled bodies with a bank the flood called
 * reachable never drank in 800 simulated minutes — they stood against the moved
 * slope. The fixture below is one of those places.
 */
const MOVED_GROUND: GroundShift = {
  id: 'water-walk',
  x: -3192, y: -1662,
  radiusTiles: 4, dropM: 30, spreadTiles: 4,
  tick: 1_000, by: 'test',
};
const STRANDED_ON_MOVED_GROUND = { seed: 1234, x: -3190, y: -1669 };

describe('the walk to water reads the ground a hand moved', () => {
  it('offers a legal step from every place the flood can label on the moved ground', () => {
    const world = new BodyWorld(STRANDED_ON_MOVED_GROUND.seed);
    world.setShifts([MOVED_GROUND]);
    const shape = groundShapeOf(STRANDED_ON_MOVED_GROUND.seed, MOVED_GROUND);
    let labelled = 0;
    const refused: string[] = [];
    const illegal: string[] = [];
    const notNeighbour: string[] = [];
    for (let y = Math.floor(shape.minY); y <= shape.maxY; y++) {
      for (let x = Math.floor(shape.minX); x <= shape.maxX; x++) {
        const left = world.water.distance(x, y);
        if (left <= 0) continue;
        labelled++;
        const next = world.nextWaterStep(x, y);
        if (!next) {
          refused.push(`${x},${y} (${left} left)`);
          continue;
        }
        // The field already crossed this edge, so the moved ground must accept
        // it: a step the leg cannot take is not a step.
        if (!canStep(world.tile(x, y), world.tile(next.x, next.y))) illegal.push(`${x},${y}->${next.x},${next.y}`);
        if (Math.abs(next.x - x) > 1 || Math.abs(next.y - y) > 1) notNeighbour.push(`${x},${y}->${next.x},${next.y}`);
      }
    }
    // The probe must really cover labelled ground, or it proves nothing.
    expect(labelled).toBeGreaterThan(150);
    expect(refused).toEqual([]);
    expect(illegal).toEqual([]);
    expect(notNeighbour).toEqual([]);
  }, 120_000);

  it('keeps the same invariant on the planet\'s own ground, where nothing moved', () => {
    const world = new BodyWorld(STRANDED_ON_MOVED_GROUND.seed);
    const shape = groundShapeOf(STRANDED_ON_MOVED_GROUND.seed, MOVED_GROUND);
    let labelled = 0;
    let refused = 0;
    for (let y = Math.floor(shape.minY); y <= shape.maxY; y++) {
      for (let x = Math.floor(shape.minX); x <= shape.maxX; x++) {
        if (world.water.distance(x, y) <= 0) continue;
        labelled++;
        if (!world.nextWaterStep(x, y)) refused++;
      }
    }
    // The invariant is not a new rule for moved ground: it is the rule the
    // untouched world already kept, and the records must not break it.
    expect(labelled).toBeGreaterThan(150);
    expect(refused).toBe(0);
  }, 120_000);

  it('stops where the feet can drink, instead of walking past the bank', () => {
    const { seed } = STRANDED_ON_MOVED_GROUND;
    const world = new BodyWorld(seed);
    world.setShifts([MOVED_GROUND]);
    const body = spawnBand(seed, findSpawn(seed), 0, world)[0];
    // Measured 2026-11-15: from here the field offers the bank tile at
    // (-3186,-1659) in one step, but the goal the water path had named is
    // *behind* it (-3188,-1660). The walk reached the bank, went on towards the
    // goal, and the field pulled it back: 400 simulated minutes of oscillation
    // between two tiles 0.3 apart, and no drink.
    body.x = -3186.617;
    body.y = -1659.309;
    body.waterL = waterCapacity(body) * 0.08;
    body.action = 'drink';
    body.engaged = false;
    body.goalX = -3188;
    body.goalY = -1660;
    body.actionUntil = 400;
    const before = body.waterL;
    let tick = 0;
    for (let i = 0; i < 12 && body.waterL <= before && !body.cause; i++) {
      tick += 2;
      stepBodies(world, [body], tick, 2);
    }
    expect(body.waterL).toBeGreaterThan(before);
    // And it drank from the ground under its feet, not from the aim.
    const here = world.local(Math.round(body.x), Math.round(body.y));
    expect(here.waterNear || (here.water && here.waterDepth <= BODY.DRINK_DEPTH_M)).toBe(true);
  }, 120_000);

  it('walks a thirsty body to the bank across the moved ground', () => {
    const { seed, x, y } = STRANDED_ON_MOVED_GROUND;
    const world = new BodyWorld(seed);
    world.setShifts([MOVED_GROUND]);
    const body = spawnBand(seed, findSpawn(seed), 0, world)[0];
    body.x = x;
    body.y = y;
    body.waterL = waterCapacity(body) * 0.08;
    body.action = 'drink';
    body.engaged = true;
    body.goalX = x;
    body.goalY = y;
    body.actionUntil = 0;
    const before = body.waterL;
    let tick = 0;
    // The flood says a bank is reachable from here, so the body must reach it:
    // 200 steps is ten times the walk the field counts.
    const left = world.water.distance(x, y);
    expect(left).toBeGreaterThan(0);
    for (let i = 0; i < 200 && body.waterL <= before && !body.cause; i++) {
      tick += 2;
      stepBodies(world, [body], tick, 2);
    }
    expect(body.cause).toBeNull();
    expect(body.waterL).toBeGreaterThan(before);
  }, 120_000);
});

describe('the discs of the places asked about are kept', () => {
  it('floods each place once, and answers the same when the band walks back and forth', () => {
    const seed = 1234;
    const spawn = findSpawn(seed);
    const reach = new WaterReach(seed);
    const ax = Math.round(spawn.x);
    const ay = Math.round(spawn.y);
    // A second place two bays away: the disc of the first does not reach it.
    const bx = ax + 64;
    const by = ay;
    const warmA = reach.distance(ax, ay);
    expect(warmA).toBeGreaterThanOrEqual(0);
    reach.distance(bx, by);
    const floods = reach.floods;
    expect(floods).toBeGreaterThanOrEqual(2);
    const a1 = reach.distance(ax, ay);
    const b1 = reach.distance(bx, by);
    const a2 = reach.distance(ax, ay);
    const b2 = reach.distance(bx, by);
    // Same answers, and not one tile flooded again: on the ten-minute day a band
    // holding two places far apart re-flooded 9 409 tiles on every decision of
    // every body standing past the rim of the one disc (seed 1234, 3 465 floods
    // in 20 days, 83 s of the 91 s the band ran — session 174).
    expect(a2).toBe(a1);
    expect(b2).toBe(b1);
    expect(reach.floods).toBe(floods);
  }, 120_000);

  it('keeps a bounded cache: more places than it holds evict the oldest, and the answer is the ground\'s', () => {
    const seed = 1234;
    const spawn = findSpawn(seed);
    const reach = new WaterReach(seed);
    const ax = Math.round(spawn.x);
    const ay = Math.round(spawn.y);
    const first = reach.distance(ax, ay);
    expect(first).toBeGreaterThanOrEqual(0);
    // Flood more places than `WATER_COVER_DISCS` keeps.
    for (let i = 1; i <= BODY.WATER_COVER_DISCS + 2; i++) {
      reach.cover(ax + i * (BODY.WATER_COVER_RADIUS_TILES * 2), ay, BODY.WATER_COVER_RADIUS_TILES);
    }
    const floods = reach.floods;
    // The first disc was evicted, so asking about its place again floods it
    // once more — and the answer is the same ground's answer.
    expect(reach.distance(ax, ay)).toBe(first);
    expect(reach.floods).toBe(floods + 1);
  }, 120_000);
});

describe('the bounded reach agrees with the flood', () => {
  it('says yes exactly where the walk the flood counts fits in the steps asked', () => {
    const seed = 1234;
    const spawn = findSpawn(seed);
    const world = new BodyWorld(seed);
    const cx = Math.round(spawn.x);
    const cy = Math.round(spawn.y);
    const steps = CAMP.WATER_REACH_TILES + 1;
    // One flood at the centre covers the whole lattice below, so every `distance`
    // read is final (no label read from the rim of the disc).
    world.water.cover(cx, cy);
    let yes = 0;
    for (let dy = -10; dy <= 10; dy += 5) {
      for (let dx = -10; dx <= 10; dx += 5) {
        const x = cx + dx;
        const y = cy + dy;
        const d = world.water.distance(x, y, false);
        const bounded = world.waterWithin(x, y, steps);
        expect(bounded, `(${x},${y}) flood ${d} steps ${steps}`).toBe(d >= 0 && d <= steps);
        if (bounded) yes += 1;
      }
    }
    expect(yes).toBeGreaterThan(0);
  }, 120_000);
});
