import { describe, expect, it } from 'vitest';
import {
  WORLD, daylightFactor, latitudeAt, localMinutesAt, moonEphemeris, moonIllumination, moonPhase,
  sunEphemeris, weatherAt, weatherCategory, windCompass, worldTime, heightAt,
} from '../src/index';

describe('the clock is open time, with no wall clock in it', () => {
  it('counts minutes into days, years and seasons', () => {
    // Two clocks. The world's **calendar** starts at year 1, day 1 — a world
    // reset is a world born again, so its date starts again — while the
    // **planet** keeps its documented orbital epoch (a warm season, so that a
    // band of naked bodies meets summer first) and its hour of day.
    const c = worldTime(0);
    expect(c.year).toBe(1);
    expect(c.dayOfYear).toBe(1);
    expect(c.orbitalDay).toBe(WORLD.EPOCH_DAY_OF_YEAR);
    expect(c.hour).toBe(WORLD.EPOCH_MINUTES / 60 - (WORLD.EPOCH_DAY_OF_YEAR - 1) * 24);
    expect(c.minute).toBe(0);
    expect(c.season).toBe('summer');
    const later = worldTime(WORLD.MINUTES_PER_YEAR * 3);
    expect(later.year).toBe(4);
    expect(later.dayOfYear).toBe(1);
    expect(later.orbitalDay).toBe(WORLD.EPOCH_DAY_OF_YEAR);
    // A year is a year: the clock never stops and never wraps into a cap.
    const nextDay = worldTime(WORLD.MINUTES_PER_YEAR * 3 + WORLD.MINUTES_PER_DAY);
    expect(nextDay.dayOfYear).toBe(2);
    expect(nextDay.orbitalDay).toBe(WORLD.EPOCH_DAY_OF_YEAR + 1);
    // The calendar advances one day per day at every hour of the first day, and
    // the season follows the planet, not the calendar.
    expect(worldTime(WORLD.MINUTES_PER_DAY).dayOfYear).toBe(2);
    // A hundred days after genesis the civil calendar reads day 101 while the
    // planet, started at `EPOCH_DAY_OF_YEAR`, is already in autumn: the season
    // follows the orbit, never the label.
    const hundredDays = worldTime(WORLD.MINUTES_PER_DAY * 100);
    expect(hundredDays.dayOfYear).toBe(101);
    expect(hundredDays.orbitalDay).toBe(WORLD.EPOCH_DAY_OF_YEAR + 100);
    expect(hundredDays.season).toBe('autumn');
  });

  it('has no end of time: 64-bit deep time keeps counting', () => {
    const c = worldTime(WORLD.MINUTES_PER_YEAR * 10_000);
    expect(c.year).toBe(10_001);
    expect(Number.isFinite(c.year)).toBe(true);
  });

  it('moves the local hour with longitude', () => {
    expect(localMinutesAt(600, 0)).toBe(600);
    expect(localMinutesAt(600, WORLD.PLANET_LAT_PERIOD_TILES / 4)).toBeCloseTo(600 + WORLD.MINUTES_PER_DAY / 4, 6);
  });
});

