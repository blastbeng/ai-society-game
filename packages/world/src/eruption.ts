/**
 * An eruption is matter that **arrives** as well as leaves, and that is the one
 * thing the ground could not say before.
 *
 * The other two geometries are closed ledgers. A bowl takes from one patch and
 * lays the same volume on another; a rupture moves one side down and the other
 * up by the same amount. Neither can express what a vent does: the ground **gains
 * matter from below**. An eruption is therefore the third geometry of the same
 * fact — the ground moved — with one honest difference, stated here and never
 * hidden: the ledger is open to the planet's interior, and the record says
 * exactly how much crossed it (`liftedM3` up, `returnedM3` back down).
 *
 * What the vent leaves is four things, all derived from one number — the volume
 * of matter it brought to the surface, in metres cubed:
 *
 * - **a cone**: a bell of ground standing `coneM` above where it was, reaching
 *   `coneTiles` out. Its height is the volume it was given divided by the
 *   lattice sum of its own footprint, so a cone built from twice the matter is
 *   not twice as tall — it is wider by the cube root and taller by what the
 *   lattice says.
 * - **a summit hollow**: the part of the cone that fell back into the plumbing,
 *   a narrower and shallower bell cut out of the cone's top. A vent that stood
 *   as a perfect heap would be a pile and not a volcano; the hollow is where the
 *   eruption *happened*.
 * - **an apron**: a share of the matter ran out and cooled as a thin sheet,
 *   laid **downhill** of the vent — and *downhill* is the fall line of the
 *   ground at the vent, read over a documented reach, because a flow runs where
 *   the ground is steepest-down at the point it leaves and not toward the lowest
 *   point of a ring.
 * - **the ground breaking**: bodies the vent and its flows reach carry a wound
 *   and lose health, by a share that falls with the square of the distance, and
 *   what can burn is set alight — the fire's own business, exactly as an
 *   impact's.
 *
 * Where the **world** opens its own vents is the planet's answer and not a
 * table's: the world erupts where its own ground is volcanic rock (`classifyBiome`
 * already says which ground that is), so a world with no volcanic ground has no
 * eruptions, and the ground that is volcanic keeps them. A hand may open a vent
 * anywhere it can reach, and it chooses only how much matter comes up.
 */

import { bell, bellSum } from './bell';
import { clamp, hash4 } from './noise';
import { WORLD } from './params';
import { heightAt } from './terrain';
import { tileAt } from './chunk';
import { headOf, ignitionRefusal } from './fire';
import { FIRE } from './params';
import type { Body } from './body';
import type { Fire } from './fire';
import type { GroundShift } from './ground';

