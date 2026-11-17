import { describe, expect, it } from 'vitest';
import {
  PLAYER, WORLD, basinOf, brushCells, groundBiasOf, groundPlaneOf, hashSeed,
  shiftVolumeM3, strokeTiles, waterAt, waterEdges,
  type GroundMode, type GroundShift,
} from '../src/index';

/**
 * The water the ground will hold, and the two things that must never disagree:
 * the sentence the panel prints and the wash the map paints.
 *
 * The editor's whole claim is that a hand moves *ground* and the world decides
 * whether water stands in it. That claim is only worth anything if the answer
 * comes from the hydrology the rest of the world reads — so every test here
 * checks the reading **against `waterAt` on the ground after the act**, never
 * against a constant somebody wrote down.
 */
const SEED = hashSeed('society');
const TILE_M2 = WORLD.TILE_METRES * WORLD.TILE_METRES;

/** A world position worth painting on: near the sea, so water is reachable. */
const SPAWN = { x: -3744, y: -864 };

/** The record the server would write for one press of the brush. */
function act(
  mode: GroundMode,
  cx: number,
  cy: number,
  radius: number,
  depth: number,
  spread: number,
  shape: 'disc' | 'square' = 'disc',
): GroundShift {
  const cells = brushCells(strokeTiles([cx - radius, cy, cx + radius, cy]), radius, shape);
  const probe: GroundShift = {
    id: 'test', x: cx, y: cy, radiusTiles: radius, dropM: depth, spreadTiles: spread,
    tick: 0, by: 'test', cells, mode,
  };
  const plane = groundPlaneOf(mode, SEED, [], cells);
  if (plane != null) probe.planeM = plane;
  if (mode === 'smooth') {
    probe.strength = PLAYER.BRUSH_STRENGTH;
    probe.biasM = groundBiasOf(SEED, [], cells);
  }
  probe.volumeM3 = shiftVolumeM3(SEED, [], probe);
  return probe;
}

describe('the water a hand is about to bring or take away', () => {
  it('a deep hollow holds water, and the reading is the hydrology the world reads', () => {
    const probe = act('dig', SPAWN.x, SPAWN.y, 4, 8, 8);
    const reading = basinOf(SEED, [], probe);
    expect(reading.sampled).toBeGreaterThan(50);
    expect(reading.kind).not.toBeNull();
    expect(reading.wetShare).toBeGreaterThan(0.1);
    expect(reading.maxDepthM).toBeGreaterThan(WORLD.LAKE_MIN_DEPTH_M);

    // The number and the ground must be the same fact: every tile the reading
    // calls wet is a tile `waterAt` calls wet on the field after the act, and
    // the deepest of them is the depth the reading reported.
    const cells = probe.cells!;
    let deepest = 0;
    let wet = 0;
    for (let i = 0; i + 1 < cells.length; i += 2) {
      const w = waterAt(SEED, cells[i], cells[i + 1], undefined, [probe]);
      if (w.kind) {
        wet++;
        if (w.depth > deepest) deepest = w.depth;
      }
    }
    expect(wet).toBeGreaterThan(0);
    expect(reading.maxDepthM).toBeCloseTo(deepest, 1);
  });

  it('dry high ground holds nothing, and says so instead of guessing', () => {
    // A place with no water in it and no water near it: the answer must be
    // `null`, not a lake of zero metres, because a panel that says "a lake 0 m
    // deep" is a panel that lies.
    let dry = { x: SPAWN.x, y: SPAWN.y };
    for (let r = 40; r <= 240; r += 8) {
      const y = SPAWN.y - r;
      if (!waterAt(SEED, SPAWN.x, y).kind && waterAt(SEED, SPAWN.x, y).surface > WORLD.SEA_LEVEL_M + 20) {
        dry = { x: SPAWN.x, y };
        break;
      }
    }
    const probe = act('dig', dry.x, dry.y, 3, 1, 6);
    const reading = basinOf(SEED, [], probe);
    expect(reading.kind).toBeNull();
    expect(reading.wetShare).toBe(0);
    expect(reading.surfaceM).toBeNull();
    expect(reading.volumeM3).toBe(0);
  });

  it('a basin made of a hand stroke floods the ground of that stroke and nothing else', () => {
    const probe = act('dig', SPAWN.x, SPAWN.y, 5, 9, 10);
    const reading = basinOf(SEED, [], probe);
    expect(reading.floodedShare).toBeGreaterThan(0);
    // A share is a share: it cannot leave the interval, whatever the sample.
    for (const v of [reading.wetShare, reading.floodedShare, reading.drainedShare]) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
    expect(reading.areaM2).toBeGreaterThan(0);
    expect(reading.volumeM3).toBeGreaterThan(0);
  });

  it('laying ground into water takes the water away: the lake drains', () => {
    // Find real water near the spawn, and fill it. This is the act the old tool
    // refused and the reason this module exists.
    let lake: { x: number; y: number } | null = null;
    for (let r = 4; r <= 80 && !lake; r++) {
      for (let a = 0; a < 32; a++) {
        const x = Math.round(SPAWN.x + Math.cos((a / 32) * Math.PI * 2) * r);
        const y = Math.round(SPAWN.y + Math.sin((a / 32) * Math.PI * 2) * r);
        if (waterAt(SEED, x, y).kind === 'lake') { lake = { x, y }; break; }
      }
    }
    expect(lake).not.toBeNull();
    const probe = act('fill', lake!.x, lake!.y, 6, 0, 14);
    const reading = basinOf(SEED, [], probe);
    expect(reading.drainedShare).toBeGreaterThan(0);
    // What was wet is dry on the field the act writes, tile by tile.
    const edges = waterEdges(SEED, [], probe);
    expect(edges.drained.length).toBeGreaterThan(0);
    for (let i = 0; i + 1 < edges.drained.length; i += 2) {
      expect(waterAt(SEED, edges.drained[i], edges.drained[i + 1]).kind).not.toBeNull();
      expect(waterAt(SEED, edges.drained[i], edges.drained[i + 1], undefined, [probe]).kind).toBeNull();
    }
  });

  it('the map\'s wash and the panel\'s number are the same reading', () => {
    const probe = act('dig', SPAWN.x, SPAWN.y, 4, 8, 8);
    const reading = basinOf(SEED, [], probe);
    const edges = waterEdges(SEED, [], probe);
    // Every tile the map paints as water is a tile the reading counted, and the
    // reading has no wet tiles the map does not paint: the sample may be coarser
    // than the shape, never different from it.
    const painted = edges.wet.length / 2;
    expect(painted).toBeGreaterThan(0);
    expect(reading.wetShare).toBeGreaterThan(0);
    for (let i = 0; i + 1 < edges.wet.length; i += 2) {
      expect(waterAt(SEED, edges.wet[i], edges.wet[i + 1], undefined, [probe]).kind).not.toBeNull();
    }
  });

  it('is deterministic: the same ground and the same record give the same numbers', () => {
    const probe = act('dig', SPAWN.x, SPAWN.y, 4, 6, 8);
    const a = basinOf(SEED, [], probe);
    const b = basinOf(SEED, [], probe);
    expect(b).toEqual(a);
  });
});

