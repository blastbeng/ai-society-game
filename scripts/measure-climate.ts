// Does the world's climate history export the same shape for two different
// seeds, with provenance and comparable numbers? — measured, not asserted
// (session 184, S7 issue #13).
//
//   npx tsx scripts/measure-climate.ts --days 90 --seeds 1234,7
//
// The world is stepped exactly as the server steps it, with the gateway off
// (no client is passed), and every climate event the tick emits is written into
// a throwaway store's chronicle the way the server's `record` writes it. At the
// end the same reader `/api/world/climate` serves — `climateHistoryOfStore` over
// `pageEventsOfKinds` — folds the record into the export document, and the
// script logs per seed: the summary (counts, temperature range, strongest rain
// and wind, provenance, span), the page walk (first page, older page, cursor
// overlap), whether the summary is stable across two reads, and a comparison
// object that checks the two seeds produced the same document schema and the
// same units. Nothing here is authored; it writes no file and changes no state
// outside its own process.

import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WORLD } from '@ais/world';
import { Store } from '../apps/server/src/db';
import { createRuntime, stepRuntime, type WorldRow } from '../apps/server/src/sim';
import {
  CLIMATE_KINDS, climateHistoryOfStore, isClimateKind, type ClimateHistory,
} from '../apps/server/src/climate-history';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const DAYS = Math.max(1, Number(arg('days', '90')));
const SEEDS = arg('seeds', '1234,7').split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n));
const STEP_MINUTES = Math.max(1, Number(arg('step', '4')));
const PAGE_LIMIT = 50;

const round = (value: number, digits: number): number => {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
};

const digestOf = (history: ClimateHistory): string =>
  createHash('sha256').update(JSON.stringify(history)).digest('hex').slice(0, 16);

/** The shape of a JSON value with every key sorted: two runs are comparable when these match. */
function keyShape(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(keyShape);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      out[key] = keyShape((value as Record<string, unknown>)[key]);
    }
    return out;
  }
  return typeof value;
}

interface SeedRun {
  seed: number;
  days: number;
  minutes: number;
  climateEvents: number;
  total: number;
  firstPage: number;
  olderPage: number;
  hasMore: boolean;
  cursorOverlap: number;
  stable: boolean;
  digest: string;
  history: ClimateHistory;
  seconds: number;
}

function runSeed(seed: number): SeedRun {
  const dir = mkdtempSync(join(tmpdir(), 'ais-measure-climate-'));
  const store = new Store(join(dir, 'world.db'), join(dir, 'missing-seed.json'));
  try {
    const worldId = `measure-climate-${seed}`;
    const row: WorldRow = {
      id: worldId, name: 'measure-climate', seed, owner_id: 'measure', tick: 0, speed: 1, paused: 0,
      sim_state: '{}', created_at: 0, updated_at: 0,
    };
    const rt = createRuntime(row);
    const end = DAYS * WORLD.MINUTES_PER_DAY;
    const started = Date.now();
    let climateEvents = 0;
    for (let tick = 0; tick < end; tick += STEP_MINUTES) {
      rt.row.tick = tick;
      for (const event of stepRuntime(rt)) {
        if (!isClimateKind(event.kind)) continue;
        store.insertEvent(worldId, tick, event.kind, event.severity, event.data);
        climateEvents += 1;
      }
    }
    const meta = { world: worldId, seed, tick: end };
    const history = climateHistoryOfStore(store, meta);
    const again = climateHistoryOfStore(store, meta);
    const first = store.pageEventsOfKinds(worldId, CLIMATE_KINDS, { limit: PAGE_LIMIT });
    const last = first[first.length - 1];
    const older = last ? store.pageEventsOfKinds(worldId, CLIMATE_KINDS, { before: last.id, limit: PAGE_LIMIT }) : [];
    const seen = new Set(first.map((e) => e.id));
    const cursorOverlap = older.filter((e) => seen.has(e.id)).length;
    const total = store.countEventsOfKinds(worldId, CLIMATE_KINDS);
    const hasMore = last ? store.countEventsOfKindsOlder(worldId, CLIMATE_KINDS, last.id) > 0 : false;
    const seconds = round((Date.now() - started) / 1000, 1);
    return {
      seed,
      days: DAYS,
      minutes: end,
      climateEvents,
      total,
      firstPage: first.length,
      olderPage: older.length,
      hasMore,
      cursorOverlap,
      stable: digestOf(history) === digestOf(again) && history.total === total,
      digest: digestOf(history),
      history,
      seconds,
    };
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

const runs = SEEDS.map(runSeed);
for (const run of runs) {
  console.log(JSON.stringify({
    phase: 'seed',
    seed: run.seed,
    days: run.days,
    minutes: run.minutes,
    climateEvents: run.climateEvents,
    total: run.total,
    firstPage: run.firstPage,
    olderPage: run.olderPage,
    hasMore: run.hasMore,
    cursorOverlap: run.cursorOverlap,
    stable: run.stable,
    digest: run.digest,
    seconds: run.seconds,
    provenance: run.history.provenance,
    counts: run.history.counts,
    metrics: run.history.metrics,
  }));
}

if (runs.length >= 2) {
  const [a, b] = runs;
  const shapeA = JSON.stringify(keyShape(a.history));
  const shapeB = JSON.stringify(keyShape(b.history));
  const schemaMatch = shapeA === shapeB;
  const comparable = schemaMatch && a.stable && b.stable
    && a.cursorOverlap === 0 && b.cursorOverlap === 0
    && a.history.total > 0 && b.history.total > 0;
  console.log(JSON.stringify({
    phase: 'comparison',
    seeds: [a.seed, b.seed],
    schemaMatch,
    comparable,
    totals: { [a.seed]: a.history.total, [b.seed]: b.history.total },
    counts: { [a.seed]: a.history.counts, [b.seed]: b.history.counts },
    metrics: { [a.seed]: a.history.metrics, [b.seed]: b.history.metrics },
    digests: { [a.seed]: a.digest, [b.seed]: b.digest },
    cursorOverlap: { [a.seed]: a.cursorOverlap, [b.seed]: b.cursorOverlap },
    stable: { [a.seed]: a.stable, [b.seed]: b.stable },
  }));
}
