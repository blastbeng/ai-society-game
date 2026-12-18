// Does a world hold places whose ground overlaps, and does a take on another
// place's ground become a grievance with a measurable cause? — measured, not
// asserted (session 162, issue #12).
//
//   npx tsx scripts/measure-conflict.ts --days 600 --seeds 1234,7
//
// The band is stepped exactly as the server steps it, the gateway is off (no
// client is passed), and nothing here is authored: every claim is the record a
// held place lays when it takes ground, every grievance is the record opened
// from a `press` the body layer emitted when a meal was taken on another
// place's claim, every resolution is one of the three reasons the world itself
// reads (`quiet` by time, `exhausted` by the ground picked out, `yielded` by a
// place leaving). A body is never moved or hurt by the mechanism: what happens
// after a grievance is the gathering errand a camp already gives for food, and
// the wrong a body felt on its own bond.
//
// The script logs each grievance and each resolution, the claims and open
// grievances at each sample, and finally reloads the world from its own
// snapshot and compares the hot state and the digest. It writes no file and
// changes no state outside its own process.

import { WORLD, openCamps } from '@ais/world';
import { Deliberator } from '../apps/server/src/deliberate';
import {
  createRuntime, hotState, prepareSave, stateDigest, stepRuntime, type WorldRuntime,
} from '../apps/server/src/sim';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const DAYS = Number(arg('days', '600'));
const SEEDS = arg('seeds', '1234').split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n));
const STEP_MINUTES = Number(arg('step', '4'));
const SAMPLE_DAYS = Number(arg('sample', '50'));

interface Run {
  conflicts: number;
  resolved: number;
  quiet: number;
  exhausted: number;
  yielded: number;
  withLoss: number;
  lossA: number;
  lossB: number;
  maxInvolved: number;
  maxOpen: number;
  claims: number;
  openClaimsNow: number;
  openNow: number;
  reloadMismatch: number;
  digestMismatch: number;
}

const flush = (): Promise<void> => new Promise<void>((resolve) => setImmediate(resolve));

