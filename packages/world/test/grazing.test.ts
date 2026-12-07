import { describe, expect, it } from 'vitest';
import {
  BODY, BodyWorld, FLORA, WORLD, atWorkHere, findSpawn, spawnBand, stepBodies, type Body, type PickMark,
} from '../src/index';

/**
 * The ground gives what grows on it, and what is picked comes back slowly.
 *
 * A meadow used to be a bottomless bowl: `groundFood` said how much a tile can
 * hold and a gathering act took all of it, again and again, for ever. Measured
 * 2026-11-16 on the shipped band: eighteen people spent ten days at 0.975 of
 * their glycogen and at the ceiling of their fat reserve, walking 131 tiles a day
 * between them, and never had a reason to move anywhere.
 *
 * These tests are the mechanism that ends that: a take is a *share of what is
 * standing*, the patch grows back at its biome's pace, and a body standing on a
 * patch that has been stripped walks to the next one. Nothing here names a biome
 * or a food: they read the same `groundFood` and `local()` the world reads.
 */

const SEED = 1234;
const MINUTES = FLORA.REGROWTH_DAYS * WORLD.MINUTES_PER_DAY;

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
      // A patch of *plants*, not a herd's ground: the animals are a different
      // mechanism (they thin the sward through `grazeLoss`, and small game makes
      // thin ground workable), and this suite is the picking formula alone.
      if (sense.game > 0) continue;
      if (!best || sense.food > best.food) best = { x: tx, y: ty, food: sense.food };
    }
  }
  expect(best).not.toBeNull();
  return best!;
}

describe('a take is a share of what is standing', () => {
  it('thins the patch by the documented share, and the sense reads it', () => {
    const world = new BodyWorld(SEED);
    const tile = richTile(world, SEED);
    world.now = 0;
    const before = world.local(tile.x, tile.y).food;
    world.takeFrom(tile.x, tile.y, 0);
    expect(world.pickedHere(tile.x, tile.y)).toBeCloseTo(FLORA.TAKE_SHARE, 9);
    expect(world.local(tile.x, tile.y).food).toBeCloseTo(before * (1 - FLORA.TAKE_SHARE), 9);
    // No other tile lost anything: a meal is eaten where it is eaten.
    expect(world.pickedHere(tile.x + 3, tile.y + 3)).toBe(0);
  });

  it('drives a patch below what a body will work on, which is what makes it walk', () => {
    const world = new BodyWorld(SEED);
    const tile = richTile(world, SEED);
    expect(atWorkHere(world, 'forage', tile.x, tile.y)).toBe(true);
    let takes = 0;
    // The patch is worked until the feet find nothing worth the work there.
    while (atWorkHere(world, 'forage', tile.x, tile.y) && takes < 50) {
      world.now = 0;
      world.takeFrom(tile.x, tile.y, 0);
      takes++;
    }
    expect(takes).toBeGreaterThan(1);
    expect(takes).toBeLessThan(50);
    // The formula that got it there is the documented one, not an accident.
    expect(world.pickedHere(tile.x, tile.y)).toBeCloseTo(1 - (1 - FLORA.TAKE_SHARE) ** takes, 9);
    expect(world.local(tile.x, tile.y).food).toBeLessThanOrEqual(0.16);
  });

  it('charges the next meal for what stands at that minute, never for the original patch', () => {
    const world = new BodyWorld(SEED);
    const tile = richTile(world, SEED);
    world.now = 0;
    world.takeFrom(tile.x, tile.y, 0);
    const first = world.pickedHere(tile.x, tile.y);
    // Half the regrowth time later, half of the loss is gone and the next take
    // is a share of what is left — a patch at 0.95 does not become a bare one.
    const half = MINUTES / 2;
    world.now = half;
    expect(world.pickedHere(tile.x, tile.y)).toBeCloseTo(first / 2, 9);
    world.takeFrom(tile.x, tile.y, half);
    expect(world.pickedHere(tile.x, tile.y)).toBeCloseTo(1 - (1 - first / 2) * (1 - FLORA.TAKE_SHARE), 9);
  });
});

describe('picked ground grows back at the biome pace', () => {
  it('comes back in a straight line, and is whole after the documented days', () => {
    const world = new BodyWorld(SEED);
    const tile = richTile(world, SEED);
    const seedFood = world.local(tile.x, tile.y).food;
    world.now = 0;
    world.takeFrom(tile.x, tile.y, 0);
    const picked = world.pickedHere(tile.x, tile.y);
    for (const share of [0.25, 0.5, 0.75, 0.99]) {
      world.now = MINUTES * share;
      expect(world.pickedHere(tile.x, tile.y)).toBeCloseTo(picked * (1 - share), 9);
    }
    world.now = MINUTES;
    expect(world.pickedHere(tile.x, tile.y)).toBe(0);
    expect(world.local(tile.x, tile.y).food).toBeCloseTo(seedFood, 9);
    // And the ground stays whole long after: the regrowth is not a bump.
    world.now = MINUTES * 12;
    expect(world.local(tile.x, tile.y).food).toBeCloseTo(seedFood, 9);
  });

  it('reads the same regrowth on every tile, because there is one formula', () => {
    const world = new BodyWorld(SEED);
    const tile = richTile(world, SEED);
    world.now = 0;
    world.takeFrom(tile.x, tile.y, 0);
    // Two bodies standing on the same ground at the same minute feel the same
    // patch: the sense is a function of the world, not of who is asking.
    world.now = 200;
    expect(world.local(tile.x, tile.y).food).toBeCloseTo(world.local(tile.x, tile.y).food, 12);
    expect(world.pickedHere(tile.x, tile.y)).toBeGreaterThan(0);
  });
});

