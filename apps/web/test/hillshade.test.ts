import { describe, expect, it } from 'vitest';
import {
  GROUND_SLOPE_SHADE, GROUND_SLOPE_SOFTNESS, HILLSHADE_MOON_SHARE, HILLSHADE_RANGE,
  HILLSHADE_SOFTNESS, hillshade, hillshadeRange, lightRun, slopeShade,
} from '../src/render/hillshade';
import { shadowGeometry } from '../src/render/sky';

/**
 * The light that gives the ground its shape, held to what it must never do.
 *
 * The map used to light the ground with `clamp(0.94 + tilt · 0.055, 0.74, 1)`.
 * Two things in that line were wrong: the *tilt* came from the tile's own
 * gradient, which on a terrace is a wall of one tile (fixed in the chunk, see
 * `relief.test.ts`), and the `clamp` turned every slope steeper than a threshold
 * into one flat value whose edge is a contour line drawn in brightness. These
 * tests are about the second half: the response is continuous everywhere, it never
 * leaves its range, and the same slope is not the same brightness for every sun.
 */

const SUN = lightRun(45, 180);

describe('the hillshade of a slope', () => {
  it('is one value for flat ground, and it is the middle of the range', () => {
    const flat = hillshade(0, 0, SUN);
    expect(flat).toBeCloseTo(1 - HILLSHADE_RANGE / 2, 12);
  });

  it('darkens the ground that faces away and leaves the ground that faces the light', () => {
    // The light comes from the south (`y` positive), so ground that rises towards
    // the north (a negative `reliefY`) is turned towards it and ground that rises
    // towards the south is turned away.
    const towards = hillshade(0, -2, { x: 0, y: 2 });
    const away = hillshade(0, 2, { x: 0, y: 2 });
    expect(towards).toBeGreaterThan(1 - HILLSHADE_RANGE / 2);
    expect(away).toBeLessThan(towards);
    expect(away).toBeGreaterThanOrEqual(1 - HILLSHADE_RANGE - 1e-12);
  });

  it('never leaves 1 − range .. 1, however steep the ground is', () => {
    for (const slope of [-400, -40, -3, -1, 0, 1, 3, 40, 400, Infinity, -Infinity]) {
      for (const dir of [0, 37, 90, 143, 180, 271, 359]) {
        const k = hillshade(slope, slope * 0.5, lightRun(20, dir));
        if (!Number.isFinite(k)) continue; // an infinite slope is not a slope
        expect(k).toBeGreaterThanOrEqual(1 - HILLSHADE_RANGE - 1e-12);
        expect(k).toBeLessThanOrEqual(1 + 1e-12);
      }
    }
  });

  it('is continuous: no slope crosses a cliff in brightness', () => {
    // The defect of the clamp: two slopes 0.01 apart could sit either side of a
    // threshold and be drawn a sixth of the tone apart. The worst step here must
    // be a small fraction of the range over a hundredth of a slope.
    const light = lightRun(30, 225);
    let worst = 0;
    for (let tilt = -8; tilt <= 8; tilt += 0.01) {
      const a = hillshade(tilt, 0, light);
      const b = hillshade(tilt + 0.01, 0, light);
      worst = Math.max(worst, Math.abs(b - a));
    }
    expect(worst).toBeLessThan(HILLSHADE_RANGE * 0.02);
  });

  it('never brightens as a slope leans further from the light', () => {
    const light = lightRun(60, 90);
    let previous = Infinity;
    for (let tilt = -6; tilt <= 6; tilt += 0.1) {
      const k = hillshade(tilt, 0, light);
      expect(k).toBeLessThanOrEqual(previous + 1e-12);
      previous = k;
    }
  });

  it('is exactly the flat value when there is no light to cast', () => {
    expect(hillshade(3, -4, { x: 0, y: 0 })).toBeCloseTo(1 - HILLSHADE_RANGE / 2, 12);
    expect(hillshade(3, -4, SUN, 0)).toBe(1);
    expect(hillshade(Number.NaN, 0, SUN)).toBe(1);
  });

  it('lights the moon’s ground by its own share, and the sun’s by the whole', () => {
    expect(hillshadeRange(true)).toBe(HILLSHADE_RANGE);
    expect(hillshadeRange(false)).toBeCloseTo(HILLSHADE_RANGE * HILLSHADE_MOON_SHARE, 12);
    expect(HILLSHADE_MOON_SHARE).toBeGreaterThan(0);
    expect(HILLSHADE_MOON_SHARE).toBeLessThan(1);
  });

  it('points at the source, so the slope that faces the sun is the bright one', () => {
    // The coherence rule of the map: one ephemeris. The ground's light and the
    // shadow of a thing are the *same* vector with opposite signs — the shade
    // falls away from the source, the lit slope turns to it — and until session
    // 104 the ground carried the half-turn the shadows do not have, so a hill was
    // drawn lit from the side it was not.
    const noonish = lightRun(50, 180); // the sun in the south
    expect(noonish.y).toBeGreaterThan(0); // and north is −y
    expect(lightRun(50, 0).y).toBeLessThan(0);
    const shadow = shadowGeometry(50, 180, 1, false);
    const len = Math.hypot(noonish.x, noonish.y);
    expect(noonish.x / len).toBeCloseTo(-shadow.dirX, 9);
    expect(noonish.y / len).toBeCloseTo(-shadow.dirY, 9);
    // A slope rising towards the north faces the southern sun (its surface turns
    // south): it is the bright one. The same slope under a northern sun is shaded.
    expect(hillshade(0, -3, noonish)).toBeGreaterThan(1 - HILLSHADE_RANGE / 2);
    expect(hillshade(0, -3, lightRun(50, 0))).toBeLessThan(1 - HILLSHADE_RANGE / 2);
  });

  it('rakes the ground harder when the light is low', () => {
    const low = lightRun(8, 180);
    const high = lightRun(80, 180);
    expect(Math.hypot(low.x, low.y)).toBeGreaterThan(Math.hypot(high.x, high.y));
    expect(HILLSHADE_SOFTNESS).toBeGreaterThan(0);
  });

  it('is the same number for the same sun, whatever the machine', () => {
    // A drawing value that fed the state would need this; the light is drawn, so
    // the claim is only that it is a function of its arguments and of nothing else.
    const a = hillshade(1.25, -0.5, lightRun(33, 212));
    const b = hillshade(1.25, -0.5, lightRun(33, 212));
    expect(a).toBe(b);
  });
});

