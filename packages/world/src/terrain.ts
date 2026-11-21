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

interface FieldParts {
  /** Height after the terraces, metres. */
  height: number;
  /** Continentality in [0,1] (`cont`), read again by the aridity of the air. */
  continent: number;
  /** Mountain mask in [0,1] (`mountain`), read again by the rain shadow. */
  mountain: number;
  /** Ridged crest in [0,1]. */
  ridge: number;
  /** Mesa mask in [0,1] (`plateau`), before it is given a height. */
  mesa: number;
}

/**
 * The height field: continents, mountain belts, mesas, hills and micro relief.
 * It is continuous and pure — every chunk on the planet samples the same field,
 * which is why neighbours never disagree at a chunk boundary.
 *
 * One function, not two: the parts of the field are read again by the climate
 * of the same point (`sampleTerrain`), and computing them twice made half a
 * megabyte of `fbm` per simulated day for nothing.
 */
function fieldParts(seed: number, x: number, y: number): FieldParts {
  const cont = fbm(seed ^ S_CONT, x * 0.00085, y * 0.00085, 5);
  const shelf = smoothstep(0.28, 0.62, cont);

  const belt = fbm(seed ^ S_MOUNT, x * 0.00042 + 41.7, y * 0.00042 - 17.3, 3);
  const mountainBelt = smoothstep(0.5, 0.8, belt);
  const mountain = mountainBelt * smoothstep(0.36, 0.55, cont);
  const ridge = ridged(seed ^ S_RIDGE, x * 0.0026, y * 0.0026, 5);

  const hills = fbm(seed ^ S_HILLS, x * 0.012, y * 0.012, 4);
  const micro = fbm(seed ^ S_MICRO, x * 0.06, y * 0.06, 2);

  // Flat-topped uplifts give cliffs and terraces without a blocky artist table.
  const mesaNoise = fbm(seed ^ S_MESA, x * 0.0019 + 7.7, y * 0.0019 - 3.3, 3);
  const mesa = smoothstep(0.56, 0.68, mesaNoise);
  const uplift = mesa * (18 + 34 * mountain);

  let h = (shelf - 0.6) * 240;
  h += uplift;
  h += mountain * Math.pow(ridge, 1.45) * 1550;
  h += (hills - 0.5) * 34;
  h += (micro - 0.5) * 3.4;
  return { height: terraceHeight(seaBed(h)), continent: cont, mountain, ridge, mesa };
}

/**
 * How deep the sea stands over its floor where the relief lies `depth` metres
 * below the surface.
 *
 * The sea does not rest on the bare relief: it drops what it carries where it
 * slows down, so the first metres under the surface are its own deposit and the
 * floor rises toward the coast. A floor read straight from the relief falls away
 * at the slope of the ground, which makes the first metre under the surface one
 * tile wide — every coast a wall, no shallow water anywhere, and the tint the
 * map draws (one metre of colour at every depth) a knife edge.
 *
 *     depth' = max(depth − lift·(1 − e^(−depth/run)), sheet)
 *
 * zero at the shoreline, `lift` metres shallower in deep water, monotone
 * everywhere (its spine near the shore is `1 − lift/run` of the relief's own, so
 * a gentle coast gets a wide shelf and a cliff coast a narrow one). It shapes
 * depth, never extent: which tiles are sea is decided by the relief crossing
 * `SEA_LEVEL_M`, and this cannot move the water line, because the lift is always
 * smaller than the depth it is taken from.
 */
export function seaBedDepth(depth: number): number {
  if (!(depth > 0)) return 0;
  const run = WORLD.SEA_BED_RUN_M;
  // A lift not smaller than the run would turn the profile downhill.
  const lift = Math.min(WORLD.SEA_BED_LIFT_M, run * 0.95);
  const shaped = run > 0 && lift > 0 ? depth - lift * (1 - Math.exp(-depth / run)) : depth;
  return Math.max(shaped, Math.min(depth, WORLD.SEA_BED_SHEET_MIN_M));
}

