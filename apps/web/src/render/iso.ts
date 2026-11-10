import { WORLD } from '@ais/world';

/** Fixed 2:1 isometric projection. The camera pans, zooms and follows; it never rotates or tilts. */
export const TILE_W = 64;
export const TILE_H = 32;
/**
 * Every ground and water sprite is painted on a canvas this much larger than
 * the tile diamond, so it can spill a ragged lip over the tile behind it. This
 * is the whole anti-stair-step mechanism of the coast and of the biome edges:
 * see `organicDiamondMask`.
 */
export const TILE_PAD = 8;
export const SPRITE_W = TILE_W + TILE_PAD * 2;
export const SPRITE_H = TILE_H + TILE_PAD * 2;
/** Anchor that puts the diamond's north vertex exactly on the tile position. */
export const GROUND_ANCHOR_Y = TILE_PAD / SPRITE_H;
import { LEVEL_PX } from '@ais/world';
export { LEVEL_PX };
export const ZOOM_LEVELS = [0.5, 0.75, 1, 1.5, 2] as const;
export type ZoomLevel = (typeof ZOOM_LEVELS)[number];
export const DEFAULT_ZOOM: ZoomLevel = 1;
export const HUMAN_HEIGHT_PX = 72;
export const MIN_HUMAN_PX = 28;

export function isoX(x: number, y: number): number {
  return (x - y) * (TILE_W / 2);
}

export function isoY(x: number, y: number, level = 0): number {
  return (x + y) * (TILE_H / 2) - level * LEVEL_PX;
}

export function screenToTile(sx: number, sy: number): { x: number; y: number } {
  const a = sx / (TILE_W / 2);
  const b = sy / (TILE_H / 2);
  return { x: (a + b) / 2, y: (b - a) / 2 };
}

export function nearestZoom(current: number, dir: 1 | -1): ZoomLevel {
  const i = ZOOM_LEVELS.indexOf(current as ZoomLevel);
  const idx = i < 0 ? ZOOM_LEVELS.indexOf(1) : i;
  return ZOOM_LEVELS[Math.max(0, Math.min(ZOOM_LEVELS.length - 1, idx + dir))];
}

export function clampZoom(z: number): ZoomLevel {
  let best: ZoomLevel = 1;
  let bestD = Infinity;
  for (const level of ZOOM_LEVELS) {
    const d = Math.abs(level - z);
    if (d < bestD) {
      bestD = d;
      best = level;
    }
  }
  return best;
}

export function chunkOfTile(x: number, y: number): { cx: number; cy: number } {
  return { cx: Math.floor(x / WORLD.CHUNK_TILES), cy: Math.floor(y / WORLD.CHUNK_TILES) };
}

export function levelSurface(t: { level: number; water: { surface: number } | null; waterLevel: number }): number {
  return t.water ? t.waterLevel : t.level;
}

/**
 * Painter's algorithm depth along the isometric axis. Two sprites on the same
 * footprint would flicker (z-fighting), so layers add a documented offset and
 * the offset is what decides who is drawn in front.
 */
export const DEPTH_PER_TILE = 100;
export const DEPTH_LAYERS = {
  ground: 0,
  wall: 2,
  shadowRock: 9,
  shadowTree: 10,
  water: 26,
  pebble: 39,
  tuft: 40,
  flower: 41,
  reed: 44,
  rock: 47,
  shrub: 48,
  tree: 50,
} as const;

export function depthOf(x: number, y: number, layer: number = DEPTH_LAYERS.ground): number {
  return (x + y) * DEPTH_PER_TILE + layer;
}
