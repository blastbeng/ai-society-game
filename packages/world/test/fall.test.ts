import { describe, expect, it } from 'vitest';
import {
  FIRE, WORLD, blastHits, craterOf, fallFires, fallInBucket, fallSeverity, fallShift, fallsBorn,
  ignitionRefusal, tileAt, type Body,
} from '../src';

/**
 * A fall from the sky is matter, and the world already has matter.
 *
 * What is checked here is the mechanism's own contract: one energy decides a
 * crater by the cube-root law, the crater is the record the ground already
 * understands, the fires it starts are the same fronts a spark would start and
 * only on ground that can take one, the blast weakens with distance and stops at
 * its radius, and the world's own falls are a pure function of the seed.
 */

const SEED = 4_211;
const SPAWN = { x: 900, y: -300 };

function body(id: string, x: number, y: number, over: Partial<Body> = {}): Body {
  return { id, x, y, cause: null, injury: 0, health: 1, ...over } as unknown as Body;
}

describe('the energy is the only number, and the crater follows the law', () => {
  it('grows with the cube root of the energy, never with the energy', () => {
    const one = craterOf(1_000);
    const eight = craterOf(8_000);
    // Eight times the energy is twice the crater: the law of real impacts.
    expect(eight.radiusTiles / one.radiusTiles).toBeCloseTo(2, 6);
    const two = craterOf(2_000);
    expect(two.radiusTiles / one.radiusTiles).toBeCloseTo(2 ** (1 / 3), 6);
    // And it is monotone in between: a bigger fall never digs a smaller hole.
    let last = 0;
    for (const e of [100, 300, 1_000, 3_000, 10_000, 100_000]) {
      const r = craterOf(e).radiusTiles;
      expect(r).toBeGreaterThan(last);
      last = r;
    }
    // Nothing is a crater below the floor: the energy is clamped to dust.
    expect(craterOf(0).radiusTiles).toBe(craterOf(WORLD.FALL_ENERGY_FLOOR_T).radiusTiles);
  });

  it('derives depth, ejecta, blast and ignition from the radius, not from a table', () => {
    for (const e of [120, 5_000, 80_000]) {
      const c = craterOf(e);
      expect(c.depthM).toBeCloseTo(WORLD.FALL_DEPTH_OF_RADIUS * c.radiusTiles * WORLD.TILE_METRES, 6);
      expect(c.spreadTiles).toBeCloseTo(WORLD.FALL_SPREAD_OF_RADIUS * c.radiusTiles, 6);
      expect(c.blastRadiusTiles).toBeCloseTo(WORLD.FALL_BLAST_OF_RADIUS * c.radiusTiles, 6);
      expect(c.fireRadiusTiles).toBeCloseTo(WORLD.FALL_FIRE_OF_RADIUS * c.radiusTiles, 6);
      // The blast always reaches further than the bowl: a crater that broke
      // nothing outside itself would be a hole, not an impact.
      expect(c.blastRadiusTiles).toBeGreaterThan(c.radiusTiles);
    }
  });

  it('leaves the record the ground already understands', () => {
    const shift = fallShift({ x: 10, y: -4, tick: 1_000, energyT: 5_000, by: 'test' }, 'ground-7');
    const c = craterOf(5_000);
    expect(shift.id).toBe('ground-7');
    expect(shift.x).toBe(10);
    expect(shift.y).toBe(-4);
    expect(shift.radiusTiles).toBe(Math.max(1, Math.round(c.radiusTiles)));
    expect(shift.dropM).toBeGreaterThan(0);
    expect(shift.spreadTiles).toBeGreaterThan(1);
    expect(shift.tick).toBe(1_000);
    expect(shift.by).toBe('test');
    // No painted cells: an impact is not painted by anybody, and the ground
    // reads a record without them as the bowl it was before the brush existed.
    expect(shift.cells).toBeUndefined();
  });

  it('weighs the chronicle by the order of magnitude, not by the tonne', () => {
    expect(fallSeverity(1)).toBeLessThan(0.1);
    expect(fallSeverity(1_000)).toBeGreaterThan(0.4);
    expect(fallSeverity(1_000_000)).toBeCloseTo(1, 3);
    expect(fallSeverity(1_000)).toBeGreaterThan(fallSeverity(100));
  });
});

