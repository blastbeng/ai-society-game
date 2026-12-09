import { describe, expect, it } from 'vitest';
import { WORLD } from '@ais/world';
import { BODY_PX_PER_M } from '../src/render/bodysprite';
import { HUMAN_HEIGHT_PX, TILE_H, TILE_W } from '../src/render/iso';
import {
  heapCrest,
  heapFootHalfWidthPx,
  heapFrame,
  heapScreenHeightPx,
  heapShadowFrame,
} from '../src/render/structureart';

/**
 * A heap is drawn at the size its own record says.
 *
 * The two things that decide whether it reads as part of the world are pinned
 * here: its height is its metres (a heap shorter than a person is shorter than a
 * person on the screen too), and its base is the **heap's own** — the cone its
 * mass and bulk stand in, `heapBaseM`, never the ground its rule claimed (session
 * 143: reading the claim as the base turned a 9.6 t mound into a grey pancake
 * three tiles wide). The sprite is anchored on the south vertex it meets the
 * ground at, so it is neither a floating standee nor a decal sunk into the tile.
 */
const TILE_M = WORLD.TILE_METRES;

describe('a heap stands at the size its own metres give it', () => {
  it('is as tall on the screen as its metres at 1×', () => {
    expect(heapScreenHeightPx(1.4)).toBeCloseTo(1.4 * BODY_PX_PER_M, 9);
    expect(heapScreenHeightPx(3)).toBeGreaterThan(heapScreenHeightPx(1));
    // A heap of no height still has a pixel: nothing is drawn as a zero-height
    // sliver that would vanish between frames.
    expect(heapScreenHeightPx(0)).toBe(1);
  });

  it('reads shorter than an adult when it is shorter than one, and taller when it is', () => {
    // 1.4 m against a 1.78 m body: a person stands above their own work.
    expect(heapScreenHeightPx(1.4)).toBeLessThan(HUMAN_HEIGHT_PX);
    expect(heapScreenHeightPx(2.5)).toBeGreaterThan(HUMAN_HEIGHT_PX);
  });
});

