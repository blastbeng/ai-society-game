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
 * structure from the spawn view and almost all of the banding). Two things were
 * wrong and both are fixed here:
 *
 * - **the slope is not the tile's.** The light is cast with `Tile.reliefX/Y`,
 *   the gradient low-passed over a 3×3 block, so it is the slope of the hillside
 *   the terrace is a step of and it runs *across* a meadow instead of tracing
 *   its steps;
 * - **light does not saturate at a wall.** A straight clamp turns every slope
 *   steeper than a threshold into one flat value, and the edge of that value is
 *   a contour line drawn in brightness. The response is a soft saturation
 *   (`tanh`) instead: continuous everywhere, with no plateau edge to see.
 *
 * The geometry is the physical one and is shared with the shadows: `run` is
 * cot(altitude) — a low sun rakes the ground — and the sign is the projection of
 * the slope on the direction the light comes from. The *amplitude* is a drawing
 * decision (`HILLSHADE_RANGE`), because the map is not a radiometric image: the
 * face of a cliff has its own substance and its own tone, and the ground only has
 * to say which way it leans.
 */

/** The direction the light comes from, in the ground plane: +x east, +y south. */
export interface LightRun {
  /** cot(altitude) · sin(azimuth + 180°): how far the light rakes east. */
  x: number;
  /** −cot(altitude) · cos(azimuth + 180°): how far it rakes south. */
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
  const az = ((azimuthDeg + 180) * Math.PI) / 180;
  const run = Math.cos(alt) / Math.max(0.18, Math.sin(alt));
  return { x: Math.sin(az) * run, y: -Math.cos(az) * run };
}

/** The share of the range a source is worth: the sun's, or the moon's weaker light. */
export function hillshadeRange(isSun: boolean): number {
  return isSun ? HILLSHADE_RANGE : HILLSHADE_RANGE * HILLSHADE_MOON_SHARE;
}
