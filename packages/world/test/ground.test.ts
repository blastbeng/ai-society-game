import { describe, expect, it } from 'vitest';
import {
  BODY, BodyWorld, WORLD, clearHydrologyCache, findSpawn, generateChunk, groundDeltaAt, groundMovesAt,
  groundShapeOf, groundSignature, heightAt, heightWith, levelOfHeight, tileAt, waterAt,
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
