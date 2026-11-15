import { clamp, smoothstep } from './noise';
import { FIRE, WORLD } from './params';
import { groundFood } from './biomes';
import { tileAt } from './chunk';
import { weatherAt, type ClimateForcing } from './weather';

/**
 * The ground can burn.
 *
 * A `Fire` is one front started at one place and one moment. It is **state** —
 * it lives in the snapshot and in the digest, the body layer reads the ground
 * it burnt, and a replay derives the same scar from the same record — so a fire
 * is a fact of the world and not an animation drawn over it.
 *
 * Four properties are deliberate, and each of them is a rule:
 *
 * - **The front is a physical thing.** It runs at a rate computed from the air
 *   it is in (wind, humidity, rain) and from the ground it is crossing (what
 *   grows there, and whether there is water), never from a script and never from
 *   a name. A fire in wet grass crawls, a fire in a gale in a dry meadow runs,
 *   and a fire that reaches a river stops at the water: there is no `switch` on
 *   a weather or on a biome, only the same numbers the rest of the world reads.
 * - **The front is elongated by its own wind.** The wind at ignition is stored
 *   in the record, and the burnt ground is an ellipse with its long axis down
 *   the wind. A circle would run as fast upwind as downwind, which is not what
 *   a fire does. The ellipse is fixed at ignition on purpose: the wind of an
 *   hour later must not move a scar that has already been laid down.
 * - **What burnt does not grow back at once.** The scar takes the food and the
 *   canopy off the ground for `FIRE.REGROWTH_DAYS` and gives them back
 *   gradually. The body layer reads that through the one `localSense` that
 *   already answers "what grows here", so a band whose meadow burnt walks
 *   further for its food — the fire changes the world, not only the picture.
 * - **Standing in the front is lethal.** The flame front has a depth
 *   (`FIRE.FRONT_TILES`), the body in it takes a radiant load and burns, and the
 *   reflex layer makes it run. No body is told to walk into a fire by the will:
 *   flight is the body's own layer, like thirst.
 */

export interface Fire {
  id: string;
  /** Where it was lit, in tiles. */
  x: number;
  y: number;
  /** Simulated minute of ignition. */
  tick: number;
  /** Unit heading the flames run to: the wind at ignition, as a direction. */
  dx: number;
  dy: number;
  /** Wind speed at ignition, m/s: it sets how long the ellipse is. */
  windSpeed: number;
  /**
   * Tiles the head of the front has crossed since ignition. It is advanced by
   * the tick at the rate the air and the ground allow, and it is the only number
   * that grows: the scar is derived from it.
   */
  radiusTiles: number;
  /** The minute the front went out; null while it is still running. */
  until: number | null;
  /** Who lit it — provenance. The world never reads it. */
  by: string;
}

/** The geometry of one fire, derived from the record. */
export interface FireShape {
  cx: number;
  cy: number;
  /** Semi-axis down the wind and across it, in tiles. */
  rAlong: number;
  rAcross: number;
  dx: number;
  dy: number;
}

/** How elongated the ellipse is: 1 is a circle, more is a fire in a wind. */
export function fireStretch(windSpeed: number): number {
  return 1 + FIRE.WIND_STRETCH_PER_MPS * Math.min(windSpeed, FIRE.WIND_STRETCH_MAX_MPS);
}

export function fireShape(fire: Fire): FireShape {
  const stretch = fireStretch(fire.windSpeed);
  const r = Math.max(fire.radiusTiles, 1e-6);
  // A heading is a direction, not a length: it is normalised here so a record
  // written by anything (a replay, an older snapshot) cannot turn the ellipse
  // inside out or collapse the whole plane onto its centre.
  const len = Math.hypot(fire.dx, fire.dy);
  const dx = len > 0 ? fire.dx / len : 1;
  const dy = len > 0 ? fire.dy / len : 0;
  return { cx: fire.x, cy: fire.y, rAlong: r * stretch, rAcross: r, dx, dy };
}

