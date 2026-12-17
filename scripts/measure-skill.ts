// Does practice become a specialty — measured, not asserted (S6, issue #11).
//
//   npx tsx scripts/measure-skill.ts --seeds 1234,7,20260101 --pairs 40
//
// Two bodies with the same seed, the same body, the same tile, the same minute
// and the same needs (the same energy, fat, water, fatigue) are stepped through
// one completed forage act — one a novice, one with the forage skill at its top
// (`{ task: 'forage', level: 1, lastAt: tick }`). Every other thing in the pair
// is identical, so the paired difference is the skill and nothing else: the
// metabolic burn of the 0.05-minute step is identical in both arms because both
// start from the same state, and no small game is on the tile because `sense.game`
// is zero and `catchableHere` is empty (meat is a different food with its own
// die).
//
// What it prints:
// - the metric, in kcal per hour: one completed act is `BODY.FORAGE_MINUTES`
//   (20) minutes of work, so `gain kcal / (FORAGE_MINUTES / 60)`;
// - `noviceKcalPerHour` / `practisedKcalPerHour`: the means of the two arms;
// - `pairedDiffKcalPerHour`: the mean of the per-pair differences, with its
//   95 % confidence interval (`mean ± 1.96 · sd / sqrt(n)`, normal approximation
//   written out so a reader can check it) and the relative gain against the
//   novice mean;
// - `expectedRelative`: `SKILL.YIELD_GAIN` (the law says +60 % at level 1);
// - `demonstrated`: the name the issue asks for — `demonstrated` only when the
//   whole 95 % interval is above zero, `not demonstrated` otherwise. A flat or
//   negative result is reported as it came out, never hidden.
//
// Nothing here is authored: the script builds the world from the seed, steps the
// bodies through the same `stepBodies` the server calls and counts what the
// bodies hold. It writes no file and changes no state outside its own process.

import {
  BODY, BodyWorld, FAUNA, SKILL, WORLD, fatCapacity, findSpawn, glycogenCapacity,
  spawnBand, stepBodies, type Body,
} from '@ais/world';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const SEEDS = arg('seeds', '1234,7,20260101')
  .split(',')
  .map((s) => Number(s.trim()))
  .filter((n) => Number.isFinite(n));
const PAIRS = Math.max(1, Number(arg('pairs', '40')));
/** One completed forage act is this many hours of work (`BODY.FORAGE_MINUTES`). */
const ACT_HOURS = BODY.FORAGE_MINUTES / 60;
const SEARCH_RADIUS_TILES = 24;

const round = (value: number, digits: number): number => {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
};

const mean = (values: number[]): number => {
  if (!values.length) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
};

/** What the body holds: the matter one act brought in, before or after. */
const held = (body: Body): number =>
  body.energyKcal + body.fatKcal + body.storeKcal + body.handKcal;

interface Tile {
  x: number;
  y: number;
  food: number;
}

/**
 * Workable tiles without small game around the spawn, spread over the ground:
 * the richest meadows of the neighbourhood are sampled evenly so a seed's
 * twenty best tiles are not its only answer.
 */
function tilesOf(seed: number): Tile[] {
  const spawn = findSpawn(seed);
  const world = new BodyWorld(seed);
  const all: Tile[] = [];
  const cx = Math.round(spawn.x);
  const cy = Math.round(spawn.y);
  for (let dy = -SEARCH_RADIUS_TILES; dy <= SEARCH_RADIUS_TILES; dy++) {
    for (let dx = -SEARCH_RADIUS_TILES; dx <= SEARCH_RADIUS_TILES; dx++) {
      const x = cx + dx;
      const y = cy + dy;
      const sense = world.local(x, y);
      if (!sense.walkable || sense.water || sense.food <= BODY.EDIBLE_FOOD) continue;
      if (sense.game > 0 || world.catchableHere(x, y, FAUNA.GRAZE_TILES)) continue;
      all.push({ x, y, food: sense.food });
    }
  }
  // Deterministic order: by richness, then by position, then every k-th tile
  // so the sample covers both the best meadows and the thinner ones.
  all.sort((a, b) => b.food - a.food || a.y - b.y || a.x - b.x);
  if (all.length <= PAIRS) return all;
  const stride = all.length / PAIRS;
  const out: Tile[] = [];
  for (let i = 0; i < PAIRS; i++) out.push(all[Math.floor(i * stride)]);
  return out;
}

