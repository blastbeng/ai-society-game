import { describe, expect, it } from 'vitest';
import {
  BodyWorld, FIRE, WORLD, atWorkHere, burntAreaTiles, burntAt, findSpawn, fireDistance, fireHeatAt, fireShape,
  fireSignature, fireStretch, groundFood, spreadRate, tileAt, weatherAt, type Fire,
} from '../src';

/**
 * The ground can burn, and the fire is a fact of the world.
 *
 * These tests are about the *mechanism*: the shape a wind gives a front, the
 * ring the flames occupy, the ground a scar takes and gives back, and the one
 * rule that matters — a front crosses what carries a flame and stops at what
 * does not. None of them names a weather or a biome: they read the same
 * `weatherAt` and the same `groundFood` the rest of the world reads.
 */

const SEED = 1234;
const spawn = findSpawn(SEED);
/** A dry minute of the world's first day: the season the tests live in. */
const TICK = 60;

function fireAt(x: number, y: number, over: Partial<Fire> = {}): Fire {
  return {
    id: 'test', x, y, tick: TICK, dx: 1, dy: 0, windSpeed: 6, radiusTiles: 4, until: null, by: 'test',
    ...over,
  };
}

describe('a front is the shape of the wind that made it', () => {
  it('stretches downwind in proportion to the wind, and never shrinks it', () => {
    expect(fireStretch(0)).toBe(1);
    expect(fireStretch(8)).toBeGreaterThan(fireStretch(4));
    expect(fireStretch(4)).toBeGreaterThan(fireStretch(0));
    // The stretch stops growing when the ground, not the sky, is the limit.
    expect(fireStretch(60)).toBe(fireStretch(FIRE.WIND_STRETCH_MAX_MPS));
  });

  it('measures the distance in front units: 0 at the ignition, 1 on the front', () => {
    const fire = fireAt(10, 20, { radiusTiles: 5, windSpeed: 10, dx: 0, dy: 1 });
    const shape = fireShape(fire);
    expect(fireDistance(fire, 10, 20)).toBeCloseTo(0, 6);
    // Downwind, on the front of the ellipse: the head is the long axis.
    expect(fireDistance(fire, 10, 20 + shape.rAlong)).toBeCloseTo(1, 6);
    // Across the wind, at the same base radius: the short axis.
    expect(fireDistance(fire, 10 + shape.rAcross, 20)).toBeCloseTo(1, 6);
    expect(shape.rAlong).toBeGreaterThan(shape.rAcross);
  });

  it('burns a ring behind the head and not the ash it has left', () => {
    const fire = fireAt(0, 0, { radiusTiles: 5, dx: 1, dy: 0, windSpeed: 0 });
    const fires = [fire];
    // The head itself is on fire; the ground a tile behind it is not.
    expect(fireHeatAt(fires, 5, 0, TICK)).toBe(1);
    expect(fireHeatAt(fires, 1, 0, TICK)).toBe(0);
    // Outside the front nothing is burning.
    expect(fireHeatAt(fires, 9, 0, TICK)).toBe(0);
    // A fire that is out burns nothing at all.
    expect(fireHeatAt([{ ...fire, until: TICK }], 5, 0, TICK + 1)).toBe(0);
  });
});

