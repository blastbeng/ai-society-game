import { describe, expect, it } from 'vitest';
import {
  WORLD, forcingAt, forcingCentre, stormCentreAt, stormForcings, stormInBucket, stormsBorn, weatherAt,
} from '../src';

/**
 * A storm is weather that travels.
 *
 * The contract is the mechanism's, not a catalogue's: a storm is four
 * perturbations of one air, sharing a centre that moves with the wind, so the
 * sky over a place changes because the storm came to it and then went on. What
 * is checked here is that motion, that the world's own storms are a function of
 * the seed and of the air, and that nothing in the mechanism needs a name for a
 * weather or a table of disasters.
 */

const SEED = 7_331;
const SPAWN = { x: 1_200, y: 2_400 };

function storm(overrides: Partial<Parameters<typeof stormForcings>[0]> = {}) {
  return {
    id: 'storm-test',
    x: SPAWN.x,
    y: SPAWN.y,
    from: 1_000,
    until: 1_000 + 240,
    radiusTiles: 40,
    strength: 0.8,
    driftTilesPerHour: 20,
    bearing: 0,
    by: 'test',
    ...overrides,
  };
}

describe('a storm is one air, in four fields, with a centre that moves', () => {
  it('becomes four records of one system, and no record names a weather', () => {
    const records = stormForcings(storm());
    expect(records).toHaveLength(4);
    expect(new Set(records.map((r) => r.field)).size).toBe(4);
    // The four are one system: dropping the storm drops all of them.
    expect(new Set(records.map((r) => r.system))).toEqual(new Set(['storm-test']));
    expect(new Set(records.map((r) => r.id)).size).toBe(4);
    // Every record is a difference in a physical unit, never a kind of weather.
    for (const r of records) expect(Number.isFinite(r.delta)).toBe(true);
    expect(records.find((r) => r.field === 'wind')!.delta).toBeGreaterThan(0);
    expect(records.find((r) => r.field === 'precipitation')!.delta).toBeGreaterThan(0);
    expect(records.find((r) => r.field === 'humidity')!.delta).toBeGreaterThan(0);
    // A storm is cloud: it takes the sun off the ground it crosses.
    expect(records.find((r) => r.field === 'temperature')!.delta).toBeLessThan(0);
  });

  it('travels at its own pace, and the centre is where the air is at that minute', () => {
    const s = storm();
    expect(stormCentreAt(s, s.from)).toEqual({ x: s.x, y: s.y });
    const after2h = stormCentreAt(s, s.from + 120);
    expect(after2h.x).toBeCloseTo(s.x + 40, 6);
    expect(after2h.y).toBeCloseTo(s.y, 6);
    // The same centre the perturbation itself reads.
    const centre = forcingCentre(stormForcings(s)[0], s.from + 120);
    expect(centre.x).toBeCloseTo(after2h.x, 6);
    expect(centre.y).toBeCloseTo(after2h.y, 6);
  });

  it('is felt where it stands, and the place it has left is the planet’s air again', () => {
    const s = storm();
    const records = stormForcings(s);

    const atBirthNow = forcingAt(records, s.x, s.y, s.from + 5);
    expect(atBirthNow.wind).toBeGreaterThan(0);
    expect(atBirthNow.precipitation).toBeGreaterThan(0);

    // Three hours on: the centre is 60 tiles away, past the storm's own radius,
    // so the ground it was born over is no longer under it.
    const gone = forcingAt(records, s.x, s.y, s.from + 180);
    expect(gone.wind).toBe(0);
    expect(gone.precipitation).toBe(0);

    const arrived = stormCentreAt(s, s.from + 180);
    const there = forcingAt(records, arrived.x, arrived.y, s.from + 180);
    expect(there.wind).toBeGreaterThan(0);
    expect(there.precipitation).toBeGreaterThan(0);
  });

  it('is in the air the weather model reads: wind, rain and cold at once', () => {
    const s = storm();
    const records = stormForcings(s);
    const minute = s.from + 10;
    const calm = weatherAt(SEED, minute, s.x, s.y);
    const under = weatherAt(SEED, minute, s.x, s.y, undefined, records);
    expect(under.windSpeed).toBeGreaterThan(calm.windSpeed);
    expect(under.precipitation).toBeGreaterThan(calm.precipitation - 1e-9);
    expect(under.cloud).toBeGreaterThanOrEqual(calm.cloud);
    // A storm carries its own sky with it: rain never falls out of a clear one.
    expect(under.precipitation).toBeGreaterThan(0);
    expect(under.temperature).toBeLessThanOrEqual(calm.temperature + 1e-9);
  });

  it('is a pure function of the seed: the same hour carries the same storm', () => {
    const a = stormInBucket(SEED, 4_242, SPAWN);
    const b = stormInBucket(SEED, 4_242, SPAWN);
    expect(a).toEqual(b);
    if (a) {
      expect(a.by).toBe('world');
      expect(a.id).toBe(`storm-${SEED.toString(36)}-4242`);
      expect(a.until - a.from).toBe(WORLD.STORM_MINUTES);
    }
  });

  it('is born only in air that can carry one, and never outruns the ground', () => {
    const storms = stormsBorn(SEED, 0, 20 * 1440, SPAWN);
    expect(storms.length).toBeGreaterThan(0);
    for (const s of storms) {
      // The gate is the air's own number: a storm whose birth air was stable
      // would be a storm invented by the mechanism and not by the world.
      const air = weatherAt(SEED, s.from, s.x, s.y);
      expect(air.instability).toBeGreaterThanOrEqual(WORLD.STORM_BIRTH_INSTABILITY);
      expect(s.strength).toBeGreaterThanOrEqual(WORLD.STORM_STRENGTH_MIN - 1e-9);
      expect(s.strength).toBeLessThanOrEqual(1);
      expect(s.driftTilesPerHour).toBeGreaterThan(0);
      expect(s.driftTilesPerHour).toBeLessThanOrEqual(WORLD.STORM_DRIFT_MAX_TILES_H);
      expect(s.radiusTiles).toBeGreaterThan(0);
      // It is born inside the region the world is lived in, not anywhere at all.
      expect(Math.hypot(s.x - SPAWN.x, s.y - SPAWN.y)).toBeLessThanOrEqual(WORLD.STORM_REACH_TILES + 1);
      // A storm outlives the bucket it was born in: a world cannot raise the same
      // one twice because the clock crossed its hour.
      expect(s.until - s.from).toBeGreaterThan(WORLD.STORM_BUCKET_MINUTES);
    }
  });

  it('does not fill the sky: quiet hours are still the rule', () => {
    const buckets = 20 * 24; // twenty days, one bucket an hour
    const storms = stormsBorn(SEED, 0, 20 * 1440, SPAWN);
    // Not every hour, and not a world where weather never comes.
    expect(storms.length).toBeLessThan(buckets * 0.35);
    expect(storms.length).toBeGreaterThan(0);
    // Births are in order and never two on the same bucket.
    const born = storms.map((s) => s.from);
    expect([...born].sort((x, y) => x - y)).toEqual(born);
    expect(new Set(born).size).toBe(born.length);
  });

  it('walks the same season the same way in another world of the same seed', () => {
    const a = stormsBorn(SEED, 0, 6 * 1440, SPAWN);
    const b = stormsBorn(SEED, 0, 6 * 1440, SPAWN);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    // A different seed is a different weather, not a relabelled one.
    const other = stormsBorn(SEED + 1, 0, 6 * 1440, SPAWN);
    expect(JSON.stringify(other)).not.toBe(JSON.stringify(a));
  });
});
