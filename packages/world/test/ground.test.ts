import { describe, expect, it } from 'vitest';
import {
  BODY, BodyWorld, WORLD, brushCells, clearHydrologyCache, findSpawn, generateChunk, groundBiasOf, groundDeltaAt, groundMovesAt,
  groundPlaneOf, shiftVolumeM3,
  groundShapeOf, groundSignature, heightAt, heightWith, levelOfHeight, shiftCoversAt, strokeTiles, tileAt, waterAt,
  type GroundShift,
} from '../src/index';

/**
 * The ground can move, and the world reads the ground it stands on.
 *
 * What is proven here is physical, not cosmetic: matter is conserved on the
 * lattice the tiles live on, the moved ground joins the untouched ground with no
 * border, the material goes downhill on the planet's own field, and the tile,
 * the water, the walk and the air are all derived from the same records — so a
 * hill the hand moved is a hill the simulation climbs and drinks from, and not a
 * picture of one.
 */

const SEED = 1234;

function shift(over: Partial<GroundShift> = {}): GroundShift {
  const spawn = findSpawn(SEED);
  return {
    id: 'ground-test', x: spawn.x + 14, y: spawn.y + 6,
    radiusTiles: 8, dropM: 5, spreadTiles: 14, tick: 1_000, by: 'test',
    ...over,
  };
}

/** The lattice sum of the whole act: what left the bowl and what arrived. */
function latticeVolume(shifts: readonly GroundShift[]): number {
  const shape = groundShapeOf(SEED, shifts[0]);
  let sum = 0;
  for (let y = Math.floor(shape.minY); y <= shape.maxY; y++) {
    for (let x = Math.floor(shape.minX); x <= shape.maxX; x++) sum += groundDeltaAt(shifts, SEED, x, y);
  }
  return sum;
}

describe('matter is conserved, because a hand is not a creator', () => {
  it('removes exactly what it lays down, to the millimetre', () => {
    const s = shift();
    const shape = groundShapeOf(SEED, s);
    const sum = latticeVolume([s]);
    // The deposit's depth is the removed volume divided by its own footprint, on
    // the same integer lattice the tiles use: the sum is zero up to float noise,
    // not "approximately zero".
    expect(Math.abs(sum)).toBeLessThan(1e-3);
    expect(shape.volumeM3).toBeGreaterThan(1_000);
    // And the bowl is really a bowl: the centre goes down by exactly the depth.
    expect(groundDeltaAt([s], SEED, s.x, s.y)).toBeCloseTo(-s.dropM, 6);
    // Below sea level would be a sea, so the act is refused in the action layer;
    // the field itself is honest about the depth it was asked for.
    expect(heightWith(SEED, s.x, s.y, [s])).toBeCloseTo(heightAt(SEED, s.x, s.y) - s.dropM, 6);
  });

  it('has no border: the moved ground meets the untouched ground with a continuous slope', () => {
    const s = shift();
    const shape = groundShapeOf(SEED, s);
    // Exactly zero at the rim of each bell, wherever the other bell does not
    // reach: the two footprints may overlap (that is a slide, not a seam), but
    // the outermost ring of the whole act is exactly the untouched ground.
    const outside = (x: number, y: number): boolean =>
      Math.hypot(x - shape.bowlX, y - shape.bowlY) > shape.bowlR
      && Math.hypot(x - shape.depositX, y - shape.depositY) > shape.depositR;
    let rims = 0;
    for (const angle of [0, 0.7, 1.4, 2.1, 2.8, 3.5, 4.2, 4.9, 5.6]) {
      const rx = shape.bowlX + Math.cos(angle) * shape.bowlR;
      const ry = shape.bowlY + Math.sin(angle) * shape.bowlR;
      if (outside(rx, ry)) {
        expect(groundDeltaAt([s], SEED, rx, ry)).toBeCloseTo(0, 9);
        rims++;
      }
      const dx = shape.depositX + Math.cos(angle) * shape.depositR;
      const dy = shape.depositY + Math.sin(angle) * shape.depositR;
      if (outside(dx, dy)) {
        expect(groundDeltaAt([s], SEED, dx, dy)).toBeCloseTo(0, 9);
        rims++;
      }
    }
    expect(rims).toBeGreaterThanOrEqual(4);
    // And beyond the whole act there is nothing at all: the ground is the
    // planet's exactly, not "almost".
    for (const [x, y] of [
      [shape.minX, shape.bowlY], [shape.maxX, shape.bowlY],
      [shape.bowlX, shape.minY], [shape.bowlX, shape.maxY],
    ] as const) {
      expect(groundDeltaAt([s], SEED, x, y)).toBe(0);
    }
    // And the step from one tile to the next along a line through the bowl is
    // never a cliff: a border line would show up here as a jump of metres.
    let worst = 0;
    for (let d = 0; d < shape.bowlR * 2 + 4; d += 0.25) {
      const a = groundDeltaAt([s], SEED, shape.bowlX - shape.bowlR + d, shape.bowlY);
      const b = groundDeltaAt([s], SEED, shape.bowlX - shape.bowlR + d + 0.25, shape.bowlY);
      worst = Math.max(worst, Math.abs(a - b));
    }
    expect(worst).toBeLessThan(0.6);
  });

  it('lays the material on the lowest ground it can reach, and never on an earlier slide', () => {
    const s = shift({ radiusTiles: 10, spreadTiles: 16 });
    const shape = groundShapeOf(SEED, s);
    const here = heightAt(SEED, s.x, s.y);
    const there = heightAt(SEED, shape.depositX, shape.depositY);
    // Either the material ran to ground that is really lower (a slide), or it
    // stayed where it fell (a subsidence bowl): a deposit standing uphill of the
    // bowl it came from is not a physical act.
    if (there < here - 0.5) {
      expect(there).toBeLessThan(here);
      expect(Math.hypot(shape.depositX - s.x, shape.depositY - s.y)).toBeGreaterThan(shape.bowlR);
      // And it is the lowest of the directions it could have taken.
      const reach = Math.hypot(shape.depositX - s.x, shape.depositY - s.y);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const h = heightAt(SEED, s.x + Math.cos(a) * reach, s.y + Math.sin(a) * reach);
        expect(there).toBeLessThanOrEqual(h + 1e-9);
      }
    } else {
      expect(shape.depositX).toBeCloseTo(s.x, 9);
      expect(shape.depositY).toBeCloseTo(s.y, 9);
    }
    // A second slide does not steer the first: the shape of an act is a function
    // of the record and the seed, whatever else the hand has already done.
    const after = shift({ id: 'ground-later', x: s.x + 60, y: s.y + 40 });
    expect(groundShapeOf(SEED, s)).toEqual(shape);
    expect(groundShapeOf(SEED, after)).toEqual(groundShapeOf(SEED, after));
  });

  it('is the same ground twice: one record set, one landscape', () => {
    const s = shift();
    expect(groundSignature([])).toBe('');
    expect(groundSignature(undefined)).toBe('');
    expect(groundSignature([s])).not.toBe(groundSignature([]));
    expect(groundSignature([s])).toBe(groundSignature([{ ...s }]));
    expect(groundSignature([s])).not.toBe(groundSignature([{ ...s, dropM: s.dropM + 1 }]));
    expect(groundSignature([s])).not.toBe(groundSignature([{ ...s, id: 'other' }]));
    expect(heightWith(SEED, s.x, s.y, [s])).toBe(heightWith(SEED, s.x, s.y, [s]));
    // A tile that no act reaches is not even looked at.
    expect(groundMovesAt([s], SEED, s.x + 5_000, s.y)).toBe(false);
  });
});

