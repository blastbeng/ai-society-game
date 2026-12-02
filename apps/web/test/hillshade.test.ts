import { describe, expect, it } from 'vitest';
import {
  HILLSHADE_MOON_SHARE, HILLSHADE_RANGE, HILLSHADE_SOFTNESS, hillshade, hillshadeRange, lightRun,
} from '../src/render/hillshade';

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
