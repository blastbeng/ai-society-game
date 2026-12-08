import { describe, expect, it } from 'vitest';
import { BODY_PX_PER_M } from '../src/render/bodysprite';
import { HUMAN_HEIGHT_PX, TILE_H, TILE_W } from '../src/render/iso';
import { heapFootHalfWidthPx, heapFrame, heapScreenHeightPx, heapShadowFrame } from '../src/render/structureart';

/**
 * A heap is drawn at the size its own record says.
 *
 * The two things that decide whether it reads as part of the world are pinned
 * here: its height is its metres (a heap shorter than a person is shorter than a
 * person on the screen too), and its base is its footprint (an `s`-tile block is
 * an isometric diamond `64·s` wide and `32·s` deep). The sprite is anchored on
 * the south vertex it meets the ground at, so it is neither a floating standee
 * nor a decal sunk into the tile.
 */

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

describe('a heap covers exactly its footprint', () => {
  it('is `spanTiles` tiles wide, projected', () => {
    expect(heapFootHalfWidthPx(1)).toBe(TILE_W / 2);
    expect(heapFootHalfWidthPx(2)).toBe(TILE_W);
    expect(heapFootHalfWidthPx(3)).toBe((TILE_W * 3) / 2);
  });

  it('bakes a frame wide enough for the skirt and tall enough for the dome', () => {
    const f = heapFrame(2, 1.4);
    expect(f.halfW).toBe(TILE_W);
    expect(f.baseHalfH).toBe(TILE_H);
    expect(f.heightPx).toBeCloseTo(1.4 * BODY_PX_PER_M, 9);
    // The top of the dome and the south vertex are both inside the frame: nothing
    // is clipped by the texture.
    expect(f.baseCy - f.heightPx).toBeGreaterThanOrEqual(0);
    expect(f.southY).toBeLessThanOrEqual(f.h);
    expect(f.w).toBeGreaterThanOrEqual(2 * f.halfW);
  });

  it('grows with both its footprint and its height', () => {
    expect(heapFrame(2, 1).h).toBeGreaterThan(heapFrame(1, 1).h);
    expect(heapFrame(1, 2).h).toBeGreaterThan(heapFrame(1, 1).h);
    expect(heapFrame(3, 1).w).toBeGreaterThan(heapFrame(1, 1).w);
  });
});

describe('a heap meets the ground on its south vertex', () => {
  it('anchors where the footprint meets the ground, never as a standee', () => {
    const f = heapFrame(1, 1);
    expect(f.anchorY).toBeCloseTo(f.southY / f.h, 9);
    expect(f.anchorY).toBeLessThan(1);
    // The south vertex sits half the footprint's depth below the base centre:
    // this is exactly the point the block of tiles ends at on the screen.
    expect(f.southY - f.baseCy).toBeCloseTo(f.baseHalfH, 9);
  });

  it('bakes a shadow the size of its own footprint', () => {
    const f = heapFrame(1, 1.4);
    const s = heapShadowFrame(f);
    expect(s.w).toBe(f.w);
    expect(s.h).toBe(Math.ceil(f.baseHalfH * 2 + 6));
  });
});
