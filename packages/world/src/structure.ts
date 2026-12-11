/**
 * The construction capability: matter a body has lifted off the ground.
 *
 * This module is *capability*, not content. It has no word for a hut, a wall, a
 * house, a granary or a workshop, and it does not know what any of them would
 * cost: it knows one physical act — **a body takes the earth around it and heaps
 * it up** — and the consequences that follow from the earth itself. What gets
 * raised, and why, comes from a rule the world invented (`Effect` `create` in
 * `ontology.ts`, interpreted there with every other rule); the mass it holds, the
 * height it stands, the footprint it covers and the wind it breaks are read from
 * its own matter and from the substance of the ground it was taken from.
 *
 * Three facts make it a mechanism and not a sprite:
 *
 *  - **the matter is taken, not conjured.** A structure carries a ledger of what
 *    each tile around it gave (`taken`), bounded by the bulk density of that
 *    tile's own material (`MaterialDef.massKgPerM3`), so rock raises a heavier
 *    heap than peat and a heap of snow holds nothing. The hole the matter left is
 *    *not* dug into the elevation field yet — declared debt, see
 *    `project_vision.md`.
 *  - **the height is a heap's, not a building's.** Loose earth stands in a cone
 *    on its own base, so the same kilograms stand three times higher as a heap
 *    than as a spread slab, and never higher than the angle of repose allows. A
 *    narrow, heavy heap breaks wind; a broad, light one is a low mound.
 *  - **the shelter is derived, not written.** A heap breaks the wind in
 *    proportion to how tall it stands against `STRUCTURE.FULL_SHELTER_M` and how
 *    close the body is to its footprint; the body layer reads it through the same
 *    `LocalSense.shelter` that a tree and a lee slope feed, so `metabolize` cuts
 *    the wind with it without knowing a structure exists.
 *  - **it is state.** A structure is in the snapshot, in the digest and handed to
 *    the body layer by reference: a world that raised one keeps it, a replay
 *    raises the same one, and a body that sheltered in its lee yesterday stands
 *    there again after a reload.
 *
 * Nothing here decides anything. Which body raises what, and where, is the
 * body's own errand (`body.ts`); whether the idea is worth holding is the
 * ontology's measurement. This file only answers "can matter be raised here, and
 * what does the raised matter do".
 */

import { MATERIALS } from './material';
import { BODY, STRUCTURE, WORLD } from './params';
import { clamp, hashId } from './noise';
import type { Tile } from './chunk';
import type { GroundShift } from './ground';
import type { MaterialId } from './material';
import type { Effect, Technique } from './ontology';

/**
 * A mass of matter standing on the ground.
 *
 * `kindId` is the **invented** identity of the idea that ordered it — a concept
 * id the world produced — and never an engine kind: two worlds that raised the
 * same mass from two different ideas keep two different `kindId`s, and the code
 * cannot tell a hut from a wall because it has no such word.
 */
export interface Structure {
  id: string;
  /** The invented concept the raising rule belongs to. Empty if none was named. */
  kindId: string;
  /** The rule that ordered the raising. */
  ruleId: string;
  /** Who lifted the matter. */
  builderId: string;
  /** Centre of the footprint, in tiles. */
  x: number;
  y: number;
  /**
   * The ground the idea claimed for it, in tiles (1…3): the heap occupies
   * `spanTiles²` tiles and gathers its earth from around them. The heap itself
   * stands on the base its own mass gives it (`heapBaseM`), always inside this
   * claim: the claim is where the idea wanted it, the base is what the earth
   * does (session 143).
   */
  spanTiles: number;
  /** How high it stands, in metres, from its own mass and bulk (`structureHeightM`). */
  heightM: number;
  /** The matter in it, in kilograms. */
  matterKg: number;
  /** The bulk density the heap was raised from (kg/m³), weighted by each tile's gift. */
  densityKgM3: number;
  /**
   * What each tile around it gave, in kilograms, and how deep that took it. It
   * is the ledger of the take **and** the geometry of the hole: `depthM` is the
   * metres the tile went down, `kg / (ρ·A)`, so the ground the heap stands on is
   * lowered by exactly the matter standing in the heap (`cutShiftOf`).
   */
  taken: Array<{ x: number; y: number; kg: number; depthM?: number }>;
  /**
   * What the heap is made of: the substance that gave most of its mass. It is
   * read from the ground the matter was taken from, never chosen, and it is the
   * only thing the drawn heap needs to be the colour of the earth it is.
   */
  material: MaterialId;
  /** The simulated minute it was finished. */
  since: number;
  /**
   * The warmth the heap has actually returned, in kcal: the dry heat loss a
   * body standing in its lee did not suffer, summed over every body-minute of
   * its life (`body.ts`, `metabolize`). It is a measurement of the heap and not
   * of one owner — a windbreak shared by a band returns more than one slept
   * behind by a single body — and it is what the rule that ordered the heap is
   * judged on (`LEE_TRIAL_DAYS`), never a score.
   */
  savedKcal: number;
}

