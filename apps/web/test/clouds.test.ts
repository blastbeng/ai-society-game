import { describe, expect, it } from 'vitest';
import {
  CLOUD, cloudAlphaAt, cloudBlobs, cloudCoverage, cloudMass, cloudShadowCoverage,
  CLOUD_LAYER, cloudSpots, cloudTint, envelope, fogAlphaAt, fogField, shadowAlphaAt, wrapInTorus,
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

/**
 * The deck's *geometry* (session 47). The clouds used to be seven sprites laid
 * across the top of the camera, drifting on their own paces: the sky moved when
 * the map was panned, and a shadow that belonged to nothing drifted beside it.
 * The deck is now a lattice of ground points over a torus, in the world's own
 * coordinates, and these are the properties a replay depends on.
 */
describe('the deck is a place, not a strip of screen', () => {
  it('is the same sky on every run', () => {
    const a = cloudSpots();
    const b = cloudSpots();
    expect(b).toEqual(a);
    // A guard on the layout, not on the cache: the first cloud of the deck is a
    // known point of the torus, so an accidental change of the seed or of the
    // lattice is caught (two runs of the game paint the same sky).
    expect(a[0].x).toBeCloseTo(484.923, 3);
    expect(a[0].y).toBeCloseTo(255.710, 3);
    expect(a[0].variant).toBe(0);
  });

  it('never puts two clouds on the same ground, and covers the whole torus', () => {
    const spots = cloudSpots();
    expect(spots.length).toBe(CLOUD_LAYER.COUNT);
    for (let i = 0; i < spots.length; i++) {
      expect(spots[i].x).toBeGreaterThanOrEqual(0);
      expect(spots[i].x).toBeLessThan(CLOUD_LAYER.TORUS_W);
      expect(spots[i].y).toBeGreaterThanOrEqual(0);
      expect(spots[i].y).toBeLessThan(CLOUD_LAYER.TORUS_H);
      expect(spots[i].scaleX).toBeGreaterThan(1.4);
      expect(spots[i].scaleX).toBeLessThan(2.8);
      for (let j = i + 1; j < spots.length; j++) {
        // Two clouds whose sprites would cover each other are the same cloud
        // drawn twice. The distance is measured *on the torus*, because a cloud
        // in the first row and one in the last are neighbours across the seam.
        const dx = Math.abs(spots[i].x - spots[j].x);
        const dy = Math.abs(spots[i].y - spots[j].y);
        const tx = Math.min(dx, CLOUD_LAYER.TORUS_W - dx);
        const ty = Math.min(dy, CLOUD_LAYER.TORUS_H - dy);
        // Clouds may overlap — a deck is a mass of cloud, and the sprites are
        // soft — but no two are *drawn on the same place*, which would be one
        // cloud paying twice for the same pixels.
        expect(Math.hypot(tx, ty), `clouds ${i} and ${j}`).toBeGreaterThan(60);
      }
    }
    // The four quadrants of the torus all have clouds: a deck that favours one
    // corner would leave a third of the sky empty wherever the camera went.
    const quad = new Set(spots.map((s) => `${s.x < CLOUD_LAYER.TORUS_W / 2 ? 'w' : 'e'}${s.y < CLOUD_LAYER.TORUS_H / 2 ? 'n' : 's'}`));
    expect(quad.size).toBe(4);
  });

  it('is lit by the weather it is made of: white in the sun, grey in the rain', () => {
    const lum = (c: number): number => ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11;
    const clear = cloudTint(0.3, 0);
    const overcast = cloudTint(0.9, 0);
    const rain = cloudTint(0.9, 2.5);
    const storm = cloudTint(1, 12);
    expect(lum(clear)).toBeGreaterThan(230);
    expect(lum(overcast)).toBeGreaterThan(lum(rain));
    expect(lum(rain)).toBeGreaterThan(lum(storm));
    // A white cloud over a rainstorm is the same defect as a sun at midnight:
    // the deck may never be brighter than the light it is seen in.
    expect(lum(storm)).toBeLessThan(190);
    for (const c of [clear, overcast, rain, storm]) {
      expect(c).toBeGreaterThanOrEqual(0);
      expect(c).toBeLessThanOrEqual(0xffffff);
    }
  });

  it('wraps around the camera, and only outside the view', () => {
    const period = 1000;
    expect(wrapInTorus(120, 500, period)).toBe(120);
    // The nearest image, never the neighbour: 12 is 12 away going up and 988
    // going down.
    expect(wrapInTorus(1012, 500, period)).toBe(12);
    expect(wrapInTorus(-488, 500, period)).toBe(512);
    for (const v of [-5000, -260, 0, 499, 500, 501, 999, 1000, 2750]) {
      const w = wrapInTorus(v, 500, period);
      expect(Math.abs(w - 500)).toBeLessThanOrEqual(period / 2 + 1e-9);
      // The same place, one period over, is the same cloud.
      expect(wrapInTorus(v + period, 500, period)).toBeCloseTo(w, 9);
      expect(wrapInTorus(v - 3 * period, 500, period)).toBeCloseTo(w, 9);
      // And it really is on the lattice of images: a whole number of periods
      // away from the point itself.
      expect(((w - v) / period) % 1).toBeCloseTo(0, 9);
    }
  });
});
