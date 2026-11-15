import { WORLD } from './params';
import { clamp, fbm, mix, ridged, smoothstep, valueNoise } from './noise';

export interface TerrainSample {
  height: number;
  temperature: number;
  moisture: number;
  continent: number;
  mountain: number;
  ridge: number;
  plateau: number;
  latitude: number;
  /** Local relief in metres per tile. */
  slope: number;
  /** Height gradient in metres per tile, world axes (+x east, +y south). */
  gradX: number;
  gradY: number;
}

/** Latitude in degrees, derived from the planet's y axis (north is -y). */
export function latitudeAt(y: number): number {
  return 90 * Math.sin((2 * Math.PI * y) / WORLD.PLANET_LAT_PERIOD_TILES);
}

/**
 * The two rates that tie the ground to the air: how much colder a metre of
 * height is, and how much drier. They are exported because the ground can move
 * (see `ground.ts`): a hill that grew must cool the air above it by the same
 * number that the planet's own field uses, or the same height would have two
 * temperatures.
 */
export const LAPSE_PER_M = 0.0062;
export const MOISTURE_PER_M = 0.00008;

const S_CONT = 0xa11ce;
const S_MOUNT = 0xb0b1e;
const S_RIDGE = 0xc0ffee;
const S_HILLS = 0xd14ce;
const S_MICRO = 0xe5a11;
const S_MESA = 0xf00d1;
const S_TEMP = 0x7e11a;
const S_MOIST = 0x3a11e;

/**
 * The height field: continents, mountain belts, mesas, hills and micro relief.
 * It is continuous and pure — every chunk on the planet samples the same field,
 * which is why neighbours never disagree at a chunk boundary.
 */
export function heightAt(seed: number, x: number, y: number): number {
  const cont = fbm(seed ^ S_CONT, x * 0.00085, y * 0.00085, 5);
  const shelf = smoothstep(0.28, 0.62, cont);

  const belt = fbm(seed ^ S_MOUNT, x * 0.00042 + 41.7, y * 0.00042 - 17.3, 3);
  const mountainBelt = smoothstep(0.5, 0.8, belt);
  const mountainMask = mountainBelt * smoothstep(0.36, 0.55, cont);
  const ridge = ridged(seed ^ S_RIDGE, x * 0.0026, y * 0.0026, 5);

  const hills = fbm(seed ^ S_HILLS, x * 0.012, y * 0.012, 4);
  const micro = fbm(seed ^ S_MICRO, x * 0.06, y * 0.06, 2);

  // Flat-topped uplifts give cliffs and terraces without a blocky artist table.
  const mesaNoise = fbm(seed ^ S_MESA, x * 0.0019 + 7.7, y * 0.0019 - 3.3, 3);
  const mesa = smoothstep(0.56, 0.68, mesaNoise) * (18 + 34 * mountainMask);

  let h = (shelf - 0.6) * 240;
  h += mesa;
  h += mountainMask * Math.pow(ridge, 1.45) * 1550;
  h += (hills - 0.5) * 34;
  h += (micro - 0.5) * 3.4;
  return terraceHeight(h);
}

/**
 * Plateaus, not a lawn. A smooth height field crosses every terrace threshold
 * at a different place, which draws hundreds of thin contour lines. Concentrating
 * the slope into a narrow riser leaves wide flat tops and real cliff faces —
 * the shape the reference landscape has, and the shape hydrology needs to make
 * waterfalls instead of endless one-pixel cascades.
 */
function terraceHeight(h: number): number {
  if (h < 10) return h;
  const step = h < 180 ? 18 : h < 700 ? 45 : 160;
  const q = h / step;
  const f = q - Math.floor(q);
  const riser = smoothstep(0.62, 1, f);
  const terraced = (Math.floor(q) + riser) * step;
  const blend = smoothstep(10, 34, h);
  return h + (terraced - h) * blend;
}

