/**
 * A front is a perturbation of the air that travels.
 *
 * A hand from outside the world can already push a field of the air at a place:
 * that is a `ClimateForcing`, a perturbation that stands still and fades. A
 * *storm* is the same mechanism with the one property it was missing — its
 * centre moves with the air — so wind, rain, cold and the fire that reads them
 * arrive, pass over a stretch of ground and leave. Nothing in this module names
 * a weather: it builds records, and `weatherAt` derives the sky from them
 * exactly as it does from an unperturbed planet.
 *
 * Two rules it keeps:
 *
 * - **the world raises its own.** `stormsBorn` is a pure function of the seed
 *   and the minute, so a storm is not a wall-clock accident and a replay meets
 *   the same weather. It is gated on the air itself (`instability`): air that
 *   could not carry a storm cannot be given one, which is the same rule the
 *   unperturbed planet follows and the reason there is no table of disasters.
 * - **no cap on the weather.** There is no `STORM_ACTIVE_MAX`: how many fronts a
 *   world has at once is whatever the mechanism produces, and the budget of the
 *   engine (`LLM_BUDGET_PER_MINUTE`) has nothing to say about the sky.
 */

import { WORLD } from './params';
import { clamp, hash4 } from './noise';
import { weatherAt, type ClimateForcing } from './weather';

function round(v: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

/**
 * One storm: a place, an hour, a strength, and the way it goes.
 *
 * It is not state of its own — the records it becomes are (`ClimateForcing`
 * with a `system` id) — so a snapshot keeps it, the digest covers it and a
 * reload continues the same weather. This type is the *specification* of the
 * records, which is what an act and a birth both produce.
 */
export interface Storm {
  /** The system's id: every field record it becomes carries it. */
  id: string;
  /** Where its centre was when it began, and when it begins and ends. */
  x: number;
  y: number;
  from: number;
  until: number;
  /** Tiles it reaches from its centre. */
  radiusTiles: number;
  /** 0..1 of the mechanism's ceiling: wind, rain, damp and cold all scale with it. */
  strength: number;
  /** Tiles per simulated hour the centre travels, and the way it goes (radians, toward). */
  driftTilesPerHour: number;
  bearing: number;
  /** Who raised it: a name from outside the world, or `world` for its own. */
  by: string;
}

/** Where the centre of a storm stands at one simulated minute. */
export function stormCentreAt(storm: Storm, totalMinutes: number): { x: number; y: number } {
  const hours = Math.max(0, totalMinutes - storm.from) / 60;
  const d = storm.driftTilesPerHour * hours;
  return { x: storm.x + Math.cos(storm.bearing) * d, y: storm.y + Math.sin(storm.bearing) * d };
}

/**
 * The records a storm becomes: four fields of the same air, drifting together.
 *
 * They are four and not one because that is what a storm *is* — air that is
 * moving, wetter, colder and falling out — and each field is already read
 * separately by the body, the fire, the soil and the sky. They share one id and
 * one drift, so they cannot come apart.
 */
export function stormForcings(storm: Storm): ClimateForcing[] {
  const s = clamp(storm.strength, 0, 1);
  const vx = round(Math.cos(storm.bearing) * storm.driftTilesPerHour, 3);
  const vy = round(Math.sin(storm.bearing) * storm.driftTilesPerHour, 3);
  const base = {
    x: Math.round(storm.x),
    y: Math.round(storm.y),
    radiusTiles: Math.max(1, Math.round(storm.radiusTiles)),
    from: storm.from,
    until: storm.until,
    vx,
    vy,
    system: storm.id,
    by: storm.by,
  };
  return [
    { ...base, id: `${storm.id}-wind`, field: 'wind', delta: round(s * WORLD.STORM_WIND_MPS, 2) },
    { ...base, id: `${storm.id}-rain`, field: 'precipitation', delta: round(s * WORLD.STORM_PRECIP_MM_H, 2) },
    { ...base, id: `${storm.id}-air`, field: 'humidity', delta: round(s * WORLD.STORM_HUMIDITY, 3) },
    // A storm is cloud: it takes the sun off the ground it passes over.
    { ...base, id: `${storm.id}-cold`, field: 'temperature', delta: -round(s * WORLD.STORM_COOL_K, 2) },
  ];
}

/**
 * The storm the world raises in one bucket of simulated minutes, or `null`.
 *
 * A bucket that is not going to carry a storm is decided by one hash, so the
 * cost of the mechanism is a hash per hour of weather and nothing else. The
 * place is drawn inside `STORM_REACH_TILES` of the region the world is lived
 * in — a front far from anybody changes nothing that anybody can see — and the
 * birth happens only if the air there already carries instability: the gate is
 * the weather's own number, never a name.
 */
export function stormInBucket(seed: number, bucket: number, spawn: { x: number; y: number }): Storm | null {
  const salt = 0x57a1;
  if (hash4(seed ^ salt, bucket, 1, 0) >= WORLD.STORM_CHANCE) return null;
  const born = bucket * WORLD.STORM_BUCKET_MINUTES;
  const angle = 2 * Math.PI * hash4(seed ^ salt, bucket, 2, 0);
  // Square-root of the draw: a uniform place in a disc, not a crowd at the middle.
  const d = WORLD.STORM_REACH_TILES * Math.sqrt(hash4(seed ^ salt, bucket, 3, 0));
  const x = Math.round(spawn.x + Math.cos(angle) * d);
  const y = Math.round(spawn.y + Math.sin(angle) * d);

  const air = weatherAt(seed, born, x, y);
  if (air.instability < WORLD.STORM_BIRTH_INSTABILITY) return null;

  const strength = clamp(WORLD.STORM_STRENGTH_MIN + (1 - WORLD.STORM_STRENGTH_MIN) * air.instability, 0, 1);
  // It goes where the air aloft already goes: the wind's own direction, and a
  // pace that grows with it. The map is a fragment of the planet, so the pace
  // is the map's (`STORM_DRIFT_TILES_PER_MPS_H`), not the atmosphere's.
  // The flow aloft steers it: the wind of the place, but never a dead calm —
  // a front is carried even when the surface air has stopped moving.
  const aloft = Math.max(WORLD.STORM_DRIFT_FLOOR_TILES_H, air.windSpeed * WORLD.STORM_DRIFT_TILES_PER_MPS_H);
  const drift = Math.min(WORLD.STORM_DRIFT_MAX_TILES_H, aloft);
  return {
    id: `storm-${seed.toString(36)}-${bucket}`,
    x,
    y,
    from: born,
    until: born + WORLD.STORM_MINUTES,
    radiusTiles: WORLD.STORM_RADIUS_TILES * (0.75 + 0.5 * hash4(seed ^ salt, bucket, 4, 0)),
    strength: round(strength, 3),
    driftTilesPerHour: round(drift, 2),
    bearing: air.windDir + Math.PI,
    by: 'world',
  };
}

/**
 * Every storm the world raises between two minutes, in order.
 *
 * The range is what a test or a replay needs to walk a season; the tick asks
 * for one bucket (`stormInBucket`) on the minute it crosses into it.
 */
export function stormsBorn(
  seed: number,
  from: number,
  to: number,
  spawn: { x: number; y: number },
): Storm[] {
  const out: Storm[] = [];
  const B = WORLD.STORM_BUCKET_MINUTES;
  const first = Math.ceil(from / B);
  const last = Math.ceil(to / B);
  for (let bucket = first; bucket < last; bucket++) {
    const born = bucket * B;
    if (born < from || born >= to) continue;
    const storm = stormInBucket(seed, bucket, spawn);
    if (storm) out.push(storm);
  }
  return out;
}
