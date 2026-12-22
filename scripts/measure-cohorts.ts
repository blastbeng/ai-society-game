// What the cohort clock costs and what it changes (S7, issue #13).
//
//   npx tsx scripts/measure-cohorts.ts --days 400 --seeds 1234,7 --extra 45 --slices 0,10,20,40
//
// The world is stepped exactly as the server steps it, with the gateway off
// (no client is passed, the deliberator's deterministic reflexes answer). Two
// measurements, in one run:
//
//   * the real trajectory, per seed, for `--days` simulated days: how many
//     cohorts opened and stayed open, how many body-minutes were lived at the
//     cohort clock instead of full frequency, the step time per simulated day
//     and the band at the end of the run;
//   * the clock against itself, from the state that run left behind: the same
//     state is stepped `--extra` more simulated days once per `--slices` value
//     (0 disables the cohort clock — the control arm), measuring the step time
//     per simulated day, the band at the end (alive, births, deaths, mean
//     energy) and that every arm's state survives a save/reload with the same
//     digest.
//
// Nothing here is authored and nothing is written into the tree: the script
// changes no state outside its own process.

import { createHash } from 'node:crypto';
import { COHORT, WORLD, currentCamp, energyFraction, foundedCamp, heldGround, isDistantCamp, openCohorts, rehome } from '@ais/world';
import { Deliberator } from '../apps/server/src/deliberate';
import {
  createRuntime, prepareSave, stateDigest, stepRuntime, type SimEvent, type WorldRow,
  type WorldRuntime,
} from '../apps/server/src/sim';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const DAYS = Math.max(1, Number(arg('days', '400')));
const EXTRA = Math.max(1, Number(arg('extra', '45')));
const SEEDS = arg('seeds', '1234,7').split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n));
const STEP_MINUTES = Math.max(1, Number(arg('step', '4')));
const SLICES = arg('slices', '0,10,20,40')
  .split(',')
  .map((s) => Number(s.trim()))
  .filter((n) => Number.isFinite(n) && n >= 0);

const round = (value: number, digits = 3): number => {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
};

const digestOf = (value: unknown): string =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);

const flush = (): Promise<void> => new Promise<void>((resolve) => setImmediate(resolve));
const msSince = (t0: bigint): number => Number(process.hrtime.bigint() - t0) / 1e6;

function row(seed: number): WorldRow {
  return {
    id: `measure-cohorts-${seed}`, name: 'measure-cohorts', seed, owner_id: 'measure', tick: 0, speed: 1, paused: 0,
    sim_state: '{}', created_at: 0, updated_at: 0,
  };
}

/** Living bodies whose own place is the ground of an open cohort. */
function inCohortNow(rt: WorldRuntime): { people: number; living: number } {
  const camps = new Set(openCohorts(rt.sim.cohorts).map((c) => c.campId));
  let people = 0;
  let living = 0;
  for (const body of rt.sim.bodies) {
    if (body.cause) continue;
    living += 1;
    if (body.campId && camps.has(body.campId)) people += 1;
  }
  return { people, living };
}

/**
 * A distant ground on the state the run left: half of the current ground's
 * living holders are placed on a ground 240 tiles away, the distance a people
 * that had walked a chain of splits and stayed out of the current place's
 * neighbourhood would hold. The current ground keeps the majority, so the far
 * ground is the cohort and every arm starts from the same state. This is a
 * measurement fixture (it stands exactly as such a people would stand), not
 * something the simulation does: the real trajectory above reports the cohorts
 * the world opened on its own.
 */