describe('the tile, the water and the walk read the moved ground', () => {
  it('digs a bowl the tiles and the water both see', () => {
    clearHydrologyCache();
    const s = shift();
    const plain = tileAt(SEED, s.x, s.y);
    const moved = tileAt(SEED, s.x, s.y, [s]);
    expect(moved.height).toBeCloseTo(plain.height - s.dropM, 6);
    expect(moved.terrainHeight).toBeCloseTo(moved.height, 6);
    // A level is a drawn terrace of the height the world has, never of the height
    // it would have had.
    expect(moved.level).toBe(levelOfHeight(moved.height));
    expect(moved.level).toBeLessThan(plain.level);
    // A hole in flat ground holds water: the basin the hand dug is flooded by the
    // same priority flood that floods every other basin, and its surface is a
    // surface, not a sheet in the sky.
    const w = waterAt(SEED, s.x, s.y, moved.height, [s]);
    if (w.kind) {
      expect(w.surface).toBeGreaterThanOrEqual(moved.height - 1e-6);
      expect(w.surface - moved.height).toBeGreaterThan(0);
    }
    expect(moved.slope).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(moved.temperature)).toBe(true);
    // The same lapse rate as the planet's own field, in the direction the ground
    // went: a bowl is warmer than the hill it was cut from.
    expect(moved.temperature).toBeGreaterThan(plain.temperature - 1e-9);
  });

  it('never floats water above its bank anywhere in the moved ground', () => {
    clearHydrologyCache();
    const s = shift({ radiusTiles: 12, dropM: 8, spreadTiles: 18 });
    const shape = groundShapeOf(SEED, s);
    let sampled = 0;
    for (let y = Math.ceil(shape.minY); y <= shape.maxY; y += 2) {
      for (let x = Math.ceil(shape.minX); x <= shape.maxX; x += 2) {
        const tile = tileAt(SEED, x, y, [s]);
        if (!tile.water) continue;
        expect(tile.water.surface).toBeGreaterThanOrEqual(tile.height - 0.02);
        // The sea is one flat surface at sea level, at every elevation: a moved
        // coast cannot make the ocean stand in the air.
        if (tile.water.kind === 'sea') expect(tile.water.surface).toBeCloseTo(WORLD.SEA_LEVEL_M, 6);
        sampled++;
      }
    }
    expect(sampled).toBeGreaterThan(0);
  });

  it('draws the deposit as ground that stands higher, and keeps it dry', () => {
    const s = shift();
    const shape = groundShapeOf(SEED, s);
    const dx = Math.round(shape.depositX);
    const dy = Math.round(shape.depositY);
    expect(heightWith(SEED, dx, dy, [s])).toBeGreaterThan(heightAt(SEED, dx, dy));
    const tile = tileAt(SEED, dx, dy, [s]);
    expect(tile.height).toBeCloseTo(heightWith(SEED, dx, dy, [s]), 6);
    expect(tile.level).toBe(levelOfHeight(tile.height));
  });

  it('generates a chunk from the moved ground, tile for tile, with no seam at its border', () => {
    clearHydrologyCache();
    const s = shift({ radiusTiles: 12, dropM: 6, spreadTiles: 18 });
    const size = WORLD.CHUNK_TILES;
    const cx = Math.floor(s.x / size);
    const cy = Math.floor(s.y / size);
    const plain = generateChunk(SEED, cx, cy);
    const moved = generateChunk(SEED, cx, cy, [s]);
    const shape = groundShapeOf(SEED, s);
    let changed = 0;
    for (let k = 0; k < moved.tiles.length; k++) {
      const a = plain.tiles[k];
      const b = moved.tiles[k];
      if (a.height !== b.height) {
        changed++;
        // Every tile that differs is ground the act really reached.
        expect(a.x).toBeGreaterThanOrEqual(Math.floor(shape.minX));
        expect(a.x).toBeLessThanOrEqual(Math.ceil(shape.maxX));
      }
      // And every tile of the chunk is what a single-tile read says it is: the
      // halo keeps a chunk edge from sampling a different neighbour.
      if (Math.abs(b.x - s.x) < 24 && Math.abs(b.y - s.y) < 24) {
        expect(b.height).toBeCloseTo(tileAt(SEED, b.x, b.y, [s]).height, 6);
      }
    }
    expect(changed).toBeGreaterThan(0);
  });

  it('drops the band’s caches when the ground moves: a body stands on the new ground', () => {
    const s = shift();
    const world = new BodyWorld(SEED);
    const before = world.tile(s.x, s.y);
    world.water.cover(s.x, s.y, BODY.WATER_COVER_RADIUS_TILES);
    world.setShifts([s]);
    const after = world.tile(s.x, s.y);
    expect(after.height).toBeCloseTo(before.height - s.dropM, 6);
    // The same object is not handed back: the cache was dropped, not patched.
    expect(after).not.toBe(before);
  });
});

