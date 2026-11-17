/**
 * What a rupture does, measured rather than asserted.
 *
 * The mechanism is one (`packages/world/src/fault.ts`): a line of ground with
 * one side down and the other up by half the throw, a belt that scales with the
 * throw, and tips that close. This script prints the numbers the README quotes —
 * the geometry of a range of throws, how often and where the world breaks its own
 * ground, and what the jolt does to a body at three distances from the line.
 *
 *   ./node_modules/.bin/tsx scripts/measure-quake.ts
 */
import {
  WORLD, beltOf, faultHits, faultOf, faultShift, heightAt, heightWith, levelOfHeight, quakesBorn,
  reliefAt, type Body,
} from '@ais/world';

const SPAWN = { x: 1_200, y: 2_400 };
const SEEDS = [7_331, 4_242, 99];
const DAYS = 400;

function round(v: number, digits = 1): number {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

const metres = (tiles: number): number => Math.round(tiles * WORLD.TILE_METRES);

console.log('what the hand may do (the geometry of a rupture):');
console.log('  throw   belt   each side   across the line    scarp in terraces');
for (const throwM of [0.5, 2.5, 10, 25]) {
  const belt = beltOf(throwM);
  const quake = { x: 0, y: 0, bearing: 0, lengthTiles: 60, throwM, tick: 0, by: 'measure' };
  const shift = faultShift(quake, 'ground-0');
  const field = faultOf(quake);
  const a = Math.max(1, Math.floor(belt.widthTiles));
  // The rupture runs due east (bearing 0), so its two sides are the two signs of
  // y: the normal of a line along x is the y axis.
  const down = heightWith(SEEDS[0], 0, a, [shift]) - heightAt(SEEDS[0], 0, a);
  const up = heightWith(SEEDS[0], 0, -a, [shift]) - heightAt(SEEDS[0], 0, -a);
  const terraces = Math.abs(levelOfHeight(up) - levelOfHeight(down));
  console.log(`  ${String(throwM).padStart(4)} m  ${String(round(belt.widthTiles, 1)).padStart(4)} t  ` +
    `${String(round(throwM / 2, 2)).padStart(8)} m   ${String(round(up - down, 2)).padStart(6)} m   ` +
    `${String(terraces).padStart(5)}   (half-length ${round(field.halfTiles, 0)} tiles)`);
}

let total = 0;
const throws: number[] = [];
const lengths: number[] = [];
const reliefs: number[] = [];
for (const seed of SEEDS) {
  const quakes = quakesBorn(seed, 0, DAYS * WORLD.MINUTES_PER_DAY, SPAWN);
  total += quakes.length;
  for (const q of quakes) {
    throws.push(q.throwM);
    lengths.push(q.lengthTiles);
    reliefs.push(reliefAt(seed, q.x, q.y));
  }
  console.log(`\nseed ${seed}: ${quakes.length} ruptures in ${DAYS} days` +
    (quakes.length
      ? `, first at day ${round(quakes[0].tick / WORLD.MINUTES_PER_DAY, 2)} with ${quakes[0].throwM} m over ${quakes[0].lengthTiles} tiles`
      : ''));
}

const mean = (xs: number[]): number => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};
console.log(`\n${total} ruptures over ${SEEDS.length} seeds × ${DAYS} days: one every ` +
  `${round((SEEDS.length * DAYS) / Math.max(1, total), 1)} days`);
console.log(`throw ${round(Math.min(...throws), 2)} … ${round(Math.max(...throws), 2)} m ` +
  `(mean ${round(mean(throws), 2)}, median ${round(median(throws), 2)}), ` +
  `length ${round(Math.min(...lengths), 0)} … ${round(Math.max(...lengths), 0)} tiles ` +
  `(${metres(Math.min(...lengths))} … ${metres(Math.max(...lengths))} m)`);
console.log(`relief at the rupture: ${round(Math.min(...reliefs), 1)} … ${round(Math.max(...reliefs), 1)} m ` +
  `(median ${round(median(reliefs), 1)}); the world never breaks ground under ${WORLD.FAULT_MIN_RELIEF_M} m of relief`);

// What the jolt does, at three distances, to a body that is otherwise well.
const quake = { x: 0, y: 0, bearing: 0, lengthTiles: 80, throwM: 6, tick: 0, by: 'measure' };
const field = faultOf(quake);
const body = (id: string, x: number, y: number): Body => ({ id, x, y, cause: null, injury: 0, health: 1 } as unknown as Body);
const sample = faultHits(field, [
  body('on-line', 0, 0),
  body('quarter', 0, field.widthTiles * 0.5),
  body('edge', 0, field.widthTiles),
  body('outside', 0, field.widthTiles + field.fadeTiles + 1),
]);
console.log('\nthe jolt of a 6 m rupture, on a body at rest:');
for (const hit of sample) {
  console.log(`  ${hit.distanceTiles.toString().padStart(5)} tiles from the line: ` +
    `+${round(hit.injury, 3)} injury, −${round(hit.health, 3)} health`);
}