function placeFarGround(rt: WorldRuntime): { campId: string | null; people: number; farX: number; farY: number } {
  const watch = currentCamp(rt.sim.camps, rt.sim.bodies);
  if (!watch) return { campId: null, people: 0, farX: 0, farY: 0 };
  // A ground a band would keep: dry, walkable, fed, water in reach — looked
  // for beyond `COHORT.WATCH_TILES` so the far people are truly distant.
  let site: { x: number; y: number } | null = null;
  for (let dx = 240; dx <= 400 && !site; dx += 20) {
    for (let dy = -80; dy <= 80 && !site; dy += 20) {
      const x = Math.round(watch.x) + dx;
      const y = Math.round(watch.y) + dy;
      const ground = heldGround(rt.bodyWorld, x, y);
      if (ground.walkable >= 0.6 && ground.water && ground.fed >= 0.15) site = { x, y };
    }
  }
  if (!site) return { campId: null, people: 0, farX: 0, farY: 0 };
  const far = foundedCamp(site.x, site.y, rt.row.tick);
  rt.sim.camps.push(far);
  const holders = rt.sim.bodies.filter((b) => !b.cause && b.campId === watch.id);
  const movers = holders.filter((_body, index) => index % 2 === 0);
  for (const body of movers) {
    body.x = far.x + (body.x - watch.x);
    body.y = far.y + (body.y - watch.y);
  }
  rehome(movers, far);
  return { campId: far.id, people: movers.length, farX: far.x, farY: far.y };
}

/** The band's condition at a minute: alive, women, mean energy, births and deaths seen. */
function bandOf(rt: WorldRuntime, births: number, deaths: number): Record<string, number> {
  const living = rt.sim.bodies.filter((b) => !b.cause);
  const fractions = living.map((b) => energyFraction(b));
  return {
    alive: living.length,
    women: living.filter((b) => b.sex === 'female').length,
    meanEnergy: round(fractions.length ? fractions.reduce((a, c) => a + c, 0) / fractions.length : 0, 3),
    births,
    deaths,
  };
}

interface ArmResult {
  sliceMinutes: number;
  extraDays: number;
  stepMs: number;
  msPerDay: number;
  alive: number;
  women: number;
  meanEnergy: number;
  births: number;
  deaths: number;
  cohortsOpenStart: number;
  shoulderOpenEnd: number;
  farPeople: number;
  digest: string;
  reloadSame: boolean;
}

/** A check of the state against itself: a save read back is the same world and the same digest. */
function reloadSame(rt: WorldRuntime): boolean {
  const digest = stateDigest(rt.row, rt.sim, 0);
  const restored = createRuntime(prepareSave(rt));
  return JSON.stringify(restored.sim.cohorts) === JSON.stringify(rt.sim.cohorts)
    && stateDigest(restored.row, restored.sim, 0) === digest;
}

interface SeedResult {
  seed: number;
  days: number;
  stepMs: number;
  msPerDay: number;
  alive: number;
  women: number;
  meanEnergy: number;
  births: number;
  deaths: number;
  cohortsOpened: number;
  maxOpenCohorts: number;
  openAtEnd: number;
  cohortBodyMinutes: number;
  bodyMinutes: number;
  cohortShare: number;
  maxCohortPeople: number;
  movedCamps: number;
  digest: string;
  arms: ArmResult[];
  seconds: number;
}

