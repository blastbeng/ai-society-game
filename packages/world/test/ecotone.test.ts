import { describe, expect, it } from 'vitest';
import { BIOMES, ECOTONE, WORLD, ecotoneOf, generateChunk, hashSeed, isEcotoneGround, type BiomeId, type Tile } from '../src/index';

/**
 * The ecotone: the band where one biome's ground becomes the next one's.
 *
 * The classification is a cascade of thresholds (`classifyBiome`), so a biome
 * boundary is drawn on the lattice and the map used to paint the whole palette
 * difference between the two biomes on the one line between them — up to sixty
 * luma, which reads as a ruled border across the landscape and not as an ecotone.
 * `Tile.ecotone` is the drawn fix: the ground of the surrounding biome mixed into
 * this one's, at the share of the window around it.
 *
 * These are the claims it has to keep: the band is symmetric (both sides of a
 * line approach each other), it is more than one tile wide, it never touches the
 * water or the shore, it is derived from the labels and never writes them, it is
 * the same field on both sides of a chunk edge, and the step the eye reads across
 * a real boundary falls to a quarter of the palette difference.
 */

/**
 * The seed a new world is given (`hashSeed('society')`, the server's
 * `INITIAL_WORLD_ID` and the web preview's fallback), fixed here so the band is
 * measured on the ground the player really walks — not on a fixture — around the
 * spawn the generator finds for it. Three chunks from that spawn the meadow runs
 * into rainforest, and those two grounds differ by 43 luma, which is the border
 * the eye used to read as a ruled line.
 */
const SEED = hashSeed('society');
const CHUNK = WORLD.CHUNK_TILES;

/** The luminance of a palette colour, the quantity a step of palette moves. */
function luma(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255);
}

/**
 * The palette tone a biome's ground is painted from: the mid of its three. The
 * baked texture adds its own grain, and the grain moves the same way as the
 * palette does, so the palette is the quantity a test can read exactly.
 */
const tone = (biome: BiomeId): number => luma(BIOMES[biome].ground[1]);

/** The tone a tile is drawn with: its own ground, mixed with the ecotone's. */
function drawnTone(tile: Tile): number {
  const own = tone(tile.biome);
  if (!tile.ecotone) return own;
  const other = tone(tile.ecotone.biome);
  return own + (other - own) * tile.ecotone.weight;
}

const index = (chunk: ReturnType<typeof generateChunk>): Map<string, Tile> =>
  new Map(chunk.tiles.map((t) => [`${t.x},${t.y}`, t]));

/** The eight tiles around a world position, from a label lookup that must hold them all. */
function ringAround(at: Map<string, Tile>, x: number, y: number): BiomeId[] {
  const ring: BiomeId[] = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      ring.push(at.get(`${x + dx},${y + dy}`)!.biome);
    }
  }
  return ring;
}

