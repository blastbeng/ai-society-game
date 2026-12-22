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
//     per simulated day — the whole tick and, through the runtime's measurement
//     hook (`WorldRuntime.onPhase`), the band's own time beside it (D102,
//     session 189) — the band at the end (alive, births, deaths, mean energy,
//     mean water and warmth, core temperature range) and that every arm's state
//     survives a save/reload with the same digest.
//
// Nothing here is authored and nothing is written into the tree: the script
// changes no state outside its own process.

import { createHash } from 'node:crypto';
import { COHORT, WORLD, atWorkHere, currentCamp, energyFraction, foundedCamp, heldGround, isDistantCamp, openCohorts, rehome, warmthFraction, waterFraction } from '@ais/world';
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
 * Distant grounds on the state the run left: the world's life is spread over
 * grounds `COHORT.WATCH_TILES` (120) apart — 240, 420, 600 and 780 tiles east of
 * the current ground — with four living holders on each and two left on the
 * current ground, the way a population that had walked a chain of splits and
 * settled apart would stand. The current place (`currentCamp`, the open place
 * with the most living holders, ties by the smaller id) is one of the far
 * grounds, so the other 14 of 18 living people are cohorts and every arm of
 * the measurement starts from the same world. It is a fixture of the
 * measurement, not something the simulation does: the real trajectory above
 * reports the cohorts the world opened on its own.
 */
function placeFarGrounds(rt: WorldRuntime): { cohortsPeople: number; living: number; camps: number } {
  const watch = currentCamp(rt.sim.camps, rt.sim.bodies);
  const living = rt.sim.bodies.filter((b) => !b.cause);
  if (!watch || living.length < 6) return { cohortsPeople: 0, living: living.length, camps: 0 };
  const siteNear = (x: number, y: number): { x: number; y: number } | null => {
    for (let r = 0; r <= 80; r += 20) {
      for (let dy = -r; dy <= r; dy += 20) {
        for (let dx = -r; dx <= r; dx += 20) {
          if (r > 0 && Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const cx = Math.round(x) + dx;
          const cy = Math.round(y) + dy;
          const ground = heldGround(rt.bodyWorld, cx, cy);
          if (ground.walkable >= 0.6 && ground.water && ground.fed >= 0.15) return { x: cx, y: cy };
        }
      }
    }
    return null;
  };
  const sites: Array<{ x: number; y: number }> = [];
  for (const east of [240, 420, 600, 780]) {
    const site = siteNear(watch.x + east, watch.y);
    if (site) sites.push(site);
  }
  if (!sites.length) return { cohortsPeople: 0, living: living.length, camps: 0 };
  // Where a body stands on a ground: the nearest dry walkable tile to its centre.
  const standOn = (site: { x: number; y: number }, index: number): { x: number; y: number } => {
    for (let r = 0; r <= 3; r += 1) {
      for (let dy = -r; dy <= r; dy += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          const tx = site.x + dx + ((index % 3) - 1);
          const ty = site.y + dy + ((index % 2) ? 1 : -1);
          const local = rt.bodyWorld.local(tx, ty);
          if (local.walkable && !local.water) return { x: tx, y: ty };
        }
      }
    }
    return { x: site.x, y: site.y };
  };
  const stay = living.slice(0, 2);
  const goers = living.slice(2);
  const perSite = Math.max(1, Math.ceil(goers.length / sites.length));
  let moved = 0;
  for (let s = 0; s < sites.length; s += 1) {
    const site = sites[s];
    const camp = foundedCamp(site.x, site.y, rt.row.tick);
    rt.sim.camps.push(camp);
    const group = goers.slice(s * perSite, (s + 1) * perSite);
    group.forEach((body, index) => {
      const at = standOn(site, index);
      body.x = at.x;
      body.y = at.y;
      // A people that had migrated is not half-way through an errand of the
      // old ground: the errands and goals of the run that ended here are spent.
      body.action = 'idle';
      body.engaged = false;
      body.goalX = null;
      body.goalY = null;
      body.actionUntil = rt.row.tick;
      body.lastDecision = rt.row.tick;
      body.lastMoved = rt.row.tick;
      body.stepCarry = 0;
      body.intent = null;
      body.founding = null;
      body.raising = null;
      body.shareOf = null;
      body.mourn = null;
      body.handFor = null;
      rehome([body], camp);
      moved += 1;
    });
  }
  for (const body of stay) {
    body.action = 'idle';
    body.engaged = false;
    body.goalX = null;
    body.goalY = null;
    body.actionUntil = rt.row.tick;
    body.lastDecision = rt.row.tick;
    body.lastMoved = rt.row.tick;
    body.stepCarry = 0;
    body.intent = null;
    body.founding = null;
    body.raising = null;
    body.shareOf = null;
    body.mourn = null;
    body.handFor = null;
  }
  return { cohortsPeople: moved, living: living.length, camps: sites.length };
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
  bandMsPerDay: number;
  nearMsPerDay: number;
  cohortMsPerDay: number;
  alive: number;
  women: number;
  meanEnergy: number;
  meanWater: number;
  meanWarmth: number;
  meanCoreC: number;
  coreMinC: number;
  coreMaxC: number;
  births: number;
  deaths: number;
  deathCauses: string;
  cohortsOpenStart: number;
  shoulderOpenEnd: number;
  farPeople: number;
  digest: string;
  reloadSame: boolean;
}