/**
 * The brush: the hand paints the ground instead of choosing a circle.
 *
 * What is proved here is the same physics as the circle tool — matter conserved,
 * no cliff of one tile, the planet deciding where the material runs — applied to
 * a footprint the hand drew, and the two properties a free stroke needs: a fast
 * drag leaves no gap, and the shape of the record is the shape the map drew.
 */

/** A painted act: the tiles of a stroke grown by the brush, on the spawn ground. */
function painted(points: number[], over: Partial<GroundShift> = {}): GroundShift {
  const spawn = findSpawn(SEED);
  const cells = brushCells(strokeTiles(points.map((v, i) => (i % 2 ? v + spawn.y : v + spawn.x))), 3);
  return shift({ cells, mode: 'dig', ...over });
}

/** The lattice sum of one act over the box its own shape reaches. */
function paintedVolume(s: GroundShift): number {
  const shape = groundShapeOf(SEED, s);
  let sum = 0;
  for (let y = Math.floor(shape.minY); y <= shape.maxY; y++) {
    for (let x = Math.floor(shape.minX); x <= shape.maxX; x++) sum += groundDeltaAt([s], SEED, x, y);
  }
  return sum;
}

describe('a painted footprint is a footprint, not a pile of clicks', () => {
  it('rasterises the line between two samples, so a fast drag leaves no gap', () => {
    const tiles = strokeTiles([0, 0, 12, 5]);
    expect(tiles.length).toBeGreaterThanOrEqual(2);
    // Every tile is one step from the next in both axes: no jump, no hole.
    for (let i = 2; i < tiles.length; i += 2) {
      const dx = Math.abs(tiles[i] - tiles[i - 2]);
      const dy = Math.abs(tiles[i + 1] - tiles[i - 1]);
      expect(Math.max(dx, dy)).toBeLessThanOrEqual(1);
    }
    // Both ends are part of the stroke, and the answer is sorted by (y, x).
    expect(tiles.slice(0, 2)).toEqual([0, 0]);
    expect(tiles.slice(-2)).toEqual([12, 5]);
    for (let i = 2; i < tiles.length; i += 2) {
      const before = tiles[i - 1] * 100_000 + tiles[i - 2];
      expect(tiles[i + 1] * 100_000 + tiles[i]).toBeGreaterThan(before);
    }
  });

  it('paints a band as wide as the brush, and the same stroke is the same cells', () => {
    const stroke = strokeTiles([0, 0, 6, 0]);
    const wide = brushCells(stroke, 3);
    const narrow = brushCells(stroke, 1);
    expect(wide.length).toBeGreaterThan(narrow.length);
    expect(brushCells(stroke, 3)).toEqual(wide);
    // A single point is a disc: the tiles above and below it are painted, the
    // corner of the square around it is not.
    const disc = brushCells([0, 0], 3);
    const has = (x: number, y: number): boolean => {
      for (let i = 0; i < disc.length; i += 2) if (disc[i] === x && disc[i + 1] === y) return true;
      return false;
    };
    expect(has(0, 3)).toBe(true);
    expect(has(3, 0)).toBe(true);
    expect(has(3, 3)).toBe(false);
  });

  it('takes exactly the depth painted, and lays the same matter downhill', () => {
    const s = painted([0, 0, 10, 4]);
    const shape = groundShapeOf(SEED, s);
    expect(shape.cells ?? shape.paint).toBeTruthy();
    // The volume left is the volume laid: zero to the millimetre on the lattice.
    expect(Math.abs(paintedVolume(s))).toBeLessThan(1e-3);
    // A tile in the middle of the stroke is exactly the hand's depth.
    const mid = [s.cells![10], s.cells![11]];
    expect(groundDeltaAt([s], SEED, mid[0], mid[1])).toBeCloseTo(-s.dropM, 6);
    // Nothing outside the footprint and its shoulder: the bbox rim is untouched.
    expect(groundDeltaAt([s], SEED, shape.minX, shape.minY)).toBe(0);
    expect(groundDeltaAt([s], SEED, shape.maxX, shape.maxY)).toBe(0);
  });

  it('has a shoulder instead of a wall: a body can walk into the hole and out', () => {
    const s = painted([0, 0, 10, 0], { dropM: 4 });
    const cells = s.cells!;
    // The step from a painted tile to the ground just outside is walkable: the
    // shoulder is what keeps a dug hole from being a trap.
    const edge = [cells[0], cells[1]];
    const outer = [edge[0], edge[1] - 1];
    const drop = Math.abs(
      groundDeltaAt([s], SEED, outer[0], outer[1]) - groundDeltaAt([s], SEED, edge[0], edge[1]),
    );
    expect(drop).toBeLessThan(BODY.CLIFF_STEP_M);
    expect(drop).toBeGreaterThan(0);
  });

  it('raises the painted ground out of a borrow pit, conserving the matter', () => {
    const s = painted([0, 0, 8, 2], { mode: 'raise' });
    expect(Math.abs(paintedVolume(s))).toBeLessThan(1e-3);
    const mid = [s.cells![8], s.cells![9]];
    expect(groundDeltaAt([s], SEED, mid[0], mid[1])).toBeCloseTo(s.dropM, 6);
    // The material came from a borrow pit, and the pit is lower than the
    // planet made it: the same bell, read the other way round.
    const shape = groundShapeOf(SEED, s);
    expect(shape.bowlDepthM).toBeGreaterThan(0);
    expect(groundDeltaAt([s], SEED, Math.round(shape.depositX), Math.round(shape.depositY)))
      .toBeLessThan(0);
  });

  it('names two different strokes as two different grounds', () => {
    const a = painted([0, 0, 6, 0]);
    const b = painted([0, 0, 6, 3]);
    expect(groundSignature([a])).not.toBe(groundSignature([b]));
    expect(groundSignature([a])).toBe(groundSignature([{ ...a, id: a.id }]));
  });

  it('answers for the whole painted area, not only for where the hand began', () => {
    const s = painted([0, 0, 12, 6]);
    const last = [s.cells![s.cells!.length - 2], s.cells![s.cells!.length - 1]];
    expect(shiftCoversAt(SEED, s, s.x, s.y)).toBe(true);
    expect(shiftCoversAt(SEED, s, last[0], last[1])).toBe(true);
    expect(shiftCoversAt(SEED, s, s.x + 400, s.y + 400)).toBe(false);
  });
});

