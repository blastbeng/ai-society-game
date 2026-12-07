import { groundFood, type BiomeId } from './biomes';
import { tileAt } from './chunk';
import type { GroundShift } from './ground';
import { hash2, hash4 } from './noise';
import { FAUNA, WORLD } from './params';

/**
 * The consumers of the biosphere (unit 2 of the real-world programme).
 *
 * A species is a **physical classification**, exactly like `TreeSpecies`: a body
 * mass, a stature, a pace, and a climate/moisture/productivity envelope inside
 * which it can live. No species is placed by hand and no behaviour is scripted —
 * a herd is derived from the seed and the ground it stands on, and what it does
 * is grazing, being eaten, and being dangerous, all of them physical.
 *
 * The unit of the population is the **herd**, and the individual is its *pose*:
 * the count is a number every sense and every take reads, the animals are where
 * the drawing and a body's eyes find them, and no per-animal state is invented
 * for a world that has no use for one yet (see the open question in
 * `project_vision.md`, session 120).
 *
 * Nothing here is stored as artwork or as content: `herdAt` is a pure function of
 * the seed, the cell and the minute, so a replay draws the same animals at the
 * same minute. Only what the band has **taken** is state (`FaunaMark`), for the
 * same reason a `PickMark` is: a meal is a fact about the world's history.
 */

/** What a species lives on. A grazer eats the sward; a predator eats the grazers. */
export type FaunaGuild = 'grazer' | 'predator';

/**
 * The shapes an animal takes in a climate: the drawing's only classification.
 * It is a pose family, not a species: a hare and a gazelle are both leapers.
 */
export type BodyPlan = 'crouch' | 'leaper' | 'runner' | 'climber' | 'bulk' | 'woolly' | 'predator';

/**
 * The animals of the planet, as a physical classification.
 *
 * These are *kinds*, not names a body knows: the word an inhabitant says for one
 * is invented, held in a lexicon and lost like every other record. The list is
 * chosen to cover the biomes the world generates — cold, temperate, dry, tropical,
 * upland — and never to be a catalogue of content.
 */
export type FaunaSpecies =
  | 'hare'
  | 'gazelle'
  | 'deer'
  | 'reindeer'
  | 'ibex'
  | 'boar'
  | 'bison'
  | 'camel'
  | 'wolf'
  | 'lion'
  | 'bear';

export interface FaunaTraits {
  guild: FaunaGuild;
  plan: BodyPlan;
  /** Adult body mass, kg: the meat an animal carries and how hard it is to catch. */
  massKg: number;
  /** Shoulder height, metres: the drawing's only size input. */
  shoulderM: number;
  /** Metres per minute of a walking circuit, for the pace the drawing reads. */
  paceMPerMin: number;
  /** °C and 0..1 soil moisture inside which the species can live (like `SPECIES_CLIMATE`). */
  temp: readonly [number, number];
  moisture: readonly [number, number];
  /** The flora productivity its ground must carry, 0..1.4. */
  foodFloor: number;
  /** Herd size on ground at the food floor and on a rich meadow. */
  group: readonly [number, number];
  /** How dangerous a disturbed animal is, 0..1 (0 = harmless). */
  danger: number;
  /** Whether a body with empty hands can take one animal (small game only). */
  catchable: boolean;
}

/**
 * The species table. Every number is biology: mass, stature, pace, climate,
 * appetite, herd size and danger. There is no name of a culture here, no
 * behaviour, no script.
 */
