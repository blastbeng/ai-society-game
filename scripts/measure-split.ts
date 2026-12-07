// Does a place ever split, and how often — measured, not asserted (session 119).
//
//   npx tsx scripts/measure-split.ts --days 1200 --seeds 1234,7 --sample 100
//
// The band is stepped exactly as the server steps it, the gateway is off (no
// client is passed), and nothing here is authored: every number comes from the
// `camp` events the world itself emits and from the camps it holds. A `taken`
// event now carries how many people moved, how many stayed, and why — `whole`
// (the place moved as one), `spent` (the ground stopped feeding anybody),
// `hunger` (it failed only some mouths, so those went and the rest stayed) or
// `small` (too few would go, so the place moved whole). A `hunger` move with
// people left behind is a split, and a split is what lets a world hold more than
// one place at a time.
//
// It writes no file and changes no state outside its own process.

import { WORLD } from '@ais/world';
import { Deliberator } from '../apps/server/src/deliberate';
import { createRuntime, stepRuntime, type WorldRuntime } from '../apps/server/src/sim';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const DAYS = Number(arg('days', '1200'));
const SEEDS = arg('seeds', '1234').split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n));
const STEP_MINUTES = Number(arg('step', '4'));
const SAMPLE_DAYS = Number(arg('sample', '100'));

interface Run {
  taken: number;
  split: number;
  whole: number;
  spent: number;
  hunger: number;
  small: number;
  maxOpen: number;
  maxPlaces: number;
}

async function run(seed: number): Promise<Run> {
  const rt: WorldRuntime = createRuntime({
    id: `split-${seed}`, name: `split-${seed}`, seed, owner_id: 'measure',
    tick: 0, speed: 1, paused: 0, sim_state: '{}', created_at: 0, updated_at: 0,
  });
  const deliberator = new Deliberator({ client: null, emit: () => {}, minRealMs: 0 });
  const count: Run = { taken: 0, split: 0, whole: 0, spent: 0, hunger: 0, small: 0, maxOpen: 0, maxPlaces: 0 };
  const end = DAYS * WORLD.MINUTES_PER_DAY;
  const started = Date.now();
  for (let tick = 0; tick < end; tick += STEP_MINUTES) {
    rt.row.tick = tick;
    const events = stepRuntime(rt);
    for (const e of events) {
      if (e.kind !== 'camp') continue;
      const d = e.data as Record<string, unknown>;
      if (d.phase === 'taken') {
        count.taken += 1;
        const because = String(d.because ?? 'whole');
        if (because === 'hunger' && d.split === true) count.split += 1;
        if (because === 'spent') count.spent += 1;
        if (because === 'hunger') count.hunger += 1;
        if (because === 'small') count.small += 1;
        if (because === 'whole') count.whole += 1;
        console.log(JSON.stringify({
          seed, day: Math.round(tick / WORLD.MINUTES_PER_DAY), phase: 'taken',
          moved: d.moved, stayed: d.stayed, holders: d.holders, split: d.split, because,
          distance: d.distance,
        }));
      }
    }
    const living = rt.sim.bodies.filter((b) => !b.cause);
    const open = rt.sim.camps.filter((c) => c.until === null);
    if (open.length > count.maxOpen) count.maxOpen = open.length;
    if (rt.sim.camps.length > count.maxPlaces) count.maxPlaces = rt.sim.camps.length;
    if (tick % (WORLD.MINUTES_PER_DAY * SAMPLE_DAYS) === 0) {
      console.log(JSON.stringify({
        seed, day: Math.round(tick / WORLD.MINUTES_PER_DAY), phase: 'sample',
        alive: living.length, grounds: rt.sim.camps.length, open: open.length,
        places: open.map((c) => ({
          holders: living.filter((b) => b.campId === c.id).length,
          heldDays: Math.round((tick - c.since) / WORLD.MINUTES_PER_DAY),
        })),
      }));
    }
    const pending = deliberator.maybeConvene(rt);
    if (pending) await pending;
    if (!living.length) {
      console.log(JSON.stringify({ seed, extinctAtDay: Math.round(tick / WORLD.MINUTES_PER_DAY) }));
      break;
    }
  }
  console.log(JSON.stringify({
    seed, days: Math.round(rt.row.tick / WORLD.MINUTES_PER_DAY),
    alive: rt.sim.bodies.filter((b) => !b.cause).length,
    grounds: rt.sim.camps.length, openNow: rt.sim.camps.filter((c) => c.until === null).length,
    ...count, cpuSeconds: Math.round((Date.now() - started) / 1000),
  }));
  return count;
}

async function main(): Promise<void> {
  const totals: Run = { taken: 0, split: 0, whole: 0, spent: 0, hunger: 0, small: 0, maxOpen: 0, maxPlaces: 0 };
  for (const seed of SEEDS) {
    const r = await run(seed);
    totals.taken += r.taken; totals.split += r.split; totals.whole += r.whole;
    totals.spent += r.spent; totals.hunger += r.hunger; totals.small += r.small;
    totals.maxOpen = Math.max(totals.maxOpen, r.maxOpen);
    totals.maxPlaces = Math.max(totals.maxPlaces, r.maxPlaces);
  }
  console.log(JSON.stringify({ phase: 'totals', seeds: SEEDS, ...totals }));
}

void main();
