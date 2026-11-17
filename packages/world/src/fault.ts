/**
 * An earthquake is a line of ground that moved, and that is all it is.
 *
 * The planet already knows how to move ground: a `GroundShift` is a record of
 * matter leaving one patch and arriving on another, and every reader of the
 * elevation field — the tiles, the water, the slope a body climbs, the air above
 * the new height, the drawing — reads it without knowing what moved it. A
 * rupture is the *other* geometry of the same fact: not a bowl that takes and a
 * heap that gives, but a **line** with one side of it gone down and the other
 * gone up by the same amount. Matter is not created anywhere; it changes sides.
 *
 * Three things follow from that, and they are the whole design:
 *
 * - **it is a line, not a circle.** The offset is a function of the *signed
 *   distance across the strike*, so two points equally far from the middle of
 *   the rupture are displaced in opposite directions, and two points on the same
 *   side are displaced alike however far apart they are along it. A bowl cannot
 *   say that, and a world that answered an earthquake with a crater would have
 *   answered a different question.
 * - **the throw tapers to nothing at the ends.** A rupture is longest at its
 *   middle and closes at its tips, so the scarp does not stop at a wall of
 *   ground one tile high where the line happens to end: the ground closes on
 *   itself over a documented share of the half-length.
 * - **it is conserved and it is local.** Across the line the two sides carry
 *   opposite offsets of `throw/2`, so the volume one loses the other gains, and
 *   the offset fades back to nothing over `fadeTiles` on each side: a fault
 *   twelve kilometres long does not tilt the whole planet.
 *
 * The world raises its own quakes where the ground is already broken — the
 * greatest local relief inside its reach — and lets the grain of that ground
 * decide the strike, because a rupture follows the contour of a range and not a
 * direction somebody picked. A hand may raise one anywhere, and it chooses only
 * the force and the length: where the line runs is still the ground's answer.
 */

import { clamp, hash4, smoothstep } from './noise';
import { WORLD } from './params';
import { heightAt } from './terrain';
import type { Body } from './body';
import type { GroundShift } from './ground';