/** The ground under the sea: the relief lifted by the sea's own deposit. */
export function seaBed(height: number): number {
  const depth = WORLD.SEA_LEVEL_M - height;
  return depth > 0 ? WORLD.SEA_LEVEL_M - seaBedDepth(depth) : height;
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

/**
 * The lattice memo of the ground.
 *
 * A tile reads its own height **and** the height of its four gradient
 * neighbours, so the same lattice point is asked for five times and the field
 * behind it costs twenty-two octaves of noise. The memo is a bounded table of
 * answers to a pure function: it never changes a value, it only refuses to
 * compute the same one twice, and it is not state — nothing reads it, nothing
 * stores it, and a process that starts cold computes exactly the fields a warm
 * one computes. It is the difference between a generated tile costing what it
 * costs and costing five times that.
 *
 * Only lattice points are memoised: some callers ask for a height at a
 * fractional position (the direction a slide runs in, see `ground.ts`), and a
 * truncated key must never be mistaken for the point it truncates to.
 */
const MEMO_SIZE = (() => {
  const want = Math.max(64, Math.floor(WORLD.HEIGHT_CACHE_CELLS));
  let n = 1;
  while (n * 2 <= want) n *= 2;
  return n;
})();
const MEMO_MASK = MEMO_SIZE - 1;
const memoSeed = new Int32Array(MEMO_SIZE);
const memoX = new Int32Array(MEMO_SIZE);
const memoY = new Int32Array(MEMO_SIZE);
const memoValue = new Float64Array(MEMO_SIZE);
const memoLive = new Uint8Array(MEMO_SIZE);

function memoSlot(seed: number, x: number, y: number): number {
  return (Math.imul(seed, 0x9e3779b1) ^ Math.imul(x, 0x85ebca6b) ^ Math.imul(y, 0xc2b2ae35)) & MEMO_MASK;
}

/** Forget every answer. The values are the same cold or warm; this is for tests. */
export function clearTerrainCache(): void {
  memoLive.fill(0);
}

/** How many lattice answers the memo holds (a documented bound, evicted on collision). */
export function terrainCacheCells(): number {
  return MEMO_SIZE;
}

/**
 * The height of the ground at a lattice point, memoised.
 *
 * `heightAt` is the world's one answer to "how high is the ground here": the
 * tiles, the water, the walk, the air and the drawn world all read it.
 */
export function heightAt(seed: number, x: number, y: number): number {
  const s = seed | 0;
  const xi = x | 0;
  const yi = y | 0;
  if (x !== xi || y !== yi) return fieldParts(seed, x, y).height;
  const i = memoSlot(s, xi, yi);
  if (memoLive[i] === 1 && memoSeed[i] === s && memoX[i] === xi && memoY[i] === yi) return memoValue[i];
  const value = fieldParts(seed, xi, yi).height;
  memoLive[i] = 1;
  memoSeed[i] = s;
  memoX[i] = xi;
  memoY[i] = yi;
  memoValue[i] = value;
  return value;
}

export function sampleTerrain(seed: number, x: number, y: number): TerrainSample {
  // One walk over the field for this point: its height and the masks its
  // climate needs. The height is written into the memo, so the four gradient
  // reads below — and the neighbours' own reads — find it there.
  const parts = fieldParts(seed, x, y);
  const height = parts.height;
  const xi = x | 0;
  const yi = y | 0;
  if (x === xi && y === yi) {
    const i = memoSlot(seed | 0, xi, yi);
    memoLive[i] = 1;
    memoSeed[i] = seed | 0;
    memoX[i] = xi;
    memoY[i] = yi;
    memoValue[i] = height;
  }
  const cont = parts.continent;
  const mountain = parts.mountain;
  const ridge = parts.ridge;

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
    height, temperature, moisture, continent: cont, mountain, ridge, plateau: parts.mesa, latitude, slope,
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
