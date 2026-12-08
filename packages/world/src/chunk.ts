import { BODY, WORLD } from './params';
import { hash2, smoothstep, valueNoise } from './noise';
import { sampleTerrain, levelOfHeight, vegetationNoise } from './terrain';
import { applyGround, type GroundShift } from './ground';
import {
  classifyBiome, pickSpecies, BIOMES, ROCK_VARIANTS, SHORE_INLAND, TREE_SIZES, TREE_VARIANTS, treeBand,
  type BiomeDef, type BiomeId, type TreeSpecies, type WaterSample,
} from './biomes';
import { waterAt } from './hydrology';
import { growsIn, materialOf, shiftMaterial, type MaterialId } from './material';
import { ecotoneOf, type Ecotone } from './ecotone';

export interface Tree {
  species: TreeSpecies;
  variant: number;
  /**
   * How much canopy this stem closes over the ground, in multiples of a mature
   * tree of its species. It is what shelter is made of (see `body.ts`), and it
   * is *not* the stature: a thin sapling shades nobody.
   */
  scale: number;
  /** The plant's own height, metres. The drawing is derived from this. */
  metres: number;
  /** Crown aspect: 1 is the species' own shape, more is a broader tree. */
  crown: number;
  /** Mirror of the baked silhouette — a free second shape, not a new species. */
  flip: boolean;
  phase: number;
  /** 0..1 sway amplitude multiplier (young trees move more than old ones). */
  sway: number;
}

export interface Rock {
  variant: number;
  scale: number;
  /** Mirror of the baked outline: the same stone seen from another side. */
  flip: boolean;
  phase: number;
}

export interface Tile {
  x: number;
  y: number;
  /** Ground height after the river bed is carved (metres). */
  height: number;
  /** Elevation of the untouched terrain (metres). */
  terrainHeight: number;
  level: number;
  biome: BiomeId;
  /**
   * What this tile's surface is made of — the earth a hand laid on it, or the
   * planet's own (`material.ts`). The walk reads it for its bearing, the map
   * paints it, and it is derived, never stored: a tile is rebuilt from the seed
   * and the moved ground exactly as the height is.
   */
  material: MaterialId;
  /**
   * The material this tile wears because an act **laid** it there, and `null`
   * where the surface is the planet's own. The two are the same word when no
   * earth has moved, but the map needs to know the difference: a meadow is drawn
   * from its biome, a causeway from the earth it was built of.
   */
  earth: MaterialId | null;
  temperature: number;
  moisture: number;
  slope: number;
  /**
   * Height gradient (m per tile) over an 8 m baseline. The *simulation* reads it
   * (the walk's bearing, the way a fire climbs), so it is never a drawing value.
   */
  gradX: number;
  gradY: number;
  /**
   * The same gradient, low-passed over a 3×3 block of tiles (`RELIEF_TILES`).
   *
   * It exists because the drawn light needs a *slope*, not a difference between
   * one tile and the next: on terraced ground the fine gradient is non-zero only
   * on the row of tiles along a contour, so lighting the ground with it painted a
   * one-tile band of shade along every contour line — the "hedge maze" of the
   * meadows (fixed 2026-12-02, session 104). The block average is the slope of
   * the *hillside* the terrace is a step of, so the light runs across a meadow
   * instead of tracing its steps. It borrows the chunk's halo, so two chunks
   * compute the same value on the tiles they share and no seam appears.
   */
  reliefX: number;
  reliefY: number;
  water: WaterSample | null;
  waterLevel: number;
  tree: Tree | null;
  rock: Rock | null;
  shrub: number;
  tuft: number;
  flower: number;
  reed: number;
  pebble: number;
  /** Stable per-tile random in [0,1) for art variation. */
  seed: number;
  /** Ground decal variant, chosen from a low-frequency field so that patches
   * of the same art cover many tiles instead of a per-tile mosaic. It is a
   * *pattern* index only: the bake shifts no tone by it (a quantised tone is a
   * contour map of the field, and a meadow of it is a hedge maze — fixed
   * 2026-12-02, session 104). */
  paint: number;
  /**
   * How sun-dried the ground is, 0..1, from the same low-frequency field that
   * picks `paint` but **not quantised**: continuous, so the renderer can warm the
   * tile by a fraction instead of switching a whole variant to straw (a hard edge
   * between a green tile and a straw one is a stripe across the field).
   */
  dry: number;
  /** Slow tonal field in [-1, 1] (one period of a few hundred tiles). The
   * renderer uses it to vary the ground brightness across a meadow or a plain;
   * being low frequency it can never read as a per-tile checkerboard. */
  tone: number;
  /** Surface terrace of the (x+1,y) neighbour, for the south-east cliff face. */
  edgeRightLevel: number;
  /** Surface terrace of the (x,y+1) neighbour, for the south-west cliff face. */
  edgeLeftLevel: number;
  /** Bitmask of neighbours that are water: 1=SE, 2=SW, 4=NW, 8=NE. */
  waterNb: number;
  /**
   * The neighbouring biome whose ground is mixed into this tile's, and how much
   * (`ecotone.ts`), or `null` in the interior of a biome and on the water.
   *
   * It exists because the classification is a cascade of thresholds and a biome
   * boundary is therefore drawn on the lattice: the map painted the whole palette
   * difference between two biomes on the one line between them, which read as a
   * ruled border across the landscape instead of an ecotone. This is a field of
   * the *drawing* — the simulation's own label, and everything that grows or is
   * foraged, still reads `biome` — and it is derived from the surrounding labels,
   * filled over the chunk's halo by the same block pass as `reliefX/Y`, so two
   * chunks agree on the tiles they share.
   */
  ecotone: Ecotone | null;
}

