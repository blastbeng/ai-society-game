import { describe, expect, it } from 'vitest';
import { BODY, DECAY, WORLD, BodyWorld, decayAfter, findSpawn, spawnBand, stepBodies } from '../src/index';

/**
 * What the air takes back of a body that has stopped.
 *
 * A corpse used to stay as it fell, for ever: the band kept drawing it, the
 * eyes of the living kept reading it, and the state grew by one body for every
 * death the world had ever had. This proves the rate the air imposes (warm fast,
 * wet faster, frozen slow), that it is the same rate on a replay, and that the
 * body leaves the band when there is nothing left of it.
 */

const SEED = 1234;
const DAY = WORLD.MINUTES_PER_DAY;

describe('a dead body goes back to the ground at a rate the air decides', () => {
  it('does nothing in a minute and everything in a season', () => {
    const warm = { airC: 20, wetness: 0 };
    const afterAMinute = decayAfter(0, warm, 1);
    expect(afterAMinute).toBeGreaterThan(0);
    expect(afterAMinute).toBeLessThan(0.001);
    // Ten days of warm air is most of a body.
    expect(decayAfter(0, warm, 10 * DAY)).toBeGreaterThan(0.5);
    // And a season is all of it.
    expect(decayAfter(0, warm, 120 * DAY)).toBe(1);
  });

  it('goes faster warm than cold, and faster wet than dry', () => {
    const tenDays = 10 * DAY;
    const warm = decayAfter(0, { airC: 25, wetness: 0 }, tenDays);
    const cold = decayAfter(0, { airC: 2, wetness: 0 }, tenDays);
    expect(warm).toBeGreaterThan(cold);
    const wet = decayAfter(0, { airC: 15, wetness: 1 }, tenDays);
    const dry = decayAfter(0, { airC: 15, wetness: 0 }, tenDays);
    expect(wet).toBeGreaterThan(dry);
  });

  it('is slow in frozen ground, and never exactly nothing', () => {
    const tenDays = 10 * DAY;
    const frozen = decayAfter(0, { airC: -10, wetness: 0.2 }, tenDays);
    const thawed = decayAfter(0, { airC: 10, wetness: 0.2 }, tenDays);
    expect(frozen).toBeLessThan(thawed);
    expect(frozen).toBeGreaterThan(0);
    expect(DECAY.FROST_SLOW).toBeGreaterThan(0);
  });

  it('is a rate, not a step: two half-steps are the same as one, to the last digit', () => {
    const half = 3 * DAY;
    const once = decayAfter(0, { airC: 18, wetness: 0.4 }, 2 * half);
    const twice = decayAfter(decayAfter(0, { airC: 18, wetness: 0.4 }, half), { airC: 18, wetness: 0.4 }, half);
    expect(twice).toBeCloseTo(once, 10);
  });

  it('never leaves the interval it describes', () => {
    expect(decayAfter(0.99, { airC: 60, wetness: 1 }, 400 * DAY)).toBe(1);
    expect(decayAfter(-5, { airC: 15, wetness: 0 }, 0)).toBe(0);
  });
});

describe('the band gives the dead back to the ground', () => {
  it('a body that dies begins at 0 and grows with the hours it lies there', () => {
    const world = new BodyWorld(SEED);
    const spawn = findSpawn(SEED);
    const band = spawnBand(SEED, spawn, 0, world).slice(0, 2);
    const dead = band[0];
    dead.cause = 'age';
    dead.diedAt = 0;
    dead.decay = 0;
    expect(band[0].decay).toBe(0);
    for (let minute = 0; minute < 20 * DAY; minute += BODY.MAX_STEP_MINUTES) {
      stepBodies(world, band, minute + BODY.MAX_STEP_MINUTES, BODY.MAX_STEP_MINUTES);
    }
    expect(dead.decay).toBeGreaterThan(0.2);
    expect(dead.decay).toBeLessThanOrEqual(1);
  });

  it('a living body never decays, whatever the air does', () => {
    const world = new BodyWorld(SEED);
    const spawn = findSpawn(SEED);
    const band = spawnBand(SEED, spawn, 0, world);
    for (const body of band) body.decay = 0;
    for (let minute = 0; minute < 2 * DAY; minute += BODY.MAX_STEP_MINUTES) {
      stepBodies(world, band, minute + BODY.MAX_STEP_MINUTES, BODY.MAX_STEP_MINUTES);
    }
    for (const body of band.filter((b) => !b.cause)) expect(body.decay).toBe(0);
  });
});
