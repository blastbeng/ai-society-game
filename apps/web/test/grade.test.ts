import { describe, expect, it } from 'vitest';
import {
  MIN_BRIGHTNESS, NIGHT_HAZE_RGB, NIGHT_VEIL_MAX, NIGHT_VEIL_RGB, STORM_VEIL_MAX, STORM_VEIL_RGB,
  darkestSurvivor, multiplyFactor, nightGrade, nightHaze, nightSurvivor, nightVeil, stormGrade, stormVeil,
} from '../src/render/grade';

/**
 * The light of the hour, held to what a player can still read.
 *
 * Night and weather may change the colour of the world; they may not take it
 * away. These are the numbers the map's own pipeline multiplies the ground by
 * (`grade.ts`), and the claims the module makes are the claims this file tests:
 * a night that is dark *and* blue, a storm that is a veil and not a blackout,
 * and a floor measured on the darkest channel of the two together.
 */

describe('the night veil', () => {
  it('is absent in full light and at its cap on a moonless night', () => {
    expect(nightGrade(1)).toBe(0);
    expect(nightGrade(0)).toBeCloseTo(NIGHT_VEIL_MAX, 10);
    expect(nightGrade(-3)).toBeCloseTo(NIGHT_VEIL_MAX, 10);
  });

  it('thins as the light rises, and never thickens as it rises', () => {
    let previous = Infinity;
    for (let light = 0; light <= 1.0001; light += 0.05) {
      const a = nightGrade(light);
      expect(a).toBeLessThanOrEqual(previous + 1e-12);
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThanOrEqual(NIGHT_VEIL_MAX + 1e-12);
      previous = a;
    }
  });

  it('is a moonlit night that is lighter than a moonless one', () => {
    // `light` is `max(daylight, moonlight · 0.55)`: a full moon at its best is
    // 0.55 of noon, and that must buy a thinner veil than no moon at all.
    expect(nightGrade(0.55)).toBeLessThan(nightGrade(0));
    expect(nightGrade(0.55)).toBeGreaterThan(0);
  });

  it('takes red and green harder than blue, so a night is cold and not grey', () => {
    const [r, g, b] = NIGHT_VEIL_RGB.map((c) => multiplyFactor(c, NIGHT_VEIL_MAX));
    expect(r).toBeLessThan(g);
    expect(g).toBeLessThan(b);
    // The difference is what the old pale veil lacked: its three channels were
    // within 7 % of each other and the world only went *duller*.
    expect(b - r).toBeGreaterThan(0.12);
  });

  it('hands the map its colour and its opacity together', () => {
    const veil = nightVeil(0);
    expect(veil.rgb).toBe(NIGHT_VEIL_RGB);
    expect(veil.alpha).toBeCloseTo(NIGHT_VEIL_MAX, 10);
    expect(nightVeil(1).alpha).toBe(0);
  });
});

describe('the haze under it', () => {
  it('is the air\u2019s own blue at night and nothing by day', () => {
    expect(nightHaze(1)).toBe(0);
    expect(nightHaze(0)).toBe(1);
    // It is an *additive lift*, so its channels are absolute: a shadow at night
    // comes out blue and not black.
    expect(NIGHT_HAZE_RGB[2]).toBeGreaterThan(NIGHT_HAZE_RGB[0]);
    expect(NIGHT_HAZE_RGB[2]).toBeGreaterThan(NIGHT_HAZE_RGB[1]);
  });

  it('fades in with the dark rather than switching on', () => {
    let previous = Infinity;
    for (let light = 0; light <= 1.0001; light += 0.05) {
      const h = nightHaze(light);
      expect(h).toBeLessThanOrEqual(previous + 1e-12);
      expect(h).toBeGreaterThanOrEqual(0);
      previous = h;
    }
  });
});

describe('the storm veil', () => {
  it('is absent from a clear sky and capped in a downpour', () => {
    expect(stormGrade(0, 0)).toBe(0);
    expect(stormGrade(1, 40)).toBeCloseTo(STORM_VEIL_MAX, 10);
    expect(stormGrade(2, 40)).toBeLessThanOrEqual(STORM_VEIL_MAX + 1e-12);
    expect(stormVeil(0, 0).alpha).toBe(0);
    expect(stormVeil(0, 0).rgb).toBe(STORM_VEIL_RGB);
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
    // A moonless storm is the darkest hour the map can be asked to paint.
    expect(darkestSurvivor()).toBeGreaterThanOrEqual(MIN_BRIGHTNESS);
    // And the night alone is brighter than the storm on top of it, on every
    // channel: the floor is the pair, not the night.
    expect(nightSurvivor()).toBeGreaterThan(darkestSurvivor());
  });

  it('is a floor a person can still see through', () => {
    // The contract has a floor *and* a ceiling: a night darker than this is a
    // black screen, and one brighter is the pale film this module replaced.
    expect(darkestSurvivor()).toBeGreaterThanOrEqual(0.25);
    expect(nightSurvivor()).toBeLessThan(0.75);
  });
});