/**
 * How far a point is from the ignition in front units: 0 at the centre, 1 on the
 * front itself, more outside it. It is the ellipse's own coordinate, so the
 * comparison with `radiusTiles` is the whole geometry of the scar.
 */
export function fireDistance(fire: Fire, x: number, y: number): number {
  const shape = fireShape(fire);
  const px = x - shape.cx;
  const py = y - shape.cy;
  const u = px * shape.dx + py * shape.dy;
  const v = -px * shape.dy + py * shape.dx;
  return Math.hypot(u / shape.rAlong, v / shape.rAcross);
}

/** Tiles of ground the fire has taken. A report, never a limit. */
export function burntAreaTiles(fire: Fire): number {
  const shape = fireShape(fire);
  return Math.PI * shape.rAlong * shape.rAcross;
}

/**
 * Whether the front is crossing this point at this minute, 0..1.
 *
 * The front is a ring of `FIRE.FRONT_TILES` behind the head: behind it the fire
 * has already passed and what is there is ash, ahead of it nothing has burnt.
 */
export function fireHeatAt(fires: readonly Fire[] | undefined, x: number, y: number, tick: number): number {
  if (!fires || fires.length === 0) return 0;
  let heat = 0;
  for (const f of fires) {
    if (f.until != null && tick >= f.until) continue;
    if (f.radiusTiles <= 0) continue;
    // `fireDistance` is in front units: 0 at the ignition, 1 on the front. The
    // front is a ring `FIRE.FRONT_TILES` deep, so its inner edge is that many
    // tiles back, whatever the radius is.
    const q = fireDistance(f, x, y);
    if (q > 1) continue;
    const inner = 1 - FIRE.FRONT_TILES / f.radiusTiles;
    if (inner > 0 && q < inner) continue;
    heat = Math.max(heat, 1);
  }
  return heat;
}

/**
 * What the fire has taken from this point, 0 (untouched) .. 1 (bare ground).
 *
 * While the fire is out there the answer is 1 everywhere it has crossed; once it
 * has gone out the vegetation comes back over `FIRE.REGROWTH_DAYS`. One value
 * for the whole scar on purpose: a tile-by-tile age would need a per-tile
 * timestamp for every burnt tile, and the ground does not burn in a way that is
 * worth that much state.
 */
export function burntAt(fires: readonly Fire[] | undefined, x: number, y: number, tick: number): number {
  if (!fires || fires.length === 0) return 0;
  let worst = 0;
  for (const f of fires) {
    if (f.radiusTiles <= 0) continue;
    // One on the front: the distance is in front units, not in tiles.
    if (fireDistance(f, x, y) > 1) continue;
    if (f.until == null) {
      worst = 1;
      continue;
    }
    const since = tick - f.until;
    if (since < 0) {
      worst = 1;
      continue;
    }
    const regrowth = FIRE.REGROWTH_DAYS * WORLD.MINUTES_PER_DAY;
    worst = Math.max(worst, 1 - smoothstep(0, regrowth, since));
  }
  return worst;
}

/**
 * How fast the head of the front runs here, in tiles per minute.
 *
 * It is zero — which means *the fire cannot spread* — when there is nothing to
 * burn (bare ground, a desert, a glacier), when the ground is water, when rain is
 * falling, or when the air is too damp to carry a flame. Otherwise it is the
 * reference rate scaled by wind, by how dry the air is and by how much fuel the
 * ground ahead carries. The same air that makes the weather makes the fire.
 */
