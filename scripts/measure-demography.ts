// What happens to a band over deep time — measured, not asserted.
//
//   npx tsx scripts/measure-demography.ts --days 3000 --seeds 1234 --sample 200
//
// The band is stepped exactly as the server steps it, the gateway is off (no
// client is passed), and nothing here is authored: the script asks the world who
// is alive and why they are not, and counts it. It writes no file and changes no
// state outside its own process.
//
// What it prints, per sample: how many bodies are alive, how they are spread by
// age and sex, how many births and deaths the window produced and by which
// cause, and — the numbers that explain a falling birth rate — how many women
// are inside a fertile window, how many of those can conceive at all (reserve,
// health, lactation), and how many of those stand near a fertile man. A band
// that stops growing with nobody in a fertile window is a different bug from a
// band that stops growing with everybody inside it and no conception.
//
// The programme's verdict (project_vision.md, §"The real-world programme",
// unit 1) needs the same window to say *who died and how old they were* — an
// infant lost before weaning is a different answer from an elder lost to the
// cold — and it needs the stores read as stress, not only as a mean: how many
// living bodies are below the thirst, hunger and reserve floors while the
// window runs. It also needs the pool a birth can come from at all (a woman of
// adult age, in the fertile years, neither pregnant nor nursing), because a
// band that stays small with a pool of one was drawn that way, and a band that
// stays small with a pool of ten is answering its ground.
//
// It also prints the ground the band holds: where the camp is, how many days it
// has held it, how many grounds the run has used, and the share of the ground
// already picked (`camp`). Growth and carrying capacity are one question — a
// band that grows and never leaves is a band whose ground still feeds it — and
// the eaten share of the ground is only readable beside the headcount.

import { BODY, WORLD, currentCamp, openCamps, ageYearsAt, energyFraction, fertileNow, heldGround, inFertileWindow, reserveFraction, waterFraction, type Body } from '@ais/world';
import { Deliberator } from '../apps/server/src/deliberate';
import { createRuntime, stepRuntime, type WorldRuntime } from '../apps/server/src/sim';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const DAYS = Number(arg('days', '3000'));
const SEEDS = arg('seeds', '1234').split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n));
const STEP_MINUTES = Number(arg('step', '4'));
const SAMPLE_DAYS = Number(arg('sample', '200'));
// `--nopay` removes the claim of a debt (a creditor is then a stranger), so the
// same seed can be read with and without the account's two sides (session 102).
if (process.argv.includes('--nopay')) BODY.SHARE_CREDITOR_BELOW = BODY.SHARE_RECEIVER_BELOW;

interface Window {
  births: number;
  deaths: Map<string, number>;
  /**
   * Why the bodies of this window died, as the death itself reported it: the
   * cause and the stores the body had left. A death of thirst at a water
   * fraction of 0.01 is a body that could not get to the bank; the same death
   * at 0.3 is a body whose water went somewhere else.
   */
  dead: Array<Record<string, unknown>>;
  /** Fat reserve of every body at the last sample, to read its direction. */
  reserve: Map<string, number>;
  /**
   * Who was already pregnant at the last sample, so a new pregnancy is counted
   * once: the stock (`pregnant`) cannot tell a conception from a body that has
   * carried the pregnancy since before the window opened, and the conception
   * itself is the mechanism the verdict is about.
   */
  pregnantIds: Set<string>;
}

/** The age bands a death is reported in: before weaning, before adulthood, after. */
type Band = 'infant' | 'child' | 'adult';

function bandOf(ageYears: number | undefined): Band {
  const age = ageYears ?? 0;
  if (age * 365.25 < BODY.WEAN_DAYS) return 'infant';
  if (age < BODY.ADULT_AGE_YEARS) return 'child';
  return 'adult';
}

/**
 * The window's dead, by cause and by the band they died in — the number the
 * programme's verdict needs. A cause that takes infants is a cause the band
 * cannot outlive; the same count of adults is a band that is merely ageing.
 */
function deathsByCauseAndAge(dead: Array<Record<string, unknown>>): Record<string, { n: number; infant: number; child: number; adult: number; meanAge: number }> {
  const out: Record<string, { n: number; infant: number; child: number; adult: number; meanAge: number }> = {};
  const ages: Record<string, number[]> = {};
  for (const entry of dead) {
    const cause = String(entry.cause ?? 'unknown');
    const age = typeof entry.age === 'number' ? entry.age : 0;
    const cell = (out[cause] ??= { n: 0, infant: 0, child: 0, adult: 0, meanAge: 0 });
    cell.n++;
    cell[bandOf(age)]++;
    (ages[cause] ??= []).push(age);
  }
  for (const cause of Object.keys(out)) out[cause].meanAge = round(mean(ages[cause]), 1);
  return Object.fromEntries(Object.entries(out).sort());
}