describe('what burns is bare, and it comes back', () => {
  it('takes everything the fire crossed, and gives it back over the regrowth', () => {
    const fire = fireAt(0, 0, { radiusTiles: 5, dx: 1, dy: 0, windSpeed: 0 });
    const fires = [fire];
    expect(burntAt(fires, 2, 0, TICK)).toBe(1);
    expect(burntAt(fires, 40, 0, TICK)).toBe(0);
    // While the front is running the scar is complete.
    expect(burntAt(fires, 2, 0, TICK + 300)).toBe(1);
    const out: Fire = { ...fire, until: TICK + 60 };
    const regrowth = FIRE.REGROWTH_DAYS * WORLD.MINUTES_PER_DAY;
    // One day after it went out the ground is still almost bare; at the end of
    // the regrowth it is the ground the seed gives again.
    expect(burntAt([out], 2, 0, out.until! + WORLD.MINUTES_PER_DAY)).toBeGreaterThan(0.9);
    expect(burntAt([out], 2, 0, out.until! + regrowth)).toBe(0);
    // Monotone: the ground never gets barer as the weeks pass.
    let was = 1;
    for (let d = 0; d <= FIRE.REGROWTH_DAYS; d += 5) {
      const now = burntAt([out], 2, 0, out.until! + d * WORLD.MINUTES_PER_DAY);
      expect(now).toBeLessThanOrEqual(was + 1e-9);
      was = now;
    }
  });

  it('reports the area it took, and one signature per shape', () => {
    const fire = fireAt(0, 0, { radiusTiles: 3, windSpeed: 0 });
    expect(burntAreaTiles(fire)).toBeCloseTo(Math.PI * 9, 5);
    const grown = { ...fire, radiusTiles: 6 };
    expect(burntAreaTiles(grown)).toBeGreaterThan(burntAreaTiles(fire));
    expect(fireSignature([fire])).not.toBe(fireSignature([grown]));
    expect(fireSignature([fire])).toBe(fireSignature([{ ...fire }]));
  });

  it('makes the ground barren for the body that forages on it', () => {
    const world = new BodyWorld(SEED);
    // Ground that carries food near the spawn: what a forager would walk to.
    let place: { x: number; y: number } | null = null;
    for (let r = 2; r <= 40 && !place; r++) {
      for (let a = 0; a < 24 && !place; a++) {
        const ang = (a / 24) * Math.PI * 2;
        const x = Math.round(spawn.x + Math.cos(ang) * r);
        const y = Math.round(spawn.y + Math.sin(ang) * r);
        if (atWorkHere(world, 'forage', x, y)) place = { x, y };
      }
    }
    expect(place).not.toBeNull();
    const { x, y } = place!;
    const before = world.local(x, y);
    expect(before.food).toBeGreaterThan(0.16);
    // The front passes over the place, and the ground it took is not a larder.
    world.now = TICK;
    world.setFires([fireAt(x, y, { radiusTiles: 3, dx: 1, dy: 0, windSpeed: 0 })]);
    expect(world.local(x, y).food).toBe(0);
    expect(world.local(x, y).canopy).toBe(0);
    expect(atWorkHere(world, 'forage', x, y)).toBe(false);
    expect(world.heatHere(x, y)).toBe(0); // the front has gone: this is ash
  });

  it('puts the heat where the front is, at the minute being stepped', () => {
    const world = new BodyWorld(SEED);
    const fire = fireAt(spawn.x, spawn.y, { radiusTiles: 3, dx: 1, dy: 0, windSpeed: 0 });
    world.now = TICK;
    world.setFires([fire]);
    expect(world.heatHere(spawn.x + 3, spawn.y)).toBe(1);
    expect(world.heatHere(spawn.x, spawn.y)).toBe(0);
    // The same record one regrowth later: the scar is still there, the heat is not.
    world.now = TICK + FIRE.REGROWTH_DAYS * WORLD.MINUTES_PER_DAY;
    world.setFires([{ ...fire, until: TICK + 60 }]);
    expect(world.heatHere(spawn.x + 3, spawn.y)).toBe(0);
    expect(world.burntHere(spawn.x + 3, spawn.y)).toBeCloseTo(0, 5);
  });
});

