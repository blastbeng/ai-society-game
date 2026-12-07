// What the ground costs the people standing on it — the S0/S4 unit measured, not
// asserted.
//
//   npx tsx scripts/measure-ground.ts --days 10 --seeds 1234,7
//   npx tsx scripts/measure-ground.ts --days 10 --seeds 1234,7 --take 0
//
// The band is stepped exactly as the server steps it (the runtime, the weather,
// the policy, no LLM client: the gateway is off, which is the world's reference
// run). Nothing here is authored: the script asks the world where its people went
// and what they ate and counts it.
//
// `--take 0` is the *ablation*: it sets `FLORA.TAKE_SHARE` to zero, which is the
// world as it was before this unit — a meadow that never thins. It is the world's
// own parameter, mutated in the process only, so the two runs differ in exactly
// one number and everything else is the same code.
//
// What it prints per seed: the ground the band walked, the store it carried, the
// ground it stripped (`marks`, `eatenTiles`, `meanLoss`), and how far that ground
// was from where each body started (`roamTiles`) — the size of the only thing
// scarcity can change in a band that is already eating.

import {
  BODY, CAMP, FLORA, WORLD, currentCamp, energyFraction, fatCapacity, glycogenCapacity, heldGround, lossAt,
  reserveFraction,
} from '@ais/world';
import { createRuntime, stepRuntime, type WorldRuntime } from '../apps/server/src/sim';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const DAYS = Number(arg('days', '10'));
const SEEDS = arg('seeds', '1234').split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n));
/** How much simulated time one step of this harness covers. */
const STEP_MINUTES = Number(arg('step', '4'));
/**
 * The take of one gathering act, for this run only. It is the world's parameter:
 * the ablation (`--take 0`) is the same world with a ground that never thins.
 */
const TAKE = Number(arg('take', String(FLORA.TAKE_SHARE)));
(FLORA as { TAKE_SHARE: number }).TAKE_SHARE = TAKE;
/**
 * Days the picked ground takes to come back, for this run only. Same argument
 * as the take: it is the world's parameter, and the range a band needs is its
 * daily appetite times this number — the one knob that turns a cost into a
 * famine without touching a line of the mechanism.
 */
const REGROW = Number(arg('regrow', String(FLORA.REGROWTH_DAYS)));
(FLORA as { REGROWTH_DAYS: number }).REGROWTH_DAYS = REGROW;
/**
 * How many mouths this run starts with. `BODY.BAND_SIZE` is the world's own
 * parameter, and raising it is the only way to ask the one question this unit is
 * about: with a ground that never thins, more mouths cost nothing at all (the
 * supply per tile does not fall); with a ground that does, the same place has to
 * feed them from what grows back, and the answer changes with the number.
 */
const BAND = Number(arg('band', '0'));
if (BAND > 0) (BODY as { BAND_SIZE: number }).BAND_SIZE = BAND;


