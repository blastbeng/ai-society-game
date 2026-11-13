// What a group decides together, and how far the agreement moves the people in
// it — the S4 unit measured, not asserted.
//
//   npx tsx scripts/measure-collective.ts --days 30 --seeds 1234,7
//
// The band is stepped exactly as the server steps it, the gateway is off (no
// client is passed, so the group agrees on what most of its own bodies were
// about to do, which is production whenever no model answers), and nothing here
// is authored: the script asks the world what happened and counts it.
//
// What it prints per seed: how many times a group formed, how many minds each
// decision bound, how many of those minds were about to do something else
// (`diverged`), and how far the place the group agreed on was from where each
// member's own legs would have taken it (`movedTiles`) — the size of the only
// thing an agreement can change in a body that is already failing.

import { COLLECTIVE, WORLD } from '@ais/world';
import { Deliberator } from '../apps/server/src/deliberate';
import { createRuntime, stepRuntime, type WorldRuntime } from '../apps/server/src/sim';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const DAYS = Number(arg('days', '30'));
const SEEDS = arg('seeds', '1234').split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n));
/** How much simulated time one step of this harness covers. */
const STEP_MINUTES = Number(arg('step', '4'));

async function run(seed: number): Promise<void> {
  const rt: WorldRuntime = createRuntime({
    id: `measure-${seed}`, name: `measure-${seed}`, seed, owner_id: 'measure',
    tick: 0, speed: 1, paused: 0, sim_state: '{}', created_at: 0, updated_at: 0,
  });
  let decisions = 0;
  let minds = 0;
  let diverged = 0;
  let movedTiles = 0;
  let moved = 0;
  const byNeed = new Map<string, number>();
  const deliberator = new Deliberator({
    client: null,
    // The same door the server gives the decision: the chronicle sees it.
    emit: (event) => {
      if (event.kind !== 'collective') return;
      const data = event.data as { size?: number; diverged?: number; need?: string };
      decisions++;
      minds += data.size ?? 0;
      diverged += data.diverged ?? 0;
      byNeed.set(String(data.need), (byNeed.get(String(data.need)) ?? 0) + 1);
    },
  });

  const started = Date.now();
  const end = DAYS * WORLD.MINUTES_PER_DAY;
  for (let tick = 0; tick < end; tick += STEP_MINUTES) {
    rt.row.tick = tick;
    stepRuntime(rt);
    // The same order the ticker uses: the world steps, then the will is asked
    // outside it. `maybeConvene` carries its own cadence.
    const pending = deliberator.maybeConvene(rt);
    if (pending) await pending;
    for (const body of rt.sim.bodies) {
      if (!body.intent || (body.intent.sharedBy ?? 0) < COLLECTIVE.MIN_MEMBERS) continue;
      if (body.intent.x == null || body.intent.y == null) continue;
      const d = Math.hypot(body.intent.x - body.x, body.intent.y - body.y);
      movedTiles += d;
      moved++;
    }
  }
  const status = deliberator.status(rt.sim.journal.length);
  console.log(JSON.stringify({
    seed,
    days: Number((rt.row.tick / WORLD.MINUTES_PER_DAY).toFixed(1)),
    cpuSeconds: Math.round((Date.now() - started) / 1000),
    people: rt.sim.bodies.filter((b) => !b.cause).length,
    groups: status.convened,
    chronicleDecisions: decisions,
    mindsBound: minds,
    meanMinds: decisions ? Number((minds / decisions).toFixed(2)) : 0,
    diverged,
    divergenceRate: minds ? Number((diverged / minds).toFixed(3)) : 0,
    meanWalkTiles: moved ? Number((movedTiles / moved).toFixed(2)) : 0,
    byNeed: [...byNeed.entries()].sort((a, b) => b[1] - a[1]),
    journal: rt.sim.journal.length,
    cadenceMinutes: COLLECTIVE.CADENCE_MINUTES,
    reachTiles: COLLECTIVE.REACH_TILES,
  }));
}

(async () => {
  for (const seed of SEEDS) await run(seed);
})();
