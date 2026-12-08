import { MATERIAL } from './params';
import { clamp, valueNoise } from './noise';
import { applyGround, groundAt, type GroundShift } from './ground';
import { waterAt } from './hydrology';
import type { WaterSample } from './biomes';
import { sampleTerrain, type TerrainSample } from './terrain';

/**
 * What the ground is made of.
 *
 * A planet of one substance is a drawing, not a world: a causeway laid across a
 * marsh and a basin dug out of a clay flat would be the same earth, and a foot
 * would not know the difference between rock and a bog. So every point of the
 * ground has a **material** — a physical substance, nine of them, no names of
 * places or of anything anybody invented — and it is derived from the same
 * fields the rest of the world already reads: under water or above it, how
 * steep, how warm, how wet, and a slow lithology field standing in for the
 * planet's own geological history (two places with the same climate are not
 * necessarily the same rock).
 *
 * Nothing here is cultural and nothing here is authored content: `sand` is a
 * grain size, `peat` is what a cold bog accumulates, `scree` is what a slope
 * sheds. The set is closed because the engine needs a closed set to reason
 * about bearing and to draw; *which* of them a place is made of is a function
 * of the world, exactly as the biome is.
 *
 * It is read in three places and they must never disagree:
 *  - the tiles (`chunk.ts`), which carry it to the map and to the body layer;
 *  - the records of moved ground (`ground.ts`), which state the earth they took
 *    and are what makes a causeway a causeway;
 *  - the walk (`body.ts`), where the bearing of the surface is how far a step
 *    carries on it.
 */

export type MaterialId = 'rock' | 'gravel' | 'sand' | 'silt' | 'clay' | 'soil' | 'peat' | 'snow' | 'ice';

export interface MaterialDef {
  /**
   * The three tones of its ground — base, light, dark. They are the palette of
   * the tile art *and* of the overview map, so the earth a hand laid reads the
   * same colour at every zoom: one table, two readers.
   */
  ground: readonly [string, string, string];
  /**
   * How well the surface carries a foot: 1 is as firm as the seed's own soil.
   * A physical property of the substance, not a difficulty setting — sand gives
   * under a step and a cold bog holds it, which is how far a body gets.
   */
  bearing: number;
  /**
   * Whether the ground cover of a place can root in it: a blade takes in soil,
   * silt and peat, and nothing takes in bare rock, loose sand, gravel or ice.
   * It is what stops a causeway of sand from sprouting the meadow it was laid
   * across — the earth a hand moves brings no seed with it.
   */
  grows: boolean;
  /**
   * How much a cubic metre of the substance weighs (kg/m³).
   *
   * It is the mass of the earth itself, and it is read in exactly one place: what
   * a body can lift off a tile when it raises matter (`structure.ts`). A pile of
   * rock is heavy and a pile of peat is light, so the same pair of hands raises
   * different structures on different ground — which is a fact about the planet,
   * not a difficulty setting.
   */
  massKgPerM3: number;
}

/**
 * The nine substances and how they carry.
 *
 * The colours are warm and desaturated to sit in the same palette as the biome
 * grounds (see `docs/art/style-bible.md`); the bearings are the range a walker
 * really meets on wild ground — firm rock and packed soil at 1.0, gravel and
 * clay almost as firm, dry sand about a twelfth slower, silt a bog's edge, a
 * peat bog about a sixth, snow a fifth. They were tuned **down** from the first
 * cut (0.88 / 0.8 / 0.78 / 0.72) on the measured world, not by taste: at those
 * numbers a band that used to reach the water before dark no longer did, and one
 * body died of hyperthermia in a fire it used to outrun (session 79). The
 * substance still changes the walk — the test compares the loosest and the
 * firmest flat ground of the same neighbourhood — but it no longer rewrites the
 * band's day.
 */
