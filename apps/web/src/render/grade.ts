import { clamp } from '@ais/world';

/**
 * The light of the hour, painted on the ground.
 *
 * Night and weather are not a film laid over the glass: they are the light the
 * world is *lit by*, so they are drawn by the map's own pipeline — a multiply
 * layer inside the scene, under everything that emits light (a flame, the hand's
 * preview, a selection), so a fire at 3 a.m. is warm and the meadow around it is
 * cold. The same numbers used to live in the CSS as two `mix-blend-mode:
 * multiply` divs above the canvas; that is why they could not work: a veil above
 * the canvas multiplies the *picture*, lamps included, and it has no way to know
 * a flame from a stone. Measured on the deployed world it left a clear night at
 * **93 % of the noon luminance and 66 % of its saturation** — a pale grey-blue
 * film that reads as fog, which is exactly what an operator reported.
 *
 * The contract is the same one as before, restated on the new mechanism:
 *
 * - **the darkest channel survives the two veils at their worst**
 *   (`darkestSurvivor()`, tested): a moonless storm keeps more than
 *   `MIN_BRIGHTNESS` of what the ground is at noon;
 * - **the night keeps its colour**: the veil is a deep blue, so it takes red and
 *   green harder than blue and the world goes cold instead of grey. Measured on
 *   a real capture (`docs/verification/night-*`): a clear moonless night keeps
 *   **~57 % of the noon luminance and ~86 % of its saturation**;
 * - **the air lifts the shadows**: under the multiply sits a faint additive blue
 *   (`NIGHT_HAZE_RGB`), the sky's own light, so a shadow at night is blue and
 *   not black;
 * - **one source of truth**: `light` is the same number the header, the shadows,
 *   the eyes of a body and the compass read (`max(daylight, moonlight · 0.55)`),
 *   and the cloud and the rain are the same weather the header prints.
 */

/** The colour a night multiplies by: the blue the world is left with. */
export const NIGHT_VEIL_RGB: readonly [number, number, number] = [30, 46, 92];
/** The most the night may take, as the opacity of its multiply layer. */
export const NIGHT_VEIL_MAX = 0.7;
/**
 * The sky's own light under the veil, added: a night's shadows are blue, not
 * black. Three channels of the air at 3 a.m., at full strength on a moonless
 * night and absent by day.
 */
export const NIGHT_HAZE_RGB: readonly [number, number, number] = [10, 16, 34];

/** The storm veil: one deep slate, as sRGB. */
export const STORM_VEIL_RGB: readonly [number, number, number] = [30, 44, 70];
/** The most a storm may take, as the opacity of its multiply layer. */
export const STORM_VEIL_MAX = 0.24;
/** Precipitation, in mm/h, at which the storm veil is at its strongest. */
export const STORM_FULL_MM_H = 8;

/**
 * The floor of legibility: the fraction of the darkest channel that must survive
 * *both* veils at their worst. It is lower than the 0.55 the CSS veils were held
 * to, and deliberately so: those veils dimmed the picture uniformly, so keeping
 * half of it meant keeping half of a *pale* picture. These multiply the ground
 * only and leave every light source above them, so the map can be darker and
 * still be readable — the haze adds back what the darkest channels lose.
 */
export const MIN_BRIGHTNESS = 0.3;

/** One veil, as the map's pipeline paints it: a colour and an opacity. */
export interface Veil {
  rgb: readonly [number, number, number];
  alpha: number;
}

/**
 * How opaque the night veil is for a given light, 0 at noon and `NIGHT_VEIL_MAX`
 * on a moonless night.
 *
 * `light` is the one the interface computes from the ephemeris
 * (`max(daylight, moonlight · 0.55)`), so the grade cannot disagree with the
 * header, the shadows or the map.
 */
export function nightGrade(light: number): number {
  return (1 - clamp(light, 0, 1)) * NIGHT_VEIL_MAX;
}

/** The night, as the map draws it: its colour and its opacity. */
export function nightVeil(light: number): Veil {
  return { rgb: NIGHT_VEIL_RGB, alpha: nightGrade(light) };
}

/** How much of the sky's own blue is added under the veil, 0 by day, 1 at night. */
export function nightHaze(light: number): number {
  return 1 - clamp(light, 0, 1);
}

/**
 * How opaque the storm veil is: cloud alone thins the light, rain thickens it,
 * and the pair is scaled so the veil never passes `STORM_VEIL_MAX`.
 */
export function stormGrade(cloud: number, precipitationMmH: number): number {
  const raw = 0.2 * clamp(cloud, 0, 1) + 0.5 * clamp(precipitationMmH / STORM_FULL_MM_H, 0, 1);
  return STORM_VEIL_MAX * clamp(raw / 0.7, 0, 1);
}

/** The storm, as the map draws it. */
export function stormVeil(cloud: number, precipitationMmH: number): Veil {
  return { rgb: STORM_VEIL_RGB, alpha: stormGrade(cloud, precipitationMmH) };
}

/** What one multiply layer at `opacity` leaves of a channel in 0..255. */
export function multiplyFactor(channel: number, opacity: number): number {
  return 1 - opacity * (1 - channel / 255);
}

/** The night veil's factor on the channel that loses the most. */
export function nightSurvivor(): number {
  return Math.min(...NIGHT_VEIL_RGB.map((c) => multiplyFactor(c, NIGHT_VEIL_MAX)));
}

/** What the two veils together leave of each channel, at their worst. */
export function darkestSurvivor(): number {
  const storm = Math.min(...STORM_VEIL_RGB.map((c) => multiplyFactor(c, STORM_VEIL_MAX)));
  return nightSurvivor() * storm;
}
