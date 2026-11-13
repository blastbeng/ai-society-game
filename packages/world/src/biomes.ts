import type { TerrainSample } from './terrain';

/**
 * Biomes are a *physical* classification of climate, soil, relief and water.
 * They are derived, never authored: no biome is placed by hand and no biome
 * carries content. The colours below are the art direction of the ground and
 * the rock, not a cultural label.
 */

export type BiomeId =
  | 'ocean'
  | 'shallow'
  | 'beach'
  | 'wetland'
  | 'grassland'
  | 'meadow'
  | 'forest'
  | 'rainforest'
  | 'taiga'
  | 'tundra'
  | 'glacier'
  | 'alpine'
  | 'snow'
  | 'savanna'
  | 'prairie'
  | 'steppe'
  | 'desert'
  | 'colddesert'
  | 'badlands'
  | 'volcanic';

export type TreeSpecies = 'pine' | 'broadleaf' | 'palm' | 'shrub' | 'dead';

/**
 * The stature each species reaches, in metres: the biological spread of a stand,
 * from the youngest stem that can stand on its own to the oldest giant. A forest
 * is a population of ages and not a row of clones — that is what these ranges
 * are for. They are a fact about the plants, not a label the renderer invents.
 */
export const TREE_SIZES: Record<TreeSpecies, [number, number]> = {
  pine: [4, 24],
  broadleaf: [3, 20],
  palm: [3, 15],
  dead: [1.5, 13],
  shrub: [0.3, 2.6],
};

/** How many silhouettes are baked per species: eight sizes, three shapes each. */
export const TREE_VARIANTS = 8;
/** How many stone outlines are baked: eight shapes, three palettes. */
export const ROCK_VARIANTS = 8;

/**
 * Which baked silhouette a plant of this stature uses.
 *
 * The eight silhouettes of a species are spaced geometrically between the
 * species' shortest and tallest form, so every band stands for the same
 * *relative* step of growth and a plant is always drawn from art of its own
 * size — never one small tree blown up into a giant. The renderer corrects the
 * remaining distance inside the band by scaling, which stays within ±17 %.
 */
export function treeBand(species: TreeSpecies, metres: number): number {
  const [lo, hi] = TREE_SIZES[species];
  const t = Math.min(hi, Math.max(lo, metres));
  const step = Math.log(t / lo) / Math.log(hi / lo);
  return Math.max(0, Math.min(TREE_VARIANTS - 1, Math.round(step * (TREE_VARIANTS - 1))));
}

/** Metres a band stands for: the geometric centre of its slice of the range. */
export function treeBandMetres(species: TreeSpecies, band: number): number {
  const [lo, hi] = TREE_SIZES[species];
  const t = Math.max(0, Math.min(TREE_VARIANTS - 1, band)) / (TREE_VARIANTS - 1);
  return lo * Math.pow(hi / lo, t);
}

export interface BiomeDef {
  id: BiomeId;
  label: string;
  /** ground base, highlight and shadow */
  ground: [string, string, string];
  /** small accents (flowers, pebbles, dry grass) */
  accent: string[];
  /** cliff base, shadow, highlight */
  wall: [string, string, string];
  trees: { species: TreeSpecies; weight: number }[];
  treeChance: number;
  shrubChance: number;
  rockChance: number;
  tuftChance: number;
  flowerChance: number;
  /** 0 = bare, 1 = fully snow covered */
  snow: number;
  /** 0 = dry dust, 1 = wet dark soil */
  wet: number;
  minimap: string;
}