/**
 * One body on one tile, completing one forage act, in a fresh world of `seed`.
 * `level` is null for a novice; otherwise the forage skill at that level, last
 * written at the minute of the act.
 */
function produce(seed: number, tile: Tile, level: number | null): number {
  const spawn = findSpawn(seed);
  const world = new BodyWorld(seed);
  const [body] = spawnBand(seed, spawn, 0, world);
  body.x = tile.x;
  body.y = tile.y;
  body.homeX = tile.x;
  body.homeY = tile.y;
  body.action = 'forage';
  body.engaged = true;
  body.goalX = tile.x;
  body.goalY = tile.y;
  body.actionUntil = 0;
  body.skills = level == null ? [] : [{ task: 'forage', level, lastAt: 0 }];
  body.fatigue = 0;
  body.energyKcal = glycogenCapacity(body) * 0.1;
  body.fatKcal = 0;
  body.storeKcal = 0;
  body.storeSpoiledKcal = 0;
  body.handKcal = 0;
  body.waterL = BODY.WATER_CAPACITY_L_PER_KG * body.massKg;
  const before = held(body);
  stepBodies(world, [body], 0, 0.05);
  return held(body) - before;
}

interface PairResult {
  novice: number;
  practised: number;
  diff: number;
}

function seedSummary(seed: number): { seed: number; pairs: number; results: PairResult[] } {
  const tiles = tilesOf(seed);
  const results: PairResult[] = [];
  for (const tile of tiles) {
    const novice = produce(seed, tile, null);
    const practised = produce(seed, tile, 1);
    results.push({ novice, practised, diff: practised - novice });
  }
  return { seed, pairs: results.length, results };
}

function summaryOf(label: string, results: PairResult[]): Record<string, unknown> {
  const n = results.length;
  const novice = mean(results.map((r) => r.novice)) / ACT_HOURS;
  const practised = mean(results.map((r) => r.practised)) / ACT_HOURS;
  const diffs = results.map((r) => r.diff / ACT_HOURS);
  const diffMean = mean(diffs);
  const variance = n > 1 ? diffs.reduce((sum, d) => sum + (d - diffMean) ** 2, 0) / (n - 1) : 0;
  const se = n > 1 ? Math.sqrt(variance / n) : 0;
  const ci95: [number, number] = [diffMean - 1.96 * se, diffMean + 1.96 * se];
  const demonstrated = n > 1 && ci95[0] > 0;
  return {
    label,
    pairs: n,
    noviceKcalPerHour: round(novice, 2),
    practisedKcalPerHour: round(practised, 2),
    pairedDiffKcalPerHour: round(diffMean, 2),
    ci95Low: round(ci95[0], 2),
    ci95High: round(ci95[1], 2),
    relativeGain: round(novice > 0 ? diffMean / novice : 0, 3),
    expectedRelative: SKILL.YIELD_GAIN,
    status: demonstrated ? 'demonstrated' : 'not demonstrated',
  };
}

const perSeed: Array<Record<string, unknown>> = [];
const all: PairResult[] = [];
for (const seed of SEEDS) {
  const { results } = seedSummary(seed);
  all.push(...results);
  perSeed.push({ ...summaryOf(`seed ${seed}`, results), seed });
}

const overall = summaryOf('all seeds', all);
console.log(JSON.stringify({
  metric: `forage yield in kcal per hour of work (one completed act = BODY.FORAGE_MINUTES = ${BODY.FORAGE_MINUTES} min)`,
  actHours: ACT_HOURS,
  seeds: SEEDS,
  pairs: all.length,
  ...overall,
  perSeed,
  law: {
    gainPerAct: SKILL.GAIN_PER_ACT,
    forgetHalfDays: SKILL.FORGET_HALF_DAYS,
    yieldGain: SKILL.YIELD_GAIN,
    planThresholdGain: SKILL.PLAN_THRESHOLD_GAIN,
  },
  world: { minutesPerDay: WORLD.MINUTES_PER_DAY },
}));