describe('the ecotone of the ground', () => {
  it('is a share of what surrounds the tile, and nothing in the interior of a biome', () => {
    expect(ecotoneOf('grassland', ['grassland', 'grassland', 'grassland', 'grassland', 'grassland', 'grassland', 'grassland', 'grassland'])).toBeNull();
    const one = ecotoneOf('grassland', ['steppe', 'grassland', 'grassland', 'grassland', 'grassland', 'grassland', 'grassland', 'grassland']);
    expect(one).not.toBeNull();
    expect(one!.biome).toBe('steppe');
    expect(one!.weight).toBeCloseTo(1 / 8, 12);
    const three = ecotoneOf('grassland', ['steppe', 'steppe', 'steppe', 'grassland', 'grassland', 'grassland', 'grassland', 'grassland']);
    expect(three!.weight).toBeCloseTo(3 / 8, 12);
  });

  it('is order-independent and picks the most numerous neighbour, ties by the smaller id', () => {
    const ring: BiomeId[] = ['steppe', 'steppe', 'desert', 'desert', 'grassland', 'grassland', 'grassland', 'grassland'];
    const a = ecotoneOf('grassland', ring);
    const b = ecotoneOf('grassland', [...ring].reverse());
    // desert < steppe, both twice: the answer must not depend on the order it was read in.
    expect(a).toEqual(b);
    expect(a!.biome).toBe('desert');
    expect(a!.weight).toBeCloseTo(2 / 8, 12);
  });

  it('never mixes the water or the shore, on either side', () => {
    const water: BiomeId[] = ['ocean', 'shallow', 'ocean', 'shallow', 'ocean', 'shallow', 'ocean', 'shallow'];
    expect(ecotoneOf('grassland', water)).toBeNull();
    expect(ecotoneOf('beach', ['grassland', 'grassland', 'grassland', 'grassland', 'grassland', 'grassland', 'grassland', 'grassland'])).toBeNull();
    expect(isEcotoneGround('beach')).toBe(false);
    expect(isEcotoneGround('shallow')).toBe(false);
    expect(isEcotoneGround('steppe')).toBe(true);
    // A shore is a real line: the beach band is the coast's own transition, so a
    // meadow behind it is not mixed with the sand.
    const inland: BiomeId[] = ['beach', 'beach', 'beach', 'grassland', 'grassland', 'grassland', 'grassland', 'grassland'];
    expect(ecotoneOf('grassland', inland)).toBeNull();
  });

  it('turns a real boundary into a band, on the ground the world generates', () => {
    const chunk = generateChunk(SEED, -120, -23);
    const at = index(chunk);
    let pairs = 0;
    let worst = 0;
    for (const t of chunk.tiles) {
      for (const [dx, dy] of [[1, 0], [0, 1]] as const) {
        const n = at.get(`${t.x + dx},${t.y + dy}`);
        if (!n || n.biome === t.biome || t.water || n.water) continue;
        if (!isEcotoneGround(t.biome) || !isEcotoneGround(n.biome)) continue;
        const before = Math.abs(tone(t.biome) - tone(n.biome));
        if (before < 20) continue;
        pairs++;
        // Each side of the line is mixed with the other one: the line between two
        // grounds is not a line any more.
        expect(t.ecotone?.biome, `${t.x},${t.y}`).toBe(n.biome);
        expect(n.ecotone?.biome, `${n.x},${n.y}`).toBe(t.biome);
        // …and the crossing the eye reads falls to at most a half of the palette
        // difference (measured on this ground: a quarter).
        worst = Math.max(worst, Math.abs(drawnTone(t) - drawnTone(n)) / before);
      }
    }
    expect(pairs).toBeGreaterThan(20);
    expect(worst).toBeLessThanOrEqual(0.4);

    // The band is not one tile: on the straight steppe/desert line of this chunk
    // the row behind it still carries a share of the other ground, and two rows
    // out it does not.
    let banded = 0;
    for (const t of chunk.tiles) {
      const n = at.get(`${t.x + 1},${t.y}`);
      const behind = at.get(`${t.x - 1},${t.y}`);
      if (!n || !behind || t.water || n.water) continue;
      if (behind.biome !== t.biome || !t.ecotone || t.ecotone.biome !== n.biome) continue;
      if (behind.ecotone && behind.ecotone.biome === n.biome) {
        expect(behind.ecotone.weight).toBeGreaterThan(0);
        expect(behind.ecotone.weight).toBeLessThan(t.ecotone.weight);
        banded++;
      }
    }
    expect(banded).toBeGreaterThan(0);

    // The measured row of that line, written down so the shape of the field is
    // pinned and not merely bounded: half the rainforest laid over the meadow, a
    // quarter of the meadow over the rainforest, an eighth one row further in.
    expect(at.get('-3833,-721')!.ecotone).toEqual({ biome: 'rainforest', weight: 0.5 });
    expect(at.get('-3832,-721')!.ecotone).toEqual({ biome: 'meadow', weight: 0.25 });
    expect(at.get('-3834,-721')!.ecotone).toEqual({ biome: 'rainforest', weight: 0.125 });
    expect(at.get('-3835,-721')!.ecotone).toBeNull();
  });

  it('is the same field on both sides of a chunk edge, so no seam can show', () => {
    // A tile near a chunk edge is mixed over the world's nine positions, and the
    // nine positions straddle the boundary: the two chunks must agree, which they
    // can only do if both read them from their halo.
    const west = generateChunk(SEED, -113, -27);
    const east = generateChunk(SEED, -112, -27);
    const at = new Map([...index(west), ...index(east)]);
    let checked = 0;
    let mixed = 0;
    // Not the first and last row: their ring reaches a chunk the union does not hold.
    for (let j = 1; j < CHUNK - 1; j++) {
      for (const tile of [west.tiles[j * CHUNK + CHUNK - 1], east.tiles[j * CHUNK]]) {
        const expected = ecotoneOf(tile.biome, ringAround(at, tile.x, tile.y));
        expect(tile.ecotone, `${tile.x},${tile.y}`).toEqual(expected);
        if (expected) mixed++;
        checked++;
      }
    }
    expect(checked).toBe((CHUNK - 2) * 2);
    // This edge really crosses the band, so the agreement is a comparison of two
    // answers and not of two nulls.
    expect(mixed).toBeGreaterThan(5);
  });

  it('fills exactly the field its own labels give, and writes none of them', () => {
    // The ecotone is derived and only derived: rebuilding it from the tiles' own
    // biomes over a window the chunk holds must give the answer the chunk was
    // generated with, for every interior tile and not a sample.
    const chunk = generateChunk(SEED, -120, -23);
    const union = new Map<string, Tile>();
    for (const [cx, cy] of [[-121, -23], [-120, -23], [-119, -23], [-120, -24], [-120, -22]]) {
      for (const [k, t] of index(generateChunk(SEED, cx, cy))) union.set(k, t);
    }
    let interior = 0;
    for (let j = 1; j < CHUNK - 1; j++) {
      for (let i = 1; i < CHUNK - 1; i++) {
        const t = chunk.tiles[j * CHUNK + i];
        expect(t.ecotone, `${t.x},${t.y}`).toEqual(ecotoneOf(t.biome, ringAround(union, t.x, t.y)));
        interior++;
      }
    }
    expect(interior).toBe((CHUNK - 2) * (CHUNK - 2));

    // The label is the world's, not the drawing's: the same seed gives the same
    // biomes, the same species and the same field, twice.
    const again = generateChunk(SEED, -120, -23);
    for (let k = 0; k < chunk.tiles.length; k += 37) {
      expect(again.tiles[k].biome).toBe(chunk.tiles[k].biome);
      expect(again.tiles[k].tree).toEqual(chunk.tiles[k].tree);
      expect(again.tiles[k].ecotone).toEqual(chunk.tiles[k].ecotone);
    }
    // The window is the 3×3 the halo carries: a wider radius would need a wider
    // halo on every chunk, and it is a documented parameter, not a lucky number.
    expect(ECOTONE.RADIUS_TILES).toBe(1);
  });

  it('never mixes a bed or a shore anywhere on real ground', () => {
    let mixed = 0;
    for (const [cx, cy] of [[-121, -24], [-120, -24], [-120, -23], [-119, -23]]) {
      for (const t of generateChunk(SEED, cx, cy).tiles) {
        if (!t.ecotone) continue;
        expect(t.water, `${t.x},${t.y}`).toBeNull();
        expect(isEcotoneGround(t.biome)).toBe(true);
        expect(isEcotoneGround(t.ecotone.biome)).toBe(true);
        mixed++;
      }
    }
    expect(mixed).toBeGreaterThan(10);
  });
});