async function runSeed(seed: number): Promise<SeedResult> {
  const rt = createRuntime(row(seed));
  const started = Date.now();
  const end = DAYS * WORLD.MINUTES_PER_DAY;
  const record = (_event: SimEvent, _at: number): void => { /* the chronicle is not this measurement */ };
  const deliberator = new Deliberator({ client: null, emit: (event, at) => record(event, at.row.tick), minRealMs: 0 });
  let asked = 0;
  let births = 0;
  let deaths = 0;
  let stepMs = 0;
  let cohortBodyMinutes = 0;
  let bodyMinutes = 0;
  let maxOpenCohorts = 0;
  let maxCohortPeople = 0;
  const seen = new Set<string>();
  for (let tick = 0; tick < end; tick += STEP_MINUTES) {
    rt.row.tick = tick;
    const t0 = process.hrtime.bigint();
    const events = stepRuntime(rt);
    stepMs += msSince(t0);
    for (const event of events) {
      if (event.kind === 'birth') births += 1;
      if (event.kind === 'death') deaths += 1;
    }
    // The world's own questions: the deliberator's deterministic reflexes answer
    // with the gateway off, exactly as the peoples/eras measurements stepped it.
    deliberator.turn(rt, ++asked % 2 === 0);
    await flush();
    const open = openCohorts(rt.sim.cohorts);
    for (const cohort of open) seen.add(cohort.id);
    if (open.length > maxOpenCohorts) maxOpenCohorts = open.length;
    const now = inCohortNow(rt);
    if (now.people > maxCohortPeople) maxCohortPeople = now.people;
    cohortBodyMinutes += now.people * STEP_MINUTES;
    bodyMinutes += now.living * STEP_MINUTES;
    if (!rt.sim.bodies.some((b) => !b.cause)) break;
  }
  const finalBand = bandOf(rt, births, deaths);
  const digest = stateDigest(rt.row, rt.sim, 0);
  const open = openCohorts(rt.sim.cohorts);
  const watch = currentCamp(rt.sim.camps, rt.sim.bodies);
  const movedCamps = watch
    ? rt.sim.camps.filter((c) => c.until === null && c.id !== watch.id && isDistantCamp(c, watch)).length
    : 0;
  // The clock against itself: the same state, one arm per slice value.
  const savedJson = JSON.stringify(prepareSave(rt));
  const arms: ArmResult[] = [];
  const was = COHORT.SLICE_MINUTES;
  try {
    for (const slice of SLICES) {
      COHORT.SLICE_MINUTES = slice;
      const armRow = JSON.parse(savedJson) as WorldRow;
      armRow.id = `measure-cohorts-${seed}-s${slice}`;
      const arm = createRuntime(armRow);
      const far = placeFarGround(arm);
      const watchNow = currentCamp(arm.sim.camps, arm.sim.bodies);
      const openStart = watchNow
        ? arm.sim.camps.filter((c) => c.until === null && isDistantCamp(c, watchNow)).length
        : 0;
      const from = arm.row.tick;
      const until = from + EXTRA * WORLD.MINUTES_PER_DAY;
      let armBirths = 0;
      let armDeaths = 0;
      let armMs = 0;
      for (let tick = from; tick < until; tick += STEP_MINUTES) {
        arm.row.tick = tick;
        const t0 = process.hrtime.bigint();
        const events = stepRuntime(arm);
        armMs += msSince(t0);
        for (const event of events) {
          if (event.kind === 'birth') armBirths += 1;
          if (event.kind === 'death') armDeaths += 1;
        }
        await flush();
        if (!arm.sim.bodies.some((b) => !b.cause)) break;
      }
      const band = bandOf(arm, armBirths, armDeaths);
      console.log(`[${seed}] arm slice=${slice} extra days ${EXTRA}: ${round(armMs / EXTRA, 2)} ms/day, alive ${band.alive}, cohorts open at end ${openCohorts(arm.sim.cohorts).length}`);
      arms.push({
        sliceMinutes: slice,
        extraDays: EXTRA,
        stepMs: round(armMs, 1),
        msPerDay: round(armMs / EXTRA, 2),
        alive: band.alive,
        women: band.women,
        meanEnergy: band.meanEnergy,
        births: band.births,
        deaths: band.deaths,
        cohortsOpenStart: openStart,
        shoulderOpenEnd: openCohorts(arm.sim.cohorts).length,
        farPeople: far.people,
        digest: stateDigest(arm.row, arm.sim, 0),
        reloadSame: reloadSame(arm),
      });
    }
  } finally {
    COHORT.SLICE_MINUTES = was;
  }
  const seconds = round((Date.now() - started) / 1000, 1);
  console.log(`[${seed}] real trajectory done in ${seconds} s: ${seen.size} cohorts opened, ${openAtEnd} open at the end, ${cohortBodyMinutes} of ${bodyMinutes} body-minutes at the cohort clock`);
  for (const a of arms) {
    console.log(`[${seed}] arm slice=${a.sliceMinutes} done: ${a.msPerDay} ms/day, alive ${a.alive}, births ${a.births}, deaths ${a.deaths}, reload same ${a.reloadSame}`);
  }
  return {
    seed,
    days: DAYS,
    stepMs: round(stepMs, 1),
    msPerDay: round(stepMs / DAYS, 2),
    alive: finalBand.alive,
    women: finalBand.women,
    meanEnergy: finalBand.meanEnergy,
    births,
    deaths,
    cohortsOpened: seen.size,
    maxOpenCohorts,
    openAtEnd: open.length,
    cohortBodyMinutes: round(cohortBodyMinutes, 1),
    bodyMinutes: round(bodyMinutes, 1),
    cohortShare: round(bodyMinutes > 0 ? cohortBodyMinutes / bodyMinutes : 0, 4),
    maxCohortPeople,
    movedCamps,
    digest: digestOf([digest, rt.row.tick]),
    arms,
    seconds,
  };
}

