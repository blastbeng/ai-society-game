/**
 * The settlement: a held place that is also a measured site and a footprint on
 * the ground (S6, issue #10).
 *
 * A camp is geography plus people; this module adds the two things that let a
 * stranger looking at the map call it more than a camp, without writing a
 * single cultural noun into the engine:
 *
 * - **a site**, measured on the same quantities the rest of the world already
 *   computes — food standing on the ground, walkable ground, fuel, shelter, how
 *   much has been picked, water within reach, a ford, the air's wind — read on a
 *   disc around the candidate point. Nothing is scored against a hand-written
 *   preference table: the record keeps the readings, and the chronicle says why
 *   the band went (a failing need, a spent ground, or the whole band walking).
 * - **a footprint**, the dry walkable tiles the place actually occupies inside
 *   `SETTLE.FOOTPRINT_RADIUS_TILES`, each with the elevation level the terrain
 *   gives it, so the isometric map can draw the settlement standing on its own
 *   ground rather than floating over it.
 *
 * There is no name here and there is no kind of settlement here: a name is a
 * word a mind says (the lexicon of S3), stored on the bodies and read with
 * `settlementSignature` / `placeWord`; the founding act happens in the server
 * (the camp's own move, `takePlace`), and this file only reads and records.
 */
import { type BodyWorld } from './body';
import { BODY, SETTLE } from './params';
import { waterInReach } from './camp';
import { type Lexeme } from './lexicon';

/** What the founders read on the ground before they took it. */
export interface SiteReading {
  /** Share of survey samples whose standing food can be foraged, in [0,1]. */
  fed: number;
  /** Share of samples that are dry and walkable, in [0,1]. */
  workable: number;
  /** Mean canopy (fuel) over the samples, in [0,1]. */
  fuel: number;
  /** Mean windbreak (shelter) over the samples, in [0,1]. */
  shelter: number;
  /** Mean share of the walkable ground already picked out, in [0,1]. */
  picked: number;
  /** Fresh water a body can walk to within `CAMP.WATER_REACH_TILES`. */
  water: boolean;
  /** Some sample is shallow water a body can wade: a crossing. */
  ford: boolean;
  /** Direction the wind comes FROM at the site, radians clockwise from north. */
  windDir: number;
  /** Wind speed at the site, m/s. */
  windSpeed: number;
  /** Survey samples taken (never zero: the centre is always one). */
  samples: number;
}

/** One tile of the ground a settlement occupies, with its elevation level. */
export interface FootTile {
  x: number;
  y: number;
  /** The elevation level the terrain gives this tile (`Tile.level`). */
  level: number;
}

/** Why a place was founded: the cause the world measured, never a script. */
export type SettlementBecause = 'born' | 'whole' | 'hunger' | 'spent' | 'small';

/**
 * A place that has been founded and is held.
 *
 * Deliberately no `name`, no `type`, no `cost`: the name lives in lexicons (on
 * the bodies who say it), the kind is whatever the world invents, and nothing
 * is bought or charged here. The record is what was measured, who took it, when,
 * and why.
 */
export interface Settlement {
  /** Same as the camp's id: a settlement is a founded camp. */
  id: string;
  campId: string;
  x: number;
  y: number;
  /** The minute the place was taken (matches the camp's `since`). */
  since: number;
  /** The minute it was left, or null while it is held. */
  until: number | null;
  /** The body that led the founding, or null at the band's birth. */
  by: string | null;
  because: SettlementBecause;
  /** The camp the founders came from, or null when the band was born here. */
  fromId: string | null;
  site: SiteReading;
  footprint: FootTile[];
}

const BECAUSES: readonly SettlementBecause[] = ['born', 'whole', 'hunger', 'spent', 'small'];

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

/**
 * Survey the ground around a point: the same quantities weather, hydrology and
 * flora already compute, read on the disc `SETTLE.SITE_RADIUS_TILES` wide on the
 * grid `SETTLE.SITE_STEP_TILES` apart. The centre is always a sample.
 */