export interface Chunk {
  cx: number;
  cy: number;
  size: number;
  tiles: Tile[];
  /** Waterfalls inside the chunk. */
  waterfalls: Waterfall[];
  /** Tiles that a fall lands on: the plunge pool under a cascade. */
  cascades: Cascade[];
}

export interface Waterfall {
  x: number;
  y: number;
  /** Whole terraces the river drops over this edge. */
  dropLevels: number;
  /** Width of the falling water on the face, in tiles. */
  width: number;
  /** Which face of the tile the water spills over: `se` = the face shared
   * with (x+1, y), `sw` = the face shared with (x, y+1). Absolute in the
   * projection: the camera never rotates, so a face is a fixed edge. */
  dir: 'se' | 'sw';
  /** The tile the water lands on. */
  to: { x: number; y: number };
}

/** The whitewash of a fall: the water sheet lands on this tile, so the foam
 * lives here and not on the lip (a foam body per falling tile drew a string of
 * separate specks along one edge). */
export interface Cascade {
  x: number;
  y: number;
  /** Terraces dropped by the highest incoming face. */
  dropLevels: number;
  /** Water pours over this tile's north-west edge (the se face of (x-1, y)). */
  nw: boolean;
  /** Water pours over this tile's north-east edge (the sw face of (x, y-1)). */
  ne: boolean;
}

export function chunkKey(cx: number, cy: number): string {
  return `${cx},${cy}`;
}

