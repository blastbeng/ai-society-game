import { fireDistance, shiftCoversAt, type BiomeId, type Fire, type GroundShift } from '@ais/world';

/**
 * What the world has under a pointer.
 *
 * The context menu is the only place where a hand touches the world, so the
 * question "what am I pointing at?" must be answered by the world itself: a menu
 * that offered to speak with a body the map had not drawn, or to put out a fire
 * two tiles away, would be a lie about the state. The engine fills this record
 * in from the same records it draws; the functions below are pure, so a test can
 * fill it in too.
 */
export interface WorldHit {
  /** The tile the pointer is over. */
  x: number;
  y: number;
  /** Its elevation level and its height in metres — the drawn world's numbers. */
  level: number;
  height: number;
  biome: BiomeId;
  /** True where the tile is under water: no spark takes there. */
  water: boolean;
  /** The body drawn under the pointer, if any. */
  bodyId: string | null;
  /** The front whose flames are on that tile, if any. */
  fireId: string | null;
  /** The moved ground whose hole or heap reaches it, if any. */
  shiftId: string | null;
  /** The change of weather that covers it, if any. */
  forcingId: string | null;
  /** The request standing on that tile (a hand's ask, unanswered), if any. */
  orderId: string | null;
  /** Where the pointer was, in client pixels: the menu opens there. */
  clientX: number;
  clientY: number;
  /**
   * The screen box of the thing the answer is about, in client pixels — the
   * drawn body under the pointer. The menu stands beside it, never on top of
   * it: an answer that hides the person it names is an answer nobody can check.
   * Null when the question is about a tile, which has no box of its own.
   */
  avoid: { x: number; y: number; width: number; height: number } | null;
}

/**
 * How far outside its own front a fire still counts as "this fire".
 *
 * A front reaches as far as its own sectors have run; the pointer lands on a
 * *tile*, and the tile under the cursor must belong to the fire that is burning
 * in it. A little slack lets the edge tile answer.
 */
export const FIRE_HIT_REACH = 1.15;

/**
 * As much of a request for work as a hit needs to know about it: where it stands,
 * and whether the world has already answered it. A request that a heap answered
 * is history, not something a hand may take back.
 */
export interface ReachableOrder {
  id: string;
  x: number;
  y: number;
  structureId: string | null;
}

/**
 * The request still standing on this tile, if any.
 *
 * A request is written where the hand pointed, so it answers on its own tile;
 * one a heap has answered is closed and is never offered for a take-back.
 */
export function orderAt(orders: readonly ReachableOrder[] | undefined, x: number, y: number): string | null {
  for (const o of orders ?? []) {
    if (o.structureId != null) continue;
    if (Math.round(o.x) === x && Math.round(o.y) === y) return o.id;
  }
  return null;
}

/** As much of a perturbation of the air as a hit needs to know about it. */
export interface ReachableForcing {
  id: string;
  x: number;
  y: number;
  /** Tiles it reaches; `null` is the whole planet. */
  radiusTiles: number | null;
}

/**
 * The front burning on this tile, if any.
 *
 * A fire that has already gone out is not offered: its scar is a fact of the
 * world, and what grows back on it is the world's own business. Only a flame
 * still running can be put out.
 */
export function fireAt(fires: readonly Fire[] | undefined, x: number, y: number): string | null {
  let best: string | null = null;
  let bestD = Infinity;
  for (const f of fires ?? []) {
    if (f.until != null) continue;
    const d = fireDistance(f, x, y);
    if (d > FIRE_HIT_REACH || d >= bestD) continue;
    bestD = d;
    best = f.id;
  }
  return best;
}

/**
 * The moved ground whose hole or heap covers this tile, if any.
 *
 * A painted act is found by the ground it painted (`shiftCoversAt`), so the
 * whole of a stroke answers *put this ground back* and not only the tile where
 * the hand began.
 */
export function shiftAt(
  shifts: readonly GroundShift[] | undefined,
  seed: number,
  x: number,
  y: number,
): string | null {
  for (const s of shifts ?? []) {
    // A cut is the hole a heap left — not a moved ground the hand may put back.
    // The menu offers no act on it, so the pointer never names it.
    if (s.cut) continue;
    if (shiftCoversAt(seed, s, x, y)) return s.id;
  }
  return null;
}

/**
 * The change of weather that is over this tile, if any.
 *
 * A disc beats the planet: the hand that warmed one valley is the one the player
 * means when they point at that valley, even if the whole planet is under
 * something else.
 */
export function forcingAt(
  forcings: readonly ReachableForcing[] | undefined,
  x: number,
  y: number,
): string | null {
  let planet: string | null = null;
  let best: string | null = null;
  let bestD = Infinity;
  for (const f of forcings ?? []) {
    if (f.radiusTiles == null) {
      planet ??= f.id;
      continue;
    }
    const d = Math.hypot(x - f.x, y - f.y);
    if (d > f.radiusTiles || d >= bestD) continue;
    bestD = d;
    best = f.id;
  }
  return best ?? planet;
}