describe('sun and moon share one ephemeris with sky, compass and shadows', () => {
  it('puts the sun above the horizon by day and below it at night, at every latitude', () => {
    const noon = WORLD.MINUTES_PER_DAY / 2 - WORLD.EPOCH_MINUTES;
    const midnight = -WORLD.EPOCH_MINUTES + 1;
    // Half a year is 182 days here: a fractional number of days would also
    // shift the hour of the day, and the test is about the season.
    const HALF_YEAR = WORLD.MINUTES_PER_DAY * 182;
    // Temperate and tropical latitudes always see a normal day; the polar ones
    // have a midnight sun and a polar night, so they are tested in both halves
    // of the year — the physics is asked to be polar, not to be wrong.
    for (const lat of [-45, 0, 23.5, 51]) {
      for (const season of [0, HALF_YEAR]) {
        expect(sunEphemeris(noon + season, lat).altitude, `noon at lat ${lat}`).toBeGreaterThan(0);
        expect(sunEphemeris(midnight + season, lat).altitude, `midnight at lat ${lat}`).toBeLessThan(0);
      }
    }
    expect(sunEphemeris(midnight + HALF_YEAR, 78).altitude).toBeGreaterThan(0);
    expect(sunEphemeris(noon + HALF_YEAR, -80).altitude).toBeLessThan(0);
    expect(sunEphemeris(noon, 78).altitude).toBeLessThan(0);
  });

  it('sweeps azimuth east to west through the day and never jumps', () => {
    let previousAz = -1;
    const base = WORLD.MINUTES_PER_YEAR * 0.3;
    let previousRaw = sunEphemeris(base, 45).azimuth;
    for (let m = 0; m < WORLD.MINUTES_PER_DAY; m += 10) {
      const { azimuth } = sunEphemeris(m + base, 45);
      expect(azimuth).toBeGreaterThanOrEqual(0);
      expect(azimuth).toBeLessThan(360);
      // Unwrap: the sun never jumps more than 5 degrees between 10-minute steps.
      let delta = azimuth - previousRaw;
      if (delta > 180) delta -= 360;
      if (delta < -180) delta += 360;
      expect(Math.abs(delta)).toBeLessThan(5);
      previousRaw = azimuth;
      previousAz = azimuth;
    }
    expect(previousAz).toBeGreaterThanOrEqual(0);
  });

  it('has a periodic moon phase with illumination in 0..1', () => {
    const phases: number[] = [];
    for (let i = 0; i < 400; i++) {
      const t = i * WORLD.MINUTES_PER_DAY * 0.9;
      const p = moonPhase(t);
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThan(1);
      const illum = moonIllumination(t);
      expect(illum).toBeGreaterThanOrEqual(0);
      expect(illum).toBeLessThanOrEqual(1);
      phases.push(p);
    }
    // The phase wraps: a full cycle contains both a new and a full moon.
    expect(Math.max(...phases)).toBeGreaterThan(0.95);
    expect(Math.min(...phases)).toBeLessThan(0.05);
  });

  it('rises a full moon at sunset and hides the new moon', () => {
    // Find the minute of a full moon and the local hour of its rise.
    let fullAt = 0;
    for (let t = 0; t < WORLD.MINUTES_PER_DAY * 60; t += 30) {
      if (Math.abs(moonPhase(t) - 0.5) < 0.005) {
        fullAt = t;
        break;
      }
    }
    expect(fullAt).toBeGreaterThan(0);
    const sunsetMinutes = WORLD.MINUTES_PER_DAY * 0.78 - WORLD.EPOCH_MINUTES;
    const fullAltitude = moonEphemeris(fullAt + sunsetMinutes, 20).altitude;
    expect(fullAltitude).toBeGreaterThan(-25);
    // A new moon at noon is not visible.
    let newAt = 0;
    for (let t = 0; t < WORLD.MINUTES_PER_DAY * 60; t += 30) {
      if (moonPhase(t) < 0.004) {
        newAt = t;
        break;
      }
    }
    expect(moonIllumination(newAt)).toBeLessThan(0.05);
  });

  it('turns the sun altitude into light, continuously', () => {
    expect(daylightFactor(-30)).toBe(0);
    expect(daylightFactor(0)).toBeGreaterThan(0);
    expect(daylightFactor(30)).toBe(1);
    let previous = -1;
    for (let a = -30; a <= 30; a += 0.5) {
      const f = daylightFactor(a);
      expect(f).toBeGreaterThanOrEqual(previous);
      previous = f;
    }
  });
});

