import { clamp, hash4, smoothstep } from './noise';
import { FIRE, WORLD } from './params';
import { groundFood } from './biomes';
import { tileAt } from './chunk';
import { weatherAt, type ClimateForcing } from './weather';
import { ventFieldOf } from './eruption';
import type { GroundShift } from './ground';

/**
 * The ground can burn.
 *
 * A `Fire` is one front started at one place and one moment. It is **state** —
 * it lives in the snapshot and in the digest, the body layer reads the ground
 * it burnt, and a replay derives the same scar from the same record — so a fire
 * is a fact of the world and not an animation drawn over it.
 *
 * Five properties are deliberate, and each of them is a rule:
 *
 * - **The front is a ring of sectors, not a circle.** The fire is divided into
 *   `FIRE.SECTORS` directions and each one carries its own radius: the sector
 *   heading downwind runs, the one heading into the wind crawls, the one that
 *   met a river stops where it stopped. Nothing here draws a shape and then asks
 *   how fast to grow it — the shape *is* what the ground and the air allowed, one
 *   direction at a time. A front that ran as a perfect circle would mean the fire
 *   does not see the world it is crossing, and that is the bug this replaced.
 * - **Every sector reads the ground under its own head.** Water, what grows
 *   there, how steep it is and which way the air is blowing are read at the point
 *   the flames are about to reach, never at the ignition: a fire that reads only
 *   its birthplace runs the same on a meadow, a lake and a cliff.
 * - **The front runs uphill and downwind.** The ground's own gradient along the
 *   direction of the sector multiplies the rate, and so does the angle between
 *   the sector and the wind. Both are the same fields the water drains on and the
 *   weather blows over: no `switch` on a biome and no table of names.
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

const TAU = Math.PI * 2;

export interface Fire {
  id: string;
  /** Where it was lit, in tiles. */
  x: number;
  y: number;
  /** Simulated minute of ignition. */
  tick: number;
  /** Unit heading of the wind at ignition: the frame the sectors are laid out in. */
  dx: number;
  dy: number;
  /** Wind speed at ignition, m/s. Kept as provenance; the rate reads the wind now. */
  windSpeed: number;
  /**
   * The radius each sector of the front has reached, in tiles, clockwise from
   * the ignition heading. This array *is* the shape of the fire: the burnt
   * ground is the polygon its tips describe, and no sector can shrink it.
   *
   * It is the only number a running fire grows. A record written before the
   * front had sectors carries one `radiusTiles` instead, and `normalizeFire`
   * turns it into a round start — a world saved then is replayed as the fire it
   * had, not as a fire it never saw.
   */
  radii: number[];
  /** The minute the front went out; null while it is still running. */
  until: number | null;
  /**
   * The sectors whose flames are out, one bit per sector (`1 << i`).
   *
   * A front is not one flame: it is `FIRE.SECTORS` heads, and each of them is
   * lit on the ground it has reached. When one of those heads meets water, rock,
   * bare ground, rain or air too damp to carry it, *those flames go out* — they
   * are not held in place waiting for the weather to turn. This is what lets a
   * fire end: the front dies sector by sector instead of waiting for all
   * twenty-four of them to be refused in the same minute, which on a real
   * continent never happens. It is also why a stalled head can no longer heat a
   * body for days: it is not there any more.
   *
   * Ground that would carry a flame again after a shower is a *new* ignition,
   * not this front: the record's job is the fire it lit, and the ground behind
   * every head is already ash.
   */
  spent?: number;
  /** Who lit it — provenance. The world never reads it. */
  by: string;
}

/** The bitmask of a front whose every sector is out. */
const ALL_SPENT = (1 << FIRE.SECTORS) - 1;

/** Whether the flames of one sector of a front are out. */
export function sectorSpent(fire: Fire, i: number): boolean {
  return ((fire.spent ?? 0) & (1 << i)) !== 0;
}

/** Whether every sector of a front is out — a fire whose record is a scar only. */
export function fireAllSpent(fire: Fire): boolean {
  return ((fire.spent ?? 0) & ALL_SPENT) === ALL_SPENT;
}

