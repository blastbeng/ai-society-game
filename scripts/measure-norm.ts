// What a practice does to a band, and what it costs — the S4 norm measured, not
// asserted.
//
//   npx tsx scripts/measure-norm.ts --days 30 --seeds 1234,7
//
// The band is stepped exactly as the server steps it, the gateway is off (no
// client is passed), and nothing here is authored: the script asks the world
// what happened and counts it.
//
// What it prints per seed:
// - `kept` / `joined`: the agreements whose place became a practice, split by
//   how the body came to take part (in the group, or falling in with an order
//   it saw);
// - `forgotten`: practices the clock took back, and how long they were kept;
// - `holders`: how many living bodies end the run holding at least one practice;
// - `actsOnPractice`: how many stepped minutes a body spent walking to a place
//   its practice named, and the mean distance of those places from the body
//   (a practice is paid for in metres walked — this is the invoice);
// - `people` / `deaths`: the demography the same run produced, so the cost of
//   the mechanism can be compared with the run without it.

import { NORM, WORLD } from '@ais/world';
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
    id: `measure-norm-${seed}`, name: `measure-norm-${seed}`, seed, owner_id: 'measure',
    tick: 0, speed: 1, paused: 0, sim_state: '{}', created_at: 0, updated_at: 0,
  });
  let kept = 0;
  let joined = 0;
  let forgotten = 0;
  let together = 0;
  let letdown = 0;
  let letdownTiles = 0;
  let keptForDays = 0;
  let actsOnPractice = 0;
  let practiceWalkTiles = 0;
  let practiceWalks = 0;
  const byNeed = new Map<string, number>();
  const count = (event: { kind: string; data: Record<string, unknown> }): void => {
    if (event.kind !== 'norm') return;
    const data = event.data as { state?: string; need?: string; keptFor?: number };
    if (data.state === 'joined') {
      joined++;
      byNeed.set(String(data.need), (byNeed.get(String(data.need)) ?? 0) + 1);
      return;
    }
    if (data.state === 'forgotten') {
      forgotten++;
      keptForDays += data.keptFor ?? 0;
      return;
    }
    if (data.state === 'together') {
      together++;
      return;
    }
    if (data.state === 'letdown') {
      letdown++;
      letdownTiles += typeof (event.data as { distance?: number }).distance === 'number'
        ? (event.data as { distance: number }).distance : 0;
      return;
    }
    kept++;
    byNeed.set(String(data.need), (byNeed.get(String(data.need)) ?? 0) + 1);
  };
  // The real-time interval between questions is a promise to the gateway; a
  // harness that steps the world as fast as the CPU allows must not let it
  // decide the world (see `measure-demography.ts`). The world's own cadence, in
  // its own minutes, is what spaces the conventions here.
  const deliberator = new Deliberator({ client: null, emit: count, minRealMs: 0 });

  const started = Date.now();
  const end = DAYS * WORLD.MINUTES_PER_DAY;
  const births = new Map<string, number>();
  for (let tick = 0; tick < end; tick += STEP_MINUTES) {
    rt.row.tick = tick;
    for (const event of stepRuntime(rt)) count(event);
    const pending = deliberator.maybeConvene(rt);
    if (pending) await pending;
    // A body walking to the place its people chose: the goal is the practice and
    // the verb is the practice's own, which is the only way an agreement may
    // change what a body does (it changes *where*, never *what*).
    for (const body of rt.sim.bodies) {
      if (body.cause || !body.practices?.length) continue;
      // Only a *practice* counts — a place taken part in `NORM.REPEATS` times.
      // A first note is a coincidence of the reflex's own choice, and counting
      // it would be counting the body's legs and calling it the band's memory.
      if (!body.practices.some((p) =>
        p.times >= NORM.REPEATS
        && p.action === body.action
        && Math.hypot(p.x - body.goalX, p.y - body.goalY) < 0.75)) continue;
      actsOnPractice += STEP_MINUTES;
      const practice = body.practices.find((p) => p.action === body.action)!;
      practiceWalkTiles += Math.hypot(practice.x - body.x, practice.y - body.y);
      practiceWalks++;
      births.set(body.id, (births.get(body.id) ?? 0) + 1);
    }
  }
  const inside = new Map<string, number>();
  for (const body of rt.sim.bodies) {
    if (body.cause) continue;
    const held = (body.practices ?? []).filter((p) => p.times >= NORM.REPEATS);
    if (held.length) inside.set(body.id, held.length);
  }
  const live = rt.sim.bodies.filter((b) => !b.cause).length;
  console.log(JSON.stringify({
    seed,
    days: Number((rt.row.tick / WORLD.MINUTES_PER_DAY).toFixed(1)),
    cpuSeconds: Math.round((Date.now() - started) / 1000),
    people: live,
    held: kept + joined,
    kept,
    joined,
    forgotten,
    together,
    letdown,
    meanLetdownTiles: letdown ? Number((letdownTiles / letdown).toFixed(2)) : 0,
    meanKeptDays: forgotten ? Number((keptForDays / forgotten).toFixed(1)) : 0,
    holders: inside.size,
    practicesHeld: [...inside.values()].reduce((a, b) => a + b, 0),
    actsOnPractice,
    practiceWalkTiles: practiceWalks ? Number((practiceWalkTiles / practiceWalks).toFixed(2)) : 0,
    byNeed: [...byNeed.entries()].sort((a, b) => b[1] - a[1]),
    journal: rt.sim.journal.length,
    repeats: NORM.REPEATS,
    reachTiles: NORM.REACH_TILES,
    forgetDays: NORM.FORGET_DAYS,
  }));
}

(async () => {
  for (const seed of SEEDS) await run(seed);
})();
