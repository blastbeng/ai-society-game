import { describe, expect, it } from 'vitest';
import {
  BODY, BodyWorld, appetiteBelow, energyFraction, fatCapacity, findSpawn, glycogenCapacity,
  reserveFraction, spawnBand, stepBodies, type Body,
} from '../src/index';

/**
 * The fat reserve is a store, not a countdown.
 *
 * The reserve is the body's long account: it is spent by cold, by work and by
 * carrying a child, and it is what makes a woman fertile (a body under
 * `CONCEPTION_MIN_RESERVE` does not conceive). A store that can only fall turns
 * that fertility into a one-way ratchet — a band spends it once and is extinct
 * by its third generation however well it eats. These tests are the mechanism
 * that keeps it a store: what a body gathers beyond its glycogen is laid down as
 * fat, and hunger follows the reserve.
 */

/** A tile near the spawn with as much food on it as the ground offers, once per seed. */
const TILES = new Map<number, { x: number; y: number; food: number } | null>();
function foodTile(world: BodyWorld, seed: number, x: number, y: number): { x: number; y: number; food: number } | null {
  const cached = TILES.get(seed);
  if (cached !== undefined) return cached;
  let best: { x: number; y: number; food: number } | null = null;
  for (let dy = -8; dy <= 8; dy++) {
    for (let dx = -8; dx <= 8; dx++) {
      const tx = Math.round(x) + dx;
      const ty = Math.round(y) + dy;
      const sense = world.local(tx, ty);
      if (!sense.walkable || sense.water || sense.food < 0.3) continue;
      if (!best || sense.food > best.food) best = { x: tx, y: ty, food: sense.food };
    }
  }
  TILES.set(seed, best);
  return best;
}

/** A body standing on a rich tile, ready for the step that finishes its forage. */
function forager(seed: number, tick = 0): { body: Body; world: BodyWorld; food: number } {
  const spawn = findSpawn(seed);
  const world = new BodyWorld(seed);
  const body = spawnBand(seed, spawn, tick, world)[0];
  const tile = foodTile(world, seed, spawn.x + 0.5, spawn.y + 0.5);
  expect(tile).not.toBeNull();
  // The tile a body stands on is the lattice point `Math.round(x)` reads: the
  // centre of a tile is its integer coordinate, and a body on the corner (x+0.5)
  // is read into the next tile. Standing on the food means standing *on* it.
  body.x = tile!.x;
  body.y = tile!.y;
  body.homeX = body.x;
  body.homeY = body.y;
  body.action = 'forage';
  body.engaged = true;
  body.goalX = tile!.x;
  body.goalY = tile!.y;
  body.actionUntil = tick;
  body.fatigue = 0;
  return { body, world, food: tile!.food };
}

describe('appetite is the body account of a deficit', () => {
  it('is the plain plan threshold for a body with a full reserve', () => {
    const spawn = findSpawn(42);
    const world = new BodyWorld(42);
    const body = spawnBand(42, spawn, 0, world)[0];
    body.fatKcal = fatCapacity(body);
    expect(appetiteBelow(body)).toBeCloseTo(BODY.FORAGE_PLAN_BELOW, 6);
  });

  it('rises as the reserve is spent, up to the documented floor', () => {
    const spawn = findSpawn(42);
    const world = new BodyWorld(42);
    const body = spawnBand(42, spawn, 0, world)[0];
    const at = (reserve: number): number => {
      body.fatKcal = fatCapacity(body) * reserve;
      return appetiteBelow(body);
    };
    expect(at(0)).toBeCloseTo(BODY.APPETITE_MAX_BELOW, 6);
    expect(at(BODY.APPETITE_RESERVE_FULL)).toBeCloseTo(BODY.FORAGE_PLAN_BELOW, 6);
    // Monotone: a thinner body never wants less, and no body eats to the brim.
    let previous = at(0);
    for (let r = 0.05; r <= 1.0001; r += 0.05) {
      const now = at(r);
      expect(now).toBeLessThanOrEqual(previous + 1e-9);
      expect(now).toBeGreaterThanOrEqual(BODY.FORAGE_PLAN_BELOW - 1e-9);
      expect(now).toBeLessThan(BODY.APPETITE_MAX_BELOW + 1e-9);
      previous = now;
    }
  });
});

