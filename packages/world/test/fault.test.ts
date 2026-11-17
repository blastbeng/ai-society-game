import { describe, expect, it } from 'vitest';
import {
  WORLD, beltOf, faultCoversAt, faultDistanceAt, faultFieldOf, faultHits,
  faultOf, faultSeverity, faultShift, groundMovesAt, groundSignature, heightAt, heightWith,
  quakeInBucket, quakesBorn, reliefAt, shiftCoversAt, strikeAt, type Body, type Quake,
} from '../src';

/**
 * An earthquake is a line of ground that moved.
 *
 * What is checked here is that it is a **line and not a bowl**: the offset turns
 * sign across the strike, two points on the same side carry the same offset
 * however far apart they are along it, the tips close on themselves, the two
 * sides carry equal volumes in opposite signs, and the world breaks the ground
 * it finds already broken — never a plain, always by the seed alone.
 */

const SEED = 4_211;
const SPAWN = { x: 900, y: -300 };

function body(id: string, x: number, y: number, over: Partial<Body> = {}): Body {
  return { id, x, y, cause: null, injury: 0, health: 1, ...over } as unknown as Body;
}

/** A rupture due east, 100 tiles long, 4 m of throw, its middle at the origin. */
const QUAKE = { x: 0, y: 0, bearing: 0, lengthTiles: 100, throwM: 4, tick: 1_000, by: 'test' };
const FIELD = faultOf(QUAKE);

function deltaAt(x: number, y: number): number {
  return heightWith(SEED, x, y, [faultShift(QUAKE, 'ground-0')]) - heightAt(SEED, x, y);
}

