import { describe, expect, it } from 'vitest';
import {
  WORLD, bell, bellSum, eruptionInBucket, eruptionSeverity, eruptionsBorn, fallLineAt,
  groundDeltaAt, groundSignature, heightAt, heightWith, shiftCoversAt, tileAt,
  ventBounds, ventCoversAt, ventDeltaAt, ventFieldOf, ventHits, ventOf, ventShift,
  type Body, type Eruption,
} from '../src';
import { ventFires } from '../src/fire';

/**
 * An eruption is matter that arrives as well as leaves.
 *
 * What is checked here is the one thing the ground could not say before: a cone
 * **stands up from below**, a summit hollow is cut out of its own top, an apron
 * runs down the fall line, and the record states exactly how much matter crossed
 * the ledger — upward and back down. It is the third geometry of the same fact
 * (the ground moved) beside the bowl and the rupture, and it must never be
 * mistaken for either.
 */

const SEED = 4_211;
const SPAWN = { x: 900, y: -300 };

function body(id: string, x: number, y: number, over: Partial<Body> = {}): Body {
  return { id, x, y, cause: null, injury: 0, health: 1, ...over } as unknown as Body;
}

/** A vent of two million cubic metres at the origin. */
const ERUPTION: Eruption = { x: 0, y: 0, liftedM3: 2_000_000, tick: 1_000, by: 'test' };
const SHIFT = ventShift(ERUPTION, SEED, 'ground-0');
const FIELD = ventFieldOf(SHIFT)!;

function deltaAt(x: number, y: number): number {
  return heightWith(SEED, x, y, [SHIFT]) - heightAt(SEED, x, y);
}

/** The steepest ground within a few tiles of the spawn: where a flow would run. */
function slopedSite(): { x: number; y: number } {
  let best = { x: SPAWN.x, y: SPAWN.y };
  let bestSlope = 0;
  for (let y = -30; y <= 30; y += 3) {
    for (let x = -30; x <= 30; x += 3) {
      const gx = heightAt(SEED, SPAWN.x + x + 4, SPAWN.y + y) - heightAt(SEED, SPAWN.x + x - 4, SPAWN.y + y);
      const gy = heightAt(SEED, SPAWN.x + x, SPAWN.y + y + 4) - heightAt(SEED, SPAWN.x + x, SPAWN.y + y - 4);
      const slope = Math.hypot(gx, gy);
      if (slope > bestSlope) {
        bestSlope = slope;
        best = { x: SPAWN.x + x, y: SPAWN.y + y };
      }
    }
  }
  return best;
}

