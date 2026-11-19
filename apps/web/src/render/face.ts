/**
 * How the vertical face of a terrace is tinted.
 *
 * A face is the riser between two elevation levels: the ground above it ends and
 * a wall of earth or rock runs down to the ground below. Two things are true of
 * every one of them in the real world, and the map used to contradict both:
 *
 * - **it is darker than the ground it rises from.** A horizontal surface looks
 *   at the whole sky; a vertical one sees half of it and the air at a grazing
 *   angle. The map used to tint a cliff's face 232–252 of 255 — nearly white, the
 *   brightest thing it drew at any hour — so every contour of a meadow came with
 *   a ribbon of chalk, and under a night veil a row of pale quads. Measured on
 *   the deployed world (`docs/verification/s74-*`): the faces were the only
 *   elevation cue, and they were the wrong sign.
 * - **a one-level step is the ground grading itself.** One terrace is 12–18 m of
 *   slope (`WORLD.LEVEL_STEPS`) drawn as a single riser, so a meadow crossed by
 *   one contour line must read as the same grass; giving it a brightness of its
 *   own turned every gentle slope into a striped staircase.
 *
 * The tint is therefore a function of the ground's own tone (the hillshade the
 * tile already carries) and nothing else, plus a small tonal dice per tile so a
 * forty-tile cliff is not one flat wall. The light of the hour is *not* applied
 * here: the whole scene is graded by one veil (`grade.ts`), so a face darkens at
 * night with everything else instead of keeping a brightness of its own.
 */

/** A face of two or more levels is rock: this much of the ground's own tone. */
export const CLIFF_FACE_TONE = 0.86;
/** How far the per-tile dice may move a cliff face, in 0..255 units. */
export const CLIFF_FACE_DICE = 6;

/**
 * The tint of a riser, 0..255, from the tone of the ground it stands under.
 *
 * `levels` is the number of elevation levels the face drops; `paint` is the
 * tile's own integer seed (the same one the tile art is picked from), used only
 * for the cliff dice.
 */
export function faceTone(groundTone: number, levels: number, paint: number): number {
  if (levels <= 1) return Math.round(groundTone);
  const jitter = (paint % 5) * 3 - CLIFF_FACE_DICE;
  return Math.max(0, Math.min(255, Math.round(groundTone * CLIFF_FACE_TONE) + jitter));
}