/** The little of the world this module reads: the ground under a point. */
export interface StructureGround {
  tile(x: number, y: number): Tile;
}

/** One tile's area, in square metres. */
function tileAreaM2(): number {
  return WORLD.TILE_METRES * WORLD.TILE_METRES;
}

/** How much matter the ground of one tile can give, in kilograms. */
export function matterAvailableKg(tile: Tile): number {
  const density = MATERIALS[tile.material]?.massKgPerM3 ?? MATERIALS.soil.massKgPerM3;
  return density * tileAreaM2() * STRUCTURE.TAKE_DEPTH_M;
}

/** The slope loose earth stands at, as a tangent (`ANGLE_OF_REPOSE_DEG`). */
function reposeSlope(): number {
  return Math.tan((STRUCTURE.ANGLE_OF_REPOSE_DEG * Math.PI) / 180);
}

/**
 * The base a heap of `matterKg` of this bulk stands on, in metres across.
 *
 * Loose earth tips into a cone whose flanks hold the angle of repose, and a
 * cone's base is a fact of its own volume: `V = ⅓·π·r²·h` with `h = r·tan a`
 * gives `r = ∛(3V / (π·tan a))`. Neither the body nor the rule on the record
 * chooses it — what the rule chooses is the **ground it asks the heap to occupy**
 * (`Structure.spanTiles`), and the earth stands on its own base inside that
 * ground.
 *
 * This is the fix of a geometry bug that filled the map (session 143): the
 * claimed footprint used to be read as the heap's own base, so the same earth
 * asked for over three tiles spread flat instead of piling up, and a band of
 * the shipped world left a screen of grey pancakes across the spawn — heaps
 * five to fifteen centimetres high over one to three tiles of ground. The
 * planet's answer is the same for every heap: `MATTER_MAX_KG` of soil, the most
 * one pair of hands moves in a day, stands 1.5 m tall on a base 4.3 m across.
 */
export function heapBaseM(matterKg: number, density: number): number {
  const bulk = density > 0 ? density : MATERIALS.soil.massKgPerM3;
  const volume = Math.max(0, matterKg) / bulk;
  // A cone of empty volume is a point, not a tile: no heap stands on nothing.
  if (!(volume > 0)) return 0;
  return 2 * Math.cbrt((3 * volume) / (Math.PI * reposeSlope()));
}

/**
 * How tall the heap stands, in metres.
 *
 * The base's own answer: a cone `heapBaseM` wide whose flanks hold
 * `ANGLE_OF_REPOSE_DEG` is `r·tan a` tall. It does not depend on how much ground
 * the idea claimed, because earth does not know about claims — a rule that asks
 * for 9.6 t over three tiles gets the same 4.3 m mound in the middle of them as
 * one that asks for a single tile.
 */
export function structureHeightM(matterKg: number, density: number): number {
  return clamp((heapBaseM(matterKg, density) / 2) * reposeSlope(), 0, STRUCTURE.MAX_HEIGHT_M);
}