/**
 * Which sector of a front a direction falls in: the head whose flames are the
 * ones a point at this bearing is standing in. It is the sector that owns the
 * heat, so a point is burnt by a flame that exists.
 */
function sectorAt(fire: Fire, x: number, y: number): number {
  const shape = fireShape(fire);
  const base = Math.atan2(shape.dirs[0].y, shape.dirs[0].x);
  let a = Math.atan2(y - shape.cy, x - shape.cx) - base;
  a = ((a % TAU) + TAU) % TAU;
  return Math.round((a / TAU) * FIRE.SECTORS) % FIRE.SECTORS;
}

/** The geometry of one fire, derived from the record. */
export interface FireShape {
  cx: number;
  cy: number;
  /** Radius reached by each sector, in tiles. */
  radii: number[];
  /** Unit direction of each sector in the tile plane (x east, y south). */
  dirs: Array<{ x: number; y: number }>;
  /** The furthest any sector has run, in tiles: the box the scar lives in. */
  reach: number;
  /** The heading of the sector that has run furthest, unit. */
  dx: number;
  dy: number;
}

/**
 * The shapes of the records already looked at. A fire is replaced on every step
 * (the body layer and the browser compare by reference), so an entry lives as
 * long as the record it describes and no longer.
 */
const shapes = new WeakMap<Fire, FireShape>();

/**
 * The radii of a record, always `FIRE.SECTORS` of them and never negative.
 *
 * A record from before the front had sectors — or from anything that wrote a
 * `Fire` by hand — has one radius and no directions. It is read as a fire that
 * started round, which is what it was: the past is not invented, it is
 * normalised.
 */
export function normalizeFire(raw: Partial<Fire> & { radiusTiles?: number }): Fire {
  const fire = raw as Fire;
  const legacy = raw.radiusTiles;
  const fallback = Number.isFinite(legacy) ? Math.max(0, legacy as number) : 0;
  const radii: number[] = new Array(FIRE.SECTORS);
  for (let i = 0; i < FIRE.SECTORS; i++) {
    const r = Array.isArray(raw.radii) ? raw.radii[i] : undefined;
    radii[i] = Number.isFinite(r) ? Math.max(0, r as number) : fallback;
  }
  return { ...fire, radii };
}

export function fireShape(fire: Fire): FireShape {
  const hit = shapes.get(fire);
  if (hit) return hit;
  const radii: number[] = new Array(FIRE.SECTORS);
  const legacy = (fire as unknown as { radiusTiles?: number }).radiusTiles;
  const fallback = Number.isFinite(legacy) ? Math.max(0, legacy as number) : 0;
  for (let i = 0; i < FIRE.SECTORS; i++) {
    const r = Array.isArray(fire.radii) ? fire.radii[i] : undefined;
    radii[i] = Number.isFinite(r) ? Math.max(0, r as number) : fallback;
  }
  // A heading is a direction, not a length: it is normalised here so a record
  // written by anything (a replay, an older snapshot) cannot turn the front
  // inside out or collapse the whole plane onto its centre.
  const len = Math.hypot(fire.dx, fire.dy);
  const hx = len > 0 ? fire.dx / len : 1;
  const hy = len > 0 ? fire.dy / len : 0;
  const base = Math.atan2(hy, hx);
  const dirs: Array<{ x: number; y: number }> = new Array(FIRE.SECTORS);
  for (let i = 0; i < FIRE.SECTORS; i++) {
    const a = base + (i / FIRE.SECTORS) * TAU;
    dirs[i] = { x: Math.cos(a), y: Math.sin(a) };
  }
  let reach = 0;
  let head = 0;
  for (let i = 0; i < FIRE.SECTORS; i++) {
    if (radii[i] > reach) {
      reach = radii[i];
      head = i;
    }
  }
  const shape: FireShape = { cx: fire.x, cy: fire.y, radii, dirs, reach, dx: dirs[head].x, dy: dirs[head].y };
  shapes.set(fire, shape);
  return shape;
}

