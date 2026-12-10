// What the heaps a band raises are, sampled while it lives — not only at the end.
//
//   npx tsx scripts/measure-heaps.ts --seed 1234 --days 400
//
// Session 143 opened on one number that said a mechanism had degenerated: the
// deployed world held **124 heaps for 17 living bodies, 121 of them under 30 cm**
// — pancakes metres wide, because the height came from the ground the invented
// rule claimed instead of from the heap's own mass. `scripts/measure-save.ts`
// prints the same quantities once, at the end of a run, and a run that ends with
// the band dead says nothing about what it built while it was alive. This harness
// steps the same band the server steps, gateway off, and prints the curve every
// `--every` days: living bodies, whether anything was raised, the **median height**
// of what is standing, the footprints the ideas claimed, and the causes of death.
//
// The observable it exists for: a heap of earth stands on the base its own mass
// and bulk give it, so no heap is a pancake and the rule that asks for a windbreak
// stops firing on ground it has already sheltered. It writes no file and changes
// no state outside its own process.
//
// Session 146 added two numbers to every line, because the unit of that session
// was *when* a band raises a lee and not only whether: the mean `Body.windKcal` of
// the living band (the heat the moving air takes from it, kcal per body-day — the
// burden the proposal is read from) and **the day the first heap stood**. Before
// the proposal was moved onto that measure, seed 7 raised nothing in 40 days while
// paying 97 kcal a body-day for the wind; the number that changed is in `MEASURE.md`.

import { Deliberator } from '../apps/server/src/deliberate';
import { createRuntime, stepRuntime, type WorldRuntime } from '../apps/server/src/sim';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const SEED = Number(arg('seed', '1234'));
const DAYS = Number(arg('days', '400'));
const STEP = Number(arg('step', '4'));
/** How often a line is printed, in simulated days. */
const EVERY_DAYS = Number(arg('every', '5'));

const rt: WorldRuntime = createRuntime({
  id: 'heaps', name: 'heaps', seed: SEED, owner_id: 'heaps', tick: 0,
  speed: STEP / 0.2, paused: 0, sim_state: '{}', created_at: 0, updated_at: 0,
});
rt.row.speed = STEP / 0.2;
const deliberator = new Deliberator({ client: null, minRealMs: 0 });

// A corpse is culled from the band once it has decayed past `DECAY.GONE_AT`, so a
// sample that read `sim.bodies` for deaths would report zero for everyone who died
// more than a few days ago. Births and deaths are therefore counted as they happen,
// over every step, not read off the state at the end.
const bornIds = new Set<string>();
const deadIds = new Set<string>();
const deadByCause = new Map<string, number>();

function observe(): void {
  for (const body of rt.sim.bodies) {
    if (body.bornAt > 0) bornIds.add(body.id);
    if (body.cause && !deadIds.has(body.id)) {
      deadIds.add(body.id);
      deadByCause.set(body.cause, (deadByCause.get(body.cause) ?? 0) + 1);
    }
  }
}

function causes(): string {
  return [...deadByCause.entries()].map(([cause, n]) => `${cause}:${n}`).join(' ') || '-';
}

/**
 * The day the first heap stood, in simulated days — the number a session reads to
 * ask *when* a world began building, not only whether it did.
 */
let firstHeapDay: number | null = null;

function line(step: number): void {
  const living = rt.sim.bodies.filter((body) => !body.cause);
  const alive = living.length;
  if (firstHeapDay === null && rt.sim.structures.length > 0) firstHeapDay = (step * STEP) / 1440;
  // What the moving air is taking from the band, kcal per body-day: the measure a
  // heap is proposed from since session 146 (`Body.windKcal`). It is printed
  // beside the heaps because the two are one fact — a band raises a lee in the
  // wind it pays for, and a band that pays nothing raises nothing.
  const wind = living.length ? living.reduce((sum, body) => sum + body.windKcal, 0) / living.length : 0;
  const heights = rt.sim.structures.map((s) => s.heightM).sort((a, b) => a - b);
  const median = heights.length ? heights[Math.floor(heights.length / 2)] : 0;
  const pancakes = heights.filter((h) => h < 0.3).length;
  const claims = new Map<number, number>();
  for (const s of rt.sim.structures) claims.set(s.spanTiles, (claims.get(s.spanTiles) ?? 0) + 1);
  const claimText = [...claims.entries()].sort((a, b) => a[0] - b[0]).map(([tiles, n]) => `${tiles}×${n}`).join(' ') || '-';
  console.log(
    `day ${(step * STEP / 1440).toFixed(0).padStart(3)} · alive ${String(alive).padStart(2)}`
    + ` · born ${bornIds.size} · heaps ${rt.sim.structures.length} (median ${median.toFixed(2)} m,`
    + ` ${pancakes} under 0.30 m, claims ${claimText}) · wind ${wind.toFixed(0)} kcal/body-day · first heap ${firstHeapDay === null ? '-' : `day ${firstHeapDay.toFixed(0)}`} · skipped ${rt.sim.bandSkipped.toFixed(0)}`
    + ` · deaths ${causes()}`,
  );
}

async function run(): Promise<void> {
  const ticks = Math.round((DAYS * 24 * 60) / STEP);
  const every = Math.max(1, Math.round((EVERY_DAYS * 24 * 60) / STEP));
  observe();
  line(0);
  for (let i = 0; i < ticks; i++) {
    stepRuntime(rt);
    observe();
    deliberator.turn(rt, i % 2 === 0);
    if (i % 2 === 0) await new Promise<void>((resolve) => setImmediate(resolve));
    if (i > 0 && i % every === 0) line(i);
  }
}

void run();
