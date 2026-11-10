import { WORLD } from './params';
import { hash2, valueNoise } from './noise';
import { sampleTerrain, levelOfHeight, vegetationNoise } from './terrain';
import { classifyBiome, BIOMES, type BiomeId, type TreeSpecies, type WaterSample } from './biomes';
import { waterAt } from './hydrology';

export interface Tree {
  species: TreeSpecies;
  variant: number;
  scale: number;
  phase: number;
  /** 0..1 sway amplitude multiplier (young trees move more than old ones). */
  sway: number;
}

export interface Rock {
  variant: number;
  scale: number;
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
  temperature: number;
  moisture: number;
  slope: number;
  /** Height gradient (m per tile), used by the sun shading of the ground. */
  gradX: number;
  gradY: number;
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
   * of the same art cover many tiles instead of a per-tile mosaic. */
  paint: number;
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
}

export interface Chunk {
  cx: number;
  cy: number;
  size: number;
  tiles: Tile[];
  /** Waterfalls inside the chunk. */
  waterfalls: Waterfall[];
}

export interface Waterfall {
  x: number;
  y: number;
  /** Whole terraces the river drops over this edge. */
  dropLevels: number;
  width: number;
  dir: 'se' | 'sw';
}

export function chunkKey(cx: number, cy: number): string {
  return `${cx},${cy}`;
}

function makeTile(seed: number, x: number, y: number): Tile {
  const t = sampleTerrain(seed, x, y);
  const sample = waterAt(seed, x, y, t.height);
  const water = sample.kind ? sample : null;
  const biome = classifyBiome(t, sample);
  const def = BIOMES[biome];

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

  if (!water) {
    const patch = vegetationNoise(seed, x, y);
    const region = valueNoise(seed ^ 0x5eed9, x * 0.018, y * 0.018);
    const slopePenalty = t.slope > 2.4 ? 0.25 : t.slope > 1.2 ? 0.65 : 1;
    // Forests grow in stands with clearings, not as an even carpet.
    const openness = Math.max(0, Math.min(1, (patch - 0.22) / 0.78));
    const forestFactor = Math.pow(openness, 1.3) * (0.35 + region * 0.9);
    const treeChance = def.treeChance * forestFactor * slopePenalty * 1.15;
    if (def.trees.length && h < treeChance) {
      let pick = h / Math.max(treeChance, 1e-6);
      let species: TreeSpecies = def.trees[0].species;
      for (const option of def.trees) {
        if (pick < option.weight) {
          species = option.species;
          break;
        }
        pick -= option.weight;
      }
      tree = {
        species,
        variant: Math.floor(hash2(seed ^ 0x9e11, x, y) * 1000) % 5,
        scale: 0.82 + hash2(seed ^ 0x9e12, x, y) * 0.42,
        phase: hash2(seed ^ 0x9e13, x, y) * Math.PI * 2,
        sway: 0.6 + hash2(seed ^ 0x9e14, x, y) * 0.6,
      };
    }
    if (!tree) {
      if (hash2(seed ^ 0x5a11, x, y) < def.shrubChance) shrub = 1 + (Math.floor(hash2(seed ^ 0x5a12, x, y) * 3) % 3);
      if (hash2(seed ^ 0x5a13, x, y) < def.rockChance * (0.6 + Math.min(5, t.slope) * 0.35)) {
        rock = {
          variant: Math.floor(hash2(seed ^ 0x5a14, x, y) * 1000) % 4,
          scale: 0.7 + hash2(seed ^ 0x5a15, x, y) * 0.75,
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

  return {
    x, y, height, terrainHeight: t.height, level, biome,
    temperature: t.temperature, moisture: t.moisture, slope: t.slope,
    gradX: t.gradX, gradY: t.gradY,
    water, waterLevel, tree, rock, shrub, tuft, flower, reed, pebble,
    seed: h, paint: Math.floor(valueNoise(seed ^ 0x9a71, x * 0.035, y * 0.035) * 10) % 10,
    tone: valueNoise(seed ^ 0x7a55, x * 0.0065, y * 0.0065) * 2 - 1,
    edgeRightLevel: level, edgeLeftLevel: level, waterNb: 0,
  };
}

function surfaceLevel(t: Tile): number {
  return t.water ? t.waterLevel : t.level;
}

/**
 * A chunk is generated with a one-tile halo so cliff faces, shore foam and
 * waterfalls at the chunk edge sample the *same* neighbour the adjacent chunk
 * will draw. That is why there is no seam when a chunk boundary is crossed.
 */
export function generateChunk(seed: number, cx: number, cy: number): Chunk {
  const size = WORLD.CHUNK_TILES;
  const ox = cx * size;
  const oy = cy * size;
  const extSize = size + 2;
  const ext: Tile[] = new Array(extSize * extSize);
  for (let j = -1; j <= size; j++) {
    for (let i = -1; i <= size; i++) {
      ext[(j + 1) * extSize + (i + 1)] = makeTile(seed, ox + i, oy + j);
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
          || nw.water?.kind === 'sea' || nw.water?.kind === 'lake' || ne.water?.kind === 'sea' || ne.water?.kind === 'lake') && (
          tile.biome === 'grassland' || tile.biome === 'meadow' || tile.biome === 'forest'
          || tile.biome === 'taiga' || tile.biome === 'wetland' || tile.biome === 'savanna'
          || tile.biome === 'steppe' || tile.biome === 'prairie' || tile.biome === 'rainforest'
          || tile.biome === 'tundra'
        )) {
          tile.biome = 'beach';
        }
      }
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

  const waterfalls: Waterfall[] = [];
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const tile = tiles[j * size + i];
      if (tile.water?.kind !== 'river') continue;
      const seIdx = j * size + i + 1;
      const swIdx = (j + 1) * size + i;
      if (i + 1 < size) {
        const other = tiles[seIdx];
        if (!other.water) continue;
        const drop = tile.waterLevel - other.waterLevel;
        if (drop > 0 && drop < 25) {
          waterfalls.push({ x: tile.x, y: tile.y, dropLevels: drop, width: other.water.kind === 'river' ? 2.6 : 1.9, dir: 'se' });
        }
      }
      if (j + 1 < size) {
        const other = tiles[swIdx];
        if (!other.water) continue;
        const drop = tile.waterLevel - other.waterLevel;
        if (drop > 0 && drop < 25) {
          waterfalls.push({ x: tile.x, y: tile.y, dropLevels: drop, width: other.water.kind === 'river' ? 2.6 : 1.9, dir: 'sw' });
        }
      }
    }
  }

  return { cx, cy, size, tiles, waterfalls };
}

/** A single tile without building a whole chunk (used by spawn search and tests). */
export function tileAt(seed: number, x: number, y: number): Tile {
  return makeTile(seed, x, y);
}
