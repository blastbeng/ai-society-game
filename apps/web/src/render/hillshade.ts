/**
 * The light that gives the ground its shape.
 *
 * A hillside is read from the way the light falls across it: the flank turned to
 * the sun is bright, the flank turned away is in its own shade. The map used to
 * do this with the tile's *fine* gradient, hardened by a straight `clamp` to
 * 0.74–1.0, and on terraced ground that is a trap: the gradient of a terrace is
 * concentrated on the one row of tiles where it steps, so the clamp painted a
 * one-tile band of shade along every contour line and a meadow read as a hedge
 * maze (measured 2026-12-02, session 104: disabling the pass removed ~8 luma of
 * structure from the spawn view and almost all of the banding). Three things
 * were wrong, and all three were the same mistake — reading the *step* of a
 * terrace as the *slope* of the hill:
 *
 * - **the base tone read `Tile.slope`.** Before the sun was applied at all, the
 *   ground lost up to 10 % of its tone with `min(0.1, slope · 0.012)`, and a
 *   tile's slope is its step against its neighbours: zero on the flat of a
 *   terrace, large on the row where it lands. That alone drew a band along every
 *   contour (measured: it is there with this whole pass switched off), and its
 *   hard ceiling was a second contour at the edge of the clamp. `slopeShade` is
 *   the same idea read from the hill instead of the step, and soft-saturated;
 * - **the light's slope is not the tile's either.** The light is cast with `Tile.reliefX/Y`,
 *   the gradient low-passed over a 3×3 block, so it is the slope of the hillside
 *   the terrace is a step of and it runs *across* a meadow instead of tracing
 *   its steps;
 * - **light does not saturate at a wall.** A straight clamp turns every slope
 *   steeper than a threshold into one flat value, and the edge of that value is
 *   a contour line drawn in brightness. The response is a soft saturation
 *   (`tanh`) instead: continuous everywhere, with no plateau edge to see.
 *
 * The geometry is the physical one and is shared with the shadows: `run` is
 * cot(altitude) — a low sun rakes the ground — and the light vector points
 * **towards the source**, so `tilt = −(relief · light)` is positive exactly where
 * the ground rises towards the sun, i.e. where its surface turns to it. (The
 * shadow direction is the opposite of the same vector: the shade of a thing falls
 * away from the light, and the light of a slope faces it.) The *amplitude* is a drawing
 * decision (`HILLSHADE_RANGE`), because the map is not a radiometric image: the
 * face of a cliff has its own substance and its own tone, and the ground only has
 * to say which way it leans.
 */

/**
 * The direction *towards* the light source, in the ground plane: +x east, +y
 * south (north is −y, the convention of the compass and of the ephemeris).
 */
export interface LightRun {
  /** cot(altitude) · sin(azimuth): how far the source lies to the east, raked. */
  x: number;
  /** −cot(altitude) · cos(azimuth): how far it lies to the south, raked. */
  y: number;
}

/**
 * How much of its own tone the ground may lose where it faces away from the
 * light. A flat field is 1: the map never brightens above the ground's tone,
 * because a tint can only multiply.
 */
export const HILLSHADE_RANGE = 0.09;

/**
 * Metres of rise per tile at which the shade is about 76 % of the way to its
 * full value: gentle enough that a meadow's slope is visible, soft enough that a
 * cliff does not read as a different material from the field above it.
 */
export const HILLSHADE_SOFTNESS = 1.4;

/** What the moon's light is worth against the sun's, for the same ground. */
export const HILLSHADE_MOON_SHARE = 0.35;

/**
 * How much of its own tone the ground gives up on a slope steep enough to
 * saturate, before the sun is applied: the same 10 % the old
 * `min(0.1, slope · 0.012)` could reach, kept because a cliff *is* darker than
 * the field it stands above.
 */
export const GROUND_SLOPE_SHADE = 0.1;

/**
 * Metres of rise per tile at which `slopeShade` is about 76 % of the way to its
 * value — the gradient of the old clamp's saturation (0.1 / 0.012 = 8.33 m/tile),
 * so the change is in *which* slope is read and in the softness, not in how dark
 * a mountain may become.
 */
export const GROUND_SLOPE_SOFTNESS = 8.33;

/**
 * What the ground's own tone loses because it leans: 0 on the flat,
 * `GROUND_SLOPE_SHADE` at the steepest, continuous in between and with no
 * plateau edge to see.
 *
 * `reliefM` is the length of the **low-passed** gradient in metres per tile —
 * `Math.hypot(Tile.reliefX, Tile.reliefY)`, the slope of the hillside and not
 * the step of one terrace. Reading a tile's own `slope` here is what put a
 * one-tile band of shade along every contour of the spawn meadow (session 104),
 * because on terraced ground the step is non-zero only on the row where the
 * terrace lands.
 */
export function slopeShade(reliefM: number): number {
  // Not a number, not a colour: a tile the hydrology could not differentiate is
  // flat, never black. An *infinite* slope is the opposite nonsense and takes the
  // full share, because that is what a wall looks like.
  if (Number.isNaN(reliefM)) return 0;
  return GROUND_SLOPE_SHADE * Math.tanh(Math.max(0, reliefM) / GROUND_SLOPE_SOFTNESS);
}

/**
 * The multiplier a ground tile's tone takes from the relief, 1 − range .. 1.
 *
 * `reliefX`/`reliefY` are metres of rise per tile; `light` is the raking
 * direction in the same units, so `tilt` is positive where the ground climbs
 * towards the light. A tile with no slope, or a scene with no light, is exactly 1.
 */
export function hillshade(
  reliefX: number,
  reliefY: number,
  light: LightRun,
  range: number = HILLSHADE_RANGE,
): number {
  if (!(range > 0)) return 1;
  if (!Number.isFinite(reliefX) || !Number.isFinite(reliefY)) return 1;
  const tilt = -(reliefX * light.x + reliefY * light.y);
  // 0.5 − 0.5·tanh maps (−∞,∞) onto (0,1) without a corner: the full range at
  // a steep slope, half of it on flat ground, and no edge anywhere in between.
  return 1 - range * (0.5 - 0.5 * Math.tanh(tilt / HILLSHADE_SOFTNESS));
}

/**
 * The raking direction of a light source, from its altitude and azimuth in
 * degrees (azimuth clockwise from north, the convention the compass, the sky and
 * the shadows all use). The same `run` the shadows are cast with: a source on the
 * horizon rakes the ground and one overhead does not.
 */
export function lightRun(altitudeDeg: number, azimuthDeg: number): LightRun {
  const alt = (Math.max(1, altitudeDeg) * Math.PI) / 180;
  const az = (azimuthDeg * Math.PI) / 180;
  const run = Math.cos(alt) / Math.max(0.18, Math.sin(alt));
  // Azimuth is the direction *to* the source, clockwise from north (the one
  // `shadowGeometry` turns into the shade of an object); north is −y here, so a
  // source to the south has a positive `y`. The half-turn that used to be added
  // here lit every slope from the side opposite the shadows (fixed with the rest
  // of the relief, session 104; `mapLight` follows the same rule).
  return { x: Math.sin(az) * run, y: -Math.cos(az) * run };
}

/** The share of the range a source is worth: the sun's, or the moon's weaker light. */
export function hillshadeRange(isSun: boolean): number {
  return isSun ? HILLSHADE_RANGE : HILLSHADE_RANGE * HILLSHADE_MOON_SHARE;
}
