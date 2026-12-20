import { describe, expect, it } from 'vitest';
import { SKY_WARP, shadowGeometry, skyState, skyWarpBlend } from '../src/render/sky';
import { WORLD, latitudeAt, localMinutesAt, sunEphemeris } from '@ais/world';
import { nightVeil } from '../src/render/grade';

/**
 * The sky at warp.
 *
 * Raising the speed must not make the screen blink. A day that lasts less than a
 * frame turns a point sample of the ephemeris into a strobe between noon and
 * midnight; so as the pace rises the light of a frame is blended toward the mean
 * of the day it is in — the same single ephemeris, read as a long exposure. These
 * tests pin the blend and, more importantly, assert on the picture: at the
 * all-mean rung consecutive ticks must not move the ambient, the phase or a
 * strongly cast shadow enough to be seen. The control case reads the same ticks
 * with no exposure and shows that they would move.
 *
 * The rung swept here is 32×: at the ten-minute day that is a day in 18.75 real
 * seconds — the first rung where `skyWarpBlend` is 1, one step above the fastest
 * live rung (16×, 37.5 s, blend 0.75). A tick walks nineteen simulated minutes.
 */

const SWEEP_SPEED = 32;
const PER_TICK = (WORLD.TICK_INTERVAL_MS / 1000) * WORLD.SIM_MINUTES_PER_REAL_SECOND * SWEEP_SPEED;
/**
 * A lunar month of ticks: the raw (no-exposure) sweeps have to see a new moon
 * and a full moon, or a full-moon night alone would hide how dark the veil
 * really gets.
 */
const RAW_COUNT = 2400;
/** Latitudes the map actually contains: the equator, 31°N, 59°N. */
const PLACES = [0, 2048, 4096];
const X = 512;

function sweep(y: number, warp: number, count = 120): Array<ReturnType<typeof skyState>> {
  const out = [];
  for (let i = 0; i < count; i += 1) out.push(skyState(1_000_000 + i * PER_TICK, X, y, warp));
  return out;
}

function spread(values: number[]): number {
  return Math.max(...values) - Math.min(...values);
}

/** The largest step between two consecutive frames: a strobe is a jump, not a range. */
function jump(values: number[]): number {
  let worst = 0;
  for (let i = 1; i < values.length; i += 1) worst = Math.max(worst, Math.abs(values[i] - values[i - 1]));
  return worst;
}

/** An angle on a circle: a turn of a whole revolution is no movement at all. */
function turn(a: number, b: number): number {
  const d = Math.abs(a - b) % (2 * Math.PI);
  return Math.min(d, 2 * Math.PI - d);
}

