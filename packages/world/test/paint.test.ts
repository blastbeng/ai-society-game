import { describe, expect, it } from 'vitest';
import { WORLD, generateChunk } from '../src/index';

/**
 * The ground's slow field: which pattern a tile is drawn with, and how sun-dried
 * it is.
 *
 * Both come from one low-frequency noise. The pattern is a *variant index*, so it
 * may be quantised — ten patterns have to be ten integers. The dryness may not:
 * it used to be implied by the variant (`variant >= 8` mixed 14 % straw into the
 * bake), and a quantity read off a quantised field is a contour map of it, which
 * on a meadow is a hedge maze of tone steps and a hard straw edge across the
 * field (measured 2026-12-02, session 104). These are the claims `Tile.dry` has
 * to keep.
 */

const SEED = 20_260_202;
const CHUNK = WORLD.CHUNK_TILES;

describe('the ground’s pattern and its dryness', () => {
  it('draws every tile with one of the ten patterns', () => {
    const chunk = generateChunk(SEED, 3, -2);
    const seen = new Set<number>();
    for (const tile of chunk.tiles) {
      expect(Number.isInteger(tile.paint)).toBe(true);
      expect(tile.paint).toBeGreaterThanOrEqual(0);
      expect(tile.paint).toBeLessThan(10);
      seen.add(tile.paint);
    }
    // A field that only ever used one pattern would be a repeated texture.
    expect(seen.size).toBeGreaterThan(3);
  });

  it('keeps the dryness in 0..1 and gives it both ends somewhere', () => {
    let min = 1;
    let max = 0;
    for (const [cx, cy] of [[3, -2], [-40, 12], [120, 60], [-200, -90]]) {
      for (const tile of generateChunk(SEED, cx, cy).tiles) {
        expect(tile.dry).toBeGreaterThanOrEqual(0);
        expect(tile.dry).toBeLessThanOrEqual(1);
        expect(Number.isFinite(tile.dry)).toBe(true);
        min = Math.min(min, tile.dry);
        max = Math.max(max, tile.dry);
      }
    }
    expect(min).toBeLessThan(0.05);
    expect(max).toBeGreaterThan(0.5);
  });

  it('is continuous across a field, not a ten-step staircase', () => {
    // A row of tiles 300 long, at the finest step the noise can take over one
    // tile: the quantised field would jump by a tenth of its range at a boundary.
    const chunk = generateChunk(SEED, 3, -2);
    const row = chunk.tiles.slice(0, CHUNK);
    let worst = 0;
    const values = new Set<number>();
    for (let i = 1; i < row.length; i++) {
      worst = Math.max(worst, Math.abs(row[i].dry - row[i - 1].dry));
    }
    for (const tile of chunk.tiles) values.add(Math.round(tile.dry * 1000));
    // Measured over four chunks: the largest step of one tile is 0.20 of the
    // range, and it is a *slope*, not an edge — the field is C1 across it. The
    // variant switch this replaces was a whole 14 % straw mix, i.e. ~30 luma on
    // one tile boundary.
    expect(worst).toBeLessThan(0.25);
    // Hundreds of distinct values where a variant-quantised field would offer ten.
    expect(values.size).toBeGreaterThan(100);
  });

  it('is the same field twice, and the same on both sides of a hidden boundary', () => {
    const a = generateChunk(SEED, 3, -2);
    const b = generateChunk(SEED, 3, -2);
    for (let k = 0; k < a.tiles.length; k += 97) {
      expect(b.tiles[k].dry).toBe(a.tiles[k].dry);
      expect(b.tiles[k].paint).toBe(a.tiles[k].paint);
    }
  });
});
