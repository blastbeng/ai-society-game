import { describe, expect, it } from 'vitest';
import { WORLD, generateChunk, type Tile } from '@ais/world';
import { TILE_H, isoX, isoY } from '../src/render/iso';
import { KEEP_PX, PREFETCH_PX, chunkScreenBox, overlaps, type Box } from '../src/render/stream';

const SEED = 20_261_103;
const CHUNK = WORLD.CHUNK_TILES;

/** The screen rect a chunk covers, including the sprite that stands on each tile. */
function tileRect(tile: Tile): Box {
  const x = isoX(tile.x, tile.y);
  const surface = tile.water ? tile.waterLevel : tile.level;
  const y = isoY(tile.x, tile.y, surface);
  // ground sprite (80 px wide, ragged lip included) + the tallest stand of trees
  return { x0: x - 40, x1: x + 40, y0: y - 96, y1: y + TILE_H + 8 };
}

describe('chunk streaming reads the screen, not a coarse grid', () => {
  it('every tile of a chunk is inside the chunk box (no holes at the edge)', () => {
    for (const [cx, cy] of [[0, 0], [3, -2], [-5, 7], [120, 120]]) {
      const chunk = generateChunk(SEED, cx, cy);
      const box = chunkScreenBox(SEED, cx, cy);
      for (const tile of chunk.tiles) {
        const r = tileRect(tile);
        expect(r.x0, `tile ${tile.x},${tile.y} left`).toBeGreaterThanOrEqual(box.x0 - 0.01);
        expect(r.x1, `tile ${tile.x},${tile.y} right`).toBeLessThanOrEqual(box.x1 + 0.01);
        expect(r.y0, `tile ${tile.x},${tile.y} top`).toBeGreaterThanOrEqual(box.y0 - 0.01);
        expect(r.y1, `tile ${tile.x},${tile.y} bottom`).toBeLessThanOrEqual(box.y1 + 0.01);
      }
    }
  });

  it('neighbouring chunks share their border: no seam can open between them', () => {
    const a = chunkScreenBox(SEED, 4, 4);
    const right = chunkScreenBox(SEED, 5, 4);
    const below = chunkScreenBox(SEED, 4, 5);
    expect(overlaps(a, right)).toBe(true);
    expect(overlaps(a, below)).toBe(true);
  });

  it('a 1600x1000 viewport decides on a handful of chunks, not a 7x7 block', () => {
    // This is the measured regression: the old scan streamed 49 chunks (~97 000
    // display objects) for the same screen. The box test must stay well under it.
    const view: Box = { x0: 0, x1: 1600, y0: 0, y1: 1000 };
    const want = { x0: -PREFETCH_PX, x1: 1600 + PREFETCH_PX, y0: -PREFETCH_PX, y1: 1000 + PREFETCH_PX };
    const keep = { x0: -KEEP_PX, x1: 1600 + KEEP_PX, y0: -KEEP_PX, y1: 1000 + KEEP_PX };
    let built = 0;
    let kept = 0;
    for (let cy = -6; cy <= 6; cy++) {
      for (let cx = -6; cx <= 6; cx++) {
        const box = chunkScreenBox(SEED, cx, cy);
        if (overlaps(box, want)) built++;
        if (overlaps(box, keep)) kept++;
      }
    }
    expect(built).toBeGreaterThan(3);
    expect(built).toBeLessThanOrEqual(16);
    expect(kept).toBeGreaterThanOrEqual(built);
    expect(kept).toBeLessThanOrEqual(20);
    expect(overlaps(view, view)).toBe(true);
    expect(overlaps(view, chunkScreenBox(SEED, 40, 40))).toBe(false);
  });

  it('is deterministic: the same seed gives the same box', () => {
    expect(chunkScreenBox(SEED, 9, -3)).toEqual(chunkScreenBox(SEED, 9, -3));
    const a = chunkScreenBox(SEED, 9, -3);
    const b = chunkScreenBox(SEED + 1, 9, -3);
    expect(a.x0).toBe(b.x0);
    expect(a.x1).toBe(b.x1);
  });

  it('is bigger than one tile: a chunk is 32 tiles of diamond', () => {
    const box = chunkScreenBox(SEED, 0, 0);
    expect(box.x1 - box.x0).toBeGreaterThanOrEqual(CHUNK * 32 * 2 - 64);
    expect(box.y1 - box.y0).toBeGreaterThanOrEqual(CHUNK * TILE_H);
  });
});