export function surveySite(world: BodyWorld, x: number, y: number, tick: number): SiteReading {
  const radius = SETTLE.SITE_RADIUS_TILES;
  const step = SETTLE.SITE_STEP_TILES;
  const steps = Math.floor(radius / step);
  const limit = radius * radius;
  let samples = 0;
  let fed = 0;
  let workable = 0;
  let fuel = 0;
  let shelter = 0;
  let pickedSum = 0;
  let pickedN = 0;
  let ford = false;
  for (let j = -steps; j <= steps; j++) {
    for (let i = -steps; i <= steps; i++) {
      const dx = i * step;
      const dy = j * step;
      if (dx * dx + dy * dy > limit) continue;
      const tx = x + dx;
      const ty = y + dy;
      const sense = world.local(tx, ty);
      samples++;
      if (sense.food >= BODY.EDIBLE_FOOD) fed++;
      if (sense.walkable && !sense.water) {
        workable++;
        pickedSum += world.pickedHere(tx, ty);
        pickedN++;
      }
      if (sense.water && sense.walkable) ford = true;
      fuel += sense.canopy;
      shelter += sense.shelter;
    }
  }
  const air = world.airAt(tick, x, y);
  const share = (n: number): number => (samples > 0 ? round3(Math.max(0, Math.min(1, n / samples))) : 0);
  return {
    fed: share(fed),
    workable: share(workable),
    fuel: share(fuel),
    shelter: share(shelter),
    picked: pickedN > 0 ? round3(Math.max(0, Math.min(1, pickedSum / pickedN))) : 0,
    water: waterInReach(world, x, y),
    ford,
    windDir: round3(air.windDir),
    windSpeed: round3(air.windSpeed),
    samples,
  };
}

/**
 * The ground a settlement occupies: every dry walkable tile within
 * `SETTLE.FOOTPRINT_RADIUS_TILES` of the centre, each with the level the
 * terrain gives it. If no tile qualifies (the centre is in water), the centre
 * tile is kept anyway so the record always names at least one piece of ground.
 */
export function footprintOf(world: BodyWorld, x: number, y: number): FootTile[] {
  const radius = SETTLE.FOOTPRINT_RADIUS_TILES;
  const cx = Math.round(x);
  const cy = Math.round(y);
  const out: FootTile[] = [];
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy > radius * radius) continue;
      const tx = cx + dx;
      const ty = cy + dy;
      const sense = world.local(tx, ty);
      if (!sense.walkable || sense.water) continue;
      out.push({ x: tx, y: ty, level: world.tile(tx, ty).level });
    }
  }
  if (!out.length) {
    out.push({ x: cx, y: cy, level: world.tile(cx, cy).level });
  }
  out.sort((a, b) => (a.y - b.y) || (a.x - b.x));
  return out;
}

/** Record a founded place: survey its site and its footprint on the ground. */
export function settleAt(
  world: BodyWorld,
  camp: { id: string; x: number; y: number; since: number },
  tick: number,
  opts: { by: string | null; because: SettlementBecause; fromId: string | null },
): Settlement {
  return {
    id: camp.id,
    campId: camp.id,
    x: camp.x,
    y: camp.y,
    since: camp.since,
    until: null,
    by: opts.by,
    because: opts.because,
    fromId: opts.fromId,
    site: surveySite(world, camp.x, camp.y, tick),
    footprint: footprintOf(world, camp.x, camp.y),
  };
}

/** The settlement record of a camp, or null if the place has none. */
export function settlementOf(settlements: readonly Settlement[], campId: string): Settlement | null {
  return settlements.find((s) => s.campId === campId) ?? null;
}

/** Mark a held settlement as left at `tick` (no-op if unknown or already closed). */
export function closeSettlement(settlements: Settlement[], campId: string, tick: number): void {
  for (const s of settlements) {
    if (s.campId === campId && s.until === null) s.until = tick;
  }
}

/** The signature a place's word carries in a lexicon (one word per settlement). */
export function settlementSignature(campId: string): string {
  return `place:${campId}`;
}

/** A place's name as the world speaks it: a live lexeme, held by some bodies. */
export interface PlaceName {
  signature: string;
  word: string;
  kind: string;
  /** How many bodies have a live lexeme with this signature. */
  holders: number;
  /** Earliest minute the word entered the band. */
  since: number;
  /** The body that said it first. */
  by: string;
  via: 'model' | 'outcome' | 'teaching' | 'imitation';
}

/**
 * The word the world has given a settlement, read off the lexicons of the
 * bodies who say it. A word held by more people wins; ties go to the older word
 * and then to the lexicographically smaller one, so the answer is deterministic.
 * Null while nobody has named the place.
 */
