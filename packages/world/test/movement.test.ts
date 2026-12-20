import { describe, expect, it } from 'vitest';
import {
  BODY, BodyWorld, WORLD, ageYearsAt, canStep, findSpawn, spawnBand, stepBodies, tileAt, waterCapacity, type Body,
} from '../src/index';

/**
 * The pace of the clock is not the pace of a person.
 *
 * The server advances the band a fraction of a simulated minute per tick: at 1×
 * that is 0.6 minutes under the ten-minute day (0.05 under the old four-hour
 * day), finer than the three-minute steps the rest of the tests use. Every
 * defect below was invisible at three minutes and fatal at the server's pace,
 * in production, on the world that is deployed:
 *
 *  - a step shorter than a tile was discarded, so a body on a terrace took
 *    nothing and stood there;
 *  - the die of a stumble was a hash of the place and the last decision, so it
 *    threw the same number every tick and a body unlucky once was injured
 *    twenty times a minute;
 *  - a route planned from the tile the body was rounded into could begin across
 *    a face, and the body slid along the face for ever.
 *
 * Fourteen of eighteen people died of thirst beside water they could see. These
 * tests are the ones that would have caught it.
 */
const PRODUCTION = 2843028677;
/** The spot the production band died on: a terrace at 53 m with a bank 8 tiles off. */
const TERRACE: readonly [number, number] = [-3733.5, -863.5];
/** One tick of the clock at 1×, in simulated minutes: 0.6 at the ten-minute day. */
const TICK_AT_1X = (WORLD.TICK_INTERVAL_MS / 1000) * WORLD.SIM_MINUTES_PER_REAL_SECOND;

function thirstyBody(seed: number, x: number, y: number): { world: BodyWorld; body: Body } {
  const spawn = findSpawn(seed);
  const world = new BodyWorld(seed);
  // A grown body: the drawn band opens with children as well (session 140),
  // and a two-year-old's water capacity is a different quantity from an
  // adult's — the walk is the same, the store it fills is not.
  const body = spawnBand(seed, spawn, 0, world).find((b) => ageYearsAt(b, 0) >= BODY.ADULT_AGE_YEARS)!;
  body.x = x;
  body.y = y;
  // A fifth of the store, not a fixed 0.2 L: the store is sized to the body
  // (2-4 L for a grown person), so a fifth is below thirst and emergency for
  // any of them, and how long it lasts before the walk ends does not depend on
  // who the seed drew (session 174: 0.2 L was empty before the bank was
  // reached at the ten-minute day's pace).
  body.waterL = waterCapacity(body) * 0.2;
  body.energyKcal = 2500;
  body.fatigue = 0.5;
  body.injury = 0;
  body.health = 1;
  body.action = 'idle';
  body.engaged = false;
  body.goalX = null;
  body.goalY = null;
  body.actionUntil = 0;
  body.lastDecision = -1000;
  body.lastMoved = 0;
  body.stepCarry = 0;
  return { world, body };
}

function live(world: BodyWorld, body: Body, hours: number, dt: number): { moved: number; hours: number } {
  const x0 = body.x;
  const y0 = body.y;
  let t = 0;
  for (let i = 0; i < Math.round((hours * 60) / dt); i++) {
    stepBodies(world, [body], t, dt);
    t += dt;
  }
  return { moved: Math.hypot(body.x - x0, body.y - y0), hours };
}

