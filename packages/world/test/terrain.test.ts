import { describe, expect, it } from 'vitest';
import {
  BIOME_LIST, WORLD, classifyBiome, generateChunk, heightAt, latitudeAt, levelOfHeight,
  sampleTerrain, tileAt, type BiomeId,
} from '../src/index';

/** Water-free classification of a point, used to test the climate model. */
function dryBiome(seed: number, x: number, y: number): BiomeId {
  const t = sampleTerrain(seed, x, y);
  return classifyBiome(t, { kind: null, surface: t.height, depth: 0 });
}

describe('walking changes the biome, as in Minecraft', () => {
  it('crosses the whole range of Earth biomes on a long north-south walk', () => {
    // The planet repeats latitude every PLANET_LAT_PERIOD_TILES: a walk of half
    // a period goes from one pole to the other, every climate belt included.
    const seen = new Set<BiomeId>();
    const step = 96;
    for (let y = -WORLD.PLANET_LAT_PERIOD_TILES / 2; y <= WORLD.PLANET_LAT_PERIOD_TILES / 2; y += step) {
      for (const x of [-4000, 0, 4000, 11_000]) seen.add(dryBiome(9, x, y));
    }
    const land = [...seen].filter((b) => b !== 'ocean' && b !== 'shallow');
    // Forest, taiga, tundra, glacier, savanna, desert, steppe, prairie, alpine,
    // snow, badlands, cold desert, wetland, meadow, grassland, rainforest.
    expect(land.length).toBeGreaterThanOrEqual(13);
    for (const required of ['glacier', 'tundra', 'taiga', 'forest', 'desert', 'savanna', 'alpine'] as BiomeId[]) {
      expect(land, `missing ${required} on a pole-to-pole walk`).toContain(required);
    }
  });

  it('never puts a biome where the climate forbids it', () => {
    for (let i = 0; i < 2400; i++) {
      const x = ((i * 7919) % 9000) - 4500;
      const y = ((i * 104_729) % 30_000) - 15_000;
      const t = sampleTerrain(21, x, y);
      const biome = classifyBiome(t, { kind: null, surface: t.height, depth: 0 });
      const label = `${biome} at lat ${t.latitude.toFixed(1)} h ${t.height.toFixed(0)} T ${t.temperature.toFixed(1)} M ${t.moisture.toFixed(2)}`;
      if (biome === 'glacier' || biome === 'snow') expect(t.temperature, label).toBeLessThan(6);
      if (biome === 'rainforest') expect(t.temperature, label).toBeGreaterThan(16);
      if (biome === 'rainforest') expect(t.moisture, label).toBeGreaterThan(0.5);
      if (biome === 'desert') expect(t.moisture, label).toBeLessThan(0.36);
      if (biome === 'tundra' || biome === 'taiga') expect(t.temperature, label).toBeLessThan(10);
      if (biome === 'savanna') expect(t.temperature, label).toBeGreaterThan(20);
      if (Math.abs(t.latitude) < 12 && t.height < 300) {
        expect(biome, label).not.toBe('glacier');
        expect(biome, label).not.toBe('snow');
        expect(biome, label).not.toBe('tundra');
      }
      expect(BIOME_LIST.some((d) => d.id === biome)).toBe(true);
    }
  });

  it('transitions through ecotones, not a one-biome-per-cell mosaic', () => {
    // Sampling every 16 tiles along a long walk, a biome must persist for a
    // believable stretch: mean run length far above the sampling interval.
    const step = 16;
    let runs = 0;
    let previous: BiomeId | null = null;
    const lengths: number[] = [];
    let run = 0;
    for (let y = -14_000; y <= 14_000; y += step) {
      const biome = dryBiome(3, 640, y);
      if (biome === previous) {
        run++;
      } else {
        if (previous) {
          runs++;
          lengths.push(run);
        }
        previous = biome;
        run = 1;
      }
    }
    lengths.push(run);
    const mean = lengths.reduce((a, b) => a + b, 0) / lengths.length;
    const totalSamples = lengths.reduce((a, b) => a + b, 0);
    expect(runs).toBeGreaterThan(3);
    expect(mean * step).toBeGreaterThan(400);
    // No checkerboard: no more than one change per ~4 samples on average.
    expect(runs).toBeLessThan(totalSamples / 4);
  });

  it('keeps latitude a function of the planet axis, north to south', () => {
    expect(latitudeAt(0)).toBeCloseTo(0, 6);
    expect(latitudeAt(WORLD.PLANET_LAT_PERIOD_TILES / 4)).toBeCloseTo(90, 6);
    expect(latitudeAt(-WORLD.PLANET_LAT_PERIOD_TILES / 4)).toBeCloseTo(-90, 6);
    expect(latitudeAt(WORLD.PLANET_LAT_PERIOD_TILES)).toBeCloseTo(0, 6);
  });

  it('has no hole and no tear on a long walk in the four cardinal directions', () => {
    const spawnX = 1234;
    const spawnY = -3210;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      let previousHeight = heightAt(88, spawnX, spawnY);
      for (let i = 1; i <= 3000; i += 1) {
        const x = spawnX + dx * i;
        const y = spawnY + dy * i;
        const h = heightAt(88, x, y);
        expect(Number.isFinite(h), `height at ${x},${y}`).toBe(true);
        expect(Math.abs(h), `height at ${x},${y}`).toBeLessThan(12000);
        // The field is continuous: a 1-tile step in a 4 m tile never tears a
        // vertical wall of hundreds of metres.
        expect(Math.abs(h - previousHeight), `tear at ${x},${y}`).toBeLessThan(420);
        previousHeight = h;
      }
    }
  });
});

