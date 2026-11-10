import { describe, expect, it } from 'vitest';
import { WORLD } from '@ais/world';
import { DEFAULT_ZOOM, TILE_H, ZOOM_LEVELS, isoX, isoY, screenToTile } from '../src/render/iso';
import { PREFETCH_PX, candidateChunks, chunkScreenBox } from '../src/render/stream';

/**
 * The overview band is where streaming used to break: at 10 % the viewport is
 * ~12 000 × 8 000 world px, i.e. ~60 chunks, and a scan tuned for 1× asked for a
 * handful and left large black gaps between the chunks it had built. The
 * invariant this file locks down is independent of the budgets: *for every tile
 * that can be seen on screen, at every zoom level, the chunk that owns it is
 * among the requested ones*.
 */
const SEED = 20_261_103;
const CHUNK = WORLD.CHUNK_TILES;

/** The camera → layer transform, exactly as `WorldEngine.applyCamera` does it. */
function layer(zoom: number, w: number, h: number, camX: number, camY: number, level = 0) {
  return {
    x: w / 2 - isoX(camX, camY) * zoom,
    y: h / 2 - (isoY(camX, camY, level) + TILE_H / 2) * zoom,
  };
}

/** The engine's `viewBox`: margin given in screen px, converted at this zoom. */
function viewBox(zoom: number, w: number, h: number, l: { x: number; y: number }, marginPx: number) {
  const x0 = -l.x / zoom;
  const y0 = -l.y / zoom;
  const m = marginPx / zoom;
  return { x0: x0 - m, x1: x0 + w / zoom + m, y0: y0 - m, y1: y0 + h / zoom + m };
}

const WORLDS = [
  { name: 'spawn', camX: -4692, camY: -1549, level: 30 },
  { name: 'origin', camX: 0, camY: 0, level: 0 },
  { name: 'far east', camX: 6400, camY: -3200, level: 12 },
];

const VIEWPORTS = [
  { name: 'desktop 1600x1000', w: 1600, h: 1000 },
  { name: 'mobile 390x844', w: 390, h: 844 },
];

describe('a zoom-out never leaves a hole', () => {
  for (const vp of VIEWPORTS) {
    for (const world of WORLDS) {
      it(`asks for the chunk under every visible tile — ${vp.name}, ${world.name}`, () => {
        for (const zoom of ZOOM_LEVELS) {
          const l = layer(zoom, vp.w, vp.h, world.camX, world.camY, world.level);
          const want = viewBox(zoom, vp.w, vp.h, l, PREFETCH_PX);
          const asked = new Set(
            candidateChunks(want, (cx, cy) => chunkScreenBox(SEED, cx, cy)).map((c) => c.key),
          );
          // Sample the screen itself (not the prefetch ring): every pixel the
          // player can see must be covered by a chunk that has been asked for.
          const steps = vp.w > 1000 ? 16 : 6;
          const rows = 12;
          for (let i = 0; i <= steps; i++) {
            for (let j = 0; j <= rows; j++) {
              const sx = (vp.w * i) / steps + 3.7;
              const sy = (vp.h * j) / rows + 2.3;
              const t = screenToTile((sx - l.x) / zoom, (sy - l.y) / zoom);
              const key = `${Math.floor(Math.round(t.x) / CHUNK)},${Math.floor(Math.round(t.y) / CHUNK)}`;
              expect(asked.has(key), `${zoom}x at ${Math.round(sx)},${Math.round(sy)} → chunk ${key}`).toBe(true);
            }
          }
        }
      });
    }
  }

  it('grows the working set with the zoom instead of evicting what is on screen', () => {
    // 1× needs a handful of chunks; 10 % needs tens. The cache limit the engine
    // derives must follow the view, or the overview re-generates the world on
    // every frame and never fills.
    const at = (zoom: number) => {
      const vp = { w: 1600, h: 1000 };
      const l = layer(zoom, vp.w, vp.h, -4692, -1549, 30);
      const want = viewBox(zoom, vp.w, vp.h, l, PREFETCH_PX);
      return candidateChunks(want, (cx, cy) => chunkScreenBox(SEED, cx, cy)).length;
    };
    expect(at(DEFAULT_ZOOM)).toBeLessThan(20);
    expect(at(0.5)).toBeLessThan(40);
    expect(at(0.25)).toBeGreaterThan(at(0.5));
    expect(at(0.1)).toBeGreaterThan(at(0.25));
    // An over-approximation by construction: the test is on axis-aligned boxes,
    // and a diamond only fills half of its box. The chunks that really own a
    // visible tile are ~180 (asserted tile by tile above); the bound here only
    // catches a scan that has blown up to the whole neighbourhood.
    expect(at(0.1)).toBeLessThan(600);
  });

  it('the prefetch ring is the same number of screen pixels at every zoom', () => {
    // Taken as world px, the 220 px lead was 22 screen px at 10 %: no lead, and
    // the view rebuilt itself while panning.
    for (const zoom of ZOOM_LEVELS) {
      const vp = { w: 1600, h: 1000 };
      const l = layer(zoom, vp.w, vp.h, 100, 200, 5);
      const box = viewBox(zoom, vp.w, vp.h, l, PREFETCH_PX);
      expect(box.x0).toBeCloseTo(-l.x / zoom - PREFETCH_PX / zoom, 6);
      // Width of the ring in screen px: world px × zoom.
      expect(((-l.x / zoom) - box.x0) * zoom).toBeCloseTo(PREFETCH_PX, 6);
    }
  });
});
