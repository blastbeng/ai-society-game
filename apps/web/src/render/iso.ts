import { LEVEL_PX, WORLD } from '@ais/world';

export { LEVEL_PX };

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
/**
 * Where a tile *is*, in the drawing.
 *
 * `isoX`/`isoY` are the projection of the tile's anchor, and the ground sprite
 * is anchored at the **north vertex** of its diamond (`GROUND_ANCHOR_Y`). The
 * tile the eye sees — the diamond of grass — therefore has its point half a tile
 * below that: its centre. The camera, the bodies, the trees and the footprint of
 * a construction all stand on that centre, so anything that turns a screen point
 * back into a tile (a click, the middle of the screen, the tile a body stands on)
 * must undo the projection with this offset. Without it the answer came out half
 * a tile past the anchor in both axes — `{x + ½, y + ½}`, which rounds to the
 * tile one row south of the one under the hand: a right-click opened the menu of
 * the neighbour and a long press followed the wrong body.
 */
export const TILE_CENTRE_Y = TILE_H / 2;
/**
 * Discrete, integer-friendly zoom levels. Two bands:
 *
 * - **overview** (`OVERVIEW_ZOOM_MAX` and below, 0.1 … 0.5): the strategic
 *   view. It exists so a player can see a river system or a mountain range
 *   instead of one meadow. The map is drawn with LINEAR sampling there, because
 *   a 10× nearest-neighbour downscale of pixel art aliases and shimmers while
 *   panning; the pixel art itself is untouched and comes back at 0.75×.
 * - **play** (0.5 … 2): crisp NEAREST sampling, and the band in which every
 *   floor of §"Scale, legibility" applies unclamped.
 *
 * A body is never drawn below `MIN_HUMAN_PX` at any level: `bodyScreenPx()`
 * clamps the overview band, so zooming out widens the view without ever turning
 * the inhabitants into dots.
 */
export const ZOOM_LEVELS = [0.1, 0.25, 0.5, 0.75, 1, 1.5, 2] as const;
export type ZoomLevel = (typeof ZOOM_LEVELS)[number];
export const DEFAULT_ZOOM: ZoomLevel = 1;
/**
 * The width at which the interface is the compact one (the header drops to its
 * short form and the rail becomes a bottom bar). Every place that asks the
 * question reads this constant — `App.tsx`, `NpcChat`, the floating world menu
 * and the ground editor's help default — so the camera's first frame and the
 * layout's breakpoint cannot drift apart.
 */
export const MOBILE_BREAKPOINT_PX = 620;
/**
 * The zoom a phone opens at: 0.75×, the documented mobile default (README §4,
 * §"Scale, legibility and following an NPC").
 *
 * A 390 px screen at 1× shows six tiles across — a keyhole — and at 0.75× it
 * shows eight and a half, while a person is still 48 px tall (the 28 px floor is
 * untouched). The desktop opens at `DEFAULT_ZOOM`; this is the *first frame*, not
 * a lock: every ± key and pinch moves away from it as usual.
 */
export const MOBILE_DEFAULT_ZOOM: ZoomLevel = 0.75;

/**
 * The zoom a camera opens at, from the width it opens on. Pure and total, so the
 * engine's first frame and its Home button ask one function and a test can hold
 * the documented pair (390 → 0.75, 1600 → 1) without a browser.
 */
export function defaultZoomFor(screenWidth: number): ZoomLevel {
  return Number.isFinite(screenWidth) && screenWidth <= MOBILE_BREAKPOINT_PX
    ? MOBILE_DEFAULT_ZOOM
    : DEFAULT_ZOOM;
}
/** Lowest zoom of the play band; below it the view is an overview. */
export const PLAY_ZOOM_MIN: ZoomLevel = 0.5;
/** 10 % of 1×: the widest the camera goes. */
export const MAX_ZOOM_OUT: ZoomLevel = ZOOM_LEVELS[0];
/**
 * On-screen height of an average adult at 1×.
 *
 * 72 px was the first number and it made a person taller than the young pines
 * of the meadow (a pine is ~115 px): the town of the reference has people who
 * are a fraction of a tree, and the eye reads a giant immediately. 64 px keeps
 * every floor (≥ 36 px at the default zoom, ≥ 28 px at the minimum, 128 px at
 * the follow zoom) and brings the figure back inside the landscape without
 * shrinking the world's props, which are the S0 art and are not touched.
 */
export const HUMAN_HEIGHT_PX = 64;
export const MIN_HUMAN_PX = 28;

