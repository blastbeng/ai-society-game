import { TREE_SIZES, TREE_VARIANTS, type TreeSpecies } from '@ais/world';
import { HUMAN_HEIGHT_PX } from './iso';

/**
 * How a plant's stature becomes art, in one place.
 *
 * The world stores a height in metres for every tree (`Tree.metres`); the
 * drawing turns it into pixels. Both halves of that rule live here so a test can
 * assert them without a canvas: the eight silhouettes baked per species are
 * spaced geometrically across the species' drawn range, so a plant is always
 * drawn from art of its own size and the correction inside a band is small.
 */

/** The body the scale chart is calibrated on, metres. */
export const REFERENCE_HUMAN_M = 1.75;

/** World pixels for one metre at 1× zoom. */
export const PIXELS_PER_METRE = HUMAN_HEIGHT_PX / REFERENCE_HUMAN_M;

/**
 * Foreshortening of tall vegetation.
 *
 * A twenty-metre pine at 41 px per metre would be 820 px tall — twenty-six tiles
 * of trunk, which swallows a 1 000 px viewport and hides the band the player is
 * watching. Vegetation is therefore drawn at `VEGETATION_DRAWN_SCALE` of its
 * true stature, a documented art convention (see `docs/art/style-bible.md`): a
 * pine is still four to seven times a person on screen, which is what makes a
 * wood read as a wood, but a forest stays playable. The *simulation* keeps the
 * true metres and never reads this number.
 */
export const VEGETATION_DRAWN_SCALE = 0.3;

/**
 * The floor and ceiling of a species on screen, at 1×, in pixels.
 *
 * Both are derived from the stature the simulation stores, through the one
 * metres-to-pixels rule above — never hand-written, or the drawn wood and the
 * simulated wood drift apart. The floor is legibility: an undergrowth sprite
 * below ~14 px is a green pixel, and a sapling that cannot be told from grass is
 * not a sapling.
 */
const LEGIBLE_MIN_PX: Record<TreeSpecies, number> = {
  pine: 44,
  broadleaf: 40,
  birch: 40,
  palm: 40,
  acacia: 40,
  juniper: 18,
  mangrove: 36,
  // A cactus is a stem with arms: under thirty pixels it is a hairline, and its
  // arms are the whole point of the silhouette.
  cactus: 30,
  // A rosette is low by nature, but under eighteen pixels it is a scatter of
  // texels on the ground rather than a plant.
  agave: 18,
  dead: 28,
  shrub: 14,
};

/** World pixels a plant of `metres` is drawn at, at 1×. */
export function drawnPx(metres: number): number {
  return metres * PIXELS_PER_METRE * VEGETATION_DRAWN_SCALE;
}

function range(species: TreeSpecies): [number, number] {
  const [lo, hi] = TREE_SIZES[species];
  // Whole pixels: the atlas bakes integer frames, and a band that ends on a
  // fraction would draw its tallest tree one pixel short of its own ceiling.
  return [Math.max(LEGIBLE_MIN_PX[species], Math.round(drawnPx(lo))), Math.round(drawnPx(hi))];
}

export const TREE_DRAWN_PX = Object.fromEntries(
  (['pine', 'broadleaf', 'birch', 'palm', 'acacia', 'juniper', 'mangrove', 'cactus', 'agave', 'dead', 'shrub'] as TreeSpecies[])
    .map((species) => [species, range(species)]),
) as Record<TreeSpecies, [number, number]>;

/**
 * Width of a silhouette as a fraction of its height, per species.
 *
 * These are the frame the crown is painted into, and a crown that outgrows its
 * frame is cut by a straight edge — a rectangle sliced out of a canopy, which is
 * exactly what a player reads as a broken sprite. The widest thing each species
 * draws (a forked broadleaf, a wind-bent pine, a leaning palm) reaches ~1.05 of
 * the frame width, so every aspect here carries that margin.
 */
const TREE_ASPECT: Record<TreeSpecies, number> = {
  pine: 0.8,
  broadleaf: 1.16,
  // A birch is narrow even by broadleaf standards: a pale stem with a light
  // crown that never reaches as wide as an oak's.
  birch: 0.82,
  palm: 0.94,
  // An umbrella thorn is the one tree of the world that is wider than it is
  // tall — that flat crown over open grass is what a savanna reads as.
  acacia: 1.7,
  // A juniper is a flame: narrow at the foot, pointed at the top.
  juniper: 0.7,
  // Mangroves spread their stilts: wider than a broadleaf of the same height.
  mangrove: 1.08,
  // A columnar cactus is a stem with arms, never a crown.
  cactus: 0.62,
  // The rosette lies on the ground: wider than tall by design.
  agave: 1.7,
  dead: 0.88,
  shrub: 1.36,
};

/**
 * How far a plant may be scaled inside its band. The bands are ~1.3× apart, so
 * a plant is corrected by less than a third — never a small tree blown up.
 */
export const TREE_SCALE_RANGE: [number, number] = [0.8, 1.25];

export interface TreeFrame {
  w: number;
  h: number;
}

/** Stature in metres → drawn height in screen pixels at 1×. */
export function treeDrawnPx(species: TreeSpecies, metres: number): number {
  const [lo, hi] = TREE_DRAWN_PX[species];
  const px = metres * PIXELS_PER_METRE * VEGETATION_DRAWN_SCALE;
  return Math.max(lo, Math.min(hi, px));
}

