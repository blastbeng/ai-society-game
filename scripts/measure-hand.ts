// What a meal carried in the hands does to a band — the S4 carrying of session
// 113 measured, not asserted.
//
//   npx tsx scripts/measure-hand.ts --days 30 --seeds 1234,7
//   npx tsx scripts/measure-hand.ts --days 30 --seeds 1234,7 --off
//   npx tsx scripts/measure-hand.ts --days 30 --seeds 1234,7 --noseek
//
// The band is stepped exactly as the server steps it, the gateway is off (no
// client is passed), and nothing here is authored: the script asks the world
// what happened and counts it.
//
// What it prints per seed:
// - `carried`: meals handed over from a body's hands (`fromHand` in the share
//   event) — a debt settled away from the patch the food grew on, which is the
//   whole point of the unit;
// - `carriedKcal`: the kcal that reached a mouth that way;
// - `carriers`: distinct bodies that ever carried a meal for a debt;
// - `peakHandKcal`: the fullest pair of hands the run produced;
// - `handAtEnd`: kcal still carried by the living when the run stops;
// - `debtors` / `totalDebtKcal`: living bodies ending the run owing a meal, and
//   the debt the same run produced, so the carrying can be read against the
//   account it serves;
// - `seekers`: distinct bodies ever seen walking a carried meal to the one it
//   owes (`BODY.HAND_SEEK_TILES`, session 116), the walk the carrying gained;
// - `people` / `deaths` / `meanEnergy` / `minEnergy`: the demography the same
//   run produced, so the mechanism's cost can be read against a run without it
//   (`--off` sets `BODY.HAND_KEEP_FRACTION` to zero, `--noseek` sets
//   `BODY.HAND_SEEK_TILES` to zero, both before the world is seeded).
//
// The gateway is off on purpose: the mechanism must be the bodies' own.

import { BODY, WORLD, energyFraction } from '@ais/world';
import { Deliberator } from '../apps/server/src/deliberate';
import { createRuntime, stepRuntime, type WorldRuntime } from '../apps/server/src/sim';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const flag = (name: string): boolean => process.argv.includes(`--${name}`);

const DAYS = Number(arg('days', '30'));
const SEEDS = arg('seeds', '1234').split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n));
/** How much simulated time one step of this harness covers, in minutes. */
const STEP_MINUTES = Number(arg('step', '4'));
const OFF = flag('off');
/** Whether the walk to the creditor is switched off, to measure it against itself. */
const NOSEEK = flag('noseek');
if (OFF) BODY.HAND_KEEP_FRACTION = 0;
if (NOSEEK) BODY.HAND_SEEK_TILES = 0;

async function run(seed: number): Promise<void> {
  const rt: WorldRuntime = createRuntime({
    id: `measure-hand-${seed}`, name: `measure-hand-${seed}`, seed, owner_id: 'measure',
    tick: 0, speed: 1, paused: 0, sim_state: '{}', created_at: 0, updated_at: 0,
  });
  let carried = 0;
  let carriedKcal = 0;
  let peakHandKcal = 0;
  const carriers = new Set<string>();
  const seekers = new Set<string>();
  const deaths = new Map<string, number>();
  const count = (event: { kind: string; data: Record<string, unknown> }): void => {
    if (event.kind === 'death') {
      const cause = String((event.data as { cause?: string }).cause ?? 'unknown');
      deaths.set(cause, (deaths.get(cause) ?? 0) + 1);
      return;
    }
    if (event.kind !== 'share') return;
    const data = event.data as { bodyId?: string; fromHand?: number; kcal?: number };
    if (!data.fromHand) return;
    carried++;
    carriedKcal += Number(data.kcal ?? 0);
    if (data.bodyId) carriers.add(data.bodyId);
  };
  const sample = (): void => {
    for (const b of rt.sim.bodies) {
      const hand = Math.max(0, b.handKcal);
      if (hand > 0) carriers.add(b.id);
      if (b.action === 'repay') seekers.add(b.id);
      if (hand > peakHandKcal) peakHandKcal = hand;
    }
  };

  const deliberator = new Deliberator({ client: null, emit: count, minRealMs: 0 });

  const started = Date.now();
  const end = DAYS * WORLD.MINUTES_PER_DAY;
  for (let tick = 0; tick < end; tick += STEP_MINUTES) {
    rt.row.tick = tick;
    for (const event of stepRuntime(rt)) count(event);
    sample();
    const pending = deliberator.maybeConvene(rt);
    if (pending) await pending;
  }
  const live = rt.sim.bodies.filter((b) => !b.cause);
  const debtors = live.filter((b) => Object.values(b.bonds).some((bond) => bond.gaveAt != null && bond.debtKcal > 0));
  const totalDebt = live.reduce(
    (sum, b) => sum + Object.values(b.bonds).reduce((t, bond) => t + Math.max(0, bond.debtKcal), 0),
    0,
  );
  const handAtEnd = live.reduce((sum, b) => sum + Math.max(0, b.handKcal), 0);
  const energies = live.map((b) => energyFraction(b));
  const meanEnergy = energies.length ? energies.reduce((s, v) => s + v, 0) / energies.length : 0;
  const minEnergy = energies.length ? Math.min(...energies) : 0;
  console.log(JSON.stringify({
    seed,
    days: Number((rt.row.tick / WORLD.MINUTES_PER_DAY).toFixed(1)),
    cpuSeconds: Math.round((Date.now() - started) / 1000),
    carrying: OFF ? 'off' : 'on',
    seeking: NOSEEK ? 'off' : 'on',
    carried,
    carriedKcal: Math.round(carriedKcal),
    carriers: carriers.size,
    seekers: seekers.size,
    peakHandKcal: Math.round(peakHandKcal),
    handAtEnd: Math.round(handAtEnd),
    debtors: debtors.length,
    totalDebtKcal: Math.round(totalDebt),
    people: live.length,
    deaths: Object.fromEntries([...deaths.entries()].sort()),
    meanEnergy: Number(meanEnergy.toFixed(3)),
    minEnergy: Number(minEnergy.toFixed(3)),
  }));
}

void (async (): Promise<void> => {
  for (const seed of SEEDS) await run(seed);
})();