describe('the ground offset is a function of the side of the line, not of the distance from a centre', () => {
  it('takes one side down and the other up by half the throw', () => {
    const belt = beltOf(QUAKE.throwM);
    const down = deltaAt(0, Math.ceil(belt.widthTiles));
    const up = deltaAt(0, -Math.ceil(belt.widthTiles));
    // The belt is full offset at its own width: half the throw each way.
    expect(down).toBeCloseTo(-QUAKE.throwM / 2, 1);
    expect(up).toBeCloseTo(QUAKE.throwM / 2, 1);
    // And across the line the two sides differ by exactly the throw.
    expect(up - down).toBeCloseTo(QUAKE.throwM, 1);
    // On the line itself the ground is where it was: the step is the two sides'
    // business and not the line's.
    expect(deltaAt(0, 0)).toBe(0);
  });

  it('offsets a place the same amount however far it is along the strike', () => {
    // Same side, three distances along a 100-tile rupture: one number, because
    // the offset is the signed distance across the line and nothing else.
    const near = deltaAt(4, 5);
    for (const x of [20, 40, -20, -40]) {
      expect(deltaAt(x, 5)).toBe(near);
      expect(deltaAt(x, -5)).toBe(-near);
    }
  });

  it('is bounded: nothing moves beyond the belt and its fade', () => {
    const belt = beltOf(QUAKE.throwM);
    const beyond = belt.widthTiles + belt.fadeTiles + 1;
    expect(deltaAt(0, beyond)).toBe(0);
    expect(deltaAt(0, -beyond)).toBe(0);
    // And a tile inside the belt, far along the strike, is moved while one off
    // its side is not: the shape is a band, not a disc around the middle.
    expect(deltaAt(45, 1)).toBeLessThan(0);
    expect(deltaAt(45, beyond)).toBe(0);
  });

  it('closes at the tips instead of ending in a wall', () => {
    const middle = Math.abs(deltaAt(0, 3));
    const tipRun = WORLD.FAULT_TIP_FADE_OF_HALF * (QUAKE.lengthTiles / 2);
    // Along its own length the rupture is at full strength, ends included: the
    // tips are the ends of the line, not places where it has already thinned.
    expect(Math.abs(deltaAt(QUAKE.lengthTiles / 2, 3))).toBeCloseTo(middle, 6);
    // Past each end the ground closes on itself over a share of the half-length,
    // so the scarp does not finish in a wall of ground one tile high.
    const closing = Math.abs(deltaAt(QUAKE.lengthTiles / 2 + tipRun / 2, 3));
    expect(closing).toBeLessThan(middle);
    expect(closing).toBeGreaterThan(0);
    expect(deltaAt(QUAKE.lengthTiles / 2 + tipRun + 1, 3)).toBe(0);
    expect(deltaAt(-QUAKE.lengthTiles / 2 - tipRun - 1, 3)).toBe(0);
  });

  it('conserves matter: what one side loses the other gains', () => {
    const shift = faultShift(QUAKE, 'ground-0');
    const belt = beltOf(QUAKE.throwM);
    let sum = 0;
    let mass = 0;
    for (let y = -20; y <= 20; y++) {
      for (let x = -70; x <= 70; x++) {
        const d = heightWith(SEED, x, y, [shift]) - heightAt(SEED, x, y);
        sum += d;
        mass += Math.abs(d);
      }
    }
    expect(mass).toBeGreaterThan(0);
    // One side of the line is the other side's mirror: the net volume is zero.
    expect(Math.abs(sum)).toBeLessThan(mass * 1e-6);
    expect(belt.widthTiles).toBeGreaterThan(0);
  });

  it('is the record the elevation field already reads, and its line is its signature', () => {
    const shift = faultShift(QUAKE, 'ground-0');
    expect(shift.fault).toBeTruthy();
    expect(faultFieldOf(shift)).toBeTruthy();
    expect(shift.dropM).toBeCloseTo(QUAKE.throwM, 3);
    expect(faultFieldOf(shift)!.halfTiles).toBeCloseTo(QUAKE.lengthTiles / 2, 6);
    // Away from the belt the ground is not read at all: an untouched planet is
    // as fast as it always was.
    expect(groundMovesAt([shift], SEED, 0, 3)).toBe(true);
    expect(groundMovesAt([shift], SEED, 0, 60)).toBe(false);
    // Two strikes, two grounds, for every cache keyed by the signature.
    const across = faultShift({ ...QUAKE, bearing: Math.PI / 2 }, 'ground-0');
    expect(groundSignature([shift])).not.toBe(groundSignature([across]));
    expect(groundSignature([shift])).toBe(groundSignature([faultShift(QUAKE, 'ground-0')]));
    // The map offers to put the ground back over the whole belt, and only it.
    expect(shiftCoversAt(SEED, shift, 30, 3)).toBe(true);
    expect(shiftCoversAt(SEED, shift, 30, 40)).toBe(false);
    expect(faultCoversAt(faultFieldOf(shift)!, 30, 3)).toBe(true);
    expect(faultDistanceAt(faultFieldOf(shift)!, 30, 3)).toBeCloseTo(3, 6);
  });

  it('hurts a body by how far it stands from the line, and not beyond the belt', () => {
    const field = faultFieldOf(faultShift(QUAKE, 'ground-0'))!;
    const onLine = body('a', 0, 0);
    const atEdge = body('b', 0, Math.ceil(field.widthTiles));
    const outside = body('c', 0, Math.ceil(field.widthTiles + field.fadeTiles) + 2);
    const dead = body('d', 0, 0, { cause: 'cold' } as Partial<Body>);
    const hits = faultHits(field, [onLine, atEdge, outside, dead]);
    expect(hits.map((h) => h.bodyId)).toEqual(['a', 'b']);
    const [first, second] = hits;
    expect(first!.injury).toBeGreaterThan(second!.injury);
    expect(first!.injury).toBeLessThanOrEqual(WORLD.FAULT_INJURY);
    // Standing on the line throws a body down; it does not bury it.
    expect(first!.health).toBeLessThanOrEqual(WORLD.FAULT_HEALTH);
  });
});

