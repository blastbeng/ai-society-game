import { lossAt, type PickMark } from '@ais/world';

/**
 * When the eaten ground has to be painted again.
 *
 * The layer is the *same* marks the body layer senses (`@ais/world`'s `lossAt`),
 * drawn as a thin of the ground cover and a wash of bare earth on the tiles the
 * band has been living on. It is rebuilt on the simulated minute (a patch takes
 * weeks to grow back, so a minute is more than enough), when a mark arrives or is
 * swept, and when the camera walks off the ground the layer covers — throttled,
 * because rebuilding the geometry of every mark on every frame is how a map drops
 * frames.
 *
 * The reason this is a function with a test instead of four lines in the frame
 * loop is the defect `burn.ts` records: an unfinished paint written as `NaN` made
 * `Math.abs(minute - NaN) >= 1` false, and a layer that was never painted at all.
 */
export interface PickPaintState {
  /** How many live marks the world has. Zero means there is nothing to paint. */
  marks: number;
  /** A mark arrived, was taken again or was swept since the last paint. */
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
export const PICK_REPAINT_MS = 250;

export function pickPaintDue(s: PickPaintState): boolean {
  if (s.marks <= 0) return false;
  if (s.dirty) return true;
  if (Math.abs(s.minute - s.paintedMinute) >= 1) return true;
  return s.camMoved && s.sincePaintMs > PICK_REPAINT_MS;
}

/** Whether a world with no marks must clear a layer that still shows a patch. */
export function pickClearDue(marks: number, dirty: boolean, paintedMinute: number): boolean {
  if (marks > 0) return false;
  return dirty || !Number.isNaN(paintedMinute);
}

/**
 * How bare the ground of a tile is drawn: the body's own loss, taken to the
 * weight of a *wash* rather than of a scar. Ground a band has walked and eaten
 * over is thinner and yellower for a while; it is never the black of a fire, and
 * a patch that is a month old is not a hole in the meadow.
 */
export function groundWash(loss: number): number {
  if (loss <= 0) return 0;
  return Math.min(0.55, loss * 0.55);
}

/**
 * Below this fraction of missing ground cover nothing is drawn: the same
 * threshold the burnt ground is drawn with (`burntAt` in the frame loop), so a
 * meadow and a scar fade out of the screen on the same terms.
 */
export const PICK_VISIBLE = 0.02;

/** The marks a repaint actually has to visit: the ones with something to show. */
export function visibleMarks(marks: readonly PickMark[] | undefined, tick: number): PickMark[] {
  if (!marks) return [];
  const out: PickMark[] = [];
  for (const m of marks) if (lossAt(m, tick) > PICK_VISIBLE) out.push(m);
  return out;
}