function mean(values: number[]): number {
  if (!values.length) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

const round = (v: number, digits = 2): number => Number(v.toFixed(digits));

function sample(bodies: Body[], tick: number, win: Window): Record<string, unknown> {
  const living = bodies.filter((b) => !b.cause);
  const women = living.filter((b) => b.sex === 'female');
  const men = living.filter((b) => b.sex === 'male');
  const pregnant = women.filter((b) => b.pregnant).length;
  const nursing = women.filter((b) => b.nursingUntil != null && tick < b.nursingUntil).length;
  const inWindow = women.filter((b) => inFertileWindow(b, tick));
  const canConceive = inWindow.filter((b) => fertileNow(b, tick));
  // The pool a birth can come from at all: a woman of adult age, inside the
  // fertile years, neither pregnant nor still nursing. A band that stays small
  // with a pool of one is not a band stopped by its ground — it is a band that
  // was drawn with one woman in it, and the two answers call for different work.
  const adultWomen = women.filter((b) => ageYearsAt(b, tick) >= BODY.ADULT_AGE_YEARS).length;
  const fertileWomen = women.filter((b) => {
    const age = ageYearsAt(b, tick);
    if (age < BODY.FERTILE_FROM_YEARS || age > BODY.FERTILE_TO_YEARS) return false;
    if (b.pregnant) return false;
    return !(b.nursingUntil != null && tick < b.nursingUntil);
  }).length;
  // A fertile woman is with a man when a fertile man stands within the mating
  // distance: the only thing the conception pass needs besides her own body.
  const withMan = canConceive.filter((w) => men.some((m) => fertileNow(m, tick) && Math.hypot(m.x - w.x, m.y - w.y) <= BODY.MATING_DISTANCE_TILES));
  const ages = living.map((b) => ageYearsAt(b, tick));
  const reserves = women.map((b) => reserveFraction(b));
  const energies = living.map((b) => energyFraction(b));
  const waters = living.map((b) => waterFraction(b));
  // A conception is a pregnancy that was not there at the previous sample: the
  // stock alone cannot tell it from one carried since before the window.
  const carrying = new Set(women.filter((b) => b.pregnant).map((b) => b.id));
  const conceived = [...carrying].filter((id) => !win.pregnantIds.has(id)).length;
  win.pregnantIds = carrying;
  // Which way the fat reserve of a *body* is moving. A store that can only
  // fall is a store that empties over a life, however well the band eats:
  // this is the number that says whether a body can lay down what it gathers.
  let rising = 0;
  let falling = 0;
  for (const body of living) {
    const was = win.reserve.get(body.id);
    if (was == null) continue;
    const now = reserveFraction(body);
    if (now > was + 1e-4) rising++;
    else if (now < was - 1e-4) falling++;
  }
  win.reserve = new Map(living.map((b) => [b.id, reserveFraction(b)]));
  return {
    day: Math.round(tick / WORLD.MINUTES_PER_DAY),
    alive: living.length,
    women: women.length,
    men: men.length,
    under16: ages.filter((a) => a < BODY.ADULT_AGE_YEARS).length,
    fertileAge: ages.filter((a) => a >= BODY.FERTILE_FROM_YEARS && a <= BODY.FERTILE_TO_YEARS).length,
    over50: ages.filter((a) => a > 50).length,
    oldest: round(Math.max(0, ...ages), 1),
    pregnant,
    nursing,
    inWindow: inWindow.length,
    canConceive: canConceive.length,
    withMan: withMan.length,
    adultWomen,
    fertileWomen,
    conceived,
    meanReserve: round(mean(reserves), 3),
    meanEnergy: round(mean(energies), 3),
    meanWater: round(mean(waters), 3),
    // The stores as stress, not only as a mean: a band can average 0.5 of a
    // store while a third of it stands under the floor that interrupts work.
    thirsty: waters.filter((w) => w < BODY.THIRST_BELOW).length,
    emergencyWater: waters.filter((w) => w < BODY.EMERGENCY_WATER_BELOW).length,
    hungry: energies.filter((e) => e < BODY.HUNGER_BELOW).length,
    thin: reserves.filter((r) => r < BODY.CONCEPTION_MIN_RESERVE).length,
    reserveUp: rising,
    reserveDown: falling,
    births: win.births,
    deaths: Object.fromEntries([...win.deaths.entries()].sort()),
    died: deathsByCauseAndAge(win.dead),
    dead: win.dead.length ? win.dead : undefined,
  };
}

async function run(seed: number): Promise<void> {
  const rt: WorldRuntime = createRuntime({
    id: `demography-${seed}`, name: `demography-${seed}`, seed, owner_id: 'measure',
    tick: 0, speed: 1, paused: 0, sim_state: '{}', created_at: 0, updated_at: 0,
  });
  // `minRealMs: 0`: the world's promise to the gateway ("the same question not
  // more often than 1.2 s") is a promise about *real* time, and a harness that
  // steps a world as fast as the CPU allows would let the machine decide the
  // world — three runs of this seed gave three different mean energies before
  // this. What spaces the questions here is the world's own cadence, in its own
  // minutes, so the same seed gives the same run on any host.
  const deliberator = new Deliberator({ client: null, emit: () => {}, minRealMs: 0 });
  const win: Window = { births: 0, deaths: new Map(), dead: [], reserve: new Map(), pregnantIds: new Set() };
  // A body already carrying a child at t=0 was not conceived in the first
  // window: the stock is the starting band's, not the world's, and counting it
  // would report a conception the run never made.
  win.pregnantIds = new Set(rt.sim.bodies.filter((b) => b.pregnant).map((b) => b.id));
  const rows: Array<Record<string, unknown>> = [];
  const started = Date.now();
  const end = DAYS * WORLD.MINUTES_PER_DAY;
  let nextSample = 0;
  let extinctAt: number | null = null;
  // The window counters are reset at every sample, so the run's own totals are
  // kept apart: a birth in the last window before the run ends would otherwise
  // be counted in no row at all. And `bodies` is not a census of the run — a
  // dead body leaves it at `DECAY.GONE_AT` — so the band's size at the end and
  // the people the run ever had are two different numbers, reported as two.
  const startAlive = rt.sim.bodies.filter((b) => !b.cause).length;
  let bornInRun = 0;
  let diedInRun = 0;
  for (let tick = 0; tick < end; tick += STEP_MINUTES) {
    rt.row.tick = tick;
    const events = stepRuntime(rt);
    for (const e of events) {
      if (e.kind === 'birth') { win.births++; bornInRun++; }
      if (e.kind === 'death') {
        diedInRun++;
        const data = e.data as { cause?: string; ageYears?: number; water?: number; energy?: number };
        const cause = String(data.cause ?? 'unknown');
        win.deaths.set(cause, (win.deaths.get(cause) ?? 0) + 1);
        win.dead.push({ cause, age: data.ageYears, water: data.water, energy: data.energy });
      }
    }
    const pending = deliberator.maybeConvene(rt);
    if (pending) await pending;
    if (tick >= nextSample) {
      const row = sample(rt.sim.bodies, tick, win);
      // The ground the band holds, and how eaten it is: the *carrying* half of
      // the question. A band that grows and never leaves is a band whose ground
      // still feeds it — that is the world being right, and it is only readable
      // if the eaten share of the ground is in the same row as the headcount.
      const camp = currentCamp(rt.sim.camps, rt.sim.bodies);
      row.camp = camp
        ? {
          x: Math.round(camp.x),
          y: Math.round(camp.y),
          heldDays: Math.round((tick - camp.since) / WORLD.MINUTES_PER_DAY),
          grounds: rt.sim.camps.length,
          open: openCamps(rt.sim.camps).length,
          picked: round(heldGround(rt.bodyWorld, camp.x, camp.y).picked, 3),
        }
        : null;
      rows.push(row);
      // Streamed, one line per sample: a long run is watched while it happens
      // and stopped when the curve has already answered the question.
      console.log(JSON.stringify({ seed, ...row }));
      win.births = 0;
      win.deaths = new Map();
      win.dead = [];
      nextSample += SAMPLE_DAYS * WORLD.MINUTES_PER_DAY;
    }
    // A band with nobody alive is a world that has nothing left to say: the run
    // stops at the minute it happened instead of stepping corpses for hours.
    if (extinctAt == null && !rt.sim.bodies.some((b) => !b.cause)) extinctAt = tick;
    if (extinctAt != null) break;
  }
  console.log(JSON.stringify({
    seed,
    days: Number((rt.row.tick / WORLD.MINUTES_PER_DAY).toFixed(1)),
    extinctAtDay: extinctAt == null ? null : Number((extinctAt / WORLD.MINUTES_PER_DAY).toFixed(1)),
    startAlive,
    bornInRun,
    diedInRun,
    bodiesHeld: rt.sim.bodies.length,
    everLived: startAlive + bornInRun,
    cpuSeconds: Math.round((Date.now() - started) / 1000),
    stepMinutes: STEP_MINUTES,
    sampleDays: SAMPLE_DAYS,
    fractions: {
      conceptionMinReserve: BODY.CONCEPTION_MIN_RESERVE,
      weanDays: BODY.WEAN_DAYS,
      gestationDays: BODY.GESTATION_DAYS,
      fertileYears: [BODY.FERTILE_FROM_YEARS, BODY.FERTILE_TO_YEARS],
      // The floors the stress columns are counted against, so a reader of the
      // numbers does not have to open `params.ts` to know what "thirsty" means.
      thirstBelow: BODY.THIRST_BELOW,
      hungerBelow: BODY.HUNGER_BELOW,
      emergencyWaterBelow: BODY.EMERGENCY_WATER_BELOW,
      adultAgeYears: BODY.ADULT_AGE_YEARS,
    },
    rows,
  }, null, 1));
}

(async () => {
  for (const seed of SEEDS) await run(seed);
})();
