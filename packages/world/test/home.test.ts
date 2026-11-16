import { describe, expect, it } from 'vitest';
import {
  BODY, BodyWorld, atWorkHere, findSpawn, glycogenCapacity, spawnBand, stepBodies, waterCapacity,
  type Body,
} from '../src/index';

/**
 * A home is the ground that feeds you (session 51).
 *
 * Before this unit a home range was the place a body was born into, and it was
 * the place it went back to for as long as it lived. With the ground giving only
 * what stands on it (session 50) that becomes a loop: the band eats its own
 * range, walks out to the food, is called back to what it has already eaten, and
 * does it again — measured on the shipped world, 6.6–11.0 tiles from where it
 * started at thirty *and* at sixty days.
 *
 * The mechanism tested here has two halves and no content: a hungry body goes to
 * the richest ground it can see when nothing it can see is worth eating, and a
 * real meal carries its home to the ground that gave it.
 */

const SEED = 1234;

/** A tile near the spawn with as much food on it as the ground offers. */
function richTile(world: BodyWorld, seed: number): { x: number; y: number; food: number } {
  const spawn = findSpawn(seed);
  let best: { x: number; y: number; food: number } | null = null;
  for (let dy = -8; dy <= 8; dy++) {
    for (let dx = -8; dx <= 8; dx++) {
      const tx = Math.round(spawn.x) + dx;
      const ty = Math.round(spawn.y) + dy;
      const sense = world.local(tx, ty);
      if (!sense.walkable || sense.water || sense.food < 0.3) continue;
      if (!best || sense.food > best.food) best = { x: tx, y: ty, food: sense.food };
    }
  }
  expect(best).not.toBeNull();
  return best!;
}

/** A body of the band, standing on a tile, with the stores a living body has. */
function standing(world: BodyWorld, x: number, y: number): Body {
  const spawn = findSpawn(SEED);
  const body = spawnBand(SEED, spawn, 0, world)[0];
  body.x = x;
  body.y = y;
  body.waterL = waterCapacity(body);
  body.fatigue = 0;
  body.coreC = 37;
  return body;
}

/**
 * The eyes narrowed and the ground around a tile eaten out, so that "everything
 * a body can see" is a patch a test can actually strip. `SCAN_RADII` is the
 * world's own parameter, and it is restored by the caller.
 */
function strippedWorld(): { world: BodyWorld; body: Body; tile: { x: number; y: number; food: number } } {
  const world = new BodyWorld(SEED);
  const spawn = findSpawn(SEED);
  const tile = richTile(world, SEED);
  const body = standing(world, tile.x, tile.y);
  // The home is the spawn: the ground the band has been eating out for weeks.
  body.homeX = Math.round(spawn.x);
  body.homeY = Math.round(spawn.y);
  for (let dy = -4; dy <= 4; dy++) {
    for (let dx = -4; dx <= 4; dx++) {
      if (Math.hypot(dx, dy) > 4.6) continue;
      // Six takes a tile: the share is 0.35 a time, so nothing inside the ring
      // is worth stopping for any more.
      for (let n = 0; n < 6; n++) {
        world.now = 0;
        world.takeFrom(tile.x + dx, tile.y + dy, 0);
      }
    }
  }
  world.now = 2;
  body.energyKcal = 200;
  body.action = 'idle';
  body.goalX = null;
  body.goalY = null;
  body.engaged = false;
  body.actionUntil = 0;
  return { world, body, tile };
}

/** Run `body` through the test with the eyes narrowed, and restore the world. */
function withNarrowEyes<T>(run: () => T): T {
  const radii = BODY.SCAN_RADII;
  (BODY as { SCAN_RADII: number[] }).SCAN_RADII = [2, 3, 4];
  try {
    return run();
  } finally {
    (BODY as { SCAN_RADII: number[] }).SCAN_RADII = radii;
  }
}

