// Where a body stands and what it weighs — measured, not asserted.
//
//   npx tsx scripts/measure-body-origin.ts --seeds 1234,42,7,99,13,5
//
// Two numbers the first band's own state has to satisfy, both of which were
// wrong until session 33:
//
//  1. **A body is born on a tile.** Every read of the ground is
//     `Math.round(x)` and the map draws a body at that lattice point's centre,
//     so a body at `tile + 0.5` stands on the corner where four tiles meet — a
//     point whose read picks the higher index. `offLattice` counts the bodies
//     that are not inside a tile; it must be 0, and a non-zero value means the
//     first band perceives, drinks and gathers from a tile it is not drawn on.
//  2. **A body keeps the frame it was born with.** `massKg` is
//     `massForHeight(height, adultHeight, adultMass, build)`; if a caller leaves
//     `build` out of the recompute, a grown body's mass jumps on its first tick
//     by `1/build - 1`, up to ±10 %. `frameErr*` is the mean distance between
//     the mass a body reports and its own frame applied to its own stature:
//     0 at spawn and after a step is the invariant, and it is measured on bodies
//     old enough that the clock has stopped making them taller (so stature
//     cannot explain a change).
//
// It writes no file and changes no state outside its own process.

import { BODY, ageYearsAt, massForHeight, type Body } from '@ais/world';
import { createRuntime, stepRuntime } from '../apps/server/src/sim';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const SEEDS = arg('seeds', '1234,42,7,99,13,5').split(',').map((s) => Number(s.trim())).filter(Number.isFinite);
const STEP_MINUTES = Number(arg('step', '3'));
const round = (v: number, d = 4): number => Number(v.toFixed(d));

/** Distance between a body's mass and its own frame applied to its stature. */
function frameError(bodies: Body[]): number {
  if (!bodies.length) return 0;
  const sum = bodies.reduce((a, b) => a + Math.abs(b.massKg / massForHeight(b.heightM, b.adultHeightM, b.adultMassKg) - b.build), 0);
  return sum / bodies.length;
}

function run(seed: number): void {
  const rt = createRuntime({
    id: `origin-${seed}`, name: `origin-${seed}`, seed, owner_id: 'measure',
    tick: 0, speed: 1, paused: 0, sim_state: '{}', created_at: 0, updated_at: 0,
  });
  const born: Body[] = rt.sim.bodies.map((b) => ({ ...b }));
  // Old enough that stature is settled: whatever moves the mass can only be the
  // frame being dropped from the recompute.
  const grown = born.filter((b) => ageYearsAt(b, 0) > BODY.ADULT_AGE_YEARS + 8);
  const mass = new Map(grown.map((b) => [b.id, b.massKg]));
  const stature = new Map(grown.map((b) => [b.id, b.heightM]));
  rt.row.tick = STEP_MINUTES;
  stepRuntime(rt);
  const after = rt.sim.bodies.filter((b) => mass.has(b.id) && !b.cause);
  const deltas = after.map((b) => (b.massKg - mass.get(b.id)!) / mass.get(b.id)!);
  const tallest = after.map((b) => (stature.has(b.id) ? Math.abs(b.heightM - stature.get(b.id)!) : 0));
  console.log(JSON.stringify({
    seed,
    band: born.length,
    offLattice: born.filter((b) => b.x !== Math.round(b.x) || b.y !== Math.round(b.y)).length,
    grown: grown.length,
    frameErrAtSpawn: round(frameError(grown)),
    frameErrAfterOneStep: round(frameError(after)),
    meanMassDeltaPct: round((deltas.reduce((a, c) => a + c, 0) / Math.max(1, deltas.length)) * 100, 3),
    worstMassDeltaPct: round(Math.min(0, ...deltas) * 100, 3),
    worstStatureDeltaM: round(Math.max(0, ...tallest), 6),
  }));
}

for (const seed of SEEDS) run(seed);