/** The height band `band` stands for, in screen pixels at 1×. */
export function bandPx(species: TreeSpecies, band: number): number {
  const [lo, hi] = TREE_DRAWN_PX[species];
  const t = Math.max(0, Math.min(TREE_VARIANTS - 1, band)) / (TREE_VARIANTS - 1);
  return lo * Math.pow(hi / lo, t);
}

/** The atlas frame of one baked silhouette. */
export function treeFrame(species: TreeSpecies, band: number): TreeFrame {
  const h = Math.round(bandPx(species, band));
  return { w: Math.round(h * TREE_ASPECT[species]), h };
}

/**
 * The transform of a tree sprite: the art is the silhouette of its own size, so
 * the scale is the small correction between the plant's stature and the band it
 * was drawn in — never a small tree inflated into a giant.
 */
export function treeScale(species: TreeSpecies, band: number, metres: number): number {
  const target = treeDrawnPx(species, metres);
  const [min, max] = TREE_SCALE_RANGE;
  return Math.max(min, Math.min(max, target / treeFrame(species, band).h));
}

/** The stature a silhouette was drawn for: the geometric centre of its band. */
export function bandMetres(species: TreeSpecies, band: number): number {
  const [lo, hi] = TREE_SIZES[species];
  const t = Math.max(0, Math.min(TREE_VARIANTS - 1, band)) / (TREE_VARIANTS - 1);
  return lo * Math.pow(hi / lo, t);
}

/**
 * Shape specimens baked per silhouette band.
 *
 * Eight sizes bake eight heights; a stand of eight trees the same height is
 * still a stand of clones. Every band is therefore baked in three *specimens*
 * as well — a straight one, one with a shifted or bent trunk, one with a
 * ragged or tiered crown — and the tile's own seed picks which one stands at
 * this spot. The draw is deterministic (no Math.random): a wood re-generated
 * on every client grows the same trees. `packages/world` documents the bands
 * as "eight sizes, three shapes each"; this constant is the renderer's half of
 * that contract.
 */
export const TREE_SPECIMENS = 3;

/**
 * How much of its frame a painter actually uses, horizontally.
 *
 * Measured from the widest silhouette each species can bake: the lobed
 * broadleaf mass reaches 1.38 frames, a wind-bent pine 1.09, a leaning palm
 * 1.11. The atlas frame has to be that wide or the crown is cut by a straight
 * edge, but the *tree* is not that wide — so the painter squeezes itself by this
 * factor about its own trunk. What the player sees is `TREE_ASPECT × TREE_FIT`:
 * every tree taller than it is wide, every bush wider than it is tall.
 */
export const TREE_FIT: Record<TreeSpecies, number> = {
  pine: 0.9,
  broadleaf: 0.72,
  birch: 0.88,
  palm: 0.88,
  // The umbrella spans its whole frame; the fit is what makes it read as a
  // crown 1.25× its height instead of a cut-off rectangle of foliage.
  acacia: 0.74,
  juniper: 0.9,
  mangrove: 0.8,
  // A cactus uses the width of its frame for its arms: anything more squeezed
  // and the elbows touch the column.
  cactus: 1,
  agave: 0.8,
  dead: 0.86,
  shrub: 0.84,
};

/**
 * The species whose silhouette is wider than it is tall — after the painter's
 * fit, not before. It is a fact about the plant (a rosette and an umbrella lie
 * low), and the scale test reads it instead of assuming every plant is a tower.
 */
export const WIDE_SPECIES: Record<TreeSpecies, boolean> = {
  pine: false,
  broadleaf: false,
  birch: false,
  palm: false,
  acacia: true,
  juniper: false,
  mangrove: false,
  cactus: false,
  agave: true,
  dead: false,
  shrub: true,
};

/** The silhouette a frame actually draws: its width after the painter's fit. */
export function treeDrawnWidth(species: TreeSpecies, band: number): number {
  return treeFrame(species, band).w * TREE_FIT[species];
}

/**
 * A stable 0..1 value from a tile's seed and a salt: the per-tile dice roll
 * every art choice on this tile shares, so two neighbours never decide alike
 * and one tile never decides twice.
 */
export function seedAt(seed: number, salt: number): number {
  let h = Math.floor(seed * 0x100000000) >>> 0;
  h = Math.imul(h ^ Math.imul(salt + 0x9e3779b9, 0x85ebca6b), 0xc2b2ae35);
  h ^= h >>> 16;
  h = Math.imul(h, 0x27d4eb2f);
  h ^= h >>> 15;
  return (h >>> 0) / 0x100000000;
}

/** Which shape specimen of a band stands on this tile: 0..TREE_SPECIMENS-1. */
export function treeSpecimen(seed: number): number {
  return Math.min(TREE_SPECIMENS - 1, Math.floor(seedAt(seed, 1) * TREE_SPECIMENS));
}

/** Whether the floor of the stand carries undergrowth at this tile. */
export function undergrowthCount(seed: number): number {
  const u = seedAt(seed, 11);
  return u < 0.2 ? 2 : u < 0.58 ? 1 : 0;
}