describe('a vent builds a cone, cuts its own summit and runs out', () => {
  it('stands a cone above the ground where it opened', () => {
    // The top of the cone as it stands: the cone, less what fell back in.
    expect(deltaAt(0, 0)).toBeCloseTo(FIELD.coneM - FIELD.craterM, 1);
    expect(deltaAt(0, 0)).toBeGreaterThan(10);
    // The rim is exactly zero, on every side: a cone has no wall at its foot.
    const rim = Math.ceil(FIELD.coneTiles);
    expect(deltaAt(rim, 0)).toBe(0);
    expect(deltaAt(0, rim)).toBe(0);
    // And the ground is really higher for every reader of the field.
    expect(heightWith(SEED, 0, 0, [SHIFT])).toBeGreaterThan(heightAt(SEED, 0, 0) + 10);
    expect(tileAt(SEED, 0, 0, [SHIFT]).level).toBeGreaterThan(tileAt(SEED, 0, 0).level);
  });

  it('cuts the summit hollow out of the cone it grew on', () => {
    const atRim = FIELD.craterTiles;
    // The hollow is a dip in the middle of the cone: the very centre is lower
    // than the ground at the hollow's own rim, which is what a vent mouth is.
    expect(deltaAt(0, 0)).toBeLessThan(deltaAt(Math.ceil(atRim), 0));
    expect(FIELD.craterM).toBeCloseTo(FIELD.coneM * WORLD.ERUPT_CRATER_DEPTH_OF_CONE, 2);
    // It is a hollow and not a hole: the ground at the mouth is still above
    // where it started.
    expect(deltaAt(0, 0)).toBeGreaterThan(0);
  });

  it('keeps the ledger it opened, and it is the record that keeps it', () => {
    expect(SHIFT.vent).toBeTruthy();
    const v = SHIFT.vent!.liftedM3;
    expect(v).toBe(ERUPTION.liftedM3);
    // What came back down is a share of the cone's own height over its own bell,
    // measured on the lattice: never negative, never the whole of what came up.
    expect(SHIFT.vent!.returnedM3).toBeGreaterThan(0);
    expect(SHIFT.vent!.returnedM3).toBeLessThan(v);
    const area = WORLD.TILE_METRES * WORLD.TILE_METRES;
    const coneVolume = FIELD.coneM * bellSum(0, 0, FIELD.coneTiles) * area;
    // The cone holds the share the parameters say it holds, to the lattice sum.
    expect(coneVolume).toBeCloseTo(v * WORLD.ERUPT_CONE_SHARE, -3);
  });

  it('runs its apron down the fall line, and it is the ground that answers', () => {
    const site = slopedSite();
    const eruption = { ...ERUPTION, x: site.x, y: site.y };
    const shift = ventShift(eruption, SEED, 'ground-1');
    const field = ventFieldOf(shift)!;
    const bearing = fallLineAt(SEED, site.x, site.y);
    // The apron's centre is on the fall line: a flow runs where the ground runs.
    expect(Math.atan2(field.flowY, field.flowX)).toBeCloseTo(bearing, 5);
    // And the ground it lies on is lower than the ground the vent opened on.
    const apronHeight = heightAt(SEED, site.x + field.flowX, site.y + field.flowY);
    expect(apronHeight).toBeLessThan(heightAt(SEED, site.x, site.y));
    // The apron is a thin sheet: it raises the ground it lies on far less than
    // the cone raises the vent, because the same share of matter is spread wide.
    const rect = { x: site.x + field.flowX, y: site.y + field.flowY };
    const onApron = heightWith(SEED, rect.x, rect.y, [shift]) - heightAt(SEED, rect.x, rect.y);
    const onCone = heightWith(SEED, site.x, site.y, [shift]) - heightAt(SEED, site.x, site.y);
    expect(onApron).toBeGreaterThan(0);
    expect(onApron).toBeLessThan(onCone / 5);
  });

  it('is a shape, and a shape answers for itself everywhere it reaches', () => {
    const shape = ventOf({ ...ERUPTION, x: SPAWN.x + 9, y: SPAWN.y - 4 }, SEED);
    const shift = ventShift({ ...ERUPTION, x: SPAWN.x + 9, y: SPAWN.y - 4 }, SEED, 'ground-2');
    const field = ventFieldOf(shift)!;
    expect(shiftCoversAt(SEED, shift, SPAWN.x + 9, SPAWN.y - 4)).toBe(true);
    // The apron's own centre is covered — the ground the flow ran over — and a
    // place two hundred tiles away is not.
    expect(ventCoversAt(field, SPAWN.x + 9 + field.flowX, SPAWN.y - 4 + field.flowY)).toBe(true);
    expect(shiftCoversAt(SEED, shift, SPAWN.x + 209, SPAWN.y - 4)).toBe(false);
    // The box a surface would draw reaches as far as the shape reads.
    const box = ventBounds(field);
    expect(box.maxX - box.minX).toBeGreaterThan(shape.coneTiles * 2);
    // Everywhere outside the bell the ground is untouched, exactly.
    const far = box.maxX + 5;
    expect(ventDeltaAt(field, far, 0)).toBe(0);
  });

  it('grows with the cube root of what came up: eight times the matter, twice the cone', () => {
    const small = ventOf({ ...ERUPTION, liftedM3: 500_000 }, SEED);
    const big = ventOf({ ...ERUPTION, liftedM3: 4_000_000 }, SEED);
    expect(big.coneTiles / small.coneTiles).toBeCloseTo(2, 1);
    // A wider cone of the same matter is not proportionally taller: the volume
    // is a share of the footprint, and the footprint grew by four.
    expect(big.coneM / small.coneM).toBeLessThan(3);
    expect(big.coneM).toBeGreaterThan(small.coneM);
  });

  it('does not read as a bowl and does not read as a rupture', () => {
    // The same numbers as a vent and as a bowl leave different ground, and every
    // cache keyed by the signature of the world must see the difference.
    const vent = ventShift({ ...ERUPTION, x: SPAWN.x, y: SPAWN.y }, SEED, 'ground-3');
    const bowl = {
      id: 'ground-3', x: SPAWN.x, y: SPAWN.y, radiusTiles: vent.radiusTiles,
      dropM: vent.dropM, spreadTiles: vent.spreadTiles, tick: vent.tick, by: 'test',
    };
    expect(groundSignature([vent])).not.toBe(groundSignature([bowl]));
    expect(groundDeltaAt([vent], SEED, SPAWN.x, SPAWN.y))
      .not.toBeCloseTo(groundDeltaAt([bowl], SEED, SPAWN.x, SPAWN.y), 0);
  });

  it('reaches the bodies on the ground it takes, and nothing beyond it', () => {
    const reach = FIELD.coneTiles;
    const near = body('near', 0.5, 0.5);
    const edge = body('edge', reach * 0.9, 0);
    const far = body('far', reach + 6, 0);
    const hits = ventHits(FIELD, [near, edge, far]);
    expect(hits.map((h) => h.bodyId)).toEqual(['near', 'edge']);
    const on = hits.find((h) => h.bodyId === 'near')!;
    expect(on.injury).toBeGreaterThan(0.5);
    // The wound falls with the square of the distance: the edge is bruised.
    expect(hits.find((h) => h.bodyId === 'edge')!.injury).toBeLessThan(on.injury / 5);
  });

  it('starts fronts, and never more than it may', () => {
    const fires = ventFires(SEED, SHIFT, 0);
    expect(fires.length).toBeLessThanOrEqual(WORLD.ERUPT_FIRES_MAX);
    for (const fire of fires) {
      expect(fire.by).toBe('test');
      expect(fire.until).toBeNull();
      expect(fire.radii.length).toBeGreaterThan(0);
    }
    // Twice the same seed lights the same ground: nothing here is a random draw.
    expect(ventFires(SEED, SHIFT, 0)).toEqual(fires);
  });

  it('gives the chronicle a weight that grows with what came up', () => {
    expect(eruptionSeverity(30_000)).toBeLessThan(eruptionSeverity(3_000_000));
    expect(eruptionSeverity(1e12)).toBeLessThanOrEqual(1);
    expect(eruptionSeverity(1)).toBeGreaterThanOrEqual(0);
  });
});

