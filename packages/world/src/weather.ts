import { WORLD } from './params';
import { clamp, fbm, smoothstep } from './noise';
import { heightAt, latitudeAt, sampleTerrain } from './terrain';
import { localMinutesAt, worldTime } from './clock';

export type PrecipKind = 'none' | 'rain' | 'snow' | 'storm' | 'hail';

export interface Weather {
  temperature: number;
  humidity: number;
  pressure: number;
  cloud: number;
  precipitation: number;
  precipKind: PrecipKind;
  windSpeed: number;
  /** Direction the wind comes FROM, radians clockwise from north. */
  windDir: number;
  fog: number;
  visibility: number;
  wetness: number;
  instability: number;
  dewPoint: number;
}

/** What a hand from outside the world may push: a field of the air. */
export type ClimateField = 'temperature' | 'humidity' | 'precipitation' | 'wind';

/**
 * A perturbation of the physical fields of the air, placed by a hand from
 * outside the world.
 *
 * It is **state** — it lives in the snapshot and in the digest — and it is read
 * by the one `weatherAt` that feeds the sky, the header, the shadows, the soil
 * and the body. It is a *difference* from the air the seed would have had, not a
 * second climate: it fades in over `WORLD.FORCE_RAMP_MINUTES`, fades out before
 * it ends, has a soft rim (`WORLD.FORCE_CORE_FRACTION`) and leaves nothing
 * behind when it is over. The mechanism therefore needs no name for a weather
 * and no table of events: rain appears when the perturbed air is saturated,
 * which is the same rule the unperturbed planet follows.
 */
export interface ClimateForcing {
  id: string;
  field: ClimateField;
  /** The perturbation in the field's own unit: K, share of saturation, mm/h, m/s. */
  delta: number;
  x: number;
  y: number;
  /** Tiles it reaches from its centre; `null` is the whole planet. */
  radiusTiles: number | null;
  /** Simulated minutes: when it begins and when the air is left alone again. */
  from: number;
  until: number;
  /**
   * Tiles per simulated hour the centre travels, and where it began. A
   * perturbation without one stands still, which is what a hand pushing the air
   * of a place does; one with it is a front that arrives, passes over a stretch
   * of ground and leaves (`front.ts`).
   */
  vx?: number;
  vy?: number;
  /** The system this record is part of, when it is part of one. */
  system?: string;
  /** Who placed it — provenance, not a mind: the world does not read this. */
  by: string;
}

/**
 * Where a perturbation's centre stands at one minute: where it was placed, plus
 * the ground its drift has carried it over. One function, read by the air, the
 * map's preview and the chronicle, so the ring drawn on the screen and the rain
 * that falls are the same place.
 */
export function forcingCentre(f: ClimateForcing, totalMinutes: number): { x: number; y: number } {
  const hours = Math.max(0, totalMinutes - f.from) / 60;
  return { x: f.x + (f.vx ?? 0) * hours, y: f.y + (f.vy ?? 0) * hours };
}

/** The perturbation of the four fields at one point and one minute. */
export interface ForcedAir {
  temperature: number;
  humidity: number;
  precipitation: number;
  wind: number;
}

/**
 * The perturbation in force at a point, summed over every record: a flat core, a
 * soft rim, a ramp in and a ramp out. Pure in its arguments, so the server, the
 * browser, the body layer and a replay compute the same air from the same state.
 */
export function forcingAt(
  forcings: readonly ClimateForcing[] | undefined,
  x: number,
  y: number,
  totalMinutes: number,
): ForcedAir {
  const sum: ForcedAir = { temperature: 0, humidity: 0, precipitation: 0, wind: 0 };
  if (!forcings || forcings.length === 0) return sum;
  for (const f of forcings) {
    if (totalMinutes < f.from || totalMinutes >= f.until) continue;
    const ramp = Math.min(WORLD.FORCE_RAMP_MINUTES, (f.until - f.from) * 0.25);
    const rise = ramp > 0 ? smoothstep(f.from, f.from + ramp, totalMinutes) : 1;
    const fall = ramp > 0 ? 1 - smoothstep(f.until - ramp, f.until, totalMinutes) : 1;
    let weight = rise * fall;
    if (weight <= 0) continue;
    if (f.radiusTiles != null) {
      // Read where the perturbation *stands now*, not where it was placed: a
      // front that travels is felt over the ground it is crossing this minute.
      const c = forcingCentre(f, totalMinutes);
      const d = Math.hypot(x - c.x, y - c.y);
      // No border line: full strength in the core, nothing at the radius.
      weight *= 1 - smoothstep(f.radiusTiles * WORLD.FORCE_CORE_FRACTION, f.radiusTiles, d);
    }
    if (weight <= 0) continue;
    sum[f.field] += f.delta * weight;
  }
  return sum;
}

