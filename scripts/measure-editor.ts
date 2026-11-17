/**
 * What the hand's ground does to the water, measured.
 *
 * The editor's whole claim is that a hand sinks ground and the world decides
 * whether a lake arrives — so the numbers that matter are: how deep the water
 * stands after one stroke, how much of the stroke's own ground it covers, and
 * how long the report takes to say so. This script prints them for the shipped
 * world at the spawn, for a pond, a lake and a bay on the same ground, and for
 * the same ground raised instead of taken down.
 *
 * Run: npx tsx scripts/measure-editor.ts
 */
import {
  PLAYER, WORLD, basinOf, brushCells, groundBiasOf, groundPlaneOf, groundShapeOf, hashSeed, heightWith,
  shiftVolumeM3, strokeTiles, waterAt, type GroundMode, type GroundShift,
} from '../packages/world/src/index';
import { spawnFor } from '../apps/server/src/sim';

const seed = hashSeed('society');
const spawn = spawnFor(seed);
const tileArea = WORLD.TILE_METRES * WORLD.TILE_METRES;

/**
 * The record the server would write for one press of the brush, with the plane,
 * the rake's bias and the volume filled in by the same functions the server
 * fills them with. A measure that skipped them would measure a different act —
 * a `fill` without its plane lifts nothing and only digs its pit.
 */
function act(mode: GroundMode, radiusTiles: number, depthM: number, spreadTiles: number, cx = spawn.x, cy = spawn.y): GroundShift {
  const stroke = strokeTiles([cx - radiusTiles, cy, cx + radiusTiles, cy]);
  const cells = brushCells(stroke, radiusTiles, 'disc');
  const probe: GroundShift = {
    id: 'measure', x: cx, y: cy, radiusTiles, dropM: depthM, spreadTiles,
    tick: 0, by: 'measure', cells, mode,
  };
  const plane = groundPlaneOf(mode, seed, [], cells);
  if (plane != null) probe.planeM = plane;
  if (mode === 'smooth') {
    probe.strength = PLAYER.BRUSH_STRENGTH;
    probe.biasM = groundBiasOf(seed, [], cells);
  }
  probe.volumeM3 = shiftVolumeM3(seed, [], probe);
  return probe;
}

console.log(`world seed ${seed}, spawn ${spawn.x},${spawn.y} at ${heightWith(seed, spawn.x, spawn.y).toFixed(1)} m`);
console.log(`tile ${WORLD.TILE_METRES} m, sea level ${WORLD.SEA_LEVEL_M} m, lake minimum ${WORLD.LAKE_MIN_DEPTH_M} m`);
console.log('');

for (const preset of PLAYER.GROUND_PRESETS) {
  const probe = act(preset.mode, preset.radiusTiles, preset.depthM, preset.spreadTiles);
  const shape = groundShapeOf(seed, probe);
  const volume = shiftVolumeM3(seed, [], probe);
  const t0 = process.hrtime.bigint();
  const water = basinOf(seed, [], probe);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  const tiles = (probe.cells?.length ?? 0) / 2;
  console.log(
    `${preset.id.padEnd(8)} ${preset.mode.padEnd(6)} r ${String(preset.radiusTiles).padStart(2)} d ${String(preset.depthM).padStart(2)} m`
    + ` | ${String(tiles).padStart(4)} tiles ${String(Math.round(tiles * tileArea)).padStart(7)} m2`
    + ` | ${String(Math.round(volume)).padStart(6)} m3 (${Math.round(volume / PLAYER.SHIFT_BUDGET_M3_PER_DAY * 100)}% of a day)`
    + ` | water ${water.kind ?? 'none'} ${water.maxDepthM} m`
    + ` wet ${(water.wetShare * 100).toFixed(0)}% flooded ${(water.floodedShare * 100).toFixed(0)}%`
    + ` | ${ms.toFixed(0)} ms`,
  );
  // The deposit is the other end of the act; print where it lies for the two
  // that carry matter, so the ring the map used to draw is replaced by a fact.
  if (shape.depositR > 0) {
    const dx = Math.round(shape.depositX);
    const dy = Math.round(shape.depositY);
    console.log(`         deposit ${dx},${dy} r ${Math.round(shape.depositR)} tiles at ${heightWith(seed, dx, dy).toFixed(1)} m`
      + ` -> ${waterAt(seed, dx, dy, undefined, [probe]).kind ?? 'dry'} after`);
  }
}

console.log('');
// A lake's bed, deepened and then reclaimed: the two acts that used to be
// refused on wet ground, measured where the water already is.
let lakeAt: { x: number; y: number; depth: number } | null = null;
for (let r = 2; r <= 60 && !lakeAt; r++) {
  for (let a = 0; a < 24; a++) {
    const x = Math.round(spawn.x + Math.cos((a / 24) * Math.PI * 2) * r);
    const y = Math.round(spawn.y + Math.sin((a / 24) * Math.PI * 2) * r);
    const w = waterAt(seed, x, y);
    if (w.kind === 'lake' && w.depth > 1.5) { lakeAt = { x, y, depth: w.depth }; break; }
  }
}
if (!lakeAt) {
  console.log('no lake within 60 tiles of the spawn to measure a bed on');
} else {
  console.log(`lake at ${lakeAt.x},${lakeAt.y}, ${lakeAt.depth.toFixed(1)} m of water`);
  for (const mode of ['dig', 'fill'] as GroundMode[]) {
    const probe = act(mode, 4, mode === 'dig' ? 4 : 0, 8, lakeAt.x, lakeAt.y);
    const t0 = process.hrtime.bigint();
    const water = basinOf(seed, [], probe);
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    console.log(`  ${mode.padEnd(4)} on the bed: water ${water.kind ?? 'none'} ${water.maxDepthM} m`
      + ` wet ${(water.wetShare * 100).toFixed(0)}% flooded ${(water.floodedShare * 100).toFixed(0)}%`
      + ` drained ${(water.drainedShare * 100).toFixed(0)}% | ${ms.toFixed(0)} ms`);
  }
}
