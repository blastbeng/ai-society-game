import { describe, expect, it } from 'vitest';
import {
  BODY, BodyWorld, atWorkHere, findSpawn, spawnBand, stepBodies, waterCapacity, type Body,
} from '../src/index';

/**
 * The range a band is pinned to, and the two reasons it could not be unpinned
 * in the session that measured it (2026-11-16, session 51).
 *
 * A home range is the place a body was born into and returns to for as long as
 * it lives (`BODY.HOME_RADIUS_TILES`). With the ground giving only what stands
 * on it (session 50) that becomes a loop: the band eats its range, walks out to
 * what is left, is called back to what it has already eaten, and does it again.
 * Measured on the shipped world, seeds 1234/7/8 at 30 and 60 simulated days:
 * **6.6–11.0 tiles** from where it started at *either* length, 167–226 tiles
 * walked per body per day.
 *
 * A unit that let a meal carry a body's home to the ground it fed on was built,
 * measured (the band covered **2.5–13×** the ground walking 20–30 % less) and
 * **taken back**, for two measured reasons:
 *
 * 1. it dispersed the band — with a home each, bodies stopped keeping company and
 *    `transmit.test.ts` stopped copying a record from one to another;
 * 2. a travelling band pays for every chunk it visits: on the x86 host the same
 *    30-day run cost 75 s of CPU against 10 s, because the terrain path — not the
 *    reflex — is what a body walking on new ground spends its time in.
 *
 * These tests pin the behaviour that exists today, so that the next attempt
 * starts from a known state and no future session mistakes "the band stays" for
 * "the band never needed to move".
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
      // A patch of *plants*, not a herd's ground: a place where small game stands
      // is workable even with the sward stripped (`workable`), and this suite is
      // about the sward a band eats down.
      if (sense.game > 0) continue;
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

describe('a home is the place the body was born into', () => {
  it('does not move when the body eats somewhere else', () => {
    const world = new BodyWorld(SEED);
    const spawn = findSpawn(SEED);
    const tile = richTile(world, SEED);
    const body = standing(world, tile.x, tile.y);
    body.homeX = Math.round(spawn.x);
    body.homeY = Math.round(spawn.y);
    const home = { x: body.homeX, y: body.homeY };
    expect(Math.hypot(home.x - tile.x, home.y - tile.y)).toBeGreaterThan(1);
    body.energyKcal = 500;
    body.action = 'forage';
    body.goalX = tile.x;
    body.goalY = tile.y;
    body.engaged = true;
    body.actionUntil = 0;

    stepBodies(world, [body], 2, 0.05);

    // The meal happened, and the home is exactly where it was.
    expect(body.energyKcal).toBeGreaterThan(500);
    expect(body.homeX).toBe(home.x);
    expect(body.homeY).toBe(home.y);
  });

  it('a band that eats together is one place, not eighteen', () => {
    const world = new BodyWorld(SEED);
    const spawn = findSpawn(SEED);
    const band = spawnBand(SEED, spawn, 0, world);
    expect(band.length).toBeGreaterThan(1);
    const first = { x: band[0].homeX, y: band[0].homeY };
    for (const body of band) {
      expect(body.homeX).toBe(first.x);
      expect(body.homeY).toBe(first.y);
      expect(body.homeX).toBe(Math.round(spawn.x));
      expect(body.homeY).toBe(Math.round(spawn.y));
    }
  });
});

describe('a hungry body with nothing worth eating in reach goes home', () => {
  it('walks back to the range it has eaten instead of looking further', () => {
    const world = new BodyWorld(SEED);
    const spawn = findSpawn(SEED);
    const tile = richTile(world, SEED);
    const body = standing(world, tile.x, tile.y);
    body.homeX = Math.round(spawn.x);
    body.homeY = Math.round(spawn.y);
    // The eyes narrowed for the test, so that "everything it can see" is a patch
    // a test can actually strip. It is the world's own parameter.
    const radii = BODY.SCAN_RADII;
    (BODY as { SCAN_RADII: number[] }).SCAN_RADII = [2, 3, 4];
    try {
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          if (Math.hypot(dx, dy) > 4.6) continue;
          // Six takes a tile: the share is 0.35 a time, so nothing inside the
          // ring is worth stopping for any more.
          for (let n = 0; n < 6; n++) {
            world.now = 0;
            world.takeFrom(tile.x + dx, tile.y + dy, 0);
          }
        }
      }
      // The world has consumers as well as producers now (session 123): a herd of
      // small game inside the eyes is a meal worth walking to, so "nothing worth
      // eating in reach" has to mean the animals too. The herds the eyes could
      // see are taken until none stands near enough to be seen; what the test
      // then proves is the same claim as before — with the ground bare *and* no
      // game in sight, the reflex abstains.
      world.now = 0;
      for (let guard = 0; guard < 400; guard++) {
        const herds = world.herdsHere(body.x, body.y);
        if (!herds.length) break;
        for (const herd of herds) world.takeHerd(herd, 0);
      }
      expect(world.gameHere(body.x, body.y)).toBe(0);

      world.now = 2;
      expect(atWorkHere(world, 'forage', body.x, body.y)).toBe(false);
      body.energyKcal = 200;

      body.action = 'idle';
      body.goalX = null;
      body.goalY = null;
      body.engaged = false;
      body.actionUntil = 0;

      stepBodies(world, [body], 2, 0.05);

      // The reflex abstains: with nothing worth eating inside the reach it does
      // not go looking, it does something else where it stands. This is the
      // pinned band, and the assertion is the defect in one line — the body is
      // hungry, the food is further than its eyes reach, and it does not set out.
      expect(body.action).not.toBe('forage');
    } finally {
      (BODY as { SCAN_RADII: number[] }).SCAN_RADII = radii;
    }
  });
});