/** How far the front has run in the direction of a point, in tiles. */
function edgeRadius(shape: FireShape, px: number, py: number): number {
  const base = Math.atan2(shape.dirs[0].y, shape.dirs[0].x);
  let a = Math.atan2(py, px) - base;
  a = ((a % TAU) + TAU) % TAU;
  const t = (a / TAU) * FIRE.SECTORS;
  const i = Math.floor(t) % FIRE.SECTORS;
  const f = t - Math.floor(t);
  const r0 = shape.radii[i];
  const r1 = shape.radii[(i + 1) % FIRE.SECTORS];
  // The edge between two sector tips is the straight ground between them: a
  // sector that stopped at a river leaves the flank beside it reaching past the
  // bank, which is exactly what a front does when it is held on one side.
  return r0 + (r1 - r0) * f;
}

/** The reach of the front in the direction of a point, in tiles. */
export function fireEdgeAt(fire: Fire, x: number, y: number): number {
  const shape = fireShape(fire);
  const px = x - shape.cx;
  const py = y - shape.cy;
  if (px === 0 && py === 0) return shape.reach;
  return edgeRadius(shape, px, py);
}

/** The furthest any sector of the front has run, in tiles. A report, never a limit. */
export function fireReach(fire: Fire): number {
  return fireShape(fire).reach;
}

/**
 * How far a point is from the ignition in front units: 0 at the centre, 1 on the
 * front itself, more outside it. The front's own radius in that direction is
 * the unit, so this one number is the whole geometry of the scar.
 */
export function fireDistance(fire: Fire, x: number, y: number): number {
  const shape = fireShape(fire);
  const px = x - shape.cx;
  const py = y - shape.cy;
  const dist = Math.hypot(px, py);
  if (dist === 0) return shape.reach > 0 ? 0 : Infinity;
  const edge = edgeRadius(shape, px, py);
  return edge > 0 ? dist / edge : Infinity;
}

/** Tiles of ground the fire has taken: the area of the polygon its sectors trace. */
export function burntAreaTiles(fire: Fire): number {
  const shape = fireShape(fire);
  const k = Math.sin(TAU / FIRE.SECTORS);
  let area = 0;
  for (let i = 0; i < FIRE.SECTORS; i++) {
    area += 0.5 * shape.radii[i] * shape.radii[(i + 1) % FIRE.SECTORS] * k;
  }
  return area;
}

/**
 * The ground a caller already holds, for the one check the scar needs: water
 * does not burn and it does not hold ash. A caller that has no tile (a test, a
 * question about a coordinate) passes nothing and gets the geometry alone.
 */
export interface GroundHere {
  water?: unknown;
}

/**
 * Whether the front is crossing this point at this minute, 0..1.
 *
 * The front is a ring of `FIRE.FRONT_TILES` behind the head: behind it the fire
 * has already passed and what is there is ash, ahead of it nothing has burnt.
 */
export function fireHeatAt(
  fires: readonly Fire[] | undefined,
  x: number,
  y: number,
  tick: number,
  ground?: GroundHere | null,
): number {
  return fireHeatingAt(fires, x, y, tick, ground) ? 1 : 0;
}

/**
 * The front whose flames are standing on this point at this minute, or null.
 *
 * `fireHeatAt` answers whether a body is in a flame; a renderer that wants to
 * *draw* that flame needs the record it belongs to — the head it leans with and
 * the radius its band is measured on — and asking the world twice with two
 * copies of this arithmetic is how a screen and a simulation drift apart. One
 * formula, two callers.
 */