function makeTile(seed: number, x: number, y: number, shifts?: readonly GroundShift[]): Tile {
  // The ground a body stands on is the planet's field plus everything that has
  // moved: a tile is never generated from a field the water and the walk do not
  // read (see `ground.ts`).
  const t = applyGround(sampleTerrain(seed, x, y), seed, x, y, shifts);
  const sample = waterAt(seed, x, y, t.height, shifts);
  const water = sample.kind ? sample : null;
  const biome = classifyBiome(t, sample);
  const def = BIOMES[biome];

  // What the surface is made of. The earth a hand laid is read first — it is the
  // surface a body meets and the map paints — and where nothing has moved the
  // planet's own substance is derived from the ground as it stands.
  // The act that moved this tile was found by the same walk that computed its
  // height (`applyGround`), so naming the earth costs a lookup and not a second
  // pass over the world's history.
  // A cut is not laid earth: the ground it names went down where a heap was dug
  // and no surface was laid, so the tile keeps the planet's own material at its
  // new, lower height — a hole in a meadow refills with meadow, not with the
  // heap's earth standing somewhere else.
  const earth = t.shift && !t.shift.cut ? shiftMaterial(seed, t.shift) : null;
  const material = earth ?? materialOf(t, water, seed, x, y);
  // Bare earth brings no seed with it: a causeway of sand laid across a meadow
  // does not sprout the meadow it was cut from.
  const bare = earth !== null && !growsIn(earth);

  let height = t.height;
  if (sample.kind === 'river') height = Math.min(height, sample.surface - WORLD.RIVER_BED_CARVE_M);
  if (sample.kind === 'lake') height = Math.min(height, sample.surface - 0.25);

  const waterLevel = sample.kind ? levelOfHeight(sample.surface) : levelOfHeight(height);
  let level = levelOfHeight(height);
  if (sample.kind === 'river') level = waterLevel;
  const h = hash2(seed ^ 0x7411, x, y);

  let tree: Tree | null = null;
  let rock: Rock | null = null;
  let shrub = 0;
  let tuft = 0;
  let flower = 0;
  let reed = 0;
  let pebble = 0;

  if (!water && !bare) {
    const patch = vegetationNoise(seed, x, y);
    const region = valueNoise(seed ^ 0x5eed9, x * 0.018, y * 0.018);
    const slopePenalty = t.slope > 2.4 ? 0.25 : t.slope > 1.2 ? 0.65 : 1;
    // Forests grow in stands with clearings, not as an even carpet.
    const openness = Math.max(0, Math.min(1, (patch - 0.22) / 0.78));
    const forestFactor = Math.pow(openness, 1.3) * (0.35 + region * 0.9);
    const treeChance = def.treeChance * forestFactor * slopePenalty * 1.15;
    // The mix of the biome, minus the life forms this tile's climate rules out:
    // a stand grows what can stand here (see `SPECIES_CLIMATE`).
    const species = def.trees.length && h < treeChance
      ? pickSpecies(def.trees, h / Math.max(treeChance, 1e-6), t.temperature, t.moisture)
      : null;
    if (species) {
      // A stand is a population of ages: most stems are young and a few are
      // giants. The draw is skewed towards the young end (a forest is not a
      // plantation of equal trunks) but never excludes the oldest, so a walk
      // through a wood crosses saplings, poles and crowns that hide the sky.
      const [young, old] = TREE_SIZES[species];
      const stature = Math.pow(hash2(seed ^ 0x9e17, x, y), 1.7);
      const metres = young + (old - young) * stature;
      tree = {
        species,
        // The silhouette is the one baked for this stature: a sapling is drawn
        // from sapling art, a giant from giant art (see `treeBand`).
        variant: treeBand(species, metres),
        // Shelter is read by the body, so this formula is untouched by the art:
        // a change here would change who survives a cold night.
        scale: 0.82 + hash2(seed ^ 0x9e12, x, y) * 0.42,
        metres,
        crown: 0.85 + hash2(seed ^ 0x9e15, x, y) * 0.35,
        flip: hash2(seed ^ 0x9e16, x, y) < 0.5,
        phase: hash2(seed ^ 0x9e13, x, y) * Math.PI * 2,
        sway: 0.6 + hash2(seed ^ 0x9e14, x, y) * 0.6,
      };
    }
    if (!tree) {
      if (hash2(seed ^ 0x5a11, x, y) < def.shrubChance) shrub = 1 + (Math.floor(hash2(seed ^ 0x5a12, x, y) * 1000) % TREE_VARIANTS);
      if (hash2(seed ^ 0x5a13, x, y) < def.rockChance * (0.6 + Math.min(5, t.slope) * 0.35)) {
        rock = {
          variant: Math.floor(hash2(seed ^ 0x5a14, x, y) * 1000) % ROCK_VARIANTS,
          // From a stone half a metre across to a boulder taller than a person.
          scale: 0.45 + Math.pow(hash2(seed ^ 0x5a15, x, y), 1.5) * 1.15,
          flip: hash2(seed ^ 0x5a17, x, y) < 0.5,
          phase: hash2(seed ^ 0x5a16, x, y) * 6.28,
        };
      }
    }
    if (!tree && !rock) {
      if (hash2(seed ^ 0x5a20, x, y) < def.tuftChance) tuft = 1 + (Math.floor(hash2(seed ^ 0x5a21, x, y) * 4) % 4);
      if (hash2(seed ^ 0x5a22, x, y) < def.flowerChance) flower = 1 + (Math.floor(hash2(seed ^ 0x5a23, x, y) * 4) % 4);
      if (biome === 'wetland' || biome === 'beach' || biome === 'shallow') {
        if (hash2(seed ^ 0x5a24, x, y) < 0.3) reed = 1 + (Math.floor(hash2(seed ^ 0x5a25, x, y) * 3) % 3);
      }
      if (hash2(seed ^ 0x5a26, x, y) < 0.06) pebble = 1 + (Math.floor(hash2(seed ^ 0x5a27, x, y) * 3) % 3);
    }
  }

  // The ground's own slow field, read once for both the pattern variant and the
  // dryness: the same noise, so a patch that is drawn with one variant is the
  // patch that is drawn a little drier.
  const pn = valueNoise(seed ^ 0x9a71, x * 0.035, y * 0.035);

  return {
    x, y, height, terrainHeight: t.height, level, biome, material, earth,
    temperature: t.temperature, moisture: t.moisture, slope: t.slope,
    gradX: t.gradX, gradY: t.gradY,
    // Filled by the block pass at the end of `generateChunk`, over the halo.
    reliefX: t.gradX, reliefY: t.gradY,
    water, waterLevel, tree, rock, shrub, tuft, flower, reed, pebble,
    seed: h, paint: Math.min(9, Math.max(0, Math.floor(pn * 10))),
    dry: smoothstep(0.6, 0.95, pn),
    tone: valueNoise(seed ^ 0x7a55, x * 0.0065, y * 0.0065) * 2 - 1,
    edgeRightLevel: level, edgeLeftLevel: level, waterNb: 0,
    // Filled by the block pass at the end of `generateChunk`, over the halo.
    ecotone: null,
  };
}