export function placeWord(hosts: ReadonlyArray<{ lexicon: readonly Lexeme[] }>, campId: string): PlaceName | null {
  const signature = settlementSignature(campId);
  const byWord = new Map<string, { word: string; kind: string; hosts: Set<number>; since: number; by: string; via: PlaceName['via'] }>();
  hosts.forEach((host, index) => {
    for (const lexeme of host.lexicon) {
      if (lexeme.until !== null) continue;
      if (lexeme.signature !== signature) continue;
      const word = String(lexeme.word ?? '').trim();
      if (!word) continue;
      const key = word.toLowerCase();
      let entry = byWord.get(key);
      if (!entry) {
        entry = { word, kind: lexeme.kind ?? '', hosts: new Set<number>(), since: lexeme.since, by: lexeme.origin.agent, via: lexeme.origin.via };
        byWord.set(key, entry);
      }
      entry.hosts.add(index);
      if (lexeme.since < entry.since) {
        entry.since = lexeme.since;
        entry.by = lexeme.origin.agent;
        entry.via = lexeme.origin.via;
      }
    }
  });
  let best: PlaceName | null = null;
  for (const entry of byWord.values()) {
    const candidate: PlaceName = {
      signature,
      word: entry.word,
      kind: entry.kind,
      holders: entry.hosts.size,
      since: entry.since,
      by: entry.by,
      via: entry.via,
    };
    if (!best
      || candidate.holders > best.holders
      || (candidate.holders === best.holders && candidate.since < best.since)
      || (candidate.holders === best.holders && candidate.since === best.since && candidate.word < best.word)) {
      best = candidate;
    }
  }
  return best;
}

function finite(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function normalizeSite(raw: unknown): SiteReading {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const share = (v: unknown): number => {
    const n = finite(v);
    return n == null ? 0 : Math.max(0, Math.min(1, round3(n)));
  };
  return {
    fed: share(r.fed),
    workable: share(r.workable),
    fuel: share(r.fuel),
    shelter: share(r.shelter),
    picked: share(r.picked),
    water: r.water === true,
    ford: r.ford === true,
    windDir: finite(r.windDir) ?? 0,
    windSpeed: Math.max(0, finite(r.windSpeed) ?? 0),
    samples: Math.max(0, Math.round(finite(r.samples) ?? 0)),
  };
}

function normalizeFootprint(raw: unknown): FootTile[] {
  if (!Array.isArray(raw)) return [];
  const out: FootTile[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const x = finite(r.x);
    const y = finite(r.y);
    const level = finite(r.level);
    if (x == null || y == null || level == null) continue;
    out.push({ x: Math.round(x), y: Math.round(y), level: Math.round(level) });
  }
  out.sort((a, b) => (a.y - b.y) || (a.x - b.x));
  return out;
}

/**
 * Read a settlement back from a snapshot. A record without the ground it stands
 * on (id, camp, coordinates, minute) is dropped; nested readings are coerced to
 * safe values so an old or damaged snapshot can never break the map or the tick.
 */
export function normalizeSettlement(raw: unknown): Settlement | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === 'string' && r.id ? r.id : null;
  const campId = typeof r.campId === 'string' && r.campId ? r.campId : null;
  const x = finite(r.x);
  const y = finite(r.y);
  const since = finite(r.since);
  if (!id || !campId || x == null || y == null || since == null) return null;
  const untilRaw = finite(r.until);
  const because: SettlementBecause = typeof r.because === 'string' && (BECAUSES as readonly string[]).includes(r.because)
    ? (r.because as SettlementBecause)
    : 'born';
  return {
    id,
    campId,
    x,
    y,
    since,
    until: untilRaw == null ? null : untilRaw,
    by: typeof r.by === 'string' ? r.by : null,
    because,
    fromId: typeof r.fromId === 'string' ? r.fromId : null,
    site: normalizeSite(r.site),
    footprint: normalizeFootprint(r.footprint),
  };
}

/** Small helper kept for callers that render a survey with one decimal. */
export function siteSummary(site: SiteReading, lang: 'it' | 'en'): string {
  const pct = (v: number): string => `${Math.round(v * 100)}%`;
  const wind = round1(site.windSpeed);
  return lang === 'it'
    ? `${pct(site.fed)} cibo, ${pct(site.workable)} terreno, ${pct(site.fuel)} legna, ${pct(site.shelter)} riparo, ${pct(site.picked)} consumato, acqua ${site.water ? 'sì' : 'no'}, guado ${site.ford ? 'sì' : 'no'}, vento ${wind} m/s`
    : `${pct(site.fed)} food, ${pct(site.workable)} ground, ${pct(site.fuel)} fuel, ${pct(site.shelter)} shelter, ${pct(site.picked)} picked, water ${site.water ? 'yes' : 'no'}, ford ${site.ford ? 'yes' : 'no'}, wind ${wind} m/s`;
}