/**
 * What one structure breaks of the wind at a point, 0..1.
 *
 * Inside the footprint the full cover of its height applies; past the edge it
 * falls off linearly to nothing `STRUCTURE.REACH_TILES` beyond the rim, so a
 * body two steps downwind is still in its lee and one across the meadow is not.
 * It is the *maximum* over the structures standing there and never a sum: two
 * low mounds do not add up to a wall, they are two low mounds.
 */
export function shelterOf(structure: Structure, x: number, y: number): number {
  // The lee begins at the rim of the heap's **own** base, not at the rim of the
  // ground the idea claimed: a 9.6 t mound is 4.3 m across wherever the rule
  // wanted it, and the base is read from the height it stands (`r = h / tan a`),
  // so the two can never disagree (session 143).
  const half = structure.heightM / reposeSlope() / WORLD.TILE_METRES;
  const dx = Math.max(0, Math.abs(x - structure.x) - half);
  const dy = Math.max(0, Math.abs(y - structure.y) - half);
  const away = Math.hypot(dx, dy);
  const reach = STRUCTURE.REACH_TILES + 0.5;
  if (away >= reach) return 0;
  // A quarter tile of slack so that the tile the heap stands on and the ring of
  // tiles around it read as one lee rather than dropping to zero at the rim.
  const near = 1 - clamp((away - 0.25) / reach, 0, 1);
  const cover = clamp(structure.heightM / STRUCTURE.FULL_SHELTER_M, 0, 1);
  return clamp(cover * near, 0, 1);
}

/**
 * What the structures standing in a world break of the wind at a point, 0..1.
 *
 * This is the **reference**: it reads every structure, in order, and it is the
 * answer the index below must be equal to, tile for tile. It stays for the
 * tests and for a caller holding a plain list; the body layer reads the index.
 */
export function structureShelterAt(structures: readonly Structure[], x: number, y: number): number {
  let best = 0;
  for (const structure of structures) {
    const shelter = shelterOf(structure, x, y);
    if (shelter > best) best = shelter;
  }
  return best;
}

/**
 * The heaps a look-up may find, filed by the ground each can shelter.
 *
 * Every sense of every body asks what the heaps around it break of the wind, and
 * a heap shelters within `REACH_TILES` of its footprint: with the heaps in one
 * list, that question read the whole world's construction each time, so the band
 * that built got slower every day it lived (measured, session 127: the 1000-day
 * run on seed 1234 with 1000+ heaps was still going after 80 minutes, against 10
 * for the same seed with nothing raised). A heap is filed in the cells its reach
 * overlaps (`INDEX_CELL_TILES` 8, more than twice the reach, so one or two
 * cells), and a point asks only the cell it stands in.
 *
 * The index is keyed by the **list itself**, like the ground's act index: the
 * state replaces the list, `addStructure` appends to it, and an entry goes away
 * with the list. Appending files only the new heaps (`length` says which were
 * already filed), so a band that raises one heap a day pays for one heap.
 */
export interface ShelterIndex {
  /** How many structures are filed: a list that grew is filed up to here. */
  length: number;
  cells: Map<string, Structure[]>;
}

const SHELTER_INDEX = new WeakMap<readonly Structure[], ShelterIndex>();

/** The cells one heap can shelter, in whole tiles, as a floor/ceil range. */
function shelterCellRange(structure: Structure): { x0: number; x1: number; y0: number; y1: number } {
  // The half-width its lee starts from is the heap's **own** base, exactly as
  // `shelterOf` reads it. Filing by the ground the rule claimed would file a
  // heap under cells its own earth does not reach (session 143).
  const half = structure.heightM / reposeSlope() / WORLD.TILE_METRES;
  const reach = STRUCTURE.REACH_TILES + 0.5;
  const cell = STRUCTURE.INDEX_CELL_TILES;
  return {
    x0: Math.floor((structure.x - half - reach) / cell),
    x1: Math.floor(Math.ceil(structure.x + half + reach) / cell),
    y0: Math.floor((structure.y - half - reach) / cell),
    y1: Math.floor(Math.ceil(structure.y + half + reach) / cell),
  };
}