describe('a rupture runs along the grain of the ground', () => {
  it('follows the contour and not the slope', () => {
    const e = WORLD.FAULT_STRIKE_READ_TILES;
    const x = SPAWN.x + 17;
    const y = SPAWN.y - 31;
    const gx = heightAt(SEED, x + e, y) - heightAt(SEED, x - e, y);
    const gy = heightAt(SEED, x, y + e) - heightAt(SEED, x, y - e);
    const strike = strikeAt(SEED, x, y);
    // The strike dotted with the gradient is nothing: the line neither climbs
    // nor falls, it runs beside the slope — that is what a range's grain is.
    const dot = Math.cos(strike) * gx + Math.sin(strike) * gy;
    expect(Math.abs(dot)).toBeLessThan(1e-9);
    expect(Number.isFinite(strike)).toBe(true);
  });

  it('reads the same strike twice for the same ground', () => {
    expect(strikeAt(SEED, 12, 34)).toBe(strikeAt(SEED, 12, 34));
    expect(strikeAt(SEED, 12, 34)).not.toBe(strikeAt(SEED, 12, 34) + 1);
  });
});

describe("the world's own ruptures happen where the ground is already broken", () => {
  it('breaks the most broken place it can reach, and never a plain', () => {
    const days = 200;
    const quakes = quakesBorn(SEED, 0, days * 1_440, SPAWN);
    expect(quakes.length).toBeGreaterThan(0);
    for (const q of quakes) {
      // Every one of them is on ground the world had already broken.
      expect(reliefAt(SEED, q.x, q.y)).toBeGreaterThanOrEqual(WORLD.FAULT_MIN_RELIEF_M);
      expect(Math.hypot(q.x - SPAWN.x, q.y - SPAWN.y)).toBeLessThanOrEqual(WORLD.FAULT_REACH_TILES + 1);
      expect(q.throwM).toBeGreaterThanOrEqual(WORLD.FAULT_WORLD_THROW_MIN_M);
      expect(q.throwM).toBeLessThanOrEqual(WORLD.FAULT_WORLD_THROW_MAX_M);
      expect(q.lengthTiles).toBeGreaterThanOrEqual(WORLD.FAULT_LENGTH_MIN_TILES);
      expect(q.lengthTiles).toBeLessThanOrEqual(WORLD.FAULT_LENGTH_MAX_TILES);
      expect(Number.isFinite(q.bearing)).toBe(true);
      expect(q.by).toBe('world');
    }
    // A mechanism, not a flood: the planet does not shake every hour.
    expect(quakes.length / days).toBeLessThan(0.5);
  });

  it('is a pure function of the seed and the bucket, so a replay breaks the same ground', () => {
    const bucket = 1_337;
    expect(quakeInBucket(SEED, bucket, SPAWN)).toEqual(quakeInBucket(SEED, bucket, SPAWN));
    const many = quakesBorn(SEED, 0, 30 * 1_440, SPAWN);
    const B = WORLD.FAULT_BUCKET_MINUTES;
    const rebuilt: Quake[] = [];
    for (let b = 0; b < (30 * 1_440) / B; b++) {
      const q = quakeInBucket(SEED, b, SPAWN);
      if (q) rebuilt.push(q);
    }
    expect(many).toEqual(rebuilt);
    // Another seed is another history of the ground.
    expect(quakesBorn(SEED + 1, 0, 30 * 1_440, SPAWN)).not.toEqual(many);
  });

  it('weighs a bigger rupture more, on the chronicle', () => {
    const small = faultSeverity(0.5, 12);
    const middle = faultSeverity(3, 60);
    const big = faultSeverity(20, 300);
    expect(small).toBeLessThan(middle);
    expect(middle).toBeLessThan(big);
    expect(big).toBeLessThanOrEqual(1);
    expect(small).toBeGreaterThanOrEqual(0);
  });
});
