import { clamp } from './noise';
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

/**
 * The life forms the world grows, as a *physical* classification: a conifer, a
 * broadleaf, a mangrove, a thorn tree, a succulent, a rosette, a shrub, a snag.
 * These are not content and not culture: they are the shapes a plant takes in a
 * climate, and each one is drawn from its own art (see `apps/web/src/render`).
 *
 * The list is deliberately the flora of the planet and not a decoration set: a
 * desert without a cactus was not a desert, it was a beach with a rock.
 */
export type TreeSpecies =
  | 'pine'
  | 'broadleaf'
  | 'birch'
  | 'palm'
  | 'acacia'
  | 'juniper'
  | 'mangrove'
  | 'cactus'
  | 'agave'
  | 'shrub'
  | 'dead';

/**
 * The stature each species reaches, in metres: the biological spread of a stand,
 * from the youngest stem that can stand on its own to the oldest giant. A forest
 * is a population of ages and not a row of clones — that is what these ranges
 * are for. They are a fact about the plants, not a label the renderer invents.
 */
export const TREE_SIZES: Record<TreeSpecies, [number, number]> = {
  pine: [4, 24],
  broadleaf: [3, 20],
  // A birch is a slender tree of the cold and the temperate edge: shorter-lived
  // than the conifer beside it, and never a giant.
  birch: [5, 18],
  palm: [3, 15],
  // A flat-topped thorn tree: the umbrella of a savanna is wider than it is tall
  // and rarely a forest giant.
  acacia: [3, 16],
  // A juniper is a shrub that becomes a small tree: the alpine and steppe edge
  // of the conifers.
  juniper: [1.0, 9],
  // A mangrove stands on its own stilts above the water it grows out of.
  mangrove: [3, 13],
  // The tallest columnar cactus is a tree of the desert; the youngest is a stem.
  cactus: [0.8, 7],
  // A rosette succulent never becomes a tree: it is the ground's own succulent,
  // and its tallest form is the flowering one.
  agave: [0.5, 3],
  dead: [1.5, 13],
  shrub: [0.3, 2.6],
};

/**
 * The climate a life form can occupy: the mean annual air temperature, in °C,
 * and the soil moisture, 0..1, inside which it is able to hold the ground.
 *
 * This is what makes a shore a shore, and what keeps a plant out of a country it
 * could not survive. The classification of a tile says which plant community may
 * stand there (`BIOMES[biome].trees`); the envelope says which of those life
 * forms the climate of *that* tile actually lets grow — so a palm does not take
 * root on arctic sand and a birch does not stand on a tropical beach. A snag and
 * a shrub stand almost anywhere: they are what is left when the rest cannot.
 *
 * The limits are wide on purpose: they exclude a biome's climate, not a bad
 * season. They are facts about the plants, expressed in the same air temperature
 * the terrain model reports, and they are read only where a mix is drawn.
 */
export interface SpeciesClimate {
  /** Mean annual air temperature, °C, that the species survives. */
  temp: [number, number];
  /** Soil moisture, 0..1, below which it cannot keep its ground. */
  moisture: [number, number];
}

export const SPECIES_CLIMATE: Record<TreeSpecies, SpeciesClimate> = {
  // Boreal and montane conifer: the widest cold range of the trees.
  pine: { temp: [-38, 26], moisture: [0.05, 1] },
  // Temperate broadleaf: killed by hard frost, and out of the dry edge of a steppe.
  broadleaf: { temp: [0, 34], moisture: [0.2, 1] },
  // Birch: cold and continental, and never a tree of the tropics.
  birch: { temp: [-30, 22], moisture: [0.15, 1] },
  // Palms are tropical and subtropical: frost is their limit.
  palm: { temp: [12, 40], moisture: [0.1, 1] },
  // The thorn tree of the dry tropics: heat and a dry season, not a rainforest.
  acacia: { temp: [10, 42], moisture: [0, 0.68] },
  // Juniper is the survivor of the conifers: cold, heat, rock and drought.
  juniper: { temp: [-30, 30], moisture: [0, 0.9] },
  // Mangrove needs warm water at its roots: the one life form with a floor of
  // moisture, because it stands in the water it grows out of.
  mangrove: { temp: [16, 40], moisture: [0.45, 1] },
  // A cactus is a desert plant: it rots in wet soil and dies in a hard frost.
  cactus: { temp: [2, 45], moisture: [0, 0.55] },
  // A rosette succulent takes more cold than a columnar cactus, the same dry.
  agave: { temp: [-4, 45], moisture: [0, 0.6] },
  // A snag is a dead trunk: it stands wherever a tree stood and then died.
  dead: { temp: [-60, 60], moisture: [0, 1] },
  // Low scrub is the ground's own plant: what grows where nothing else does.
  shrub: { temp: [-45, 45], moisture: [0, 1] },
};

