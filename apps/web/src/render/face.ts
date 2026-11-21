import { BIOMES, MATERIALS, type BiomeId, type MaterialId } from '@ais/world';

/**
 * How the vertical face of a terrace is drawn and tinted.
 *
 * A face is the riser between two elevation levels, and it is **two things at
 * once**. The map used to draw only one of them, from a four-way biome group,
 * and the mistake was visible the moment a hand moved any earth:
 *
 * - **The body is the substance the cut exposes.** What a riser is made of is
 *   the ground it cuts (`MATERIALS`): a causeway of gravel ends in gravel, a
 *   pit cut into clay has clay walls, an ice scarp is ice, a dune's slip face
 *   is sand. Painting every face brown because the biome was a meadow put a
 *   coal-scarp's palette under a clay mound and made every laid substance look
 *   like the field it had been laid on.
 * - **The brim is the cover the cut was made from**, hanging over the edge:
 *   grass over a meadow's scarp, clay over a causeway of clay, white over snow,
 *   bare rock under a summit. It is the colour the tile *above* the face
 *   renders at (`coverOf`), so a face can never wear a lip its own ground does
 *   not have — which is what happened on a raised mound: every terrace of it
 *   kept a grass-green fringe of the meadow it was built on.
 *
 * The two are drawn as two sprites on the same anchor (`textures.ts`), so the
 * atlas holds nine substances instead of the thirty-six combinations of
 * substance and cover, and the meadow keeps its green fringe while the clay
 * mound does not.
 *
 * Two further rules hold for every face, and the map used to contradict both:
 *
 * - **it is darker than the ground it rises from.** A horizontal surface looks
 *   at the whole sky; a vertical one sees half of it and the air at a grazing
 *   angle. The map used to tint a cliff's face 232–252 of 255 — nearly white, the
 *   brightest thing it drew at any hour — so every contour of a meadow came with
 *   a ribbon of chalk, and under a night veil a row of pale quads. Measured on
 *   the deployed world (`docs/verification/s74-*`): the faces were the only
 *   elevation cue, and they were the wrong sign.
 * - **a one-level step is the ground grading itself.** One terrace is 12–18 m of
 *   slope (`WORLD.LEVEL_STEPS`) drawn as a single riser, so a meadow crossed by
 *   one contour line must read as the same grass; giving it a brightness of its
 *   own turned every gentle slope into a striped staircase. Such a step is
 *   drawn as a bank: one flat neutral ramp, tinted with the cover's own colour,
 *   with no detail at all.
 *
 * The light of the hour is *not* applied here: the whole scene is graded by one
 * veil (`grade.ts`), so a face darkens at night with everything else instead of
 * keeping a brightness of its own.
 */

/** A face of two or more levels is rock: this much of the ground's own tone. */
export const CLIFF_FACE_TONE = 0.86;
/** How far the per-tile dice may move a cliff face, in 0..255 units. */
export const CLIFF_FACE_DICE = 6;

/**
 * What a cut in a substance looks like: the way its bed-lines, its grain or its
 * sheen are drawn. The colours are never chosen here — they are the material's
 * own (`MATERIALS[id].ground`), the same three tones its tile art uses.
 */
export type FaceGrain =
  | 'strata'
  | 'pebbles'
  | 'ripples'
  | 'laminations'
  | 'cracks'
  | 'crumb'
  | 'fibres'
  | 'drifts'
  | 'sheen';

/**
 * One grain per substance, in the closed set of `material.ts`.
 *
 * These are physical habits, not decoration: rock parts along bedding planes,
 * gravel is a mass of separate stones, sand blows into ripples, silt settles in
 * laminae, clay dries into cracks, soil crumbles around roots, peat is a mat of
 * fibres, snow lies in drifts, ice shows its sheen and its fractures.
 */
export const FACE_GRAIN: Record<MaterialId, FaceGrain> = {
  rock: 'strata',
  gravel: 'pebbles',
  sand: 'ripples',
  silt: 'laminations',
  clay: 'cracks',
  soil: 'crumb',
  peat: 'fibres',
  snow: 'drifts',
  ice: 'sheen',
};

export interface FaceArt {
  /** The substance's own three tones: base, light, dark (`MATERIALS`). */
  tones: readonly [string, string, string];
  grain: FaceGrain;
}

/** The body of a riser: the substance it exposes, and how that substance cuts. */
export function faceOf(material: MaterialId): FaceArt {
  return { tones: MATERIALS[material].ground, grain: FACE_GRAIN[material] };
}

/**
 * The colour the ground above a face renders at: the earth a hand laid if one
 * did, otherwise the biome's own ground. It is the tone of the bank and of the
 * brim, i.e. of everything on a face that is *not* the substance.
 */
export function coverOf(biome: BiomeId, earth: MaterialId | null = null): string {
  return earth ? MATERIALS[earth].ground[0] : BIOMES[biome].ground[0];
}

/**
 * A packed sprite tint: `colour` multiplied by `tone / 255`.
 *
 * The bank and the brim are baked neutral (a white-to-grey ramp) precisely so
 * that this can give them the cover's colour at draw time: one texture serves
 * every cover, and a face still matches the tile it was cut from.
 */
export function coverTint(colour: string, tone: number): number {
  const h = colour.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  const k = Math.max(0, Math.min(255, tone)) / 255;
  const c = (v: number): number => Math.max(0, Math.min(255, Math.round(v * k)));
  return (c(r) << 16) | (c(g) << 8) | c(b);
}

/**
 * The tint of a riser, 0..255, from the tone of the ground it stands under.
 *
 * `levels` is the number of elevation levels the face drops; `paint` is the
 * tile's own integer seed (the same one the tile art is picked from), used only
 * for the cliff dice.
 */
export function faceTone(groundTone: number, levels: number, paint: number): number {
  if (levels <= 1) return Math.round(groundTone);
  const jitter = (paint % 5) * 3 - CLIFF_FACE_DICE;
  return Math.max(0, Math.min(255, Math.round(groundTone * CLIFF_FACE_TONE) + jitter));
}