async function run(seed: number): Promise<Run> {
  const rt: WorldRuntime = createRuntime({
    id: `conflict-${seed}`, name: `conflict-${seed}`, seed, owner_id: 'measure',
    tick: 0, speed: 1, paused: 0, sim_state: '{}', created_at: 0, updated_at: 0,
  });
  const deliberator = new Deliberator({ client: null, emit: () => {}, minRealMs: 0 });
  const count: Run = {
    conflicts: 0, resolved: 0, quiet: 0, exhausted: 0, yielded: 0, withLoss: 0,
    lossA: 0, lossB: 0, maxInvolved: 0, maxOpen: 0, claims: 0, openClaimsNow: 0, openNow: 0,
    reloadMismatch: 0, digestMismatch: 0,
  };
  const end = DAYS * WORLD.MINUTES_PER_DAY;
  const started = Date.now();
  let asked = 0;
  for (let tick = 0; tick < end; tick += STEP_MINUTES) {
    rt.row.tick = tick;
    const events = stepRuntime(rt);
    for (const e of events) {
      if (e.kind !== 'conflict') continue;
      const d = e.data as Record<string, unknown>;
      if (d.phase === 'grievance') {
        count.conflicts += 1;
        console.log(JSON.stringify({
          seed, day: Math.round(tick / WORLD.MINUTES_PER_DAY), phase: 'grievance',
          conflict: d.conflict, campA: d.campA, campB: d.campB,
          claimA: d.claimA, claimB: d.claimB,
          a: d.a, b: d.b, x: d.x, y: d.y, tiles: d.tiles, by: d.by, kcal: d.kcal,
        }));
        continue;
      }
      if (d.phase !== 'resolved') continue;
      count.resolved += 1;
      if (d.how === 'quiet') count.quiet += 1;
      if (d.how === 'exhausted') count.exhausted += 1;
      if (d.how === 'yielded') count.yielded += 1;
      const lossA = typeof d.lossA === 'number' ? d.lossA : 0;
      const lossB = typeof d.lossB === 'number' ? d.lossB : 0;
      console.log(JSON.stringify({
        seed, day: Math.round(tick / WORLD.MINUTES_PER_DAY), phase: 'resolved',
        conflict: d.conflict, how: d.how, stays: d.stays,
        campA: d.campA, campB: d.campB, x: d.x, y: d.y, tiles: d.tiles,
        pressesA: d.pressesA, pressesB: d.pressesB, lossA, lossB,
        involved: d.involved, since: d.since, duration: d.duration,
      }));
    }
    for (const c of rt.sim.conflicts) {
      if (c.involved.length > count.maxInvolved) count.maxInvolved = c.involved.length;
    }
    const open = rt.sim.conflicts.filter((c) => c.until === null);
    if (open.length > count.maxOpen) count.maxOpen = open.length;
    const claims = rt.sim.claims.filter((c) => c.until === null);
    if (tick % (WORLD.MINUTES_PER_DAY * SAMPLE_DAYS) === 0) {
      console.log(JSON.stringify({
        seed, day: Math.round(tick / WORLD.MINUTES_PER_DAY), phase: 'sample',
        alive: rt.sim.bodies.filter((b) => !b.cause).length,
        openCamps: openCamps(rt.sim.camps).length,
        claims: claims.length,
        conflicts: rt.sim.conflicts.length,
        open: open.length,
        openList: open.map((c) => ({
          id: c.id, a: c.a, b: c.b, x: c.x, y: c.y, tiles: c.tiles,
          pressesA: c.pressesA, pressesB: c.pressesB,
          lossA: Math.round(c.lossA), lossB: Math.round(c.lossB),
          involved: c.involved.length, since: c.since,
        })),
      }));
    }
    deliberator.turn(rt, ++asked % 2 === 0);
    await flush();
    if (!rt.sim.bodies.some((b) => !b.cause)) {
      console.log(JSON.stringify({ seed, extinctAtDay: Math.round(tick / WORLD.MINUTES_PER_DAY) }));
      break;
    }
  }

  // Totals read from the state the run left behind, not from the log: a
  // conflict counted twice in the events is still one record.
  count.lossA = Math.round(rt.sim.conflicts.reduce((s, c) => s + c.lossA, 0));
  count.lossB = Math.round(rt.sim.conflicts.reduce((s, c) => s + c.lossB, 0));
  count.withLoss = rt.sim.conflicts.filter((c) => c.lossA > 0 || c.lossB > 0).length;
  count.claims = rt.sim.claims.length;
  count.openClaimsNow = rt.sim.claims.filter((c) => c.until === null).length;
  count.openNow = rt.sim.conflicts.filter((c) => c.until === null).length;

  // Reload from the world's own snapshot: the claims and the grievances are the
  // state, so they come back byte for byte and the digest covers them.
  const beforeState = JSON.stringify(hotState(rt.sim));
  const beforeDigest = stateDigest(rt.row, rt.sim, 0);
  const restored = createRuntime(prepareSave(rt));
  if (JSON.stringify(restored.sim.claims) !== JSON.stringify(rt.sim.claims)) count.reloadMismatch += 1;
  if (JSON.stringify(restored.sim.conflicts) !== JSON.stringify(rt.sim.conflicts)) count.reloadMismatch += 1;
  if (JSON.stringify(hotState(restored.sim)) !== beforeState) count.reloadMismatch += 1;
  if (stateDigest(restored.row, restored.sim, 0) !== beforeDigest) count.digestMismatch += 1;

  console.log(JSON.stringify({
    seed, days: Math.round(rt.row.tick / WORLD.MINUTES_PER_DAY),
    alive: rt.sim.bodies.filter((b) => !b.cause).length,
    conflictsTotal: rt.sim.conflicts.length,
    ...count,
    sameAfterReload: count.reloadMismatch === 0 && count.digestMismatch === 0,
    cpuSeconds: Math.round((Date.now() - started) / 1000),
  }));
  return count;
}

async function main(): Promise<void> {
  const totals = {
    conflicts: 0, resolved: 0, quiet: 0, exhausted: 0, yielded: 0, withLoss: 0,
    lossA: 0, lossB: 0, maxInvolved: 0, maxOpen: 0, claims: 0, openClaimsNow: 0, openNow: 0,
    reloadMismatch: 0, digestMismatch: 0,
  };
  for (const seed of SEEDS) {
    const r = await run(seed);
    totals.conflicts += r.conflicts;
    totals.resolved += r.resolved;
    totals.quiet += r.quiet;
    totals.exhausted += r.exhausted;
    totals.yielded += r.yielded;
    totals.withLoss += r.withLoss;
    totals.lossA += r.lossA;
    totals.lossB += r.lossB;
    totals.maxInvolved = Math.max(totals.maxInvolved, r.maxInvolved);
    totals.maxOpen = Math.max(totals.maxOpen, r.maxOpen);
    totals.claims += r.claims;
    totals.openClaimsNow += r.openClaimsNow;
    totals.openNow += r.openNow;
    totals.reloadMismatch += r.reloadMismatch;
    totals.digestMismatch += r.digestMismatch;
  }
  console.log(JSON.stringify({ phase: 'totals', seeds: SEEDS, ...totals }));
}

void main();