describe('the sky at warp', () => {
  it('is one instant while a day is something the eye can follow, the mean of the day above', () => {
    const rate = WORLD.SIM_MINUTES_PER_REAL_SECOND;
    // At the ten-minute day: 1×–4× last 150–600 s a day, so the sun is drawn
    // exactly where it is — the whole beauty of a time-lapse.
    expect(skyWarpBlend(1, rate)).toBe(0);
    expect(skyWarpBlend(2, rate)).toBe(0);
    expect(skyWarpBlend(4, rate)).toBe(0);
    // 8× (75 s a day) and 16× (37.5 s, the fastest live rung): the light fades
    // toward the day's mean, so the night is lifted instead of flickering.
    expect(skyWarpBlend(8, rate)).toBeCloseTo(15 / 70, 9);
    expect(skyWarpBlend(16, rate)).toBeCloseTo(0.75, 9);
    // From 32× (18.75 s, below the steady threshold) a day is gone before the
    // eye can follow it: the day's light, whole.
    expect(skyWarpBlend(32, rate)).toBe(1);
    expect(skyWarpBlend(WORLD.MAX_SPEED, rate)).toBe(1);
    expect(skyWarpBlend(Number.NaN, rate)).toBe(0);
    expect(skyWarpBlend(0, rate)).toBe(0);
    expect(skyWarpBlend(2048, 0)).toBe(0);
  });

  it('holds the light still at the all-mean rung, where a tick walks nineteen simulated minutes', () => {
    for (const y of PLACES) {
      const sky = sweep(y, 1);
      const where = `latitude ${latitudeAt(y).toFixed(0)}`;
      // The bug was a strobe between noon and midnight: brightness, the phase and
      // the light source must not move frame to frame. What still moves is
      // astronomy — a tick walks nineteen simulated minutes, so the day advances
      // and a winter day gives a little less light than a summer one (8% at 59°
      // across a whole year, a slow swell and not a blink).
      expect(jump(sky.map((s) => s.ambient)), where).toBeLessThan(0.05);
      expect(jump(sky.map((s) => s.daylight)), where).toBeLessThan(0.05);
      expect(spread(sky.map((s) => s.ambient)), where).toBeLessThan(0.15);
      expect(new Set(sky.map((s) => s.phase)).size, where).toBe(1);
      expect(new Set(sky.map((s) => s.source)).size, where).toBe(1);
      // The picture is lit: a frame is a day of light, not half a day of night.
      expect(sky.every((s) => s.ambient > 0.5), where).toBe(true);
      // A shadow that is actually drawn must not swing round between two frames.
      // (A faint one may: where the day's shade nearly cancels, the zenith fade
      // has already taken it to nothing — see the last test.)
      let worst = 0;
      for (let i = 1; i < sky.length; i += 1) {
        const a = sky[i - 1].shadow;
        const b = sky[i].shadow;
        if (a.active && b.active && Math.min(a.strength, b.strength) > 0.4) worst = Math.max(worst, turn(a.angle, b.angle));
      }
      expect(worst, where).toBeLessThan(0.25);
    }
  });

  it('makes a day one number: every frame of the same day is the same light', () => {
    const y = 2048;
    const day = 1_000_000 - (1_000_000 % (24 * 60));
    const morning = skyState(day + 100, X, y, 1);
    const evening = skyState(day + 1_300, X, y, 1);
    expect(evening.ambient).toBe(morning.ambient);
    expect(evening.daylight).toBe(morning.daylight);
    expect(evening.sun.altitude).toBe(morning.sun.altitude);
    expect(evening.sun.azimuth).toBe(morning.sun.azimuth);
    // The clock is not averaged: it is the world's, to the minute.
    expect(evening.local - morning.local).toBe(1_200);
  });

  it('would strobe without the exposure, which is the bug this pins', () => {
    for (const y of PLACES) {
      const sky = sweep(y, 0, RAW_COUNT);
      expect(spread(sky.map((s) => s.ambient)), `latitude ${latitudeAt(y).toFixed(0)}`).toBeGreaterThan(0.5);
      expect(new Set(sky.map((s) => s.phase)).size).toBeGreaterThan(1);
    }
  });

  it('leaves the instant untouched, so nothing changes at a pace you can watch', () => {
    const t = 1_000_123;
    const y = 2048;
    const plain = skyState(t, X, y);
    const explicit = skyState(t, X, y, 0);
    expect(plain.warp).toBe(0);
    expect(explicit).toEqual(plain);
    // The very same ephemeris the sun, the compass and the shadows read.
    expect(plain.sun).toEqual(sunEphemeris(localMinutesAt(t, X), latitudeAt(y)));
    // And a warp of 1 reports itself, because the header says so.
    expect(skyState(t, X, y, 1).warp).toBe(1);
  });

  it('keeps the night veil off the screen, which is the layer that flashed', () => {
    /*
      The blink the owner saw was this overlay: `applyAtmosphere` paints
      `nightVeil(max(daylight, moonlight * 0.55))` over the whole map every frame.
      A still screenshot cannot show a strobe, so the proof is read from the veil
      itself — the alpha that covers the world, tick by tick.
    */
    for (const y of PLACES) {
      const veil = sweep(y, 1).map((s) => nightVeil(Math.max(s.daylight, s.moonlight * 0.55)).alpha);
      // A high-latitude winter day is genuinely dimmer — 6% of a night veil at
      // 59°N — and that is the season, not the sampler: what matters is that it
      // cannot step.
      expect(Math.max(...veil), `latitude ${latitudeAt(y).toFixed(0)}`).toBeLessThan(0.08);
      expect(jump(veil), `latitude ${latitudeAt(y).toFixed(0)}`).toBeLessThan(0.03);
      // Without the exposure the same ticks paint a night at full strength and
      // take it away again: the flash, in the numbers. A lunar month of ticks,
      // so a new moon is in the window and the veil reaches its ceiling.
      const raw = sweep(y, 0, RAW_COUNT).map((s) => nightVeil(Math.max(s.daylight, s.moonlight * 0.55)).alpha);
      expect(spread(raw), `latitude ${latitudeAt(y).toFixed(0)}`).toBeGreaterThan(0.4);
    }
  });

  it('draws no shadow for a light overhead, so a direction that does not exist is not drawn', () => {
    // A sun at 89° has no azimuth worth computing: its shade is a patch under the
    // feet. The strength fades over the last `SHADOW_ZENITH_FADE_DEG`, so nothing
    // pops at the threshold, and at warp no shadow is left to flip about.
    expect(shadowGeometry(89.5, 0, 1, false).strength).toBeLessThan(0.05);
    expect(shadowGeometry(45, 0, 1, false).strength).toBeGreaterThan(0.9);
    let previous = -Infinity;
    for (let alt = 90; alt >= 72; alt -= 2) {
      const strength = shadowGeometry(alt, 0, 1, false).strength;
      // As the light falls away from the zenith it lays more and more of a shadow.
      expect(strength).toBeGreaterThanOrEqual(previous - 1e-9);
      previous = strength;
    }
    // Below the band the shadow is fully cast again.
    expect(shadowGeometry(60, 0, 1, false).strength).toBeGreaterThan(0.95);
    expect(SKY_WARP.minShadowRun).toBeLessThan(SKY_WARP.fullShadowRun);
  });
});