/**
 * The land biomes whose edge the water turns to shore. The shore keeps the mix of
 * the land behind it — a conifer comes down to the waterline in the taiga, a palm
 * over the sand of a warm coast — and adds its own.
 */
export const SHORE_INLAND: readonly BiomeId[] = [
  'grassland', 'meadow', 'forest', 'taiga', 'wetland',
  'savanna', 'steppe', 'prairie', 'rainforest', 'tundra',
];

/**
 * Whether this climate lets the species stand here at all. Both the temperature
 * and the water balance have to be met: a palm at 20 °C in a drought is a palm
 * without water, not a palm without a climate.
 */
export function speciesFits(species: TreeSpecies, temperature: number, moisture: number): boolean {
  const c = SPECIES_CLIMATE[species];
  return temperature >= c.temp[0] && temperature <= c.temp[1]
    && moisture >= c.moisture[0] && moisture <= c.moisture[1];
}

/** A biome's own list of life forms: species and their share of the draws. */
export type TreeMix = readonly { species: TreeSpecies; weight: number }[];

/**
 * Which species a stand grows at this point.
 *
 * `r` is the draw, in [0, 1). Every species the climate rules out is taken out of
 * the mix and the rest are renormalised, so a shore that cannot grow a palm grows
 * the scrub it can instead of a plant from the wrong climate. The draw belongs to
 * the caller, so the same seed still picks the same species.
 */
