import { groundShapeOf, type GroundShift } from './ground';
import { waterAt } from './hydrology';
import { PLAYER, WORLD } from './params';
import type { WaterSample } from './biomes';

/**
 * What the water will do to the ground a hand is about to move.
 *
 * This module exists because of a question the tool could not answer. A hand
 * can take ground down and the world fills the hollow with water — or it can
 * lay ground into a lake and the lake is gone — and until this file there was
 * no way to know *which* before pressing. The map promised a depth and the
 * water did something else, which is the same class of bug as a preview that
 * promises a terrace the act does not build.
 *
 * The answer is not a second hydrology. It is **the** hydrology, asked with the
 * act already in the ground: `waterAt` is the one function the tiles, the
 * bodies, the flora and the map all read, and this reads nothing else. If the
 * water of a basin is a property of the elevation field, then a basin that has
 * not been dug yet can be asked about by handing the field the record that is
 * about to be written.
 *
 * Three deliberate properties:
 *
 * - **It is a sample, and it says so.** A whole basin costs a hydrology block
 *   (~105 ms measured on the reference host), so the report reads at most
 *   `PLAYER.BASIN_SAMPLE_TILES` tiles of the act's own ground and reports how
 *   many it read. A share is exact on a sample; a count of flooded tiles is
 *   not, and a report must not claim a precision it did not pay for.
 * - **The act's own ground, and nothing else.** The question is *what happens
 *   to the ground I am about to move*, so the rim of a lake two tiles outside
 *   the stroke is not counted. That also keeps the answer stable while the hand
 *   drags: the footprint grows, the old tiles keep their answer.
 * - **No thresholds of its own.** Water is water because `waterAt` says so; a
 *   lake is a lake because the flood filled it above `LAKE_MIN_DEPTH_M`. There
 *   is no second definition of "wet" anywhere in this file.
 */
export interface BasinReading {
  /** Tiles of the act's own ground the report read. */
  sampled: number;
  /** Square metres of the act's own ground, from the sample. */
  areaM2: number;
  /** Share of that ground that will stand under water after the act, 0..1. */
  wetShare: number;
  /** Share that is dry now and wet after — a lake, a river reach, the sea. */
  floodedShare: number;
  /** Share that is wet now and dry after — a lake drained, a shore reclaimed. */
  drainedShare: number;
  /** Metres of water at the deepest sampled tile after the act; 0 when dry. */
  maxDepthM: number;
  /** The surface the deepest of that water stands at, in metres. */
  surfaceM: number | null;
  /** What that water is. `null` when the act's ground stays dry. */
  kind: 'sea' | 'lake' | 'river' | null;
  /** Cubic metres of water the act's own ground will hold after the act. */
  volumeM3: number;
}

/**
 * The two edges of the same reading, tile by tile, for the map to paint.
 *
 * `basinOf` answers a hand in numbers and does it on a sample; a map that
 * promises the water has to do it at the resolution it draws. Both read
 * `waterAt` and nothing else, so the wash under the brush and the sentence
 * beside it cannot disagree — the sample is the number, this is the shape.
 */
export function waterEdges(
  seed: number,
  shifts: readonly GroundShift[] | undefined,
  probe: GroundShift,
): { wet: number[]; drained: number[] } {
  const after = [...(shifts ?? []), probe];
  const wet: number[] = [];
  const drained: number[] = [];
  const cells = probe.cells && probe.cells.length >= 2 ? probe.cells : null;
  if (!cells) return { wet, drained };
  for (let i = 0; i + 1 < cells.length; i += 2) {
    const x = cells[i];
    const y = cells[i + 1];
    const was = waterAt(seed, x, y, undefined, shifts);
    const now = waterAt(seed, x, y, undefined, after);
    if (now.kind) wet.push(x, y);
    else if (was.kind) drained.push(x, y);
  }
  return { wet, drained };
}

