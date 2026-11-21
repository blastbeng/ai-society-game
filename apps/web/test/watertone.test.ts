import { describe, expect, it } from 'vitest';
import { waterDepthT, waterTint, waterTones } from '../src/render/textures';

/**
 * The colour of water, held to the field it stands on.
 *
 * The sea used to be painted from eight baked depth buckets and the tile picked
 * one of them, so every terrace of the bed came out as a flat diamond and the
 * shore — clamped to the second bucket — drew a ring of pale water one tile
 * wide. On a coast that reads as a pale grid over the sea: the atlas, not the
 * water, was deciding the colour. The tone is now a curve of depth and the
 * per-tile sprite carries it as a tint, so these claims are what keeps the
 * quantisation from coming back.
 */

function rgb(hex: string): [number, number, number] {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

function lum(c: [number, number, number]): number {
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

function tinted(depth: number): [number, number, number] {
  const t = waterTint(depth);
  const base = rgb(waterTones(0)[1]);
  return [
    (base[0] * ((t >> 16) & 255)) / 255,
    (base[1] * ((t >> 8) & 255)) / 255,
    (base[2] * (t & 255)) / 255,
  ];
}

describe('the tone of water', () => {
  it('darkens with depth without a step anywhere', () => {
    // A step is what the eye reads as a tile border. The only one left is a
    // single least significant bit of the 8-bit tint (measured: 0.52 of a
    // luminance unit against a whole ramp of 78), which is a quarter of what a
    // neighbouring tile needs to look different, and 1 cm of depth never moves
    // more than that.
    let previous = lum(tinted(0));
    for (let depth = 0.01; depth <= 20; depth += 0.01) {
      const l = lum(tinted(depth));
      expect(l).toBeLessThanOrEqual(previous + 1e-9);
      expect(previous - l).toBeLessThan(0.6);
      previous = l;
    }
    // The ramp really is a ramp: the sea floor is twice as dark as the shore.
    expect(lum(tinted(0)) - lum(tinted(20))).toBeGreaterThan(60);
  });

  it('reaches the deep palette at the deepest bed', () => {
    // The tint has to be able to paint the whole ramp: a curve that stops half
    // way would leave deep water permanently pale, which is the bug in slow
    // motion.
    const deep = rgb(waterTones(1)[1]);
    const painted = tinted(64);
    for (let i = 0; i < 3; i++) expect(painted[i]).toBeCloseTo(deep[i], 0);
  });

  it('paints the baked sheet at the shallowest tone', () => {
    // The sheet is baked once and every tile tints it, so the unit tint must be
    // the identity — otherwise the whole sea is offset and the shore clamp is
    // back by the side door.
    expect(waterTint(0)).toBe(0xffffff);
  });

  it('never leaves the byte range at any depth', () => {
    for (const depth of [0, 0.001, 0.35, 0.8, 1.6, 2.6, 4.5, 8, 15.99, 16, 400]) {
      const t = waterTint(depth);
      expect(t).toBeGreaterThanOrEqual(0);
      expect(t).toBeLessThanOrEqual(0xffffff);
      for (const ch of [(t >> 16) & 255, (t >> 8) & 255, t & 255]) {
        expect(Number.isInteger(ch)).toBe(true);
        expect(ch).toBeGreaterThan(60);
      }
    }
  });

  it('has no plateau wide enough to be a bucket', () => {
    // The old ladder held one tone for 0.45 m of water; a bucket is a region of
    // the bed painted flat, and flat regions with a hard edge are the grid.
    const span = 0.05;
    for (let depth = 0; depth < 16; depth += 0.01) {
      expect(waterDepthT(depth + span)).toBeGreaterThan(waterDepthT(depth));
    }
  });
});
