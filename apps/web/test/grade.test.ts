import { describe, expect, it } from 'vitest';
import {
  MIN_BRIGHTNESS, NIGHT_GRADE_MAX, NIGHT_GRADE_STOPS, STORM_GRADE_MAX, STORM_GRADE_RGB,
  darkestSurvivor, multiplyFactor, nightGrade, nightGradient, stormColor, stormGrade,
} from '../src/render/grade';

/**
 * The grade of the screen, as a promise about what the player can still see.
 *
 * Night and weather are allowed to change the colour of the world; they are not
 * allowed to take it away. These are the numbers the interface paints with, held
 * to the floor of legibility: the darkest channel of the darkest veil, the two
 * veils together at their worst, and the fact that the CSS the browser is handed
 * is built from these very constants rather than from a copy of them.
 */

describe('the night veil', () => {
  it('is absent in full light and at its cap on a moonless night', () => {
    expect(nightGrade(1)).toBe(0);
    expect(nightGrade(0)).toBeCloseTo(NIGHT_GRADE_MAX, 10);
    expect(nightGrade(-3)).toBeCloseTo(NIGHT_GRADE_MAX, 10);
  });

  it('thins as the light rises, and never thickens as it rises', () => {
    let previous = Infinity;
    for (let light = 0; light <= 1.0001; light += 0.05) {
      const a = nightGrade(light);
      expect(a).toBeLessThanOrEqual(previous + 1e-12);
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThanOrEqual(NIGHT_GRADE_MAX + 1e-12);
      previous = a;
    }
  });

  it('leaves a night readable: at least three quarters of the darkest channel', () => {
    const night = Math.min(
      ...NIGHT_GRADE_STOPS.map((c) => multiplyFactor(Math.min(...c), NIGHT_GRADE_MAX)),
    );
    // The world at night is cold and blue, never a black screen.
    expect(night).toBeGreaterThanOrEqual(0.75);
  });
});

describe('the storm veil', () => {
  it('is absent from a clear sky and capped in a downpour', () => {
    expect(stormGrade(0, 0)).toBe(0);
    expect(stormGrade(1, 40)).toBeCloseTo(STORM_GRADE_MAX, 10);
    expect(stormGrade(2, 40)).toBeLessThanOrEqual(STORM_GRADE_MAX + 1e-12);
  });

  it('thickens with cloud and with rain, monotonically', () => {
    const bare = stormGrade(0, 0);
    const overcast = stormGrade(0.6, 0);
    const rain = stormGrade(0.6, 4);
    const downpour = stormGrade(0.6, 40);
    expect(overcast).toBeGreaterThan(bare);
    expect(rain).toBeGreaterThan(overcast);
    expect(downpour).toBeGreaterThanOrEqual(rain);
  });
});

describe('the two veils together', () => {
  it('never take the world below the floor of legibility', () => {
    // A moonless storm is the darkest hour the screen can be asked to paint.
    expect(darkestSurvivor()).toBeGreaterThanOrEqual(MIN_BRIGHTNESS);
  });

  it('hand the browser the very colours the floor was measured on', () => {
    const gradient = nightGradient();
    for (const stop of NIGHT_GRADE_STOPS) {
      expect(gradient).toContain(`rgb(${stop[0]}, ${stop[1]}, ${stop[2]})`);
    }
    expect(gradient.startsWith('linear-gradient(180deg,')).toBe(true);
    expect(stormColor()).toBe(`rgb(${STORM_GRADE_RGB[0]}, ${STORM_GRADE_RGB[1]}, ${STORM_GRADE_RGB[2]})`);
  });
});
