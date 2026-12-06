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
// thing an agreement can change in a body that is already failing. It also
// counts the **second form** a decision takes when no model answers: how often
// the group followed a body it had been following (`ledDecisions`, `leadersFollowed`,
// session 111's `lead.ts`) instead of voting, and how many bodies are followed
// at the end of the run (`followedNow`).

import { COLLECTIVE, LEADER, WORLD, standingOf } from '@ais/world';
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
  // A decision that travelled: how often, to how many, and how far from the
  // group it was taken in (hops is one hand per step, see `carry.ts`).
  let tells = 0;
  let reached = 0;
  let maxHops = 0;
  const carriers = new Set<string>();
  const carriedNeed = new Map<string, number>();
  // Leadership (S4, `lead.ts`): decisions a group took by following one of its
  // own, and the bodies it followed — the second form a decision can take, grown
  // by the hands that fell in, never written.
  let led = 0;
  let ledFollowsTotal = 0;
  const leaders = new Set<string>();
  // What the world says happened, counted once per event. A convened decision is
  // emitted by the deliberator (outside the tick); an order that travelled is
  // emitted by the body layer (inside it) and comes back from `stepRuntime`.
  const count = (event: { kind: string; data: Record<string, unknown> }): void => {
    if (event.kind !== 'collective') return;
    const data = event.data as {
      state?: string; size?: number; diverged?: number; need?: string;
      to?: string[]; by?: string; hops?: number; ledBy?: string | null; ledFollows?: number;
    };
    if (data.state === 'carried') {
      tells++;
      reached += data.to?.length ?? 0;
      maxHops = Math.max(maxHops, data.hops ?? 0);
      if (data.by) carriers.add(data.by);
      carriedNeed.set(String(data.need), (carriedNeed.get(String(data.need)) ?? 0) + 1);
      return;
    }
    decisions++;
    minds += data.size ?? 0;
    diverged += data.diverged ?? 0;
    byNeed.set(String(data.need), (byNeed.get(String(data.need)) ?? 0) + 1);
    if (data.ledBy) {
      led++;
      ledFollowsTotal += data.ledFollows ?? 0;
      leaders.add(data.ledBy);
    }
  };
  // Real time must not decide a run that steps the world as fast as the CPU
  // allows: the conventions are spaced by the world's own cadence, in minutes.
  const deliberator = new Deliberator({ client: null, emit: count, minRealMs: 0 });

  const started = Date.now();
  const end = DAYS * WORLD.MINUTES_PER_DAY;
  for (let tick = 0; tick < end; tick += STEP_MINUTES) {
    rt.row.tick = tick;
    for (const event of stepRuntime(rt)) count(event);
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
    // The second form a decision takes: how many were one body's answer carried
    // by the rest, how many distinct bodies were followed, how much standing the
    // leads had, and how many living bodies are followed at the end of the run.
    ledDecisions: led,
    // Two honest denominators: of *all* agreements, and of the ones the group was
    // actually divided about. A cohesive band has nothing to lead and correctly
    // decides by majority; a divided one is where a followership shows.
    ledShare: status.convened ? Number((led / status.convened).toFixed(3)) : 0,
    ledOfDivided: decisions ? Number((led / decisions).toFixed(3)) : 0,
    leadersFollowed: leaders.size,
    meanLedFollows: led ? Number((ledFollowsTotal / led).toFixed(2)) : 0,
    followedNow: rt.sim.bodies.filter((b) => !b.cause && standingOf(b, rt.row.tick) >= LEADER.MIN_FOLLOWS).length,
    leadFollowsNeeded: LEADER.MIN_FOLLOWS,
    // The whole distribution, so the threshold and any margin can be chosen from
    // the numbers instead of by taste.
    standings: rt.sim.bodies.filter((b) => !b.cause).map((b) => standingOf(b, rt.row.tick)).sort((a, b) => b - a),
    byNeed: [...byNeed.entries()].sort((a, b) => b[1] - a[1]),
    carried: {
      tells,
      bodiesReached: reached,
      carriers: carriers.size,
      maxHops,
      byNeed: [...carriedNeed.entries()].sort((a, b) => b[1] - a[1]),
      reachTiles: COLLECTIVE.CARRY_REACH_TILES,
      hopsAllowed: COLLECTIVE.CARRY_HOPS,
    },
    journal: rt.sim.journal.length,
    cadenceMinutes: COLLECTIVE.CADENCE_MINUTES,
    reachTiles: COLLECTIVE.REACH_TILES,
  }));
}

(async () => {
  for (const seed of SEEDS) await run(seed);
})();