/**
 * The other three verbs: level, fill, smooth.
 *
 * Each is a different way for matter to move, and each is held to the same
 * physics as the two that shipped first — matter is conserved on the lattice,
 * nothing appears outside the field the act touches, and the act reads the
 * ground **as it stands** (so a terrace follows the hole dug under it). What is
 * proven here is exactly that, on the engine's own spawn ground, in metres.
 */

/** The painted tiles, and the height of each as the world reads it now. */
function paintedHeights(cells: readonly number[], shifts: readonly GroundShift[] = []): number[] {
  const out: number[] = [];
  for (let i = 0; i < cells.length; i += 2) out.push(heightWith(SEED, cells[i], cells[i + 1], shifts));
  return out;
}

const meanOf = (a: readonly number[]): number => a.reduce((s, v) => s + v, 0) / a.length;

/**
 * What **one** act changes over its own box, in metres summed: the ground with
 * the act minus the ground without it, tile by tile.
 *
 * It is not `groundDeltaAt` over a box: an earlier act's deposit may lie outside
 * this act's box, and summing the whole field over a partial box would report
 * that truncation as if this act had created it (measured: 894 m of a hole's
 * spoil, blamed on a rake that never touched it).
 */
function netOfAct(before: readonly GroundShift[], s: GroundShift): number {
  const shape = groundShapeOf(SEED, s);
  const after = [...before, s];
  let sum = 0;
  for (let y = Math.floor(shape.minY); y <= shape.maxY; y++) {
    for (let x = Math.floor(shape.minX); x <= shape.maxX; x++) {
      sum += heightWith(SEED, x, y, after) - heightWith(SEED, x, y, before);
    }
  }
  return sum;
}

