import { clamp } from '@ais/world';

/**
 * The grade of the screen: how dark the hour and the weather are allowed to make
 * the map look.
 *
 * The map at night and the map under a storm are the same world seen through
 * less light, and the whole point of grading the screen is that the player still
 * *reads* it: a body at twenty tiles, a stream, the edge of a wood. An overlay
 * that takes the world away is not a night, it is a black screen with a header
 * on it — and no amount of screen brightness recovers a picture whose colours
 * have already been multiplied into the floor.
 *
 * So the two multiply layers are **capped**, and the caps are chosen together
 * and against a measured floor: the darkest channel of the darkest layer,
 * multiplied as `1 − a·(1 − c)`, must still return at least `MIN_BRIGHTNESS` of
 * what the ground would be at noon. Night alone keeps about 81 % of the red
 * channel and 91 % of the blue — a cold, readable blue, not a blackout — and the
 * **worst** case of the two layers together (a moonless storm) still keeps about
 * 64 % of red. Those numbers are the contract, and the test proves them from the
 * same constants the screen uses: there is no second set of numbers in the CSS.
 *
 * Night and storm are not symmetric: night is the absence of light and is a hue
 * as much as a darkness (the blue of the sky at 3 a.m.), while a storm is a
 * *veil* of water and cloud over a sunlit world. That is why night paints a
 * gradient of the sky's own blues and the storm multiplies with a deep slate —
 * and why the storm's share is the smaller of the two.
 */

/** The night veil, from the top of the screen to the bottom, as sRGB. */
export const NIGHT_GRADE_STOPS: readonly (readonly [number, number, number])[] = [
  [148, 163, 191],
  [131, 147, 175],
  [141, 157, 183],
];

/** The storm veil: one deep slate, as sRGB. */
export const STORM_GRADE_RGB: readonly [number, number, number] = [30, 44, 70];

/** The most the night may take, as the opacity of its multiply layer. */
export const NIGHT_GRADE_MAX = 0.4;
/** The most a storm may take, as the opacity of its multiply layer. */
export const STORM_GRADE_MAX = 0.24;
/**
 * The floor of legibility: the fraction of a channel that must survive the two
 * layers at their worst. A picture below this is a black screen, and a screen
 * brightness cannot put colour back into it.
 */
export const MIN_BRIGHTNESS = 0.55;

/** Precipitation, in mm/h, at which the storm veil is at its strongest. */
export const STORM_FULL_MM_H = 8;

/**
 * How opaque the night veil is for a given light, 0 at noon and `NIGHT_GRADE_MAX`
 * on a moonless night.
 *
 * `light` is the one the interface computes from the ephemeris
 * (`max(daylight, moonlight · 0.55)`), so the grade cannot disagree with the
 * header, the shadows or the map.
 */
export function nightGrade(light: number): number {
  return (1 - clamp(light, 0, 1)) * NIGHT_GRADE_MAX;
}

/**
 * How opaque the storm veil is: cloud alone thins the light, rain thickens it,
 * and the pair is scaled so the veil never passes `STORM_GRADE_MAX`.
 */
export function stormGrade(cloud: number, precipitationMmH: number): number {
  const raw = 0.2 * clamp(cloud, 0, 1) + 0.5 * clamp(precipitationMmH / STORM_FULL_MM_H, 0, 1);
  return STORM_GRADE_MAX * clamp(raw / 0.7, 0, 1);
}

/** The night gradient as CSS, built from the stops the test measures. */
export function nightGradient(): string {
  const [top, mid, bottom] = NIGHT_GRADE_STOPS;
  const rgb = (c: readonly [number, number, number]): string => `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
  return `linear-gradient(180deg, ${rgb(top)} 0%, ${rgb(mid)} 55%, ${rgb(bottom)} 100%)`;
}

/** The storm colour as CSS, from the channel the test measures. */
export function stormColor(): string {
  const [r, g, b] = STORM_GRADE_RGB;
  return `rgb(${r}, ${g}, ${b})`;
}

/** What one multiply layer at `opacity` leaves of a channel in 0..255. */
export function multiplyFactor(channel: number, opacity: number): number {
  return 1 - opacity * (1 - channel / 255);
}

/** What the two veils together leave of each channel, at their worst. */
export function darkestSurvivor(): number {
  const night = Math.min(...NIGHT_GRADE_STOPS.map((c) => multiplyFactor(Math.min(...c), NIGHT_GRADE_MAX)));
  const storm = multiplyFactor(Math.min(...STORM_GRADE_RGB), STORM_GRADE_MAX);
  return night * storm;
}