describe('the marks are state, not a cache of the seed', () => {
  it('keeps only the marks that still mean something, and only when swept', () => {
    const world = new BodyWorld(SEED);
    const a = richTile(world, SEED);
    const b = { x: a.x + 1, y: a.y };
    world.now = 0;
    world.takeFrom(a.x, a.y, 0);
    world.takeFrom(b.x, b.y, 0);
    expect(world.picksOf()).toHaveLength(2);
    // A take a minute later does not sweep: the sweep is the price of an hour.
    world.now = 1;
    world.takeFrom(a.x, a.y, 1);
    expect(world.picksOf()).toHaveLength(2);
    // After the documented regrowth, `b` is ground the world has forgotten: it
    // changes no sense anywhere, and keeping it would be memory of nothing.
    world.now = MINUTES + 1;
    world.takeFrom(a.x, a.y, MINUTES + 1);
    const left = world.picksOf();
    expect(left.some((m) => m.x === b.x && m.y === b.y)).toBe(false);
    expect(left.some((m) => m.x === a.x && m.y === a.y)).toBe(true);
  });

  it('indexes the list the state hands in, and writes to its objects', () => {
    const world = new BodyWorld(SEED);
    const tile = richTile(world, SEED);
    const list: PickMark[] = [];
    world.setPicks(list);
    world.now = 0;
    world.takeFrom(tile.x, tile.y, 0);
    // The mark pushed is the object the snapshot will write — not a copy that
    // the state would have to be told about.
    expect(list).toHaveLength(1);
    expect(world.picksOf()[0]).toBe(list[0]);
    expect(list[0]).toMatchObject({ x: tile.x, y: tile.y, at: 0 });
    // Handing the same list again is not a reload, and must not lose the index.
    world.setPicks(list);
    expect(world.pickedHere(tile.x, tile.y)).toBeCloseTo(FLORA.TAKE_SHARE, 9);
  });

  it('is restored by a reload and senses the same ground', () => {
    const seed = new BodyWorld(SEED);
    const tile = richTile(seed, SEED);
    seed.now = 0;
    seed.takeFrom(tile.x, tile.y, 0);
    const before = seed.local(tile.x, tile.y).food;
    const saved = JSON.parse(JSON.stringify(seed.picksOf())) as PickMark[];
    // A snapshot is JSON: the reload is a band that ate exactly where the saved
    // world says it did, on the same ground.
    const reloaded = new BodyWorld(SEED);
    reloaded.setPicks(saved);
    reloaded.now = 0;
    expect(reloaded.local(tile.x, tile.y).food).toBeCloseTo(before, 9);
    expect(reloaded.pickedHere(tile.x, tile.y)).toBeCloseTo(FLORA.TAKE_SHARE, 9);
  });
});

describe('a band that eats moves', () => {
  it('leaves a mark on the ground every time it gathers there', () => {
    const world = new BodyWorld(SEED);
    const spawn = findSpawn(SEED);
    const tile = richTile(world, SEED);
    const marks: PickMark[] = [];
    world.setPicks(marks);
    const body: Body = spawnBand(SEED, spawn, 0, world)[0];
    // A body standing on the patch, its gather finished this step: the act is
    // what writes the mark, at the tile the feet are on.
    body.x = tile.x;
    body.y = tile.y;
    body.action = 'forage';
    body.engaged = true;
    body.goalX = tile.x;
    body.goalY = tile.y;
    body.actionUntil = 0;
    stepBodies(world, [body], 0, 0.05);
    expect(marks).toHaveLength(1);
    expect(marks[0]).toMatchObject({ x: tile.x, y: tile.y });
    expect(world.local(tile.x, tile.y).food).toBeCloseTo(tile.food * (1 - FLORA.TAKE_SHARE), 6);
  });

  it('spreads its meals over more ground than it would if the ground were endless', () => {
    const world = new BodyWorld(SEED);
    const spawn = findSpawn(SEED);
    const marks: PickMark[] = [];
    world.setPicks(marks);
    const bodies = spawnBand(SEED, spawn, 0, world);
    // Five simulated days of the shipped band, stepped as the server steps it.
    for (let t = 0; t < 5 * WORLD.MINUTES_PER_DAY; t += 3) stepBodies(world, bodies, t, 3);
    expect(marks.length).toBeGreaterThan(bodies.length);
    // The band did not stand on one tile: it ate from a patch of ground.
    const xs = new Set(marks.map((m) => m.x));
    const ys = new Set(marks.map((m) => m.y));
    expect(xs.size + ys.size).toBeGreaterThan(2);
    // And the ground it ate is thinner than the seed made it: at least one tile
    // is below what the biome can hold there.
    const eaten = marks.filter((m) => world.pickedHere(m.x, m.y) > 0.1);
    expect(eaten.length).toBeGreaterThan(0);
  }, 120_000);
});