describe('the home follows the meal', () => {
  it('carries a home to the ground a real meal came from', () => {
    const world = new BodyWorld(SEED);
    const spawn = findSpawn(SEED);
    const tile = richTile(world, SEED);
    const body = standing(world, tile.x, tile.y);
    // The band's home is somewhere else: the ground it was born on.
    body.homeX = Math.round(spawn.x);
    body.homeY = Math.round(spawn.y);
    expect(Math.hypot(body.homeX - tile.x, body.homeY - tile.y)).toBeGreaterThan(1);
    // Room in the store for a meal: a body that can eat, eats what it finds.
    body.energyKcal = 500;
    body.action = 'forage';
    body.goalX = tile.x;
    body.goalY = tile.y;
    body.engaged = true;
    body.actionUntil = 0;

    stepBodies(world, [body], 2, 0.05);

    expect(body.homeX).toBe(Math.round(body.x));
    expect(body.homeY).toBe(Math.round(body.y));
    expect(body.homeX).toBe(tile.x);
    expect(body.homeY).toBe(tile.y);
  });

  it('leaves a home where it is when the meal is a nibble', () => {
    const world = new BodyWorld(SEED);
    const spawn = findSpawn(SEED);
    const tile = richTile(world, SEED);
    const body = standing(world, tile.x, tile.y);
    body.homeX = Math.round(spawn.x);
    body.homeY = Math.round(spawn.y);
    const home = { x: body.homeX, y: body.homeY };
    // Nearly full: what fits is less than the meal a home moves for.
    body.energyKcal = glycogenCapacity(body) - 20;
    body.action = 'forage';
    body.goalX = tile.x;
    body.goalY = tile.y;
    body.engaged = true;
    body.actionUntil = 0;

    stepBodies(world, [body], 2, 0.05);

    expect(body.homeX).toBe(home.x);
    expect(body.homeY).toBe(home.y);
  });

  it('moves a home for a documented meal, not for a mood', () => {
    expect(BODY.HOME_MEAL_KCAL).toBeGreaterThan(0);
    expect(Number.isFinite(BODY.HOME_MEAL_KCAL)).toBe(true);
    // Less than a full store, so that an empty body can always make the meal.
    expect(BODY.HOME_MEAL_KCAL).toBeLessThan(glycogenCapacity(standing(new BodyWorld(SEED), 0, 0)));
  });
});

describe('a hungry body on stripped ground goes to the richest ground it can see', () => {
  it('aims at the frontier instead of walking home to what it has eaten', () => {
    withNarrowEyes(() => {
      const { world, body, tile } = strippedWorld();
      expect(atWorkHere(world, 'forage', body.x, body.y)).toBe(false);

      stepBodies(world, [body], 2, 0.05);

      expect(body.action).toBe('forage');
      expect(body.goalX).not.toBeNull();
      // It aims at ground that still grows something, and it walks *towards more
      // than it stands on*: the whole ring it can see has been eaten down to
      // thin, so the only reason to move is that some of it is less thin.
      const goalX = Math.round(body.goalX as number);
      const goalY = Math.round(body.goalY as number);
      const aimed = world.local(goalX, goalY).food;
      const here = world.local(Math.round(body.x), Math.round(body.y)).food;
      expect(aimed).toBeGreaterThan(0);
      expect(aimed).toBeGreaterThan(here);
      expect(Math.hypot(goalX - body.x, goalY - body.y)).toBeGreaterThan(0.5);
      // And it is not the home it has eaten: a body that walked back to the
      // stripped range would be the loop this unit ends.
      expect(Math.hypot(goalX - body.homeX, goalY - body.homeY))
        .toBeGreaterThan(Math.hypot(body.x - body.homeX, body.y - body.homeY) - 1);
    });
  });

  it('decides the same thing twice in the same world: no clock, no draw', () => {
    const aim = (): { world: BodyWorld; x: number | null; y: number | null } => {
      const { world, body } = strippedWorld();
      stepBodies(world, [body], 2, 0.05);
      return { world, x: body.goalX, y: body.goalY };
    };
    const a = withNarrowEyes(aim);
    const b = withNarrowEyes(aim);
    expect({ x: a.x, y: a.y }).toEqual({ x: b.x, y: b.y });
    expect(a.world.now).toBe(b.world.now);
  });
});