export const FAUNA_SPECIES: Record<FaunaSpecies, FaunaTraits> = {
  // Small game: the one animal a body with empty hands can actually take, and
  // the reason a take exists before any tool does.
  hare: {
    guild: 'grazer', plan: 'crouch', massKg: 3.5, shoulderM: 0.3, paceMPerMin: 0.6,
    temp: [-30, 42], moisture: [0.05, 1], foodFloor: 0.12, group: [2, 7],
    danger: 0, catchable: true,
  },
  // The leaper of the open dry tropics: fast, many, and too quick for a hand.
  gazelle: {
    guild: 'grazer', plan: 'leaper', massKg: 55, shoulderM: 0.85, paceMPerMin: 0.5,
    temp: [12, 43], moisture: [0, 0.55], foodFloor: 0.12, group: [4, 18],
    danger: 0.12, catchable: false,
  },
  // Temperate and boreal woodland deer: the common large game of the green world.
  deer: {
    guild: 'grazer', plan: 'runner', massKg: 90, shoulderM: 1.25, paceMPerMin: 0.45,
    temp: [-24, 30], moisture: [0.22, 1], foodFloor: 0.16, group: [2, 10],
    danger: 0.15, catchable: false,
  },
  reindeer: {
    guild: 'grazer', plan: 'woolly', massKg: 150, shoulderM: 1.15, paceMPerMin: 0.4,
    temp: [-42, 14], moisture: [0.15, 1], foodFloor: 0.1, group: [4, 22],
    danger: 0.2, catchable: false,
  },
  // A climber of the high ground: it stands where nothing else can.
  ibex: {
    guild: 'grazer', plan: 'climber', massKg: 70, shoulderM: 0.9, paceMPerMin: 0.35,
    temp: [-26, 27], moisture: [0, 0.7], foodFloor: 0.06, group: [2, 9],
    danger: 0.25, catchable: false,
  },
  boar: {
    guild: 'grazer', plan: 'bulk', massKg: 90, shoulderM: 0.85, paceMPerMin: 0.4,
    temp: [-12, 36], moisture: [0.32, 1], foodFloor: 0.25, group: [2, 8],
    danger: 0.7, catchable: false,
  },
  // The bulk grazer of the plains: the one animal a herd is really a herd of.
  bison: {
    guild: 'grazer', plan: 'bulk', massKg: 700, shoulderM: 1.75, paceMPerMin: 0.35,
    temp: [-28, 27], moisture: [0.2, 0.92], foodFloor: 0.3, group: [4, 24],
    danger: 0.6, catchable: false,
  },
  camel: {
    guild: 'grazer', plan: 'bulk', massKg: 480, shoulderM: 1.85, paceMPerMin: 0.45,
    temp: [10, 46], moisture: [0, 0.34], foodFloor: 0.05, group: [2, 8],
    danger: 0.3, catchable: false,
  },
  // Predators: reflex-only for now, and declared as such (they bite what comes
  // within reach; they do not choose whom to stalk until a fauna policy exists).
  wolf: {
    guild: 'predator', plan: 'predator', massKg: 40, shoulderM: 0.8, paceMPerMin: 0.5,
    temp: [-38, 24], moisture: [0.2, 1], foodFloor: 0.16, group: [1, 4],
    danger: 0.8, catchable: false,
  },
  lion: {
    guild: 'predator', plan: 'predator', massKg: 190, shoulderM: 1.1, paceMPerMin: 0.45,
    temp: [14, 43], moisture: [0, 0.7], foodFloor: 0.14, group: [1, 4],
    danger: 0.9, catchable: false,
  },
  bear: {
    guild: 'predator', plan: 'predator', massKg: 300, shoulderM: 1.3, paceMPerMin: 0.3,
    temp: [-32, 27], moisture: [0.3, 1], foodFloor: 0.22, group: [1, 2],
    danger: 0.85, catchable: false,
  },
};

/** A biome's own list of animals: species and their share of the draws. */
export type FaunaMix = readonly { species: FaunaSpecies; weight: number }[];

/**
 * Which animals a biome can hold.
 *
 * It is a table of **habitat**, not of content: the same kind of fact as the
 * trees a biome grows (`BIOMES[biome].trees`). The envelope of the species still
 * filters it (a bison on a hot desert cell is refused even if the biome lists
 * one), and two neighbouring cells can hold different mixes at an ecotone.
 */
