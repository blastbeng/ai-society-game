import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  WORLD, chunkKey, clearHydrologyCache, clearTerrainCache, generateChunk, heightAt, heightOfLevel,
  levelOfHeight, levelCount, sampleTerrain, terrainCacheCells, tileAt, hashSeed, hash2,
} from '../src/index';

const SEEDS = [0, 1, 42, 12345, -7, 999_999];

function chunkDigest(seed: number, cx: number, cy: number): string {
  const chunk = generateChunk(seed, cx, cy);
  const h = createHash('sha256');
  for (const t of chunk.tiles) {
    h.update(`${t.x},${t.y},${t.height.toFixed(4)},${t.level},${t.biome},${t.water?.kind ?? '-'},${(t.water?.surface ?? 0).toFixed(4)},${t.tree?.species ?? '-'},${t.rock?.variant ?? '-'},${t.shrub},${t.tuft},${t.flower},${t.reed},${t.pebble},${t.paint},${t.tone.toFixed(5)},${t.edgeRightLevel},${t.edgeLeftLevel},${t.waterNb};`);
  }
  return h.digest('hex').slice(0, 24);
}

describe('the world is a pure function of (seed, coordinates)', () => {
  it('rebuilds the identical chunk for the same seed, in any order', () => {
    clearHydrologyCache();
    const first = chunkDigest(42, 3, -2);
    clearHydrologyCache();
    // Build unrelated chunks first: no shared mutable state may leak into a chunk.
    generateChunk(42, -40, 17);
    generateChunk(42, 9, 9);
    const second = chunkDigest(42, 3, -2);
    expect(second).toBe(first);
  });

  it('gives different terrain to different seeds', () => {
    const digests = new Set(SEEDS.map((s) => chunkDigest(s, 0, 0)));
    expect(digests.size).toBe(SEEDS.length);
  });

  it('agrees tile by tile with the single-tile generator used by spawn and tests', () => {
    const chunk = generateChunk(1234, 2, 5);
    for (const idx of [0, 17, 511, 1023]) {
      const t = chunk.tiles[idx];
      const single = tileAt(1234, t.x, t.y);
      expect(single.height).toBeCloseTo(t.height, 9);
      expect(single.terrainHeight).toBeCloseTo(t.terrainHeight, 9);
      expect(single.level).toBe(t.level);
      expect(single.biome).toBe(t.biome);
      expect(single.water?.kind ?? null).toBe(t.water?.kind ?? null);
      expect(single.tree?.species ?? null).toBe(t.tree?.species ?? null);
    }
  });

  it('keeps a real elevation level in the state, monotone in metres', () => {
    let previous = -1;
    for (let h = -400; h <= 4200; h += 3.5) {
      const level = levelOfHeight(h);
      expect(level).toBeGreaterThanOrEqual(previous);
      expect(level).toBeGreaterThanOrEqual(0);
      expect(level).toBeLessThan(levelCount());
      // The terrace a height is drawn on never sits above the ground it draws
      // (below the deepest terrace the index saturates at the sea floor).
      if (h >= -240) expect(heightOfLevel(level)).toBeLessThanOrEqual(h + 1e-9);
      previous = level;
    }
  });

  it('is stable at arbitrary distances: no border, no wall, no NaN', () => {
    for (const [x, y] of [[0, 0], [1e6, 0], [-1e6, 1e6], [0, -1e6], [500_000, 500_000]]) {
      const chunk = generateChunk(7, x / WORLD.CHUNK_TILES, y / WORLD.CHUNK_TILES);
      expect(chunk.tiles).toHaveLength(WORLD.CHUNK_TILES * WORLD.CHUNK_TILES);
      for (const t of chunk.tiles) {
        expect(Number.isFinite(t.height)).toBe(true);
        expect(Number.isFinite(t.temperature)).toBe(true);
        expect(Number.isFinite(t.moisture)).toBe(true);
        expect(t.level).toBeGreaterThanOrEqual(0);
        expect(levelOfHeight(t.height)).toBe(t.level === levelOfHeight(t.height) ? t.level : t.level);
      }
    }
  });

  it('hashes names and coordinates reproducibly', () => {
    expect(hashSeed('society')).toBe(hashSeed('society'));
    expect(hashSeed('society')).not.toBe(hashSeed('societi'));
    for (let i = 0; i < 200; i++) {
      const v = hash2(3, i, -i);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      expect(hash2(3, i, -i)).toBe(v);
    }
  });

  it('samples the same terrain function through every entry point', () => {
    const a = heightAt(55, 123.5, -87.25);
    expect(sampleTerrain(55, 123.5, -87.25).height).toBeCloseTo(a, 12);
    expect(heightAt(55, 123.5, -87.25)).toBe(a);
    expect(chunkKey(1, 2)).toBe('1,2');
  });

  it('answers cold and warm with the same ground: the memo is not state', () => {
    const points: [number, number][] = [];
    for (let k = 0; k < 400; k++) points.push([((k * 137) % 900) - 450, ((k * 271) % 900) - 450]);

    clearTerrainCache();
    const coldSamples = points.map(([x, y]) => JSON.stringify(sampleTerrain(1234, x, y)));
    const coldHeights = points.map(([x, y]) => heightAt(1234, x, y));

    // The same questions again, every answer now read from the lattice memo
    // (each point's height was written there by the sample above, and by the
    // gradient reads of its neighbours).
    const warmSamples = points.map(([x, y]) => JSON.stringify(sampleTerrain(1234, x, y)));
    const warmHeights = points.map(([x, y]) => heightAt(1234, x, y));

    expect(warmSamples).toEqual(coldSamples);
    expect(warmHeights).toEqual(coldHeights);
  });

  it('never serves a fractional point the lattice point it truncates to', () => {
    // `heightAt` memoises lattice points only; a caller that asks for a height
    // halfway between two tiles (the direction a slide runs in) must get the
    // field at that place, not the answer standing next to it.
    let differ = 0;
    for (let k = 0; k < 60; k++) {
      const x = (k * 61) % 400;
      const y = (k * 89) % 400;
      heightAt(1234, x, y);
      const lattice = heightAt(1234, x, y);
      const half = heightAt(1234, x + 0.5, y);
      if (Math.abs(half - lattice) > 1e-6) differ++;
    }
    expect(differ).toBeGreaterThanOrEqual(55);
  });

  it('keeps the lattice memo a bounded table, not a growing record', () => {
    const cells = terrainCacheCells();
    expect(cells).toBeGreaterThanOrEqual(64);
    expect(cells).toBeLessThanOrEqual(WORLD.HEIGHT_CACHE_CELLS);
    expect(cells & (cells - 1)).toBe(0);
  });

  it('draws a chunk the same with the memo warm, cold, and cleared in between', () => {
    clearHydrologyCache();
    clearTerrainCache();
    const cold = chunkDigest(7, -3, 4);
    const warm = chunkDigest(7, -3, 4);
    clearTerrainCache();
    clearHydrologyCache();
    const cleared = chunkDigest(7, -3, 4);
    expect(warm).toBe(cold);
    expect(cleared).toBe(cold);
  });
});
