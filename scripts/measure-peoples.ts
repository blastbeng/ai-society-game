// Are the world's groups distinguishable by lexicon and by what they do — and
// does the same state fold to the same `ais-peoples/1` document on two
// different seeds? Measured, not asserted (session 186, S7 issue #13).
//
//   npx tsx scripts/measure-peoples.ts --days 400 --seeds 1234,7
//
// The world is stepped exactly as the server steps it, with the gateway off (no
// client is passed, the deliberator's deterministic reflexes answer), and every
// era-kind event the tick or the deliberator emits (birth, death, technique,
// camp, people) is written into a throwaway store's chronicle the way the
// server's `record` writes it — the same harness `measure-eras.ts` runs, so the
// two measurements read the same trajectories. At the end the same reader
// `/api/world/peoples` serves — `buildPeoplesDocument` over the live state —
// folds each seed's groups into one document, and the script logs: how many
// groups are open, what each holds (words, ideas, practices, places, raised),
// every pair's comparison, how many groups differ from every other in both
// coordinates, whether two reads of the same state return the same document,
// and a comparison object that checks the two seeds produced the same schema.
// Nothing here is authored; it writes no file into the tree and changes no
// state outside its own process.

import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WORLD } from '@ais/world';
import { Store } from '../apps/server/src/db';
import { Deliberator } from '../apps/server/src/deliberate';
import { createRuntime, stepRuntime, type SimEvent, type WorldRow } from '../apps/server/src/sim';
import { isEraKind } from '../apps/server/src/era-history';
import { buildPeoplesDocument, type PeoplesDocument } from '../apps/server/src/peoples';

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

const digestOf = (doc: PeoplesDocument): string =>
  createHash('sha256').update(JSON.stringify(doc)).digest('hex').slice(0, 16);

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
 * The schema of a peoples document, independent of how many groups a seed
 * happened to live: one representative group and one representative pair, with
 * their own lists reduced to one representative entry each (or null).
 */
function peoplesShape(doc: PeoplesDocument): unknown {
  const p = doc.peoples[0] ?? null;
  return keyShape({
    ...doc,
    peoples: p
      ? {
        ...p,
        words: p.words[0] ?? null,
        ideas: p.ideas[0] ?? null,
        practices: p.practices[0] ?? null,
        places: p.places[0] ?? null,
        making: p.making[0] ?? null,
      }
      : null,
    pairs: doc.pairs[0] ?? null,
  });
}

interface SeedRun {
  seed: number;
  days: number;
  minutes: number;
  extinctAtDay: number | null;
  stable: boolean;
  digest: string;
  document: PeoplesDocument;
  seconds: number;
}

async function runSeed(seed: number): Promise<SeedRun> {
  const dir = mkdtempSync(join(tmpdir(), 'ais-measure-peoples-'));
  const store = new Store(join(dir, 'world.db'), join(dir, 'missing-seed.json'));
  try {
    const worldId = `measure-peoples-${seed}`;
    const row: WorldRow = {
      id: worldId, name: 'measure-peoples', seed, owner_id: 'measure', tick: 0, speed: 1, paused: 0,
      sim_state: '{}', created_at: 0, updated_at: 0,
    };
    const rt = createRuntime(row);
    const end = DAYS * WORLD.MINUTES_PER_DAY;
    const started = Date.now();
    const record = (event: SimEvent, tick: number): void => {
      if (!isEraKind(event.kind)) return;
      store.insertEvent(worldId, tick, event.kind, event.severity, event.data);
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
    const document = buildPeoplesDocument({
      bodies: rt.sim.bodies,
      peoples: rt.sim.peoples,
      settlements: rt.sim.settlements,
      structures: rt.sim.structures,
    }, meta);
    const again = buildPeoplesDocument({
      bodies: rt.sim.bodies,
      peoples: rt.sim.peoples,
      settlements: rt.sim.settlements,
      structures: rt.sim.structures,
    }, meta);
    const seconds = round((Date.now() - started) / 1000, 1);
    return {
      seed,
      days: DAYS,
      minutes: end,
      extinctAtDay,
      stable: digestOf(document) === digestOf(again) && JSON.stringify(document) === JSON.stringify(again),
      digest: digestOf(document),
      document,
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
    const doc = run.document;
    console.log(JSON.stringify({
      phase: 'seed',
      seed: run.seed,
      days: run.days,
      minutes: run.minutes,
      extinctAtDay: run.extinctAtDay,
      openPeoples: doc.openPeoples,
      distinguishable: doc.distinguishable,
      gate: { distinctPeoples: doc.distinguishable, met: doc.distinguishable >= 3 },
      peoples: doc.peoples,
      pairs: doc.pairs,
      provenance: doc.provenance,
      stable: run.stable,
      digest: run.digest,
      seconds: run.seconds,
    }));
  }
  if (runs.length >= 2) {
    const [a, b] = runs;
    const schemaMatch = JSON.stringify(peoplesShape(a.document)) === JSON.stringify(peoplesShape(b.document));
    const comparable = schemaMatch && a.stable && b.stable && a.document.openPeoples > 0 && b.document.openPeoples > 0;
    console.log(JSON.stringify({
      phase: 'comparison',
      seeds: [a.seed, b.seed],
      schemaMatch,
      comparable,
      openPeoples: { [a.seed]: a.document.openPeoples, [b.seed]: b.document.openPeoples },
      distinguishable: { [a.seed]: a.document.distinguishable, [b.seed]: b.document.distinguishable },
      peoples: {
        [a.seed]: a.document.peoples.map((p) => ({
          id: p.id, called: p.called, holders: p.holders, words: p.words.length, ideas: p.ideas.length,
          practices: p.practices.length, places: p.places.length, raised: p.making.reduce((n, m) => n + m.count, 0),
        })),
        [b.seed]: b.document.peoples.map((p) => ({
          id: p.id, called: p.called, holders: p.holders, words: p.words.length, ideas: p.ideas.length,
          practices: p.practices.length, places: p.places.length, raised: p.making.reduce((n, m) => n + m.count, 0),
        })),
      },
      digests: { [a.seed]: a.digest, [b.seed]: b.digest },
      stable: { [a.seed]: a.stable, [b.seed]: b.stable },
    }));
  }
}

void main();