/** File one heap under every cell its lee can reach. */
function fileStructure(index: ShelterIndex, structure: Structure): void {
  const box = shelterCellRange(structure);
  for (let by = box.y0; by <= box.y1; by++) {
    for (let bx = box.x0; bx <= box.x1; bx++) {
      const key = `${bx},${by}`;
      const list = index.cells.get(key);
      if (list) list.push(structure);
      else index.cells.set(key, [structure]);
    }
  }
}

/**
 * The heaps standing in a list, filed by the ground they can shelter.
 *
 * A list already indexed is answered at once; a list that grew in place (a heap
 * just raised) is filed from where the last filing stopped, so nothing is read
 * twice and nothing is missed.
 */
export function shelterIndexOf(structures: readonly Structure[] | undefined): ShelterIndex {
  const list = structures ?? [];
  let index = SHELTER_INDEX.get(list);
  if (!index || index.length > list.length) {
    index = { length: 0, cells: new Map<string, Structure[]>() };
    SHELTER_INDEX.set(list, index);
  }
  for (let i = index.length; i < list.length; i++) fileStructure(index, list[i]);
  index.length = list.length;
  return index;
}

/** What the heaps a point's cell holds break of the wind there, 0..1. */
export function shelterIn(index: ShelterIndex, x: number, y: number): number {
  const cell = STRUCTURE.INDEX_CELL_TILES;
  const list = index.cells.get(`${Math.floor(x / cell)},${Math.floor(y / cell)}`);
  if (!list) return 0;
  let best = 0;
  for (const structure of list) {
    const shelter = shelterOf(structure, x, y);
    if (shelter > best) best = shelter;
  }
  return best;
}

/**
 * The one heap whose lee is the one a point stands in, and how much of the wind
 * it breaks there, or null when no heap reaches the point.
 *
 * It is `shelterIn` with the heap kept, because a measurement needs to know
 * *which* heap gave the warmth: the warmth belongs to the mass that broke the
 * wind, so the trial of the rule that ordered it can be settled on what the
 * heap really returned. Ties go to the first filed heap, as the reference walk
 * does, so a replay credits the same heap.
 */
export function leeIn(
  index: ShelterIndex,
  x: number,
  y: number,
): { structure: Structure; shelter: number } | null {
  const cell = STRUCTURE.INDEX_CELL_TILES;
  const list = index.cells.get(`${Math.floor(x / cell)},${Math.floor(y / cell)}`);
  if (!list) return null;
  let found: Structure | null = null;
  let best = 0;
  for (const structure of list) {
    const shelter = shelterOf(structure, x, y);
    if (shelter > best) {
      best = shelter;
      found = structure;
    }
  }
  return found && best > 0 ? { structure: found, shelter: best } : null;
}

/** The `create` effect of a technique, or null when it raises nothing. */
export function createEffectOf(technique: Technique | null | undefined): Extract<Effect, { op: 'create' }> | null {
  if (!technique) return null;
  for (const effect of technique.rule.then) if (effect.op === 'create') return effect;
  return null;
}

/** Whether a body holding these records can raise anything at all. */
export function canRaise(techniques: readonly Technique[]): boolean {
  return techniques.some((t) => createEffectOf(t) != null);
}

/** The first record a body holds that raises matter, or null. */
export function buildingTechniqueOf(techniques: readonly Technique[]): Technique | null {
  return techniques.find((t) => createEffectOf(t) != null) ?? null;
}

/** The matter a heap of this record is made of, in kilograms. */
export function matterKgOf(technique: Technique): number {
  return createEffectOf(technique)?.matterKg ?? 0;
}

/** The footprint side a heap of this record covers, in tiles. */
export function spanTilesOf(technique: Technique): number {
  return createEffectOf(technique)?.spanTiles ?? STRUCTURE.SPAN_MIN_TILES;
}

