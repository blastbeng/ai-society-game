import type { BiomeId } from './biomes';

/**
 * The ecotone of the ground: the band where one biome's *ground* becomes the
 * next one's instead of the two meeting on a line.
 *
 * Biome classification is a cascade of thresholds on temperature, moisture,
 * height and slope (`classifyBiome`), so every boundary is drawn on the lattice:
 * two neighbouring tiles that sit a hundredth of a degree or a thousandth of
 * moisture apart can be two different biomes, and the map used to paint the
 * whole difference between their palettes — up to 60 luma — on the one line
 * between them. The world in nature has no such line: the dry country and the
 * eroded country and the steppe grade into one another over a band of mixed
 * ground, with the species of both sides standing in it.
 *
 * So the ground a tile is drawn with is its own biome's, mixed with the ground of
 * the biome that surrounds it most, by the share of the window that surrounds it.
 * The *label* the simulation reads (what grows, what a body forages, what a fire
 * crosses) is untouched: this is a field of the drawing, like the low-passed
 * relief the light reads (`Tile.reliefX`), and it is derived from the tiles'
 * own labels so it can never disagree with them.
 *
 * `Tile.ecotone` is filled by the block pass of `generateChunk` over the chunk's
 * halo, so a tile on a chunk boundary is mixed over the same world window its
 * neighbour chunk sees and no seam can appear (the same rule the relief and the
 * shore foam follow).
 */

/** What a tile's ground is mixed with, and how much of it. */
export interface Ecotone {
  /** The neighbouring biome whose ground is laid over this one's. */
  biome: BiomeId;
  /** Share of the surrounding window that is that biome, 0..1: the sprite's alpha. */
  weight: number;
}

export const ECOTONE = {
  /**
   * Tiles to either side of the centre the mix is read over: 1 is the 3×3 window
   * the chunk's one-tile halo carries exactly, so every drawn tile is mixed over
   * the same nine world positions from either side of a chunk edge. Widening it
   * would need a wider halo (a cost on every chunk generated, for every tile that
   * is nowhere near a boundary) to soften a band that is already three tiles wide.
   */
  RADIUS_TILES: 1,
} as const;

/**
 * The grounds that are a transition of their own and never an ecotone: the bed
 * under the water, and the shore band.
 *
 * A coast is a real line — the sea reaches a height and the land above it begins,
 * and the drawn shore already has its own transition in the beach band, the foam
 * and the wading shallows. Mixing a beach into the prairie behind it (and the
 * prairie into the beach) would blur the one border in the world that is honest
 * as a border, and the water's colour is a depth, not a biome: a tile of sea
 * blended into the land beside it is a swamp that nobody simulated.
 */
const NOT_ECOTONE: ReadonlySet<BiomeId> = new Set<BiomeId>(['ocean', 'shallow', 'beach']);

/** Whether this biome's ground takes part in an ecotone at all. */
export function isEcotoneGround(biome: BiomeId): boolean {
  return !NOT_ECOTONE.has(biome);
}

/**
 * Which neighbouring biome's ground is mixed into this tile's, and how much.
 *
 * `ring` is the window around the tile *without* the tile itself — the eight
 * neighbours for `RADIUS_TILES` = 1 — in any order. The tile's own identity is
 * not in question: the question this answers is what surrounds it. The result is:
 *
 * - `null` when nothing around differs (the interior of a biome, which is most
 *   tiles, and every tile of the water, the shore and the beds);
 * - otherwise the most numerous of the foreign grounds, with a weight equal to
 *   its share of the ring. A tile on the line between two biomes has three or
 *   four of its eight neighbours over the line and is drawn a third to a half in
 *   the other biome's ground; the row behind it has one and takes a tenth; two
 *   rows in, nothing. The crossing of the line is spread over three rows and the
 *   step the eye sees between two tiles falls from the full palette difference to
 *   a quarter of it, which is a gradient instead of a rule.
 *
 * A one-tile island of another biome therefore takes the ground it is surrounded
 * by: it is the rounding of a continuous field, not a place, and a lone diamond
 * of desert in a meadow is a defect of the classification painted honestly.
 * Ties between two foreign biomes are broken by the smaller id, so the same
 * window always gives the same answer on every client and in every replay.
 */
export function ecotoneOf(own: BiomeId, ring: readonly BiomeId[]): Ecotone | null {
  if (!isEcotoneGround(own) || ring.length === 0) return null;
  const counts = new Map<BiomeId, number>();
  for (const biome of ring) {
    if (biome === own || !isEcotoneGround(biome)) continue;
    counts.set(biome, (counts.get(biome) ?? 0) + 1);
  }
  let pick: BiomeId | null = null;
  let most = 0;
  for (const [biome, count] of counts) {
    if (count > most || (count === most && pick !== null && biome < pick)) {
      pick = biome;
      most = count;
    }
  }
  if (pick === null || most === 0) return null;
  return { biome: pick, weight: most / ring.length };
}