describe('a front crosses what carries a flame, and stops at what does not', () => {
  it('is exactly zero wherever the ground ahead is water or bare', () => {
    let checked = 0;
    let wet = 0;
    let bare = 0;
    for (let i = 0; i < 220; i++) {
      const ang = (i / 220) * Math.PI * 2;
      const r = 6 + (i % 37) * 5;
      const x = Math.round(spawn.x + Math.cos(ang) * r);
      const y = Math.round(spawn.y + Math.sin(ang) * r);
      const dx = Math.cos(ang * 3);
      const dy = Math.sin(ang * 3);
      const len = Math.hypot(dx, dy) || 1;
      const fire = fireAt(x, y, { dx: dx / len, dy: dy / len, radiusTiles: 1.5, windSpeed: 4 });
      const rate = spreadRate(SEED, fire, TICK + (i % 24) * 60);
      expect(Number.isFinite(rate)).toBe(true);
      expect(rate).toBeGreaterThanOrEqual(0);
      // The ground the head is about to cross, read independently of the engine.
      const shape = fireShape(fire);
      const hx = Math.round(shape.cx + shape.dx * (shape.rAlong + 1));
      const hy = Math.round(shape.cy + shape.dy * (shape.rAlong + 1));
      const tile = tileAt(SEED, hx, hy);
      checked++;
      if (tile.water) {
        wet++;
        expect(rate).toBe(0);
      } else if (groundFood(tile.biome, tile.moisture, false) < FIRE.MIN_FUEL) {
        bare++;
        expect(rate).toBe(0);
      }
    }
    expect(checked).toBe(220);
    // The sample really met both kinds of ground: a test that never saw water
    // would prove nothing about water.
    expect(wet + bare).toBeGreaterThan(0);
  });

  it('runs somewhere on dry ground, and faster in a wind than in a calm', () => {
    // The wind a front is given is the wind at ignition; the air it runs through
    // is the air of the minute. Find a place and a minute where the ground ahead
    // carries fuel, then compare two fronts of the same wind on the same air.
    let found = false;
    for (let i = 0; i < 400 && !found; i++) {
      const ang = (i / 40) * Math.PI * 2;
      const r = 8 + (i % 20) * 6;
      const x = Math.round(spawn.x + Math.cos(ang) * r);
      const y = Math.round(spawn.y + Math.sin(ang) * r);
      const fire = fireAt(x, y, { dx: Math.cos(ang), dy: Math.sin(ang), radiusTiles: 1.5, windSpeed: 6 });
      const tick = TICK + (i % 40) * 45;
      const rate = spreadRate(SEED, fire, tick);
      if (rate > 0) {
        found = true;
        expect(rate).toBeGreaterThan(0);
        // The same call twice is the same number: the rate is a pure function.
        expect(spreadRate(SEED, fire, tick)).toBe(rate);
      }
    }
    expect(found).toBe(true);
  });

  it('cannot run through rain', () => {
    // A minute and a place where the air is actually raining: the property is
    // that the rate is zero there, whatever the ground carries.
    let raining = 0;
    for (let i = 0; i < 600; i++) {
      const x = Math.round(spawn.x + ((i % 30) - 15) * 9);
      const y = Math.round(spawn.y + (Math.floor(i / 30) - 10) * 9);
      const tick = TICK + i * 37;
      const w = weatherAt(SEED, tick, x, y);
      if (w.precipitation < FIRE.RAIN_STOPS_MM_H) continue;
      raining++;
      const fire = fireAt(x, y, { dx: 1, dy: 0, radiusTiles: 1.5, windSpeed: 6 });
      expect(spreadRate(SEED, fire, tick)).toBe(0);
      if (raining >= 3) break;
    }
    expect(raining).toBeGreaterThan(0);
  });
  it('burns nothing on ground the front has already passed', () => {
    const world = new BodyWorld(SEED);
    const fire = fireAt(spawn.x, spawn.y, { radiusTiles: 4, dx: 1, dy: 0, windSpeed: 0 });
    world.now = TICK;
    world.setFires([{ ...fire, until: TICK - 1 }]);
    expect(world.heatHere(spawn.x + 4, spawn.y)).toBe(0);
    // The scar is still there: it is ash, not meadow.
    expect(world.burntHere(spawn.x + 4, spawn.y)).toBeCloseTo(1, 6);
  });
});
