/**
 * When the burnt ground has to be swept again.
 *
 * The scar is *geometry* — one polygon per burnt tile — and it is now kept per
 * chunk (see `WorldEngine.paintScarChunk`): a chunk is rebuilt only when the
 * fires over it changed by a tile or the ash grew back by a visible step. So a
 * sweep is cheap and this module no longer decides *how much* of the screen is
 * repainted; it decides only when it is worth looking.
 *
 * Three things make a sweep due:
 *
 * - a fire arrived, moved a tile or went out (`dirty`, raised by `setFires`,
 *   which compares the records by content);
 * - the last sweep ran out of its frame budget, so a chunk is still waiting
 *   (`pending`);
 * - a quarter of a second has passed, because the ash is a function of the
 *   simulated minute and no message is sent when a minute goes by.
 *
 * The camera is deliberately **not** in this state any more. A scar used to be
 * one geometry for the whole screen, so a pan left it cut off at the edge of
 * where it had been and forced a rebuild of every tile of every scar while the
 * hand was still moving. With the scar cut into chunks there is nothing to
 * rebuild when the camera moves: the chunk that comes in paints itself once.
 *
 * The reason this is a function with a test instead of a few lines in the frame
 * loop: the first version marked an unfinished paint with `NaN` and asked
 * `Math.abs(minute - NaN) >= 1`, which is `NaN >= 1`, which is **false**. A fire
 * lit in front of the camera was therefore never painted at all. A comparison
 * that is silently false is exactly the kind of defect a screenshot catches and
 * a unit test keeps caught — and it is why "waiting for the budget" is a
 * boolean here and not a sentinel.
 */
export interface BurnPaintState {
  /** How many fires the world has. */
  fires: number;
  /** How many chunks carry a scar right now, painted or waiting. */
  scars: number;
  /** A fire arrived, moved, or went out since the last sweep. */
  dirty: boolean;
  /** The last sweep hit its frame budget: a chunk is still waiting. */
  pending: boolean;
  /** Real milliseconds since the last sweep. */
  sincePaintMs: number;
}

/** Real milliseconds between two sweeps caused by the clock alone. */
export const BURN_REPAINT_MS = 250;

/**
 * How many chunks of scar one frame may rebuild.
 *
 * A chunk of scar is ~256 polygons and costs a couple of milliseconds; three of
 * them is a frame's worth of work on a weak host and still fills a screen of
 * fresh scars in a handful of frames. The rest wait for the next frame
 * (`pending`), which is what keeps a zoom-out from freezing the map.
 */
export const SCAR_CHUNKS_PER_FRAME = 3;

/** Real milliseconds between two redraws of the flames. */
export const FLAME_REPAINT_MS = 120;

export function burnPaintDue(s: BurnPaintState): boolean {
  if (s.fires <= 0 && s.scars <= 0) return false;
  if (s.dirty) return true;
  if (s.pending) return true;
  return s.sincePaintMs >= BURN_REPAINT_MS;
}
