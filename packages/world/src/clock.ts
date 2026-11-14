import { WORLD } from './params';

export interface WorldClock {
  /** Planet minutes since the world's own epoch (tick 0 plus `WORLD.EPOCH_MINUTES`). */
  totalMinutes: number;
  /**
   * The world's own calendar, counted from its genesis: the first tick of a world
   * is **year 1, day 1**, whatever season the planet happens to be in. A world
   * reset is a world born again, so the date it shows starts again from the
   * beginning — which is the only reading of "reset" that does not leave a
   * thirty-week-old number on a world that has lived nothing.
   */
  year: number;
  dayOfYear: number;
  hour: number;
  minute: number;
  season: 'spring' | 'summer' | 'autumn' | 'winter';
  /** 0 at midnight, 0.5 at noon. */
  dayFraction: number;
  /**
   * The planet's own day of its orbital year (1-based, from `EPOCH_DAY_OF_YEAR`):
   * what the sun, the moon and the seasonal temperature cycle read. The calendar
   * of a world and the position of the planet in its orbit are two different
   * things, and confusing them made a freshly reset world say "day 172".
   */
  orbitalDay: number;
}

const DEG = Math.PI / 180;

export function worldTime(totalMinutes: number): WorldClock {
  // Two clocks, both deterministic in the same number:
  //  • the *civil* one is the age of this world — it starts at year 1, day 1 and
  //    advances one day per `MINUTES_PER_DAY` of simulated time;
  //  • the *physical* one is where the planet is on its orbit and at what hour.
  //    It keeps the epoch (`EPOCH_DAY_OF_YEAR`, `EPOCH_MINUTES`), because a world
  //    that starts at midnight in winter kills a band of naked bodies before it
  //    has a season to learn anything, and because the sun, the moon, the seasons
  //    and the weather are functions of the planet's position, never of a label.
  // The planet's clock is clamped at its epoch (time before the world began is
  // the first instant of it), and the world's age is what is left above that
  // epoch: the two readings move together, one day apiece, from tick 0.
  const planet = Math.max(0, totalMinutes + WORLD.EPOCH_MINUTES);
  // The civil days are counted between two midnights, as a calendar is: the day
  // of the birth of a world is the day that contains its first tick (a short
  // one when the world is born at six in the morning), and every following day
  // begins when the planet's own clock passes midnight — the same instant the
  // hour in the header goes back to 00:00, so the two readings never disagree.
  const day = Math.floor(planet / WORLD.MINUTES_PER_DAY) - Math.floor(WORLD.EPOCH_MINUTES / WORLD.MINUTES_PER_DAY);
  const year = 1 + Math.floor(day / WORLD.DAYS_PER_YEAR);
  const dayOfYear = 1 + (day % WORLD.DAYS_PER_YEAR);
  const orbitalDay = 1 + Math.floor((planet % WORLD.MINUTES_PER_YEAR) / WORLD.MINUTES_PER_DAY);
  const minutesOfDay = planet % WORLD.MINUTES_PER_DAY;
  const hour = Math.floor(minutesOfDay / 60);
  const minute = Math.floor(minutesOfDay % 60);
  const dayFraction = minutesOfDay / WORLD.MINUTES_PER_DAY;
  const season = orbitalDay < 79 || orbitalDay >= 355 ? 'winter' : orbitalDay < 172 ? 'spring' : orbitalDay < 265 ? 'summer' : 'autumn';
  return { totalMinutes: planet, year, dayOfYear, hour, minute, season, dayFraction, orbitalDay };
}

/** Local solar time drifts with longitude (x). Moving east makes the day later. */
export function localMinutesAt(totalMinutes: number, x: number): number {
  return totalMinutes + (x / WORLD.PLANET_LAT_PERIOD_TILES) * WORLD.MINUTES_PER_DAY;
}

export interface Ephemeris {
  altitude: number;
  azimuth: number;
  /** -1 below horizon, +1 at zenith. */
  up: number;
}

