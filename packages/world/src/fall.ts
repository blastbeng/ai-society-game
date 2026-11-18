/**
 * A fall from the sky is matter, and the world already has matter.
 *
 * A meteorite is not a new kind of thing in this engine: it is a *composition of
 * primitives the world already has*. It moves ground (a `GroundShift`: a bowl
 * where the matter left, the same matter laid downhill as the ejecta), it sets
 * ground alight where it is hot and there is fuel to take it (a `Fire`, whose
 * spread is still the air's and the ground's business), and it hurts the bodies
 * it reaches (their own `injury` and `health`, which the physiology then plays
 * out). Nothing here names a catastrophe and nothing here writes a script: one
 * number — the energy it brought — decides a crater, a blast and an ignition
 * radius through documented laws, and the world derives the rest.
 *
 * Two consequences worth stating, because they are what make this physical and
 * not decorative:
 *
 * - **the crater follows the empirical law.** A crater's size grows with the
 *   cube root of the energy, so doubling the energy is not doubling the damage:
 *   it is 26 % more diameter. The constants are the map's (tiles), the law is
 *   the world's.
 * - **the world strikes its own ground, rarely, and small.** `fallsBorn` is a
 *   pure function of the seed and the minute; the world's own falls are drawn
 *   from a heavy-tailed law (most are little, a few are not) and are bounded in
 *   energy so that a tick never computes a crater a hundred tiles wide. A hand
 *   may call a bigger one, because a hand acts outside the tick.
 */

import { FIRE, WORLD } from './params';
import { clamp, hash4 } from './noise';
import { headOf, ignitionRefusal } from './fire';
import { tileAt } from './chunk';
import type { Fire } from './fire';
import type { GroundShift } from './ground';
import type { Body } from './body';

