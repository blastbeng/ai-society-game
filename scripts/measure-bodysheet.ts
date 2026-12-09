// What the live view costs, and what moving a mind's records off it saves.
//
//   npx tsx scripts/measure-bodysheet.ts --seed 1234 --days 200
//
// Session 142 took each body's `techniques` list off the per-second feed and
// put it behind one route, fetched when a sheet is opened. This harness is the
// measurement behind that decision, and the instrument a later session uses to
// check it has not crept back: the same band, stepped as the server steps it
// with the gateway off, and three numbers taken on the same state —
//
//   live   the view a map reads now (`bodiesView`: shape, needs, bonds, counts)
//   sheet  the same band with every mind's records re-attached (the old wire)
//   state  the whole simulated state, for the save budget beside it
//
// plus the wall time of building each. It writes no file and changes no state
// outside its own process.

import { techniqueViews } from '@ais/world';
import { Deliberator } from '../apps/server/src/deliberate';
import { bodiesView, createRuntime, stepRuntime, type WorldRuntime } from '../apps/server/src/sim';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const SEED = Number(arg('seed', '1234'));
const DAYS = Number(arg('days', '200'));
const STEP_MINUTES = Number(arg('step', '4'));
/** How many times each view is built for the timing: one call is noise. */
const REPS = Number(arg('reps', '20'));

const rt: WorldRuntime = createRuntime({
  id: 'bench', name: 'bench', seed: SEED, owner_id: 'bench', tick: 0,
  speed: STEP_MINUTES / 0.2, paused: 0, sim_state: '{}', created_at: 0, updated_at: 0,
});
rt.row.speed = STEP_MINUTES / 0.2;

// The mind is asked exactly as the server asks it, with the gateway off: the
// deterministic answer is what fills a band with records on a quiet host.
const deliberator = new Deliberator({ client: null, minRealMs: 0 });

const ms = (): number => Number(process.hrtime.bigint() / 1_000_000n) / 1000;
const ticks = Math.round(DAYS * 24 * 60 / STEP_MINUTES);

async function run(): Promise<void> {
  for (let i = 0; i < ticks; i++) {
    stepRuntime(rt);
    deliberator.turn(rt, i % 2 === 0);
    // A turn's deterministic answers land between two steps, as on the server.
    if (i % 2 === 0) await new Promise<void>((resolve) => setImmediate(resolve));
  }

  const techniques = rt.sim.bodies.reduce((n, b) => n + b.techniques.length, 0);

  let t0 = process.hrtime.bigint();
  let live: ReturnType<typeof bodiesView> = [];
  for (let i = 0; i < REPS; i++) live = bodiesView(rt);
  const liveMs = Number(process.hrtime.bigint() - t0) / 1e6 / REPS;

  // The half the feed no longer pays: one mind's records, built for every body,
  // every time the view is asked for. Nothing is mutated on the runtime.
  t0 = process.hrtime.bigint();
  let records: unknown[][] = [];
  for (let i = 0; i < REPS; i++) records = rt.sim.bodies.map((b) => techniqueViews(b));
  const recordsMs = Number(process.hrtime.bigint() - t0) / 1e6 / REPS;

  const liveBytes = Buffer.byteLength(JSON.stringify(live));
  const recordsBytes = Buffer.byteLength(JSON.stringify(records));
  const sheetBytes = liveBytes + recordsBytes;
  const stateBytes = Buffer.byteLength(JSON.stringify(rt.sim));

  const kb = (n: number): string => (n / 1024).toFixed(1);
  if (rt.sim.bodies.length === 0) {
    // A band that died out measured nothing: the same seed does this on a long
    // run in this harness, which steps the band and asks its mind but carries no
    // server (no repopulation). Saying so is the honest reading of 0 kB.
    console.log(`seed ${SEED} · ${DAYS} days · the band died out — nothing to measure`);
    return;
  }
  console.log(`seed ${SEED} · ${DAYS} days · ${rt.sim.bodies.length} bodies · ${techniques} records · tick ${rt.row.tick.toFixed(0)}`);
  console.log(`live     ${kb(liveBytes).padStart(9)} kB  ${liveMs.toFixed(2).padStart(6)} ms/call  (what a map reads now)`);
  console.log(`records  ${kb(recordsBytes).padStart(9)} kB  ${recordsMs.toFixed(2).padStart(6)} ms/call  (what the feed used to carry)`);
  console.log(`state    ${kb(stateBytes).padStart(9)} kB  (the whole simulated state, for the save budget)`);
  console.log(`saved    ${kb(recordsBytes).padStart(9)} kB per view  (${((recordsBytes / sheetBytes) * 100).toFixed(1)} % off the feed)`);
}

void run();