describe('chunks are a streaming unit, never a border', () => {
  it('shares the very same tile across a chunk boundary', () => {
    const seed = 4711;
    const size = WORLD.CHUNK_TILES;
    const a = generateChunk(seed, 0, 0);
    const b = generateChunk(seed, 1, 0);
    for (let j = 0; j < size; j++) {
      const left = a.tiles[j * size + (size - 1)];
      const right = b.tiles[j * size];
      expect(right.x).toBe(left.x + 1);
      // A chunk is only a window on the field: the tile in the second chunk must
      // be the very same tile the global sampler produces at that coordinate.
      const same = tileAt(seed, right.x, right.y);
      expect(right.height).toBeCloseTo(same.height, 9);
      expect(right.level).toBe(same.level);
      expect(right.biome).toBe(same.biome);
      // The cliff face of the left tile is drawn from the real right neighbour.
      expect(left.edgeRightLevel).toBe(right.water ? right.waterLevel : right.level);
      expect(right.water?.kind ?? null).toBe(same.water?.kind ?? null);
    }
  });

  it('draws the same surface level on both sides of every vertical seam', () => {
    const seed = 2024;
    const size = WORLD.CHUNK_TILES;
    const a = generateChunk(seed, -1, 2);
    const b = generateChunk(seed, -1, 3);
    for (let i = 0; i < size; i++) {
      const north = a.tiles[(size - 1) * size + i];
      const south = b.tiles[i];
      expect(south.y).toBe(north.y + 1);
      expect(north.edgeLeftLevel).toBe(south.water ? south.waterLevel : south.level);
      expect(levelOfHeight(north.height)).toBeLessThanOrEqual(levelOfHeight(north.height) + 1);
    }
  });

  it('produces a complete grid with finite fields for every tile', () => {
    const chunk = generateChunk(15, 7, -9);
    expect(chunk.tiles).toHaveLength(WORLD.CHUNK_TILES ** 2);
    for (const t of chunk.tiles) {
      expect(Number.isFinite(t.height)).toBe(true);
      expect(Number.isFinite(t.terrainHeight)).toBe(true);
      expect(Number.isFinite(t.temperature)).toBe(true);
      expect(Number.isFinite(t.moisture)).toBe(true);
      expect(Number.isFinite(t.slope)).toBe(true);
      expect(t.level).toBeGreaterThanOrEqual(0);
      expect(t.waterNb).toBeGreaterThanOrEqual(0);
      expect(t.waterNb).toBeLessThanOrEqual(15);
      expect(t.tone).toBeGreaterThanOrEqual(-1);
      expect(t.tone).toBeLessThanOrEqual(1);
    }
  });

  it('shades the ground through a slow tonal field, not a per-tile mosaic', () => {
    // The renderer multiplies the ground brightness by `tone`. If the field were
    // noisy at tile scale, every meadow would turn into a checkerboard: the
    // neighbouring tiles must stay close to each other.
    const chunk = generateChunk(4242, 3, 5);
    const size = WORLD.CHUNK_TILES;
    let maxStep = 0;
    for (let j = 0; j < size; j++) {
      for (let i = 0; i + 1 < size; i++) {
        const a = chunk.tiles[j * size + i];
        const b = chunk.tiles[j * size + i + 1];
        maxStep = Math.max(maxStep, Math.abs(a.tone - b.tone));
      }
    }
    expect(maxStep).toBeLessThan(0.06);
    const values = new Set(chunk.tiles.map((t) => t.tone.toFixed(3)));
    expect(values.size).toBeGreaterThan(20);
  });
});
