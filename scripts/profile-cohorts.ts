// TEMPORARY diagnostic (session 187) — removed before the session closes.
// Where does the cohort clock spend its time? Steps a small world with the
// band spread over distant grounds under NODE_OPTIONS=--cpu-prof and prints
// the top self-time functions of the surviving profile.
import { COHORT, WORLD, currentCamp, foundedCamp, heldGround, openCohorts, rehome } from '@ais/world';
import { createRuntime, prepareSave, stepRuntime, type WorldRow, type WorldRuntime } from '../apps/server/src/sim';

function row(seed: number): WorldRow {
  return { id: 'prof', name: 'prof', seed, owner_id: 'u', tick: 0, speed: 1, paused: 0, sim_state: '{}', created_at: 0, updated_at: 0 };
}

function craft(rt: WorldRuntime): void {
  const watch = currentCamp(rt.sim.camps, rt.sim.bodies);
  if (!watch) return;
  let site: { x: number; y: number } | null = null;
  for (let dx = 240; dx <= 420 && !site; dx += 20) {
    for (let dy = -80; dy <= 80 && !site; dy += 20) {
      const g = heldGround(rt.bodyWorld, Math.round(watch.x) + dx, Math.round(watch.y) + dy);
      if (g.walkable >= 0.6 && g.water && g.fed >= 0.15) site = { x: Math.round(watch.x) + dx, y: Math.round(watch.y) + dy };
    }
  }
  if (!site) return;
  const camp = foundedCamp(site.x, site.y, rt.row.tick);
  rt.sim.camps.push(camp);
  const living = rt.sim.bodies.filter((b) => !b.cause);
  const goers = living.slice(2);
  goers.forEach((body) => {
    body.x = site!.x; body.y = site!.y;
    body.action = 'idle'; body.engaged = false; body.goalX = null; body.goalY = null;
    body.actionUntil = rt.row.tick; body.lastDecision = rt.row.tick; body.lastMoved = rt.row.tick;
    body.stepCarry = 0; body.intent = null; body.founding = null; body.raising = null;
    rehome([body], camp);
  });
}

function run(label: string, slice: number, withFar: boolean): void {
  const rt = createRuntime(row(1234));
  for (let tick = 0; tick < 2 * WORLD.MINUTES_PER_DAY; tick += 4) { rt.row.tick = tick; stepRuntime(rt); }
  COHORT.SLICE_MINUTES = slice;
  if (withFar) craft(rt);
  const t0 = process.hrtime.bigint();
  const from = rt.row.tick;
  for (let tick = from; tick < from + 2 * WORLD.MINUTES_PER_DAY; tick += 4) { rt.row.tick = tick; stepRuntime(rt); }
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  console.log(`${label}: ${(ms / 2).toFixed(1)} ms/day, cohorts open ${openCohorts(rt.sim.cohorts).length}, bodies ${rt.sim.bodies.length}`);
}

const mode = process.argv.includes('--far') ? 'far' : 'near';
run(`cohort slice ${COHORT.SLICE_MINUTES} (${mode})`, COHORT.SLICE_MINUTES, mode === 'far');
void prepareSave;
