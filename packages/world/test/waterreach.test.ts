import { describe, expect, it } from 'vitest';
import { BODY, BodyWorld, WaterReach, findSpawn, spawnBand, stepBodies, tileAt, waterCapacity } from '../src';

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
    for (let i = 0; i < 200 && body.waterL <= before; i++) {
      tick += BODY.MAX_STEP_MINUTES ?? 2;
      stepBodies(world, [body], tick, 2);
    }
    expect(body.waterL).toBeGreaterThan(before);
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
