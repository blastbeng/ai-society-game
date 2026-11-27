/**
 * Falling water and falling snow, as the screen draws them.
 *
 * The weather is the world's (`packages/world/src/weather.ts`): this module only
 * answers *how much of it is visible* and *which way it leans*. It is pure, so
 * the answers are testable without a browser, and it owns every threshold, so
 * no magic number is written twice — the layer used to carry `precipitation /
 * 2.6` inline, an alpha of 0.7 over a one-pixel streak, and a fixed `rotation =
 * 0.12` for every drop whatever the wind was doing. The consequence was a rain
 * the header called "Rain" that the map drew as a handful of sub-pixel blue
 * specks: measured on a real capture at the spawn, a 2.4 mm/h shower was drawn
 * at an effective alpha of ~0.17 on a 1 px × 18 px gradient — invisible on a
 * 1600 × 1000 screen (s96, the art gate).
 *
 * Three contracts, and the tests hold them:
 *
 * - **a precipitation the header names is visible**: any named rain, snow or
 *   hail is drawn at least at `RAIN_VISIBLE_FLOOR` of a downpour, so the header
 *   and the map can never disagree about whether it is raining;
 * - **the slant is the wind's**: the streaks lean along the same air vector the
 *   deck and the fog drift on, and a still air falls straight down;
 * - **the amounts are monotone**: more millimetres means more, brighter
 *   particles and — through `groundSheen` — darker ground, never fewer.
 *
 * The ground's wetness is not invented here: it is the `wetness` the same
 * `Weather` hands the bodies, the fire and the soil (`weather.ts`), so the map
 * cannot be soaked under a dry sky.
 */

import type { PrecipKind } from '@ais/world';

/** Milliseconds a splash lives on the ground. */
export const SPLASH_LIFE_MS = 380;
/** mm/h at which rain is drawn as a full downpour. */
export const RAIN_FULL_MM_H = 2.6;
/** mm/h at which snow is drawn as a full snowfall. */
export const SNOW_FULL_MM_H = 4;
/** mm/h at which hail is drawn as a full fall. */
export const HAIL_FULL_MM_H = 6;

/**
 * The share of a downpour at which a *named* precipitation is drawn.
 *
 * Not zero, and not small: the header says "Rain" from the first millimetre, and
 * a map that draws nothing for it is lying (s96). A drizzle is therefore a thin,
 * sparse rain — `dropsFor` scales the count by the same intensity — not an
 * invisible one.
 */
export const RAIN_VISIBLE_FLOOR = 0.36;
export const SNOW_VISIBLE_FLOOR = 0.42;
export const HAIL_VISIBLE_FLOOR = 0.45;

/** Rain streaks per megapixel of screen at a full downpour. */
export const DROPS_PER_MPX = 300;
/** How many rain streaks exist at all: built once, shown by intensity. */
export const DROPS_MAX = 720;
/** The fewest streaks a named rain may draw, so a stretch of sky is not bare. */
export const DROPS_MIN = 130;

/** Flakes per megapixel at a full snowfall. */
export const FLAKES_PER_MPX = 200;
export const FLAKES_MAX = 520;
export const FLAKES_MIN = 90;

/** Splashes per megapixel at a full downpour. */
export const SPLASHES_PER_MPX = 55;
export const SPLASHES_MAX = 140;
export const SPLASHES_MIN = 18;

/**
 * Screen speed of a drop once it is past the camera, px/s at 1×.
 *
 * Rain does not accelerate in the frame: it is at terminal velocity long before
 * it reaches the ground, and the eye reads a constant streak. The number is the
 * one the old layer used (620–1040), brought to its mean.
 */
export const RAIN_FALL_PX_S = 820;
/** Snow falls a hundred times slower, and that is what makes it read as snow. */
export const SNOW_FALL_PX_S = 38;
/** Hail falls like rain and lands like a stone. */
export const HAIL_FALL_PX_S = 700;
/** Screen px/s of horizontal drag per m/s of wind, before the cap. */
export const RAIN_DRIFT_PX_PER_MPS = 90;
export const SNOW_DRIFT_PX_PER_MPS = 9;
/**
 * The steepest a streak may lean, radians (~29°).
 *
 * Past this a streak reads as a diagonal line laid on the glass rather than as
 * water falling: the eye has no vertical to compare it with once every drop
 * leans the same way.
 */
export const RAIN_SLANT_MAX = 0.5;

/** The opacity of a drop at a full downpour; a drizzle is a fraction of it. */
export const RAIN_ALPHA_MAX = 0.85;
export const SNOW_ALPHA_MAX = 0.95;

/** Wet ground, as the darkest multiplier `groundSheen` may take the light to. */
export const WET_MAX = 0.2;
/** Below this `wetness` the ground is dry and the sheen is 1. */
export const WET_DRY = 0.16;

export type PrecipForm = 'none' | 'rain' | 'snow' | 'hail';

