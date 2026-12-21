import type { EventRow } from './db';

/**
 * The world's climate history (S7, issue #13): the air the chronicle already
 * recorded, read back as an exportable document with provenance.
 *
 * Nothing here is authored or simulated a second time. Every climate event is a
 * row the deterministic tick wrote (`detectEvent` in `sim.ts`, the storms the
 * world raises itself, and a hand's perturbations of the air) — the same rows
 * the Chronicle drawer shows. This module only folds them into one summary
 * whose schema is the same for every seed and every run, so two worlds can be
 * compared on the same numbers: how often the air was wet or dry, how cold and
 * how hot it got, how hard the wind blew, how many droughts, floods and storms
 * were recorded, and with what provenance.
 *
 * The summary covers every climate event the world has recorded. The event list
 * an export carries is one page of the record, walked with the same cursor
 * contract as `/api/chronicle`: a payload budget, never a cap on the record.
 */

export const CLIMATE_KINDS = [
  'rain',
  'snow',
  'storm',
  'fog',
  'clear',
  'frost',
  'heat',
  'wind',
  'flood',
  'drought',
  'climate',
] as const;

export type ClimateKind = (typeof CLIMATE_KINDS)[number];

const CLIMATE_KIND_SET: ReadonlySet<string> = new Set(CLIMATE_KINDS);

export function isClimateKind(kind: string): kind is ClimateKind {
  return CLIMATE_KIND_SET.has(kind);
}

/** Default rows one `/api/world/climate` page carries (a view, like the chronicle's). */
export const CLIMATE_PAGE_ROWS = 200;
/** The store's own page bound, the same one the chronicle pages under. */
export const CLIMATE_PAGE_ROWS_MAX = 500;
/** Rows one internal read of the summary folds at a time, so memory is bounded. */
export const CLIMATE_SCAN_PAGE = 500;

export interface ClimateHistoryEvent {
  id: number;
  tick: number;
  kind: ClimateKind;
  severity: number;
  data: unknown;
}

/** One reading's summary over the recorded event samples. */
export interface ClimateReading {
  /** Lowest value the recorded samples carried, or null when there was none. */
  min: number | null;
  max: number | null;
  mean: number | null;
  samples: number;
}

export interface ClimateHistory {
  format: 'ais-climate-history/1';
  provenance: {
    world: string;
    seed: number;
    source: 'chronicle';
    kinds: readonly ClimateKind[];
    tick: number;
    firstTick: number | null;
    lastTick: number | null;
    minutes: number;
  };
  counts: Record<ClimateKind, number>;
  /** Every climate event the chronicle holds for this world. */
  total: number;
  metrics: {
    temperatureC: ClimateReading;
    precipitationMmH: ClimateReading;
    windMs: ClimateReading;
  };
}

/** What the summary needs from a store: a page of events of named kinds. */
export interface ClimateEventSource {
  pageEventsOfKinds(
    worldId: string,
    kinds: readonly string[],
    opts?: { before?: number | null; limit?: number },
  ): EventRow[];
}

const round = (value: number, digits: number): number => {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
};

function emptyCounts(): Record<ClimateKind, number> {
  const counts = {} as Record<ClimateKind, number>;
  for (const kind of CLIMATE_KINDS) counts[kind] = 0;
  return counts;
}

/** The event data as an object; a row whose data is not an object contributes no reading. */
function parseData(value: string | unknown): unknown {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return {};
  }
}

function dataObject(data: unknown): Record<string, unknown> {
  if (data && typeof data === 'object' && !Array.isArray(data)) return data as Record<string, unknown>;
  return {};
}

interface ReadingAccumulator {
  samples: number;
  sum: number;
  min: number | null;
  max: number | null;
}

function newReading(): ReadingAccumulator {
  return { samples: 0, sum: 0, min: null, max: null };
}

function addReading(acc: ReadingAccumulator, value: unknown): void {
  if (typeof value !== 'number' || !Number.isFinite(value)) return;
  acc.samples += 1;
  acc.sum += value;
  acc.min = acc.min === null ? value : Math.min(acc.min, value);
  acc.max = acc.max === null ? value : Math.max(acc.max, value);
}