function round(v: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

/**
 * One impact: where it struck, when, and what it brought.
 *
 * The geometry is derived from `energyT` and kept in the record so that a
 * reader never has to re-derive it (and so that a test can hold the two
 * against each other). The record itself is not state of its own: what it
 * leaves behind are a `GroundShift`, some `Fire`s and the injuries the bodies
 * carry, which are all state already.
 */
export interface Fall {
  /** Tonnes of TNT equivalent it is worth: the one number everything derives from. */
  energyT: number;
  x: number;
  y: number;
  /** Simulated minute of the impact. */
  tick: number;
  /** Who called it — provenance, or `world` for the planet's own. */
  by: string;
}

/** The crater, the blast and the ring of ignition a fall of this energy leaves. */
export interface Crater {
  /** Tiles from the centre to the rim of the bowl. */
  radiusTiles: number;
  /** Metres the ground at the centre went down. */
  depthM: number;
  /** Tiles the displaced ground is laid over, downhill. */
  spreadTiles: number;
  /** Tiles within which a body is hurt by the blast. */
  blastRadiusTiles: number;
  /** Tiles within which the impact can set the ground alight. */
  fireRadiusTiles: number;
}

/**
 * The geometry of an impact.
 *
 * Crater radius grows with the cube root of the energy (the empirical scaling of
 * impact craters); depth, the ejecta field, the blast and the ignition ring are
 * each a documented share of that radius. Every constant is in `FALL`.
 */
export function craterOf(energyT: number): Crater {
  const e = Math.max(WORLD.FALL_ENERGY_FLOOR_T, energyT);
  const radiusTiles = WORLD.FALL_RADIUS_TILES_PER_CBRT_T * Math.cbrt(e);
  return {
    radiusTiles,
    depthM: WORLD.FALL_DEPTH_OF_RADIUS * radiusTiles * WORLD.TILE_METRES,
    spreadTiles: WORLD.FALL_SPREAD_OF_RADIUS * radiusTiles,
    blastRadiusTiles: WORLD.FALL_BLAST_OF_RADIUS * radiusTiles,
    fireRadiusTiles: WORLD.FALL_FIRE_OF_RADIUS * radiusTiles,
  };
}

/**
 * The bowl a fall leaves, as the record the ground already understands.
 *
 * It is a `GroundShift` with no painted cells — the circle the older tool made —
 * because an impact is not painted by anybody: the matter leaves the centre at
 * its own depth and the ground's own downhill decides where the ejecta rests.
 * The id is supplied by the caller, who owns the sequence of the world's records.
 */
export function fallShift(fall: Fall, id: string): GroundShift {
  const c = craterOf(fall.energyT);
  return {
    id,
    x: Math.round(fall.x),
    y: Math.round(fall.y),
    radiusTiles: Math.max(1, Math.round(c.radiusTiles)),
    dropM: round(c.depthM, 2),
    spreadTiles: Math.max(1, Math.round(c.spreadTiles)),
    tick: fall.tick,
    by: fall.by,
  };
}

/**
 * The fronts a fall starts: a few points inside its ignition ring that can
 * actually take a spark.
 *
 * Which tiles are chosen is a hash of the place and the minute, not a random
 * number, so a replay lights the same ground; whether they *burn* is the same
 * question the world asks of a hand's spark (`ignitionRefusal`: water, no fuel,
 * rain, damp air), and a ring of wet meadow simply lights nothing. The fire's
 * own heading is the wind the place has, read where it starts.
 */
export function fallFires(seed: number, fall: Fall, firstSeq: number): Fire[] {
  const c = craterOf(fall.energyT);
  const r = Math.max(1, c.fireRadiusTiles);
  const out: Fire[] = [];
  // One impact lights one ground once. The ring a small fall throws its burning
  // matter over is two or three tiles across, so three of the six sparks land
  // on the tile the first one took: the same fire, three times in the state,
  // burning the same ground three times over.
  const lit = new Set<string>();
  for (let i = 0; i < WORLD.FALL_FIRES_MAX; i++) {
    // A ring at 0.6 … 1.0 of the ignition radius: the fire starts where the
    // impact threw burning matter, not at the bottom of the bowl.
    const a = 2 * Math.PI * hash4(seed ^ 0x1d07, fall.x + i, fall.y, 2);
    const d = r * (0.6 + 0.4 * hash4(seed ^ 0x1d07, fall.x + i, fall.y, 3));
    const x = Math.round(fall.x + Math.cos(a) * d);
    const y = Math.round(fall.y + Math.sin(a) * d);
    if (tileAt(seed, x, y).water) continue;
    if (ignitionRefusal(seed, fall.tick, x, y) != null) continue;
    if (lit.has(`${x},${y}`)) continue;
    lit.add(`${x},${y}`);
    const head = headOf(seed, fall.tick, x, y);
    out.push({
      id: `fire-${firstSeq + out.length}`,
      x, y, tick: fall.tick,
      dx: head.dx, dy: head.dy, windSpeed: head.windSpeed,
      // A front of no reach yet: every sector starts at `SPARK_TILES`, exactly
      // as a hand's spark does, and grows only over ground that carries a flame.
      radii: new Array(FIRE.SECTORS).fill(FIRE.SPARK_TILES) as number[],
      until: null,
      by: fall.by,
    });
  }
  return out;
}

/**
 * The weight the chronicle gives an impact: 0 for dust, 1 for a scar a region
 * remembers. It is a logarithm of the energy, because what a person notices is
 * the order of magnitude and not the tonne.
 */
export function fallSeverity(energyT: number): number {
  return round(clamp(Math.log10(Math.max(1, energyT) + 1) / 6, 0, 1), 3);
}

/** A body the blast reached, and what it did to it. */
export interface BlastHit {
  bodyId: string;
  /** Tiles from the impact. */
  distanceTiles: number;
  /** What it adds to the body's own injury, 0..1. */
  injury: number;
  /** What it takes off the body's health, 0..1. */
  health: number;
}

/**
 * Who the blast reached, and how hard.
 *
 * The injury falls with the square of the distance from the impact: a body at
 * the rim of the blast is bruised, a body at the centre is destroyed. Nothing
 * here decides that a body dies — the blast adds injury and takes health, and
 * the physiology of the next ticks does the rest, which is why a body can
 * survive a wound that another does not.
 */
export function blastHits(fall: Fall, bodies: readonly Body[]): BlastHit[] {
  const c = craterOf(fall.energyT);
  const r = Math.max(1, c.blastRadiusTiles);
  const out: BlastHit[] = [];
  for (const body of bodies) {
    if (body.cause) continue;
    const d = Math.hypot(body.x - fall.x, body.y - fall.y);
    if (d >= r) continue;
    const share = (1 - d / r) ** 2;
    out.push({
      bodyId: body.id,
      distanceTiles: round(d, 2),
      injury: round(clamp(WORLD.FALL_BLAST_INJURY * share, 0, 1), 4),
      health: round(clamp(WORLD.FALL_BLAST_HEALTH * share, 0, 1), 4),
    });
  }
  return out;
}

/**
 * Where the world strikes its own ground in one bucket of minutes, or `null`.
 *
 * One hash decides whether the bucket carries a fall; the place is drawn inside
 * the reach of the region the world is lived in; the energy is drawn from a
 * heavy-tailed law — `min × (max/min)^u²` — so most falls are little and the
 * big ones are as rare as they are in the sky. A bucket that carries a fall
 * carries it at its own minute, so the same seed strikes the same ground at the
 * same minute on a replay.
 */
export function fallInBucket(seed: number, bucket: number, spawn: { x: number; y: number }): Fall | null {
  const salt = 0x3f11;
  if (hash4(seed ^ salt, bucket, 1, 0) >= WORLD.FALL_CHANCE) return null;
  const tick = bucket * WORLD.FALL_BUCKET_MINUTES;
  const a = 2 * Math.PI * hash4(seed ^ salt, bucket, 2, 0);
  const d = WORLD.FALL_REACH_TILES * Math.sqrt(hash4(seed ^ salt, bucket, 3, 0));
  const u = hash4(seed ^ salt, bucket, 4, 0);
  const lo = WORLD.FALL_WORLD_ENERGY_MIN_T;
  const hi = WORLD.FALL_WORLD_ENERGY_MAX_T;
  const energyT = lo * (hi / lo) ** (u * u);
  return {
    x: Math.round(spawn.x + Math.cos(a) * d),
    y: Math.round(spawn.y + Math.sin(a) * d),
    tick,
    energyT: round(energyT, 1),
    by: 'world',
  };
}

/**
 * Every fall the world calls down between two minutes, in order — what a test or
 * a replay walks a season with; the tick asks for one bucket.
 */
export function fallsBorn(
  seed: number,
  from: number,
  to: number,
  spawn: { x: number; y: number },
): Fall[] {
  const out: Fall[] = [];
  const B = WORLD.FALL_BUCKET_MINUTES;
  const first = Math.ceil(from / B);
  const last = Math.ceil(to / B);
  for (let bucket = first; bucket < last; bucket++) {
    const at = bucket * B;
    if (at < from || at >= to) continue;
    const fall = fallInBucket(seed, bucket, spawn);
    if (fall) out.push(fall);
  }
  return out;
}
