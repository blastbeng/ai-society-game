import { describe, expect, it } from 'vitest';
import { WORLD, worldTime } from '@ais/world';
import { SHADOW_MAX_LENGTH, skyState, shadowGeometry } from '../src/render/sky';

const NOON = WORLD.MINUTES_PER_DAY / 2 - WORLD.EPOCH_MINUTES;
const MIDNIGHT = WORLD.MINUTES_PER_DAY - WORLD.EPOCH_MINUTES;

describe('shadows come from the ephemeris, per object', () => {
  it('points away from the light source on all eight compass directions', () => {
    for (let az = 0; az < 360; az += 45) {
      const g = shadowGeometry(35, az, 1, false);
      const rad = (az * Math.PI) / 180;
      // The shadow direction is the negative of the azimuth vector, flattened
      // into the isometric ground plane.
      expect(g.dirX).toBeCloseTo(-Math.sin(rad), 9);
      expect(g.dirY).toBeCloseTo(Math.cos(rad), 9);
      expect(g.dirX * Math.sin(rad) + g.dirY * -Math.cos(rad)).toBeLessThan(0.0001);
    }
    // Azimuth 0 = north: the shadow falls south, i.e. down-screen.
    const north = shadowGeometry(30, 0, 1, false);
    expect(north.dirY).toBeGreaterThan(0.9);
  });

  it('lengthens as the source drops and shortens at noon', () => {
    const noon = shadowGeometry(70, 180, 1, false);
    const afternoon = shadowGeometry(30, 250, 1, false);
    const sunset = shadowGeometry(6, 280, 1, false);
    expect(noon.length).toBeLessThan(afternoon.length);
    expect(afternoon.length).toBeLessThan(sunset.length);
    expect(sunset.length).toBeLessThanOrEqual(SHADOW_MAX_LENGTH);
    for (let alt = 2; alt < 80; alt += 1) {
      expect(shadowGeometry(alt + 1, 90, 1, false).length)
        .toBeLessThanOrEqual(shadowGeometry(alt, 90, 1, false).length + 1e-9);
    }
  });

  it('disappears when the source is below the horizon or the moon is new', () => {
    expect(shadowGeometry(-4, 90, 1, false).active).toBe(false);
    expect(shadowGeometry(30, 90, 0, true).active).toBe(false);
    expect(shadowGeometry(30, 90, 0.02, true).active).toBe(false);
    expect(shadowGeometry(30, 90, 1, false).active).toBe(true);
    // Lunar shadows are weaker than solar ones at the same altitude.
    expect(shadowGeometry(30, 90, 1, true).strength)
      .toBeLessThan(shadowGeometry(30, 90, 1, false).strength);
  });

  it('keeps opacity in 0..1 and never produces NaN', () => {
    for (let alt = -20; alt <= 90; alt += 1) {
      for (const lunar of [false, true]) {
        const g = shadowGeometry(alt, (alt * 7) % 360, 0.7, lunar);
        expect(Number.isFinite(g.length)).toBe(true);
        expect(Number.isFinite(g.dirX)).toBe(true);
        expect(Number.isFinite(g.angle)).toBe(true);
        expect(g.strength).toBeGreaterThanOrEqual(0);
        expect(g.strength).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('one voice for sky, compass, header and ground', () => {
  it('lights the world from the sun at noon and from the moon at night', () => {
    const noon = skyState(NOON + WORLD.MINUTES_PER_YEAR * 0.4, 100, 300);
    expect(noon.source).toBe('sun');
    expect(noon.daylight).toBeGreaterThan(0.9);
    expect(noon.shadow.active).toBe(true);
    expect(noon.phase).toBe('day');
    const midnight = skyState(MIDNIGHT + WORLD.MINUTES_PER_YEAR * 0.4, 100, 300);
    expect(midnight.source).not.toBe('sun');
    expect(midnight.daylight).toBe(0);
    expect(midnight.ambient).toBeLessThan(0.4);
  });

  it('has no shadow at midnight on a new moon and cold lunar shadows on a full one', () => {
    // `null`, not 0: the world's epoch is mid-year, so a tick near the start of
    // the year is a *negative* number of minutes and "not found" must not be
    // confused with "found at a small value".
    let newMoonNight: number | null = null;
    let fullMoonNight: number | null = null;
    for (let d = 0; d < 40; d++) {
      const base = d * WORLD.MINUTES_PER_DAY + MIDNIGHT;
      const p = skyState(base, 0, 0).moonIllumination;
      if (p < 0.03) newMoonNight = base;
      if (p > 0.97) fullMoonNight = base;
    }
    expect(newMoonNight).not.toBeNull();
    expect(fullMoonNight).not.toBeNull();
    expect(skyState(newMoonNight!, 0, 0).shadow.active).toBe(false);
    const full = skyState(fullMoonNight!, 0, 0);
    if (full.moon.altitude > 2) {
      expect(full.shadow.active).toBe(true);
      expect(full.shadow.strength).toBeLessThanOrEqual(0.45);
    }
  });

  it('moves the local clock, and therefore the light, with longitude', () => {
    const west = skyState(NOON, -2000, 0);
    const east = skyState(NOON, 2000, 0);
    expect(worldTime(east.local).hour).toBeGreaterThanOrEqual(worldTime(west.local).hour);
    expect(east.local).toBeGreaterThan(west.local);
  });

  it('keeps sun and moon mutually consistent over a whole day', () => {
    for (let m = 0; m < WORLD.MINUTES_PER_DAY; m += 15) {
      const s = skyState(m, 0, 0);
      expect(s.sun.altitude).toBeGreaterThanOrEqual(-90);
      expect(s.sun.altitude).toBeLessThanOrEqual(90);
      expect(s.moon.altitude).toBeGreaterThanOrEqual(-90);
      expect(s.moon.altitude).toBeLessThanOrEqual(90);
      expect(s.moonIllumination).toBeGreaterThanOrEqual(0);
      expect(s.moonIllumination).toBeLessThanOrEqual(1);
      expect(s.ambient).toBeGreaterThanOrEqual(0.05);
      expect(s.ambient).toBeLessThanOrEqual(1);
      if (s.sun.altitude > 0) expect(s.source).toBe('sun');
    }
  });
});
