import { WORLD, heightWith, levelOfHeight, type GroundShift } from '@ais/world';
import { LEVEL_PX, TILE_H, TILE_PAD, TILE_W, isoX, screenToTile } from './iso';

/**
 * Chunk streaming is decided on the *screen* area a chunk actually covers.
 *
 * A chunk is a 32-tile diamond: its screen box is 1984 × 992 world pixels at 1x,
 * while the viewport is 1600 × 1000. An axis-aligned scan of the viewport corners
 * with a chunk of margin on each side therefore streams ~49 chunks for the ~1 500
 * tiles that are really on screen, and every chunk is ~2 000 display objects that
 * the renderer sorts, transforms and batches on every frame. Deciding on the real
 * per-chunk box is what keeps the world at a handful of chunks without losing a
 * tile at the edge of the screen.
 */
const CHUNK = WORLD.CHUNK_TILES;

/**
 * Build a chunk whose box comes this close to the viewport, in world px at 1x.
 * At one tile of panning per frame (32 px) this is several frames of lead, which
 * is more than the worker needs to generate and deliver a chunk.
 */
export const PREFETCH_PX = 220;
/**
 * Keep a built chunk until its box is this far outside the viewport. Chunks kept
 * past this ring are not drawn either (their sprites are `renderable = false`),
 * so the ring costs memory and nothing else.
 */
export const KEEP_PX = 340;
/**
 * Elevation lifts a chunk up-screen, so a chunk whose tiles lie south of the
 * viewport can still be drawn inside it. The candidate scan widens by this many
 * tiles, which is more than the tallest terrace the terrace table can produce
 * (~1 360 px of lift). The per-chunk box test, not this number, decides.
 */
export const SCAN_LIFT_TILES = 48;
/** Slack, in elevation levels, on a box measured from the height field. */
const BOX_LEVEL_PAD = 6;
/** Vertical slack for canopies and boulders: they are drawn above their tile. */
const CANOPY_PX = 150;

export interface Box {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export function overlaps(a: Box, b: Box): boolean {
  return a.x0 <= b.x1 && a.x1 >= b.x0 && a.y0 <= b.y1 && a.y1 >= b.y0;
}

/**
 * The screen box of a chunk in world pixels. x is exact — the isometric x of a
 * tile does not depend on elevation — and y is bounded by the highest terrace the
 * chunk can reach, sampled from the same height field the generator uses, so a
 * peak is never scrolled out of existence. Costs 25 field samples; the engine
 * memoises the result per seed.
 */
export function chunkScreenBox(
  seed: number,
  cx: number,
  cy: number,
  shifts?: readonly GroundShift[],
): Box {
  const ox = cx * CHUNK;
  const oy = cy * CHUNK;
  let maxLevel = 0;
  const step = CHUNK / 4;
  for (let i = 0; i <= CHUNK; i += step) {
    for (let j = 0; j <= CHUNK; j += step) {
      const level = levelOfHeight(heightWith(seed, ox + i, oy + j, shifts));
      if (level > maxLevel) maxLevel = level;
    }
  }
  const sum0 = (cx + cy) * CHUNK;
  const sum1 = sum0 + 2 * (CHUNK - 1);
  // Half a tile plus the ragged lip on each side: the ground sprite is wider than
  // the diamond it covers, and a box that stopped at the tile centres would clip
  // the edge of the screen.
  const half = TILE_W / 2 + TILE_PAD;
  return {
    x0: isoX(ox, oy + CHUNK - 1) - half,
    x1: isoX(ox + CHUNK - 1, oy) + half,
    y0: sum0 * (TILE_H / 2) - (maxLevel + BOX_LEVEL_PAD) * LEVEL_PX - CANOPY_PX,
    y1: sum1 * (TILE_H / 2) + TILE_H + TILE_PAD,
  };
}

/**
 * Frame budget for turning generated chunks into sprites. Building a chunk is
 * ~2 000 display objects, i.e. real frame work: it used to be capped at one chunk
 * per frame, which was fine at 1× where 5-10 chunks fill the screen and hopeless
 * at 10 % where the viewport needs ~60 — the screen was still half empty tens of
 * seconds after a zoom-out. The cap is a *time* budget now: as many chunks as fit
 * in this many milliseconds, always at least one.
 */
export const BUILD_BUDGET_MS = 6;
/** Chunk generation requests the worker may hold at once. */
export const MAX_INFLIGHT = 6;
/**
 * Minimum number of generated chunks kept for reuse, in chunk units (not a cap
 * on the world — a re-generation budget). The overview zoom needs ~60 chunks at
 * once, so the cache is grown to fit the current view: at 80 the working set was
 * evicted while it was still on screen and every pan re-generated the world.
 */
export const MIN_CHUNK_CACHE = 120;
/** Generated chunks queued for the frame thread. A chunk dropped here is simply
 * requested again, so the bound is memory, not correctness. */
export const MAX_ARRIVED = 64;

export interface ChunkRef {
  key: string;
  cx: number;
  cy: number;
}

/**
 * The chunks that can put a pixel inside `view`: the tile extent of the viewport
 * corners, widened southwards because elevation lifts a chunk up-screen, then
 * filtered by the chunk's own screen box.
 *
 * Extracted from the engine so the "no hole at any zoom" invariant can be tested
 * without a renderer: whatever the zoom, the chunk that owns a tile visible on
 * screen must be in this list.
 */
export function candidateChunks(view: Box, box: (cx: number, cy: number) => Box): ChunkRef[] {
  let minTX = Infinity;
  let minTY = Infinity;
  let maxTX = -Infinity;
  let maxTY = -Infinity;
  const pts = [
    [view.x0, view.y0], [view.x1, view.y0], [view.x0, view.y1], [view.x1, view.y1],
  ] as const;
  for (const [wx, wy] of pts) {
    const t = screenToTile(wx, wy);
    minTX = Math.min(minTX, t.x);
    maxTX = Math.max(maxTX, t.x);
    minTY = Math.min(minTY, t.y);
    maxTY = Math.max(maxTY, t.y);
  }
  const minCX = Math.floor(minTX / CHUNK);
  const maxCX = Math.floor((maxTX + SCAN_LIFT_TILES) / CHUNK);
  const minCY = Math.floor(minTY / CHUNK);
  const maxCY = Math.floor((maxTY + SCAN_LIFT_TILES) / CHUNK);
  const out: ChunkRef[] = [];
  for (let cy = minCY; cy <= maxCY; cy++) {
    for (let cx = minCX; cx <= maxCX; cx++) {
      if (!overlaps(box(cx, cy), view)) continue;
      out.push({ key: `${cx},${cy}`, cx, cy });
    }
  }
  return out;
}
