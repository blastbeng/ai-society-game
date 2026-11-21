import { describe, expect, it } from 'vitest';
import { MATERIALS, MATERIAL_IDS } from '@ais/world';
import {
  CLIFF_FACE_DICE, CLIFF_FACE_TONE, FACE_GRAIN, coverOf, coverTint, faceOf, faceTone,
} from '../src/render/face';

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

/**
 * What a face is made of.
 *
 * Every riser is two things: the *substance* the cut exposes and the *cover* the
 * cut was made from. The map used to draw both from a four-way biome group, so a
 * pit in a meadow had meadow-coloured walls, a causeway of gravel ended in the
 * rock of the field it crossed, and a raised mound of clay kept a grass-green
 * fringe on every terrace. These are the claims that keep the two apart.
 */
describe('what a face is made of', () => {
  it('draws the body in the substance own tones, never the biome rock', () => {
    for (const id of MATERIAL_IDS) {
      const face = faceOf(id);
      expect(face.tones).toBe(MATERIALS[id].ground);
      expect(FACE_GRAIN[id]).toBe(face.grain);
    }
  });

  it('gives every substance a grain of its own kind', () => {
    // A grain is a physical habit, not decoration: bedding planes, loose stones,
    // ripples, laminae, desiccation cracks, crumbs, fibres, drifts, sheen. Two
    // substances that part in different ways must not share one.
    const grainOf = (id: (typeof MATERIAL_IDS)[number]): string => FACE_GRAIN[id];
    expect(grainOf('rock')).not.toBe(grainOf('soil'));
    expect(grainOf('sand')).not.toBe(grainOf('clay'));
    expect(grainOf('ice')).not.toBe(grainOf('snow'));
    expect(new Set(MATERIAL_IDS.map(grainOf)).size).toBe(MATERIAL_IDS.length);
  });

  it('takes the cover from the ground above, laid earth first', () => {
    // A causeway of clay is clay at its brim, not the grass of the field it was
    // laid on — this is the fringe that used to hang off every raised terrace.
    const meadow = coverOf('meadow', null);
    expect(meadow).not.toBe(coverOf('meadow', 'clay'));
    for (const id of MATERIAL_IDS) {
      expect(coverOf('meadow', id)).toBe(MATERIALS[id].ground[0]);
    }
  });

  it('tints a neutral cover by the tone of the light it stands in', () => {
    // The bank and the brim are baked neutral, so the tint *is* the cover's
    // colour at the ground's own brightness: white full tone is the colour
    // itself, and nothing can be brighter than the cover.
    expect(coverTint('#ffffff', 255)).toBe(0xffffff);
    expect(coverTint('#ffffff', 0)).toBe(0x000000);
    expect(coverTint('#808080', 255)).toBe(0x808080);
    expect(coverTint('#ffffff', 999)).toBe(0xffffff);
    expect(coverTint('#ffffff', -5)).toBe(0x000000);
    // Half the tone is half every channel, so the hue of the cover survives.
    expect(coverTint('#c86432', 128)).toBe(0x643219);
  });
});
