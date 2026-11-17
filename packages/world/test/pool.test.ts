import { describe, expect, it } from 'vitest';
import {
  PLAYER, WORLD, basinAt, brushCells, drainFrom, groundShapeOf, hashSeed, heightWith,
  poolAt, poolLine, pourInto, strokeTiles, waterAt,
  type GroundShift,
} from '../src/index';

/**
 * The hand that carries water.
 *
 * Every test here is a measurement against the field, never against a constant:
 * a pour is right when `waterAt` — the one reader of water the tiles, the
 * bodies and the map all use — reports water standing at the level the record
 * states, and when the volume it says it holds is the volume that level and
 * that ground actually hold. A drain is right when the water is gone from a
 * ground it was on and the level it fell to is the level the record states.
 *
 * The first thing the tests had to learn is the world's, not the tool's: a
 * scrape on a slope holds nothing, because the water leaves over the lowest
 * pass. So the search below is for ground that really closes — and the fact
 * that it has to be searched for is the mechanism working.
 */
const SEED = hashSeed('society');
const SPAWN = { x: -3744, y: -864 };
const TILE_M2 = WORLD.TILE_METRES * WORLD.TILE_METRES;

function stroke(cx: number, cy: number, radius: number): number[] {
  return brushCells(strokeTiles([cx - radius, cy, cx + radius, cy]), radius, 'disc');
}

/** A bowl dug by the hand. */
function dugBowl(cx: number, cy: number, radius: number, depth: number): GroundShift {
  return {
    id: `bowl-${cx}-${cy}`, x: cx, y: cy, radiusTiles: radius, dropM: depth, spreadTiles: 8,
    tick: 0, by: 'test', cells: stroke(cx, cy, radius), mode: 'dig', volumeM3: 0,
  };
}

/** The record a pour or a drain leaves, exactly as the server writes it. */
function waterRecord(
  verb: 'pour' | 'drain',
  cells: number[],
  ground: readonly GroundShift[],
  volumeM3: number,
  cx: number,
  cy: number,
  id = 'water-test',
): GroundShift | null {
  const measured = verb === 'pour'
    ? pourInto(SEED, ground, cells, volumeM3)
    : drainFrom(SEED, ground, cells, volumeM3);
  if (!measured) return null;
  const pool = poolLine(verb, measured);
  const covered = measured.cells && measured.cells.length ? measured.cells : cells;
  return {
    id, x: cx, y: cy, radiusTiles: 4, dropM: 0, spreadTiles: 0,
    tick: 0, by: 'test', cells: covered, mode: verb, pool,
    volumeM3: verb === 'pour' ? pool.heldM3 + pool.spilledM3 : pool.removedM3,
  };
}

/** Ground near the spawn that really closes: the search is the mechanism. */
function closedHollow(): { x: number; y: number; bowl: GroundShift; cells: number[] } {
  for (let r = 0; r <= 40; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const cx = SPAWN.x + dx * 3;
        const cy = SPAWN.y + dy * 3;
        const bowl = dugBowl(cx, cy, 5, 10);
        const cells = stroke(cx, cy, 4);
        const poured = pourInto(SEED, [bowl], cells, 20_000);
        if (poured.heldM3 > 1_000) return { x: cx, y: cy, bowl, cells };
      }
    }
  }
  throw new Error('no closed hollow found near the spawn');
}

