import { WORLD } from './params';

export interface WorldClock {
  totalMinutes: number;
  year: number;
  dayOfYear: number;
  hour: number;
  minute: number;
  season: 'spring' | 'summer' | 'autumn' | 'winter';
  /** 0 at midnight, 0.5 at noon. */
  dayFraction: number;
}

const DEG = Math.PI / 180;

export function worldTime(totalMinutes: number): WorldClock {
  const m = Math.max(0, totalMinutes + WORLD.EPOCH_MINUTES);
  const minutesOfYear = m % WORLD.MINUTES_PER_YEAR;
  const year = 1 + Math.floor(m / WORLD.MINUTES_PER_YEAR);
  const dayOfYear = 1 + Math.floor(minutesOfYear / WORLD.MINUTES_PER_DAY);
  const minutesOfDay = minutesOfYear % WORLD.MINUTES_PER_DAY;
  const hour = Math.floor(minutesOfDay / 60);
  const minute = Math.floor(minutesOfDay % 60);
  const dayFraction = minutesOfDay / WORLD.MINUTES_PER_DAY;
  const season = dayOfYear < 79 || dayOfYear >= 355 ? 'winter' : dayOfYear < 172 ? 'spring' : dayOfYear < 265 ? 'summer' : 'autumn';
  return { totalMinutes: m, year, dayOfYear, hour, minute, season, dayFraction };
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
  const decl = -23.44 * Math.cos((2 * Math.PI * (c.dayOfYear + 10)) / WORLD.DAYS_PER_YEAR);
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

export function moonEphemeris(totalMinutes: number, latitudeDeg: number): Ephemeris {
  const c = worldTime(totalMinutes);
  const phase = moonPhase(totalMinutes);
  const decl = -23.44 * Math.cos((2 * Math.PI * (c.dayOfYear + 10)) / WORLD.DAYS_PER_YEAR + 0.35) * 0.85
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
