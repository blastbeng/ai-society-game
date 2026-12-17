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
// adult age, in the fertile years, neither pregnant nor amenorrhoeic), because a
// band that stays small with a pool of one was drawn that way, and a band that
// stays small with a pool of ten is answering its ground.
//
// It also prints the ground the band holds: where the camp is, how many days it
// has held it, how many grounds the run has used, and the share of the ground
// already picked (`camp`). Growth and carrying capacity are one question — a
// band that grows and never leaves is a band whose ground still feeds it — and
// the eaten share of the ground is only readable beside the headcount.
//
// Since session 127 it asks the world's **own questions**. Until then the band
// was stepped but never deliberated: no model was asked (rightly — the gateway
// is off), but neither was the deterministic mind, so a band with empty hands
// was measured and the heaps and the game units 2–4 built could never appear in
// the number. `Deliberator.turn` is the server's own turn — invention, a name, a
// conversation, a group agreement — and it is asked here once per step, at the
// simulated cadence it already keeps. `--quiet` keeps the old behaviour (a group
// agreement and nothing else), which is the control a session needs: the same
// seed with the same ground, once with the world's questions and once without.
// What the world now carries is printed beside the headcount: the heaps standing
// (`heaps`), the bodies standing in a lee (`lee`), the herds the band took from
// and the kcal that came out of them in the window (`hunts`, `gameKcal`), and
// the heaps finished in it (`built`).
//
// Since session 128 it also prints the two energies a heap is judged on: the
// warmth the standing heaps have really returned (`savedKcal`, kcal) and, per
// window, how many heap trials closed in the lee's favour (`worth`) and how many
// did not (`costly`). A run that raises heaps and closes trials only as `costly`
// is a band spending its hands on windbreaks nobody stands behind; a run with
// heaps, `savedKcal` rising and no `worth` at all is a verdict that is not being
// taken, which is a bug in the mechanism and not in the band.
//
// Since session 129 the run splits `nursing` into two columns, because a nursing
// body is no longer automatically out of the pool: `amenorrhoea` counts the
// lactating bodies whose cycle has not come back (the days or her own store are
// short of it) and `cycleBack` the lactating bodies whose reserve has already
// returned them to fertility. A band that stays small with `cycleBack` at zero
// on every sample is a band whose ground never brought a mother's store back —
// the answer unit 5 needs; the same band with `cycleBack` above zero and no
// conception is a mating or a window question instead.
//
// Since session 130 the row prints the overlap of a pregnancy and a lactation:
// `overlap` counts lactating bodies that conceived again, and `milkMin` is the
// smallest yield any of them can still give her older child (`milkYield`, 1 at
// conception to `LACTATION_PREGNANCY_FLOOR` at term). A run with `overlap` above
// zero and `milkMin` at 1 is a run whose overlap is not being priced.
//
// `--old-cycle` is the control of that claim: the same tree, the same seed and
// the same band with the amenorrhoea put back on the weaning date (every mother
// waits `WEAN_DAYS`), so a run with the body's own cycle and a run with the
// calendar's differ in one mechanism and in nothing else. `--old-milk` is the
// control of session 130: the same tree and seed with the pregnancy/lactation
// overlap at a flat full yield, so the two arms differ in the price of the
// overlap and in nothing else.
//
// Since session 156 the row prints what the band keeps beside itself (S6): how
// many bodies hold a bundle (`store`), the kcal standing in all of them
// (`storeKcal`), the largest single bundle (`storeMax`) and what the air has
// taken so far (`storeSpoiled`). `surplusShares` counts the gifts a surplus
// caused. The control of that claim is `--no-store`: the same tree and seed with
// `STORE.MAX_KCAL` at zero, which is the surplus of every meal destroyed exactly
// as it was before the unit — the two arms differ in one mechanism only.
//
// Since session 157 the row also prints the practice of gathering (S6, issue
// #11, second clause): how many living bodies carry a practised `forage` level
// at all (`skillHolders`), the mean level of the living band (`skillMean`) and
// the highest one (`skillMax`), read through `skillLevel` at the tick so what has
// been forgotten is already discounted. The control of that claim is
// `--no-skill`: the same tree and seed with `SKILL.YIELD_GAIN` at zero, so the
// yield of a practised body is the yield of a novice and the two arms differ in
// one mechanism only.