describe('the water the hand carries', () => {
  const hollow = closedHollow();

  it('a pour stands where the ground holds it, and waterAt says so', () => {
    const pour = waterRecord('pour', hollow.cells, [hollow.bowl], 20_000, hollow.x, hollow.y)!;
    const cells = pour.cells!;
    const pool = pour.pool!;
    expect(pool.heldM3).toBeGreaterThan(1_000);
    expect(pool.surfaceM).toBeLessThanOrEqual(pool.rimM + 1e-6);
    expect(pool.surfaceM).toBeGreaterThan(pool.bedM);

    const after = [hollow.bowl, pour];
    let wet = 0;
    let deepest = 0;
    for (let i = 0; i < cells.length; i += 2) {
      const seen = waterAt(SEED, cells[i], cells[i + 1], undefined, after);
      if (!seen.kind) continue;
      wet++;
      expect(seen.surface).toBeCloseTo(pool.surfaceM, 6);
      if (seen.depth > deepest) deepest = seen.depth;
    }
    expect(wet).toBeGreaterThan(10);
    expect(deepest).toBeCloseTo(pool.surfaceM - pool.bedM, 1);

    // The volume the record states is the volume that level and that ground hold.
    let held = 0;
    for (let i = 0; i < cells.length; i += 2) {
      const h = heightWith(SEED, cells[i], cells[i + 1], after);
      if (h < pool.surfaceM) held += pool.surfaceM - h;
    }
    expect(held * TILE_M2).toBeCloseTo(pool.heldM3, 0);
  });

  it('the ledger closes: what stands plus what ran off is what the hand poured', () => {
    const poured = pourInto(SEED, [hollow.bowl], hollow.cells, 20_000);
    expect(poured.heldM3 + poured.spilledM3).toBeCloseTo(20_000, 0);
    // Whatever the ground does with it, the ledger of the hand is closed: every
    // cubic metre it poured either stands or has left, and none is invented.
    for (const spot of [[SPAWN.x + 90, SPAWN.y + 60], [SPAWN.x - 40, SPAWN.y - 70], [SPAWN.x, SPAWN.y + 30]]) {
      const poured = pourInto(SEED, [], stroke(spot[0], spot[1], 3), 5_000);
      expect(poured.spilledM3 + poured.heldM3).toBeCloseTo(5_000, 0);
      expect(poured.surfaceM).toBeLessThanOrEqual(poured.rimM + 1e-6);
    }
  });

  it('a drain takes the water away and leaves a dry bed, and the record says from where to where', () => {
    const pour = waterRecord('pour', hollow.cells, [hollow.bowl], 20_000, hollow.x, hollow.y)!;
    const cells = pour.cells!;
    let wetBefore = 0;
    for (let i = 0; i < cells.length; i += 2) {
      if (waterAt(SEED, cells[i], cells[i + 1], undefined, [hollow.bowl, pour]).kind) wetBefore++;
    }
    expect(wetBefore).toBeGreaterThan(10);

    const drain = waterRecord('drain', hollow.cells, [hollow.bowl, pour], 20_000, hollow.x, hollow.y, 'drain')!;
    const pool = drain.pool!;
    expect(pool.removedM3).toBeGreaterThan(0);
    expect(pool.surfaceM).toBeLessThanOrEqual(pool.tookFromM ?? Infinity);

    const after = [hollow.bowl, pour, drain];
    let wetAfter = 0;
    for (let i = 0; i < cells.length; i += 2) {
      if (waterAt(SEED, cells[i], cells[i + 1], undefined, after).kind) wetAfter++;
    }
    expect(wetAfter).toBe(0);
    expect(pool.heldM3).toBe(0);
  });

  it('the water moves no ground: the elevation field is the same before and after', () => {
    const pour = waterRecord('pour', hollow.cells, [hollow.bowl], 10_000, hollow.x, hollow.y)!;
    for (let i = 0; i < hollow.cells.length; i += 2) {
      const a = heightWith(SEED, hollow.cells[i], hollow.cells[i + 1], [hollow.bowl]);
      const b = heightWith(SEED, hollow.cells[i], hollow.cells[i + 1], [hollow.bowl, pour]);
      expect(b).toBe(a);
    }
    const shape = groundShapeOf(SEED, pour);
    expect(shape.bowlDepthM).toBe(0);
    expect(shape.volumeM3).toBe(pour.volumeM3);
    expect(poolAt([pour], pour.cells![0], pour.cells![1])?.surfaceM).toBeCloseTo(pour.pool!.surfaceM, 6);
  });

  it('two records on the same ground: the later one decides, and a replay is the same water', () => {
    const first = waterRecord('pour', hollow.cells, [hollow.bowl], 20_000, hollow.x, hollow.y, 'p1')!;
    const second = waterRecord('drain', hollow.cells, [hollow.bowl, first], 6_000, hollow.x, hollow.y, 'p2')!;
    const ground = [hollow.bowl, first, second];
    const x = first.cells![0];
    const y = first.cells![1];
    expect(waterAt(SEED, x, y, undefined, ground)).toEqual(waterAt(SEED, x, y, undefined, ground));
    expect(poolAt(ground, x, y)?.verb).toBe('drain');
  });

  it('the shore is the pass and not the nearest low ground', () => {
    // A bowl whose rim stands above it holds water even with the sea within the
    // ring the hand looks at: a wall between the two is not a shore.
    const basin = basinAt(SEED, [hollow.bowl], hollow.cells);
    expect(basin.rimM).toBeGreaterThan(basin.bedM + WORLD.LAKE_MIN_DEPTH_M);
    expect(basin.capacityM3).toBeGreaterThan(1_000);
  });

  it('the volumes the hand offers itself are volumes the world accepts', () => {
    for (const preset of PLAYER.WATER_PRESETS) {
      expect(preset.volumeM3).toBeGreaterThanOrEqual(PLAYER.WATER_VOLUME_MIN_M3);
      expect(preset.volumeM3).toBeLessThanOrEqual(PLAYER.WATER_VOLUME_MAX_M3);
      expect(preset.volumeM3).toBeLessThanOrEqual(PLAYER.SHIFT_BUDGET_M3_PER_DAY);
    }
  });
});
