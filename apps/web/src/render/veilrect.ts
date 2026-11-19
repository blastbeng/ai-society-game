/**
 * Where the veils of the hour go, in the ground's own units.
 *
 * The night, the storm and the air's blue are painted *inside* the scene (see
 * `grade.ts`), so their rectangle is nothing but the viewport expressed in the
 * world layer's coordinates: it has to be recomputed wherever that transform
 * changes, exactly like everything that stands on the ground.
 *
 * It was recomputed only by `applyCamera` — and a zoom, a drag and the pan keys
 * move the layer *without* going through it. At night the veil therefore kept
 * the size and the place of the zoom level before: on a wheel-out that is a
 * rectangle of half the screen, dark, over a world that is no longer graded
 * around it (reported by an operator: "a dark rectangle when I zoom out at
 * night"). By day the veil's alpha is zero and the same defect was invisible,
 * which is why it survived every daytime screenshot.
 *
 * The margin is in *screen* pixels converted to world units, so it stays a
 * margin at every zoom level and covers the rounding of the layer transform
 * (`applyCamera` rounds to whole pixels) and a frame of lag while dragging.
 */
export interface VeilRect {
  /** Top-left corner, in world-layer units. */
  x: number;
  y: number;
  w: number;
  h: number;
}

/** How far past the edge of the screen the grading reaches, in screen px. */
export const VEIL_MARGIN_PX = 6;

export function veilRect(
  screenW: number,
  screenH: number,
  zoom: number,
  layerX: number,
  layerY: number,
): VeilRect {
  // A zoom of zero is not a camera the engine can be in; reading it as 1 keeps a
  // degenerate frame from painting an infinitely large veil.
  const z = zoom > 0 && Number.isFinite(zoom) ? zoom : 1;
  const m = VEIL_MARGIN_PX / z;
  return {
    x: -layerX / z - m,
    y: -layerY / z - m,
    w: screenW / z + m * 2,
    h: screenH / z + m * 2,
  };
}