function surfaceLevel(t: Tile): number {
  return t.water ? t.waterLevel : t.level;
}

/**
 * A shore that the water has just reclassified keeps the density it was given
 * and loses the species of the inland it came from: tropical sand grows palms
 * and a mangrove, an arctic one a driftwood snag and a prostrate juniper, and a
 * lake shore in the taiga the conifers that come down to the waterline. The mix
 * is the shore's own plus the mix of the land behind it, filtered by the climate
 * (`SPECIES_CLIMATE`) — never the palm that was standing on the dune.
 */
function shoreFlora(seed: number, tile: Tile, inland: BiomeDef): void {
  if (!tile.tree) return;
  const species = pickSpecies(
    [...BIOMES.beach.trees, ...inland.trees],
    hash2(seed ^ 0x6c05, tile.x, tile.y),
    tile.temperature,
    tile.moisture,
  );
  if (!species) {
    // Nothing of this shore can stand in this climate: bare sand is the honest
    // answer, and the stone and the tufts it keeps are drawn from the beach.
    tile.tree = null;
    return;
  }
  const [young, old] = TREE_SIZES[species];
  const stature = Math.pow(hash2(seed ^ 0x9e17, tile.x, tile.y), 1.7);
  const metres = young + (old - young) * stature;
  tile.tree.species = species;
  tile.tree.metres = metres;
  tile.tree.variant = treeBand(species, metres);
}

/**
 * A chunk is generated with a one-tile halo so cliff faces, shore foam and
 * waterfalls at the chunk edge sample the *same* neighbour the adjacent chunk
 * will draw. That is why there is no seam when a chunk boundary is crossed.
 */
