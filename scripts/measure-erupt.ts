/**
 * What an eruption does, measured rather than asserted.
 *
 * The mechanism is one (`packages/world/src/eruption.ts`): a volume of matter
 * comes to the surface, builds a cone whose radius grows with its cube root,
 * cuts a summit hollow out of its own top and runs an apron down the fall line.
 * This script prints the numbers the README quotes — the geometry of a range of
 * volumes, the ledger of each (what came up, what went back down), how far the
 * draw of a hand reaches, and how often and where the world opens its own vents.
 *
 *   ./node_modules/.bin/tsx scripts/measure-erupt.ts
 */
import {
  PLAYER, WORLD, bellSum, classifyBiome, eruptionsBorn, findSpawn, hashSeed, heightAt, heightWith,
  levelOfHeight, sampleTerrain, ventOf, ventShift,
} from '@ais/world';

const SPAWN = { x: 1_200, y: 2_400 };
/**
 * The seeds measured: five arbitrary ones and **the seed the shipped world
 * starts with** (`hashSeed('society')`), because the numbers that matter are
 * the ones the running world really has.
 */
const SEEDS = [7_331, 4_242, 99, 4_211, 777, 31_337, hashSeed('society')];
const DAYS = 400;

function round(v: number, digits = 1): number {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

const metres = (tiles: number): number => Math.round(tiles * WORLD.TILE_METRES);
const area = WORLD.TILE_METRES * WORLD.TILE_METRES;

console.log('what the hand may do (the geometry of a vent):');
console.log('  volume m³     cone r      cone h    hollow h   apron r    net ground');
for (const v of [PLAYER.ERUPT_M3_MIN, PLAYER.ERUPT_M3, PLAYER.ERUPT_M3_MAX]) {
  const field = ventOf({ x: SPAWN.x, y: SPAWN.y, liftedM3: v, tick: 0, by: 'measure' }, 7_331);
  const shift = ventShift({ x: SPAWN.x, y: SPAWN.y, liftedM3: v, tick: 0, by: 'measure' }, 7_331, 'm');
  const net = (v * WORLD.ERUPT_CONE_SHARE) + (v * WORLD.ERUPT_FLOW_SHARE) - (shift.vent?.returnedM3 ?? 0);
  console.log(
    `  ${String(Math.round(v)).padStart(11)}   ${String(round(field.coneTiles)).padStart(5)} t   `
    + `${String(round(field.coneM)).padStart(5)} m   ${String(round(field.craterM)).padStart(5)} m   `
    + `${String(round(field.flowTiles)).padStart(4)} t   ${String(Math.round(net)).padStart(10)} m³`,
  );
}

console.log('\nthe cone is a bell of the lattice, so it conserves what it was given:');
for (const v of [200_000, 2_000_000]) {
  const shift = ventShift({ x: 0, y: 0, liftedM3: v, tick: 0, by: 'measure' }, 7_331, 'm');
  const field = ventOf({ x: 0, y: 0, liftedM3: v, tick: 0, by: 'measure' }, 7_331);
  const built = field.coneM * bellSum(0, 0, field.coneTiles) * area;
  console.log(`  ${v} m³ → cone holds ${Math.round(built)} m³ (${round(100 * built / v)} % of what came up)`);
}

/** Tiles from a place to the nearest volcanic ground, sampled every 20 tiles. */
function nearestVolcanic(seed: number, at: { x: number; y: number }, reach: number): number | null {
  let best = Infinity;
  for (let y = -reach; y <= reach; y += 20) {
    for (let x = -reach; x <= reach; x += 20) {
      const d = Math.hypot(x, y);
      if (d >= best) continue;
      const t = sampleTerrain(seed, at.x + x, at.y + y);
      if (classifyBiome(t, { kind: null, surface: 0, depth: 0 }) !== 'volcanic') continue;
      best = d;
    }
  }
  return Number.isFinite(best) ? best : null;
}

console.log('\nthe world opens its own vents (volcanic ground inside its reach):');
let total = 0;
for (const seed of SEEDS) {
  const vents = eruptionsBorn(seed, 0, DAYS * 1_440, SPAWN);
  total += vents.length;
  const first = vents[0];
  const where = first ? `first at ${round(first.tick / 1_440)} d, ${Math.round(first.liftedM3)} m³` : 'none';
  const spawn = findSpawn(seed);
  const volcanic = nearestVolcanic(seed, spawn, 6_000);
  const near = volcanic === null ? 'no volcanic ground within 24 km' : `nearest volcanic ground ${Math.round(volcanic)} t away`;
  console.log(`  seed ${String(seed).padStart(10)}: ${String(vents.length).padStart(2)} vents — ${where} (${near})`);
}
console.log(`  ${total} over ${SEEDS.length} seeds × ${DAYS} days = one every ${round(SEEDS.length * DAYS / Math.max(1, total))} days`);

console.log('\nwhat a body meets at the mouth:');
const shift = ventShift({ x: SPAWN.x, y: SPAWN.y, liftedM3: PLAYER.ERUPT_M3, tick: 0, by: 'measure' }, 7_331, 'm');
const field = ventOf({ x: SPAWN.x, y: SPAWN.y, liftedM3: PLAYER.ERUPT_M3, tick: 0, by: 'measure' }, 7_331);
for (const t of [0, 0.5, 1]) {
  const x = Math.round(SPAWN.x + field.coneTiles * t);
  const h = heightWith(7_331, x, SPAWN.y, [shift]) - heightAt(7_331, x, SPAWN.y);
  console.log(`  ${String(round(t * field.coneTiles)).padStart(5)} tiles out: ground +${round(h)} m, level ${levelOfHeight(heightAt(7_331, x, SPAWN.y) + h)}`);
}
console.log(`  ${metres(field.coneTiles)} m across the cone, ${metres(field.flowTiles * 2)} m across the apron`);
