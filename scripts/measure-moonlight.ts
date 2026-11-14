// How dark is a night, really? — the moon measured over a synodic month.
//
//   npx tsx scripts/measure-moonlight.ts --seeds 1234,42,7 --days 60 --step 10
//
// Night sight used to be one number (`SIGHT_NIGHT_TILES`) on every night of
// every world. It is now the light that reaches the ground: the sun's by day and
// the **moon's** by night, through one function (`moonlightFactor`), so a body
// sees as far as the ground is lit. This script samples the shipped
// `sightTilesOf` on the shipped spawn of each seed over `--days` simulated days
// and prints, per seed: the sight at the darkest night, at the median night, at
// the brightest night, and the share of the sampled night minutes in which the
// eyes reach at least 17, 18, 19 and 20 tiles.
//
// What the numbers are for: to check that the moon *matters* (a spread of a few
// tiles and not a constant) and that it never makes a night into a day (the
// ceiling is `SIGHT_TILES` at noon). Nothing here writes a file and every number
// is a pure function of the seed.

import { BODY, BodyWorld, findSpawn, latitudeAt, localMinutesAt, sightTilesOf, spawnBand, sunEphemeris, WORLD } from '@ais/world';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const SEEDS = arg('seeds', '1234,42,7').split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n));
const DAYS = Number(arg('days', '60'));
const STEP = Number(arg('step', '10'));

const quantile = (sorted: number[], q: number): number => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];

for (const seed of SEEDS) {
  const spawn = findSpawn(seed);
  const body = spawnBand(seed, spawn, 0, new BodyWorld(seed))[0];
  // A night is the sun well below the horizon, not merely "not noon": at dusk
  // the eyes are still the eyes of the day, and mixing the two would measure the
  // sunset instead of the moon.
  const night: number[] = [];
  let samples = 0;
  for (let m = 0; m < DAYS * WORLD.MINUTES_PER_DAY; m += STEP) {
    samples++;
    const sun = sunEphemeris(localMinutesAt(m, body.x), latitudeAt(body.y));
    if (sun.altitude < -8) night.push(sightTilesOf(body, m));
  }
  night.sort((a, b) => a - b);
  const share = (floor: number): number => (night.length ? night.filter((s) => s >= floor).length / night.length : 0);
  console.log(
    `seed ${seed}: ${samples} samples over ${DAYS} days (${night.length} at deep night) — night sight ` +
    `min ${night[0]?.toFixed(2) ?? '—'} / median ${quantile(night, 0.5)?.toFixed(2) ?? '—'} / ` +
    `max ${night[night.length - 1]?.toFixed(2) ?? '—'} tiles; ` +
    `share of night samples ≥ 17 ${(share(17) * 100).toFixed(1)} %, ≥ 18 ${(share(18) * 100).toFixed(1)} %, ` +
    `≥ 19 ${(share(19) * 100).toFixed(1)} %, ≥ 20 ${(share(20) * 100).toFixed(1)} %; ` +
    `floor ${BODY.SIGHT_NIGHT_TILES}, ceiling ${BODY.SIGHT_TILES}`,
  );
}