export const HABITAT: Record<BiomeId, FaunaMix> = {
  ocean: [],
  shallow: [],
  beach: [{ species: 'hare', weight: 3 }],
  wetland: [{ species: 'boar', weight: 4 }, { species: 'deer', weight: 3 }, { species: 'hare', weight: 2 }, { species: 'wolf', weight: 1 }],
  grassland: [{ species: 'deer', weight: 3 }, { species: 'bison', weight: 2 }, { species: 'hare', weight: 3 }, { species: 'wolf', weight: 1 }],
  meadow: [{ species: 'deer', weight: 4 }, { species: 'hare', weight: 3 }, { species: 'boar', weight: 2 }, { species: 'wolf', weight: 1 }],
  forest: [{ species: 'deer', weight: 4 }, { species: 'boar', weight: 3 }, { species: 'bear', weight: 1 }, { species: 'wolf', weight: 2 }, { species: 'hare', weight: 2 }],
  rainforest: [{ species: 'boar', weight: 4 }, { species: 'deer', weight: 2 }, { species: 'bear', weight: 1 }],
  taiga: [{ species: 'deer', weight: 3 }, { species: 'reindeer', weight: 3 }, { species: 'wolf', weight: 2 }, { species: 'bear', weight: 1 }, { species: 'hare', weight: 2 }],
  tundra: [{ species: 'reindeer', weight: 5 }, { species: 'hare', weight: 2 }, { species: 'wolf', weight: 1 }],
  glacier: [],
  alpine: [{ species: 'ibex', weight: 5 }, { species: 'wolf', weight: 1 }, { species: 'hare', weight: 1 }],
  snow: [],
  savanna: [{ species: 'gazelle', weight: 5 }, { species: 'lion', weight: 1 }, { species: 'bison', weight: 1 }],
  prairie: [{ species: 'bison', weight: 5 }, { species: 'gazelle', weight: 2 }, { species: 'hare', weight: 2 }, { species: 'wolf', weight: 1 }],
  steppe: [{ species: 'gazelle', weight: 4 }, { species: 'camel', weight: 1 }, { species: 'hare', weight: 2 }, { species: 'wolf', weight: 1 }],
  desert: [{ species: 'camel', weight: 4 }, { species: 'hare', weight: 1 }],
  colddesert: [{ species: 'camel', weight: 2 }, { species: 'hare', weight: 2 }, { species: 'ibex', weight: 1 }],
  badlands: [{ species: 'ibex', weight: 3 }, { species: 'gazelle', weight: 2 }, { species: 'hare', weight: 1 }],
  volcanic: [{ species: 'ibex', weight: 3 }, { species: 'hare', weight: 1 }],
};

/** Whether a species' own envelope allows it here. */
export function faunaAllowed(traits: FaunaTraits, temperature: number, moisture: number, food: number): boolean {
  return temperature >= traits.temp[0] && temperature <= traits.temp[1]
    && moisture >= traits.moisture[0] && moisture <= traits.moisture[1]
    && food >= traits.foodFloor;
}

/**
 * Which species a cell founds, from its own climate and productivity.
 *
 * `r` is the draw, in [0, 1). Every species the envelope rules out is taken out
 * of the mix and the rest are renormalised, exactly as `pickSpecies` does for the
 * flora: a ground that cannot carry a bison carries the hare it can.
 */
export function pickBeast(mix: FaunaMix, r: number, temperature: number, moisture: number, food: number): FaunaSpecies | null {
  let total = 0;
  for (const entry of mix) if (faunaAllowed(FAUNA_SPECIES[entry.species], temperature, moisture, food)) total += entry.weight;
  if (total <= 0) return null;
  let acc = r * total;
  for (const entry of mix) {
    if (!faunaAllowed(FAUNA_SPECIES[entry.species], temperature, moisture, food)) continue;
    acc -= entry.weight;
    if (acc < 0) return entry.species;
  }
  // Floating point can land exactly on `total`: the last allowed species takes it.
  for (let i = mix.length - 1; i >= 0; i--) {
    const entry = mix[i];
    if (faunaAllowed(FAUNA_SPECIES[entry.species], temperature, moisture, food)) return entry.species;
  }
  return null;
}