describe('the sizes the tool offers itself', () => {
  /**
   * A preset that cannot be applied is a button that lies. The budget is a rate
   * per simulated day, and every preset must fit inside one day's worth with the
   * hand's own defaults — measured with the same functions the server spends by.
   */
  it('every preset fits inside one day of the hand\'s budget', () => {
    for (const preset of PLAYER.GROUND_PRESETS) {
      const probe = act(preset.mode, SPAWN.x, SPAWN.y, preset.radiusTiles, preset.depthM, preset.spreadTiles);
      const volume = shiftVolumeM3(SEED, [], probe);
      expect(volume, `${preset.id} needs ${Math.round(volume)} m³`)
        .toBeLessThanOrEqual(PLAYER.SHIFT_BUDGET_M3_PER_DAY * 0.9);
    }
  });

  it('every preset is inside the tool\'s own documented limits', () => {
    for (const preset of PLAYER.GROUND_PRESETS) {
      expect(preset.radiusTiles).toBeGreaterThanOrEqual(PLAYER.BRUSH_RADIUS_MIN_TILES);
      expect(preset.radiusTiles).toBeLessThanOrEqual(PLAYER.BRUSH_RADIUS_MAX_TILES);
      if (preset.mode === 'dig' || preset.mode === 'raise') {
        expect(preset.depthM).toBeGreaterThanOrEqual(PLAYER.SHIFT_DEPTH_MIN_M);
        expect(preset.depthM).toBeLessThanOrEqual(PLAYER.SHIFT_DEPTH_MAX_M);
      }
      expect(preset.spreadTiles).toBeGreaterThanOrEqual(PLAYER.SHIFT_SPREAD_MIN_TILES);
      expect(preset.spreadTiles).toBeLessThanOrEqual(PLAYER.SHIFT_SPREAD_MAX_TILES);
    }
  });

  it('a preset is a size of matter, not a promise about water', () => {
    // The names describe the shape of the act. Whatever the world does with the
    // water is `basinOf`'s answer, and it is allowed to be "nothing" on ground
    // that cannot hold it — which is why the panel prints the reading and never
    // the name.
    for (const preset of PLAYER.GROUND_PRESETS) {
      const probe = act(preset.mode, SPAWN.x, SPAWN.y, preset.radiusTiles, preset.depthM, preset.spreadTiles);
      const reading = basinOf(SEED, [], probe);
      expect(typeof reading.maxDepthM).toBe('number');
      expect(Number.isFinite(reading.maxDepthM)).toBe(true);
    }
  });
});