async function main(): Promise<void> {
  const results: SeedResult[] = [];
  for (const seed of SEEDS) results.push(await runSeed(seed));

  console.log('## Session 187 — the cohort clock (S7, issue #13)');
  console.log('');
  console.log(`- world stepped as the server steps it, gateway off, step ${STEP_MINUTES} simulated minutes, ${DAYS} simulated days per seed;`);
  console.log(`- cohort clock \`COHORT.SLICE_MINUTES\` = ${COHORT.SLICE_MINUTES}, watch radius \`COHORT.WATCH_TILES\` = ${COHORT.WATCH_TILES};`);
  console.log(`- then the seed's end state continued ${EXTRA} simulated days once per slice arm (0 = the clock off, the control arm), with half of its current ground's living holders placed on a ground 240 tiles away so the same cohort is measured on every arm.`);
  console.log('');
  for (const r of results) {
    console.log(`### Seed ${r.seed}`);
    console.log('');
    console.log(`- **the real trajectory** (${r.seconds} s wall, ${r.stepMs} ms in \`stepRuntime\`, ${r.msPerDay} ms per simulated day):`);
    console.log(`  - cohorts: **${r.cohortsOpened} opened**, ${r.maxOpenCohorts} open at once at most, **${r.openAtEnd} open at the end**, at most ${r.maxCohortPeople} living people in a cohort (distant grounds ${r.movedCamps} at the end);`);
    console.log(`  - how the world was lived: **${r.cohortBodyMinutes} of ${r.bodyMinutes} body-minutes at the cohort clock (${round(r.cohortShare * 100, 2)} %)**;`);
    console.log(`  - band at the end: **${r.alive} alive** (${r.women} women), ${r.births} births, ${r.deaths} deaths, mean energy ${r.meanEnergy};`);
    console.log(`  - digest ${r.digest} (state folded with the tick).`);
    console.log('');
    console.log(`- **the clock against itself**: from the end state, ${r.arms[0]?.farPeople ?? 0} of the current ground's living holders are placed on a ground 240 tiles away (the current ground keeps the majority) and every arm continues ${EXTRA} simulated days from that same state;`);
    console.log('');
    console.log('| slice (min) | step ms / day | alive | women | mean energy | births | deaths | distant grounds at start | cohorts open at end | reload same | digest |');
    console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
    for (const a of r.arms) {
      console.log(`| ${a.sliceMinutes || 'off'} | ${a.msPerDay} | ${a.alive} | ${a.women} | ${a.meanEnergy} | ${a.births} | ${a.deaths} | ${a.cohortsOpenStart} | ${a.shoulderOpenEnd} | ${a.reloadSame} | ${a.digest} |`);
    }
    console.log('');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
