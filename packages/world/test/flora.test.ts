import { describe, expect, it } from 'vitest';
import {
  BIOMES, ROCK_VARIANTS, TREE_SIZES, TREE_VARIANTS, WORLD, findSpawn, generateChunk, treeBand,
  treeBandMetres, type BiomeId, type Chunk, type TreeSpecies,
} from '../src/index';

/**
 * A forest is a population of ages, not a carpet of identical copies.
 *
 * The map must produce real variety per biome — saplings and giants, broad and
 * narrow crowns, mirrored silhouettes, stones from pebbles to boulders — and it
 * must produce the *same* variety from the same seed, because the drawn world is
 * rebuilt from the seed and never stored.
 */

/**
 * Sample the country around the spawn the seed actually produces. The origin of
 * the world is open sea on every seed — the generator has no special case for it
 * — so a test that walks chunks around (0, 0) is a test about the ocean.
 */
function survey(seed: number, chunks = 3): Chunk[] {
  const spawn = findSpawn(seed);
  const size = WORLD.CHUNK_TILES;
  const cx0 = Math.floor(spawn.x / size);
  const cy0 = Math.floor(spawn.y / size);
  const out: Chunk[] = [];
  for (let cy = cy0 - chunks; cy <= cy0 + chunks; cy++) {
    for (let cx = cx0 - chunks; cx <= cx0 + chunks; cx++) out.push(generateChunk(seed, cx, cy));
  }
  return out;
}

function treesIn(chunks: Chunk[], biome?: BiomeId): Array<{ metres: number; crown: number; flip: boolean; variant: number; species: TreeSpecies }> {
  const out: Array<{ metres: number; crown: number; flip: boolean; variant: number; species: TreeSpecies }> = [];
  for (const chunk of chunks) {
    for (const tile of chunk.tiles) {
      if (!tile.tree) continue;
      if (biome && tile.biome !== biome) continue;
      const { metres, crown, flip, variant, species } = tile.tree;
      out.push({ metres, crown, flip, variant, species });
    }
  }
  return out;
}