export interface PrecipLook {
  form: PrecipForm;
  /** 0..1: the share of a downpour of that form, never 0 for a named one. */
  intensity: number;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

function named(mmH: number, full: number, floor: number): number {
  if (!(mmH > 0)) return 0;
  return Math.min(1, floor + (1 - floor) * clamp01(mmH / full));
}

/**
 * What the sky is doing, as the map must draw it.
 *
 * One answer for the two layers and the ground, read from the same `Weather`
 * the header prints: `precipKind` says the form, `precipitation` the amount.
 * A kind with no rain in it is `none` whatever the millimetres say.
 */
export function precipLook(kind: PrecipKind, mmH: number): PrecipLook {
  const none: PrecipLook = { form: 'none', intensity: 0 };
  switch (kind) {
    case 'rain':
    case 'storm': {
      const intensity = named(mmH, RAIN_FULL_MM_H, RAIN_VISIBLE_FLOOR);
      return intensity > 0 ? { form: 'rain', intensity } : none;
    }
    case 'snow': {
      const intensity = named(mmH, SNOW_FULL_MM_H, SNOW_VISIBLE_FLOOR);
      return intensity > 0 ? { form: 'snow', intensity } : none;
    }
    case 'hail': {
      const intensity = named(mmH, HAIL_FULL_MM_H, HAIL_VISIBLE_FLOOR);
      return intensity > 0 ? { form: 'hail', intensity } : none;
    }
    default:
      return none;
  }
}

/** The intensity alone, when the caller already knows the form. */
export function rainStrength(kind: PrecipKind, mmH: number): number {
  const look = precipLook(kind, mmH);
  return look.form === 'rain' ? look.intensity : 0;
}

export function snowStrength(kind: PrecipKind, mmH: number): number {
  const look = precipLook(kind, mmH);
  return look.form === 'snow' || look.form === 'hail' ? look.intensity : 0;
}

/** Megapixels the layer covers, floored so a hidden canvas still draws something. */
function areaMpx(w: number, h: number): number {
  return Math.max(0.05, (Math.max(0, w) * Math.max(0, h)) / 1_000_000);
}

/**
 * How many streaks/stones/flakes to show.
 *
 * Intensity scales the count as well as the opacity, which is what makes a
 * drizzle read as sparse and a downpour as a sheet: two pictures of the same
 * alpha would only differ in brightness.
 */
export function dropsFor(intensity: number, w: number, h: number): number {
  const t = clamp01(intensity);
  if (t <= 0) return 0;
  const want = Math.round(DROPS_PER_MPX * areaMpx(w, h) * t);
  return Math.min(DROPS_MAX, Math.max(DROPS_MIN, want));
}

export function flakesFor(intensity: number, w: number, h: number): number {
  const t = clamp01(intensity);
  if (t <= 0) return 0;
  const want = Math.round(FLAKES_PER_MPX * areaMpx(w, h) * t);
  return Math.min(FLAKES_MAX, Math.max(FLAKES_MIN, want));
}

export function splashesFor(intensity: number, w: number, h: number): number {
  const t = clamp01(intensity);
  if (t <= 0) return 0;
  const want = Math.round(SPLASHES_PER_MPX * areaMpx(w, h) * t);
  return Math.min(SPLASHES_MAX, Math.max(SPLASHES_MIN, want));
}

/**
 * The lean of a falling drop, from the air around it.
 *
 * `airX`/`airY` is the unit vector the air moves along *on screen* — the same
 * one the deck and the fog drift on (`groundRunToScreen` of the wind's own
 * direction), so the rain leans where the trees and the clouds are pushed.
 * Returns the sprite rotation and the horizontal px/s the drop must also travel
 * so that its motion matches its lean: a streak drawn at an angle but falling
 * straight down is a decal, not rain.
 */
export function rainLean(
  airX: number,
  airY: number,
  windSpeed: number,
  fall = RAIN_FALL_PX_S,
): { angle: number; drift: number } {
  const drift = airX * Math.max(0, windSpeed) * RAIN_DRIFT_PX_PER_MPS;
  const raw = Math.atan2(drift, Math.max(1, fall));
  const angle = Math.max(-RAIN_SLANT_MAX, Math.min(RAIN_SLANT_MAX, raw));
  // The drawn angle is the fall's: scale the drift to whatever the cap allowed,
  // so the streak and its motion stay the same line.
  const kept = raw === 0 ? 0 : Math.tan(angle) * Math.max(1, fall);
  return { angle, drift: Number.isFinite(kept) ? kept : drift };
}

/** The horizontal px/s a flake drifts at (snow has no cap: it floats). */
export function snowDrift(airX: number, windSpeed: number): number {
  return airX * Math.max(0, windSpeed) * SNOW_DRIFT_PX_PER_MPS;
}

/**
 * The ground under the sky, as a multiplier on the light it receives.
 *
 * Wet soil is darker and cooler than dry (the same rule `groundTint` already
 * holds for a lake bed), so a shower visibly wets the meadow and a dry spell
 * gives it back. `wetness` is the weather's own number, the one the bodies read:
 * the map is not allowed a second opinion about whether the ground is wet.
 */
export function groundSheen(wetness: number): number {
  const t = clamp01((wetness - WET_DRY) / (1 - WET_DRY));
  return 1 - WET_MAX * t;
}

/**
 * A small, fast, seeded generator (mulberry32).
 *
 * The layer used `Math.random` for its scatter and for every respawn, which made
 * the drawn world differ between two runs of the same seed — the one thing the
 * determinism contract forbids (§"Determinism, LLM, replay": the drawn world is
 * rebuilt identically). Same seed, same sky.
 */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Scatter {
  x: number;
  y: number;
  /** 0..1, for the per-particle variation of size and length. */
  r: number;
}

/** The starting places of a layer's particles: seeded, so a replay repeats. */
export function scatter(seed: number, count: number, w: number, h: number): Scatter[] {
  const rand = seededRandom(seed);
  const out: Scatter[] = [];
  for (let i = 0; i < count; i++) out.push({ x: rand() * w, y: rand() * h, r: rand() });
  return out;
}