/** The work one body must put into a heap, in minutes of its own labour. */
export function workMinutesFor(matterKg: number): number {
  return clamp(matterKg / STRUCTURE.KG_PER_MINUTE, STRUCTURE.MIN_WORK_MINUTES, STRUCTURE.MAX_WORK_MINUTES);
}

/**
 * What a body's hours of lifting earth cost it, above resting, in kcal.
 *
 * It is the same book the physiology uses: the basal rate of *this* body
 * (`BMR_KCAL_PER_KG_DAY × mass`) held for the work minutes at `ACTIVITY.work`
 * instead of `ACTIVITY.idle` — the extra energy the labour took and no more. A
 * heap is judged on the energy it cost and the energy it returns, never on a
 * price written for it (session 128).
 *
 * It lives here, with the rest of the raising's physics, because **three readers
 * share it** and two of them are not the physiology: the trial books what the
 * work cost (`body.ts`), the proposal asks whether the burden a body has measured
 * would pay for it (`ontology.ts`), and the inhabitant sheet reports it from the
 * same number. A second spelling of this formula is how a proposal and its own
 * verdict drift apart.
 */
export function labourKcalOf(massKg: number, minutes: number): number {
  const bmrW = (BODY.BMR_KCAL_PER_KG_DAY * massKg * 4184) / 86400;
  const extraW = bmrW * (BODY.ACTIVITY.work - BODY.ACTIVITY.idle);
  return (extraW * minutes * 60) / 4184;
}

/** The fuel the largest heap one pair of hands can raise costs a body of this mass. */
export function heapLabourKcal(massKg: number): number {
  return labourKcalOf(massKg, workMinutesFor(STRUCTURE.MATTER_MAX_KG));
}

/**
 * Does the heat the moving air has taken from this body pay for raising a lee?
 *
 * The comparison is the trial's own (`STRUCTURE.LEE_TRIAL_DAYS`,
 * `LEE_WORTH_RATIO`): the burden a body has **measured** over
 * `BODY.WIND_MEASURE_MINUTES`, held for the window the heap will be judged on,
 * against the fuel the labour costs it. Nothing here is a taste about shelters —
 * a heavier body pays more for the same heap and so needs more wind — and a world
 * with no cold in it (the wind's share of the loss near zero) raises nothing,
 * which is the world's answer and not a threshold's.
 *
 * It was written because the proposal it replaces asked whether the body was
 * *cold at the instant it was asked*, and that instant almost never came
 * (`project_vision.md` §"Session 146"): a band defends its core and pays for the
 * wind in fuel, so what the world actually has is a burden in kcal, not a
 * temperature crossing.
 */
export function windPaysForALee(host: { massKg: number; windKcal: number }): boolean {
  const labour = heapLabourKcal(host.massKg);
  if (!(labour > 0) || !Number.isFinite(host.windKcal)) return false;
  return host.windKcal * STRUCTURE.LEE_TRIAL_DAYS * STRUCTURE.LEE_WORTH_RATIO >= labour;
}

/**
 * Does the warmth a heap has **really** booked pay for the hours it took?
 *
 * `windPaysForALee` is the screening question — *should I spend a day lifting
 * earth at all?* — asked from what the air has been taking from a body. This is
 * the trial's question — *did the heap, in the days it has stood, return what its
 * hours cost?* — and it is a **rate**, not a total: the warmth booked over the
 * window, per day it stood, against the heap's labour spread over the life a
 * heap is assumed to have (`STRUCTURE.LIFE_DAYS`).
 *
 * **Why a rate (session 148).** A heap is a capital good: a day of labour spent
 * once, warmth every hour it stands. Comparing the warmth of a three-day window
 * against the whole labour asks it to repay itself in three days, and the world
 * rejected heaps that went on paying for months. Measured on seed 1234, 150 days:
 * 36 trials closed, 5 worth the hours; re-read at the end of the run, 19 of those
 * same heaps (52.8 %) had returned more warmth than their hours cost. The world
 * was wrong about its own heaps, and the band abandoned a technique that worked.
 *
 * Both sides stay energies the world books — `Structure.savedKcal` and
 * `labourKcalOf` — and the ratio is the same parameter: nothing here is a taste.
 */