/**
 * What one territory cell founds: the species its climate allows and the number
 * of animals its own productivity can carry. It is the *unchanging* half of a
 * herd (a cache of a pure function), so a caller may memoise it per cell.
 */
export interface HerdLand {
  cx: number;
  cy: number;
  /** The cell's centre, tiles: where the senses sample its climate. */
  x: number;
  y: number;
  /** Elevation level of the centre, for the drawing. */
  level: number;
  species: FaunaSpecies | null;
  /** Animals the ground founds, before anything the band has taken. */
  count: number;
  /** Ground cover at the centre, 0..1.4: the grazing pressure is read against it. */
  food: number;
}

const CELL = FAUNA.TERRITORY_TILES;

/** The cell a tile falls in. */
export function cellOf(x: number, y: number): { cx: number; cy: number } {
  return { cx: Math.floor(x / CELL), cy: Math.floor(y / CELL) };
}

/**
 * Found one cell: its species and its herd size.
 *
 * A cell on water, ice or a bare summit founds nothing. That is not a rule about
 * animals; it is the ground saying it has nothing to eat on it.
 */
export function herdLand(seed: number, cx: number, cy: number, shifts?: readonly GroundShift[]): HerdLand {
  const x = cx * CELL + CELL / 2;
  const y = cy * CELL + CELL / 2;
  const tile = tileAt(seed, x, y, shifts);
  const bare = !!tile.water
    || tile.biome === 'glacier' || tile.biome === 'snow'
    || tile.biome === 'ocean' || tile.biome === 'shallow';
  const food = bare ? 0 : groundFood(tile.biome, tile.moisture, false);
  const mix = HABITAT[tile.biome] ?? [];
  const draw = hash2(seed ^ 0x1f3a5b, cx, cy);
  const species = bare || mix.length === 0
    ? null
    : pickBeast(mix, draw, tile.temperature, tile.moisture, food);
  let count = 0;
  if (species) {
    const traits = FAUNA_SPECIES[species];
    const span = Math.max(0.05, 1.1 - traits.foodFloor);
    const frac = Math.min(1, Math.max(0, (food - traits.foodFloor) / span));
    const [lo, hi] = traits.group;
    // A per-cell draw inside the band, so two cells of the same meadow are not
    // the same herd to the animal.
    const jitter = 0.75 + 0.5 * hash4(seed ^ 0x77c1, cx, cy, 1);
    count = Math.max(1, Math.round((lo + (hi - lo) * frac) * jitter));
  }
  return { cx, cy, x, y, level: tile.level, species, count, food };
}

/**
 * What the band has taken from one herd: the record of a meal, like a
 * `PickMark`, with the one regrowth formula the senses, the map and the state
 * all read.
 */
export interface FaunaMark {
  cx: number;
  cy: number;
  /** The simulated minute of the last take. */
  at: number;
  /** What is missing from the herd, 0..1 of what the cell founds. */
  taken: number;
  /** What the take put in the body's hands, kcal: the meal, conserved. */
  kcal?: number;
}

/** How much of one herd is still missing at a minute: 1 when fresh, 0 when regrown. */
export function takenAt(mark: FaunaMark, tick: number): number {
  if (mark.taken <= 0) return 0;
  const minutes = FAUNA.HERD_REGROWTH_DAYS * WORLD.MINUTES_PER_DAY;
  const grown = (tick - mark.at) / minutes;
  return grown >= 1 ? 0 : mark.taken * (1 - Math.max(0, grown));
}

/** The marks indexed by the herd they belong to. */
export function faunaIndex(marks: readonly FaunaMark[] | undefined): Map<string, FaunaMark> {
  const index = new Map<string, FaunaMark>();
  if (!marks) return index;
  for (const m of marks) index.set(`${m.cx},${m.cy}`, m);
  return index;
}

