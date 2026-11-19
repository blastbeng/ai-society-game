import { describe, expect, it } from 'vitest';
import { CLIFF_FACE_DICE, CLIFF_FACE_TONE, faceTone } from '../src/render/face';

/**
 * The riser between two elevation levels, held to what the eye reads there.
 *
 * The map used to tint a cliff face 232–252 of 255 — nearly white, the brightest
 * thing it drew at any hour — so every contour of a meadow came with a ribbon of
 * chalk and, under the night veil, a row of pale quads. A face is a *shadowed*
 * surface: it sees the sky edge-on and must sit under the ground it rises from.
 * These are the claims `face.ts` makes, and the numbers are the only elevation
 * cue the map has after the terrace seams were removed.
 */

describe('the face of a terrace', () => {
  it('leaves a one-level step the tone of the ground itself', () => {
    // One terrace is 12–18 m of slope drawn as a single riser: a meadow crossed
    // by a contour line must read as the same grass, at every tone and every
    // dice roll.
    for (const tone of [12, 64, 96, 128, 190, 240]) {
      for (let paint = 0; paint < 40; paint++) {
        expect(faceTone(tone, 0, paint)).toBe(tone);
        expect(faceTone(tone, 1, paint)).toBe(tone);
      }
    }
  });

  it('puts a cliff under the ground it stands on, never beside it', () => {
    for (const tone of [40, 96, 128, 190, 250]) {
      for (let levels = 2; levels <= 12; levels++) {
        for (let paint = 0; paint < 25; paint++) {
          expect(faceTone(tone, levels, paint)).toBeLessThan(tone + 1);
        }
      }
    }
  });

  it('is a step of value and not a blackout', () => {
    // A face is in shade, not in a hole: it must stay within a readable band of
    // the ground's own tone or the terrace becomes a hole in the meadow.
    for (const tone of [64, 128, 190, 240]) {
      const v = faceTone(tone, 6, 0);
      expect(v).toBeGreaterThan(tone * 0.7 - CLIFF_FACE_DICE);
      expect(v).toBeLessThanOrEqual(Math.round(tone * CLIFF_FACE_TONE) + CLIFF_FACE_DICE);
    }
  });

  it('dices the wall per tile, and never past its own limit', () => {
    const seen = new Set<number>();
    for (let paint = 0; paint < 20; paint++) {
      const v = faceTone(160, 5, paint);
      seen.add(v);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(255);
      expect(Math.abs(v - Math.round(160 * CLIFF_FACE_TONE))).toBeLessThanOrEqual(CLIFF_FACE_DICE);
    }
    // A forty-tile cliff must not be one flat wall.
    expect(seen.size).toBeGreaterThan(3);
  });

  it('clamps to the byte the sprite tint can carry', () => {
    expect(faceTone(250, 8, 4)).toBeLessThanOrEqual(255);
    expect(faceTone(0, 8, 0)).toBeGreaterThanOrEqual(0);
    expect(Number.isInteger(faceTone(127.6, 3, 2))).toBe(true);
  });
});