export function fireHeatingAt(
  fires: readonly Fire[] | undefined,
  x: number,
  y: number,
  tick: number,
  ground?: GroundHere | null,
): Fire | null {
  if (!fires || fires.length === 0) return null;
  if (ground && ground.water) return null;
  for (const f of fires) {
    if (f.until != null && tick >= f.until) continue;
    const shape = fireShape(f);
    if (shape.reach <= 0) continue;
    const q = fireDistance(f, x, y);
    if (q > 1) continue;
    // Only a flame that exists heats: the sector whose arc this point stands on
    // must still be alight. A head that met a river, a cliff or the night's damp
    // air is out, and the ground under it cools from the minute it went out
    // instead of holding a ring of fire over the camp until the record expires.
    if (sectorSpent(f, sectorAt(f, x, y))) continue;
    // The flame front is a band a fixed number of *tiles* deep, so how much of
    // the radius it covers depends on how far the sector has run.
    const edge = fireEdgeAt(f, x, y);
    const inner = edge > FIRE.FRONT_TILES ? 1 - FIRE.FRONT_TILES / edge : 0;
    if (inner > 0 && q < inner) continue;
    return f;
  }
  return null;
}

/**
 * What the fire has taken from this point, 0 (untouched) .. 1 (bare ground).
 *
 * While the fire is out there the answer is 1 everywhere it has crossed; once it
 * has gone out the vegetation comes back over `FIRE.REGROWTH_DAYS`. One value
 * for the whole scar on purpose: a tile-by-tile age would need a per-tile
 * timestamp for every burnt tile, and the ground does not burn in a way that is
 * worth that much state.
 *
 * Water is never scarred. A fire's front stops at a bank, but the polygon its
 * sectors trace can still close over a lake the flames went round: the sea is
 * not a thing that burns, and the ground is the answer to that, not the shape.
 */