export const MATERIALS: Record<MaterialId, MaterialDef> = {
  rock: { ground: ['#6f6a63', '#8b857c', '#55504b'], bearing: 1, grows: false, massKgPerM3: 1800 },
  gravel: { ground: ['#8b8272', '#a39a88', '#6f6759'], bearing: 0.98, grows: false, massKgPerM3: 1700 },
  sand: { ground: ['#c9b184', '#ddc79a', '#ab9469'], bearing: 0.92, grows: false, massKgPerM3: 1600 },
  // Silt is a river's gift and a reed takes in it; clay cracks and bears weeds
  // at its cracks, which is what the flourish on its frame is.
  silt: { ground: ['#9a8f78', '#b3a892', '#7d735f'], bearing: 0.86, grows: true, massKgPerM3: 1400 },
  clay: { ground: ['#a86a4c', '#bd8462', '#8a5339'], bearing: 0.95, grows: true, massKgPerM3: 1500 },
  soil: { ground: ['#6b5540', '#7f684f', '#54412f'], bearing: 1, grows: true, massKgPerM3: 1300 },
  peat: { ground: ['#4a3d2c', '#5d4d38', '#382d20'], bearing: 0.84, grows: true, massKgPerM3: 600 },
  snow: { ground: ['#e8eef0', '#f6fafb', '#cdd8dd'], bearing: 0.8, grows: false, massKgPerM3: 400 },
  ice: { ground: ['#bcd6de', '#d6e9ee', '#9fbfc9'], bearing: 1, grows: false, massKgPerM3: 900 },
};

/** Whether ground cover can root in this surface (`MATERIALS[id].grows`). */
export function growsIn(id: MaterialId | null | undefined): boolean {
  return id ? MATERIALS[id].grows : true;
}

/** Every substance, in a stable order (the drawn world and the caches agree on it). */
export const MATERIAL_IDS: readonly MaterialId[] = [
  'rock', 'gravel', 'sand', 'silt', 'clay', 'soil', 'peat', 'snow', 'ice',
];

const MATERIAL_INDEX: Record<MaterialId, number> = Object.fromEntries(
  MATERIAL_IDS.map((id, i) => [id, i]),
) as Record<MaterialId, number>;

/** Its index in `MATERIAL_IDS`: what a cache signature folds, never a name. */
export function materialIndex(id: MaterialId): number {
  return MATERIAL_INDEX[id];
}

/** How well this surface carries a foot. Unknown kinds carry as firm ground. */
export function bearingOf(id: MaterialId | null | undefined): number {
  return id ? MATERIALS[id].bearing : 1;
}

const S_LITH = 0x3a17e;

/**
 * The substance of one point of the ground, from what the world already knows
 * about it: whether water stands on it (and how deep), how steep it is, how warm
 * and how wet. This is the planet's own material — the surface a body meets
 * when nobody has moved anything.
 *
 * The order of the questions is the order water and gravity impose: a bed is a
 * bed before it is a slope, a frozen surface is ice before it is a meadow, and a
 * cliff sheds before it grows.
 */
export function materialOf(t: TerrainSample, water: WaterSample | null, seed = 0, x = 0, y = 0): MaterialId {
  // A bed under standing water: sand where it is shallow enough to be worked by
  // the waves, silt where it is deep and still.
  if (water) {
    if (t.temperature <= MATERIAL.ICE_MAX_C) return 'ice';
    return water.depth <= MATERIAL.BED_SAND_DEPTH_M ? 'sand' : 'silt';
  }
  if (t.temperature <= MATERIAL.ICE_MAX_C && t.moisture >= MATERIAL.PEAT_MIN_MOISTURE) return 'ice';
  if (t.temperature <= MATERIAL.SNOW_MAX_C) return 'snow';

  // What a slope sheds: bare rock high and steep, gravel on the fan below it.
  // The lithology field lets a rounded outcrop through on gentler ground, which
  // is the difference between "the model's slope rule" and a landscape.
  const lith = valueNoise(seed ^ S_LITH, x * 0.0043, y * 0.0043);
  if (t.slope >= MATERIAL.ROCK_SLOPE) return 'rock';
  if (t.slope >= MATERIAL.GRAVEL_SLOPE) return lith > 0.42 ? 'gravel' : 'rock';
  if (lith > MATERIAL.OUTCROP && t.slope >= MATERIAL.OUTCROP_SLOPE) return 'rock';

  // Dry and warm is sand; a cold bog is peat; what the water leaves behind when
  // it stands and dries is clay; the rest is silt, soil and gravel in the order
  // of how much water it holds.
  if (t.moisture <= MATERIAL.SAND_MAX_MOISTURE && t.temperature >= MATERIAL.SAND_MIN_C) return 'sand';
  if (t.moisture >= MATERIAL.PEAT_MIN_MOISTURE && t.temperature <= MATERIAL.PEAT_MAX_C) return 'peat';
  if (t.moisture >= MATERIAL.CLAY_MIN_MOISTURE) return lith > 0.55 ? 'silt' : 'clay';
  if (t.moisture >= MATERIAL.SILT_MIN_MOISTURE) return lith > 0.6 ? 'soil' : 'silt';
  return lith > 0.5 ? 'soil' : 'gravel';
}