import { BODY, SKILL, STORE, WORLD, amenorrhoeaOver, currentCamp, openCamps, ageYearsAt, energyFraction, fertileNow, heldGround, inFertileWindow, matterKgOf, milkYield, reserveFraction, skillLevel, waterFraction } from '@ais/world';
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
/**
 * Whether the harness asks the world's own questions.
 *
 * The default is `true`: a measurement of a band that was never asked anything
 * is a measurement of a band with empty hands, and since units 2–4 the world can
 * raise a lee and eat game only if its own turn is asked. `--quiet` keeps the
 * older behaviour — a group agreement, nothing else — so one seed can be read
 * with and without the mind on the same ground.
 */
const MIND = !process.argv.includes('--quiet');
// `--nopay` removes the claim of a debt (a creditor is then a stranger), so the
// same seed can be read with and without the account's two sides (session 102).
if (process.argv.includes('--nopay')) BODY.SHARE_CREDITOR_BELOW = BODY.SHARE_RECEIVER_BELOW;
// `--old-cycle` is the control of session 129: it puts the amenorrhoea back on
// the weaning date — every mother waits `WEAN_DAYS` whatever her store — so the
// same seed, the same band and the same code can be read with the body's own
// cycle and with the calendar's. It is a control arm, never a mode of the game.
const CYCLE_LAW = process.argv.includes('--old-cycle') ? 'fixed' : 'body';
if (CYCLE_LAW === 'fixed') BODY.AMENORRHOEA_MIN_DAYS = BODY.WEAN_DAYS;
// `--old-milk` is the control of session 130: it puts the lactation back at a
// flat full yield, so a pregnancy overlapping a lactation costs the older child
// nothing. The same seed, the same band and the same code can then be read with
// the overlap priced and unpriced. It is a control of the instrument, never a
// mode of the game.
const MILK_LAW = process.argv.includes('--old-milk') ? 'flat' : 'body';
if (MILK_LAW === 'flat') BODY.LACTATION_PREGNANCY_FLOOR = 1;
// `--no-store` is the control of session 156 (issue #11): it switches the bundle
// beside the body off (`STORE.MAX_KCAL = 0`), which is the surplus of every meal
// destroyed exactly as it was before the unit. The same seed and the same band
// can then be read with the surplus kept and with it thrown away, and the two
// arms differ in one mechanism and in nothing else. A control of the instrument,
// never a mode of the game.
const STORE_LAW = process.argv.includes('--no-store') ? 'off' : 'body';
if (STORE_LAW === 'off') STORE.MAX_KCAL = 0;
// `--no-skill` is the control of session 157 (issue #11, second clause): it
// switches the yield of practice off (`SKILL.YIELD_GAIN = 0`), so the same
// ground gives a practised body what it gives a novice. The same seed and the
// same band can then be read with the specialty priced and unpriced, and the two
// arms differ in one mechanism and in nothing else. A control of the instrument,
// never a mode of the game.
const SKILL_LAW = process.argv.includes('--no-skill') ? 'off' : 'body';
if (SKILL_LAW === 'off') SKILL.YIELD_GAIN = 0;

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
  /** Heaps the band finished raising in this window (the `structure` events). */
  built: number;
  /**
   * The trials that closed in this window, split by the ontology's verdict: a
   * heap that gave back at least the fuel its hours cost (`worth`) and one that
   * did not (`costly`). A window with heaps but no verdicts is a window whose
   * windows have not closed yet, and a window with verdicts and no `worth` is a
   * band spending its hands on heaps nobody stood behind (session 128).
   */
  worth: number;
  costly: number;
  /**
   * Herds a body took small game from in this window, and the kcal that left
   * them. A herd taken twice in one window is one entry (the mark keeps the last
   * take), so the kcal is a lower bound on the meat and the count is exact.
   */
  hunts: number;
  gameKcal: number;
  /**
   * Gifts a surplus caused in this window (S6): a `share` event marked `surplus`,
   * a body opening its bundle to somebody failing beside it. It is the count that
   * says whether the bundle is only a pantry or also an exchange, and before this
   * unit it could not be anything but zero, because there was no bundle.
   */
  surplusShares: number;
  /** The herds already counted in this window, so one mark is not two meals. */
  takenHerds: Set<string>;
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

/**
 * Let the questions of one turn settle before the next step, exactly as the
 * server's `setImmediate` lands them between two ticks. With the gateway off
 * every answer is a deterministic fallback that resolves without waiting on
 * anything, so this flushes microtasks and never sleeps.
 */
