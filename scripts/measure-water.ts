// Can a thirsty body actually get to water? — the gap the water flood leaves,
// measured instead of guessed.
//
//   npx tsx scripts/measure-water.ts --seeds 1234,42,7 --half 240 --stride 12
//
// The flood (`WaterReach`) labels a disc of ground with the number of steps to a
// bank, and a thirsty body walks down that field one tile at a time
// (`BodyWorld.nextWaterStep`). This script stands a walker on **every** sampled
// place of a square around the spawn and follows the shipped rule until it
// either stands where it can drink or runs out of steps, so "a body can get to
// the bank" is a number and not a hope. It prints, per seed, how many places the
// flood could not label, how many walks arrived, and the mean length of an
// arrival.
//
// The baseline is on the record in the README and in `project_vision.md`
// (session 32): **3 034 of 3 281 places arrived (92.5 %), mean 19.8 steps**
// before the disc learned to grow (`WATER_COVER_GROW_TILES`), **3 257 (99.3 %),
// mean 23.7 steps** after. Re-run it after any change to the flood or to the
// walking.
//
// Nothing here writes a file, and every number is a pure function of the seed.

import { BODY, BodyWorld, findSpawn, tileAt, type Tile } from '@ais/world';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const SEEDS = arg('seeds', '1234,42,7').split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n));
const HALF = Number(arg('half', '240'));
const STRIDE = Number(arg('stride', '12'));
const STEPS = Number(arg('steps', '600'));

/**
 * The flood asks this question privately (`drinkHere`); the harness needs the
 * same answer to know when a walk has arrived, and it must be the same rule or
 * the measurement is of something else.
 */
function drinkable(tile: Tile): boolean {
  return !!tile.water && tile.water.depth <= BODY.DRINK_DEPTH_M;
}

/** A dry tile beside water shallow enough to reach with the mouth. */
function bankAt(seed: number, x: number, y: number): boolean {
  for (let dj = -1; dj <= 1; dj++) {
    for (let di = -1; di <= 1; di++) {
      const t = tileAt(seed, x + di, y + dj);
      if (t.water && t.water.depth < BODY.DRINK_DEPTH_M) return true;
    }
  }
  return false;
}

interface WalkResult {
  arrived: boolean;
  steps: number;
  /** True when the walk began where the flood had no label at all. */
  unlabelled: boolean;
}

/** Follow the walker exactly as the action layer does: one step from the flood. */
function walkToWater(seed: number, world: BodyWorld, sx: number, sy: number): WalkResult {
  const unlabelled = world.water.distance(sx, sy) < 0;
  let x = sx;
  let y = sy;
  for (let steps = 0; steps < STEPS; steps++) {
    if (drinkable(tileAt(seed, x, y)) || bankAt(seed, x, y)) return { arrived: true, steps, unlabelled };
    const next = world.nextWaterStep(x, y);
    if (!next) return { arrived: false, steps, unlabelled };
    x = next.x;
    y = next.y;
  }
  return { arrived: bankAt(seed, x, y), steps: STEPS, unlabelled };
}

let sampled = 0;
let unlabelled = 0;
let arrived = 0;
let stepsSum = 0;
for (const seed of SEEDS) {
  const spawn = findSpawn(seed);
  const world = new BodyWorld(seed);
  let s = 0;
  let n = 0;
  let a = 0;
  for (let dy = -HALF; dy <= HALF; dy += STRIDE) {
    for (let dx = -HALF; dx <= HALF; dx += STRIDE) {
      const x = spawn.x + dx;
      const y = spawn.y + dy;
      const tile = tileAt(seed, x, y);
      if (tile.water && tile.water.depth > BODY.WADE_DEPTH_M) continue;
      s++;
      const walk = walkToWater(seed, world, x, y);
      if (walk.unlabelled) n++;
      if (walk.arrived) {
        a++;
        stepsSum += walk.steps;
      }
    }
  }
  sampled += s;
  unlabelled += n;
  arrived += a;
  console.log(JSON.stringify({ seed, sampled: s, unlabelled: n, arrived: a }));
}
console.log(
  JSON.stringify({
    seeds: SEEDS,
    half: HALF,
    stride: STRIDE,
    sampled,
    unlabelled,
    pctUnlabelled: +((100 * unlabelled) / sampled).toFixed(2),
    arrived,
    pctArrived: sampled ? +((100 * arrived) / sampled).toFixed(1) : 100,
    meanSteps: arrived ? +(stepsSum / arrived).toFixed(1) : null,
  }),
);
