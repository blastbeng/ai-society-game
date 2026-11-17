/**
 * What a storm does to the air, measured rather than asserted.
 *
 * The mechanism is one (`packages/world/src/front.ts`): four perturbations of one
 * air sharing a centre that travels with the wind of the place. This script
 * prints, for a handful of seeds, how many the world raises on its own in twenty
 * simulated days, where they go and how fast, and what the air over a place is
 * before, during and after one passes — the numbers the README quotes.
 *
 *   ./node_modules/.bin/tsx scripts/measure-storm.ts
 */
import { WORLD, stormCentreAt, stormForcings, stormsBorn, weatherAt } from '@ais/world';

const SEEDS = [7_331, 4_242, 99, 7, 123_456];
const SPAWN = { x: 1_200, y: 2_400 };
const DAYS = 20;

function round(v: number, digits = 2): number {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

let total = 0;
const drifts: number[] = [];
const strengths: number[] = [];
const radii: number[] = [];

for (const seed of SEEDS) {
  const storms = stormsBorn(seed, 0, DAYS * WORLD.MINUTES_PER_DAY, SPAWN);
  total += storms.length;
  for (const s of storms) {
    drifts.push(s.driftTilesPerHour);
    strengths.push(s.strength);
    radii.push(s.radiusTiles);
  }
  const first = storms[0];
  console.log(`seed ${seed}: ${storms.length} storms in ${DAYS} days`);
  if (first) {
    console.log(`  first: day ${round(first.from / WORLD.MINUTES_PER_DAY, 2)}, ` +
      `at ${first.x},${first.y}, strength ${round(first.strength)}, ` +
      `radius ${round(first.radiusTiles, 0)} tiles, drifts ${round(first.driftTilesPerHour, 1)} tiles/h`);
  }
}

const mean = (xs: number[]): number => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
console.log(`\n${total} storms over ${SEEDS.length} seeds × ${DAYS} days: ` +
  `${round(total / (SEEDS.length * DAYS), 2)} a day, one every ` +
  `${round((SEEDS.length * DAYS) / Math.max(1, total), 2)} days`);
console.log(`drift ${round(Math.min(...drifts), 1)}..${round(Math.max(...drifts), 1)} tiles/h ` +
  `(mean ${round(mean(drifts), 1)}), strength mean ${round(mean(strengths))}, ` +
  `radius ${Math.round(Math.min(...radii))}..${Math.round(Math.max(...radii))} tiles`);

// What one passage does to a place: the air before, under, and after the front.
const seed = SEEDS[0];
const s = stormsBorn(seed, 0, DAYS * WORLD.MINUTES_PER_DAY, SPAWN)[0];
if (s) {
  const records = stormForcings(s);
  const place = { x: s.x, y: s.y };
  const at = (minute: number) => {
    const w0 = weatherAt(seed, minute, place.x, place.y);
    const w1 = weatherAt(seed, minute, place.x, place.y, undefined, records);
    return `t+${String(Math.round(minute - s.from)).padStart(4)} min  ` +
      `plain ${round(w0.temperature, 1)}°C ${round(w0.windSpeed, 1)} m/s ${round(w0.precipitation, 1)} mm/h` +
      `  →  under the storm ${round(w1.temperature, 1)}°C ${round(w1.windSpeed, 1)} m/s ${round(w1.precipitation, 1)} mm/h`;
  };
  console.log('\nover the place the storm was born:');
  for (const t of [0, 30, 60, 120, 240]) console.log('  ' + at(s.from + t));
  const arrived = stormCentreAt(s, s.from + 240);
  console.log(`  centre at t+240: ${round(arrived.x, 0)},${round(arrived.y, 0)} ` +
    `(${round(Math.hypot(arrived.x - s.x, arrived.y - s.y), 0)} tiles from birth)`);
}
