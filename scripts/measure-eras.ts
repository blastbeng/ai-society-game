// Does the world produce its own eras from its own history — generations that
// open an era and labels made of counts alone — and does the same record fold
// to the same document on two different seeds? Measured, not asserted
// (session 185, S7 issue #13).
//
//   npx tsx scripts/measure-eras.ts --days 400 --seeds 1234,7
//
// The world is stepped exactly as the server steps it, with the gateway off (no
// client is passed, the deliberator's deterministic reflexes answer), and every
// era-kind event the tick or the deliberator emits (birth, death, technique,
// camp, people) is written into a throwaway store's chronicle the way the
// server's `record` writes it. At the end the same reader `/api/world/eras`
// serves — `eraHistoryOfStore` over `pageEventsOfKinds` — folds the record into
// the export document, and the script logs per seed: how many eras the record
// produced, the deepest generation, every era's label, the totals and the
// provenance, whether two reads of the same store return the same document, and
// a comparison object that checks the two seeds produced the same document
// schema. Nothing here is authored; it writes no file and changes no state
// outside its own process.

import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WORLD } from '@ais/world';
import { Store } from '../apps/server/src/db';
import { Deliberator } from '../apps/server/src/deliberate';
import { createRuntime, stepRuntime, type SimEvent, type WorldRow } from '../apps/server/src/sim';
import { eraHistoryOfStore, isEraKind, type EraHistory } from '../apps/server/src/era-history';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const DAYS = Math.max(1, Number(arg('days', '400')));
const SEEDS = arg('seeds', '1234,7').split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n));
const STEP_MINUTES = Math.max(1, Number(arg('step', '4')));

const round = (value: number, digits: number): number => {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
};

const digestOf = (history: EraHistory): string =>
  createHash('sha256').update(JSON.stringify(history)).digest('hex').slice(0, 16);

const flush = (): Promise<void> => new Promise<void>((resolve) => setImmediate(resolve));

/** The shape of a JSON value with every key sorted: two runs compare when these match. */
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

/**
 * The schema of an era document, independent of how many eras a seed happened
 * to live: the document with `eras` reduced to one representative era (or null).
 */
function eraShape(history: EraHistory): unknown {
  return keyShape({
    ...history,
    eras: history.eras.length ? history.eras[0] : null,
  });
}

interface SeedRun {
  seed: number;
  days: number;
  minutes: number;
  eraEvents: number;
  extinctAtDay: number | null;
  stable: boolean;
  digest: string;
  history: EraHistory;
  seconds: number;
}

async function runSeed(seed: number): Promise<SeedRun> {
  const dir = mkdtempSync(join(tmpdir(), 'ais-measure-eras-'));
  const store = new Store(join(dir, 'world.db'), join(dir, 'missing-seed.json'));
  try {
    const worldId = `measure-eras-${seed}`;
    const row: WorldRow = {
      id: worldId, name: 'measure-eras', seed, owner_id: 'measure', tick: 0, speed: 1, paused: 0,
      sim_state: '{}', created_at: 0, updated_at: 0,
    };
    const rt = createRuntime(row);
    const end = DAYS * WORLD.MINUTES_PER_DAY;
    const started = Date.now();
    let eraEvents = 0;
    const record = (event: SimEvent, tick: number): void => {
      if (!isEraKind(event.kind)) return;
      store.insertEvent(worldId, tick, event.kind, event.severity, event.data);
      eraEvents += 1;
    };
    const deliberator = new Deliberator({
      client: null,
      emit: (event, at) => record(event, at.row.tick),
      minRealMs: 0,
    });
    let asked = 0;
    let extinctAtDay: number | null = null;
    for (let tick = 0; tick < end; tick += STEP_MINUTES) {
      rt.row.tick = tick;
      for (const event of stepRuntime(rt)) record(event, tick);
      deliberator.turn(rt, ++asked % 2 === 0);
      await flush();
      if (!rt.sim.bodies.some((b) => !b.cause)) {
        extinctAtDay = Math.round(tick / WORLD.MINUTES_PER_DAY);
        break;
      }
    }
    const meta = { world: worldId, seed, tick: rt.row.tick };
    const history = eraHistoryOfStore(store, meta);
    const again = eraHistoryOfStore(store, meta);
    const seconds = round((Date.now() - started) / 1000, 1);
    return {
      seed,
      days: DAYS,
      minutes: end,
      eraEvents,
      extinctAtDay,
      stable: digestOf(history) === digestOf(again) && JSON.stringify(history) === JSON.stringify(again),
      digest: digestOf(history),
      history,
      seconds,
    };
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

async function main(): Promise<void> {
  const runs: SeedRun[] = [];
  for (const seed of SEEDS) runs.push(await runSeed(seed));
  for (const run of runs) {
    const current = run.history.eras[run.history.eras.length - 1] ?? null;
    console.log(JSON.stringify({
      phase: 'seed',
      seed: run.seed,
      days: run.days,
      minutes: run.minutes,
      extinctAtDay: run.extinctAtDay,
      eraEvents: run.eraEvents,
      eraCount: run.history.eras.length,
      deepestGeneration: run.history.deepestGeneration,
      current: current ? { index: current.index, generation: current.label.generation, open: current.open, minutes: current.minutes, label: current.label } : null,
      eras: run.history.eras.map((e) => ({ index: e.index, since: e.since, until: e.until, open: e.open, minutes: e.minutes, label: e.label })),
      totals: run.history.totals,
      provenance: run.history.provenance,
      stable: run.stable,
      digest: run.digest,
      seconds: run.seconds,
    }));
  }
  if (runs.length >= 2) {
    const [a, b] = runs;
    const schemaMatch = JSON.stringify(eraShape(a.history)) === JSON.stringify(eraShape(b.history));
    const comparable = schemaMatch && a.stable && b.stable && a.history.eras.length > 0 && b.history.eras.length > 0;
    console.log(JSON.stringify({
      phase: 'comparison',
      seeds: [a.seed, b.seed],
      schemaMatch,
      comparable,
      eraCount: { [a.seed]: a.history.eras.length, [b.seed]: b.history.eras.length },
      deepestGeneration: { [a.seed]: a.history.deepestGeneration, [b.seed]: b.history.deepestGeneration },
      totals: { [a.seed]: a.history.totals, [b.seed]: b.history.totals },
      current: {
        [a.seed]: a.history.eras[a.history.eras.length - 1]?.label ?? null,
        [b.seed]: b.history.eras[b.history.eras.length - 1]?.label ?? null,
      },
      digests: { [a.seed]: a.digest, [b.seed]: b.digest },
      stable: { [a.seed]: a.stable, [b.seed]: b.stable },
    }));
  }
}

void main();
