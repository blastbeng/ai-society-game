/**
 * What a fall from the sky does, measured rather than asserted.
 *
 * The mechanism is one (`packages/world/src/fall.ts`): one energy decides a
 * crater by the cube-root law, and the depth, the ejecta, the blast and the
 * ignition ring are shares of that radius. This script prints the numbers the
 * README quotes — the geometry of a range of energies, how often the world
 * strikes its own ground, and what the blast does to a body at three distances.
 *
 *   ./node_modules/.bin/tsx scripts/measure-fall.ts
 */
import { WORLD, blastHits, craterOf, fallFires, fallsBorn, type Body } from '@ais/world';

const SPAWN = { x: 1_200, y: 2_400 };
const SEEDS = [7_331, 4_242, 99];
const DAYS = 400;

function round(v: number, digits = 1): number {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

const metres = (tiles: number): number => Math.round(tiles * WORLD.TILE_METRES);

console.log('what the hand may bring (the geometry of the impact):');
console.log('  energy     crater              depth    blast            ignition');
for (const e of [100, 1_000, 5_000, 50_000, 500_000]) {
  const c = craterOf(e);
  console.log(`  ${String(e).padStart(7)} t  ${round(c.radiusTiles, 1).toString().padStart(5)} tiles ` +
    `(${String(metres(c.radiusTiles)).padStart(4)} m)   ${String(Math.round(c.depthM)).padStart(3)} m   ` +
    `${round(c.blastRadiusTiles, 1).toString().padStart(5)} tiles (${String(metres(c.blastRadiusTiles)).padStart(4)} m)   ` +
    `${round(c.fireRadiusTiles, 1)} tiles`);
}

let total = 0;
const energies: number[] = [];
const radii: number[] = [];
for (const seed of SEEDS) {
  const falls = fallsBorn(seed, 0, DAYS * WORLD.MINUTES_PER_DAY, SPAWN);
  total += falls.length;
  for (const f of falls) {
    energies.push(f.energyT);
    radii.push(craterOf(f.energyT).radiusTiles);
  }
  console.log(`\nseed ${seed}: ${falls.length} falls in ${DAYS} days` +
    (falls.length ? `, first at day ${round(falls[0].tick / WORLD.MINUTES_PER_DAY, 2)} with ${falls[0].energyT} t` : ''));
}
const mean = (xs: number[]): number => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const sorted = [...energies].sort((a, b) => a - b);
console.log(`\n${total} falls over ${SEEDS.length} seeds × ${DAYS} days: one every ` +
  `${round((SEEDS.length * DAYS) / Math.max(1, total), 1)} days`);
console.log(`energy ${sorted[0] ?? 0} … ${sorted[sorted.length - 1] ?? 0} t (median ${sorted[Math.floor(sorted.length / 2)] ?? 0}), ` +
  `crater radius ${round(Math.min(...radii), 1)} … ${round(Math.max(...radii), 1)} tiles ` +
  `(${metres(Math.min(...radii))} … ${metres(Math.max(...radii))} m)`);

// What the blast does, at three distances, to a body that is otherwise well.
const fall = { x: 0, y: 0, tick: 0, energyT: 50_000, by: 'measure' };
const c = craterOf(fall.energyT);
const body = (id: string, x: number, y: number): Body => ({ id, x, y, cause: null, injury: 0, health: 1 } as unknown as Body);
const sample = blastHits(fall, [
  body('centre', 0, 0),
  body('quarter', c.blastRadiusTiles * 0.25, 0),
  body('half', c.blastRadiusTiles * 0.5, 0),
  body('rim', c.blastRadiusTiles * 0.9, 0),
]);
console.log('\nthe blast of a 50 000 t fall, on a body at rest:');
for (const hit of sample) {
  console.log(`  ${hit.distanceTiles.toString().padStart(5)} tiles from the centre: ` +
    `+${round(hit.injury, 3)} injury, −${round(hit.health, 3)} health`);
}

// The fronts a fall starts depend on the ground and the air it lands in, which
// is the point: a ring of wet meadow lights nothing.
let lit = 0;
let rings = 0;
for (const seed of SEEDS) {
  for (const f of fallsBorn(seed, 0, DAYS * WORLD.MINUTES_PER_DAY, SPAWN).slice(0, 12)) {
    rings += 1;
    lit += fallFires(seed, f, 0).length;
  }
}
console.log(`\nfronts lit: ${lit} over ${rings} impacts (0 … ${WORLD.FALL_FIRES_MAX} each) — ` +
  'the ground and the air decide, not the mechanism');