export function pickSpecies(mix: TreeMix, r: number, temperature: number, moisture: number): TreeSpecies | null {
  let total = 0;
  for (const option of mix) if (speciesFits(option.species, temperature, moisture)) total += option.weight;
  if (total <= 0) return null;
  let pick = Math.max(0, Math.min(0.999999, r)) * total;
  let last: TreeSpecies | null = null;
  for (const option of mix) {
    if (!speciesFits(option.species, temperature, moisture)) continue;
    last = option.species;
    if (pick < option.weight) return option.species;
    pick -= option.weight;
  }
  return last;
}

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
  /**
   * The palette of the ground cover — tufts, low scrub — not of the trees.
   * A steppe's grass is bleached straw, a meadow's is green: the same life forms
   * in a different water balance, so the painter is told which one it is drawing
   * instead of painting a lawn in a desert. Absent means `lush`.
   */
  cover?: 'dry';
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
    // A shore is a shore in every climate, so the mix holds the warm species and
    // the ones that stand where they cannot: the palms and the mangrove are the
    // tropical shore, the driftwood snag and the prostrate juniper are the cold
    // one, and `SPECIES_CLIMATE` decides which of them this shore gets.
    trees: [
      { species: 'palm', weight: 0.72 },
      { species: 'mangrove', weight: 0.12 },
      { species: 'dead', weight: 0.1 },
      { species: 'juniper', weight: 0.06 },
    ],
    treeChance: 0.04, shrubChance: 0.05, rockChance: 0.035, tuftChance: 0.12, flowerChance: 0.02,
    cover: 'dry', snow: 0, wet: 0.25, minimap: '#e6d19a',
  },
  wetland: {
    id: 'wetland', label: 'Wetland',
    ground: ['#5e7f4b', '#76995c', '#47633a'], accent: ['#8ea86a', '#6d5b39', '#d9e6b8'],
    wall: ['#5d5a44', '#43412f', '#77735a'],
    // The flooded wood: broadleaves on the drier hummocks, mangroves where the
    // water stands, scrub between them.
    trees: [{ species: 'broadleaf', weight: 0.45 }, { species: 'mangrove', weight: 0.35 }, { species: 'shrub', weight: 0.2 }],
    treeChance: 0.14, shrubChance: 0.24, rockChance: 0.01, tuftChance: 0.34, flowerChance: 0.06,
    snow: 0, wet: 0.95, minimap: '#6d8b57',
  },
  grassland: {
    id: 'grassland', label: 'Grassland',
    ground: ['#6fae46', '#83c154', '#578f38'], accent: ['#a5d96c', '#e8d786', '#f2f0dc'],
    wall: ['#7a6b58', '#574b3c', '#9a8a73'],
    trees: [{ species: 'broadleaf', weight: 0.7 }, { species: 'birch', weight: 0.15 }, { species: 'pine', weight: 0.15 }],
    treeChance: 0.075, shrubChance: 0.08, rockChance: 0.03, tuftChance: 0.32, flowerChance: 0.16,
    snow: 0, wet: 0.2, minimap: '#7cbc4f',
  },
  meadow: {
    id: 'meadow', label: 'Meadow',
    ground: ['#76b34a', '#8bc657', '#5d963d'], accent: ['#f3d766', '#f0f0df', '#d9a7c0', '#a5d96c'],
    wall: ['#7c6d59', '#5a4e3e', '#9c8c74'],
    trees: [{ species: 'broadleaf', weight: 0.65 }, { species: 'birch', weight: 0.2 }, { species: 'juniper', weight: 0.15 }],
    treeChance: 0.06, shrubChance: 0.09, rockChance: 0.02, tuftChance: 0.38, flowerChance: 0.34,
    snow: 0, wet: 0.3, minimap: '#86c757',
  },
  forest: {
    id: 'forest', label: 'Temperate forest',
    ground: ['#588c40', '#6a9f4c', '#426f32'], accent: ['#7f9a4a', '#6b5a36', '#d8cda4'],
    wall: ['#6e6252', '#4e4538', '#8b8069'],
    // A temperate wood is a mix of crowns: broad and airy over the young, dark
    // conifers through the old stands, birches on the disturbed ground.
    trees: [{ species: 'broadleaf', weight: 0.45 }, { species: 'birch', weight: 0.2 }, { species: 'pine', weight: 0.35 }],
    treeChance: 0.28, shrubChance: 0.16, rockChance: 0.025, tuftChance: 0.24, flowerChance: 0.06,
    snow: 0, wet: 0.4, minimap: '#5f9845',
  },
  rainforest: {
    id: 'rainforest', label: 'Rainforest',
    ground: ['#437f38', '#589a48', '#306129'], accent: ['#6fae5a', '#3f5d2e', '#c9c17a'],
    wall: ['#615a48', '#44402f', '#7c735c'],
    trees: [{ species: 'broadleaf', weight: 0.5 }, { species: 'palm', weight: 0.35 }, { species: 'mangrove', weight: 0.15 }],
    treeChance: 0.48, shrubChance: 0.28, rockChance: 0.01, tuftChance: 0.2, flowerChance: 0.1,
    snow: 0, wet: 0.85, minimap: '#3f8438',
  },
  taiga: {
    id: 'taiga', label: 'Taiga',
    ground: ['#557c48', '#688f56', '#3f6036'], accent: ['#7e945e', '#5a4a31', '#cfd8c2'],
    wall: ['#66604f', '#48443a', '#807a66'],
    // A boreal forest is conifers with the birch that follows fire and clearing,
    // and juniper in the gaps.
    trees: [{ species: 'pine', weight: 0.55 }, { species: 'birch', weight: 0.25 }, { species: 'juniper', weight: 0.15 }, { species: 'broadleaf', weight: 0.05 }],
    treeChance: 0.32, shrubChance: 0.13, rockChance: 0.03, tuftChance: 0.2, flowerChance: 0.03,
    snow: 0.08, wet: 0.45, minimap: '#567d49',
  },
  tundra: {
    id: 'tundra', label: 'Tundra',
    ground: ['#84936c', '#98a47f', '#69785a'], accent: ['#a8b58e', '#7e8c66', '#d7d5bf'],
    wall: ['#6e6a5b', '#514e42', '#8b8774'],
    // Above the treeline: creeping scrub, prostrate juniper, and no forest.
    trees: [{ species: 'shrub', weight: 0.6 }, { species: 'juniper', weight: 0.4 }],
    treeChance: 0.06, shrubChance: 0.22, rockChance: 0.07, tuftChance: 0.24, flowerChance: 0.025,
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
    // The last trees before the rock: juniper and pine, twisted and low.
    trees: [{ species: 'pine', weight: 0.45 }, { species: 'juniper', weight: 0.45 }, { species: 'shrub', weight: 0.1 }],
    treeChance: 0.06, shrubChance: 0.09, rockChance: 0.16, tuftChance: 0.07, flowerChance: 0.01,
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
    // The savanna is the thorn tree's country: an umbrella of acacia over dry
    // grass, a few palms along the drainage, snags where the wood has burned.
    trees: [{ species: 'acacia', weight: 0.6 }, { species: 'palm', weight: 0.15 }, { species: 'dead', weight: 0.15 }, { species: 'shrub', weight: 0.1 }],
    treeChance: 0.09, shrubChance: 0.08, rockChance: 0.045, tuftChance: 0.3, flowerChance: 0.05,
    cover: 'dry', snow: 0, wet: 0.15, minimap: '#b0a757',
  },
  prairie: {
    id: 'prairie', label: 'Prairie',
    ground: ['#9bae5c', '#b1c26d', '#7d8f48'], accent: ['#cbd886', '#d9c47d', '#f0edcf'],
    wall: ['#8b7c61', '#675b44', '#a79879'],
    // Tall-grass country: the trees are scattered and the grass is the biome.
    trees: [{ species: 'broadleaf', weight: 0.5 }, { species: 'acacia', weight: 0.2 }, { species: 'shrub', weight: 0.3 }],
    treeChance: 0.05, shrubChance: 0.07, rockChance: 0.03, tuftChance: 0.36, flowerChance: 0.14,
    cover: 'dry', snow: 0, wet: 0.15, minimap: '#a3b55f',
  },
  steppe: {
    id: 'steppe', label: 'Steppe',
    ground: ['#a09f68', '#b5b37a', '#84824f'], accent: ['#cbc78d', '#8a7a4e', '#dcd7b4'],
    wall: ['#8f8068', '#6b604d', '#a99a7e'],
    // Short-grass steppe: scrub, juniper, a thorn tree in the shelter of a draw,
    // a birch along the runoff.
    trees: [{ species: 'shrub', weight: 0.35 }, { species: 'birch', weight: 0.25 }, { species: 'juniper', weight: 0.2 }, { species: 'acacia', weight: 0.2 }],
    treeChance: 0.03, shrubChance: 0.08, rockChance: 0.05, tuftChance: 0.3, flowerChance: 0.06,
    cover: 'dry', snow: 0, wet: 0.1, minimap: '#a6a46d',
  },
  desert: {
    id: 'desert', label: 'Hot desert',
    ground: ['#dbbd83', '#e9d29c', '#bd9c61'], accent: ['#f2e0b6', '#b48a55', '#d7a96e'],
    wall: ['#c79a6a', '#a3764c', '#ddb483'],
    // A hot desert is not empty: a columnar cactus is its tree, a rosette its
    // ground succulent, a bleached snag the one that died of the drought.
    trees: [{ species: 'cactus', weight: 0.55 }, { species: 'agave', weight: 0.3 }, { species: 'dead', weight: 0.15 }],
    // A desert is sparse, not empty: between the cacti there is dry scrub and
    // straw, and the stone is not laid on as thick as a scree slope's.
    treeChance: 0.1, shrubChance: 0.05, rockChance: 0.055, tuftChance: 0.12, flowerChance: 0.005,
    cover: 'dry', snow: 0, wet: 0, minimap: '#e0c489',
  },
  colddesert: {
    id: 'colddesert', label: 'Cold desert',
    ground: ['#b3ab8f', '#c7bfa2', '#938b72'], accent: ['#d8d1b5', '#857b62', '#c2b48f'],
    wall: ['#8f8874', '#6b6555', '#a9a28c'],
    // The cold desert keeps what the hot one cannot: sagebrush, a hardy rosette,
    // a juniper in the lee of the rock, and the snags of the rest.
    trees: [{ species: 'shrub', weight: 0.4 }, { species: 'agave', weight: 0.25 }, { species: 'dead', weight: 0.2 }, { species: 'juniper', weight: 0.15 }],
    treeChance: 0.04, shrubChance: 0.07, rockChance: 0.075, tuftChance: 0.14, flowerChance: 0.005,
    cover: 'dry', snow: 0.06, wet: 0.05, minimap: '#b8b092',
  },
  badlands: {
    id: 'badlands', label: 'Badlands',
    ground: ['#b97655', '#c98a65', '#94573f'], accent: ['#d9a27d', '#7c4634', '#c7a06d'],
    wall: ['#a85f45', '#7c412e', '#c47b5c'],
    // Eroded country: the same arid flora as the desert, thinning to scrub and
    // snags on the slopes it cannot hold.
    trees: [{ species: 'cactus', weight: 0.35 }, { species: 'juniper', weight: 0.25 }, { species: 'dead', weight: 0.25 }, { species: 'agave', weight: 0.15 }],
    treeChance: 0.03, shrubChance: 0.05, rockChance: 0.1, tuftChance: 0.09, flowerChance: 0.005,
    cover: 'dry', snow: 0, wet: 0, minimap: '#bb7a58',
  },
  volcanic: {
    id: 'volcanic', label: 'Volcanic rock',
    ground: ['#57504c', '#6b625d', '#403a37'], accent: ['#8a7e75', '#a5502f', '#2e2a28'],
    wall: ['#4d4744', '#332f2d', '#655d58'],
    // Life on new rock: the first colonisers are a succulent and a hardy scrub.
    trees: [{ species: 'cactus', weight: 0.45 }, { species: 'shrub', weight: 0.55 }],
    treeChance: 0.012, shrubChance: 0.02, rockChance: 0.18, tuftChance: 0.03, flowerChance: 0,
    cover: 'dry', snow: 0, wet: 0.1, minimap: '#59524e',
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

/**
 * What grows on ground of this biome, in [0, ~1.4].
 *
 * Flora productivity comes from the biome's own flora (`treeChance`,
 * `shrubChance`, `tuftChance`, `flowerChance`, `wet`) — the same numbers that
 * draw the ground cover — so food is a property of the biosphere and never a
 * table of authored resources. It lives here, next to those numbers, because
 * two readers need it: the body that forages and the fire that crosses the
 * ground. One formula, one biosphere.
 */
export function floraProductivity(biome: BiomeId): number {
  const def = BIOMES[biome];
  return clamp(
    def.tuftChance * 0.55 + def.shrubChance * 1.5 + def.treeChance * 1.7 + def.flowerChance * 0.35 + def.wet * 0.18,
    0,
    1.4,
  );
}

/**
 * The food a piece of ground carries: the biome's flora, damped by how dry the
 * soil is, and nothing at all under water.
 */
export function groundFood(biome: BiomeId, moisture: number, water: boolean): number {
  if (water) return 0;
  return floraProductivity(biome) * (0.5 + 0.5 * clamp(moisture, 0, 1));
}