function finishReading(acc: ReadingAccumulator): ClimateReading {
  if (acc.samples === 0) return { min: null, max: null, mean: null, samples: 0 };
  return {
    min: acc.min === null ? null : round(acc.min, 3),
    max: acc.max === null ? null : round(acc.max, 3),
    mean: round(acc.sum / acc.samples, 3),
    samples: acc.samples,
  };
}

interface Accumulator {
  counts: Record<ClimateKind, number>;
  total: number;
  firstTick: number | null;
  lastTick: number | null;
  temperature: ReadingAccumulator;
  precipitation: ReadingAccumulator;
  wind: ReadingAccumulator;
}

function newAccumulator(): Accumulator {
  return {
    counts: emptyCounts(),
    total: 0,
    firstTick: null,
    lastTick: null,
    temperature: newReading(),
    precipitation: newReading(),
    wind: newReading(),
  };
}

function addEvent(acc: Accumulator, event: ClimateHistoryEvent): void {
  if (!isClimateKind(event.kind)) return;
  acc.counts[event.kind] += 1;
  acc.total += 1;
  if (acc.firstTick === null || event.tick < acc.firstTick) acc.firstTick = event.tick;
  if (acc.lastTick === null || event.tick > acc.lastTick) acc.lastTick = event.tick;
  const data = dataObject(event.data);
  addReading(acc.temperature, data.temperature);
  addReading(acc.precipitation, data.precipitation);
  addReading(acc.wind, data.windSpeed);
}

function finishHistory(acc: Accumulator, meta: { world: string; seed: number; tick: number }): ClimateHistory {
  const minutes = acc.firstTick !== null && acc.lastTick !== null ? round(acc.lastTick - acc.firstTick, 3) : 0;
  return {
    format: 'ais-climate-history/1',
    provenance: {
      world: meta.world,
      seed: meta.seed,
      source: 'chronicle',
      kinds: [...CLIMATE_KINDS],
      tick: meta.tick,
      firstTick: acc.firstTick,
      lastTick: acc.lastTick,
      minutes,
    },
    counts: acc.counts,
    total: acc.total,
    metrics: {
      temperatureC: finishReading(acc.temperature),
      precipitationMmH: finishReading(acc.precipitation),
      windMs: finishReading(acc.wind),
    },
  };
}

/** One chronicle row as the climate history carries it: the data parsed, the row's own id kept. */
export function climateEventView(row: EventRow): ClimateHistoryEvent {
  return {
    id: row.id,
    tick: row.tick,
    kind: row.kind as ClimateKind,
    severity: row.severity,
    data: parseData(row.data),
  };
}

/** The export document of an in-memory list of climate events (tests and scripts). */
export function buildClimateHistory(
  events: readonly ClimateHistoryEvent[],
  meta: { world: string; seed: number; tick: number },
): ClimateHistory {
  const acc = newAccumulator();
  for (const event of events) addEvent(acc, event);
  return finishHistory(acc, meta);
}

/**
 * Fold the whole climate record of one world out of its store.
 *
 * The chronicle is never cut: this reads it in pages of `CLIMATE_SCAN_PAGE`
 * rows, newest first, and keeps only the running summary. Memory is a function
 * of the page, never of the age of the world.
 */
export function climateHistoryOfStore(
  store: ClimateEventSource,
  meta: { world: string; seed: number; tick: number },
): ClimateHistory {
  const acc = newAccumulator();
  let before: number | null = null;
  for (;;) {
    const rows = store.pageEventsOfKinds(meta.world, CLIMATE_KINDS, { before, limit: CLIMATE_SCAN_PAGE });
    if (rows.length === 0) break;
    for (const row of rows) addEvent(acc, climateEventView(row));
    before = rows[rows.length - 1].id;
    if (rows.length < CLIMATE_SCAN_PAGE) break;
  }
  return finishHistory(acc, meta);
}
