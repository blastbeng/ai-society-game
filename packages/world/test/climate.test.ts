import { describe, expect, it } from 'vitest';
import {
  BodyWorld, WORLD, findSpawn, forcingAt, spawnBand, stepBodies, weatherAt, weatherCategory,
  type ClimateForcing,
} from '../src/index';

/**
 * A hand from outside pushes the air of a place.
 *
 * What is proven here is that the perturbation is **physics and not a script**:
 * it is a difference applied to the variables of the one weather model, it has a
 * soft rim and a ramp, it disappears without a trace when its time is over, it
 * can light rain out of dry air only by giving that air a sky, and the bodies of
 * the world breathe it because the body layer reads the same function.
 */

const SEED = 1234;

function forcing(over: Partial<ClimateForcing> = {}): ClimateForcing {
  return {
    id: 'air-1',
    field: 'temperature',
    delta: 8,
    x: 120,
    y: -900,
    radiusTiles: 12,
    from: 1000,
    until: 1180,
    by: 'tester',
    ...over,
  };
}

describe('a perturbation is a difference, not a second climate', () => {
  it('changes nothing at all when there is none', () => {
    const base = weatherAt(SEED, 4000, 120, -900);
    expect(weatherAt(SEED, 4000, 120, -900, undefined, [])).toEqual(base);
    expect(weatherAt(SEED, 4000, 120, -900, undefined, undefined)).toEqual(base);
    // A record whose window is somewhere else in time is not in force here.
    expect(weatherAt(SEED, 4000, 120, -900, undefined, [forcing()])).toEqual(base);
    // And a record whose disc is somewhere else is not in force either.
    expect(weatherAt(SEED, 4000, 120, -900, undefined, [forcing({ from: 0, until: 1e9, x: 9000, y: 9000 })])).toEqual(base);
  });

  it('is exactly its own delta at the centre, when it is at full strength', () => {
    const base = weatherAt(SEED, 1100, 120, -900);
    const warm = weatherAt(SEED, 1100, 120, -900, undefined, [forcing()]);
    expect(warm.temperature).toBeCloseTo(base.temperature + 8, 6);
    // Everything the temperature does not feed is untouched.
    expect(warm.humidity).toBeCloseTo(base.humidity, 9);
    expect(warm.windSpeed).toBeCloseTo(base.windSpeed, 9);
  });

  it('fades in, holds, fades out and leaves nothing behind', () => {
    const at = (m: number): number => forcingAt([forcing()], 120, -900, m).temperature;
    expect(at(999)).toBe(0);
    expect(at(1000)).toBe(0);
    // The ramp is a quarter of the life or `WORLD.FORCE_RAMP_MINUTES`, whichever
    // is shorter: here 20 minutes, so the half of it is half the strength.
    expect(at(1010)).toBeCloseTo(4, 6);
    expect(at(1020)).toBeCloseTo(8, 6);
    expect(at(1100)).toBeCloseTo(8, 6);
    // The last `ramp` minutes fall the same way they rose: half at the midpoint.
    expect(at(1170)).toBeCloseTo(4, 6);
    expect(at(1180)).toBe(0);
    expect(at(2000)).toBe(0);
  });

  it('has a flat core and a soft rim instead of a border line', () => {
    const at = (dx: number): number => forcingAt([forcing()], 120 + dx, -900, 1100).temperature;
    expect(at(0)).toBeCloseTo(8, 6);
    expect(at(4)).toBeCloseTo(8, 6);
    const mid = at(9);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(8);
    expect(at(12)).toBe(0);
    expect(at(40)).toBe(0);
    // The rim is smooth: no step between two neighbouring points.
    for (let dx = 6; dx < 12; dx += 1) {
      expect(Math.abs(at(dx + 1) - at(dx))).toBeLessThan(8 * 0.35);
    }
  });

  it('lights rain out of dry air, and gives that rain a sky', () => {
    const base = weatherAt(SEED, 1100, 120, -900);
    const wet = weatherAt(SEED, 1100, 120, -900, undefined, [forcing({ field: 'precipitation', delta: WORLD.PRECIP_MAX_MM_H })]);
    expect(wet.precipitation).toBeGreaterThan(base.precipitation + 20);
    // A forced rain is never drawn out of a clear sky.
    expect(wet.cloud).toBeGreaterThanOrEqual(0.62);
    expect(['rain', 'storm', 'hail', 'snow']).toContain(weatherCategory(wet));
  });

  it('dries, calms and damps what the planet would have done', () => {
    const at = 1100;
    const base = weatherAt(SEED, at, 120, -900);
    const dry = weatherAt(SEED, at, 120, -900, undefined, [forcing({ field: 'precipitation', delta: -WORLD.PRECIP_MAX_MM_H })]);
    expect(dry.precipitation).toBeLessThanOrEqual(base.precipitation + 1e-9);
    expect(dry.precipitation).toBeGreaterThanOrEqual(0);

    const calm = weatherAt(SEED, at, 120, -900, undefined, [forcing({ field: 'wind', delta: -WORLD.WIND_MAX_MPS })]);
    expect(calm.windSpeed).toBe(0);
    expect(calm.windSpeed).toBeLessThanOrEqual(base.windSpeed);

    const damp = weatherAt(SEED, at, 120, -900, undefined, [forcing({ field: 'humidity', delta: 0.45 })]);
    expect(damp.humidity).toBeGreaterThan(base.humidity);
    expect(damp.humidity).toBeLessThanOrEqual(1);
  });

  it('a planet-wide record reaches a place a disc never would', () => {
    const far = { x: 4000, y: 4000 };
    expect(forcingAt([forcing({ from: 0, until: 1e9 })], far.x, far.y, 1100).temperature).toBe(0);
    expect(forcingAt([forcing({ from: 0, until: 1e9, radiusTiles: null })], far.x, far.y, 1100).temperature).toBeCloseTo(8, 6);
  });

  it('is a pure function: the same state gives the same air', () => {
    const list = [forcing(), forcing({ field: 'humidity', delta: 0.2, x: 118, y: -902 })];
    expect(weatherAt(SEED, 1100, 120, -900, undefined, list)).toEqual(weatherAt(SEED, 1100, 120, -900, undefined, list));
    expect(forcingAt(list, 120, -900, 1100)).toEqual(forcingAt(list, 120, -900, 1100));
  });
});

