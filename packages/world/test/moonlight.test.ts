import { describe, expect, it } from 'vitest';
import {
  BODY, BodyWorld, MOON_FULL_ALTITUDE_DEG, WORLD, daylightFactor, findSpawn, latitudeAt, lightAt, localMinutesAt,
  moonEphemeris, moonIllumination, moonlightFactor, perceive, sightTilesOf, spawnBand, sunEphemeris,
  type Body, type BodySignal, type Ground,
} from '../src/index';

/**
 * The moon is one number, and the eyes obey it.
 *
 * Night sight used to be a constant — `SIGHT_NIGHT_TILES` on every night of every
 * world — while the sky already knew the phase and the altitude of the moon. A
 * new moon and a full moon over a body's head were the same darkness to the
 * person walking in it, which is not a simplified world, it is a second physics.
 * These tests pin the mechanism: one `moonlightFactor`, read by the sky, by the
 * grade of the screen and by the reach of the eyes.
 */

const spawns = new Map<number, ReturnType<typeof findSpawn>>();
function spawnOf(seed: number): ReturnType<typeof findSpawn> {
  let spawn = spawns.get(seed);
  if (!spawn) {
    spawn = findSpawn(seed);
    spawns.set(seed, spawn);
  }
  return spawn;
}

const bodies = new Map<number, Body>();
function bodyOf(seed = 5): Body {
  let body = bodies.get(seed);
  if (!body) {
    body = spawnBand(seed, spawnOf(seed), 0, new BodyWorld(seed))[0];
    bodies.set(seed, body);
  }
  return body;
}

/** Sun and moon over one body's own place, at one absolute simulated minute. */
function skyOf(body: Body, tick: number): { sunAltitude: number; moonAltitude: number; illum: number; daylight: number } {
  const local = localMinutesAt(tick, body.x);
  const latitude = latitudeAt(body.y);
  const sun = sunEphemeris(local, latitude);
  const moon = moonEphemeris(local, latitude);
  return {
    sunAltitude: sun.altitude,
    moonAltitude: moon.altitude,
    illum: moonIllumination(tick),
    daylight: daylightFactor(sun.altitude),
  };
}

/** The first minute of the next weeks that satisfies a predicate, searched deterministically. */
function tickWhere(body: Body, wants: (s: ReturnType<typeof skyOf>) => boolean): number {
  for (let minute = 0; minute < 60 * WORLD.MINUTES_PER_DAY; minute += 15) {
    if (wants(skyOf(body, minute))) return minute;
  }
  throw new Error('no such minute');
}

/** The first night: the sun well below the horizon. */
function nightWhere(body: Body, wants: (s: ReturnType<typeof skyOf>) => boolean): number {
  return tickWhere(body, (s) => s.sunAltitude < -15 && wants(s));
}

describe('the light of the moon is one function', () => {
  it('lights nothing below the horizon and everything at the top of its arc', () => {
    expect(moonlightFactor(-3, 1)).toBe(0);
    expect(moonlightFactor(0, 0.5)).toBeLessThan(0.05);
    expect(moonlightFactor(MOON_FULL_ALTITUDE_DEG, 1)).toBeCloseTo(1, 6);
    expect(moonlightFactor(80, 1)).toBeCloseTo(1, 6);
  });

  it('is the phase, not the date: a new moon gives nothing at any altitude', () => {
    for (const alt of [-10, 0, 10, 30, 60, 90]) expect(moonlightFactor(alt, 0)).toBe(0);
  });

  it('grows with the altitude and with the illuminated disc', () => {
    let last = -1;
    for (let alt = -5; alt <= MOON_FULL_ALTITUDE_DEG; alt += 1) {
      const now = moonlightFactor(alt, 0.8);
      expect(now).toBeGreaterThanOrEqual(last);
      last = now;
    }
    let lastIllum = -1;
    for (let illum = 0; illum <= 1; illum += 0.05) {
      const now = moonlightFactor(30, illum);
      expect(now).toBeGreaterThanOrEqual(lastIllum);
      lastIllum = now;
    }
  });

  it('stays inside 0..1 for any input', () => {
    for (const alt of [-90, -1, 0, 45, 90, 120]) {
      for (const illum of [-1, 0, 0.5, 1, 2]) {
        const v = moonlightFactor(alt, illum);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('the eyes read the moon the world lit', () => {
  it('sees further on a full moon night than on a new moon night, and never past noon', () => {
    const body = bodyOf();
    const full = nightWhere(body, (s) => s.illum > 0.97 && s.moonAltitude > 20);
    const dark = nightWhere(body, (s) => s.illum < 0.03);
    const noon = tickWhere(body, (s) => s.sunAltitude > 40);
    const fullSight = sightTilesOf(body, full);
    const darkSight = sightTilesOf(body, dark);
    const noonSight = sightTilesOf(body, noon);
    expect(darkSight).toBe(BODY.SIGHT_NIGHT_TILES);
    expect(fullSight).toBeGreaterThan(darkSight);
    // A moon is half of the dark-to-day adaptation, never daylight.
    expect(fullSight).toBeLessThan(noonSight);
    expect(noonSight).toBe(BODY.SIGHT_TILES);
    // And the light never leaves the range the sensor declares.
    for (const tick of [full, dark, noon]) {
      expect(lightAt(body, tick)).toBeGreaterThanOrEqual(0);
      expect(lightAt(body, tick)).toBeLessThanOrEqual(1);
    }
  });

  it('a body standing in the same place sees a figure on a full moon night that it cannot see on a new one', () => {
    const body = bodyOf();
    const full = nightWhere(body, (s) => s.illum > 0.97 && s.moonAltitude > 20);
    const dark = nightWhere(body, (s) => s.illum < 0.03);
    const flat: Ground = { tile: () => ({ height: 0 }) };
    const self = { id: 'me', x: 0, y: 0, heightM: body.heightM };
    const distance = (BODY.SIGHT_NIGHT_TILES + sightTilesOf(body, full)) / 2;
    const stranger: BodySignal = {
      id: 'stranger', x: distance, y: 0, level: 0, heightM: 1.75, sex: 'male', ageYears: 30,
      posture: 'standing', injury: 0, pregnancy: false, cry: 0, kin: null,
    };
    const onFullMoon = perceive(flat, self, [stranger], sightTilesOf(body, full));
    const onNewMoon = perceive(flat, self, [stranger], sightTilesOf(body, dark));
    expect(onFullMoon.bodies.map((b) => b.id)).toContain('stranger');
    expect(onNewMoon.bodies.map((b) => b.id)).not.toContain('stranger');
    // The distance sits between the two reachs, so the test cannot pass by luck.
    expect(distance).toBeGreaterThan(sightTilesOf(body, dark));
    expect(distance).toBeLessThan(sightTilesOf(body, full));
  });
});