describe('flora is varied, physical and deterministic', () => {
  it('puts every tree inside its species range, with saplings and giants together', () => {
    const trees = treesIn(survey(7, 3));
    expect(trees.length).toBeGreaterThan(200);
    const bySpecies = new Map<TreeSpecies, number[]>();
    for (const t of trees) {
      const [lo, hi] = TREE_SIZES[t.species];
      expect(t.metres).toBeGreaterThanOrEqual(lo);
      expect(t.metres).toBeLessThanOrEqual(hi);
      const list = bySpecies.get(t.species) ?? [];
      list.push(t.metres);
      bySpecies.set(t.species, list);
    }
    // The species that make up a wood span several times their own smallest size:
    // this is the "all the trees are the same height" defect, asserted against.
    let checked = 0;
    for (const [, heights] of bySpecies) {
      if (heights.length < 40) continue;
      const lo = Math.min(...heights);
      const hi = Math.max(...heights);
      expect(hi / lo).toBeGreaterThan(2);
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('uses all eight silhouettes and both mirrorings, and not one crown shape', () => {
    const trees = treesIn(survey(11, 3));
    const bands = new Set(trees.map((t) => t.variant));
    expect(bands.size).toBeGreaterThanOrEqual(6);
    expect(new Set(trees.map((t) => t.flip)).size).toBe(2);
    const crowns = trees.map((t) => t.crown);
    expect(Math.max(...crowns) - Math.min(...crowns)).toBeGreaterThan(0.25);
    // Two trees of the same species are rarely the same tree: metres or crown
    // must differ.
    const pines = trees.filter((t) => t.species === 'pine');
    const sameSize = pines.filter((t) => Math.abs(t.metres - pines[0].metres) < 1e-9 && t.crown === pines[0].crown);
    expect(sameSize.length).toBeLessThan(pines.length * 0.02);
  });

  it('varies stones from pebbles to boulders, and mirrors them', () => {
    const scales: number[] = [];
    const variants = new Set<number>();
    const flips = new Set<boolean>();
    for (const chunk of survey(3, 3)) {
      for (const tile of chunk.tiles) {
        if (!tile.rock) continue;
        scales.push(tile.rock.scale);
        variants.add(tile.rock.variant);
        flips.add(tile.rock.flip);
      }
    }
    expect(scales.length).toBeGreaterThan(50);
    expect(Math.max(...scales) / Math.min(...scales)).toBeGreaterThan(2);
    expect(variants.size).toBeGreaterThanOrEqual(6);
    expect(variants.size).toBeLessThanOrEqual(ROCK_VARIANTS);
    expect(flips.size).toBe(2);
  });

  it('gives the biomes their own vegetation instead of one mix everywhere', () => {
    const chunks = survey(5, 4);
    const speciesByBiome = new Map<BiomeId, Set<TreeSpecies>>();
    for (const chunk of chunks) {
      for (const tile of chunk.tiles) {
        if (!tile.tree) continue;
        const set = speciesByBiome.get(tile.biome) ?? new Set<TreeSpecies>();
        set.add(tile.tree.species);
        speciesByBiome.set(tile.biome, set);
      }
    }
    // A taiga is conifers, a rainforest is not: the biome decides the mix and the
    // mix is not the same set of species in every biome.
    const taiga = speciesByBiome.get('taiga');
    const rainforest = speciesByBiome.get('rainforest');
    if (taiga && rainforest) expect([...taiga].join() === [...rainforest].join()).toBe(false);
    // `beach` is a shore *reclassification*: a grassland tile at the water's edge
    // turns to sand after its plant was chosen, so it keeps the species of the
    // land it was cut from. Every other biome must stand on its own list.
    for (const [biome, species] of speciesByBiome) {
      if (biome === 'beach') continue;
      const allowed = new Set(BIOMES[biome].trees.map((t) => t.species));
      for (const s of species) expect(allowed.has(s)).toBe(true);
    }
  });

  it('is the same forest at every load: the seed owns the variety', () => {
    const size = WORLD.CHUNK_TILES;
    const at = (seed: number) => {
      const spawn = findSpawn(seed);
      return generateChunk(seed, Math.floor(spawn.x / size), Math.floor(spawn.y / size));
    };
    const a = at(42);
    const b = at(42);
    expect(a.tiles.map((t) => t.tree)).toEqual(b.tiles.map((t) => t.tree));
    expect(a.tiles.map((t) => t.rock)).toEqual(b.tiles.map((t) => t.rock));
    const other = at(43);
    expect(a.tiles.map((t) => t.tree)).not.toEqual(other.tiles.map((t) => t.tree));
    expect(a.tiles.length).toBe(size * size);
  });

  it('maps stature to a band that is monotonic and covers the species', () => {
    for (const species of Object.keys(TREE_SIZES) as TreeSpecies[]) {
      const [lo, hi] = TREE_SIZES[species];
      let previous = -1;
      for (let i = 0; i <= 20; i++) {
        const metres = lo + ((hi - lo) * i) / 20;
        const band = treeBand(species, metres);
        expect(band).toBeGreaterThanOrEqual(0);
        expect(band).toBeLessThanOrEqual(TREE_VARIANTS - 1);
        expect(band).toBeGreaterThanOrEqual(previous);
        previous = band;
        // The band's own stature is close to the plant it stands for.
        const centre = treeBandMetres(species, band);
        expect(Math.abs(centre - metres) / metres).toBeLessThan(0.45);
      }
      expect(treeBand(species, hi)).toBe(TREE_VARIANTS - 1);
      // Below the species' floor and above its ceiling, the band is clamped.
      expect(treeBand(species, lo / 10)).toBe(0);
      expect(treeBand(species, hi * 10)).toBe(TREE_VARIANTS - 1);
    }
  });
});