describe('what the impact starts and breaks', () => {
  it('lights only ground that can take a spark, and always the same ground', () => {
    const falls = [
      { x: SPAWN.x, y: SPAWN.y, tick: 4_000, energyT: 20_000, by: 'test' },
      // Somewhere far enough that at least one of the two rings meets another
      // kind of ground: the rule must hold wherever it lands.
      { x: SPAWN.x + 400, y: SPAWN.y - 260, tick: 4_000, energyT: 20_000, by: 'test' },
    ];
    for (const fall of falls) {
      const fires = fallFires(SEED, fall, 40);
      expect(fires.length).toBeLessThanOrEqual(WORLD.FALL_FIRES_MAX);
      for (const fire of fires) {
        expect(tileAt(SEED, fire.x, fire.y).water).toBeFalsy();
        expect(ignitionRefusal(SEED, fall.tick, fire.x, fire.y)).toBeNull();
        // A front of no reach yet, exactly as a hand's spark: the world decides
        // how far it runs from its own air and its own ground.
        expect(fire.radii).toHaveLength(FIRE.SECTORS);
        expect(Math.min(...fire.radii)).toBe(FIRE.SPARK_TILES);
        expect(fire.until).toBeNull();
        expect(fire.by).toBe('test');
      }
      // The ids come from the sequence the caller owns, in order.
      expect(fires.map((f) => f.id)).toEqual(fires.map((_, i) => `fire-${40 + i}`));
      // Deterministic: the same minute and place light the same tiles.
      expect(fallFires(SEED, fall, 40).map((f) => `${f.x},${f.y}`)).toEqual(fires.map((f) => `${f.x},${f.y}`));
    }
  });

  it('breaks hardest at the centre and nothing at the rim', () => {
    const fall = { x: 0, y: 0, tick: 0, energyT: 20_000, by: 'test' };
    const c = craterOf(fall.energyT);
    const near = c.blastRadiusTiles * 0.1;
    const far = c.blastRadiusTiles * 0.9;
    const bodies = [
      body('centre', 0, 0),
      body('near', near, 0),
      body('far', far, 0),
      body('outside', c.blastRadiusTiles + 1, 0),
      body('dead', 0, 0, { cause: 'injury' }),
    ];
    const hits = blastHits(fall, bodies);
    const by = new Map(hits.map((h) => [h.bodyId, h]));
    expect(by.get('centre')!.injury).toBeCloseTo(WORLD.FALL_BLAST_INJURY, 4);
    expect(by.get('centre')!.health).toBeCloseTo(WORLD.FALL_BLAST_HEALTH, 4);
    expect(by.get('near')!.injury).toBeGreaterThan(by.get('far')!.injury);
    expect(by.get('far')!.injury).toBeLessThan(WORLD.FALL_BLAST_INJURY * 0.05);
    expect(by.has('outside')).toBe(false);
    // The dead are not hurt again: a corpse is not a casualty.
    expect(by.has('dead')).toBe(false);
  });
});

describe('the world strikes its own ground, rarely and by the seed', () => {
  it('is a pure function of the seed and the bucket', () => {
    const a = fallInBucket(SEED, 1_234, SPAWN);
    const b = fallInBucket(SEED, 1_234, SPAWN);
    expect(a).toEqual(b);
    if (a) expect(a.by).toBe('world');
  });

  it('comes seldom, in order, and never twice on the same minute', () => {
    const days = 120;
    const falls = fallsBorn(SEED, 0, days * WORLD.MINUTES_PER_DAY, SPAWN);
    const buckets = days * WORLD.MINUTES_PER_DAY / WORLD.FALL_BUCKET_MINUTES;
    expect(falls.length).toBeGreaterThan(0);
    // Rare: a fall is not the weather.
    expect(falls.length).toBeLessThan(buckets * 0.05);
    const minutes = falls.map((f) => f.tick);
    expect([...minutes].sort((x, y) => x - y)).toEqual(minutes);
    expect(new Set(minutes).size).toBe(minutes.length);
    for (const fall of falls) {
      // The world's own falls are bounded in energy: the tick may not pay for a
      // crater a hundred tiles wide.
      expect(fall.energyT).toBeGreaterThanOrEqual(WORLD.FALL_WORLD_ENERGY_MIN_T - 0.1);
      expect(fall.energyT).toBeLessThanOrEqual(WORLD.FALL_WORLD_ENERGY_MAX_T + 0.1);
      expect(Math.hypot(fall.x - SPAWN.x, fall.y - SPAWN.y)).toBeLessThanOrEqual(WORLD.FALL_REACH_TILES + 1);
      expect(craterOf(fall.energyT).radiusTiles).toBeGreaterThan(1);
    }
  });

  it('strikes another world of another seed somewhere else', () => {
    const a = fallsBorn(SEED, 0, 120 * WORLD.MINUTES_PER_DAY, SPAWN);
    const b = fallsBorn(SEED, 0, 120 * WORLD.MINUTES_PER_DAY, SPAWN);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    const other = fallsBorn(SEED + 7, 0, 120 * WORLD.MINUTES_PER_DAY, SPAWN);
    expect(JSON.stringify(other)).not.toBe(JSON.stringify(a));
  });
});