/**
 * The planet's own material at a point, on the ground as it stands (a moved hill
 * is colder and drier above itself, so it is read through `applyGround` exactly
 * as the tiles read it).
 */
export function planetMaterialAt(seed: number, x: number, y: number, shifts?: readonly GroundShift[]): MaterialId {
  const t = applyGround(sampleTerrain(seed, x, y), seed, x, y, shifts);
  const sample = waterAt(seed, x, y, t.height, shifts);
  return materialOf(t, sample.kind ? sample : null, seed, x, y);
}

/**
 * The earth one act took and laid.
 *
 * A record says what it took (`GroundShift.material`, written by the hand that
 * acted). A record from before this existed says nothing, and is read as the
 * earth of the place it moved — which is what it took, because the act happened
 * there. Snapshots are migrated by reading, never by a flag day.
 */
export function shiftMaterial(seed: number, shift: GroundShift): MaterialId {
  return shift.material ?? planetMaterialAt(seed, shift.x, shift.y);
}

/**
 * The earth an act laid over one tile, or `null` where nothing has been laid.
 *
 * "Laid" is decided by the record's own contribution to the height at that
 * tile, never by its bounding box: the box of a bowl is a rectangle and painting
 * a rectangle of sand around every hole would be a lie about the ground. The
 * records are read newest first, so the earth a later act laid lies on top of
 * the earth an earlier one did — the order the hand acted in.
 */
export function movedEarthAt(
  shifts: readonly GroundShift[] | undefined,
  seed: number,
  x: number,
  y: number,
): MaterialId | null {
  if (!shifts || shifts.length === 0) return null;
  // One walk, the same one the height takes: a second loop per tile is what made
  // a chunk of twenty acts cost forty times an untouched one (see `groundAt`).
  const { shift } = groundAt(shifts, seed, x, y);
  // A cut lays no earth: it lifts matter off the ground and stands it in a heap
  // elsewhere, so the tile is the same ground, lower, and its surface is still
  // the planet's own. Treating a cut as a patch would paint the meadow with the
  // heap's earth — the opposite of what happened.
  return shift && !shift.cut ? shiftMaterial(seed, shift) : null;
}

/** The surface a body meets here: the earth laid on it, or the planet's own. */
export function surfaceMaterialAt(
  seed: number,
  shifts: readonly GroundShift[] | undefined,
  x: number,
  y: number,
): MaterialId {
  return movedEarthAt(shifts, seed, x, y) ?? planetMaterialAt(seed, x, y, shifts);
}

/** A short, stable name for a material, for a log line or an audit entry. */
export function materialName(id: MaterialId): string {
  return id;
}

/**
 * The share of a step a surface takes away: one number, one place.
 *
 * The floor is a guard, not a substance: no earth in the set is below it, and a
 * world whose material were ever read as something impossible would still leave
 * a body able to walk. A surface that stopped a person outright would not be
 * slow ground — it would be a wall, and the walk has its own rule for walls.
 */
export function bearingFactor(id: MaterialId | null | undefined): number {
  return clamp(bearingOf(id), MATERIAL.BEARING_FLOOR, 1);
}

/** How many substances there are (a sanity read for the art pipeline). */
export function materialCount(): number {
  return MATERIAL_IDS.length;
}