export function burntAt(
  fires: readonly Fire[] | undefined,
  x: number,
  y: number,
  tick: number,
  ground?: GroundHere | null,
): number {
  if (!fires || fires.length === 0) return 0;
  if (ground && ground.water) return 0;
  let worst = 0;
  for (const f of fires) {
    const shape = fireShape(f);
    if (shape.reach <= 0) continue;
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

/** What one sector of a front may do, and why it may not. */
export interface SectorStep {
  /** Tiles per minute the head of this sector runs. */
  rate: number;
  /** The ground or the air that stopped it, or null when it can run. */
  refusal: string | null;
}

/**
 * The ground a flame cannot stand on, whatever the air is doing: standing
 * water, or ground with nothing left in it to burn. Null where it can stand.
 *
 * This is the rule that makes a front take the ground one tile at a time
 * (`advanceFire` walks its step through it), and it is the same rule whether the
 * front is deciding where to go next or being asked about a tile it is about to
 * cross. A lake has no far bank: a flame that finds one here stops on the shore.
 */
export function flameGround(
  seed: number,
  x: number,
  y: number,
): { tile: ReturnType<typeof tileAt>; fuel: number; refusal: string | null } {
  const tile = tileAt(seed, x, y);
  if (tile.water) return { tile, fuel: 0, refusal: 'WET_GROUND' };
  const fuel = groundFood(tile.biome, tile.moisture, false);
  return { tile, fuel, refusal: fuel < FIRE.MIN_FUEL ? 'NO_FUEL' : null };
}

/** Whether a flame can stand on this tile at all, and why not if it cannot. */
export function groundRefusal(seed: number, x: number, y: number): string | null {
  return flameGround(seed, x, y).refusal;
}

/**
 * How fast the flames run along one direction at one point, in tiles per minute.
 *
 * Zero — which means *this sector cannot advance* — when the ground is water,
 * when nothing grows on it, when rain is falling, or when the air is too damp to
 * carry a flame. Otherwise it is the reference rate scaled by the wind, by how
 * dry the air is, by how much fuel the ground carries, by how steeply the ground
 * rises along the way the flames are going, and by how far that way is downwind.
 * The same air that makes the weather and the same field the water drains on make
 * the fire.
 */
export function sectorStep(
  seed: number,
  tick: number,
  x: number,
  y: number,
  ux: number,
  uy: number,
  forcings?: readonly ClimateForcing[],
): SectorStep {
  const ground = flameGround(seed, x, y);
  if (ground.refusal) return { rate: 0, refusal: ground.refusal };
  const fuel = ground.fuel;
  const tile = ground.tile;

  const w = weatherAt(seed, tick, x, y, undefined, forcings);
  if (w.precipitation >= FIRE.RAIN_STOPS_MM_H) return { rate: 0, refusal: 'RAINING' };
  if (w.precipKind === 'snow' || w.precipKind === 'hail') return { rate: 0, refusal: 'RAINING' };
  const humidity = clamp(w.humidity, 0, 1);
  if (humidity >= FIRE.HUMIDITY_STOPS) return { rate: 0, refusal: 'TOO_DAMP' };
  // Ground held soaked by a shower still on it does not carry a flame, for the
  // same reason a wet log does not: the same `wetness` the weather hands the
  // bodies is the one the fire reads.
  const wetness = clamp(w.wetness ?? 0, 0, 1);
  if (wetness >= FIRE.WET_GROUND_STOPS) return { rate: 0, refusal: 'WET_GROUND' };

  const windFactor = FIRE.WIND_MIN_FACTOR
    + (1 - FIRE.WIND_MIN_FACTOR) * clamp(w.windSpeed / FIRE.WIND_REF_MPS, 0, 1.6);
  const dryFactor = clamp(
    (FIRE.HUMIDITY_STOPS - humidity) / (FIRE.HUMIDITY_STOPS - FIRE.HUMIDITY_REF),
    0,
    1,
  );
  const dampFactor = 1 - FIRE.WET_GROUND_CUT * wetness;
  const fuelFactor = clamp(fuel / FIRE.FUEL_REF, 0.15, 1.4);
  // The ground's own gradient, read along the direction the flames are going:
  // positive is uphill and a flame climbs, negative is downhill and it slows.
  const rise = tile.gradX * ux + tile.gradY * uy;
  const slopeFactor = clamp(1 + FIRE.SLOPE_GAIN_PER_RISE * rise, FIRE.SLOPE_MIN, FIRE.SLOPE_MAX);
  // `windDir` is where the air comes *from*, radians clockwise from north; the
  // flames run the other way. North is −y, east is +x — the same convention the
  // weather and the compass use.
  const hx = -Math.sin(w.windDir);
  const hy = Math.cos(w.windDir);
  const storm = clamp(w.windSpeed / FIRE.WIND_REF_MPS, 0, 1);
  const align = ux * hx + uy * hy;
  const leadFactor = clamp(
    1 + FIRE.WIND_ALIGN_GAIN * storm * align,
    FIRE.WIND_ALIGN_MIN,
    1 + FIRE.WIND_ALIGN_GAIN,
  );

  return {
    rate: FIRE.SPREAD_BASE_TILES_PER_MIN * windFactor * dryFactor * dampFactor * fuelFactor
      * slopeFactor * leadFactor,
    refusal: null,
  };
}

/**
 * The rate at the head of a front: the sector that has run furthest, one
 * lookahead tile into the ground it is about to cross. It is a report (the
 * chronicle, a test, a screen that asks how fast a fire is going), never the
 * rule — every sector has its own, in `advanceFire`.
 */
export function spreadRate(
  seed: number,
  fire: Fire,
  tick: number,
  forcings?: readonly ClimateForcing[],
): number {
  const shape = fireShape(fire);
  const hx = Math.round(shape.cx + shape.dx * (shape.reach + FIRE.LOOKAHEAD_TILES));
  const hy = Math.round(shape.cy + shape.dy * (shape.reach + FIRE.LOOKAHEAD_TILES));
  return sectorStep(seed, tick, hx, hy, shape.dx, shape.dy, forcings).rate;
}

/** What one step of a front produced. */
export interface FireStep {
  fire: Fire;
  /** Why the front could not advance at all, or null while it is running. */
  stopped: string | null;
}

/** The refusal most of a front's blocked sectors gave: the reason on the record. */
function whyMost(refusals: readonly string[]): string {
  const counts = new Map<string, number>();
  let best = refusals[0] ?? 'NO_FUEL';
  let bestN = -1;
  for (const r of refusals) {
    const n = (counts.get(r) ?? 0) + 1;
    counts.set(r, n);
    if (n > bestN) {
      bestN = n;
      best = r;
    }
  }
  return best;
}

/**
 * One step of one front: every sector advances at its own rate, or stays where
 * the ground or the air stopped it.
 *
 * A sector never shrinks. The ground a front has taken is not given back by a
 * change of wind, and a replay has to draw the same scar. The front goes out
 * when *no* sector can advance any more, and the record says why — the reason is
 * the chronicle's, the world never reads it back.
 */
export function advanceFire(
  seed: number,
  fire: Fire,
  tick: number,
  dtMinutes: number,
  forcings?: readonly ClimateForcing[],
): FireStep {
  if (fire.until != null) return { fire, stopped: null };
  const shape = fireShape(fire);
  const radii = shape.radii.slice();
  const blocked: string[] = [];
  let spent = fire.spent ?? 0;
  let running = 0;
  for (let i = 0; i < FIRE.SECTORS; i++) {
    // A sector that is already out is not a sector that is waiting: its flames
    // are gone, it does not grow, and the front no longer counts on it.
    if ((spent & (1 << i)) !== 0) continue;
    const d = shape.dirs[i];
    const r = radii[i];
    // The ground the flames are about to reach, read at the head of this sector
    // and a little past it — never at the ignition.
    const hx = Math.round(fire.x + d.x * (r + FIRE.LOOKAHEAD_TILES));
    const hy = Math.round(fire.y + d.y * (r + FIRE.LOOKAHEAD_TILES));
    const step = sectorStep(seed, tick, hx, hy, d.x, d.y, forcings);
    if (step.rate <= 0) {
      // These flames are out. The head stays where the ground or the air
      // refused it, and what it took it keeps: a sector never shrinks.
      spent |= 1 << i;
      blocked.push(step.refusal ?? 'NO_FUEL');
      continue;
    }
    // The air is one thing along the whole step — it is one tick — but the
    // ground is not, and the flames have to be able to stand on every tile they
    // cross. Reading only the far end is what let a front step over a lake and
    // reach the dry bank on the other side: a fire that grows a hundred tiles a
    // tick crosses everything in between without ever having stood on it. So the
    // step is walked, one tile at a time, and it stops where the ground stops
    // carrying it, keeping what it took up to there.
    const first = FIRE.LOOKAHEAD_TILES;
    const want = step.rate * dtMinutes;
    // One call walks at most `MAX_STEP_TILES` of ground; a tick that asks for
    // more is a tick longer than the pace of the world, and the head finishes
    // the rest on the next call rather than jumping the ground in between.
    const last = Math.min(Math.max(want, first), first + FIRE.MAX_STEP_TILES);
    const span = last - first;

    // The line the head takes is walked tile by tile — a raster walk of the
    // segment, not evenly spaced samples of it. Evenly spaced probes in *radius*
    // are not evenly spaced on the lattice: rounding them to tiles skips a tile
    // wherever the ray passes a corner, and a one-tile strip of water between two
    // probes is a strip the front steps over. The walk below moves at most one
    // tile in each axis per step, so no tile of the path is skipped.
    const ax = fire.x + d.x * (r + first);
    const ay = fire.y + d.y * (r + first);
    const bx = fire.x + d.x * (r + last);
    const by = fire.y + d.y * (r + last);
    // One read per tile of the path: the walk moves at most one tile in each
    // axis per step, so no tile it crosses is skipped by rounding.
    const walked = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay))));
    const steps = Math.max(1, Math.min(walked, FIRE.MAX_STEP_TILES));
    let reached = 0;
    let ground: string | null = null;
    let px = Math.round(ax);
    let py = Math.round(ay);
    for (let k = 1; k <= steps; k++) {
      const s = k / steps;
      const gx = Math.round(ax + (bx - ax) * s);
      const gy = Math.round(ay + (by - ay) * s);
      // A step that moves in both axes passes between two tiles: a flame that
      // took it would have crossed ground it never stood on. Both of those tiles
      // are read too, so a one-tile finger of water is a bank the front stops at
      // and not a seam it slips through by the corner.
      if (gx !== px && gy !== py) ground = groundRefusal(seed, gx, py) ?? groundRefusal(seed, px, gy);
      if (ground) break;
      ground = groundRefusal(seed, gx, gy);
      if (ground) break;
      reached = Math.min(first + span * s, want);
      px = gx;
      py = gy;
    }
    radii[i] = r + reached;
    if (ground) {
      // These flames are out where the ground broke under them, and they are
      // out for good: the weather does not change inside a tick.
      spent |= 1 << i;
      blocked.push(ground);
      continue;
    }
    running++;
  }
  const next: Fire = { ...fire, radii, spent };
  // The front is out when every one of its heads has met ground or air that
  // would not carry it. Nothing else puts a fire out.
  return { fire: next, stopped: running === 0 ? whyMost(blocked) : null };
}