/** What changed about the marks, cheaply: the map redraws when this differs. */
export function faunaSignature(marks: readonly FaunaMark[] | undefined): string {
  if (!marks || marks.length === 0) return '';
  let at = 0;
  let taken = 0;
  for (const m of marks) {
    at += m.at;
    taken += Math.round(m.taken * 1000);
  }
  return `${marks.length}:${at}:${taken}`;
}

/** One animal of a herd, as the drawing and the eyes find it. */
export interface HerdAnimal {
  x: number;
  y: number;
  /** Heading, radians: the animal's own direction of travel. */
  facing: number;
  /** Body scale inside the species' band: two animals are not one animal twice. */
  size: number;
  /** Walk-cycle phase, 0..1, so a herd does not march in lockstep. */
  step: number;
}

/** A herd, at one minute: its species, its population and where it stands. */
export interface Herd {
  cx: number;
  cy: number;
  species: FaunaSpecies;
  guild: FaunaGuild;
  /** Living animals now: what the cell founds, minus what the band has taken. */
  count: number;
  /** The herd's own centre now, tiles. */
  x: number;
  y: number;
  /** Heading of the herd now, radians. */
  heading: number;
  /** What the ground under it loses to its grazing, 0..1 of the cover. */
  graze: number;
  /** The animals, as many as the map may draw, at their own places. */
  animals: HerdAnimal[];
  /** Elevation level of the herd's centre. */
  level: number;
}

/**
 * The herd of one cell at one minute, or `null` where the cell founds none.
 *
 * It is a **pure function**: the species and the size come from the ground
 * (`HerdLand`), the position from a slow Lissajous circuit whose phase is the
 * cell's own seed, and the animals from the same cell's seed. The same seed and
 * the same minute give the same herd at the same place, on the server and in
 * every browser — which is what makes the animals part of the drawn world's
 * determinism contract and not a decoration.
 */
export function herdAt(
  seed: number,
  cx: number,
  cy: number,
  minute: number,
  marks?: ReadonlyMap<string, FaunaMark>,
  land?: HerdLand,
): Herd | null {
  const cell = land ?? herdLand(seed, cx, cy);
  if (!cell.species) return null;
  const traits = FAUNA_SPECIES[cell.species];
  const mark = marks?.get(`${cx},${cy}`);
  const gone = mark ? takenAt(mark, minute) : 0;
  const count = Math.floor(cell.count * (1 - gone) + 1e-9);
  if (count <= 0) return null;
  const phase = hash2(seed ^ 0x51a7, cx, cy) * Math.PI * 2;
  const w = (minute / (FAUNA.CIRCUIT_HOURS * WORLD.MINUTES_PER_HOUR)) * Math.PI * 2;
  const ax = FAUNA.CIRCUIT_TILES;
  const ay = FAUNA.CIRCUIT_TILES * 0.72;
  const x = cell.x + Math.cos(w + phase) * ax + Math.cos(w * 2 + phase * 1.7) * ax * 0.18;
  const y = cell.y + Math.sin(w * 1.3 + phase * 1.3) * ay;
  // The heading is the derivative of the circuit: the animal faces where it goes.
  const dx = -Math.sin(w + phase) * ax - Math.sin(w * 2 + phase * 1.7) * ax * 0.36;
  const dy = Math.cos(w * 1.3 + phase * 1.3) * ay * 1.3;
  const heading = Math.atan2(dy, dx);
  const graze = Math.min(FAUNA.GRAZE_MAX, FAUNA.GRAZE_SHARE * (count / FAUNA.GRAZE_FULL));
  const drawn = Math.min(count, FAUNA.DRAWN_MAX);
  const animals: HerdAnimal[] = [];
  for (let i = 0; i < drawn; i++) {
    const a = hash4(seed ^ 0x2b9d, cx, cy, i);
    const b = hash4(seed ^ 0x6d31, cx, cy, i);
    const c = hash4(seed ^ 0x4f07, cx, cy, i);
    // A herd is not a grid: animals stand off the centre on their own bearing,
    // denser for a small species and wider for a big one.
    const spread = 0.55 + Math.min(1.4, traits.massKg / 400) + (i % 3) * 0.18;
    const ang = a * Math.PI * 2 + phase;
    animals.push({
      x: x + Math.cos(ang) * spread * (0.5 + b * 0.9),
      y: y + Math.sin(ang) * spread * 0.62 * (0.5 + b * 0.9),
      facing: heading + (c - 0.5) * 0.8,
      size: 0.82 + c * 0.34,
      step: (b + minute / 7.5) % 1,
    });
  }
  return {
    cx, cy, species: cell.species, guild: traits.guild, count,
    x, y, heading, graze, animals, level: cell.level,
  };
}