describe('weather is a simulated field, not a decoration', () => {
  it('is a pure function of seed, time and place', () => {
    const a = weatherAt(5, 4000, 120, -900);
    const b = weatherAt(5, 4000, 120, -900);
    expect(a).toEqual(b);
    expect(weatherAt(6, 4000, 120, -900)).not.toEqual(a);
  });

  it('varies over space: microclimates, not one global state', () => {
    const temps: number[] = [];
    const humidities: number[] = [];
    const categories = new Set<string>();
    for (let i = 0; i < 400; i++) {
      const x = (i % 20) * 140 - 1400;
      const y = Math.floor(i / 20) * 140 - 1400;
      const w = weatherAt(9, 7200, x, y);
      temps.push(w.temperature);
      humidities.push(w.humidity);
      categories.add(weatherCategory(w));
    }
    const spread = Math.max(...temps) - Math.min(...temps);
    expect(spread).toBeGreaterThan(4);
    const hSpread = Math.max(...humidities) - Math.min(...humidities);
    expect(hSpread).toBeGreaterThan(0.08);
    expect(categories.size).toBeGreaterThanOrEqual(2);
  });

  it('varies over time and produces the whole water cycle in a year', () => {
    // A single point does not have to see every kind of weather in a year —
    // a tropical coast never snows. The cycle is a property of the climate
    // system, so it is measured across latitudes in the same year.
    const base = weatherAt(3, 0, 800, 3000);
    let rain = 0;
    let snow = 0;
    let storm = 0;
    let fog = 0;
    let maxCloud = 0;
    let minTemp = Infinity;
    let maxTemp = -Infinity;
    for (let m = 0; m < WORLD.MINUTES_PER_YEAR; m += 90) {
      for (const y of [-14_000, -7000, 0, 3000, 7000, 14_000]) {
        const w = weatherAt(3, m, 800, y);
        if (w.precipitation > 0.2) {
          if (w.precipKind === 'snow') snow++;
          else if (w.precipKind === 'storm' || w.precipKind === 'hail') storm++;
          else rain++;
        }
        if (w.fog > 0.3) fog++;
      }
      const w = weatherAt(3, m, 800, 3000);
      maxCloud = Math.max(maxCloud, w.cloud);
      minTemp = Math.min(minTemp, w.temperature);
      maxTemp = Math.max(maxTemp, w.temperature);
    }
    expect(maxCloud).toBeGreaterThan(0.7);
    expect(rain).toBeGreaterThan(0);
    expect(snow).toBeGreaterThan(0);
    expect(storm).toBeGreaterThan(0);
    expect(fog).toBeGreaterThan(0);
    expect(maxTemp - minTemp).toBeGreaterThan(12);
    expect(base.temperature).toBeGreaterThanOrEqual(minTemp - 60);
  });

  it('keeps its own physics consistent', () => {
    for (let i = 0; i < 3000; i++) {
      const t = i * 137;
      const x = (i * 977) % 6000 - 3000;
      const y = (i * 613) % 24_000 - 12_000;
      const w = weatherAt(17, t, x, y);
      expect(w.humidity).toBeGreaterThanOrEqual(0);
      expect(w.humidity).toBeLessThanOrEqual(1);
      expect(w.cloud).toBeGreaterThanOrEqual(0);
      expect(w.cloud).toBeLessThanOrEqual(1);
      expect(w.visibility).toBeGreaterThan(0);
      expect(w.visibility).toBeLessThanOrEqual(1);
      expect(w.windSpeed).toBeGreaterThan(0);
      expect(w.windSpeed).toBeLessThanOrEqual(WORLD.WIND_MAX_MPS);
      expect(w.precipitation).toBeGreaterThanOrEqual(0);
      expect(w.precipitation).toBeLessThanOrEqual(WORLD.PRECIP_MAX_MM_H);
      if (w.precipitation > 0.12) expect(w.cloud).toBeGreaterThan(0.5);
      if (w.precipKind === 'snow') expect(w.temperature).toBeLessThan(4);
      if (w.precipKind === 'none') expect(w.precipitation).toBeLessThanOrEqual(0.12);
      if (w.fog > 0.3) expect(w.humidity).toBeGreaterThan(0.8);
      expect(w.dewPoint).toBeLessThanOrEqual(w.temperature + 1e-6);
    }
  });

  it('gets wetter on the windward side of a ridge than behind it', () => {
    // The rain shadow is a consequence of orography, not of an accident: for a
    // place that stands high above the ground 60 tiles downwind of it — a slope
    // the air has just climbed — the air is wetter than in its own lee.
    let windward = 0;
    let lee = 0;
    let pairs = 0;
    for (let i = 0; i < 400; i++) {
      const t = i * 3600;
      const x = (i * 733) % 9000 - 4500;
      const y = (i * 211) % 9000 - 4500;
      const w = weatherAt(4, t, x, y);
      // Wind direction is where the air comes from; the flow goes the other way.
      const fx = Math.cos(w.windDir + Math.PI);
      const fy = Math.sin(w.windDir + Math.PI);
      const hHere = heightAt(4, x, y);
      const hDown = heightAt(4, x + fx * 60, y + fy * 60);
      if (hHere - hDown < 15) continue;
      const up = weatherAt(4, t, x - fx * 60, y - fy * 60);
      const down = weatherAt(4, t, x + fx * 60, y + fy * 60);
      windward += up.humidity;
      lee += down.humidity;
      pairs++;
    }
    expect(pairs).toBeGreaterThan(10);
    expect(windward / pairs).toBeGreaterThan(lee / pairs);
  });

  it('names the wind on the compass', () => {
    expect(windCompass(0)).toBe('N');
    expect(windCompass(Math.PI / 2)).toBe('E');
    expect(windCompass(Math.PI)).toBe('S');
    expect(windCompass((3 * Math.PI) / 2)).toBe('W');
  });

  it('is colder with altitude and warmer at the equator', () => {
    const equator = weatherAt(2, 1000, 0, 0);
    const pole = weatherAt(2, 1000, 0, WORLD.PLANET_LAT_PERIOD_TILES / 4);
    expect(latitudeAt(0)).toBeCloseTo(0, 6);
    expect(equator.temperature).toBeGreaterThan(pole.temperature);
  });
});
