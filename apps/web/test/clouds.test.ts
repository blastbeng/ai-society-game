import { describe, expect, it } from 'vitest';
import {
  CLOUD, cloudAlphaAt, cloudBlobs, cloudCoverage, cloudMass, cloudShadowCoverage,
  envelope, fogAlphaAt, fogField, shadowAlphaAt,
} from '../src/render/clouds';

/**
 * The weather layer's silhouettes are fields, and these are the properties the
 * screen depends on. Every one of them is a regression guard for a defect
 * measured on the running renderer in session 46: a cloud cut by its own frame
 * (26–42 % opaque on the border), a shadow that darkened a rectangle, and a fog
 * brush that did not join itself (`Math.sin(x * 0.03)` on a 256-texel tile).
 */

const W = CLOUD.W;
const H = CLOUD.H;
const VARIANTS = [0, 1, 2, 3, 4];

/**
 * The alpha a painter writes into the texture, 0..255 — the very functions the
 * painter calls, so a change of rule cannot leave the test measuring an older
 * one. A level below `MIN_ALPHA` is quantised to nothing (see `clouds.ts`).
 */
const cloudAlpha = (v: number, x: number, y: number): number =>
  cloudAlphaAt(v, (x + 0.5) / W, (y + 0.5) / H);
const shadowAlpha = (v: number, x: number, y: number): number =>
  shadowAlphaAt(v, (x + 0.5) / W, (y + 0.5) / H);

function grid(fn: (x: number, y: number) => number): Float32Array {
  const a = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) a[y * W + x] = fn(x, y);
  return a;
}

function maxStep(a: Float32Array): number {
  let m = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (x + 1 < W) m = Math.max(m, Math.abs(a[i + 1] - a[i]));
      if (y + 1 < H) m = Math.max(m, Math.abs(a[i + W] - a[i]));
    }
  }
  return m;
}

function areaOver(a: Float32Array, t: number): number {
  let n = 0;
  for (const v of a) if (v > t) n++;
  return n / (W * H);
}