function round(v: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

/**
 * The rupture a moved record describes: half of it, from the act's own point to
 * one end, plus the belt the offset takes to fade in across and out again.
 *
 * It lives inside the `GroundShift` and not in a list of its own on purpose: a
 * fault *is* ground that moved, and every reader of the elevation field already
 * knows how to read a record of that. Nothing in the state has a second kind of
 * ground, and a snapshot written before this file existed still reads.
 */
export interface FaultLine {
  /** Half the rupture, from its middle to one end, in tiles. The other end mirrors it. */
  dxTiles: number;
  dyTiles: number;
  /** Tiles each side of the line over which the ground is at its full offset. */
  widthTiles: number;
  /** Tiles beyond `widthTiles` over which the offset fades back to nothing. */
  fadeTiles: number;
}

/** One quake: where it broke, which way, how far and how hard. */
export interface Quake {
  /** The middle of the rupture, in tiles. */
  x: number;
  y: number;
  /** Direction of the rupture's strike, radians from +x. */
  bearing: number;
  /** Length of the rupture, tiles, tip to tip. */
  lengthTiles: number;
  /** Vertical slip across the line, metres: the throw of the scarp. */
  throwM: number;
  /** Simulated minute of the rupture. */
  tick: number;
  /** Who raised it — provenance, or `world` for the planet's own. */
  by: string;
}

/** The geometry of a rupture, derived once from a record: what every reader asks. */
export interface FaultField {
  /** The middle of the rupture, tiles. */
  cx: number;
  cy: number;
  /** Unit vector along the strike, and the one across it (the side that goes down). */
  ux: number;
  uy: number;
  nx: number;
  ny: number;
  /** Half the rupture's length, tiles. */
  halfTiles: number;
  widthTiles: number;
  fadeTiles: number;
  /** Metres the ground drops on the down side (and rises on the other). */
  throwM: number;
}

/** A body the rupture reached, and what the jolt did to it. */
export interface FaultHit {
  bodyId: string;
  /** Tiles to the nearest point of the line. */
  distanceTiles: number;
  /** What it adds to the body's own injury, 0..1. */
  injury: number;
  /** What it takes off the body's health, 0..1. */
  health: number;
}

/**
 * The belt a throw opens: the ground does not crack in a hairline, and the wider
 * the slip the wider the ground that is broken. Documented shares of the throw,
 * with a floor so the smallest quake still leaves a scarp a body can see and a
 * ceiling so the world's own clock never paints a belt a chunk wide.
 */
export function beltOf(throwM: number): { widthTiles: number; fadeTiles: number } {
  const width = clamp(
    Math.abs(throwM) * WORLD.FAULT_WIDTH_PER_M,
    WORLD.FAULT_WIDTH_MIN_TILES,
    WORLD.FAULT_WIDTH_MAX_TILES,
  );
  return { widthTiles: round(width, 2), fadeTiles: round(width * WORLD.FAULT_FADE_OF_WIDTH, 2) };
}

/** The geometry of a quake, as the ground reads it. Pure. */
export function faultOf(quake: Quake): FaultField {
  const half = Math.max(0.5, Math.abs(quake.lengthTiles) / 2);
  const ux = Math.cos(quake.bearing);
  const uy = Math.sin(quake.bearing);
  const belt = beltOf(quake.throwM);
  return {
    cx: quake.x,
    cy: quake.y,
    ux,
    uy,
    nx: -uy,
    ny: ux,
    halfTiles: half,
    widthTiles: belt.widthTiles,
    fadeTiles: belt.fadeTiles,
    throwM: Math.abs(quake.throwM),
  };
}

/**
 * A quake as the record the ground already understands.
 *
 * The record's `x, y` is the **middle** of the rupture — where a hand pointed,
 * and where the map offers to put the ground back — and its `dropM` is the
 * throw, so a reader that knows nothing about faults still reads "the ground
 * here moved by this much". `radiusTiles` and `spreadTiles` carry the belt, so a
 * surface that has never heard of a scarp still bounds it correctly.
 */
export function faultShift(quake: Quake, id: string): GroundShift {
  const f = faultOf(quake);
  return {
    id,
    x: round(f.cx, 2),
    y: round(f.cy, 2),
    radiusTiles: Math.max(1, f.widthTiles),
    dropM: round(f.throwM, 3),
    spreadTiles: Math.max(1, round(f.widthTiles + f.fadeTiles, 2)),
    tick: quake.tick,
    by: quake.by,
    fault: {
      dxTiles: round(f.ux * f.halfTiles, 2),
      dyTiles: round(f.uy * f.halfTiles, 2),
      widthTiles: f.widthTiles,
      fadeTiles: f.fadeTiles,
    },
  };
}

/** The geometry of a record that carries a rupture, or `null` for any other act. */
export function faultFieldOf(shift: GroundShift): FaultField | null {
  const line = shift.fault;
  if (!line) return null;
  const length = Math.hypot(line.dxTiles, line.dyTiles);
  if (!(length > 0)) return null;
  const ux = line.dxTiles / length;
  const uy = line.dyTiles / length;
  return {
    cx: shift.x,
    cy: shift.y,
    ux,
    uy,
    nx: -uy,
    ny: ux,
    halfTiles: length,
    widthTiles: Math.max(0, line.widthTiles),
    fadeTiles: Math.max(0, line.fadeTiles),
    throwM: Math.abs(shift.dropM),
  };
}

/** Metres the rupture offsets the ground at a tile: down on one side, up on the other. */
export function faultDeltaAt(field: FaultField, x: number, y: number): number {
  const dx = x - field.cx;
  const dy = y - field.cy;
  const along = dx * field.ux + dy * field.uy;
  const across = dx * field.nx + dy * field.ny;

  // The tips: the rupture closes over a share of its half-length, so the scarp
  // thins to nothing instead of ending in a wall of ground one tile high.
  const beyond = Math.abs(along) - field.halfTiles;
  const tipRun = Math.max(0.5, field.halfTiles * WORLD.FAULT_TIP_FADE_OF_HALF);
  if (beyond >= tipRun) return 0;
  const tip = beyond <= 0 ? 1 : 1 - smoothstep(0, 1, beyond / tipRun);

  // The belt: no offset on the line itself, full offset at `widthTiles`, and
  // nothing left of it `fadeTiles` further out. Across the line the sign turns,
  // which is what makes the two sides carry the same volume in opposite signs.
  const r = Math.abs(across);
  const core = Math.max(1e-6, field.widthTiles * WORLD.FAULT_CORE_OF_WIDTH);
  let gate: number;
  if (r <= core) {
    gate = smoothstep(0, 1, r / core);
  } else if (r <= field.widthTiles) {
    gate = 1;
  } else {
    const fade = Math.max(1e-6, field.fadeTiles);
    if (r >= field.widthTiles + fade) return 0;
    gate = 1 - smoothstep(0, 1, (r - field.widthTiles) / fade);
  }
  if (gate <= 0) return 0;
  return -Math.sign(across) * (field.throwM / 2) * tip * gate;
}

/** Tiles from a point to the nearest point of the rupture: zero on the line. */
export function faultDistanceAt(field: FaultField, x: number, y: number): number {
  const dx = x - field.cx;
  const dy = y - field.cy;
  const along = clamp(dx * field.ux + dy * field.uy, -field.halfTiles, field.halfTiles);
  return Math.hypot(dx - field.ux * along, dy - field.uy * along);
}

/** Whether a tile is part of the rupture's belt — the ground the act moved. */
export function faultCoversAt(field: FaultField, x: number, y: number): boolean {
  return faultDistanceAt(field, x, y) <= field.widthTiles + field.fadeTiles;
}

/**
 * The lattice box a rupture changes something inside, halo included: a tile's
 * gradient is read two tiles out, so the box must reach as far as the reading.
 */
export function faultBounds(field: FaultField): { minX: number; minY: number; maxX: number; maxY: number } {
  const reach = field.widthTiles + field.fadeTiles + WORLD.FAULT_GRADIENT_HALO_TILES;
  const ax = field.cx - field.ux * field.halfTiles;
  const ay = field.cy - field.uy * field.halfTiles;
  const bx = field.cx + field.ux * field.halfTiles;
  const by = field.cy + field.uy * field.halfTiles;
  return {
    minX: Math.floor(Math.min(ax, bx) - reach),
    minY: Math.floor(Math.min(ay, by) - reach),
    maxX: Math.ceil(Math.max(ax, bx) + reach),
    maxY: Math.ceil(Math.max(ay, by) + reach),
  };
}

/**
 * Who the jolt reached, and how hard.
 *
 * A rupture in open ground does not kill: it takes the feet away and it throws a
 * body down. The injury falls with the square of the distance to the line, like
 * a blast's does from its centre, and nothing here decides that a body dies —
 * its own physiology does, on the ticks that follow.
 */
export function faultHits(field: FaultField, bodies: readonly Body[]): FaultHit[] {
  const reach = Math.max(1, field.widthTiles + field.fadeTiles);
  const out: FaultHit[] = [];
  for (const body of bodies) {
    if (body.cause) continue;
    const d = faultDistanceAt(field, body.x, body.y);
    if (d >= reach) continue;
    const share = (1 - d / reach) ** 2;
    out.push({
      bodyId: body.id,
      distanceTiles: round(d, 2),
      injury: round(clamp(WORLD.FAULT_INJURY * share, 0, 1), 4),
      health: round(clamp(WORLD.FAULT_HEALTH * share, 0, 1), 4),
    });
  }
  return out;
}

/**
 * The direction a rupture runs in this ground: along its contour, never up its
 * slope. A range breaks along its grain, and the grain is the direction in which
 * the ground does not change — perpendicular to the gradient, read over a
 * documented reach. On ground with no gradient at all the answer is the strike
 * of the seed's own choice, so a plain can still break.
 */
export function strikeAt(seed: number, x: number, y: number): number {
  const e = WORLD.FAULT_STRIKE_READ_TILES;
  const gx = heightAt(seed, x + e, y) - heightAt(seed, x - e, y);
  const gy = heightAt(seed, x, y + e) - heightAt(seed, x, y - e);
  const flat = Math.hypot(gx, gy) < WORLD.FAULT_FLAT_GRADIENT;
  if (flat) {
    // No slope to follow: the seed decides, and twice the same seed decides alike.
    return 2 * Math.PI * hash4(seed ^ 0x4a17, Math.round(x), Math.round(y), 7);
  }
  return Math.atan2(gx, -gy);
}

/** How broken the ground is at a point: the greatest rise or fall around it, metres. */
export function reliefAt(seed: number, x: number, y: number): number {
  const e = WORLD.FAULT_RELIEF_READ_TILES;
  const here = heightAt(seed, x, y);
  let worst = 0;
  for (let i = 0; i < WORLD.FAULT_RELIEF_READ_DIRECTIONS; i++) {
    const a = (i / WORLD.FAULT_RELIEF_READ_DIRECTIONS) * Math.PI * 2;
    const h = heightAt(seed, x + Math.cos(a) * e, y + Math.sin(a) * e);
    worst = Math.max(worst, Math.abs(h - here));
  }
  return worst;
}

/**
 * The quake the world raises in one bucket of minutes, or `null`.
 *
 * Whether a bucket carries a rupture is one hash. Where it breaks is not a
 * uniform draw: the world looks at a handful of places inside its reach and
 * breaks the **most broken** one, and ground whose relief is under
 * `FAULT_MIN_RELIEF_M` does not break at all — a plain stays quiet while a range
 * keeps its earthquakes. The throw is drawn from a heavy tail, so most are felt
 * and a few are remembered, and the rupture's length follows the throw.
 */
export function quakeInBucket(
  seed: number,
  bucket: number,
  spawn: { x: number; y: number },
): Quake | null {
  const salt = 0x7a2c;
  if (hash4(seed ^ salt, bucket, 1, 0) >= WORLD.FAULT_CHANCE) return null;
  let bestX = 0;
  let bestY = 0;
  let bestRelief = 0;
  for (let i = 0; i < WORLD.FAULT_CANDIDATES; i++) {
    const a = 2 * Math.PI * hash4(seed ^ salt, bucket, 10 + i, 1);
    const d = WORLD.FAULT_REACH_TILES * Math.sqrt(hash4(seed ^ salt, bucket, 10 + i, 2));
    const x = Math.round(spawn.x + Math.cos(a) * d);
    const y = Math.round(spawn.y + Math.sin(a) * d);
    const relief = reliefAt(seed, x, y);
    if (relief > bestRelief) {
      bestRelief = relief;
      bestX = x;
      bestY = y;
    }
  }
  if (bestRelief < WORLD.FAULT_MIN_RELIEF_M) return null;

  const u = hash4(seed ^ salt, bucket, 3, 0);
  const lo = WORLD.FAULT_WORLD_THROW_MIN_M;
  const hi = WORLD.FAULT_WORLD_THROW_MAX_M;
  const throwM = lo * (hi / lo) ** (u * u);
  const spread = 0.75 + 0.5 * hash4(seed ^ salt, bucket, 4, 0);
  const lengthTiles = clamp(
    throwM * WORLD.FAULT_LENGTH_PER_THROW * spread,
    WORLD.FAULT_LENGTH_MIN_TILES,
    WORLD.FAULT_LENGTH_MAX_TILES,
  );
  return {
    x: bestX,
    y: bestY,
    bearing: strikeAt(seed, bestX, bestY),
    lengthTiles: round(lengthTiles, 1),
    throwM: round(throwM, 2),
    tick: bucket * WORLD.FAULT_BUCKET_MINUTES,
    by: 'world',
  };
}

/** Every quake between two minutes, in order — what a test or a replay walks a season with. */
export function quakesBorn(
  seed: number,
  from: number,
  to: number,
  spawn: { x: number; y: number },
): Quake[] {
  const out: Quake[] = [];
  const B = WORLD.FAULT_BUCKET_MINUTES;
  const first = Math.ceil(from / B);
  const last = Math.ceil(to / B);
  for (let bucket = first; bucket < last; bucket++) {
    const at = bucket * B;
    if (at < from || at >= to) continue;
    const quake = quakeInBucket(seed, bucket, spawn);
    if (quake) out.push(quake);
  }
  return out;
}

/**
 * The weight the chronicle gives a rupture: a logarithm of what it displaced —
 * the throw times the length — because what a person remembers is the order of
 * magnitude of the ground's movement and not the metre.
 */
export function faultSeverity(throwM: number, lengthTiles: number): number {
  const size = Math.max(0.01, Math.abs(throwM) * Math.max(1, lengthTiles));
  return round(clamp(Math.log10(size) / WORLD.FAULT_SEVERITY_LOG, 0, 1), 3);
}