/** The tiles of an act: what the hand painted, or the bowl of an older record. */
function footprintBox(seed: number, probe: GroundShift): { minX: number; minY: number; maxX: number; maxY: number } {
  if (probe.cells && probe.cells.length >= 2) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i + 1 < probe.cells.length; i += 2) {
      const x = probe.cells[i];
      const y = probe.cells[i + 1];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    return { minX, minY, maxX, maxY };
  }
  const shape = groundShapeOf(seed, probe);
  return {
    minX: Math.floor(shape.bowlX - shape.bowlR),
    minY: Math.floor(shape.bowlY - shape.bowlR),
    maxX: Math.ceil(shape.bowlX + shape.bowlR),
    maxY: Math.ceil(shape.bowlY + shape.bowlR),
  };
}

/** Whether a tile is inside the act's own ground, on the act's own footprint. */
function painted(probe: GroundShift, x: number, y: number): boolean {
  if (!probe.cells || probe.cells.length < 2) return true;
  for (let i = 0; i + 1 < probe.cells.length; i += 2) {
    if (probe.cells[i] === x && probe.cells[i + 1] === y) return true;
  }
  return false;
}

/**
 * What the water does to the ground of one act, on the field as it stands.
 *
 * `shifts` is the moved ground the world already has (the ground the hand is
 * looking at); `probe` is the record about to be written. Both are read by the
 * same functions the act itself will use, so the answer cannot drift from the
 * act — and a replay, which reads the same two, gets the same answer.
 */
export function basinOf(
  seed: number,
  shifts: readonly GroundShift[] | undefined,
  probe: GroundShift,
): BasinReading {
  const box = footprintBox(seed, probe);
  const width = box.maxX - box.minX + 1;
  const height = box.maxY - box.minY + 1;
  // The stride is the resolution of the *report*: above the sample ceiling the
  // box is read on a grid, which is the same measurement over fewer tiles.
  const stride = Math.max(1, Math.ceil(Math.sqrt((width * height) / PLAYER.BASIN_SAMPLE_TILES)));
  const after = [...(shifts ?? []), probe];
  const tileArea = WORLD.TILE_METRES * WORLD.TILE_METRES;

  let sampled = 0;
  let wet = 0;
  let flooded = 0;
  let drained = 0;
  let maxDepth = 0;
  let volume = 0;
  let surface: number | null = null;
  let kind: BasinReading['kind'] = null;

  const density = Math.max(1, stride * stride);

  for (let y = box.minY; y <= box.maxY; y += stride) {
    for (let x = box.minX; x <= box.maxX; x += stride) {
      // A strided read must not wander outside the ground the hand moved: the
      // box of a stroke is mostly empty and the footprint is the act.
      const inside = probe.cells && probe.cells.length >= 2 ? painted(probe, x, y) : true;
      if (!inside) continue;
      sampled++;
      const was: WaterSample = waterAt(seed, x, y, undefined, shifts);
      const now: WaterSample = waterAt(seed, x, y, undefined, after);
      // Each read stands for `density` tiles of the box, so a share is exact
      // and a volume is the sample's own, doubled up by the stride.
      if (was.kind) drained += was.kind && !now.kind ? density : 0;
      if (now.kind) {
        wet += density;
        if (!was.kind) flooded += density;
        volume += now.depth * density * tileArea;
        if (now.depth > maxDepth) {
          maxDepth = now.depth;
          surface = now.surface;
          kind = now.kind;
        }
      }
    }
  }

  const real = sampled * density;
  return {
    sampled,
    areaM2: Math.round(real * tileArea),
    wetShare: real > 0 ? wet / real : 0,
    floodedShare: real > 0 ? flooded / real : 0,
    drainedShare: real > 0 ? drained / real : 0,
    maxDepthM: Math.round(maxDepth * 100) / 100,
    surfaceM: surface == null ? null : Math.round(surface * 10) / 10,
    kind,
    volumeM3: Math.round(volume),
  };
}