export function generateChunk(seed: number, cx: number, cy: number, shifts?: readonly GroundShift[]): Chunk {
  const size = WORLD.CHUNK_TILES;
  const ox = cx * size;
  const oy = cy * size;
  const extSize = size + 2;
  const ext: Tile[] = new Array(extSize * extSize);
  for (let j = -1; j <= size; j++) {
    for (let i = -1; i <= size; i++) {
      ext[(j + 1) * extSize + (i + 1)] = makeTile(seed, ox + i, oy + j, shifts);
    }
  }

  // First pass: shore classification and display level of the bank. It runs
  // over the halo as well so that a chunk edge samples exactly the same bank
  // level its neighbour will use.
  for (let j = 0; j < extSize; j++) {
    for (let i = 0; i < extSize; i++) {
      const tile = ext[j * extSize + i];
      const se = i + 1 < extSize ? ext[j * extSize + i + 1] : tile;
      const sw = j + 1 < extSize ? ext[(j + 1) * extSize + i] : tile;
      const nw = i > 0 ? ext[j * extSize + i - 1] : tile;
      const ne = j > 0 ? ext[(j - 1) * extSize + i] : tile;
      tile.waterNb =
        (se.water ? 1 : 0) | (sw.water ? 2 : 0) | (nw.water ? 4 : 0) | (ne.water ? 8 : 0);
      if (!tile.water && tile.waterNb) {
        const bank = Math.max(
          se.water ? se.waterLevel : -1,
          sw.water ? sw.waterLevel : -1,
          nw.water ? nw.waterLevel : -1,
          ne.water ? ne.waterLevel : -1,
        );
        if (bank > tile.level) tile.level = bank;
        if ((se.water?.kind === 'sea' || se.water?.kind === 'lake' || sw.water?.kind === 'sea' || sw.water?.kind === 'lake'
          || nw.water?.kind === 'sea' || nw.water?.kind === 'lake' || ne.water?.kind === 'sea' || ne.water?.kind === 'lake')
          && SHORE_INLAND.includes(tile.biome)) {
          const inland = BIOMES[tile.biome];
          tile.biome = 'beach';
          shoreFlora(seed, tile, inland);
        }
      }
    }
  }

  // Second pass: the low-passed gradient the drawn light reads (`Tile.reliefX`).
  //
  // The fine gradient is a property of the *tile*: on terraced ground it is
  // non-zero only along the row of tiles where the terrace steps, which is why
  // casting the light with it drew a one-tile band of shade along every contour
  // of a meadow — a staircase, not a slope. Averaged over a 3×3 block the field
  // becomes the slope of the hillside the terrace is a step of. The pass covers
  // the inner tiles only and borrows the halo, so a tile on a chunk boundary and
  // the same tile seen from the neighbouring chunk are averaged over the same
  // nine world positions and no seam appears.
  for (let j = 1; j <= size; j++) {
    for (let i = 1; i <= size; i++) {
      const tile = ext[j * extSize + i];
      let sx = 0;
      let sy = 0;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          const n = ext[(j + dj) * extSize + i + di];
          sx += n.gradX;
          sy += n.gradY;
        }
      }
      tile.reliefX = sx / 9;
      tile.reliefY = sy / 9;
    }
  }

  // Third pass: the ecotone (`Tile.ecotone`), over the same halo and for the same
  // reason — the window a tile is mixed over is the world's nine positions and not
  // the chunk's, so the band does not restart at a chunk edge. It runs after the
  // shore pass, because the shore is where a land tile becomes `beach` and the
  // beach is one of the grounds that is not mixed.
  const ring: BiomeId[] = [];
  for (let j = 1; j <= size; j++) {
    for (let i = 1; i <= size; i++) {
      const tile = ext[j * extSize + i];
      ring.length = 0;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          if (di === 0 && dj === 0) continue;
          ring.push(ext[(j + dj) * extSize + i + di].biome);
        }
      }
      tile.ecotone = ecotoneOf(tile.biome, ring);
    }
  }

  const tiles: Tile[] = new Array(size * size);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const tile = ext[(j + 1) * extSize + (i + 1)];
      const se = ext[(j + 1) * extSize + (i + 2)];
      const sw = ext[(j + 2) * extSize + (i + 1)];
      tile.edgeRightLevel = surfaceLevel(se);
      tile.edgeLeftLevel = surfaceLevel(sw);
      tiles[j * size + i] = tile;
    }
  }

  // A waterfall is a *face* the drawn water surface steps down over, and the
  // drop is exactly the difference of the two surfaces: `waterLevel` is the
  // elevation field quantised to terraces, so water can only spill over the edge
  // its surface is higher than. Nothing here decides that a river "has" a fall;
  // the field decides, and a flat river has none.
  const waterfalls: Waterfall[] = [];
  const cascadeBy = new Map<string, Cascade>();
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const tile = tiles[j * size + i];
      if (!tile.water) continue;

      // The tiles that can pour *onto* this one: (x-1, y) over the se face and
      // (x, y-1) over the sw face. Both come from the halo, so a fall that
      // starts in the neighbouring chunk still gets its plunge pool drawn here.
      for (const [dx, dy, edge] of [[-1, 0, 'nw'], [0, -1, 'ne']] as const) {
        if (dx < 0 && i === 0) continue;
        if (dy < 0 && j === 0) continue;
        const up = ext[(j + 1 + dy) * extSize + (i + 1 + dx)];
        if (!up.water || up.water.kind === 'sea') continue;
        const drop = up.waterLevel - tile.waterLevel;
        if (drop <= 0 || drop >= 25) continue;
        const key = `${tile.x},${tile.y}`;
        const prev = cascadeBy.get(key);
        if (prev) {
          prev[edge] = true;
          prev.dropLevels = Math.max(prev.dropLevels, drop);
        } else {
          cascadeBy.set(key, { x: tile.x, y: tile.y, dropLevels: drop, nw: edge === 'nw', ne: edge === 'ne' });
        }
      }

      if (tile.water.kind === 'sea') continue;
      // The sea is one flat surface: a sea tile can never be the top of a fall.
      const faces: { other: Tile; dir: 'se' | 'sw' }[] = [];
      if (i + 1 < size) faces.push({ other: tiles[j * size + i + 1], dir: 'se' });
      if (j + 1 < size) faces.push({ other: tiles[(j + 1) * size + i], dir: 'sw' });
      for (const face of faces) {
        // Each face is tested on its own: a dry se neighbour used to hide the
        // sw face behind a `continue` and silently delete half the cascades.
        if (!face.other.water) continue;
        const drop = tile.waterLevel - face.other.waterLevel;
        if (drop <= 0 || drop >= 25) continue;
        waterfalls.push({
          x: tile.x,
          y: tile.y,
          dropLevels: drop,
          width: face.other.water.kind === 'river' ? 2.6 : 1.9,
          dir: face.dir,
          to: face.dir === 'se' ? { x: tile.x + 1, y: tile.y } : { x: tile.x, y: tile.y + 1 },
        });
      }
    }
  }
  const cascades = [...cascadeBy.values()];

  return { cx, cy, size, tiles, waterfalls, cascades };
}

/** A single tile without building a whole chunk (used by spawn search and tests). */
export function tileAt(seed: number, x: number, y: number, shifts?: readonly GroundShift[]): Tile {
  return makeTile(seed, x, y, shifts);
}

/**
 * Whether a body standing on one tile can walk onto the next: dry ground, or
 * water shallow enough to wade, and no rise or drop past a step.
 *
 * This is *the* step rule of the world. The water flood, the route search and
 * the walking itself all read it here, because three copies of one rule drift
 * apart — and a route that crosses a face the legs then refuse is a body
 * standing against a terrace until it dies of thirst. That is not a hypothesis:
 * it is what the production band did for fifty simulated days, and the copies
 * had already been re-unified once by hand before that.
 */
export function canStep(here: Tile, next: Tile): boolean {
  if (next.water && next.water.depth > BODY.WADE_DEPTH_M) return false;
  return Math.abs(next.height - here.height) <= BODY.CLIFF_STEP_M;
}