/** An act of one of the reading modes, with the plane/bias the world would read. */
function reading(mode: 'level' | 'fill' | 'smooth', before: readonly GroundShift[], over: Partial<GroundShift> = {}): GroundShift {
  const cells = painted([0, 0, 12, 6]).cells!;
  const s: GroundShift = {
    id: `read-${mode}`, x: cells[0], y: cells[1], radiusTiles: 8, dropM: 0, spreadTiles: 14,
    tick: 2_000, by: 'test', cells, mode, ...over,
  };
  if (mode !== 'smooth') s.planeM = groundPlaneOf(mode, SEED, before, cells) ?? undefined;
  else s.biasM = groundBiasOf(SEED, before, cells);
  s.volumeM3 = shiftVolumeM3(SEED, before, s);
  return s;
}

describe('a levelling makes a patch flat without inventing any of it', () => {
  const cells = painted([0, 0, 12, 6]).cells!;

  it('puts every painted tile exactly on the plane of the patch', () => {
    const before = paintedHeights(cells);
    expect(Math.max(...before) - Math.min(...before)).toBeGreaterThan(2);
    const s = reading('level', []);
    const after = paintedHeights(cells, [s]);
    // Not "close to flat": flat. Every painted tile weighs 1, so every painted
    // tile lands on the plane to the float.
    expect(Math.max(...after) - Math.min(...after)).toBeLessThan(1e-6);
    expect(after[0]).toBeCloseTo(s.planeM!, 6);
  });

  it('conserves matter: the cuts and the fills of one act add up to nothing', () => {
    const s = reading('level', []);
    // The plane is the field's own weighted mean, so the sum over the field is
    // zero to the sampling — a hand that levels a hillside must not create it.
    expect(Math.abs(netOfAct([], s))).toBeLessThan(1e-6);
    expect(s.volumeM3).toBeGreaterThan(0);
  });

  it('leaves the ground outside the field exactly as the planet made it', () => {
    const s = reading('level', []);
    const shape = groundShapeOf(SEED, s);
    expect(groundDeltaAt([s], SEED, shape.minX, shape.minY)).toBe(0);
    expect(groundDeltaAt([s], SEED, shape.maxX, shape.maxY)).toBe(0);
  });

  it('levels the ground as it stands: a hole painted over is filled to the new plane', () => {
    const dig = painted([0, 0, 12, 6], { id: 'under', mode: 'dig', dropM: 6 });
    const dug = paintedHeights(cells, [dig]);
    expect(Math.min(...dug)).toBeLessThan(Math.min(...paintedHeights(cells)) - 3);
    // The plane is read from the *dug* ground, not from the planet: the terrace
    // is the one the hand would see now, and it sits lower than the planet's.
    const s = reading('level', [dig]);
    const planetPlane = groundPlaneOf('level', SEED, [], cells)!;
    expect(s.planeM!).toBeLessThan(planetPlane - 0.5);
    const after = paintedHeights(cells, [dig, s]);
    expect(Math.max(...after) - Math.min(...after)).toBeLessThan(1e-6);
  });
});