/** The unit heading the flames run to, from the wind the place has now. */
export function headOf(
  seed: number,
  tick: number,
  x: number,
  y: number,
  forcings?: readonly ClimateForcing[],
): { dx: number; dy: number; windSpeed: number } {
  const w = weatherAt(seed, tick, x, y, undefined, forcings);
  return { dx: -Math.sin(w.windDir), dy: Math.cos(w.windDir), windSpeed: w.windSpeed };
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
    .map((f) => {
      const radii = fireShape(f).radii.map((r) => r.toFixed(2)).join(',');
      return `${f.id}:${f.x}:${f.y}:${radii}:${f.windSpeed.toFixed(1)}:${f.until ?? ''}`;
    })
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
    const reach = Math.max(shape.reach, 1) + FIRE.SMOKE_TILES;
    smoke = Math.max(smoke, 1 - smoothstep(shape.reach, reach, d));
  }
  return smoke;
}

/** The untouched ground of a place, for a caller that only needs the fuel. */
export function fuelAt(seed: number, x: number, y: number): number {
  const t = tileAt(seed, x, y);
  return groundFood(t.biome, t.moisture, !!t.water);
}

/**
 * The fronts an eruption starts: the places its cone and its flows reached that
 * can take a spark.
 *
 * It lives here and not beside the vent's geometry because a fire is fire's
 * business, and because the module that owns the ground must never depend on
 * this one: the ground is read on every tile of every chunk, and it must not
 * carry the fire through the chunk generator to be read.
 *
 * Which tiles are chosen is a hash of the place and the minute, so a replay
 * lights the same ground; whether they *burn* is the question the world asks of
 * any spark (`ignitionRefusal`: water, no fuel, rain, damp air), and a flow that
 * ran into a river or over wet rock lights nothing at all.
 */
