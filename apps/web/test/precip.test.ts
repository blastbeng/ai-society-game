import { describe, expect, it } from 'vitest';
import {
  DROPS_MAX, DROPS_MIN, FLAKES_MAX, FLAKES_MIN, RAIN_ALPHA_MAX, RAIN_FALL_PX_S, RAIN_FULL_MM_H,
  RAIN_SLANT_MAX,
  RAIN_VISIBLE_FLOOR, SNOW_FULL_MM_H, SPLASHES_MAX, SPLASHES_MIN, WET_DRY, WET_MAX,
  dropsFor, flakesFor, groundSheen, precipLook, rainLean, rainStrength, scatter, seededRandom,
  snowDrift, snowStrength, splashesFor,
} from '../src/render/precip';

/**
 * Falling water: a rain the header names must be a rain the map shows.
 *
 * The layer this replaces drew a 2.4 mm/h shower at an effective alpha of ~0.17
 * on a 1 px streak — invisible on a real screen while the header said "Rain"
 * (s96, art gate). These tests hold the four claims `precip.ts` makes: a named
 * precipitation is never invisible, the amounts are monotone, the lean is the
 * wind's, and the ground is only wet when the weather says it is.
 */

const SCREEN = { w: 1600, h: 1000 };

describe('what the sky is doing', () => {
  it('draws nothing when there is no precipitation in it', () => {
    expect(precipLook('none', 0)).toEqual({ form: 'none', intensity: 0 });
    expect(precipLook('rain', 0)).toEqual({ form: 'none', intensity: 0 });
    expect(precipLook('storm', 0)).toEqual({ form: 'none', intensity: 0 });
    expect(rainStrength('none', 12)).toBe(0);
    expect(snowStrength('rain', 12)).toBe(0);
  });

  it('never draws a named precipitation below the visible floor', () => {
    // The header names a drizzle from the first millimetre: the map must too.
    for (const mmH of [0.01, 0.1, 0.5, 1, 2.4]) {
      expect(rainStrength('rain', mmH)).toBeGreaterThanOrEqual(RAIN_VISIBLE_FLOOR);
      expect(rainStrength('storm', mmH)).toBeGreaterThanOrEqual(RAIN_VISIBLE_FLOOR);
    }
    expect(snowStrength('snow', 0.2)).toBeGreaterThanOrEqual(0.42);
    expect(precipLook('hail', 0.4).intensity).toBeGreaterThan(0.4);
  });

  it('names the form the layer must draw', () => {
    expect(precipLook('rain', 2).form).toBe('rain');
    expect(precipLook('storm', 9).form).toBe('rain');
    expect(precipLook('snow', 2).form).toBe('snow');
    expect(precipLook('hail', 2).form).toBe('hail');
  });

  it('is monotone in the millimetres and reaches a full downpour', () => {
    let last = 0;
    for (const mmH of [0.1, 0.5, 1, 2, 2.6, 5, 20]) {
      const v = rainStrength('rain', mmH);
      expect(v).toBeGreaterThanOrEqual(last);
      last = v;
    }
    expect(rainStrength('rain', RAIN_FULL_MM_H)).toBeCloseTo(1, 10);
    expect(rainStrength('rain', RAIN_FULL_MM_H * 4)).toBeCloseTo(1, 10);
    expect(snowStrength('snow', SNOW_FULL_MM_H)).toBeCloseTo(1, 10);
  });
});

describe('how many particles', () => {
  it('shows none when dry and never nothing when raining', () => {
    expect(dropsFor(0, SCREEN.w, SCREEN.h)).toBe(0);
    expect(flakesFor(0, SCREEN.w, SCREEN.h)).toBe(0);
    expect(splashesFor(0, SCREEN.w, SCREEN.h)).toBe(0);
    expect(dropsFor(RAIN_VISIBLE_FLOOR, SCREEN.w, SCREEN.h)).toBeGreaterThanOrEqual(DROPS_MIN);
    expect(flakesFor(0.42, SCREEN.w, SCREEN.h)).toBeGreaterThanOrEqual(FLAKES_MIN);
    expect(splashesFor(RAIN_VISIBLE_FLOOR, SCREEN.w, SCREEN.h)).toBeGreaterThanOrEqual(SPLASHES_MIN);
  });

  it('grows with the intensity and with the screen, and stops at the budget', () => {
    const light = dropsFor(0.4, SCREEN.w, SCREEN.h);
    const heavy = dropsFor(1, SCREEN.w, SCREEN.h);
    expect(heavy).toBeGreaterThan(light);
    expect(dropsFor(1, 800, 500)).toBeLessThan(heavy);
    // A 4K screen asks for more than the layer owns: the budget is the cap, and
    // the density falls with it — the floor of legibility is the sprite, never
    // the size of anything in the world.
    expect(dropsFor(1, 3840, 2160)).toBe(DROPS_MAX);
    expect(flakesFor(1, 3840, 2160)).toBe(FLAKES_MAX);
    expect(splashesFor(1, 3840, 2160)).toBe(SPLASHES_MAX);
  });

  it('keeps the alpha of a full downpour readable but not opaque', () => {
    expect(RAIN_ALPHA_MAX).toBeGreaterThan(0.7);
    expect(RAIN_ALPHA_MAX).toBeLessThan(1);
  });
});

