/**
 * Deterministic integer-hash noise. No Math.random, no wall clock: the whole
 * planet is a pure function of (seed, x, y). Values are stable across runs and
 * across the server/client boundary.
 */

/** 32-bit integer mix. Returns a float in [0, 1). */
export function hash2(seed: number, x: number, y: number): number {
  let h = seed | 0;
  h = Math.imul(h ^ (x | 0), 0x27d4eb2d);
  h = Math.imul(h ^ (y | 0), 0x165667b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/**
 * Stable 32-bit integer from a string id.
 *
 * An id is the only identity a body has (seed and ordinal, never a name), and
 * every deterministic draw about it — its gait, its proposals, who it learns
 * from — is seeded on this number. One copy, in one place: two implementations
 * of the same idea are two different worlds.
 */
export function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Deterministic hash of up to four integers (used for stable sub-seeds). */
export function hash4(seed: number, a: number, b: number, c: number): number {
  let h = seed | 0;
  h = Math.imul(h ^ (a | 0), 0x9e3779b1);
  h = Math.imul(h ^ (b | 0), 0x85ebca77);
  h = Math.imul(h ^ (c | 0), 0xc2b2ae3d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2545f491);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

/**
 * One well-mixed draw from a seed and two small integers — an ordinal and a
 * channel — in [0, 1).
 *
 * `hash4(seed, ordinal, channel, salt)` is the usual way to draw a property of
 * the n-th body, and it is **not** the same thing: it folds the seed, the
 * ordinal and the channel into one accumulator by successive XORs, and when all
 * three are small — a seed of 2, an ordinal in 0..17, a channel in 1..22 — the
 * inputs of one band overlap almost entirely with the inputs of the next. The
 * measurement (2026-12-09) was blunt: **seeds 2 and 3 produced the same eighteen
 * draws up to a permutation**, 20 of the 780 pairs among seeds 0..39 were exact
 * multiset duplicates, and the mode of the women-per-band histogram sat on 12 of
 * 18 for 43 of 80 small seeds. A band is supposed to be a sample of a
 * population, not one of a handful of templates.
 *
 * So the ordinal and the channel are folded **in separate rounds**, each through
 * a full avalanche (murmur3's finaliser), which is what keeps `(seed 2, body 7,
 * channel 1)` and `(seed 3, body 7, channel 1)` unrelated — and what keeps the
 * sex of a body unrelated to its age. Measured on the same day: 0 duplicate
 * multisets among seeds 0..3999, p(female) 0.496, sd of women per band 2.13
 * against the binomial 2.12.
 */
export function mix3(seed: number, ordinal: number, channel: number): number {
  let h = (seed | 0) ^ Math.imul((ordinal | 0) + 1, 0x9e3779b1);
  h ^= h >>> 16;
  h = Math.imul(h ^ ((channel | 0) + 1), 0x21f0aaad);
  h ^= h >>> 15;
  h = Math.imul(h, 0x735a2d97);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Smooth value noise in [0, 1]. */
export function valueNoise(seed: number, x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = fade(xf);
  const v = fade(yf);
  const a = hash2(seed, xi, yi);
  const b = hash2(seed, xi + 1, yi);
  const c = hash2(seed, xi, yi + 1);
  const d = hash2(seed, xi + 1, yi + 1);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}

/** Fractal Brownian motion in [0, 1]. */
export function fbm(seed: number, x: number, y: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let fx = x;
  let fy = y;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise((seed + i * 1013) | 0, fx, fy) * amp;
    norm += amp;
    amp *= 0.5;
    fx *= 2.03;
    fy *= 2.03;
  }
  return sum / norm;
}

/** Ridged multifractal in [0, 1] — sharp crests, used for mountain ranges. */
export function ridged(seed: number, x: number, y: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let fx = x;
  let fy = y;
  for (let i = 0; i < octaves; i++) {
    const n = valueNoise((seed + i * 733) | 0, fx, fy);
    const r = 1 - Math.abs(n * 2 - 1);
    sum += r * r * amp;
    norm += amp;
    amp *= 0.5;
    fx *= 2.11;
    fy *= 2.11;
  }
  return sum / norm;
}

export function clamp(v: number, lo: number, hi: number): number {
  if (v < lo) return lo;
  if (v > hi) return hi;
  return v;
}

/** Stable seed from a human-readable world name (FNV-1a, 32-bit). */
export function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function wrap(v: number, period: number): number {
  const r = v % period;
  return r < 0 ? r + period : r;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1e-9), 0, 1);
  return t * t * (3 - 2 * t);
}

export function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