export function leePaysForItsHours(savedKcal: number, costKcal: number, elapsedDays: number): boolean {
  const life = STRUCTURE.LIFE_DAYS;
  if (!(life > 0) || !(costKcal > 0) || !Number.isFinite(savedKcal)) return false;
  const days = Math.max(STRUCTURE.MIN_WINDOW_DAYS, elapsedDays);
  if (!Number.isFinite(days) || days <= 0) return false;
  const ratePerDay = Math.max(0, savedKcal) / days;
  return ratePerDay >= (costKcal / life) * STRUCTURE.LEE_WORTH_RATIO;
}

/** Why a body cannot raise matter at this point, or null when it can. */
export type BuildRefusal =
  | 'water'
  | 'steep'
  | 'no-matter'
  | 'occupied'
  | 'no-effect';

/**
 * Can matter be raised here, and if so with what inside it?
 *
 * The refusal is a physical sentence, never a rule of the game: standing water
 * holds no heap, a face steeper than `STRUCTURE.MAX_SLOPE` sheds it, the ground
 * within `STRUCTURE.GATHER_REACH_TILES` of the footprint must really be able to
 * supply the mass (rock gives more than peat, and snow almost nothing), and two
 * heaps cannot stand on the same ground.
 *
 * The ledger takes the ground row by row in a fixed order, so the same seed and
 * the same act take the same kilograms from the same tiles on a replay.
 */