describe('a heap covers exactly its own base', () => {
  it('projects its metres across as the isometric diamond of that width', () => {
    // A base of one tile's width is `TILE_W` across; half of it is half of that.
    expect(heapFootHalfWidthPx(TILE_M)).toBe(TILE_W / 2);
    expect(heapFootHalfWidthPx(2 * TILE_M)).toBe(TILE_W);
    expect(heapFootHalfWidthPx(3 * TILE_M)).toBe((TILE_W * 3) / 2);
    // A 9.6 t mound of soil stands on 4.3 m, not on the three tiles a claim may
    // name: its drawn base is a little over one tile across, whatever it claimed.
    expect(heapFootHalfWidthPx(4.33)).toBeCloseTo((4.33 / TILE_M) * (TILE_W / 2), 9);
  });

  it('bakes a frame wide enough for the skirt and tall enough for the pile', () => {
    const f = heapFrame(2 * TILE_M, 1.4);
    expect(f.halfW).toBe(TILE_W);
    expect(f.baseHalfH).toBe(TILE_H);
    expect(f.heightPx).toBeCloseTo(1.4 * BODY_PX_PER_M, 9);
    // The top of the pile and the south vertex are both inside the frame: nothing
    // is clipped by the texture.
    expect(f.baseCy - f.heightPx).toBeGreaterThanOrEqual(0);
    expect(f.southY).toBeLessThanOrEqual(f.h);
    expect(f.w).toBeGreaterThanOrEqual(2 * f.halfW);
  });

  it('holds the whole base at every height, so a low heap is never cut flat', () => {
    // A two-tile base is 32 px deep, so a low heap stands a few px above its base
    // centre while its skirt reaches above that: a frame cut to the crest slices
    // the base with a straight horizontal line (seen on the screenshot of a
    // 0.15 m heap, session 131). Nothing of the skirt may leave the texture.
    for (const tiles of [1, 2, 3]) {
      for (const height of [0, 0.06, 0.15, 0.6, 1.4, 3.5]) {
        const f = heapFrame(tiles * TILE_M, height);
        const skirtTop = f.baseCy - f.baseHalfH;
        const crestTop = f.baseCy - f.heightPx;
        expect(Math.min(skirtTop, crestTop)).toBeGreaterThanOrEqual(0);
        expect(f.southY).toBeLessThan(f.h);
        // The crest is never cut either: a heap stands at its own metres.
        expect(crestTop).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('grows with both its base and its height', () => {
    expect(heapFrame(2 * TILE_M, 1).h).toBeGreaterThan(heapFrame(TILE_M, 1).h);
    expect(heapFrame(TILE_M, 2).h).toBeGreaterThan(heapFrame(TILE_M, 1).h);
    expect(heapFrame(3 * TILE_M, 1).w).toBeGreaterThan(heapFrame(TILE_M, 1).w);
  });
});

describe('a heap meets the ground on its south vertex', () => {
  it('anchors where the footprint meets the ground, never as a standee', () => {
    const f = heapFrame(TILE_M, 1);
    expect(f.anchorY).toBeCloseTo(f.southY / f.h, 9);
    expect(f.anchorY).toBeLessThan(1);
    // The south vertex sits half the footprint's depth below the base centre:
    // this is exactly the point the block of tiles ends at on the screen.
    expect(f.southY - f.baseCy).toBeCloseTo(f.baseHalfH, 9);
  });

  it('bakes a shadow the size of its own base', () => {
    const f = heapFrame(TILE_M, 1.4);
    const s = heapShadowFrame(f);
    expect(s.w).toBe(f.w);
    expect(s.h).toBe(Math.ceil(f.baseHalfH * 2 + 6));
  });
});

/**
 * A heap is a pile, not a half-moon.
 *
 * The shape is pinned here because it is the one thing the eye judges and the
 * tests can still measure: the crest reaches the ground at both ends of the
 * footprint (so it joins its skirt without a step), it stands exactly the height
 * its own metres give it and never taller (so a person is never dwarfed by their
 * own work), it leans off centre like earth tipped out of something, and it is
 * the same pile on every reload.
 */
describe('a heap is a pile of earth, not a dome', () => {
  it('meets the ground at both ends of its base and peaks at its own height', () => {
    const f = heapFrame(2 * TILE_M, 1.4);
    const c = heapCrest(f, 12_345);
    const first = c.pts[0];
    const last = c.pts[c.pts.length - 1];
    expect(first.x).toBeCloseTo(f.cx - f.halfW, 9);
    expect(last.x).toBeCloseTo(f.cx + f.halfW, 9);
    expect(first.y).toBeCloseTo(f.baseCy, 9);
    expect(last.y).toBeCloseTo(f.baseCy, 9);
    const top = Math.min(...c.pts.map((p) => p.y));
    // The peak sample is the heap's height, to the pixel: the silhouette the
    // painter fills is exactly as tall as the record says.
    expect(top).toBeCloseTo(f.baseCy - f.heightPx, 9);
    expect(c.pts[c.apex].y).toBeCloseTo(top, 9);
  });

  it('never rises above its metres, never sinks below the base line, and is a surface', () => {
    for (const tiles of [1, 2, 3]) {
      for (const height of [0, 0.4, 1.4, 3.5]) {
        const f = heapFrame(tiles * TILE_M, height);
        const c = heapCrest(f, 77 + tiles * 31 + Math.round(height * 100));
        // 18 steps: a surface with enough samples to be lumpy and smooth.
        expect(c.pts).toHaveLength(19);
        for (let i = 0; i < c.pts.length; i++) {
          const p = c.pts[i];
          expect(Number.isFinite(p.x)).toBe(true);
          expect(Number.isFinite(p.y)).toBe(true);
          expect(p.y).toBeLessThanOrEqual(f.baseCy + 1e-9);
          expect(p.y).toBeGreaterThanOrEqual(f.baseCy - f.heightPx - 1e-9);
          // Strictly left to right: the crest is a function of x, so the outline
          // never folds back over itself and the fill cannot self-intersect.
          if (i > 0) expect(p.x).toBeGreaterThan(c.pts[i - 1].x);
        }
      }
    }
  });

  it('leans off centre, as tipped earth does, and stays inside its base', () => {
    const f = heapFrame(2 * TILE_M, 1.4);
    for (let seed = 0; seed < 40; seed++) {
      const c = heapCrest(f, seed);
      expect(Math.abs(c.lean)).toBeLessThanOrEqual(f.halfW * 0.25 + 1e-9);
      expect(c.apex).toBeGreaterThanOrEqual(1);
      expect(c.apex).toBeLessThanOrEqual(c.pts.length - 2);
      const peakX = c.pts[c.apex].x;
      expect(peakX).toBeGreaterThan(f.cx - f.halfW);
      expect(peakX).toBeLessThan(f.cx + f.halfW);
    }
    // The lean is not a fixed offset: a heap is not a stamp.
    const leans = new Set<string>();
    for (let seed = 0; seed < 12; seed++) leans.add(heapCrest(f, seed).lean.toFixed(3));
    expect(leans.size).toBeGreaterThan(6);
  });

  it('has a foot that was dropped, not drawn with a pair of compasses', () => {
    const f = heapFrame(2 * TILE_M, 1.4);
    const c = heapCrest(f, 1234);
    expect(c.rim).toHaveLength(28);
    const radii: number[] = [];
    for (const p of c.rim) {
      // Nothing leaves the texture, wobble and all: a foot clipped by its own
      // frame would show as a straight edge on the grass.
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(f.w);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(f.h);
      radii.push(Math.hypot((p.x - f.cx) / f.halfW, (p.y - f.baseCy) / f.baseHalfH));
    }
    // Round the footprint, and not a perfect ellipse: the earth spilled.
    expect(Math.min(...radii)).toBeLessThan(0.99);
    expect(Math.max(...radii)).toBeGreaterThan(1);
    expect(Math.max(...radii)).toBeLessThan(1.07);
    // And the section the painter sees stands exactly as tall as its metres.
    const top = Math.min(...c.pts.map((p) => p.y));
    expect(top).toBeCloseTo(f.baseCy - f.heightPx, 9);
  });

  it('is the same pile every time for the same seed, and a different one otherwise', () => {
    const f = heapFrame(2 * TILE_M, 1.4);
    expect(heapCrest(f, 4242)).toEqual(heapCrest(f, 4242));
    expect(heapCrest(f, 4242)).not.toEqual(heapCrest(f, 4243));
  });

  it('is still a pile when the record gives it no height at all', () => {
    const f = heapFrame(TILE_M, 0);
    const c = heapCrest(f, 9);
    const top = Math.min(...c.pts.map((p) => p.y));
    // A heap of no height is a flat spread of earth — but it is drawn, not a
    // zero-height sliver that would vanish between frames.
    expect(top).toBeCloseTo(f.baseCy - 1, 9);
  });
});
