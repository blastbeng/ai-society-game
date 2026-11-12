/**
 * The follow camera's pursuit, as a pure function so it can be tested without a
 * renderer.
 *
 * The camera closes a fraction of the remaining distance every frame — but the
 * fraction is a *time constant*, not a per-frame constant. A per-frame step is a
 * different camera on every machine: at 60 fps it lands in half a second, at
 * 5 fps it crawls for three seconds and the body walks out of the frame. This
 * file is the one place that decides how the camera chases a body; the engine
 * calls it once per tick with the tick's own delta.
 */

/** A body in tile space: the camera holds this point. */
export interface FollowTarget {
  x: number;
  y: number;
}

/** Where the camera should be after this step. */
export interface FollowStep {
  x: number;
  y: number;
}

/**
 * The dead zone, in tiles. Below it the camera does not move at all, so the
 * frame does not twitch with a body that shuffles in place.
 */
export const FOLLOW_DEAD_ZONE = 0.7;

/**
 * Time constant of the pursuit, in milliseconds: the camera closes ~63 % of the
 * remaining distance every `FOLLOW_TAU_MS`. Short enough to feel locked to the
 * body, long enough that a step is a glide and not a jump.
 */
export const FOLLOW_TAU_MS = 120;

/**
 * One step of the pursuit. Returns `null` when the camera is already inside the
 * dead zone and should not move at all.
 */
export function followStep(
  camX: number,
  camY: number,
  target: FollowTarget,
  dtMs: number,
): FollowStep | null {
  if (!(dtMs > 0)) return null;
  const dx = target.x - camX;
  const dy = target.y - camY;
  const gap = Math.hypot(dx, dy);
  if (gap < FOLLOW_DEAD_ZONE) return null;
  // Exponential decay in continuous time: the same camera at 5 fps and at 144.
  const k = 1 - Math.exp(-dtMs / FOLLOW_TAU_MS);
  return { x: camX + dx * k, y: camY + dy * k };
}