/**
 * The herds whose ground is within `radiusTiles` of a point, at one minute.
 *
 * One query, shared by a body's senses and the map: the animals a viewer sees
 * and the animals a body can take are the same animals, or the world would have
 * two faunas.
 */
export function herdsNear(
  seed: number,
  x: number,
  y: number,
  radiusTiles: number,
  minute: number,
  marks?: ReadonlyMap<string, FaunaMark>,
  landOf?: (cx: number, cy: number) => HerdLand,
): Herd[] {
  const r = Math.max(CELL, radiusTiles);
  // A herd walks its circuit around its cell's centre — an ellipse with a second
  // harmonic, so its reach per axis is `CIRCUIT_TILES · 1.18` east and
  // `CIRCUIT_TILES · 0.72` south, and a herd can stand `CIRCUIT_TILES ·
  // hypot(1.18, 0.72) ≈ 1.38 · CIRCUIT_TILES` from its centre on the diagonal.
  // A cell whose centre is farther than `r + drift` therefore holds nothing
  // inside the disc, and a cell whose centre is nearer may hold something even
  // when the centre itself is outside it. `1.4` is that bound with a hair of
  // margin (1.2 was short by a tile and a half on the diagonal — audited this
  // session, and the ring it left blind is exactly the one a take would miss).
  const drift = FAUNA.CIRCUIT_TILES * 1.4;
  const span = r + drift;
  const x0 = Math.floor((x - span) / CELL);
  const x1 = Math.floor((x + span) / CELL);
  const y0 = Math.floor((y - span) / CELL);
  const y1 = Math.floor((y + span) / CELL);
  const out: Herd[] = [];
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      const herd = herdAt(seed, cx, cy, minute, marks, landOf?.(cx, cy));
      if (!herd) continue;
      if (Math.hypot(herd.x - x, herd.y - y) > r) continue;
      out.push(herd);
    }
  }
  out.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y) || a.cx - b.cx || a.cy - b.cy);
  return out;
}

/**
 * What the herds take from the ground cover of a tile, 0..1, **now**.
 *
 * It is the one formula of grazing: the body that forages it, the map that draws
 * the plants down and the fire that finds less fuel all read this. A herd takes
 * most at its own feet and nothing past `GRAZE_TILES`, and only grazers take the
 * sward (a wolf does not eat grass).
 */
export function grazeLoss(herds: readonly Herd[], x: number, y: number): number {
  let loss = 0;
  for (const herd of herds) {
    if (herd.guild === 'predator') continue;
    const d = Math.hypot(herd.x - x, herd.y - y);
    if (d >= FAUNA.GRAZE_TILES) continue;
    const kernel = 1 - d / FAUNA.GRAZE_TILES;
    loss = Math.max(loss, herd.graze * kernel);
  }
  return Math.min(FAUNA.GRAZE_MAX, loss);
}

/**
 * The meal one animal of a catchable herd is worth, discounted by how far the
 * herd stands: what makes a patch worth walking to.
 *
 * The senses read it and the decision ranks a gathering place by it. Only a
 * catchable species counts — a deer is not caught by a naked body, and that is
 * the first real use of a tool, not a gap in the fauna. The value is **one
 * animal**, never the herd: a body with empty hands takes what a body with empty
 * hands can take, and a sense that promised a whole herd would send somebody
 * walking for a meal that was never on offer (audited this session; the old
 * formula summed the whole herd and divided by four).
 */