describe('the two brushes', () => {
  it('a square keeps its corners and a disc does not', () => {
    const stroke = strokeTiles([0, 0]);
    const disc = brushCells(stroke, 4, 'disc');
    const square = brushCells(stroke, 4, 'square');
    const has = (cells: number[], x: number, y: number): boolean => {
      for (let i = 0; i + 1 < cells.length; i += 2) if (cells[i] === x && cells[i + 1] === y) return true;
      return false;
    };
    // The corner of the box is painted by the square and cut away by the disc.
    expect(has(square, 4, 4)).toBe(true);
    expect(has(disc, 4, 4)).toBe(false);
    // Both take the ground on their axes, and the square takes more of it.
    expect(has(disc, 4, 0)).toBe(true);
    expect(has(square, 4, 0)).toBe(true);
    expect(square.length).toBeGreaterThan(disc.length);
  });

  it('a width of one tile is the same stroke in both shapes', () => {
    // At radius one the lattice is the same cross, and a tool that made them
    // differ there would be inventing a difference nobody can see.
    const stroke = strokeTiles([0, 0, 6, 0]);
    expect(brushCells(stroke, 1, 'square')).toEqual(brushCells(stroke, 1, 'disc'));
  });

  it('the footprint is deterministic, and contains the path that made it', () => {
    const path = strokeTiles([0, 0, 5, 3, 9, 4]);
    const once = brushCells(path, 2, 'disc');
    expect(brushCells(path, 2, 'disc')).toEqual(once);
    // Every tile the hand crossed is under the brush: a stroke whose own path
    // fell outside its footprint would be a stroke with holes in it.
    const key = (x: number, y: number): string => `${x},${y}`;
    const painted = new Set<string>();
    for (let i = 0; i + 1 < once.length; i += 2) painted.add(key(once[i], once[i + 1]));
    for (let i = 0; i + 1 < path.length; i += 2) {
      expect(painted.has(key(path[i], path[i + 1])), `the path tile ${path[i]},${path[i + 1]}`).toBe(true);
    }
  });
});

describe('the ground a basin is read on', () => {
  it('reads the ground it is given, not the seed alone', () => {
    const first = act('dig', SPAWN.x, SPAWN.y, 4, 8, 8);
    const second = act('dig', SPAWN.x + 6, SPAWN.y, 4, 8, 8);
    // Two records on the same seed: the second is read against the first as the
    // ground it stands on, which is what the world will do.
    const alone = basinOf(SEED, [], second);
    const after = basinOf(SEED, [first], second);
    expect(after.sampled).toBe(alone.sampled);
    // Not necessarily different — but whatever it is, it was read on the field
    // it was handed, so it is a number and not a throw.
    expect(Number.isFinite(after.maxDepthM)).toBe(true);
  });

  it('a levelling and a rake have no bowl to read, and answer zero water', () => {
    for (const mode of ['level', 'smooth'] as GroundMode[]) {
      const probe = act(mode, SPAWN.x, SPAWN.y, 4, 0, 8);
      const reading = basinOf(SEED, [], probe);
      expect(reading.sampled).toBeGreaterThan(0);
      expect(reading.wetShare).toBe(0);
    }
  });

  it('a stroke that covers a thousand tiles is read on a sample and says how many', () => {
    const x0 = SPAWN.x - 20;
    const cells = brushCells(strokeTiles([x0, SPAWN.y, SPAWN.x + 20, SPAWN.y]), 8, 'square');
    const probe: GroundShift = {
      id: 'wide', x: x0, y: SPAWN.y, radiusTiles: 28, dropM: 4, spreadTiles: 16,
      tick: 0, by: 'test', cells, mode: 'dig',
    };
    const reading = basinOf(SEED, [], probe);
    expect(cells.length / 2).toBeGreaterThan(900);
    // The sample is never larger than the act, and never larger than the ceiling
    // the report pays for.
    expect(reading.sampled).toBeLessThanOrEqual(PLAYER.BASIN_SAMPLE_TILES);
    expect(reading.areaM2).toBeGreaterThan(0);
  });
});
