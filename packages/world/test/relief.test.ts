import { describe, expect, it } from 'vitest';
import { WORLD, generateChunk, heightAt } from '../src/index';

/**
 * The slope the drawn light reads.
 *
 * The map lights the ground from the sun's own azimuth (`hillshade.ts`), and it
 * used to do it with the *fine* gradient of each tile. On terraced ground that
 * gradient is non-zero only along the row of tiles where a terrace steps, so the
 * light came out as a one-tile band of shade following every contour line: a
 * meadow crossed by contour lines read as a hedge maze (fixed 2026-12-02,
 * session 104). `Tile.reliefX/Y` is the same gradient low-passed over a 3×3
 * block, and these are the claims it has to keep: it is the average of the world's
 * own nine gradients, it is the same number on both sides of a chunk boundary,
 * and it is much quieter from tile to tile than the fine gradient it replaces.
 */

const SEED = 20_260_202;
const CHUNK = WORLD.CHUNK_TILES;

/** The 3×3 mean of the fine gradient at a world position, from the terrain itself. */
function blockGradient(x: number, y: number): { x: number; y: number } {
  // `sampleTerrain` is what `makeTile` reads; the moved ground is absent here, so
  // the tile's own gradient is the terrain's.
  let sx = 0;
  let sy = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const e = 2;
      const t = sampleGrad(x + dx, y + dy, e);
      sx += t.x;
      sy += t.y;
    }
  }
  return { x: sx / 9, y: sy / 9 };
}

function sampleGrad(x: number, y: number, e: number): { x: number; y: number } {
  return {
    x: (heightAt(SEED, x + e, y) - heightAt(SEED, x - e, y)) / (2 * e),
    y: (heightAt(SEED, x, y + e) - heightAt(SEED, x, y - e)) / (2 * e),
  };
}

describe('the relief of the ground', () => {
  it('is the 3×3 mean of the world gradient, not the tile’s own', () => {
    const chunk = generateChunk(SEED, 3, -2);
    let checked = 0;
    for (let j = 4; j < CHUNK - 4; j += 7) {
      for (let i = 4; i < CHUNK - 4; i += 7) {
        const tile = chunk.tiles[j * CHUNK + i];
        const block = blockGradient(tile.x, tile.y);
        expect(tile.reliefX).toBeCloseTo(block.x, 9);
        expect(tile.reliefY).toBeCloseTo(block.y, 9);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(8);
  });

  it('is one continuous field across a chunk boundary, so no seam can show', () => {
    // The west column of a chunk and the east column of its neighbour are two
    // different tiles, so their *values* differ by as much as the world does; what
    // must not differ is the function. Each is the block mean at its own world
    // position, and the step between them is the step the world's own block means
    // take there — which is only true if the halo the block is read over is the
    // world's, and not a clamped or wrapped one.
    const west = generateChunk(SEED, 5, 4);
    const east = generateChunk(SEED, 6, 4);
    for (let j = 3; j < CHUNK - 3; j += 5) {
      const a = west.tiles[j * CHUNK + CHUNK - 1];
      const b = east.tiles[j * CHUNK];
      expect(b.x).toBe(a.x + 1);
      const wa = blockGradient(a.x, a.y);
      const wb = blockGradient(b.x, b.y);
      expect(b.reliefX).toBeCloseTo(wb.x, 9);
      expect(a.reliefX).toBeCloseTo(wa.x, 9);
      expect(b.reliefX - a.reliefX).toBeCloseTo(wb.x - wa.x, 9);
    }
  });

  it('is quieter than the fine gradient, and spreads the step of a terrace', () => {
    // The whole point of the block: a terrace's step is spread over the hillside
    // it belongs to instead of being a wall of light at one row of tiles. On a
    // world with real hills the field is rougher from tile to tile under the fine
    // gradient than under the relief, and the roughest tile of the chunk loses
    // part of its own slope to its neighbours.
    // A hillside of this seed (its steepest tile rises 5.8 m per tile); on flat
    // ground there is nothing for a block to spread and nothing to prove.
    const chunk = generateChunk(SEED, 40, -20);
    let fineDelta = 0;
    let reliefDelta = 0;
    let pairs = 0;
    let steepestFine = 0;
    let steepestRelief = 0;
    for (let j = 1; j < CHUNK - 1; j += 2) {
      for (let i = 1; i < CHUNK - 2; i += 2) {
        const a = chunk.tiles[j * CHUNK + i];
        const b = chunk.tiles[j * CHUNK + i + 1];
        fineDelta += Math.abs(b.gradX - a.gradX) + Math.abs(b.gradY - a.gradY);
        reliefDelta += Math.abs(b.reliefX - a.reliefX) + Math.abs(b.reliefY - a.reliefY);
        pairs++;
        const gm = Math.hypot(a.gradX, a.gradY);
        if (gm > steepestFine) {
          steepestFine = gm;
          steepestRelief = Math.hypot(a.reliefX, a.reliefY);
        }
      }
    }
    expect(pairs).toBeGreaterThan(150);
    expect(reliefDelta).toBeLessThan(fineDelta * 0.95);
    expect(steepestFine).toBeGreaterThan(4);
    expect(steepestRelief).toBeLessThan(steepestFine * 0.9);
  });

  it('leaves the simulation’s own gradient untouched', () => {
    // `gradX`/`gradY` are read by the walk and by the fire; the drawn light must
    // not have moved them by smoothing them in place.
    const chunk = generateChunk(SEED, 0, 0);
    for (let k = 0; k < chunk.tiles.length; k += 97) {
      const tile = chunk.tiles[k];
      const e = 2;
      const g = sampleGrad(tile.x, tile.y, e);
      expect(tile.gradX).toBeCloseTo(g.x, 9);
      expect(tile.gradY).toBeCloseTo(g.y, 9);
    }
  });
});