describe('a filling lifts a hollow to the ground around it', () => {
  const cells = painted([0, 0, 12, 6]).cells!;

  it('never takes ground away: every painted tile that was low is now at the plane', () => {
    const before = paintedHeights(cells);
    const s = reading('fill', []);
    const after = paintedHeights(cells, [s]);
    for (let i = 0; i < before.length; i++) {
      expect(after[i]).toBeGreaterThanOrEqual(before[i] - 1e-9);
      if (before[i] < s.planeM!) expect(after[i]).toBeCloseTo(s.planeM!, 6);
      else expect(after[i]).toBeCloseTo(before[i], 6);
    }
  });

  it('takes its matter from a pit outside the ground it fills, and conserves it', () => {
    const s = reading('fill', []);
    const shape = groundShapeOf(SEED, s);
    expect(shape.pitM).toBeGreaterThan(0);
    // The pit is dug beyond the painted ground: a spoil pit inside the hollow
    // would take back with one hand what the other had just laid down.
    const order: number[] = [];
    for (let i = 0; i < cells.length; i += 2) {
      order.push(Math.hypot(cells[i] - shape.bowlX, cells[i + 1] - shape.bowlY));
    }
    expect(Math.hypot(shape.depositX - shape.bowlX, shape.depositY - shape.bowlY))
      .toBeGreaterThan(Math.max(...order));
    expect(groundDeltaAt([s], SEED, Math.round(shape.depositX), Math.round(shape.depositY)))
      .toBeLessThan(0);
    // What the lift added, the pit took: nothing was created.
    expect(Math.abs(netOfAct([], s))).toBeLessThan(1e-6);
  });
});

describe('a smoothing takes the roughness out and leaves the height where it was', () => {
  const cells = painted([0, 0, 12, 6]).cells!;

  it('raises the floor of a hole and keeps the patch’s mean where it was', () => {
    const dig = painted([0, 0, 12, 6], { id: 'hole', mode: 'dig', dropM: 6 });
    const dug = paintedHeights(cells, [dig]);
    const s = reading('smooth', [dig], { strength: 1 });
    const smoothed = paintedHeights(cells, [dig, s]);
    // The floor of the hole comes up: that is the rake reaching into it.
    expect(Math.min(...smoothed)).toBeGreaterThan(Math.min(...dug) + 0.5);
    // A rake is not a levelling: it takes the edges off and leaves the shape.
    const relief = (a: readonly number[]): number => Math.max(...a) - Math.min(...a);
    expect(relief(smoothed)).toBeGreaterThan(relief(dug) * 0.6);
    // And it brings nothing: what the hollow gained, the ground around it gave
    // up, and the sum over the field is zero to the float.
    expect(Math.abs(netOfAct([dig], s))).toBeLessThan(1e-6);
    // The matter the hole gained came from outside the stroke (the dig laid its
    // spoil downhill), so the painted patch as a whole rises — by metres less
    // than the depth of the hole, never by the depth of it.
    expect(meanOf(smoothed) - meanOf(dug)).toBeGreaterThan(0);
    expect(meanOf(smoothed) - meanOf(dug)).toBeLessThan(Math.abs(meanOf(dug) - meanOf(paintedHeights(cells))) );
  });

  it('takes less each time, and never overshoots the ground the planet made', () => {
    const dig = painted([0, 0, 12, 6], { id: 'hole2', mode: 'dig', dropM: 6 });
    const planet = paintedHeights(cells);
    const one = reading('smooth', [dig], { id: 'r1', strength: 0.5 });
    const two = reading('smooth', [dig, one], { id: 'r2', strength: 0.5 });
    const afterOne = paintedHeights(cells, [dig, one]);
    const afterTwo = paintedHeights(cells, [dig, one, two]);
    let stepOne = 0;
    let stepTwo = 0;
    for (let i = 0; i < planet.length; i++) {
      stepOne += Math.abs(afterOne[i] - paintedHeights(cells, [dig])[i]);
      stepTwo += Math.abs(afterTwo[i] - afterOne[i]);
      // Never past the planet's own ground, in either direction: a rake settles
      // ground, it does not invent a hill where there was none.
      expect(afterTwo[i]).toBeLessThan(planet[i] + 1e-6);
    }
    expect(stepTwo).toBeLessThan(stepOne);
  });

  it('does almost nothing to ground nobody has touched, and says so', () => {
    const s = reading('smooth', [], { strength: 1 });
    // The planet's own tile-scale roughness is centimetres: the world is not a
    // noisy heightmap, and a rake over pristine ground reports almost no volume.
    expect(s.volumeM3).toBeLessThan(400);
    // But what it does move, it moves without creating anything.
    expect(Math.abs(netOfAct([], s))).toBeLessThan(1e-6);
  });
});

