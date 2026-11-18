/**
 * How a body the air is taking back is drawn.
 *
 * The map never invents this: `BodyView.decay` is state of the world (the air's
 * warmth, water and frost integrated over the minutes since the body stopped),
 * and these two functions are only how a number between 0 and 1 becomes a colour
 * and a few pixels of sinking. Both are pure, so they can be proved without a
 * browser and a screenshot can be compared against what they say.
 */

/** 0..1, and 0 for anything that is not a number: a stale snapshot must not draw NaN. */
function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

/** The tint a corpse's sprite is multiplied by as it goes back to the ground. */
export function decayTint(decay: number): number {
  const t = clamp01(decay);
  // White (nothing taken) to a cold grey-brown: skin and cloth give way first,
  // and what is left is the colour of the ground it is going into.
  const r = Math.round(255 - t * 108);
  const g = Math.round(255 - t * 104);
  const b = Math.round(255 - t * 92);
  return (r << 16) | (g << 8) | b;
}

/**
 * How far the sprite sinks, in world pixels at 1×: a body settles into the
 * ground it is becoming. Small on purpose — a corpse that sank a whole tile
 * would read as a sprite error, not as decay.
 */
export function decaySinkPx(decay: number): number {
  return clamp01(decay) * 3;
}

/** How much opacity a corpse keeps: it fades a little, never disappears early. */
export function decayAlpha(decay: number): number {
  return 1 - clamp01(decay) * 0.3;
}
