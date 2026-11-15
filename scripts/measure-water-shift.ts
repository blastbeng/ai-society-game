// Does a thirsty body reach water on ground a hand has moved?
//
//   npx tsx scripts/measure-water-shift.ts
//   npx tsx scripts/measure-water-shift.ts --seed 42 --x -2616 --y -912 --radius 6 --drop 24 --spread 8
//
// The elevation field is a record (`GroundShift`), and every reader of it must
// take the records (session 40). The water flood does; the *walk* did not: the
// step it offered was judged from the planet's own height, so a bowl or a
// deposit in force could refuse the step the field had just named. This script
// stands the shipped action layer (`stepBodies`) on a deterministic sample of
// the places the flood can label, on a moved world, and counts the bodies that
// drink. A body that does not drink while the flood says a bank is reachable is
// the defect.
//
// Baseline on the record (README, session 41; seed 1234, bowl at (-3192,-1662),
// radius 4, 30 m, spread 4): before the fix **12 of 219 labelled places had no
// step at all**, and **35 of 40 sampled bodies drank** (mean 30.1 ticks,
// two-minute ticks) — five were stranded a few steps from a bank. After: **0 of
// 219 refused, 40 of 40 drank, mean 5.9 ticks**.
//
// Nothing here writes a file, and every number is a pure function of the seed
// and the act.

import { BODY, BodyWorld, canStep, findSpawn, groundShapeOf, spawnBand, stepBodies, waterCapacity, type GroundShift } from '@ais/world';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const SEED = Number(arg('seed', '1234'));
const X = Number(arg('x', '-3192'));
const Y = Number(arg('y', '-1662'));
const RADIUS = Number(arg('radius', '4'));
const DROP = Number(arg('drop', '30'));
const SPREAD = Number(arg('spread', '4'));
const SAMPLE = Number(arg('sample', '40'));
const TICKS = Number(arg('ticks', '200'));
const DT = Number(arg('dt', '2'));

const shift: GroundShift = {
  id: 'measure-water-shift',
  x: X, y: Y, radiusTiles: RADIUS, dropM: DROP, spreadTiles: SPREAD,
  tick: 0, by: 'measure',
};

const scan = new BodyWorld(SEED);
scan.setShifts([shift]);
const shape = groundShapeOf(SEED, shift);

/** Every place of the act's box the flood can label, and whether it has a step. */
let labelled = 0;
let refused = 0;
let illegal = 0;
const places: Array<{ x: number; y: number }> = [];
for (let y = Math.floor(shape.minY); y <= shape.maxY; y++) {
  for (let x = Math.floor(shape.minX); x <= shape.maxX; x++) {
    const left = scan.water.distance(x, y);
    if (left <= 0) continue;
    labelled++;
    places.push({ x, y });
    const next = scan.nextWaterStep(x, y);
    if (!next) {
      refused++;
      continue;
    }
    if (!canStep(scan.tile(x, y), scan.tile(next.x, next.y))) illegal++;
  }
}

/** A deterministic sample of the labelled places, the same before and after. */
const stride = Math.max(1, Math.floor(places.length / SAMPLE));
const sample = places.filter((_, i) => i % stride === 0).slice(0, SAMPLE);

const spawn = findSpawn(SEED);
let drank = 0;
let ticksSum = 0;
const stranded: string[] = [];
for (const spot of sample) {
  const world = new BodyWorld(SEED);
  world.setShifts([shift]);
  const body = spawnBand(SEED, spawn, 0, world)[0];
  body.x = spot.x;
  body.y = spot.y;
  body.waterL = waterCapacity(body) * 0.08;
  body.action = 'drink';
  body.engaged = true;
  body.goalX = spot.x;
  body.goalY = spot.y;
  body.actionUntil = 0;
  const before = body.waterL;
  let tick = 0;
  let i = 0;
  for (; i < TICKS && body.waterL <= before && !body.cause; i++) {
    tick += DT;
    stepBodies(world, [body], tick, DT);
  }
  ticksSum += i;
  if (body.waterL > before) drank++;
  else stranded.push(`${spot.x},${spot.y}`);
}

console.log(JSON.stringify({
  seed: SEED,
  shift,
  labelled,
  refused,
  illegal,
  sample: sample.length,
  drank,
  stranded,
  meanTicks: sample.length ? Number((ticksSum / sample.length).toFixed(1)) : 0,
  drinkDepthM: BODY.DRINK_DEPTH_M,
}));