/**
 * Weather is a physical field, not a decoration and not a script. It is a pure
 * function of seed, simulated time and place: temperature from latitude,
 * season, hour and elevation; humidity and cloud advected by the wind; rain
 * shadowed by the upwind relief; precipitation falling when the air is
 * saturated. The same function feeds the sky, the header, the shadows, the map
 * layers, the audio and the chronicle.
 *
 * `forcings` are the perturbations the world is under (S10: the player's hand).
 * They are applied to the physical variables and the same derivations then run,
 * so a forced sky is still this planet's sky and there is no second weather
 * model: with no forcing the numbers are exactly the seed's.
 */
export function weatherAt(
  seed: number,
  totalMinutes: number,
  x: number,
  y: number,
  height?: number,
  forcings?: readonly ClimateForcing[],
): Weather {
  const h = height ?? heightAt(seed, x, y);
  const local = localMinutesAt(totalMinutes, x);
  const c = worldTime(local);
  const lat = latitudeAt(y);
  const polar = Math.pow(Math.abs(lat) / 90, 1.15);
  const annual = sampleTerrain(seed, x, y).temperature;

  const seasonalAmp = 3 + 15 * polar;
  const seasonal = seasonalAmp * Math.cos((2 * Math.PI * (c.orbitalDay - 200)) / WORLD.DAYS_PER_YEAR) * (lat < 0 ? -1 : 1);
  const hours = (totalMinutes + WORLD.EPOCH_MINUTES) / 60;

  // Wind: a slowly turning direction and a speed field. Direction is where the
  // air comes from; advection moves the fields the other way.
  const windDir = 2 * Math.PI * fbm(seed ^ 0x1a2b, hours * 0.018, y * 0.00003, 3);
  // The wind field is a share of its range above a calm base: the lower part of
  // the noise is still air, so calm hours really exist and a gale is the rare
  // top of the field, not its everyday value.
  const windField = fbm(seed ^ 0x3c4d, x * 0.0007 + hours * 0.012, y * 0.0007, 3);
  const baseWind = WORLD.WIND_BASE_MPS
    + WORLD.WIND_RANGE_MPS * Math.pow(clamp((windField - 0.36) / 0.49, 0, 1), 2);
  // Gusts are rarer still: only the peaks of their own field add anything.
  const gustField = fbm(seed ^ 0x5e6f, x * 0.002 + hours * 0.09, y * 0.002, 2);
  const gust = WORLD.WIND_GUST_MPS * Math.pow(clamp((gustField - 0.6) / 0.4, 0, 1), 3);
  const planetaryWind = Math.min(WORLD.WIND_MAX_MPS, baseWind + gust);
  // A hand stirs the air where it acts; the advection of the whole field is the
  // planet's own circulation and is not steered by a perturbation.
  const forced = forcingAt(forcings, x, y, totalMinutes);
  const windSpeed = clamp(planetaryWind + forced.wind, 0, WORLD.WIND_MAX_MPS);
  const towardX = Math.cos(windDir + Math.PI);
  const towardY = Math.sin(windDir + Math.PI);
  const adv = planetaryWind * hours * 1.8;

  const hx = x - towardX * adv;
  const hy = y - towardY * adv;
  const humField = fbm(seed ^ 0x7a8b, hx * WORLD.WEATHER_FIELD_SCALE, hy * WORLD.WEATHER_FIELD_SCALE, 4);
  const micro = fbm(seed ^ 0x9c0d, (x - towardX * adv * 0.3) * 0.0065, (y - towardY * adv * 0.3) * 0.0065, 3);
  const frontal = fbm(seed ^ 0xbe1f, hours * 0.05, 4.7, 3);

  const hUp18 = heightAt(seed, x - towardX * 18, y - towardY * 18);
  const hUp60 = heightAt(seed, x - towardX * 60, y - towardY * 60);
  const windward = clamp((h - hUp18) * 0.0062 + (h - hUp60) * 0.0018, -0.24, 0.28);
  const coast = 1 - smoothstep(0, 190, h);
  const humidity = clamp(
    0.14 + humField * 0.58 + micro * 0.08 + coast * 0.16 + windward - Math.max(0, h) * 0.00004 + (frontal - 0.5) * 0.12
      + forced.humidity,
    0,
    1,
  );

  const cloudy = smoothstep(0.5, 0.8, humidity + (frontal - 0.5) * 0.16);
  const instability = clamp((humidity - 0.58) * 1.35 + Math.max(0, annual - 14) * 0.012 + (micro - 0.5) * 0.55, 0, 1);
  // A forced rain must have a sky to fall from: air pushed to rain carries at
  // least the cloud the unperturbed formula needs for that water, so the map
  // never draws rain out of a clear sky.
  const neededCloud = forced.precipitation > 0 ? 0.62 + forced.precipitation / 26 : 0;
  const cloud = clamp(Math.max(cloudy * (0.72 + instability * 0.35), neededCloud), 0, 1);

  let precipitation = 0;
  if (cloud > 0.62) {
    const drizzle = 0.45 + 0.9 * fbm(seed ^ 0xd0e1, (x - towardX * adv * 0.6) * 0.004, (y - towardY * adv * 0.6) * 0.004, 3);
    precipitation = (cloud - 0.62) * 26 * drizzle * clamp(1 + windward * 2.2 - Math.max(0, 400 - h) * 0.000002, 0.18, 1.5);
    precipitation = Math.min(WORLD.PRECIP_MAX_MM_H, precipitation);
  }
  // Drying air takes water away from what falls; it cannot take away more than
  // there is, and it never turns precipitation negative.
  precipitation = clamp(precipitation + forced.precipitation, 0, WORLD.PRECIP_MAX_MM_H);

  const diurnal = (4 + instability * 3 + (1 - cloud) * 2) * Math.cos((2 * Math.PI * (c.hour + c.minute / 60 - 15)) / 24);
  const temperature = annual + seasonal + diurnal - cloud * 2.6 + (micro - 0.5) * 2.2 + forced.temperature;

  let precipKind: PrecipKind = 'none';
  if (precipitation > 0.12) {
    if (temperature < 1.0) precipKind = 'snow';
    else if (precipitation > 7.5 && instability > 0.55) precipKind = 'storm';
    else if (temperature < 7.5 && precipitation > 9) precipKind = 'hail';
    else precipKind = 'rain';
  }

  // Fog is air close to saturation, not merely damp air: warm air holds more
  // water before it condenses, so the threshold moves with temperature. It
  // forms when the wind is light, pools in low ground and burns off by day.
  const saturation = clamp((humidity - (WORLD.FOG_HUMIDITY + Math.max(0, temperature) * 0.004)) / 0.3, 0, 1);
  const calm = 1 - smoothstep(2.5, 9.5, windSpeed);
  const nightCooling = 0.55 + 0.45 * (1 - smoothstep(4, 11, Math.abs(c.hour - 7)));
  const lowland = h < 160 ? 1 : 0.45;
  const fog = clamp(saturation * calm * (0.65 + 0.35 * nightCooling) * lowland * 1.4, 0, 1);

  const pressure = 1013 + (0.5 - cloud) * 24 + (frontal - 0.5) * 8 - h * 0.0008;
  const wetness = clamp(precipitation / 6 * 0.75 + humidity * 0.3 - 0.12, 0, 1);
  const visibility = clamp(1 - fog * 0.75 - precipitation * 0.018, 0.08, 1);
  const dewPoint = temperature - (1 - humidity) * 18;

  return {
    temperature, humidity, pressure, cloud, precipitation, precipKind,
    windSpeed, windDir, fog, visibility, wetness, instability, dewPoint,
  };
}

export type WeatherCategory = 'clear' | 'cloudy' | 'fog' | 'rain' | 'snow' | 'storm' | 'hail';

export function weatherCategory(w: Weather): WeatherCategory {
  if (w.precipKind === 'storm') return 'storm';
  if (w.precipKind === 'snow') return 'snow';
  if (w.precipKind === 'hail') return 'hail';
  if (w.precipKind === 'rain') return 'rain';
  if (w.fog > 0.32) return 'fog';
  if (w.cloud > 0.58) return 'cloudy';
  return 'clear';
}

export function conditionSeverity(w: Weather): number {
  return clamp(w.precipitation / 12 + w.windSpeed / 30 + w.fog * 0.4, 0, 1);
}

export function windCompass(rad: number): string {
  const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round((((rad / (2 * Math.PI)) % 1) + 1) % 1 * 8) % 8;
  return names[idx];
}