const flush = (): Promise<void> => new Promise<void>((resolve) => setImmediate(resolve));

function sample(rt: WorldRuntime, tick: number, win: Window): Record<string, unknown> {
  const bodies = rt.sim.bodies;
  const living = bodies.filter((b) => !b.cause);
  const women = living.filter((b) => b.sex === 'female');
  const men = living.filter((b) => b.sex === 'male');
  const pregnant = women.filter((b) => b.pregnant).length;
  const nursing = women.filter((b) => b.nursingUntil != null && tick < b.nursingUntil).length;
  // Lactating is not the same as amenorrhoeic: a nursing body whose own store
  // has recovered ovulates again before the weaning, and that mother is back in
  // the pool. The two are printed apart because they answer different
  // questions: a nursing body still amenorrhoeic is a body whose ground has not
  // yet brought her reserve back, while a body whose cycle has returned is the
  // abundance of the ground turning into a possible birth.
  const amenorrhoea = women.filter((b) => b.nursingUntil != null && tick < b.nursingUntil && !amenorrhoeaOver(b, tick)).length;
  const cycleBack = women.filter((b) => b.nursingUntil != null && tick < b.nursingUntil && amenorrhoeaOver(b, tick)).length;
  // The overlap of a pregnancy and a lactation (session 130): lactating bodies
  // that conceived again, and the smallest yield any of them can still give her
  // older child (`milkYield`). A run with `overlap` above zero and `milkMin` at
  // 1 is a run whose overlap is not being priced — the control `--old-milk`.
  const overlapBodies = women.filter((b) => b.nursingUntil != null && tick < b.nursingUntil && b.pregnant);
  const overlap = overlapBodies.length;
  const milkMin = overlap ? round(Math.min(...overlapBodies.map((b) => milkYield(b, tick))), 3) : 1;
  const inWindow = women.filter((b) => inFertileWindow(b, tick));
  const canConceive = inWindow.filter((b) => fertileNow(b, tick));
  // The pool a birth can come from at all: a woman of adult age, inside the
  // fertile years, neither pregnant nor still amenorrhoeic. A band that stays small
  // with a pool of one is not a band stopped by its ground — it is a band that
  // was drawn with one woman in it, and the two answers call for different work.
  const adultWomen = women.filter((b) => ageYearsAt(b, tick) >= BODY.ADULT_AGE_YEARS).length;
  const fertileWomen = women.filter((b) => {
    const age = ageYearsAt(b, tick);
    if (age < BODY.FERTILE_FROM_YEARS || age > BODY.FERTILE_TO_YEARS) return false;
    if (b.pregnant) return false;
    // The same rule the world conceives by (`fertileNow`): a nursing body is in
    // the pool again once her own amenorrhoea is over, not when a date arrives.
    return amenorrhoeaOver(b, tick);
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
    // Lactating bodies whose cycle has not come back, and lactating bodies whose
    // own store has already brought it back: the two halves of `nursing`.
    amenorrhoea,
    cycleBack,
    // The pregnancy/lactation overlap (session 130), and the least milk any
    // overlapping mother still gives her older child.
    overlap,
    milkMin,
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
    // What the world now *carries*, beside the headcount: the heaps the band
    // raised and finished, the bodies standing in a lee (a heap, a wood or a
    // hillside — the body does not care which), and the small game that left
    // the herds this window. A population that rises while these stay at zero
    // rose for a reason the world did not build.
    heaps: rt.sim.structures.length,
    lee: living.filter((b) => rt.bodyWorld.local(Math.round(b.x), Math.round(b.y)).shelter >= BODY.SHELTER_MIN).length,
    // What the standing heaps have actually returned, in kcal: the other side of
    // the trial, so a reader can see the lee paying for the hours or not.
    savedKcal: Math.round(rt.sim.structures.reduce((sum, s) => sum + s.savedKcal, 0)),
    built: win.built,
    worth: win.worth,
    costly: win.costly,
    hunts: win.hunts,
    gameKcal: Math.round(win.gameKcal),
    // What the band keeps beside itself (S6), and what keeping costs: the bundles
    // standing, the kcal in them, the largest one, what the air has taken so far,
    // and the gifts a surplus caused. A run whose surplus is destroyed has these
    // at zero on every row and a `meanReserve` at 1.000.
    store: living.filter((b) => b.storeKcal >= STORE.MIN_KCAL).length,
    storeKcal: Math.round(living.reduce((sum, b) => sum + Math.max(0, b.storeKcal), 0)),
    storeMax: Math.round(Math.max(0, ...living.map((b) => Math.max(0, b.storeKcal)))),
    storeSpoiled: Math.round(living.reduce((sum, b) => sum + Math.max(0, b.storeSpoiledKcal), 0)),
    surplusShares: win.surplusShares,
    // The practice of gathering (S6, issue #11, second clause): the bodies that
    // have practised it at all, the mean level of the living band and the
    // highest one, after forgetting. A run with `--no-skill` still records the
    // practice but pays nothing for it, so these columns are non-zero there and
    // the difference between the arms is yield alone.
    skillHolders: living.filter((b) => skillLevel(b.skills, 'forage', tick) > 0).length,
    skillMean: round(mean(living.map((b) => skillLevel(b.skills, 'forage', tick))), 3),
    skillMax: round(Math.max(0, ...living.map((b) => skillLevel(b.skills, 'forage', tick))), 3),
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
  const win: Window = {
    births: 0, deaths: new Map(), dead: [], reserve: new Map(), pregnantIds: new Set(),
    built: 0, worth: 0, costly: 0, hunts: 0, gameKcal: 0, surplusShares: 0, takenHerds: new Set(),
  };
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
  // The run's own totals of what it raised and what it took: a window counter is
  // reset at every sample, so the last window before the run ends would otherwise
  // be counted in no row at all (the same reason births have two counters).
  let heapTotal = 0;
  let worthTotal = 0;
  let costlyTotal = 0;
  let huntsTotal = 0;
  let gameKcalTotal = 0;
  let asked = 0;
  for (let tick = 0; tick < end; tick += STEP_MINUTES) {
    rt.row.tick = tick;
    const bandClock = rt.sim.lastBodyTick;
    const events = stepRuntime(rt);
    for (const e of events) {
      if (e.kind === 'birth') { win.births++; bornInRun++; }
      if (e.kind === 'structure') {
        // A `structure` line is either a heap that now stands or the verdict of
        // the trial a standing heap opened (`data.state`). Counting both as
        // builds would report a band that raised twice what it raised.
        const state = (e.data as { state?: string }).state;
        if (state === 'worth-the-hours') { win.worth++; worthTotal++; }
        else if (state === 'not-worth-the-hours') { win.costly++; costlyTotal++; }
        else { win.built++; heapTotal++; }
      }
      if (e.kind === 'share' && (e.data as { surplus?: number }).surplus === 1) win.surplusShares++;
      if (e.kind === 'death') {
        diedInRun++;
        const data = e.data as { cause?: string; ageYears?: number; water?: number; energy?: number };
        const cause = String(data.cause ?? 'unknown');
        win.deaths.set(cause, (win.deaths.get(cause) ?? 0) + 1);
        win.dead.push({ cause, age: data.ageYears, water: data.water, energy: data.energy });
      }
    }
    // The meat that left the herds this step: a mark's `at` is the minute of the
    // take, so a mark stamped inside this step is a herd a body took from. A herd
    // taken twice in one step is one entry (the mark keeps the last handful), so
    // the count is exact and the kcal is a lower bound.
    for (const mark of rt.sim.herds) {
      if (mark.at <= bandClock || mark.at > rt.sim.lastBodyTick) continue;
      const key = `${mark.cx},${mark.cy}`;
      if (win.takenHerds.has(key)) continue;
      win.takenHerds.add(key);
      win.hunts++;
      win.gameKcal += mark.kcal ?? 0;
      huntsTotal++;
      gameKcalTotal += mark.kcal ?? 0;
    }
    if (MIND) {
      // The server's own turn, asked after the tick and never awaited by the
      // world: invention, a name, a conversation, a group agreement. The turn is
      // the same one `apps/server/src/app.ts` asks, and the world is flushed
      // before the next step so a deterministic fallback lands where the server's
      // event loop would land it.
      deliberator.turn(rt, ++asked % 2 === 0);
      await flush();
    } else {
      const pending = deliberator.maybeConvene(rt);
      if (pending) await pending;
    }
    if (tick >= nextSample) {
      const row = sample(rt, tick, win);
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
      win.built = 0;
      win.worth = 0;
      win.costly = 0;
      win.hunts = 0;
      win.gameKcal = 0;
      win.surplusShares = 0;
      win.takenHerds = new Set();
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
    // What the world built while the run watched: the heaps standing at the end,
    // every heap finished, and the herds the band took from. `mind` says whether
    // the world's own questions were asked (`--quiet` is the empty-handed control).
    mind: MIND,
    // Which amenorrhoea the run lived: `body` (session 129, the mother's own
    // store ends it) or `fixed` (`--old-cycle`, the weaning date ends it).
    cycleLaw: CYCLE_LAW,
    // Whether a pregnancy overlapping a lactation is priced (`body`, session
    // 130) or flat (`--old-milk`, the older child still draws a full share).
    milkLaw: MILK_LAW,
    // Whether a body keeps what its meal could not use (`body`, session 156) or
    // the surplus is destroyed (`--no-store`, the pre-unit behaviour).
    storeLaw: STORE_LAW,
    // Whether practice pays (`body`, session 157) or the yield of a practised
    // body is a novice's (`--no-skill`, the pre-unit behaviour).
    skillLaw: SKILL_LAW,
    heapsStanding: rt.sim.structures.length,
    heapsBuilt: heapTotal,
    // The trials the run closed and the warmth the standing heaps returned: the
    // two energies the ontology judges a `create` rule on (session 128).
    leeKcalReturned: Math.round(rt.sim.structures.reduce((sum, s) => sum + s.savedKcal, 0)),
    raiseWorth: worthTotal,
    raiseCostly: costlyTotal,
    // Where the rules that raise matter stand for the bodies alive at the end,
    // one rule counted once however many bodies hold it.
    raiseAdoption: (() => {
      const seen = new Map<string, string>();
      for (const body of rt.sim.bodies) {
        if (body.cause) continue;
        for (const t of body.techniques) {
          if (matterKgOf(t) > 0) seen.set(t.rule.id, t.rule.adoption.state);
        }
      }
      const out = { trial: 0, adopted: 0, rejected: 0 };
      for (const state of seen.values()) out[state as keyof typeof out]++;
      return out;
    })(),
    huntsInRun: huntsTotal,
    gameKcalInRun: Math.round(gameKcalTotal),
    cpuSeconds: Math.round((Date.now() - started) / 1000),
    stepMinutes: STEP_MINUTES,
    sampleDays: SAMPLE_DAYS,
    fractions: {
      conceptionMinReserve: BODY.CONCEPTION_MIN_RESERVE,
      weanDays: BODY.WEAN_DAYS,
      // The two halves of the return of a nursing body's cycle (session 129):
      // the floor of days and the reserve her own store must have reached.
      amenorrhoeaMinDays: BODY.AMENORRHOEA_MIN_DAYS,
      amenorrhoeaReserve: BODY.AMENORRHOEA_RESERVE,
      // What a pregnant mother still gives her older child near term (session
      // 130): the price of an overlap, read by `milkYield`.
      lactationPregnancyFloor: BODY.LACTATION_PREGNANCY_FLOOR,
      gestationDays: BODY.GESTATION_DAYS,
      fertileYears: [BODY.FERTILE_FROM_YEARS, BODY.FERTILE_TO_YEARS],
      // The floors the stress columns are counted against, so a reader of the
      // numbers does not have to open `params.ts` to know what "thirsty" means.
      thirstBelow: BODY.THIRST_BELOW,
      hungerBelow: BODY.HUNGER_BELOW,
      emergencyWaterBelow: BODY.EMERGENCY_WATER_BELOW,
      adultAgeYears: BODY.ADULT_AGE_YEARS,
      // What a body can keep beside itself and what keeping costs (session 156),
      // so the columns of the rows can be read without opening `params.ts`.
      storeMaxKcal: STORE.MAX_KCAL,
      storeSpoilPerDay: STORE.SPOIL_PER_DAY,
      storeGiveAbove: STORE.GIVE_ABOVE,
      // What practice is worth and what it costs to forget (session 157), so the
      // skill columns of the rows are readable without opening `params.ts`.
      skillGainPerAct: SKILL.GAIN_PER_ACT,
      skillForgetHalfDays: SKILL.FORGET_HALF_DAYS,
      skillYieldGain: SKILL.YIELD_GAIN,
      skillPlanThresholdGain: SKILL.PLAN_THRESHOLD_GAIN,
    },
    rows,
  }, null, 1));
}

(async () => {
  for (const seed of SEEDS) await run(seed);
})();
