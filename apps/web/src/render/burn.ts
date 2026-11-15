/**
 * When the burnt ground has to be painted again.
 *
 * The scar is a layer of per-tile polygons rebuilt from the fire records, so it
 * is repainted on the simulated minute (a front moves at metres a minute and a
 * scar grows back over weeks), when a fire arrives, and when the camera has
 * moved far enough that the layer no longer covers the screen. Panning is
 * throttled: rebuilding the geometry of a whole scar on every frame is how a
 * map drops frames.
 *
 * The reason this is a function with a test instead of four lines in the frame
 * loop: the first version marked an unfinished paint with `NaN` and asked
 * `Math.abs(minute - NaN) >= 1`, which is `NaN >= 1`, which is **false**. A fire
 * lit in front of the camera was therefore never painted at all. A comparison
 * that is silently false is exactly the kind of defect a screenshot catches and
 * a unit test keeps caught.
 */
export interface BurnPaintState {
  /** How many fires the world has. Zero means there is nothing to paint. */
  fires: number;
  /** A fire arrived or went since the last paint. */
  dirty: boolean;
  /** The simulated minute the layer was painted at, `NaN` if never. */
  paintedMinute: number;
  /** The simulated minute now. */
  minute: number;
  /** The camera has moved (or the zoom changed) beyond the layer's reach. */
  camMoved: boolean;
  /** Real milliseconds since the last paint. */
  sincePaintMs: number;
}

/** Real milliseconds between two repaints caused by the camera alone. */
export const BURN_REPAINT_MS = 250;

export function burnPaintDue(s: BurnPaintState): boolean {
  if (s.fires <= 0) return false;
  if (s.dirty) return true;
  if (Math.abs(s.minute - s.paintedMinute) >= 1) return true;
  return s.camMoved && s.sincePaintMs > BURN_REPAINT_MS;
}

/** Whether a world with no fires must clear a layer that still shows a scar. */
export function burnClearDue(fires: number, dirty: boolean, paintedMinute: number): boolean {
  if (fires > 0) return false;
  return dirty || !Number.isNaN(paintedMinute);
}