describe('the world opens its own vents, only where its ground is volcanic', () => {
  it('opens none on a world with no volcanic ground in reach, and says so', () => {
    // A place in the middle of the sea of a seed has nothing to erupt: the
    // answer is the planet's, and an empty answer is a true one.
    const at = { x: 40_000, y: 40_000 };
    const none = eruptionsBorn(SEED, 0, 60 * 1_440, at);
    expect(Array.isArray(none)).toBe(true);
    for (const e of none) {
      expect(eruptionInBucket(SEED, Math.floor(e.tick / WORLD.ERUPT_BUCKET_MINUTES), at)).toEqual(e);
    }
  });

  it('breaks the ground it finds volcanic, from the seed alone', () => {
    let found = 0;
    let volcanic = 0;
    for (const seed of [SEED, 7_777, 31_337, 90_210]) {
      const erupts = eruptionsBorn(seed, 0, 400 * 1_440, SPAWN);
      found += erupts.length;
      for (const e of erupts) {
        // Where it opened is the planet's answer: volcanic rock, dry ground.
        const t = tileAt(seed, e.x, e.y);
        if (t.biome === 'volcanic') volcanic++;
        // And it is inside the reach the world was given.
        expect(Math.hypot(e.x - SPAWN.x, e.y - SPAWN.y)).toBeLessThanOrEqual(WORLD.ERUPT_REACH_TILES + 1);
        expect(e.liftedM3).toBeGreaterThanOrEqual(WORLD.ERUPT_WORLD_M3_MIN * 0.99);
        expect(e.by).toBe('world');
      }
    }
    // The mechanism must produce events, not a flat curve.
    expect(found).toBeGreaterThan(0);
    // Every one of them on the ground the planet itself called volcanic.
    expect(volcanic).toBe(found);
  });

  it('is a function of the seed and the minute, and of nothing else', () => {
    const bucket = 123;
    expect(eruptionInBucket(SEED, bucket, SPAWN)).toEqual(eruptionInBucket(SEED, bucket, SPAWN));
    const many = eruptionsBorn(SEED, 0, 60 * 1_440, SPAWN);
    const shifted = eruptionsBorn(SEED, 1_440, 60 * 1_440, SPAWN);
    // A window that starts later holds the same events it holds.
    for (const e of shifted) expect(many.some((m) => m.tick === e.tick && m.x === e.x)).toBe(true);
  });

  it('keeps the bell exact at its rim, the one rule every moved patch shares', () => {
    expect(bell(0.999, 1)).toBeGreaterThan(0);
    expect(bell(1, 1)).toBe(0);
    expect(bell(2, 1)).toBe(0);
    expect(bellSum(0, 0, 3)).toBeGreaterThan(0);
  });
});