function run(seed: number): void {
  const rt: WorldRuntime = createRuntime({
    id: `ground-${seed}`, name: `ground-${seed}`, seed, owner_id: 'measure',
    tick: 0, speed: 1, paused: 0, sim_state: '{}', created_at: 0, updated_at: 0,
  });
  const started = Date.now();
  /** Where each body was at the previous step: the ground it walked is the sum. */
  const last = new Map<string, { x: number; y: number }>();
  /** Where each body was born into this run: the ground it started from. */
  const home = new Map<string, { x: number; y: number }>();
  for (const body of rt.sim.bodies) home.set(body.id, { x: body.x, y: body.y });
  let walked = 0;
  let energyFractionSum = 0;
  let reserveFractionSum = 0;
  let samples = 0;

  const end = DAYS * WORLD.MINUTES_PER_DAY;
  for (let tick = 0; tick < end; tick += STEP_MINUTES) {
    rt.row.tick = tick;
    stepRuntime(rt);
    for (const body of rt.sim.bodies) {
      if (body.cause) continue;
      const was = last.get(body.id);
      if (was) walked += Math.hypot(body.x - was.x, body.y - was.y);
      last.set(body.id, { x: body.x, y: body.y });
      if (!home.has(body.id)) home.set(body.id, { x: body.x, y: body.y });
      energyFractionSum += energyFraction(body);
      reserveFractionSum += reserveFraction(body);
      samples++;
    }
  }

  const marks = rt.sim.foraged;
  const alive = rt.sim.bodies.filter((b) => !b.cause);
  // How thin the ground the band has touched still is, at the last minute: a
  // take that leaves nothing behind would show up here as a mean of zero. Read
  // through the world's own `lossAt`, because a second copy of the regrowth
  // formula in a measuring script is a second world.
  const loss = marks.map((m) => lossAt(m, rt.row.tick));
  const meanLoss = loss.length ? loss.reduce((a, b) => a + b, 0) / loss.length : 0;
  // How far from where it started each body's meals were: a band on a bottomless
  // meadow eats where it stands, a band on a real one has to go somewhere.
  let roam = 0;
  for (const body of alive) {
    const from = home.get(body.id);
    if (from) roam += Math.hypot(body.x - from.x, body.y - from.y);
  }
  // How far the ground each body calls home has moved from where it was born
  // (session 51): the number that tells a band that has left its range from one
  // that still returns to the same eaten ground every night.
  let homeDrift = 0;
  for (const body of alive) {
    const from = home.get(body.id);
    if (from) homeDrift += Math.hypot(body.homeX - from.x, body.homeY - from.y);
  }
  // The place the band holds (S6): how many grounds it has taken in this run,
  // how far that is from the ground it was born on, and how many of its people
  // are hungry at the last minute. A place that never moves is a band that never
  // ran out of ground — these three numbers are what tells the two apart.
  const held = currentCamp(rt.sim.camps, rt.sim.bodies);
  // The ground the band was born on, not a body's birth spot: the band is not born
  // in one place (the spawn scatters them), the place is.
  const origin = rt.sim.camps[0];
  const holders = held ? rt.sim.bodies.filter((b) => b.campId === held.id && !b.cause) : [];
  const hungryShare = holders.length
    ? Number((holders.filter((b) => energyFraction(b) < CAMP.HUNGRY_RESERVE).length / holders.length).toFixed(2))
    : 0;
  console.log(JSON.stringify({
    seed,
    take: TAKE,
    places: rt.sim.camps.length,
    campMoves: Math.max(0, rt.sim.camps.length - 1),
    campDriftTiles: held && origin ? Number(Math.hypot(held.x - origin.x, held.y - origin.y).toFixed(1)) : 0,
    campHolders: holders.length,
    campHungryShare: hungryShare,
    // How much of the held ground the band has eaten out (0 = untouched, 1 = bare):
    // the number that says whether a place that never moved was rich or lucky.
    campPicked: held ? Number(heldGround(rt.bodyWorld, held.x, held.y).picked.toFixed(2)) : 0,
    regrow: REGROW,
    days: Number((rt.row.tick / WORLD.MINUTES_PER_DAY).toFixed(1)),
    cpuSeconds: Math.round((Date.now() - started) / 1000),
    people: alive.length,
    dead: rt.sim.bodies.length - alive.length,
    tilesWalked: Math.round(walked),
    tilesPerBodyDay: alive.length
      ? Number((walked / alive.length / (rt.row.tick / WORLD.MINUTES_PER_DAY)).toFixed(2))
      : 0,
    meanEnergyFraction: samples ? Number((energyFractionSum / samples).toFixed(3)) : 0,
    meanReserveFraction: samples ? Number((reserveFractionSum / samples).toFixed(3)) : 0,
    meanEnergyKcal: Math.round(energyFractionSum / Math.max(1, samples) * 2000),
    meanFatKcal: Math.round(reserveFractionSum / Math.max(1, samples) * (alive[0] ? fatCapacity(alive[0]) : glycogenCapacity(alive[0]))),
    // Why the dead died: a famine and a wet month that kills travellers are two
    // different worlds, and the count of dead bodies does not say which.
    causes: rt.sim.bodies.reduce<Record<string, number>>((acc, b) => {
      if (b.cause) acc[b.cause] = (acc[b.cause] ?? 0) + 1;
      return acc;
    }, {}),
    marks: marks.length,
    marksPerDay: Number((marks.length / Math.max(1, rt.row.tick / WORLD.MINUTES_PER_DAY)).toFixed(1)),
    meanLoss: Number(meanLoss.toFixed(3)),
    roamTiles: alive.length ? Number((roam / alive.length).toFixed(1)) : 0,
    homeDriftTiles: alive.length ? Number((homeDrift / alive.length).toFixed(1)) : 0,
    forages: alive.reduce((sum, b) => sum + (b.baselines['forage.kcal']?.n ?? 0), 0),
  }));
}

for (const seed of SEEDS) run(seed);