export function gameAt(herds: readonly Herd[], x: number, y: number): number {
  let kcal = 0;
  for (const herd of herds) {
    const traits = FAUNA_SPECIES[herd.species];
    if (!traits.catchable) continue;
    const d = Math.hypot(herd.x - x, herd.y - y);
    if (d >= FAUNA.GRAZE_TILES) continue;
    const kernel = 1 - d / FAUNA.GRAZE_TILES;
    kcal = Math.max(kcal, traits.massKg * FAUNA.MEAT_SHARE * FAUNA.KCAL_PER_KG_MEAT * kernel);
  }
  return kcal;
}

/**
 * What one take removes from a herd and what it puts in the taker's hands.
 *
 * The two are the same matter: `animals` leave the herd, `taken` is their share
 * of the population (the number the state records, in `FaunaMark`) and `kcal` is
 * the meat they carry as a body with empty hands can use it. A take is a share of
 * what stands there, exactly as a forage is a share of the ground cover:
 * `TAKE_MAX` bounds it on any herd with an animal to spare, and a herd of one is
 * taken whole, because animals are counted whole and the record must match them.
 */
export function takeOf(herd: Herd): { animals: number; taken: number; kcal: number } {
  const traits = FAUNA_SPECIES[herd.species];
  const want = Math.max(1, Math.round(herd.count * FAUNA.TAKE_SHARE));
  const animals = Math.min(want, Math.max(1, Math.floor(herd.count * FAUNA.TAKE_MAX)), herd.count);
  // The share that leaves is the share that left: `animals` is already bounded by
  // `TAKE_MAX` for a herd that has one to spare, and a herd of one taken is all
  // gone, never "60 % gone" while the animals are counted whole. The record says
  // what the world lost, so regrowth brings back exactly that.
  const taken = Math.min(1, animals / herd.count);
  return { animals, taken, kcal: animals * traits.massKg * FAUNA.MEAT_SHARE * FAUNA.KCAL_PER_KG_MEAT };
}

/** How much of a threat a predator herd is at a tile, 0..1 (fear, before a bite). */
export function threatAt(herds: readonly Herd[], x: number, y: number): number {
  let threat = 0;
  for (const herd of herds) {
    if (herd.guild !== 'predator') continue;
    const traits = FAUNA_SPECIES[herd.species];
    const d = Math.hypot(herd.x - x, herd.y - y);
    if (d >= FAUNA.THREAT_TILES) continue;
    threat = Math.max(threat, (1 - d / FAUNA.THREAT_TILES) * traits.danger);
  }
  return threat;
}

/** The nearest herd of a kind at a tile within `tiles`, or null. */
function nearestOf(
  herds: readonly Herd[],
  x: number,
  y: number,
  tiles: number,
  keep: (herd: Herd) => boolean,
): Herd | null {
  let best: Herd | null = null;
  let bestD = tiles;
  for (const herd of herds) {
    if (!keep(herd)) continue;
    const d = Math.hypot(herd.x - x, herd.y - y);
    if (d <= bestD) {
      bestD = d;
      best = herd;
    }
  }
  return best;
}

/** The herd a body with empty hands could actually take one animal from. */
export function catchableWithin(herds: readonly Herd[], x: number, y: number, tiles: number): Herd | null {
  return nearestOf(herds, x, y, tiles, (herd) => FAUNA_SPECIES[herd.species].catchable);
}

/** The predator herd close enough to bite a body at a tile, if any. */
export function predatorWithin(herds: readonly Herd[], x: number, y: number, tiles: number): Herd | null {
  return nearestOf(herds, x, y, tiles, (herd) => herd.guild === 'predator' && FAUNA_SPECIES[herd.species].danger > 0);
}

/** The grazing herd dangerous enough to charge a body working its ground, if any. */
export function chargerWithin(herds: readonly Herd[], x: number, y: number, tiles: number): Herd | null {
  return nearestOf(herds, x, y, tiles, (herd) => herd.guild === 'grazer' && FAUNA_SPECIES[herd.species].danger > 0);
}