export function spreadRate(
  seed: number,
  fire: Fire,
  tick: number,
  forcings?: readonly ClimateForcing[],
): number {
  const shape = fireShape(fire);
  // The head of the front, and one tile into the ground it is about to cross.
  const hx = Math.round(shape.cx + shape.dx * (shape.rAlong + 1));
  const hy = Math.round(shape.cy + shape.dy * (shape.rAlong + 1));
  const tile = tileAt(seed, hx, hy);
  const fuel = groundFood(tile.biome, tile.moisture, !!tile.water);
  if (tile.water || fuel < FIRE.MIN_FUEL) return 0;

  const w = weatherAt(seed, tick, hx, hy, undefined, forcings);
  if (w.precipitation >= FIRE.RAIN_STOPS_MM_H) return 0;
  if (w.precipKind === 'snow' || w.precipKind === 'hail') return 0;
  const humidity = clamp(w.humidity, 0, 1);
  if (humidity >= FIRE.HUMIDITY_STOPS) return 0;

  const windFactor = FIRE.WIND_MIN_FACTOR
    + (1 - FIRE.WIND_MIN_FACTOR) * clamp(w.windSpeed / FIRE.WIND_REF_MPS, 0, 1.6);
  const dryFactor = clamp(
    (FIRE.HUMIDITY_STOPS - humidity) / (FIRE.HUMIDITY_STOPS - FIRE.HUMIDITY_REF),
    0,
    1,
  );
  // Ground that is already soaked — the share of a recent shower still on it —
  // does not catch: the same `wetness` the weather hands the bodies.
  const dampFactor = 1 - FIRE.WET_GROUND_CUT * clamp(w.wetness, 0, 1);
  const fuelFactor = clamp(fuel / FIRE.FUEL_REF, 0.15, 1.4);
  return FIRE.SPREAD_BASE_TILES_PER_MIN * windFactor * dryFactor * dampFactor * fuelFactor;
}

/** The unit heading the flames run to, from the wind the place has now. */
export function headOf(seed: number, tick: number, x: number, y: number): { dx: number; dy: number; windSpeed: number } {
  const w = weatherAt(seed, tick, x, y);
  // `windDir` is where the air comes *from*, radians clockwise from north; the
  // flames run the other way. North is −y, east is +x.
  const fromX = Math.sin(w.windDir);
  const fromY = -Math.cos(w.windDir);
  return { dx: -fromX, dy: -fromY, windSpeed: w.windSpeed };
}

/** Whether the ground of a place can carry a flame at all, and why not. */
export function ignitionRefusal(seed: number, tick: number, x: number, y: number): string | null {
  const tile = tileAt(seed, x, y);
  if (tile.water) return 'WET_GROUND';
  if (groundFood(tile.biome, tile.moisture, false) < FIRE.MIN_FUEL) return 'NO_FUEL';
  const w = weatherAt(seed, tick, x, y);
  if (w.precipitation >= FIRE.RAIN_STOPS_MM_H) return 'RAINING';
  if (w.precipKind === 'snow' || w.precipKind === 'hail') return 'RAINING';
  if (w.humidity >= FIRE.HUMIDITY_STOPS) return 'TOO_DAMP';
  if (w.wetness >= FIRE.WET_GROUND_STOPS) return 'WET_GROUND';
  return null;
}

/**
 * The fires as a value the browser can compare by content: an array is replaced
 * on every tick and a component that redrew the scar on identity would redraw it
 * sixty times a second for nothing.
 */
export function fireSignature(fires: readonly Fire[] | undefined): string {
  if (!fires || fires.length === 0) return '';
  return fires
    .map((f) => `${f.id}:${f.x}:${f.y}:${f.radiusTiles.toFixed(2)}:${f.windSpeed.toFixed(1)}:${f.until ?? ''}`)
    .join('|');
}

/** How much of the band's air the smoke takes: a fire is visible from far away. */
export function smokeAt(fires: readonly Fire[] | undefined, x: number, y: number, tick: number): number {
  if (!fires || fires.length === 0) return 0;
  let smoke = 0;
  for (const f of fires) {
    if (f.until != null && tick >= f.until) continue;
    const shape = fireShape(f);
    const d = Math.hypot(x - shape.cx, y - shape.cy);
    const reach = Math.max(shape.rAlong, 1) + FIRE.SMOKE_TILES;
    smoke = Math.max(smoke, 1 - smoothstep(shape.rAcross, reach, d));
  }
  return smoke;
}

/** The untouched ground of a place, for a caller that only needs the fuel. */
export function fuelAt(seed: number, x: number, y: number): number {
  const t = tileAt(seed, x, y);
  return groundFood(t.biome, t.moisture, !!t.water);
}