export const BIOMES: Record<BiomeId, BiomeDef> = {
  ocean: {
    id: 'ocean', label: 'Ocean',
    ground: ['#1b5b78', '#2a7691', '#12445c'], accent: ['#3d93a7'],
    wall: ['#3c4f52', '#2a383b', '#556a6b'],
    trees: [], treeChance: 0, shrubChance: 0, rockChance: 0, tuftChance: 0, flowerChance: 0,
    snow: 0, wet: 1, minimap: '#1e6380',
  },
  shallow: {
    id: 'shallow', label: 'Shallow water',
    ground: ['#54b6bf', '#7fd3cf', '#3d96a5'], accent: ['#d8f0e6'],
    wall: ['#6a7f78', '#53645e', '#8a9c90'],
    trees: [], treeChance: 0, shrubChance: 0, rockChance: 0, tuftChance: 0, flowerChance: 0,
    snow: 0, wet: 1, minimap: '#61c2c6',
  },
  beach: {
    id: 'beach', label: 'Shore',
    ground: ['#e3cd97', '#efdda9', '#c7ad76'], accent: ['#f5e8c4', '#b89a63', '#fff4d8'],
    wall: ['#bda16d', '#8f7649', '#d8c08a'],
    trees: [{ species: 'palm', weight: 0.35 }], treeChance: 0.035, shrubChance: 0.05, rockChance: 0.035, tuftChance: 0.1, flowerChance: 0.02,
    snow: 0, wet: 0.25, minimap: '#e6d19a',
  },
  wetland: {
    id: 'wetland', label: 'Wetland',
    ground: ['#5e7f4b', '#76995c', '#47633a'], accent: ['#8ea86a', '#6d5b39', '#d9e6b8'],
    wall: ['#5d5a44', '#43412f', '#77735a'],
    trees: [{ species: 'broadleaf', weight: 0.7 }, { species: 'shrub', weight: 0.3 }], treeChance: 0.12, shrubChance: 0.22, rockChance: 0.01, tuftChance: 0.32, flowerChance: 0.06,
    snow: 0, wet: 0.95, minimap: '#6d8b57',
  },
  grassland: {
    id: 'grassland', label: 'Grassland',
    ground: ['#6fae46', '#83c154', '#578f38'], accent: ['#a5d96c', '#e8d786', '#f2f0dc'],
    wall: ['#7a6b58', '#574b3c', '#9a8a73'],
    trees: [{ species: 'broadleaf', weight: 0.78 }, { species: 'pine', weight: 0.22 }], treeChance: 0.075, shrubChance: 0.08, rockChance: 0.03, tuftChance: 0.32, flowerChance: 0.16,
    snow: 0, wet: 0.2, minimap: '#7cbc4f',
  },
  meadow: {
    id: 'meadow', label: 'Meadow',
    ground: ['#76b34a', '#8bc657', '#5d963d'], accent: ['#f3d766', '#f0f0df', '#d9a7c0', '#a5d96c'],
    wall: ['#7c6d59', '#5a4e3e', '#9c8c74'],
    trees: [{ species: 'broadleaf', weight: 0.85 }, { species: 'pine', weight: 0.15 }], treeChance: 0.06, shrubChance: 0.09, rockChance: 0.02, tuftChance: 0.38, flowerChance: 0.34,
    snow: 0, wet: 0.3, minimap: '#86c757',
  },
  forest: {
    id: 'forest', label: 'Temperate forest',
    ground: ['#588c40', '#6a9f4c', '#426f32'], accent: ['#7f9a4a', '#6b5a36', '#d8cda4'],
    wall: ['#6e6252', '#4e4538', '#8b8069'],
    trees: [{ species: 'broadleaf', weight: 0.62 }, { species: 'pine', weight: 0.38 }], treeChance: 0.28, shrubChance: 0.16, rockChance: 0.025, tuftChance: 0.24, flowerChance: 0.06,
    snow: 0, wet: 0.4, minimap: '#5f9845',
  },
  rainforest: {
    id: 'rainforest', label: 'Rainforest',
    ground: ['#437f38', '#589a48', '#306129'], accent: ['#6fae5a', '#3f5d2e', '#c9c17a'],
    wall: ['#615a48', '#44402f', '#7c735c'],
    trees: [{ species: 'palm', weight: 0.4 }, { species: 'broadleaf', weight: 0.6 }], treeChance: 0.48, shrubChance: 0.28, rockChance: 0.01, tuftChance: 0.2, flowerChance: 0.1,
    snow: 0, wet: 0.85, minimap: '#3f8438',
  },
  taiga: {
    id: 'taiga', label: 'Taiga',
    ground: ['#557c48', '#688f56', '#3f6036'], accent: ['#7e945e', '#5a4a31', '#cfd8c2'],
    wall: ['#66604f', '#48443a', '#807a66'],
    trees: [{ species: 'pine', weight: 0.9 }, { species: 'broadleaf', weight: 0.1 }], treeChance: 0.32, shrubChance: 0.13, rockChance: 0.03, tuftChance: 0.2, flowerChance: 0.03,
    snow: 0.08, wet: 0.45, minimap: '#567d49',
  },
  tundra: {
    id: 'tundra', label: 'Tundra',
    ground: ['#84936c', '#98a47f', '#69785a'], accent: ['#a8b58e', '#7e8c66', '#d7d5bf'],
    wall: ['#6e6a5b', '#514e42', '#8b8774'],
    trees: [{ species: 'shrub', weight: 0.7 }, { species: 'pine', weight: 0.3 }], treeChance: 0.055, shrubChance: 0.2, rockChance: 0.07, tuftChance: 0.24, flowerChance: 0.025,
    snow: 0.24, wet: 0.3, minimap: '#8a9971',
  },
  glacier: {
    id: 'glacier', label: 'Glacier',
    ground: ['#d7e7ec', '#eef5f6', '#b6cbd6'], accent: ['#9ec1d4', '#ffffff', '#7fa7bf'],
    wall: ['#9fb8c6', '#7894a5', '#c6dbe4'],
    trees: [], treeChance: 0, shrubChance: 0, rockChance: 0.015, tuftChance: 0, flowerChance: 0,
    snow: 1, wet: 0.5, minimap: '#d9e9ee',
  },
  alpine: {
    id: 'alpine', label: 'Alpine rock',
    ground: ['#847c6e', '#9a9283', '#696257'], accent: ['#b8afa0', '#6d7f57', '#d8e2e3'],
    wall: ['#7a7265', '#5a544a', '#948b7c'],
    trees: [{ species: 'pine', weight: 0.8 }, { species: 'shrub', weight: 0.2 }], treeChance: 0.05, shrubChance: 0.08, rockChance: 0.16, tuftChance: 0.07, flowerChance: 0.01,
    snow: 0.2, wet: 0.2, minimap: '#8a8275',
  },
  snow: {
    id: 'snow', label: 'Snow and ice',
    ground: ['#e9f0f1', '#f7fbfb', '#ccdbe1'], accent: ['#b9cfd8', '#ffffff', '#dcebed'],
    wall: ['#a9bcc7', '#7f97a6', '#d1e2e8'],
    trees: [], treeChance: 0, shrubChance: 0, rockChance: 0.04, tuftChance: 0, flowerChance: 0,
    snow: 1, wet: 0.3, minimap: '#e9f1f2',
  },
  savanna: {
    id: 'savanna', label: 'Savanna',
    ground: ['#aaa251', '#beb564', '#8c8541'], accent: ['#d8cb7c', '#7c6a3e', '#c6b985'],
    wall: ['#9a7f5c', '#776042', '#b59a72'],
    trees: [{ species: 'broadleaf', weight: 0.55 }, { species: 'palm', weight: 0.25 }, { species: 'dead', weight: 0.2 }], treeChance: 0.08, shrubChance: 0.07, rockChance: 0.045, tuftChance: 0.3, flowerChance: 0.05,
    snow: 0, wet: 0.15, minimap: '#b0a757',
  },
  prairie: {
    id: 'prairie', label: 'Prairie',
    ground: ['#9bae5c', '#b1c26d', '#7d8f48'], accent: ['#cbd886', '#d9c47d', '#f0edcf'],
    wall: ['#8b7c61', '#675b44', '#a79879'],
    trees: [{ species: 'broadleaf', weight: 0.7 }, { species: 'pine', weight: 0.3 }], treeChance: 0.045, shrubChance: 0.06, rockChance: 0.03, tuftChance: 0.34, flowerChance: 0.14,
    snow: 0, wet: 0.15, minimap: '#a3b55f',
  },
  steppe: {
    id: 'steppe', label: 'Steppe',
    ground: ['#a09f68', '#b5b37a', '#84824f'], accent: ['#cbc78d', '#8a7a4e', '#dcd7b4'],
    wall: ['#8f8068', '#6b604d', '#a99a7e'],
    trees: [{ species: 'broadleaf', weight: 0.5 }, { species: 'shrub', weight: 0.5 }], treeChance: 0.025, shrubChance: 0.07, rockChance: 0.05, tuftChance: 0.28, flowerChance: 0.06,
    snow: 0, wet: 0.1, minimap: '#a6a46d',
  },
  desert: {
    id: 'desert', label: 'Hot desert',
    ground: ['#dbbd83', '#e9d29c', '#bd9c61'], accent: ['#f2e0b6', '#b48a55', '#d7a96e'],
    wall: ['#c79a6a', '#a3764c', '#ddb483'],
    trees: [{ species: 'dead', weight: 1 }], treeChance: 0.008, shrubChance: 0.025, rockChance: 0.075, tuftChance: 0.05, flowerChance: 0.005,
    snow: 0, wet: 0, minimap: '#e0c489',
  },
  colddesert: {
    id: 'colddesert', label: 'Cold desert',
    ground: ['#b3ab8f', '#c7bfa2', '#938b72'], accent: ['#d8d1b5', '#857b62', '#c2b48f'],
    wall: ['#8f8874', '#6b6555', '#a9a28c'],
    trees: [{ species: 'dead', weight: 0.7 }, { species: 'shrub', weight: 0.3 }], treeChance: 0.01, shrubChance: 0.04, rockChance: 0.09, tuftChance: 0.08, flowerChance: 0.005,
    snow: 0.06, wet: 0.05, minimap: '#b8b092',
  },
  badlands: {
    id: 'badlands', label: 'Badlands',
    ground: ['#b97655', '#c98a65', '#94573f'], accent: ['#d9a27d', '#7c4634', '#c7a06d'],
    wall: ['#a85f45', '#7c412e', '#c47b5c'],
    trees: [{ species: 'dead', weight: 1 }], treeChance: 0.005, shrubChance: 0.03, rockChance: 0.12, tuftChance: 0.05, flowerChance: 0.005,
    snow: 0, wet: 0, minimap: '#bb7a58',
  },
  volcanic: {
    id: 'volcanic', label: 'Volcanic rock',
    ground: ['#57504c', '#6b625d', '#403a37'], accent: ['#8a7e75', '#a5502f', '#2e2a28'],
    wall: ['#4d4744', '#332f2d', '#655d58'],
    trees: [], treeChance: 0, shrubChance: 0.01, rockChance: 0.18, tuftChance: 0.02, flowerChance: 0,
    snow: 0, wet: 0.1, minimap: '#59524e',
  },
};