/** On-screen height of an adult body at a zoom level. In the play band this is
 * the plain projection (`HUMAN_HEIGHT_PX × zoom`); in the overview band it is
 * clamped to the floor, never smaller. */
export function bodyScreenPx(zoom: number): number {
  return Math.max(HUMAN_HEIGHT_PX * zoom, MIN_HUMAN_PX);
}

/** Whether a zoom level is the overview band (linear sampling, no pixel-art
 * crispness claim). */
export function isOverviewZoom(zoom: number): boolean {
  return zoom < PLAY_ZOOM_MIN;
}

export function isoX(x: number, y: number): number {
  return (x - y) * (TILE_W / 2);
}

export function isoY(x: number, y: number, level = 0): number {
  return (x + y) * (TILE_H / 2) - level * LEVEL_PX;
}

/**
 * A walk across the ground, projected onto the isometric screen.
 *
 * `dx`/`dy` are the direction in the world's own axes (x east, y south, as the
 * map has them) and `run` is how far the walk goes in the drawing's ground
 * units: the unit `isoX` counts in, `TILE_W / 2` of them per tile, i.e.
 * `TILE_W / 2 / TILE_METRES` = 8 per metre at 1×. The result is the screen
 * displacement at 1×: a walk of `run` due east moves the screen by `run` to the
 * right and `run / 2` down, one due south by `run` left and `run / 2` down,
 * exactly as the tiles above do (`dx = dy = 1` is a tile south-east).
 *
 * This is the only place that turns a bearing into a screen direction, and it
 * does not normalise: a shadow, a cloud's drift or a river that runs north is
 * *drawn* shorter than the same length running east, because the ground is a
 * plane seen at an angle. Normalising here would straighten the projection and
 * put a shadow where the map's own geometry does not allow it.
 */
export function groundRunToScreen(dx: number, dy: number, run: number): { x: number; y: number } {
  return { x: (dx - dy) * run, y: ((dx + dy) * run) / 2 };
}

/**
 * The inverse of the projection itself: the tile whose *anchor* (the north
 * vertex of its diamond) is at this point. It is the algebra of `isoX`/`isoY`,
 * which is what a displacement in the drawing needs (`shadowGeometry`'s walk is
 * measured with it); a question about the tile under a point is
 * `screenToTileCentre`'s, and that is the one a hand or a painter asks.
 */
export function screenToTile(sx: number, sy: number): { x: number; y: number } {
  const a = sx / (TILE_W / 2);
  const b = sy / (TILE_H / 2);
  return { x: (a + b) / 2, y: (b - a) / 2 };
}

/** The tile whose *diamond* holds this point — the tile the eye sees there. */
export function screenToTileCentre(sx: number, sy: number): { x: number; y: number } {
  return screenToTile(sx, sy - TILE_CENTRE_Y);
}

/**
 * The tile under a point, given the elevation of the ground there.
 *
 * `isoY` lifts a tile by its own level (`LEVEL_PX` a level), so the flat inverse
 * names the tile that *would* be there if the ground lay at sea level: on the
 * spawn's plateau, twenty-four levels up, that is twenty-four rows north of the
 * one under the pointer — the menu opened about a place nobody had clicked, and a
 * stroke was painted where the hand was not. The level of the candidate is read
 * back and the inverse taken again until the answer stops moving; the elevation
 * field is gentle, so that is two or three steps.
 *
 * The inverse is `screenToTileCentre`: the world lifts a tile's drawn diamond by
 * its own level, and the point a hand points at is inside that diamond.
 */
export function screenToTileLevelled(
  sx: number,
  sy: number,
  levelOf: (x: number, y: number) => number,
): { x: number; y: number } {
  // `levelOf` answers the elevation level of a tile (the engine reads it off the
  // tile the world generates there, before anything is drawn).
  let level = 0;
  let t = screenToTileCentre(sx, sy);
  for (let i = 0; i < 5; i++) {
    const next = levelOf(t.x, t.y);
    if (next === level) break;
    level = next;
    t = screenToTileCentre(sx, sy + level * LEVEL_PX);
  }
  return t;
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
  /**
   * A body stands in front of the grass, the reeds and the tufts it walks
   * through, and behind a trunk, a shrub or a boulder on its own tile. Between
   * the ground cover and the vegetation: a person of 1.7 m is taller than a
   * tuft and shorter than a tree, and the depth table says so.
   */
  body: 46,
} as const;

export function depthOf(x: number, y: number, layer: number = DEPTH_LAYERS.ground): number {
  return (x + y) * DEPTH_PER_TILE + layer;
}