describe('the bodies breathe the air the world simulates', () => {
  it('the body layer reads the perturbation, and drops its cached air when it changes', () => {
    const world = new BodyWorld(SEED);
    const bare = world.airAt(1100, 120, -900).temperature;
    // Warm the cell the body is in, and the cached hour must not answer for it.
    world.sensed(1100, 120, -900);
    world.setForcings([forcing({ radiusTiles: null })]);
    expect(world.airAt(1100, 120, -900).temperature).toBeCloseTo(bare + 8, 6);
    expect(world.sensed(1100, 120, -900).temperature).toBeGreaterThan(bare + 5);
    world.setForcings([]);
    expect(world.airAt(1100, 120, -900).temperature).toBeCloseTo(bare, 6);
  });

  it('a band under a cold hand loses more heat than the same band without one', () => {
    const spawn = findSpawn(SEED);
    const step = (withForcing: boolean) => {
      const world = new BodyWorld(SEED);
      if (withForcing) world.setForcings([forcing({ field: 'temperature', delta: -12, radiusTiles: null, from: -1e9, until: 1e9 })]);
      const bodies = spawnBand(SEED, spawn, 0, world);
      // Ninety simulated minutes: long enough for the direct loss of a −12 K
      // hand to settle a body's core (it falls until shivering balances the
      // extra dry heat, ~36.8 °C against ~37), short enough that the two arms
      // cannot yet rearrange themselves around the cold. In six hours under
      // the ten-minute day a body walks ~50 tiles, so the arm under the cold
      // hand had found lee and crowd while the warm arm slept in the open, and
      // nine of eighteen thermometers read warmer for it (measured on 2cca731,
      // session 174).
      const windowMinutes = 90;
      for (let t = 0; t < windowMinutes; t += 3) stepBodies(world, bodies, t, 3);
      return new Map(bodies.map((b) => [b.id, b]));
    };
    const warm = step(false);
    const cold = step(true);
    // Person by person, not on the mean: the same seed draws the same band in
    // both arms, and it is each body that the cold must reach. A mean hides a
    // band in which one newborn in the deepest lee cools more slowly than the
    // rest, which is what made this test compare two temperatures that differed
    // by 0.06 °C while seventeen of eighteen people were in fact colder
    // (session 140).
    let colder = 0;
    let compared = 0;
    const pairs: string[] = [];
    for (const [id, body] of cold) {
      const twin = warm.get(id);
      if (!twin || body.cause || twin.cause) continue;
      compared += 1;
      // 0.02 °C, not 0.1: the direct loss of the hand at 90 minutes is between
      // 0.04 and 0.34 °C a person (16 of 18 colder on 2cca731 measured), and
      // the two who read warmer are bodies the cold arm set moving while the
      // warm arm stood still — activity warms more than the hand cools for a
      // while. The margin is above the float noise of the readout and well
      // under the loss, so a body the cold did not reach still fails the count.
      if (body.coreC < twin.coreC - 0.02) colder += 1;
      pairs.push(`${id} cold ${body.coreC.toFixed(2)} ${body.action}@${body.x.toFixed(1)},${body.y.toFixed(1)} vs warm ${twin.coreC.toFixed(2)} ${twin.action}@${twin.x.toFixed(1)},${twin.y.toFixed(1)}`);
    }
    expect(compared).toBeGreaterThan(0);
    expect(colder, `${colder} of ${compared} colder\n${pairs.join('\n')}`).toBeGreaterThanOrEqual(Math.ceil((compared * 2) / 3));
  }, 120_000);
});