function round(v: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

/**
 * One eruption: where the vent opened, when, and how much matter came up.
 *
 * The volume is the act's only number. Everything the vent *is* — the cone, the
 * hollow, the apron, the ignition ring, the wound — is derived from it by
 * documented laws, so a hand cannot choose a shape that physics does not give.
 */
export interface Eruption {
  x: number;
  y: number;
  /** Metres cubed of matter the vent brought to the surface. */
  liftedM3: number;
  /** Simulated minute of the eruption. */
  tick: number;
  /** Who opened it — provenance, or `world` for the planet's own. */
  by: string;
}

/**
 * The vent a moved record describes, as the ground reads it.
 *
 * It lives inside the `GroundShift` for the same reason the rupture's line does:
 * a vent *is* ground that moved, and every reader of the elevation field already
 * knows how to read a record of that. The metres are in the record and not
 * derived again by every reader, because deriving them needs the lattice sum of
 * three bells and a chunk of ground would pay for it per tile.
 */
export interface VentLine {
  /** Metres the cone stands above the ground it was built on, at the vent. */
  coneM: number;
  /** Tiles from the vent to the rim of the cone. */
  coneTiles: number;
  /** Metres the summit hollow sinks below the cone's own top. */
  craterM: number;
  /** Tiles from the vent to the rim of that hollow. */
  craterTiles: number;
  /** Metres the apron of what ran out is thick. */
  flowM: number;
  /** Tiles from the apron's centre to its rim. */
  flowTiles: number;
  /** Where the apron's centre sits, in tiles from the vent. */
  flowDX: number;
  flowDY: number;
  /** Metres cubed that came up from below, and that went back down again. */
  liftedM3: number;
  returnedM3: number;
}

/** The geometry of a vent, as the ground reads it. */
export interface VentField {
  cx: number;
  cy: number;
  coneM: number;
  coneTiles: number;
  craterM: number;
  craterTiles: number;
  flowM: number;
  flowTiles: number;
  flowX: number;
  flowY: number;
}

/** A body the eruption reached, and what it did to it. */
export interface VentHit {
  bodyId: string;
  /** Tiles from the vent. */
  distanceTiles: number;
  /** What it adds to the body's own injury, 0..1. */
  injury: number;
  /** What it takes off the body's health, 0..1. */
  health: number;
}

/** The tile area the lattice sums are measured in. */
function tileArea(): number {
  return WORLD.TILE_METRES * WORLD.TILE_METRES;
}

/**
 * The fall line at a point: the direction the ground runs down, read as the
 * gradient over `ERUPT_FLOW_READ_TILES` tiles. On ground with no gradient at all
 * the seed picks a direction, so a vent on a plain still lays its apron
 * somewhere and lays it there again on a replay.
 */
export function fallLineAt(seed: number, x: number, y: number): number {
  const e = WORLD.ERUPT_FLOW_READ_TILES;
  const gx = heightAt(seed, x + e, y) - heightAt(seed, x - e, y);
  const gy = heightAt(seed, x, y + e) - heightAt(seed, x, y - e);
  if (Math.hypot(gx, gy) < WORLD.ERUPT_FLAT_GRADIENT) {
    return 2 * Math.PI * hash4(seed ^ 0x5e11, Math.round(x), Math.round(y), 3);
  }
  return Math.atan2(-gy, -gx);
}

/**
 * The geometry of an eruption, derived once from its one number.
 *
 * `ERUPT_RADIUS_TILES_PER_CBRT_M3` is the law of the shape: a pile's footprint
 * grows with the **cube root** of the matter in it, so eight times the volume is
 * twice the radius. The cone's height is then whatever the lattice says that
 * volume is over that footprint — never a second guess at it.
 */
export function ventOf(eruption: Eruption, seed: number): VentField {
  const v = Math.max(1, Math.abs(eruption.liftedM3));
  const coneTiles = Math.max(
    WORLD.ERUPT_CONE_MIN_TILES,
    WORLD.ERUPT_RADIUS_TILES_PER_CBRT_M3 * Math.cbrt(v),
  );
  const area = tileArea();
  const coneM = (v * WORLD.ERUPT_CONE_SHARE) / Math.max(1e-9, bellSum(eruption.x, eruption.y, coneTiles) * area);
  const flowTiles = coneTiles * WORLD.ERUPT_FLOW_OF_CONE;
  const flowM = flowTiles > 0
    ? (v * WORLD.ERUPT_FLOW_SHARE) / Math.max(1e-9, bellSum(0, 0, flowTiles) * area)
    : 0;
  const craterTiles = coneTiles * WORLD.ERUPT_CRATER_OF_CONE;
  // The hollow is a share of the cone's own height: what the summit gives back
  // is a *shape* the eruption leaves, and a hollow deeper than the cone it is
  // cut into is not a hollow.
  const craterM = coneM * WORLD.ERUPT_CRATER_DEPTH_OF_CONE;
  // Where the apron lies: the fall line, at a distance its own radius further
  // out than the cone's foot, so the flow starts at the vent's edge.
  const bearing = fallLineAt(seed, eruption.x, eruption.y);
  const reach = coneTiles + flowTiles * WORLD.ERUPT_FLOW_REACH_OF_TILES;
  return {
    cx: eruption.x,
    cy: eruption.y,
    coneM,
    coneTiles,
    craterM,
    craterTiles,
    flowM,
    flowTiles,
    flowX: Math.cos(bearing) * reach,
    flowY: Math.sin(bearing) * reach,
  };
}

/** The record an eruption becomes. Pure in (eruption, seed). */
export function ventShift(eruption: Eruption, seed: number, id: string): GroundShift {
  const f = ventOf(eruption, seed);
  const area = tileArea();
  const returnedM3 = f.craterM * bellSum(f.cx, f.cy, f.craterTiles) * area;
  const line: VentLine = {
    coneM: round(f.coneM, 3),
    coneTiles: round(f.coneTiles, 2),
    craterM: round(f.craterM, 3),
    craterTiles: round(f.craterTiles, 2),
    flowM: round(f.flowM, 3),
    flowTiles: round(f.flowTiles, 2),
    flowDX: round(f.flowX, 2),
    flowDY: round(f.flowY, 2),
    liftedM3: round(Math.abs(eruption.liftedM3), 1),
    returnedM3: round(returnedM3, 1),
  };
  return {
    id,
    x: round(f.cx, 2),
    y: round(f.cy, 2),
    radiusTiles: Math.max(1, round(f.coneTiles, 2)),
    // What the ground at the vent did, net: the top of the cone as it stands.
    dropM: round(f.coneM - f.craterM, 3),
    spreadTiles: Math.max(1, round(Math.hypot(f.flowX, f.flowY) + f.flowTiles, 2)),
    tick: eruption.tick,
    by: eruption.by,
    vent: line,
  };
}

/** The geometry of a record that carries a vent, or `null` for any other act. */
export function ventFieldOf(shift: GroundShift): VentField | null {
  const line = shift.vent;
  if (!line) return null;
  return {
    cx: shift.x,
    cy: shift.y,
    coneM: Math.max(0, line.coneM),
    coneTiles: Math.max(0.01, line.coneTiles),
    craterM: Math.max(0, line.craterM),
    craterTiles: Math.max(0, line.craterTiles),
    flowM: Math.max(0, line.flowM),
    flowTiles: Math.max(0, line.flowTiles),
    flowX: line.flowDX,
    flowY: line.flowDY,
  };
}

/**
 * Metres the vent adds at a tile: the cone, less the summit that fell back in,
 * plus the apron where the flow ran.
 */
export function ventDeltaAt(field: VentField, x: number, y: number): number {
  const d = Math.hypot(x - field.cx, y - field.cy);
  let delta = field.coneM * bell(d, field.coneTiles);
  if (field.craterM > 0) delta -= field.craterM * bell(d, field.craterTiles);
  if (field.flowM > 0 && field.flowTiles > 0) {
    const df = Math.hypot(x - (field.cx + field.flowX), y - (field.cy + field.flowY));
    delta += field.flowM * bell(df, field.flowTiles);
  }
  return delta;
}

/** Tiles from a point to the nearest ground the vent touched. */
export function ventDistanceAt(field: VentField, x: number, y: number): number {
  const d = Math.hypot(x - field.cx, y - field.cy);
  if (field.flowTiles > 0) {
    const df = Math.hypot(x - (field.cx + field.flowX), y - (field.cy + field.flowY));
    return Math.min(d, Math.max(0, df - (field.flowTiles - field.coneTiles)));
  }
  return d;
}

/** Whether a tile is part of the eruption — the ground it built or ran over. */
export function ventCoversAt(field: VentField, x: number, y: number): boolean {
  if (Math.hypot(x - field.cx, y - field.cy) <= field.coneTiles) return true;
  if (field.flowTiles <= 0) return false;
  return Math.hypot(x - (field.cx + field.flowX), y - (field.cy + field.flowY)) <= field.flowTiles;
}

/**
 * The lattice box an eruption changes something inside, halo included: a tile's
 * gradient is read two tiles out, so the box must reach as far as the reading.
 */
export function ventBounds(field: VentField): { minX: number; minY: number; maxX: number; maxY: number } {
  const halo = WORLD.FAULT_GRADIENT_HALO_TILES;
  const fx = field.cx + field.flowX;
  const fy = field.cy + field.flowY;
  const ax = field.cx - field.coneTiles;
  const ay = field.cy - field.coneTiles;
  const bx = field.cx + field.coneTiles;
  const by = field.cy + field.coneTiles;
  const cx = fx - field.flowTiles;
  const cy = fy - field.flowTiles;
  const dx = fx + field.flowTiles;
  const dy = fy + field.flowTiles;
  return {
    minX: Math.floor(Math.min(ax, cx) - halo),
    minY: Math.floor(Math.min(ay, cy) - halo),
    maxX: Math.ceil(Math.max(bx, dx) + halo),
    maxY: Math.ceil(Math.max(by, dy) + halo),
  };
}

/**
 * Who the eruption reached, and how hard.
 *
 * A vent does not aim: what breaks a body is the heat and the blast at the mouth
 * and the ground that comes down on the flank, and the injury falls with the
 * square of the distance to the ground the vent touched. Nothing here decides
 * that a body dies — it carries the wound and its own physiology plays it out.
 */
export function ventHits(field: VentField, bodies: readonly Body[]): VentHit[] {
  const reach = Math.max(1, field.coneTiles);
  const out: VentHit[] = [];
  for (const body of bodies) {
    if (body.cause) continue;
    const d = Math.hypot(body.x - field.cx, body.y - field.cy);
    if (d >= reach) continue;
    const share = (1 - d / reach) ** 2;
    out.push({
      bodyId: body.id,
      distanceTiles: round(d, 2),
      injury: round(clamp(WORLD.ERUPT_INJURY * share, 0, 1), 4),
      health: round(clamp(WORLD.ERUPT_HEALTH * share, 0, 1), 4),
    });
  }
  return out;
}

/**
 * The fronts an eruption starts: places its flows reached that can take a spark.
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
  for (let i = 0; i < WORLD.ERUPT_FIRES_MAX; i++) {
    const a = 2 * Math.PI * hash4(seed ^ 0x2c19, Math.round(shift.x) + i, Math.round(shift.y), 5);
    const d = r * (0.5 + 0.5 * hash4(seed ^ 0x2c19, Math.round(shift.x) + i, Math.round(shift.y), 6));
    const x = Math.round(shift.x + Math.cos(a) * d);
    const y = Math.round(shift.y + Math.sin(a) * d);
    if (tileAt(seed, x, y, []).water) continue;
    if (ignitionRefusal(seed, shift.tick, x, y) != null) continue;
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

/**
 * The weight the chronicle gives an eruption: a logarithm of the matter it
 * brought up, because what a person notices is the order of magnitude of a
 * mountain that was not there before.
 */
export function eruptionSeverity(liftedM3: number): number {
  const size = Math.max(1, liftedM3);
  return round(clamp(Math.log10(size) / WORLD.ERUPT_SEVERITY_LOG, 0, 1), 3);
}

/**
 * The eruption the world opens in one bucket of minutes, or `null`.
 *
 * Whether a bucket carries one is a hash. **Where** is not a uniform draw: the
 * world looks at a handful of places inside its reach and opens the vent only
 * where its own ground is volcanic rock — the ground the generator already
 * classified as such — so the answer is the planet's and not a list of places
 * somebody wrote down. A world whose reach holds no volcanic ground is a world
 * with no eruptions, and that is the truth about it.
 */
export function eruptionInBucket(
  seed: number,
  bucket: number,
  spawn: { x: number; y: number },
): Eruption | null {
  const salt = 0x6d31;
  if (hash4(seed ^ salt, bucket, 1, 0) >= WORLD.ERUPT_CHANCE) return null;
  let bestX = 0;
  let bestY = 0;
  let bestHeight = -Infinity;
  let found = false;
  for (let i = 0; i < WORLD.ERUPT_CANDIDATES; i++) {
    const a = 2 * Math.PI * hash4(seed ^ salt, bucket, 20 + i, 1);
    const d = WORLD.ERUPT_REACH_TILES * Math.sqrt(hash4(seed ^ salt, bucket, 20 + i, 2));
    const x = Math.round(spawn.x + Math.cos(a) * d);
    const y = Math.round(spawn.y + Math.sin(a) * d);
    if (tileAt(seed, x, y, []).biome !== 'volcanic') continue;
    const h = heightAt(seed, x, y);
    if (h > bestHeight) {
      bestHeight = h;
      bestX = x;
      bestY = y;
      found = true;
    }
  }
  if (!found) return null;
  const u = hash4(seed ^ salt, bucket, 3, 0);
  const lo = WORLD.ERUPT_WORLD_M3_MIN;
  const hi = WORLD.ERUPT_WORLD_M3_MAX;
  const liftedM3 = lo * (hi / lo) ** (u * u);
  return {
    x: bestX,
    y: bestY,
    liftedM3: round(liftedM3, 0),
    tick: bucket * WORLD.ERUPT_BUCKET_MINUTES,
    by: 'world',
  };
}

/** Every eruption between two minutes, in order — what a test walks a season with. */
export function eruptionsBorn(
  seed: number,
  from: number,
  to: number,
  spawn: { x: number; y: number },
): Eruption[] {
  const out: Eruption[] = [];
  const B = WORLD.ERUPT_BUCKET_MINUTES;
  const first = Math.ceil(from / B);
  const last = Math.ceil(to / B);
  for (let bucket = first; bucket < last; bucket++) {
    const at = bucket * B;
    if (at < from || at >= to) continue;
    const eruption = eruptionInBucket(seed, bucket, spawn);
    if (eruption) out.push(eruption);
  }
  return out;
}