function horizontal(latitudeDeg: number, declinationDeg: number, hourAngleDeg: number): Ephemeris {
  const phi = latitudeDeg * DEG;
  const dec = declinationDeg * DEG;
  const H = hourAngleDeg * DEG;
  const sinAlt = Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H);
  const altitude = Math.asin(Math.max(-1, Math.min(1, sinAlt))) / DEG;
  const east = -Math.cos(dec) * Math.sin(H);
  const north = Math.sin(dec) * Math.cos(phi) - Math.cos(dec) * Math.sin(phi) * Math.cos(H);
  let azimuth = Math.atan2(east, north) / DEG;
  if (azimuth < 0) azimuth += 360;
  return { altitude, azimuth, up: sinAlt };
}

export function sunEphemeris(totalMinutes: number, latitudeDeg: number): Ephemeris {
  const c = worldTime(totalMinutes);
  const decl = -23.44 * Math.cos((2 * Math.PI * (c.orbitalDay + 10)) / WORLD.DAYS_PER_YEAR);
  // The hour is continuous, not the integer minute: the sun and the shadows must
  // move smoothly at every tick rate, including a 0.2-minute-per-second day.
  const hm = (c.totalMinutes % WORLD.MINUTES_PER_DAY) / 60;
  const hourAngle = (hm - 12) * 15;
  return horizontal(latitudeDeg, decl, hourAngle);
}

/** 0 = new moon, 0.5 = full moon. */
export function moonPhase(totalMinutes: number): number {
  const days = (totalMinutes + WORLD.EPOCH_MINUTES) / WORLD.MINUTES_PER_DAY;
  const p = days / WORLD.SYNODIC_MONTH_DAYS;
  return p - Math.floor(p);
}

export function moonIllumination(totalMinutes: number): number {
  return (1 - Math.cos(2 * Math.PI * moonPhase(totalMinutes))) / 2;
}

/**
 * How much light the moon actually puts on the ground, 0..1.
 *
 * **One function for the whole game.** The ambient of the sky, the night grade
 * of the interface and the reach of the eyes in `body.ts` all read this and
 * nothing else, so the ground is exactly as dark as the eyes say it is and a
 * body sees as far as it could see. The light of a moon is the fraction of its
 * disc that is lit (`moonIllumination`) times how high it stands: below the
 * horizon it lights nothing at all — a set moon is not a lamp — and it reaches
 * its full effect at `MOON_FULL_ALTITUDE_DEG`, low over the treetops.
 *
 * Before this function existed the sky lit the ground from a moon that had
 * already set and the night grade used a second, different formula. A full moon
 * over a body's head is the brightest night the world has; a new moon is the
 * darkest, and that is the glass the eyes look through.
 */
export const MOON_FULL_ALTITUDE_DEG = 18;

export function moonlightFactor(moonAltitudeDeg: number, illumination: number): number {
  const t = Math.max(0, Math.min(1, (moonAltitudeDeg + 2) / (MOON_FULL_ALTITUDE_DEG + 2)));
  const ramp = t * t * (3 - 2 * t);
  return Math.max(0, Math.min(1, illumination)) * ramp;
}

export function moonEphemeris(totalMinutes: number, latitudeDeg: number): Ephemeris {
  const c = worldTime(totalMinutes);
  const phase = moonPhase(totalMinutes);
  const decl = -23.44 * Math.cos((2 * Math.PI * (c.orbitalDay + 10)) / WORLD.DAYS_PER_YEAR + 0.35) * 0.85
    + 5.1 * Math.sin((2 * Math.PI * (totalMinutes + WORLD.EPOCH_MINUTES)) / (27.32 * WORLD.MINUTES_PER_DAY));
  const hm = (c.totalMinutes % WORLD.MINUTES_PER_DAY) / 60;
  const hourAngle = (hm - 12) * 15 - 360 * phase;
  return horizontal(latitudeDeg, decl, hourAngle);
}

/** Ambient light factor, 0 at night, 1 in full day. */
export function daylightFactor(sunAltitude: number): number {
  const t = (sunAltitude + 5) / 13;
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return t * t * (3 - 2 * t);
}

export function timeOfDayLabel(hour: number): string {
  if (hour < 5) return 'night';
  if (hour < 7) return 'dawn';
  if (hour < 11) return 'morning';
  if (hour < 14) return 'noon';
  if (hour < 18) return 'afternoon';
  if (hour < 21) return 'evening';
  return 'night';
}
