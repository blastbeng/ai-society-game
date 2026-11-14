import { describe, expect, it } from 'vitest';
import {
  BIOMES, BODY, BodyWorld, WORLD, clearHydrologyCache, findSpawn, heightAt, levelOfHeight, sampleTerrain, spawnBand, waterAt,
} from '../src/index';

const SEEDS = [0, 1, 2, 42, 77, 1234, 999_999, 0xbeef];

function greenBiome(id: string): boolean {
  return id === 'grassland' || id === 'meadow' || id === 'forest';
}

describe('the spawn is always the same kind of place', () => {
  for (const seed of SEEDS) {
    it(`seed ${seed}: green, gentle, with water and mountains within reach`, () => {
      const spawn = findSpawn(seed);
      const t = sampleTerrain(seed, spawn.x, spawn.y);
      expect(greenBiome(spawn.biome), `spawn biome ${spawn.biome}`).toBe(true);
      expect(spawn.height).toBeGreaterThanOrEqual(WORLD.SPAWN_ELEVATION_MIN_M);
      expect(spawn.height).toBeLessThanOrEqual(WORLD.SPAWN_ELEVATION_MAX_M);
      expect(t.slope).toBeLessThanOrEqual(WORLD.SPAWN_MAX_SLOPE_M);
      expect(spawn.temperature).toBeGreaterThanOrEqual(WORLD.SPAWN_TEMP_MIN_C);
      expect(spawn.temperature).toBeLessThanOrEqual(WORLD.SPAWN_TEMP_MAX_C);
      // Standing on dry land, in a biome whose palette is alive.
      expect(waterAt(seed, spawn.x, spawn.y, spawn.height).kind).toBeNull();
      expect(BIOMES[spawn.biome].treeChance).toBeGreaterThan(0);
      // Water within the documented radius.
      expect(spawn.waterKind).not.toBeNull();
      expect(spawn.waterDistance).toBeLessThanOrEqual(WORLD.SPAWN_WATER_RADIUS_TILES);
      // Mountains visible within the documented radius.
      expect(Number.isFinite(spawn.mountainDistance)).toBe(true);
      expect(spawn.mountainDistance).toBeLessThanOrEqual(WORLD.SPAWN_MOUNTAIN_RADIUS_TILES);
    });
  }

  it('is the same spot on every run for the same seed', () => {
    clearHydrologyCache();
    const a = findSpawn(4242);
    clearHydrologyCache();
    const b = findSpawn(4242);
    expect(b).toEqual(a);
    // ... and a different seed gives a different place, not the same fallback.
    const spots = new Set(SEEDS.map((s) => `${findSpawn(s).x},${findSpawn(s).y}`));
    expect(spots.size).toBeGreaterThan(SEEDS.length - 1);
  });

  it('does not start inside water, a cliff or a glacier', () => {
    for (const seed of SEEDS) {
      const spawn = findSpawn(seed);
      // The ground underfoot is dry and comfortable: fresh water is *near*,
      // which is what makes the first screen survivable, not *under* the feet.
      let dry = 0;
      let steep = 0;
      for (let j = -2; j <= 2; j++) {
        for (let i = -2; i <= 2; i++) {
          const x = spawn.x + i;
          const y = spawn.y + j;
          if (!waterAt(seed, x, y).kind) dry++;
        }
      }
      for (let j = -10; j <= 10; j++) {
        for (let i = -10; i <= 10; i++) {
          if (sampleTerrain(seed, spawn.x + i, spawn.y + j).slope > 3.2) steep++;
        }
      }
      expect(dry, `seed ${seed} starts in the water`).toBeGreaterThanOrEqual(20);
      expect(steep / 441, `seed ${seed} is on a cliff`).toBeLessThan(0.3);
    }
  });

  it('keeps the first screen above sea level and below the snow line', () => {
    for (const seed of SEEDS) {
      const spawn = findSpawn(seed);
      // Underfoot is dry ground above sea level...
      for (let j = -4; j <= 4; j += 2) {
        for (let i = -4; i <= 4; i += 2) {
          const h = heightAt(seed, spawn.x + i, spawn.y + j);
          expect(h, `seed ${seed} stands at ${h}`).toBeGreaterThanOrEqual(WORLD.SEA_LEVEL_M + 1);
        }
      }
      // ...and the first screen is mostly land with a view of water, not the
      // open sea: a coast belongs to the composition, a drowned view does not.
      let land = 0;
      let n = 0;
      for (let j = -16; j <= 16; j += 4) {
        for (let i = -16; i <= 16; i += 4) {
          const h = heightAt(seed, spawn.x + i, spawn.y + j);
          expect(h).toBeLessThan(900);
          if (h > WORLD.SEA_LEVEL_M) land++;
          n++;
        }
      }
      expect(land / n, `seed ${seed} looks at the sea`).toBeGreaterThan(0.6);
    }
  });
});

describe('the first band is born on tiles, not on the corners between them', () => {
  // A body's position is a point on the same lattice as the tiles: every read of
  // the ground is `Math.round(x)`, and the map draws a body at that lattice
  // point's centre. A body at `tile + 0.5` stands on the corner where four
  // tiles meet — a point whose read picks the higher index — so it perceives,
  // drinks and gathers from a tile it is not drawn on until its first walk.
  for (const seed of [42, 7, 1234]) {
    it(`seed ${seed}: every body stands on one tile, and its level is that tile's`, () => {
      clearHydrologyCache();
      const spawn = findSpawn(seed);
      const world = new BodyWorld(seed);
      const band = spawnBand(seed, spawn, 0, world);
      expect(band.length).toBeGreaterThan(0);
      for (const body of band) {
        expect(body.x, `${body.id} is off the lattice in x`).toBe(Math.round(body.x));
        expect(body.y, `${body.id} is off the lattice in y`).toBe(Math.round(body.y));
        // The elevation level it carries is the level of the tile under its feet.
        expect(body.level).toBe(levelOfHeight(world.tile(body.x, body.y).height));
        // A body is scattered within the band's radius of the spawn, never all
        // on it: the band is a place, not a point. Rounding the continuous
        // scatter point onto its tile can add up to half a tile per axis.
        expect(Math.hypot(body.x - spawn.x, body.y - spawn.y)).toBeLessThanOrEqual(BODY.BAND_SCATTER_TILES + 1);
      }
      // One home range, on the spawn tile itself.
      for (const body of band) {
        expect(body.homeX).toBe(spawn.x);
        expect(body.homeY).toBe(spawn.y);
      }
    });
  }
});