export function sampleTerrain(seed: number, x: number, y: number): TerrainSample {
  const height = heightAt(seed, x, y);

  const cont = fbm(seed ^ S_CONT, x * 0.00085, y * 0.00085, 5);
  const belt = fbm(seed ^ S_MOUNT, x * 0.00042 + 41.7, y * 0.00042 - 17.3, 3);
  const mountain = smoothstep(0.5, 0.8, belt) * smoothstep(0.36, 0.55, cont);
  const ridge = ridged(seed ^ S_RIDGE, x * 0.0026, y * 0.0026, 5);
  const mesa = smoothstep(0.56, 0.68, fbm(seed ^ S_MESA, x * 0.0019 + 7.7, y * 0.0019 - 3.3, 3));

  const latitude = latitudeAt(y);
  const polar = Math.pow(Math.abs(latitude) / 90, 1.15);
  const annual = 30 - 62 * polar + (fbm(seed ^ S_TEMP, x * 0.0006, y * 0.0006, 3) - 0.5) * 9;
  const temperature = annual - Math.max(0, height) * LAPSE_PER_M;

  const raw = fbm(seed ^ S_MOIST, x * 0.00075, y * 0.00075, 4);
  const seaInfluence = 1 - smoothstep(0.5, 0.72, cont);
  // Subtropical arid belt: the descending branch of the Hadley cell dries the
  // horse latitudes (~20-32 degrees), which is what makes hot deserts exist at
  // all. Without it the moisture field never falls low enough for one.
  const aridBelt = Math.exp(-Math.pow((Math.abs(latitude) - 26) / 11, 2));
  const arid = aridBelt * (0.16 + 0.44 * smoothstep(0.42, 0.78, 1 - raw));
  // A high, broad massif strips moisture from the air crossing it.
  const rainShadow = smoothstep(0.55, 0.95, mountain) * 0.1;
  const moisture = clamp(
    raw * 0.72 + seaInfluence * 0.3 - arid - rainShadow - Math.max(0, height) * MOISTURE_PER_M,
    0,
    1,
  );

  const e = 2;
  const hx = heightAt(seed, x + e, y) - heightAt(seed, x - e, y);
  const hy = heightAt(seed, x, y + e) - heightAt(seed, x, y - e);
  const slope = Math.hypot(hx, hy) / (2 * e);

  return {
    height, temperature, moisture, continent: cont, mountain, ridge, plateau: mesa, latitude, slope,
    gradX: hx / (2 * e), gradY: hy / (2 * e),
  };
}

const LEVEL_THRESHOLDS: number[] = (() => {
  const out: number[] = [];
  for (const band of WORLD.LEVEL_STEPS) {
    for (let h = band.from; h < band.to; h += band.step) out.push(h);
  }
  out.push(WORLD.LEVEL_STEPS[WORLD.LEVEL_STEPS.length - 1].to);
  return out;
})();

/** Map a height in metres to a drawn terrace index. Monotonic, deterministic. */
export function levelOfHeight(height: number): number {
  const arr = LEVEL_THRESHOLDS;
  if (height <= arr[0]) return 0;
  if (height >= arr[arr.length - 1]) return arr.length - 1;
  let lo = 0;
  let hi = arr.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid] <= height) lo = mid;
    else hi = mid;
  }
  return lo;
}

export function heightOfLevel(level: number): number {
  const arr = LEVEL_THRESHOLDS;
  const i = clamp(Math.round(level), 0, arr.length - 1);
  return arr[i];
}

export function levelCount(): number {
  return LEVEL_THRESHOLDS.length;
}

/** A small smooth wobble used to vary vegetation without changing terrain. */
export function vegetationNoise(seed: number, x: number, y: number): number {
  return valueNoise(seed ^ 0x5eed1, x * 0.09, y * 0.09) * 0.6 + valueNoise(seed ^ 0x5eed2, x * 0.31, y * 0.31) * 0.4;
}

/** Interpolated height, used for camera ground pick and minimap. */
export function heightAtFine(seed: number, x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const tx = x - xi;
  const ty = y - yi;
  const a = heightAt(seed, xi, yi);
  const b = heightAt(seed, xi + 1, yi);
  const c = heightAt(seed, xi, yi + 1);
  const d = heightAt(seed, xi + 1, yi + 1);
  return mix(mix(a, b, tx), mix(c, d, tx), ty);
}