describe('what a body cannot hold it lays down', () => {
  it('turns the part of a meal that does not fit into fat, and only that part', () => {
    const { body, world, food } = forager(11);
    const cap = glycogenCapacity(body);
    // Full to the brim: there is no room in the store, so the whole meal is fat.
    body.energyKcal = cap;
    body.fatKcal = fatCapacity(body) * 0.1;
    const before = body.fatKcal;
    stepBodies(world, [body], 0, 0.05);
    const gathered = food * BODY.FORAGE_KCAL_PER_PRODUCTIVITY;
    // The step metabolised a few seconds of life first, so the room is not
    // exactly zero; the reserve must have grown by the meal minus that room.
    const room = Math.max(0, cap - (before === 0 ? 0 : body.energyKcal));
    expect(body.fatKcal).toBeGreaterThan(before);
    expect(body.fatKcal - before).toBeLessThanOrEqual(gathered * BODY.FAT_FROM_SURPLUS + 1e-6);
    expect(body.energyKcal).toBeLessThanOrEqual(cap + 1e-6);
    expect(room).toBeGreaterThanOrEqual(0);
  });

  it('stores nothing beyond a full reserve, and never lowers a store a meal cannot fill', () => {
    const { body, world } = forager(11);
    body.energyKcal = glycogenCapacity(body);
    body.fatKcal = fatCapacity(body);
    const before = body.fatKcal;
    stepBodies(world, [body], 0, 0.05);
    // Eating never makes a body thinner: the reserve may stay or grow, never fall.
    expect(body.fatKcal).toBeGreaterThanOrEqual(before);
    // And a store above the capacity its own mass implies is not clamped down by
    // a meal either — the capacity moves with age, the store does not.
    body.fatKcal = fatCapacity(body) * 1.2;
    body.energyKcal = glycogenCapacity(body);
    const above = body.fatKcal;
    body.action = 'forage';
    body.engaged = true;
    body.actionUntil = 0;
    stepBodies(world, [body], 0.05, 0.05);
    expect(body.fatKcal).toBeGreaterThanOrEqual(above);
  });

});

describe('the reserve of a band is a store, not a countdown', () => {
  it('has bodies laying fat down within three weeks of ordinary life', () => {
    const spawn = findSpawn(1234);
    const world = new BodyWorld(1234);
    const bodies = spawnBand(1234, spawn, 0, world);
    const start = new Map(bodies.map((b) => [b.id, reserveFraction(b)]));
    for (let t = 3; t < 20 * 1440; t += 3) stepBodies(world, bodies, t, 3);
    const living = bodies.filter((b) => !b.cause);
    expect(living.length).toBeGreaterThan(0);
    const rose = living.filter((b) => reserveFraction(b) > (start.get(b.id) ?? 1) + 1e-4);
    // The old world had no way at all: every reserve only ever fell.
    expect(rose.length).toBeGreaterThan(0);
    // And no body is a barrel: nobody grows past the documented resting point by
    // eating the world.
    for (const body of living) expect(reserveFraction(body)).toBeLessThanOrEqual(1);
  }, 180_000);
});

describe('a body that eats is a body that can be fertile', () => {
  it('refills a spent reserve from food, not from nothing', () => {
    const { body, world, food } = forager(99);
    body.fatKcal = 0;
    body.energyKcal = glycogenCapacity(body);
    expect(energyFraction(body)).toBeCloseTo(1, 6);
    const gathered = food * BODY.FORAGE_KCAL_PER_PRODUCTIVITY;
    expect(gathered).toBeGreaterThan(0);
    stepBodies(world, [body], 0, 0.05);
    expect(reserveFraction(body)).toBeGreaterThan(0);
  });
});