export function planStructure(
  ground: StructureGround,
  existing: readonly Structure[],
  technique: Technique,
  builderId: string,
  x: number,
  y: number,
  tick: number,
): { structure: Structure; refusal: null } | { structure: null; refusal: BuildRefusal } {
  const effect = createEffectOf(technique);
  if (!effect) return { structure: null, refusal: 'no-effect' };
  const spanTiles = Math.round(clamp(effect.spanTiles, STRUCTURE.SPAN_MIN_TILES, STRUCTURE.SPAN_MAX_TILES));
  const matterKg = clamp(effect.matterKg, STRUCTURE.MATTER_MIN_KG, STRUCTURE.MATTER_MAX_KG);
  const cx = Math.round(x);
  const cy = Math.round(y);
  const half = (spanTiles - 1) / 2;
  for (let j = 0; j < spanTiles; j++) {
    for (let i = 0; i < spanTiles; i++) {
      const t = ground.tile(Math.round(cx - half + i), Math.round(cy - half + j));
      if (t.water) return { structure: null, refusal: 'water' };
      if (t.slope > STRUCTURE.MAX_SLOPE) return { structure: null, refusal: 'steep' };
    }
  }
  for (const s of existing) {
    const apart =
      Math.abs(s.x - cx) > (s.spanTiles + spanTiles) / 2 ||
      Math.abs(s.y - cy) > (s.spanTiles + spanTiles) / 2;
    if (!apart) return { structure: null, refusal: 'occupied' };
  }
  // The matter comes from the ground around the footprint, not from under it
  // alone: a heap is raised from the earth a body can reach, and it stands where
  // the earth is not.
  const gatherHalf = half + STRUCTURE.GATHER_REACH_TILES;
  const gatherFrom = Math.round(cx - gatherHalf);
  const gatherTo = Math.round(cx + gatherHalf);
  let total = 0;
  const area = tileAreaM2();
  const available: Array<{ x: number; y: number; kg: number; density: number; material: MaterialId }> = [];
  for (let gy = Math.round(cy - gatherHalf); gy <= Math.round(cy + gatherHalf); gy++) {
    for (let gx = gatherFrom; gx <= gatherTo; gx++) {
      const t = ground.tile(gx, gy);
      if (t.water) continue;
      const kg = matterAvailableKg(t);
      if (kg <= 0) continue;
      available.push({
        x: t.x,
        y: t.y,
        kg,
        density: MATERIALS[t.material]?.massKgPerM3 ?? MATERIALS.soil.massKgPerM3,
        material: t.material,
      });
      total += kg;
    }
  }
  if (total + 1e-9 < matterKg) return { structure: null, refusal: 'no-matter' };
  const taken: Array<{ x: number; y: number; kg: number; depthM: number }> = [];
  let left = matterKg;
  let densitySum = 0;
  // What the heap is made of, kg by substance: the substance that gave most of
  // the mass is the heap's own, and the only thing the drawn heap needs to be
  // the colour of the earth it was raised from.
  const byMaterial = new Map<MaterialId, number>();
  let dominant: MaterialId = 'soil';
  let dominantKg = -1;
  for (const part of available) {
    if (left <= 1e-9) break;
    const kg = Math.min(left, part.kg);
    if (kg <= 0) continue;
    // The depth each tile lost is its own gift over its own bulk: rock and peat
    // of the same volume weigh different amounts, so equal kilograms dig a
    // different hole. That is the ground's answer, not a second geometry.
    const depthM = kg / (part.density * area);
    taken.push({ x: part.x, y: part.y, kg, depthM });
    densitySum += part.density * kg;
    const sofar = (byMaterial.get(part.material) ?? 0) + kg;
    byMaterial.set(part.material, sofar);
    if (sofar > dominantKg) {
      dominantKg = sofar;
      dominant = part.material;
    }
    left -= kg;
  }
  const density = matterKg > 0 ? densitySum / matterKg : MATERIALS.soil.massKgPerM3;
  const structure: Structure = {
    id: `st${hashId(`${builderId}:${technique.rule.id}:${cx},${cy}`).toString(16)}`,
    kindId: technique.concept.id,
    ruleId: technique.rule.id,
    builderId,
    x: cx,
    y: cy,
    spanTiles,
    heightM: structureHeightM(matterKg, density),
    matterKg,
    densityKgM3: density,
    taken,
    material: dominant,
    since: tick,
    // A heap nobody has stood behind yet has returned nothing: the measurement
    // starts when a body does, not when the idea is imagined.
    savedKcal: 0,
  };
  return { structure, refusal: null };
}

/**
 * The hole the heap left, as a ground record.
 *
 * A heap is matter lifted off the ground (`taken`), so the ground is that much
 * lower where it was lifted — the same fact, in the elevation field, so the
 * tiles, the water, the slope a body climbs and the air above the new height all
 * agree with the heap standing next to them. The record is a **cut**
 * (`GroundShift.cut`): it takes and gives nothing, because what it took stands
 * in the heap and not lying downhill. Matter is conserved to the kilogram: the
 * heap's own ledger is the hole's, tile for tile.
 *
 * A heap with no ledger dug nothing and returns null — a record from before the
 * ledger existed, or one built on ground that gave it nothing, lowers no ground.
 */
export function cutShiftOf(structure: Structure): GroundShift | null {
  const area = tileAreaM2();
  const cells: number[] = [];
  const depths: number[] = [];
  let volumeM3 = 0;
  for (const part of structure.taken) {
    const kg = Math.max(0, part.kg);
    if (kg <= 0) continue;
    const density = structure.densityKgM3 > 0 ? structure.densityKgM3 : MATERIALS.soil.massKgPerM3;
    // A ledger entry without a depth (a record normalized from an older build)
    // is read at the heap's own bulk: the same kilograms, the same hole.
    const depthM = typeof part.depthM === 'number' && Number.isFinite(part.depthM) && part.depthM >= 0
      ? part.depthM
      : kg / (density * area);
    cells.push(Math.round(part.x), Math.round(part.y));
    depths.push(depthM);
    volumeM3 += depthM * area;
  }
  if (cells.length === 0 || volumeM3 <= 0) return null;
  let deepest = 0;
  for (const d of depths) if (d > deepest) deepest = d;
  // The record is placed at the heap's own centre, though a cut reads none of
  // these fields: it is a `GroundShift` like every other and a map or a log that
  // shows one is not to find a NaN in it.
  return {
    id: `cut:${structure.id}`,
    x: structure.x,
    y: structure.y,
    radiusTiles: Math.max(1, (structure.spanTiles - 1) / 2 + STRUCTURE.GATHER_REACH_TILES),
    dropM: deepest,
    spreadTiles: 0,
    tick: structure.since,
    by: structure.builderId,
    material: structure.material,
    cut: { cells, depths, volumeM3 },
  };
}