describe('the three verbs are three different records', () => {
  it('names the plane, the strength and the bias in the signature of the ground', () => {
    const level = reading('level', []);
    const fill = reading('fill', []);
    const smooth = reading('smooth', []);
    const sigs = [level, fill, smooth].map((s) => groundSignature([s]));
    expect(new Set(sigs).size).toBe(3);
    expect(groundSignature([level])).not.toBe(groundSignature([{ ...level, planeM: level.planeM! + 1 }]));
    expect(groundSignature([smooth])).not.toBe(groundSignature([{ ...smooth, biasM: 1 }]));
    expect(groundSignature([smooth])).not.toBe(groundSignature([{ ...smooth, strength: 0.9 }]));
    // And an act with no footprint has nothing to level, fill or smooth.
    const bald: GroundShift = { ...level, id: 'bald', cells: undefined };
    expect(groundDeltaAt([bald], SEED, level.x, level.y)).toBe(0);
  });
});

describe('a filling turns a hole back into ground', () => {
  it('lifts the patch a dig took down to the plane of its banks', () => {
    const cells = painted([0, 0, 12, 6]).cells!;
    const dig = painted([0, 0, 12, 6], { id: 'backfill', mode: 'dig', dropM: 5 });
    const dug = paintedHeights(cells, [dig]);
    const planet = paintedHeights(cells);
    const s = reading('fill', [dig]);
    const filled = paintedHeights(cells, [dig, s]);
    let lifted = 0;
    for (let i = 0; i < cells.length / 2; i++) {
      // The hollow is gone where the banks are above it, and the ground the dig
      // left high is left exactly where it was: a fill has one direction.
      if (dug[i] < s.planeM! - 1e-6) {
        expect(filled[i]).toBeCloseTo(s.planeM!, 5);
        lifted++;
      } else {
        expect(filled[i]).toBeCloseTo(dug[i], 6);
      }
      expect(filled[i]).toBeGreaterThanOrEqual(dug[i] - 1e-9);
      // The banks a fill works to are the ground *as it stands*, and the dig's
      // own spoil raised some of them: the patch can come out above the height
      // the planet had, because the matter that was taken from it is next door.
      expect(filled[i]).toBeLessThan(Math.max(...dug) + 1e-6);
    }
    expect(lifted).toBeGreaterThan(10);
  });
});

describe('a cut is a take with no give: the hole a heap left', () => {
  const area = WORLD.TILE_METRES * WORLD.TILE_METRES;
  const cut = (over: Partial<GroundShift> = {}): GroundShift => ({
    id: 'cut:test', x: 4, y: 4, radiusTiles: 2, dropM: 0.3, spreadTiles: 0, tick: 5, by: 'b-1',
    material: 'soil',
    cut: { cells: [4, 4, 5, 4, 5, 5], depths: [0.3, 0.2, 0.1], volumeM3: (0.3 + 0.2 + 0.1) * area },
    ...over,
  });

  it('lowers each named tile by exactly its depth, and no tile it does not name', () => {
    const s = cut();
    expect(heightWith(SEED, 4, 4, [s])).toBeCloseTo(heightAt(SEED, 4, 4) - 0.3, 6);
    expect(heightWith(SEED, 5, 4, [s])).toBeCloseTo(heightAt(SEED, 5, 4) - 0.2, 6);
    expect(heightWith(SEED, 5, 5, [s])).toBeCloseTo(heightAt(SEED, 5, 5) - 0.1, 6);
    // A tile the ledger does not name is untouched: a cut is not a bowl.
    expect(groundDeltaAt([s], SEED, 6, 6)).toBeCloseTo(0, 9);
    expect(groundDeltaAt([s], SEED, 3, 4)).toBeCloseTo(0, 9);
  });

  it('leaves no deposit: the only direction is down, and the volume is the ledger', () => {
    const s = cut();
    const shape = groundShapeOf(SEED, s);
    expect(shape.depositM).toBe(0);
    expect(shape.volumeM3).toBeCloseTo((0.3 + 0.2 + 0.1) * area, 6);
    let sum = 0;
    for (let y = 3; y <= 6; y++) for (let x = 3; x <= 6; x++) sum += groundDeltaAt([s], SEED, x, y);
    expect(sum).toBeLessThan(0);
    expect(-sum).toBeCloseTo(0.3 + 0.2 + 0.1, 6);
  });

  it('covers exactly the dug cells, so the hand is offered no ground to put back', () => {
    const s = cut();
    expect(shiftCoversAt(SEED, s, 4, 4)).toBe(true);
    expect(shiftCoversAt(SEED, s, 5, 5)).toBe(true);
    expect(shiftCoversAt(SEED, s, 8, 8)).toBe(false);
    expect(shiftCoversAt(SEED, s, 4, 8)).toBe(false);
  });

  it('folds the ledger into the signature, so the caches see the hole', () => {
    const a = cut();
    const deeper = cut({ cut: { cells: [4, 4, 5, 4, 5, 5], depths: [0.6, 0.2, 0.1], volumeM3: area } });
    const moved = cut({ cut: { cells: [9, 9], depths: [0.3], volumeM3: 0.3 * area } });
    expect(groundSignature([a])).not.toBe(groundSignature([deeper]));
    expect(groundSignature([a])).not.toBe(groundSignature([moved]));
  });

  it('takes nothing from a malformed ledger, so a corrupt record breaks no reader', () => {
    const bad = cut({ cut: { cells: [], depths: [], volumeM3: 0 } });
    expect(groundShapeOf(SEED, bad).volumeM3).toBe(0);
    expect(groundDeltaAt([bad], SEED, 4, 4)).toBeCloseTo(0, 9);
    expect(groundDeltaAt([bad], SEED, 0, 0)).toBeCloseTo(0, 9);
  });

  it('carries the gradient halo, so a tile just outside still has its slope recomputed', () => {
    // The cut's box reaches one tile past the dug cells: a neighbour of the hole
    // reads its slope from ground that went down, so the edge is a slope and not
    // a hairline cliff the height field never saw.
    const s = cut();
    const shape = groundShapeOf(SEED, s);
    expect(shape.maxX).toBeGreaterThan(5);
    expect(shape.maxY).toBeGreaterThan(5);
    expect(shape.minX).toBeLessThan(4);
    expect(shape.minY).toBeLessThan(4);
  });
});