export function ventFires(seed: number, shift: GroundShift, firstSeq: number): Fire[] {
  const field = ventFieldOf(shift);
  if (!field) return [];
  const r = Math.max(1, field.coneTiles + field.flowTiles);
  const out: Fire[] = [];
  // One vent lights one ground once: the ring a small vent throws its sparks
  // over is a couple of tiles wide, so two of them land on the same tile and
  // the ground would carry the same fire twice. One spark, one front.
  const lit = new Set<string>();
  for (let i = 0; i < WORLD.ERUPT_FIRES_MAX; i++) {
    const a = 2 * Math.PI * hash4(seed ^ 0x2c19, Math.round(shift.x) + i, Math.round(shift.y), 5);
    const d = r * (0.35 + 0.65 * hash4(seed ^ 0x2c19, Math.round(shift.x) + i, Math.round(shift.y), 6));
    const x = Math.round(shift.x + Math.cos(a) * d);
    const y = Math.round(shift.y + Math.sin(a) * d);
    if (tileAt(seed, x, y).water) continue;
    if (ignitionRefusal(seed, shift.tick, x, y) != null) continue;
    if (lit.has(`${x},${y}`)) continue;
    lit.add(`${x},${y}`);
    const head = headOf(seed, shift.tick, x, y);
    out.push({
      id: `fire-${firstSeq + out.length}`,
      x, y, tick: shift.tick,
      dx: head.dx, dy: head.dy, windSpeed: head.windSpeed,
      radii: new Array(FIRE.SECTORS).fill(FIRE.SPARK_TILES) as number[],
      until: null,
      by: shift.by,
    });
  }
  return out;
}