describe('the lean of the fall', () => {
  it('falls straight down in still air', () => {
    const still = rainLean(0.7, 0.7, 0);
    expect(still.angle).toBe(0);
    expect(still.drift).toBe(0);
  });

  it('leans along the air, capped, and moves as it leans', () => {
    const right = rainLean(1, 0, 3);
    const left = rainLean(-1, 0, 3);
    expect(right.angle).toBeGreaterThan(0);
    expect(left.angle).toBeLessThan(0);
    expect(right.drift).toBeGreaterThan(0);
    expect(left.drift).toBeLessThan(0);
    expect(Math.abs(rainLean(1, 0, 40).angle)).toBeLessThanOrEqual(RAIN_SLANT_MAX);
    // A capped streak travels along its own drawn line: tan(angle) · fall.
    const capped = rainLean(1, 0, 40);
    expect(capped.drift / RAIN_FALL_PX_S).toBeCloseTo(Math.tan(capped.angle), 10);
  });

  it('leans harder as the wind rises, until the cap', () => {
    const a = rainLean(1, 0, 1).angle;
    const b = rainLean(1, 0, 2).angle;
    expect(b).toBeGreaterThan(a);
    // Past the cap the lean stops growing: the line has no vertical to be read
    // against any more.
    expect(rainLean(1, 0, 6).angle).toBe(RAIN_SLANT_MAX);
    expect(rainLean(1, 0, 6).angle).toBeCloseTo(rainLean(1, 0, 20).angle, 10);
  });

  it('drifts snow without a slant, and never backwards', () => {
    expect(snowDrift(0, 5)).toBe(0);
    expect(snowDrift(-1, 5)).toBeLessThan(0);
    expect(snowDrift(1, 0)).toBe(0);
  });
});

describe('the ground under it', () => {
  it('is dry and unlit below the wet floor', () => {
    expect(groundSheen(0)).toBe(1);
    expect(groundSheen(WET_DRY)).toBe(1);
  });

  it('darkens monotonically to the cap, and never below it', () => {
    const damp = groundSheen(0.4);
    const soaked = groundSheen(1);
    expect(damp).toBeLessThan(1);
    expect(soaked).toBeLessThan(damp);
    expect(soaked).toBeGreaterThanOrEqual(1 - WET_MAX);
    expect(groundSheen(3)).toBe(groundSheen(1));
  });
});

describe('the scatter', () => {
  it('is identical for the same seed and different for another', () => {
    const a = scatter(1234, 40, 800, 600);
    const b = scatter(1234, 40, 800, 600);
    const c = scatter(4321, 40, 800, 600);
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });

  it('places every particle inside the frame, with a variation in 0..1', () => {
    for (const s of scatter(7, 200, 800, 600)) {
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.x).toBeLessThan(800);
      expect(s.y).toBeGreaterThanOrEqual(0);
      expect(s.y).toBeLessThan(600);
      expect(s.r).toBeGreaterThanOrEqual(0);
      expect(s.r).toBeLessThan(1);
    }
  });

  it('draws its numbers from a generator that repeats, and stays in 0..1', () => {
    const one = seededRandom(99);
    const two = seededRandom(99);
    const seen: number[] = [];
    for (let i = 0; i < 500; i++) {
      const v = one();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      expect(v).toBe(two());
      seen.push(v);
    }
    // Not a constant, and not a short cycle: a scatter needs spread.
    expect(new Set(seen.map((v) => v.toFixed(6))).size).toBeGreaterThan(480);
  });
});