/** What the living are feeling: energy, water and warmth, read off the body layer. */
function conditionOf(rt: WorldRuntime): { meanEnergy: number; meanWater: number; meanWarmth: number } {
  const living = rt.sim.bodies.filter((b) => !b.cause);
  const mean = (f: (b: (typeof living)[number]) => number): number =>
    round(living.length ? living.reduce((a, c) => a + f(c), 0) / living.length : 0, 3);
  return { meanEnergy: mean(energyFraction), meanWater: mean(waterFraction), meanWarmth: mean(warmthFraction) };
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
      const far = placeFarGrounds(arm);
      const watchNow = currentCamp(arm.sim.camps, arm.sim.bodies);
      const openStart = watchNow
        ? arm.sim.camps.filter((c) => c.until === null && isDistantCamp(c, watchNow)).length
        : 0;
      const from = arm.row.tick;
      const until = from + EXTRA * WORLD.MINUTES_PER_DAY;
      let armBirths = 0;
      let armDeaths = 0;
      let armMs = 0;
      const deathCauses: Record<string, number> = {};
      const deathLog: string[] = [];
      const lowWaterActions: Record<string, number> = {};
      let lowWaterDays = 0;
      let atBankDays = 0;
      let nextSample = from + 240;
      const lowLog: string[] = [];
      // The band's own cost, told from the whole tick (D102): the body layer
      // reports the wall time of its own phases through the measurement hook.
      const phaseMs: Record<string, number> = { band: 0, near: 0, cohort: 0 };
      arm.onPhase = (phase, ms) => { phaseMs[phase] = (phaseMs[phase] ?? 0) + ms; };
      let coreSum = 0;
      let coreN = 0;
      let coreMin = Number.POSITIVE_INFINITY;
      let coreMax = Number.NEGATIVE_INFINITY;
      for (let tick = from; tick < until; tick += STEP_MINUTES) {
        arm.row.tick = tick;
        const t0 = process.hrtime.bigint();
        const events = stepRuntime(arm);
        armMs += msSince(t0);
        for (const event of events) {
          if (event.kind === 'birth') armBirths += 1;
          if (event.kind === 'death') {
            armDeaths += 1;
            const cause = typeof event.data.cause === 'string' ? event.data.cause : 'unknown';
            deathCauses[cause] = (deathCauses[cause] ?? 0) + 1;
            const dead = arm.sim.bodies.find((b) => b.id === event.bodyId);
            if (deathLog.length < 4) {
              deathLog.push(`${cause} age=${event.data.ageYears} water=${event.data.water} energy=${event.data.energy} action=${dead?.action ?? '?'} engaged=${dead?.engaged ?? '?'} at ${event.data.x},${event.data.y}`);
            }
          }
        }
        if (tick >= nextSample) {
          nextSample += 240;
          for (const body of arm.sim.bodies) {
            if (body.cause) continue;
            coreSum += body.coreC;
            coreN += 1;
            if (body.coreC < coreMin) coreMin = body.coreC;
            if (body.coreC > coreMax) coreMax = body.coreC;
            const w = waterFraction(body);
            if (w < 0.25) {
              lowWaterDays += 1;
              lowWaterActions[body.action] = (lowWaterActions[body.action] ?? 0) + 1;
              if (lowLog.length < 4) {
                const path = arm.bodyWorld.waterPath(body.x, body.y);
                lowLog.push(`${body.id} t=${Math.round(tick)} water=${round(w, 2)} action=${body.action} engaged=${body.engaged} at ${round(body.x, 1)},${round(body.y, 1)} goal=${body.goalX},${body.goalY} carry=${round(body.stepCarry, 2)} waterPath=${path ? path.length : 'none'} atWork=${atWorkHere(arm.bodyWorld, 'drink', body.x, body.y)} until=${round(body.actionUntil, 1)} lastMoved=${round(body.lastMoved, 1)} lastDecision=${round(body.lastDecision, 1)} camp=${body.campId} cohort=${openCohorts(arm.sim.cohorts).some((c) => c.campId === body.campId)}`);
              }
            }
            if (atWorkHere(arm.bodyWorld, 'drink', body.x, body.y)) atBankDays += 1;
          }
        }
        await flush();
        if (!arm.sim.bodies.some((b) => !b.cause)) break;
      }
      const band = bandOf(arm, armBirths, armDeaths);
      const condition = conditionOf(arm);
      const causes = Object.entries(deathCauses).sort((a, b) => b[1] - a[1]).map(([c, n]) => `${c}:${n}`).join(',') || '-';
      const meanCoreC = coreN ? round(coreSum / coreN, 2) : 0;
      const coreMinC = Number.isFinite(coreMin) ? round(coreMin, 2) : 0;
      const coreMaxC = Number.isFinite(coreMax) ? round(coreMax, 2) : 0;
      console.log(`[${seed}] arm slice=${slice} extra days ${EXTRA}: ${round(armMs / EXTRA, 2)} ms/day (band ${round((phaseMs.band ?? 0) / EXTRA, 2)}, near ${round((phaseMs.near ?? 0) / EXTRA, 2)}, cohort ${round((phaseMs.cohort ?? 0) / EXTRA, 2)}), alive ${band.alive}, energy ${condition.meanEnergy}, water ${condition.meanWater}, warmth ${condition.meanWarmth}, core ${meanCoreC} (${coreMinC}–${coreMaxC}), deaths ${causes}, cohorts open at end ${openCohorts(arm.sim.cohorts).length}`);
      console.log(`[${seed}]   slice=${slice} sampled low-water body-days ${lowWaterDays} actions ${JSON.stringify(lowWaterActions)}, at-bank body-days ${atBankDays}; first deaths: ${deathLog.join(' | ') || '-'}`);
      console.log(`[${seed}]   slice=${slice} low-water samples: ${lowLog.join(' || ') || '-'}`);
      arms.push({
        sliceMinutes: slice,
        extraDays: EXTRA,
        stepMs: round(armMs, 1),
        msPerDay: round(armMs / EXTRA, 2),
        bandMsPerDay: round((phaseMs.band ?? 0) / EXTRA, 2),
        nearMsPerDay: round((phaseMs.near ?? 0) / EXTRA, 2),
        cohortMsPerDay: round((phaseMs.cohort ?? 0) / EXTRA, 2),
        alive: band.alive,
        women: band.women,
        meanEnergy: condition.meanEnergy,
        meanWater: condition.meanWater,
        meanWarmth: condition.meanWarmth,
        meanCoreC,
        coreMinC,
        coreMaxC,
        births: band.births,
        deaths: band.deaths,
        deathCauses: causes,
        cohortsOpenStart: openStart,
        shoulderOpenEnd: openCohorts(arm.sim.cohorts).length,
        farPeople: far.cohortsPeople,
        digest: stateDigest(arm.row, arm.sim, 0),
        reloadSame: reloadSame(arm),
      });
    }
  } finally {
    COHORT.SLICE_MINUTES = was;
  }
  const seconds = round((Date.now() - started) / 1000, 1);
  console.log(`[${seed}] real trajectory done in ${seconds} s: ${seen.size} cohorts opened, ${open.length} open at the end, ${cohortBodyMinutes} of ${bodyMinutes} body-minutes at the cohort clock`);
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
  console.log(`- then the seed's end state continued ${EXTRA} simulated days once per slice arm (0 = the clock off, the control arm), with the living band spread over grounds 240 to 780 tiles apart so the same cohorts are measured on every arm.`);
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
    console.log(`- **the clock against itself**: from the end state, ${r.arms[0]?.farPeople ?? 0} of the band's living people are placed on grounds 240 to 780 tiles apart (so they are cohorts of the current place) and every arm continues ${EXTRA} simulated days from that same state;`);
    console.log('');
    console.log('| slice (min) | step ms / day | band ms / day | near ms / day | cohort ms / day | alive | women | mean energy | mean water | mean warmth | core mean (min–max °C) | births | deaths | death causes | distant grounds at start | cohorts open at end | reload same | digest |');
    console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
    for (const a of r.arms) {
      console.log(`| ${a.sliceMinutes || 'off'} | ${a.msPerDay} | ${a.bandMsPerDay} | ${a.nearMsPerDay} | ${a.cohortMsPerDay} | ${a.alive} | ${a.women} | ${a.meanEnergy} | ${a.meanWater} | ${a.meanWarmth} | ${a.meanCoreC} (${a.coreMinC}–${a.coreMaxC}) | ${a.births} | ${a.deaths} | ${a.deathCauses} | ${a.cohortsOpenStart} | ${a.shoulderOpenEnd} | ${a.reloadSame} | ${a.digest} |`);
    }
    console.log('');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
