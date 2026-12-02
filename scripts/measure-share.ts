// What a share of a meal does to a band, and what it costs — the S4 exchange
// measured, not asserted.
//
//   npx tsx scripts/measure-share.ts --days 30 --seeds 1234,7
//   npx tsx scripts/measure-share.ts --days 30 --seeds 1234,7 --off
//
// The band is stepped exactly as the server steps it, the gateway is off (no
// client is passed), and nothing here is authored: the script asks the world
// what happened and counts it.
//
// What it prints per seed:
// - `shares`: meals a body gave part of to another, and the kcal that moved;
// - `givers` / `fed`: how many bodies handed a share on, and how many ate one;
// - `pairs`: distinct (giver, eater) pairs, so a band feeding one person all day
//   is not mistaken for a band that shares;
// - `debtors`: living bodies ending the run owing a meal to somebody — the
//   `debtKcal` on their own bond, which is not milk and not heat;
// - `creditors`: living bodies somebody still owes a meal to, read off the
//   other bodies' bonds (an account has two sides);
// - `repaid` / `repaidKcal`: meals that cancelled a debt the giver carried, and
//   the kcal of debt that left the world that way (session 102);
// - `people` / `deaths` / `meanEnergy`: the demography the same run produced, so
//   the mechanism's cost can be read against the run without it (`--off` sets
//   `BODY.SHARE_FRACTION` to zero before the world is seeded).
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
if (OFF) BODY.SHARE_FRACTION = 0;
// `--nopay` keeps the share and the gift but removes the claim of a debt: a
// creditor is then a stranger, and the same seed shows what the account alone
// added (session 102).
if (flag('nopay')) BODY.SHARE_CREDITOR_BELOW = BODY.SHARE_RECEIVER_BELOW;

async function run(seed: number): Promise<void> {
  const rt: WorldRuntime = createRuntime({
    id: `measure-share-${seed}`, name: `measure-share-${seed}`, seed, owner_id: 'measure',
    tick: 0, speed: 1, paused: 0, sim_state: '{}', created_at: 0, updated_at: 0,
  });
  let shares = 0;
  let kcal = 0;
  let repaidEvents = 0;
  let repaidKcal = 0;
  const givers = new Set<string>();
  const fed = new Set<string>();
  const pairs = new Set<string>();
  const deaths = new Map<string, number>();
  const count = (event: { kind: string; data: Record<string, unknown> }): void => {
    if (event.kind === 'death') {
      const cause = String((event.data as { cause?: string }).cause ?? 'unknown');
      deaths.set(cause, (deaths.get(cause) ?? 0) + 1);
      return;
    }
    if (event.kind !== 'share') return;
    const data = event.data as { bodyId?: string; otherId?: string; kcal?: number };
    shares++;
    kcal += Number(data.kcal ?? 0);
    if (data.bodyId) givers.add(data.bodyId);
    if (data.otherId) fed.add(data.otherId);
    pairs.add(`${data.bodyId}>${data.otherId}`);
    const repaid = Number((data as { repaid?: number }).repaid ?? 0);
    if (repaid > 0) {
      repaidEvents++;
      repaidKcal += repaid;
    }
  };
  const deliberator = new Deliberator({ client: null, emit: count, minRealMs: 0 });

  const started = Date.now();
  const end = DAYS * WORLD.MINUTES_PER_DAY;
  for (let tick = 0; tick < end; tick += STEP_MINUTES) {
    rt.row.tick = tick;
    for (const event of stepRuntime(rt)) count(event);
    const pending = deliberator.maybeConvene(rt);
    if (pending) await pending;
  }
  const live = rt.sim.bodies.filter((b) => !b.cause);
  // As in session 100: a debt that came from a share (`gaveAt`), not milk.
  const debtors = live.filter((b) => Object.values(b.bonds).some((bond) => bond.gaveAt != null && bond.debtKcal > 0));
  const creditors = new Set<string>();
  for (const b of live) {
    for (const bond of Object.values(b.bonds)) {
      if (bond.debtKcal > 0) creditors.add(bond.id);
    }
  }
  const totalDebt = live.reduce(
    (sum, b) => sum + Object.values(b.bonds).reduce((t, bond) => t + Math.max(0, bond.debtKcal), 0),
    0,
  );
  const energies = live.map((b) => energyFraction(b));
  const meanEnergy = energies.length
    ? energies.reduce((s, v) => s + v, 0) / energies.length
    : 0;
  // Who the mechanism reached: a share is offered only to a body under
  // `SHARE_RECEIVER_BELOW`, so the number that matters is how far the emptiest
  // store is from the band's mean, not how many lines the chronicle got.
  const minEnergy = energies.length ? Math.min(...energies) : 0;
  const spread = energies.length
    ? Math.sqrt(energies.reduce((s, v) => s + (v - meanEnergy) ** 2, 0) / energies.length)
    : 0;
  console.log(JSON.stringify({
    seed,
    days: Number((rt.row.tick / WORLD.MINUTES_PER_DAY).toFixed(1)),
    cpuSeconds: Math.round((Date.now() - started) / 1000),
    sharing: OFF ? 'off' : 'on',
    shares,
    kcal: Math.round(kcal),
    givers: givers.size,
    fed: fed.size,
    pairs: pairs.size,
    debtors: debtors.length,
    creditors: creditors.size,
    totalDebtKcal: Math.round(totalDebt),
    repaid: repaidEvents,
    repaidKcal: Math.round(repaidKcal),
    people: live.length,
    deaths: Object.fromEntries([...deaths.entries()].sort()),
    meanEnergy: Number(meanEnergy.toFixed(3)),
    minEnergy: Number(minEnergy.toFixed(3)),
    spread: Number(spread.toFixed(3)),
    hungryAtEnd: live.filter((b) => energyFraction(b) < BODY.HUNGER_BELOW).length,
    kcalPerBodyDay: Number((kcal / Math.max(1, live.length) / DAYS).toFixed(2)),
  }));
}

void (async (): Promise<void> => {
  for (const seed of SEEDS) await run(seed);
})();