describe('a cloud is not cut by its own frame', () => {
  it('paints nothing at all on the frame border, on every variant', () => {
    for (const v of VARIANTS) {
      for (let x = 0; x < W; x++) {
        expect(cloudAlpha(v, x, 0), `cloud ${v} top at x=${x}`).toBe(0);
        expect(cloudAlpha(v, x, H - 1), `cloud ${v} bottom at x=${x}`).toBe(0);
        expect(shadowAlpha(v, x, 0), `shadow ${v} top at x=${x}`).toBe(0);
        expect(shadowAlpha(v, x, H - 1), `shadow ${v} bottom at x=${x}`).toBe(0);
      }
      for (let y = 0; y < H; y++) {
        expect(cloudAlpha(v, 0, y), `cloud ${v} left at y=${y}`).toBe(0);
        expect(cloudAlpha(v, W - 1, y), `cloud ${v} right at y=${y}`).toBe(0);
        expect(shadowAlpha(v, 0, y), `shadow ${v} left at y=${y}`).toBe(0);
        expect(shadowAlpha(v, W - 1, y), `shadow ${v} right at y=${y}`).toBe(0);
      }
    }
  });

  it('keeps the border at zero by construction, not by luck', () => {
    // The envelope is the structural half of the fix: it is exactly 0 on the
    // edge whatever the lobes do. A future lobe that escapes the margin is
    // therefore tapered, never cut.
    for (let i = 0; i < 64; i++) {
      const t = i / 64;
      expect(envelope(0, t)).toBe(0);
      expect(envelope(1, t)).toBe(0);
      expect(envelope(t, 0)).toBe(0);
      expect(envelope(t, 1)).toBe(0);
      expect(envelope(t, t)).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('a cloud is a soft body, not a stepped pattern', () => {
  it('rises and falls without a step between neighbouring texels', () => {
    for (const v of VARIANTS) {
      const cloud = grid((x, y) => cloudCoverage(v, (x + 0.5) / W, (y + 0.5) / H));
      const shadow = grid((x, y) => cloudShadowCoverage(v, (x + 0.5) / W, (y + 0.5) / H));
      expect(maxStep(cloud), `cloud ${v} step`).toBeLessThan(0.18);
      expect(maxStep(shadow), `shadow ${v} step`).toBeLessThan(0.18);
    }
  });

  it('covers a believable part of its frame, saturated in the middle', () => {
    for (const v of VARIANTS) {
      const cloud = grid((x, y) => cloudCoverage(v, (x + 0.5) / W, (y + 0.5) / H));
      let max = 0;
      for (const a of cloud) max = Math.max(max, a);
      expect(max, `cloud ${v} peak`).toBeGreaterThan(0.95);
      const body = areaOver(cloud, 0.5);
      expect(body, `cloud ${v} body`).toBeGreaterThan(0.1);
      expect(body, `cloud ${v} body`).toBeLessThan(0.45);
    }
  });
});

describe('the shadow is its cloud, seen through more air', () => {
  it('is wider and softer than the cloud it belongs to', () => {
    for (const v of VARIANTS) {
      const cloud = grid((x, y) => cloudCoverage(v, (x + 0.5) / W, (y + 0.5) / H));
      const shadow = grid((x, y) => cloudShadowCoverage(v, (x + 0.5) / W, (y + 0.5) / H));
      expect(areaOver(shadow, 0.5), `shadow ${v} is not wider`).toBeGreaterThan(areaOver(cloud, 0.5));
      expect(maxStep(shadow), `shadow ${v} is not softer`).toBeLessThan(maxStep(cloud));
    }
  });

  it('holds every point the cloud covers: a shadow without a cloud is a bug', () => {
    for (const v of VARIANTS) {
      for (let y = 0; y < H; y += 2) {
        for (let x = 0; x < W; x += 2) {
          const c = cloudCoverage(v, (x + 0.5) / W, (y + 0.5) / H);
          if (c <= 0.05) continue;
          expect(cloudShadowCoverage(v, (x + 0.5) / W, (y + 0.5) / H), `v${v} at ${x},${y}`).toBeGreaterThan(0);
        }
      }
    }
  });
});

describe('the weather field is deterministic', () => {
  it('gives the same lobes to the same variant, and different ones to another', () => {
    for (const v of VARIANTS) {
      expect(cloudBlobs(v)).toEqual(cloudBlobs(v));
      expect(cloudCoverage(v, 0.5, 0.5)).toBe(cloudCoverage(v, 0.5, 0.5));
    }
    const a = cloudBlobs(0);
    const b = cloudBlobs(1);
    expect(a.length).toBe(CLOUD.BLOBS);
    expect(a).not.toEqual(b);
  });

  it('never reports a mass outside the unit range', () => {
    for (const v of VARIANTS) {
      for (let i = 0; i <= 20; i++) {
        for (let j = 0; j <= 20; j++) {
          const m = cloudMass(v, i / 20, j / 20);
          expect(m).toBeGreaterThanOrEqual(0);
          expect(m).toBeLessThanOrEqual(CLOUD.BLOBS);
        }
      }
    }
  });
});

describe('the fog brush joins itself', () => {
  it('repeats exactly across both axes, so a tiling sprite draws no seam', () => {
    for (let i = 0; i < 256; i++) {
      const t = i / 256;
      expect(fogField(0, t)).toBeCloseTo(fogField(1, t), 12);
      expect(fogField(t, 0)).toBeCloseTo(fogField(t, 1), 12);
    }
  });

  it('is a field with variation, bounded to what a brush may add', () => {
    let min = 1;
    let max = 0;
    let sum = 0;
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        const f = fogField((x + 0.5) / 64, (y + 0.5) / 64);
        expect(f).toBeGreaterThanOrEqual(0);
        expect(f).toBeLessThanOrEqual(1);
        min = Math.min(min, f);
        max = Math.max(max, f);
        sum += f;
      }
    }
    expect(min).toBeLessThan(0.1);
    expect(max).toBeGreaterThan(0.7);
    const mean = sum / 4096;
    expect(mean).toBeGreaterThan(0.1);
    expect(mean).toBeLessThan(0.45);
  });
});