/**
 * The ground is asked tile by tile **and** act by act, and a world that has
 * lived long cannot afford the second: every heap digs a hole, every hole is an
 * act, and a band that raised a heap a day made each tile read slower than the
 * day before (session 126: 20 000 reads cost 40 ms with no act, 709 ms with 50
 * heaps, 1 697 ms with 200). The acts are now filed by the ground they can
 * reach, and what is proven here is the only thing that matters about a memo on
 * a simulation: the answer is the one the full walk gives.
 */
describe('a tile asks the acts that can reach it, and gets the full answer', () => {
  const area = WORLD.TILE_METRES * WORLD.TILE_METRES;
  /** A hole a heap left, spread out over the site a band works. */
  const hole = (i: number): GroundShift => ({
    id: `cut:h${i}`, x: 10 + (i * 7) % 40, y: 10 + (i * 11) % 40,
    radiusTiles: 2, dropM: 0.3, spreadTiles: 0, tick: 100 + i, by: 'b-1',
    material: 'soil',
    cut: {
      cells: [10 + (i * 7) % 40, 10 + (i * 11) % 40],
      depths: [0.1 + (i % 5) * 0.05],
      volumeM3: (0.1 + (i % 5) * 0.05) * area,
    },
  });

  it('answers the delta of the whole list as the sum of its acts, tile for tile', () => {
    const many = Array.from({ length: 40 }, (_, i) => hole(i));
    let moved = 0;
    for (let y = 0; y < 60; y++) {
      for (let x = 0; x < 60; x++) {
        // The full walk, one act at a time: every single-act list is its own
        // index, so this is the answer without the index doing any filtering.
        const each = many.reduce((sum, s) => sum + groundDeltaAt([s], SEED, x, y), 0);
        expect(groundDeltaAt(many, SEED, x, y)).toBeCloseTo(each, 9);
        // And the cheap question agrees with the expensive one: an act reaches
        // a tile when its box holds it — the tile's own depth may be zero and
        // its slope may still be the moved ground's.
        const reaches = many.some((s) => groundMovesAt([s], SEED, x, y));
        expect(groundMovesAt(many, SEED, x, y)).toBe(reaches);
        if (each !== 0) moved++;
      }
    }
    expect(moved).toBe(40);
  });

  it('reads a tile no act can reach exactly as the planet made it', () => {
    const many = Array.from({ length: 40 }, (_, i) => hole(i));
    expect(groundDeltaAt(many, SEED, 400, 400)).toBe(0);
    expect(groundDeltaAt(many, SEED, -400, 400)).toBe(0);
    expect(groundMovesAt(many, SEED, 400, 400)).toBe(false);
    expect(heightWith(SEED, 400, 400, many)).toBe(heightAt(SEED, 400, 400));
  });

  it('folds one signature per list, and folds a list that grew in place again', () => {
    const a = Array.from({ length: 5 }, (_, i) => hole(i));
    const b = a.map((s) => ({ ...s }));
    // Two lists, one signature: the memo is of the fold, not of the list.
    expect(groundSignature(b)).toBe(groundSignature(a));
    const before = groundSignature(a);
    // The contract is that the world replaces the list; a list that grew in
    // place is not the list that was folded, and the signature says so.
    a.push(hole(99));
    expect(groundSignature(a)).not.toBe(before);
  });
});
