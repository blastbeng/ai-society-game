// TEMPORARY diagnostic (session 187) — removed before the session closes.
// Times the BodyWorld methods called while a distant cohort is lived at the
// cohort clock, so the cost of the coarse slice is attributed to a function.
import { COHORT, WORLD, currentCamp, foundedCamp, heldGround, openCohorts, rehome } from '@ais/world';
import { createRuntime, stepRuntime, type WorldRow, type WorldRuntime } from '../apps/server/src/sim';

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
  if (!site) { console.log('no site'); return; }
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

function instrument(rt: WorldRuntime): Record<string, { calls: number; ms: number }> {
  const stats: Record<string, { calls: number; ms: number }> = {};
  const world = rt.bodyWorld as unknown as Record<string, unknown>;
  for (const name of ['route', 'local', 'waterWithin', 'trainIfDue', 'setRoute', 'tile', 'groundHere', 'heldGround', 'catchableHere', 'predatorHere', 'threatHere', 'takeFrom', 'heatHere']) {
    const orig = world[name];
    if (typeof orig !== 'function') continue;
    stats[name] = { calls: 0, ms: 0 };
    world[name] = function patched(this: unknown, ...args: unknown[]): unknown {
      const t0 = process.hrtime.bigint();
      const out = (orig as (...a: unknown[]) => unknown).apply(this, args);
      const st = stats[name];
      st.calls += 1;
      st.ms += Number(process.hrtime.bigint() - t0) / 1e6;
      return out;
    };
  }
  return stats;
}

function run(slice: number): void {
  const rt = createRuntime(row(1234));
  COHORT.SLICE_MINUTES = 0;
  for (let tick = 0; tick < 5 * WORLD.MINUTES_PER_DAY; tick += 4) { rt.row.tick = tick; stepRuntime(rt); }
  craft(rt);
  COHORT.SLICE_MINUTES = slice;
  // warm the far ground's terrain and the ground's own cache first (1 hour, untimed)
  const w0 = rt.row.tick;
  for (let tick = w0; tick < w0 + 60; tick += 4) { rt.row.tick = tick; stepRuntime(rt); }
  const stats = instrument(rt);
  const t0 = process.hrtime.bigint();
  const from = rt.row.tick;
  for (let tick = from; tick < from + WORLD.MINUTES_PER_DAY; tick += 4) { rt.row.tick = tick; stepRuntime(rt); }
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  console.log(`slice=${slice}: ${ms.toFixed(1)} ms/day, cohorts ${openCohorts(rt.sim.cohorts).length}, bodies ${rt.sim.bodies.length}`);
  for (const [name, st] of Object.entries(stats).sort((a, b) => b[1].ms - a[1].ms)) {
    if (st.calls) console.log(`  ${String(st.calls).padStart(7)} calls  ${st.ms.toFixed(1).padStart(8)} ms  ${name}`);
  }
}

run(0);
run(20);