describe('a body walks at the pace the server runs, not only at the pace of a probe', () => {
  it('reaches the bank from the terrace the production band died on', () => {
    const { world, body } = thirstyBody(PRODUCTION, TERRACE[0], TERRACE[1]);
    // Four simulated hours: the bank is eight tiles off and the ten-minute day's
    // pace walks 0.140625 tiles a simulated minute, slowing on slopes and in
    // the shallows — the walk is the better part of an hour, and the body
    // drinks for `DRINK_MINUTES` after it. Two hours was measured short of the
    // drink: the body had walked over three tiles and was still on its way when
    // the hour ran out (session 174).
    const { moved } = live(world, body, 4, TICK_AT_1X);
    expect(body.cause).toBeNull();
    expect(moved).toBeGreaterThan(3);
    expect(
      body.waterL,
      `water ${body.waterL.toFixed(2)} L at ${body.x.toFixed(1)},${body.y.toFixed(1)} doing ${body.action} after ${moved.toFixed(2)} tiles`,
    ).toBeGreaterThan(1);
  }, 60_000);

  it('walks the same ground however finely the hour is cut', () => {
    for (const dt of [0.05, 0.1, 0.2, 0.4, 3]) {
      const { world, body } = thirstyBody(PRODUCTION, TERRACE[0], TERRACE[1]);
      const { moved } = live(world, body, 4, dt);
      // A body that cannot move at one pace and can at another is a defect of
      // the code and not of the world: the ground is the same ground.
      expect(moved, `a body walked ${moved.toFixed(2)} tiles in four simulated hours at dt ${dt}`).toBeGreaterThan(2);
      expect(
        body.waterL,
        `water at dt ${dt}: ${body.waterL.toFixed(2)} L at ${body.x.toFixed(1)},${body.y.toFixed(1)} doing ${body.action}`,
      ).toBeGreaterThan(1);
    }
  }, 180_000);

  it('banks at most one tile of motion it could not walk', () => {
    const { world, body } = thirstyBody(PRODUCTION, TERRACE[0], TERRACE[1]);
    // A goal across the terrace face it cannot climb: the body pushes and banks.
    body.action = 'wander';
    body.actionUntil = 1e9;
    body.goalX = TERRACE[0] + 30;
    body.goalY = TERRACE[1];
    for (let i = 0; i < 400; i++) stepBodies(world, [body], i * 0.05, 0.05);
    expect(body.stepCarry).toBeLessThanOrEqual(BODY.STEP_CARRY_MAX_TILES);
    expect(body.stepCarry).toBeGreaterThanOrEqual(0);
  }, 60_000);

  it('descends the water field, which cannot circle', () => {
    const world = new BodyWorld(PRODUCTION);
    let x = Math.round(TERRACE[0]);
    let y = Math.round(TERRACE[1]);
    let steps = world.waterPath(x, y)?.length ?? 0;
    expect(steps).toBeGreaterThan(2);
    for (let i = 0; i < 20 && steps > 1; i++) {
      const next = world.nextWaterStep(x, y);
      expect(next, `no step off the field at ${x},${y}`).not.toBeNull();
      // One tile, next to the one it stands on.
      expect(Math.max(Math.abs(next!.x - x), Math.abs(next!.y - y))).toBe(1);
      x = next!.x;
      y = next!.y;
      const left = world.waterPath(x, y)?.length ?? 0;
      expect(left, `the walk got longer at ${x},${y}`).toBeLessThan(steps);
      steps = left;
    }
    expect(steps).toBeLessThanOrEqual(1);
  }, 60_000);
});

describe('the step rule is one rule', () => {
  it('refuses a terrace face and allows the terrace above it', () => {
    const here = tileAt(PRODUCTION, -3734, -864);
    const drop = tileAt(PRODUCTION, -3733, -864);
    const above = tileAt(PRODUCTION, -3734, -863);
    expect(Math.abs(drop.height - here.height)).toBeGreaterThan(BODY.CLIFF_STEP_M);
    expect(canStep(here, drop)).toBe(false);
    expect(Math.abs(above.height - here.height)).toBeLessThan(BODY.CLIFF_STEP_M);
    expect(canStep(here, above)).toBe(true);
  });
});

describe('a band at the pace of the deployed world', () => {
  it('survives its first day whole, and one step of the clock is not a stumble', () => {
    const world = new BodyWorld(PRODUCTION);
    const bodies = spawnBand(PRODUCTION, findSpawn(PRODUCTION), 0, world);
    const day = (24 * 60) / TICK_AT_1X;
    for (let i = 0; i < day; i++) stepBodies(world, bodies, i * TICK_AT_1X, TICK_AT_1X);
    const dead = bodies.filter((b) => b.cause);
    expect(dead.map((b) => `${b.id}:${b.cause}`)).toEqual([]);
    // Nobody is a walking bruise: the die is thrown per step and not per place.
    for (const b of bodies) expect(b.injury).toBeLessThan(0.7);
    expect(Math.min(...bodies.map((b) => b.waterL))).toBeGreaterThan(0.1);
    expect(WORLD.MINUTES_PER_DAY).toBe(1440);
  }, 180_000);
});