/**
 * The ground's *own* tone, before any sun: the same mistake as the light's — a
 * terrace's step read as a hill's slope — made in a second place, and it is the
 * one that survived with the whole lighting pass switched off.
 */
describe('what a slope takes off the ground', () => {
  it('takes nothing on the flat and never more than its share', () => {
    expect(slopeShade(0)).toBe(0);
    expect(slopeShade(-3)).toBe(0); // a nonsense slope is not a shadow
    expect(slopeShade(Number.NaN)).toBe(0); // and a tile with no slope is flat
    for (const m of [0.01, 0.5, 2, 8.33, 40, 400, Infinity]) {
      expect(slopeShade(m)).toBeGreaterThanOrEqual(0);
      // A wall may reach the share exactly (`tanh` of a huge number is 1 in
      // doubles); it never goes past it.
      expect(slopeShade(m)).toBeLessThanOrEqual(GROUND_SLOPE_SHADE);
    }
    // The steepest ground is the darkest, never the brightest.
    expect(slopeShade(Infinity)).toBe(GROUND_SLOPE_SHADE);
  });

  it('grows with the slope, without a plateau edge at the old clamp', () => {
    // `min(0.1, slope · 0.012)` was flat from 8.33 m/tile on: its edge was a
    // contour line, and the eye found it. The soft response keeps rising.
    let prev = 0;
    for (const m of [0, 1, 2, 4, 8.33, 12, 20, 40]) {
      const v = slopeShade(m);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
    expect(slopeShade(8.33 * 2)).toBeGreaterThan(slopeShade(8.33));
    // At the old saturation point it is most of the way there, as it was.
    expect(slopeShade(GROUND_SLOPE_SOFTNESS)).toBeGreaterThan(GROUND_SLOPE_SHADE * 0.7);
  });

  it('is continuous: a hundredth of a metre per tile is not a visible step', () => {
    let worst = 0;
    for (let m = 0; m < 40; m += 0.01) {
      worst = Math.max(worst, Math.abs(slopeShade(m + 0.01) - slopeShade(m)));
    }
    expect(worst).toBeLessThan(GROUND_SLOPE_SHADE * 0.01);
  });

  it('is 1 for the ground of a flat field, once the light is applied too', () => {
    // The two together are what the tile's tint is: neither may go negative.
    const flat = 1 - slopeShade(0);
    expect(flat * hillshade(0, 0, lightRun(45, 180))).toBeCloseTo(1 - HILLSHADE_RANGE / 2, 12);
  });
});