/**
 * Bring a structure written by an older build up to the current record.
 *
 * A snapshot written before structures existed holds none, and a structure is
 * never given a past it did not have: a record with no ledger keeps an empty
 * one, and a height is re-derived from its own mass and bulk rather than
 * invented.
 */
export function normalizeStructure(raw: unknown): Structure | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Partial<Structure>;
  if (typeof s.id !== 'string' || typeof s.x !== 'number' || typeof s.y !== 'number') return null;
  const spanTiles = Math.round(
    clamp(typeof s.spanTiles === 'number' ? s.spanTiles : 1, STRUCTURE.SPAN_MIN_TILES, STRUCTURE.SPAN_MAX_TILES),
  );
  const matterKg = clamp(
    typeof s.matterKg === 'number' && Number.isFinite(s.matterKg) ? s.matterKg : STRUCTURE.MATTER_MIN_KG,
    STRUCTURE.MATTER_MIN_KG,
    STRUCTURE.MATTER_MAX_KG,
  );
  const density = typeof s.densityKgM3 === 'number' && Number.isFinite(s.densityKgM3) && s.densityKgM3 > 0
    ? s.densityKgM3
    : MATERIALS.soil.massKgPerM3;
  const area = tileAreaM2();
  const taken: Array<{ x: number; y: number; kg: number; depthM: number }> = Array.isArray(s.taken)
    ? s.taken
      .filter((p) => p && typeof p.x === 'number' && typeof p.y === 'number' && typeof p.kg === 'number' && Number.isFinite(p.kg))
      .map((p) => {
        const kg = Math.max(0, p.kg);
        // A ledger from before `depthM` existed is read at the heap's own bulk:
        // the same kilograms, the same hole, no flag day.
        const depthM = typeof p.depthM === 'number' && Number.isFinite(p.depthM) && p.depthM >= 0
          ? p.depthM
          : kg / (density * area);
        return { x: Math.round(p.x), y: Math.round(p.y), kg, depthM };
      })
    : [];
  const material: MaterialId = typeof s.material === 'string' && s.material in MATERIALS
    ? (s.material as MaterialId)
    : 'soil';
  return {
    id: s.id,
    kindId: typeof s.kindId === 'string' ? s.kindId : '',
    ruleId: typeof s.ruleId === 'string' ? s.ruleId : '',
    builderId: typeof s.builderId === 'string' ? s.builderId : '',
    x: Math.round(s.x),
    y: Math.round(s.y),
    spanTiles,
    // The height is re-derived from the heap's **own** mass and bulk on every
    // read, never trusted from the record: a heap written by the build before
    // session 143 was flattened by the footprint its rule claimed, and a record
    // of a five-centimetre pancake is a record of a geometry the earth cannot
    // take. The mass never changed; only the height was wrong.
    heightM: structureHeightM(matterKg, density),
    matterKg,
    densityKgM3: density,
    taken,
    material,
    since: typeof s.since === 'number' && Number.isFinite(s.since) ? s.since : 0,
    // A heap written before its warmth was measured has returned nothing that
    // was recorded. The past is not invented: its trial starts from here.
    savedKcal: typeof s.savedKcal === 'number' && Number.isFinite(s.savedKcal) && s.savedKcal > 0 ? s.savedKcal : 0,
  };
}
