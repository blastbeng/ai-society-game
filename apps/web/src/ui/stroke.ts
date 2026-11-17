import type { PaintStroke } from '../render/world';

/**
 * What the hand has drawn on the ground.
 *
 * A stroke is the *samples* of the hand's path, in order, flat `[x, y, …]`. The
 * tiles between two samples are filled by `strokeTiles` when the footprint is
 * derived, so a pointer that moved faster than the frame rate leaves no gap —
 * that is why the samples are kept and the tiles are not.
 *
 * Three rules, and each of them is a defect that was not there:
 *
 * - a `start` begins a new stroke (the previous one is the hand's last gesture,
 *   not part of this one);
 * - a sample that is the tile already at the end of the stroke is not a sample
 *   (a held pointer reports the same tile hundreds of times, and a stroke of a
 *   thousand copies of one tile is not a longer stroke);
 * - nothing else is dropped. The ceiling on a stroke is the *server's*
 *   (`PLAYER.BRUSH_STROKE_MAX_TILES`) and it is a refusal with a reason, never a
 *   silent cut in the hand.
 */
export function appendStrokeSample(prev: number[] | null, sample: PaintStroke): number[] {
  if (sample.phase === 'start' || !prev) return [sample.x, sample.y];
  const n = prev.length;
  if (n >= 2 && prev[n - 2] === sample.x && prev[n - 1] === sample.y) return prev;
  return [...prev, sample.x, sample.y];
}