export const BIOME_LIST: BiomeDef[] = Object.values(BIOMES);

export interface WaterSample {
  kind: 'sea' | 'lake' | 'river' | null;
  surface: number;
  depth: number;
}

/**
 * Physical biome classification. `water` is used only to distinguish shallow
 * sea from dry shore; it never selects content.
 */
export function classifyBiome(t: TerrainSample, water: WaterSample): BiomeId {
  const h = t.height;
  const temp = t.temperature;
  const moist = t.moisture;

  if (water.kind === 'sea') return h > -10 ? 'shallow' : 'ocean';
  if (water.kind === 'lake' || water.kind === 'river') return 'shallow';

  if (h < 2.6) return 'beach';
  if (temp < -13) return 'glacier';
  if (h > 1850 || (h > 1500 && temp < -4)) return 'snow';
  if (temp < -4) return 'alpine';
  if (h > 1050) return 'alpine';
  if (t.mountain * 0.55 + t.ridge * 0.45 > 0.78 && h > 520 && temp > 2) return 'volcanic';
  if (temp < 1.5) return 'tundra';
  if (temp < 8.5) return moist > 0.32 ? 'taiga' : 'tundra';
  if (temp < 15) {
    if (h < 8 && t.slope < 1.4 && moist > 0.7) return 'wetland';
    if (moist > 0.6) return 'forest';
    if (moist > 0.48) return 'meadow';
    if (moist > 0.3) return 'grassland';
    if (moist > 0.16) return 'steppe';
    return 'colddesert';
  }
  if (temp < 23) {
    if (moist > 0.7) return 'forest';
    if (moist > 0.52) return 'meadow';
    if (moist > 0.28) return 'grassland';
    if (moist > 0.16) return 'prairie';
    if (moist > 0.09) return 'steppe';
    if (t.slope > 2.4) return 'badlands';
    return 'desert';
  }
  if (moist > 0.62) return 'rainforest';
  if (moist > 0.34) return 'savanna';
  if (moist > 0.14) return 'steppe';
  if (t.slope > 2.6) return 'badlands';
  return 'desert';
}


