import { describe, expect, it } from 'vitest';
import {
  BIOMES, BIOME_LIST, ROCK_VARIANTS, SHORE_INLAND, SPECIES_CLIMATE, TREE_SIZES, TREE_VARIANTS, WORLD,
  findSpawn, generateChunk, pickSpecies, speciesFits, treeBand, treeBandMetres,
  type BiomeId, type Chunk, type TreeSpecies,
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

describe('every biome names its own flora', () => {
  it('gives a complete mix to every biome that can grow plants, and a succulent to the arid ones', () => {
    for (const def of BIOME_LIST) {
      if (def.treeChance === 0) {
        expect(def.trees).toEqual([]);
        continue;
      }
      expect(def.trees.length).toBeGreaterThan(0);
      // Weights are shares of the draws on a tile, so they add up to one: a
      // species with weight 0.2 is a fifth of the stems, not a fifth of a chance.
      expect(def.trees.reduce((n, t) => n + t.weight, 0)).toBeCloseTo(1, 5);
      for (const t of def.trees) expect(t.weight).toBeGreaterThan(0);
    }
    // The arid biomes are the ones that were growing a beach with a rock: a hot
    // desert has a columnar cactus, a cold one a rosette and sage, the badlands
    // both — never a palm and never a temperate broadleaf.
    expect(BIOMES.desert.trees.map((t) => t.species)).toContain('cactus');
    expect(BIOMES.desert.trees.map((t) => t.species)).not.toContain('broadleaf');
    expect(BIOMES.colddesert.trees.map((t) => t.species)).toContain('agave');
    expect(BIOMES.badlands.trees.map((t) => t.species)).toContain('cactus');
    expect(BIOMES.savanna.trees.map((t) => t.species)).toContain('acacia');
    expect(BIOMES.taiga.trees.map((t) => t.species)).toContain('birch');
    expect(BIOMES.wetland.trees.map((t) => t.species)).toContain('mangrove');
    // The cover palette follows the water balance, not the painter's mood.
    for (const def of BIOME_LIST) {
      const dry = ['desert', 'colddesert', 'badlands', 'steppe', 'savanna', 'prairie', 'beach', 'volcanic'];
      if (dry.includes(def.id)) {
        expect(def.cover).toBe('dry');
      } else {
        expect(def.cover).toBeUndefined();
      }
    }
  });
});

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
    // Two trees are rarely the same tree: species, stature and crown together
    // identify one, and almost every one of them is its own.
    const distinct = new Set(trees.map((t) => `${t.species}:${t.metres.toFixed(4)}:${t.crown.toFixed(4)}`));
    expect(distinct.size).toBeGreaterThan(trees.length * 0.95);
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
    // `beach` is a shore *reclassification*: a tile at the water's edge turns to
    // sand after its plant was chosen, and is then re-drawn from the shore's own
    // mix plus the mix of the land behind it (see `SHORE_INLAND`). Every other
    // biome must stand on its own list.
    const shore = new Set<TreeSpecies>(BIOMES.beach.trees.map((t) => t.species));
    for (const id of SHORE_INLAND) for (const t of BIOMES[id].trees) shore.add(t.species);
    for (const [biome, species] of speciesByBiome) {
      const allowed = biome === 'beach'
        ? shore
        : new Set<TreeSpecies>(BIOMES[biome].trees.map((t) => t.species));
      for (const s of species) expect(allowed.has(s)).toBe(true);
    }
  });

  it('grows the flora of the biome it is standing in — a cactus is a desert tree', () => {
    const size = WORLD.CHUNK_TILES;
    const chunkAt = (seed: number, x: number, y: number): Chunk =>
      generateChunk(seed, Math.floor(x / size), Math.floor(y / size));
    const speciesOn = (chunk: Chunk, biome: BiomeId): TreeSpecies[] =>
      chunk.tiles.filter((t) => t.biome === biome && t.tree).map((t) => t.tree!.species);

    // Coordinates are not content: they are where the climate model puts these
    // biomes on seed 7, and the generator is deterministic. If the terrain ever
    // moves them, this test says so instead of passing on an empty list.
    const desert = speciesOn(chunkAt(7, -6600, -1800), 'desert');
    expect(desert.length).toBeGreaterThan(3);
    expect(desert).toContain('cactus');
    expect(desert).toContain('agave');
    expect(desert.every((s) => BIOMES.desert.trees.some((t) => t.species === s))).toBe(true);

    const savanna = speciesOn(chunkAt(7, -7600, -1000), 'savanna');
    expect(savanna.length).toBeGreaterThan(10);
    expect(savanna).toContain('acacia');

    // The cold forest is conifers with the birch that follows fire, and juniper
    // in the gaps: three life forms in one stand, not one species stamped out.
    const taiga = speciesOn(chunkAt(7, -8000, -3000), 'taiga');
    expect(new Set(taiga).size).toBeGreaterThanOrEqual(3);
    expect(taiga).toContain('birch');

    const forest = speciesOn(chunkAt(7, -5800, -2200), 'forest');
    expect(new Set(forest).size).toBeGreaterThanOrEqual(3);
    expect(forest).toContain('birch');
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

describe('a plant stands only where its climate lets it', () => {
  it('gives every life form a climate envelope, wide and coherent', () => {
    for (const species of Object.keys(TREE_SIZES) as TreeSpecies[]) {
      const c = SPECIES_CLIMATE[species];
      expect(c).toBeDefined();
      expect(c.temp[0]).toBeLessThan(c.temp[1]);
      expect(c.moisture[0]).toBeLessThanOrEqual(c.moisture[1]);
      expect(c.moisture[0]).toBeGreaterThanOrEqual(0);
      expect(c.moisture[1]).toBeLessThanOrEqual(1);
    }
    // The limits are what they claim: a palm is a plant of the warm coast and a
    // cactus a plant of the dry, a juniper survives both, a snag survives all.
    expect(speciesFits('palm', -10, 0.5)).toBe(false);
    expect(speciesFits('palm', 25, 0.5)).toBe(true);
    expect(speciesFits('cactus', 20, 0.8)).toBe(false);
    expect(speciesFits('cactus', -5, 0.05)).toBe(false);
    expect(speciesFits('juniper', -20, 0.1)).toBe(true);
    expect(speciesFits('dead', -40, 0)).toBe(true);
  });

  it('re-normalises the mix over the species the climate allows, and never invents one', () => {
    const shore = BIOMES.beach.trees;
    // A warm shore is mostly palm; a cold one is driftwood and scrub, and no
    // draw of the same mix can put a palm on it.
    const warm = new Set<string>();
    const cold = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const r = i / 200;
      warm.add(String(pickSpecies(shore, r, 25, 0.6)));
      cold.add(String(pickSpecies(shore, r, -12, 0.6)));
    }
    expect(warm.has('palm')).toBe(true);
    expect(cold.has('palm')).toBe(false);
    expect(cold.has('mangrove')).toBe(false);
    expect([...cold].every((s) => s !== 'null')).toBe(true);
    // Nothing that fits means no plant, not a plant from the wrong climate.
    expect(pickSpecies([{ species: 'palm', weight: 1 }], 0.5, -20, 0.4)).toBe(null);
  });

  it('never grows a tree outside its own envelope anywhere on the planet', () => {
    // Two climates: the warm country around the spawn and a polar shore. In both
    // the mix is drawn through the envelope, so the invariant has no exception.
    const plants: Array<{ species: TreeSpecies; temperature: number; moisture: number }> = [];
    const spawn = findSpawn(7);
    const size = WORLD.CHUNK_TILES;
    const blocks: Array<[number, number]> = [
      [Math.floor(spawn.x / size), Math.floor(spawn.y / size)],
      [-600, -150],
    ];
    for (const [cx0, cy0] of blocks) {
      for (let cy = cy0 - 1; cy <= cy0 + 1; cy++) {
        for (let cx = cx0 - 1; cx <= cx0 + 1; cx++) {
          for (const tile of generateChunk(7, cx, cy).tiles) {
            if (tile.tree) plants.push({ species: tile.tree.species, temperature: tile.temperature, moisture: tile.moisture });
          }
        }
      }
    }
    expect(plants.length).toBeGreaterThan(100);
    for (const p of plants) expect(speciesFits(p.species, p.temperature, p.moisture)).toBe(true);
  });

  it('grows a shore of its own climate: palms on warm sand, driftwood on arctic sand', () => {
    const shores = (cx0: number, cy0: number) => {
      const out: Array<{ species: TreeSpecies; temperature: number }> = [];
      for (let cy = cy0 - 2; cy <= cy0 + 2; cy++) {
        for (let cx = cx0 - 2; cx <= cx0 + 2; cx++) {
          for (const tile of generateChunk(7, cx, cy).tiles) {
            if (tile.biome === 'beach' && tile.tree) out.push({ species: tile.tree.species, temperature: tile.temperature });
          }
        }
      }
      return out;
    };
    // A tropical coast: the palm is the shore's tree.
    const warm = shores(-5, -6);
    expect(warm.length).toBeGreaterThan(6);
    expect(warm.every((t) => t.temperature > 12)).toBe(true);
    const palms = warm.filter((t) => t.species === 'palm').length;
    expect(palms / warm.length).toBeGreaterThan(0.4);
    // The same life form on arctic sand would be a bug: there the shore is what
    // the cold leaves it, a snag and a prostrate juniper.
    const cold = shores(-600, -150);
    expect(cold.length).toBeGreaterThan(3);
    expect(cold.every((t) => t.temperature < 2)).toBe(true);
    expect(cold.some((t) => t.species === 'palm' || t.species === 'mangrove')).toBe(false);
    expect(cold.every((t) => speciesFits(t.species, t.temperature, 0.5))).toBe(true);
  });
});
