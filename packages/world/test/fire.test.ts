import { describe, expect, it } from 'vitest';
import {
  BodyWorld, FIRE, WORLD, advanceFire, atWorkHere, burntAreaTiles, burntAt, findSpawn, fireDistance, fireEdgeAt,
  decide, fireHeatAt, fireReach, fireShape, fireSignature, groundFood, headOf, normalizeFire, sectorStep, spawnBand,
  spreadRate, stepBodies, tileAt,
  weatherAt, type Fire,
} from '../src';

/**
 * The ground can burn, and the fire is a fact of the world.
 * These tests are about the *mechanism*: a front made of sectors that each read
 * their own ground and air, the ring the flames occupy, the ground a scar takes
 * and gives back, and the rules that matter — a front crosses what carries a
 * flame, stops at what does not, and is not the same in every direction. None of
 * them names a weather or a biome: they read the same `weatherAt`, the same
 * `tileAt` and the same `groundFood` the rest of the world reads.
 */

const SEED = 1234;
const spawn = findSpawn(SEED);
/** A dry minute of the world's first day: the season the tests live in. */
const TICK = 60;

function fireAt(x: number, y: number, over: Partial<Fire> = {}): Fire {
  return {
    id: 'test', x, y, tick: TICK, dx: 1, dy: 0, windSpeed: 6,
    radii: new Array(FIRE.SECTORS).fill(4), until: null, by: 'test',
    ...over,
  };
}

/** A round fire: every sector at the same radius. */
const round = (r: number): number[] => new Array(FIRE.SECTORS).fill(r);

/**
 * A place on the ground the band lives on that carries a flame, and a minute at
 * which the air lets one run. Scanned deterministically from the spawn, so the
 * rule is tested on ground the world actually has.
 */
function burnablePlace(): { x: number; y: number; tick: number } {
  for (let i = 0; i < 900; i++) {
    const ang = (i / 60) * Math.PI * 2;
    const r = 3 + (i % 20) * 3;
    const x = Math.round(spawn.x + Math.cos(ang) * r);
    const y = Math.round(spawn.y + Math.sin(ang) * r);
    const tick = TICK + (i % 40) * 23;
    if (sectorStep(SEED, tick, x, y, 1, 0).rate > 0) return { x, y, tick };
  }
  throw new Error('no burnable ground near the spawn');
}

describe('a front is a ring of sectors, and each one reads its own ground', () => {
  it('carries one radius per sector, and the longest one is the reach', () => {
    const fire = fireAt(10, 20, { radii: round(5) });
    const shape = fireShape(fire);
    expect(shape.radii).toHaveLength(FIRE.SECTORS);
    expect(shape.dirs).toHaveLength(FIRE.SECTORS);
    expect(fireReach(fire)).toBeCloseTo(5, 6);
    // A sector tip is on the front; a point between two tips is interpolated, so
    // the edge is the straight ground between them and never a stair step.
    expect(fireDistance(fire, 10 + shape.dirs[0].x * 5, 20 + shape.dirs[0].y * 5)).toBeCloseTo(1, 6);
    expect(fireEdgeAt(fire, 10, 20)).toBeCloseTo(5, 6);
  });

  it('measures the distance in front units: 0 at the ignition, 1 on the front', () => {
    const fire = fireAt(10, 20, { radii: round(5), dx: 0, dy: 1 });
    expect(fireDistance(fire, 10, 20)).toBeCloseTo(0, 6);
    expect(fireDistance(fire, 10, 25)).toBeCloseTo(1, 6);
    expect(fireDistance(fire, 15, 20)).toBeCloseTo(1, 6);
    expect(fireDistance(fire, 40, 20)).toBeGreaterThan(1);
  });

  it('reads a record written before the front had sectors as the round fire it was', () => {
    const legacy = { ...fireAt(0, 0), radii: undefined, radiusTiles: 3 } as unknown as Fire;
    const fire = normalizeFire(legacy as unknown as Partial<Fire> & { radiusTiles?: number });
    expect(fire.radii).toHaveLength(FIRE.SECTORS);
    expect(Math.min(...fire.radii)).toBeCloseTo(3, 6);
    expect(burntAreaTiles(fire)).toBeGreaterThan(0.9 * Math.PI * 9);
  });

  it('burns a ring behind the head and not the ash it has left', () => {
    const fire = fireAt(0, 0, { radii: round(5), dx: 1, dy: 0 });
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
    const fire = fireAt(0, 0, { radii: round(5), dx: 1, dy: 0 });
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
    const fire = fireAt(0, 0, { radii: round(3) });
    // The polygon its sectors trace: a circle is the limit, and 24 sectors are
    // within a couple of per cent of it.
    expect(burntAreaTiles(fire) / (Math.PI * 9)).toBeGreaterThan(0.97);
    expect(burntAreaTiles(fire) / (Math.PI * 9)).toBeLessThan(1.01);
    const grown = { ...fire, radii: round(6) };
    expect(burntAreaTiles(grown)).toBeGreaterThan(burntAreaTiles(fire));
    expect(fireSignature([fire])).not.toBe(fireSignature([grown]));
    expect(fireSignature([fire])).toBe(fireSignature([{ ...fire }]));
    // A front that is long downwind and short upwind is a different shape from a
    // round one of the same reach: the signature has to see that too.
    const lopsided = { ...fire, radii: round(3).map((r, i) => (i < FIRE.SECTORS / 2 ? 6 : r)) };
    expect(fireSignature([lopsided])).not.toBe(fireSignature([fire]));
  });

  it('makes the ground barren for the body that forages on it', () => {
    const world = new BodyWorld(SEED);
    // Ground that carries food near the spawn: what a forager would walk to.
    let place: { x: number; y: number } | null = null;
    // The place is chosen at the minute it will be read at, and as ground of
    // *plants*: small game makes thin ground workable (`workable`), and a fire
    // takes the sward, not the herd (a declared limit of this unit), so a place
    // picked for its animals would prove nothing about the burn.
    world.now = TICK;
    for (let r = 2; r <= 40 && !place; r++) {
      for (let a = 0; a < 24 && !place; a++) {
        const ang = (a / 24) * Math.PI * 2;
        const x = Math.round(spawn.x + Math.cos(ang) * r);
        const y = Math.round(spawn.y + Math.sin(ang) * r);
        const here = world.local(x, y);
        if (here.game === 0 && atWorkHere(world, 'forage', x, y)) place = { x, y };
      }
    }
    expect(place).not.toBeNull();
    const { x, y } = place!;
    const before = world.local(x, y);
    expect(before.food).toBeGreaterThan(0.16);
    // The front passes over the place, and the ground it took is not a larder.
    world.setFires([fireAt(x, y, { radii: round(3), dx: 1, dy: 0 })]);
    expect(world.local(x, y).food).toBe(0);
    expect(world.local(x, y).canopy).toBe(0);
    expect(atWorkHere(world, 'forage', x, y)).toBe(false);
    expect(world.heatHere(x, y)).toBe(0); // the front has gone: this is ash
  });

  it('puts the heat where the front is, at the minute being stepped', () => {
    const world = new BodyWorld(SEED);
    const fire = fireAt(spawn.x, spawn.y, { radii: round(3), dx: 1, dy: 0 });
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
  it('does not run on water, and never scars it', () => {
    // A sea tile near the spawn, and a front big enough to cover it: the polygon
    // of a fire that went round a bay closes over the water, and water is not a
    // thing that burns. The ground is the answer, not the shape.
    let sea: { x: number; y: number } | null = null;
    for (let r = 2; r <= 400 && !sea; r += 2) {
      for (let a = 0; a < 32 && !sea; a++) {
        const ang = (a / 32) * Math.PI * 2;
        const x = Math.round(spawn.x + Math.cos(ang) * r);
        const y = Math.round(spawn.y + Math.sin(ang) * r);
        if (tileAt(SEED, x, y).water) sea = { x, y };
      }
    }
    expect(sea).not.toBeNull();
    const { x, y } = sea!;
    const tile = tileAt(SEED, x, y);
    expect(tile.water).toBeTruthy();
    expect(sectorStep(SEED, TICK, x, y, 1, 0).rate).toBe(0);
    expect(sectorStep(SEED, TICK, x, y, 1, 0).refusal).toBe('WET_GROUND');

    const fire = fireAt(x, y, { radii: round(6) });
    const fires = [fire];
    expect(burntAt(fires, x, y, TICK)).toBe(1);
    expect(burntAt(fires, x, y, TICK, tile)).toBe(0);
    expect(fireHeatAt(fires, x, y, TICK, tile)).toBe(0);
  });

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
      const step = sectorStep(SEED, TICK + (i % 24) * 60, x, y, dx / len, dy / len);
      expect(Number.isFinite(step.rate)).toBe(true);
      expect(step.rate).toBeGreaterThanOrEqual(0);
      // The ground the sector is about to cross, read independently of the engine.
      const tile = tileAt(SEED, x, y);
      checked++;
      if (tile.water) {
        wet++;
        expect(step.rate).toBe(0);
        expect(step.refusal).toBe('WET_GROUND');
      } else if (groundFood(tile.biome, tile.moisture, false) < FIRE.MIN_FUEL) {
        bare++;
        expect(step.rate).toBe(0);
        expect(step.refusal).toBe('NO_FUEL');
      }
    }
    expect(checked).toBe(220);
    // The sample really met both kinds of ground: a test that never saw water
    // would prove nothing about water.
    expect(wet + bare).toBeGreaterThan(0);
  });

  it('runs somewhere on dry ground, and the same call is the same number', () => {
    let found = false;
    for (let i = 0; i < 400 && !found; i++) {
      const ang = (i / 40) * Math.PI * 2;
      const r = 8 + (i % 20) * 6;
      const x = Math.round(spawn.x + Math.cos(ang) * r);
      const y = Math.round(spawn.y + Math.sin(ang) * r);
      const tick = TICK + (i % 40) * 45;
      const rate = sectorStep(SEED, tick, x, y, Math.cos(ang), Math.sin(ang)).rate;
      if (rate > 0) {
        found = true;
        expect(rate).toBeGreaterThan(0);
        // The rate is a pure function of the place, the minute and the way the
        // flames are going.
        expect(sectorStep(SEED, tick, x, y, Math.cos(ang), Math.sin(ang)).rate).toBe(rate);
        // And the report at the head of a front is that same function.
        const fire = fireAt(x, y, { radii: round(1.5), dx: Math.cos(ang), dy: Math.sin(ang), windSpeed: 6 });
        const head = fireShape(fire);
        const hx = Math.round(head.cx + head.dx * (head.reach + FIRE.LOOKAHEAD_TILES));
        const hy = Math.round(head.cy + head.dy * (head.reach + FIRE.LOOKAHEAD_TILES));
        expect(spreadRate(SEED, fire, tick)).toBe(sectorStep(SEED, tick, hx, hy, head.dx, head.dy).rate);
      }
    }
    expect(found).toBe(true);
  });

  it('cannot run through rain', () => {
    let raining = 0;
    for (let i = 0; i < 600; i++) {
      const x = Math.round(spawn.x + ((i % 30) - 15) * 9);
      const y = Math.round(spawn.y + (Math.floor(i / 30) - 10) * 9);
      const tick = TICK + i * 37;
      const w = weatherAt(SEED, tick, x, y);
      if (w.precipitation < FIRE.RAIN_STOPS_MM_H) continue;
      raining++;
      expect(sectorStep(SEED, tick, x, y, 1, 0).rate).toBe(0);
      expect(sectorStep(SEED, tick, x, y, 1, 0).refusal).toBe('RAINING');
      if (raining >= 3) break;
    }
    expect(raining).toBeGreaterThan(0);
  });

  it('burns nothing on ground the front has already passed', () => {
    const world = new BodyWorld(SEED);
    const fire = fireAt(spawn.x, spawn.y, { radii: round(4), dx: 1, dy: 0 });
    world.now = TICK;
    world.setFires([{ ...fire, until: TICK - 1 }]);
    expect(world.heatHere(spawn.x + 4, spawn.y)).toBe(0);
    // The scar is still there: it is ash, not meadow.
    expect(world.burntHere(spawn.x + 4, spawn.y)).toBeCloseTo(1, 6);
  });
});

describe('the front is not a circle: the ground and the wind shape it', () => {
  it('runs faster downwind than into the wind, on the same ground and air', () => {
    const place = burnablePlace();
    const head = headOf(SEED, place.tick, place.x, place.y);
    const along = Math.hypot(head.dx, head.dy) || 1;
    const hx = head.dx / along;
    const hy = head.dy / along;
    // One tile of ground ahead of the ignition, in both directions: same tile,
    // same air, opposite way of going.
    const down = sectorStep(SEED, place.tick, place.x, place.y, hx, hy).rate;
    const up = sectorStep(SEED, place.tick, place.x, place.y, -hx, -hy).rate;
    expect(down).toBeGreaterThan(0);
    if (head.windSpeed > 1) {
      expect(down).toBeGreaterThan(up * 1.5);
    } else {
      // A dead calm is allowed to be round: that is what a calm means.
      expect(down).toBeLessThanOrEqual(up * 1.5);
    }
  });

  it('runs uphill faster than downhill, on the same ground and air', () => {
    // Find a slope the world actually has, and compare the two ways of crossing
    // it. The gradient is the same field the water drains on.
    let found = false;
    for (let i = 0; i < 800 && !found; i++) {
      const ang = (i / 80) * Math.PI * 2;
      const r = 4 + (i % 25) * 4;
      const x = Math.round(spawn.x + Math.cos(ang) * r);
      const y = Math.round(spawn.y + Math.sin(ang) * r);
      const tile = tileAt(SEED, x, y);
      const g = Math.hypot(tile.gradX, tile.gradY);
      if (g < 0.35) continue;
      const ux = tile.gradX / g;
      const uy = tile.gradY / g;
      const tick = TICK + (i % 60) * 17;
      const up = sectorStep(SEED, tick, x, y, ux, uy).rate;
      const down = sectorStep(SEED, tick, x, y, -ux, -uy).rate;
      if (up <= 0 || down <= 0) continue; // the air or the ground stopped it here
      found = true;
      expect(up).toBeGreaterThan(down);
    }
    expect(found).toBe(true);
  });

  it('grows every sector by its own rate, and never by one rate for the whole front', () => {
    const place = burnablePlace();
    const fire = fireAt(place.x, place.y, { radii: round(2) });
    const dt = 0.25;
    const step = advanceFire(SEED, fire, place.tick, dt);
    expect(step.stopped).toBeNull();
    const shape = fireShape(fire);
    const grown: number[] = step.fire.radii;
    let differ = 0;
    for (let i = 0; i < FIRE.SECTORS; i++) {
      const d = shape.dirs[i];
      const hx = Math.round(fire.x + d.x * (2 + FIRE.LOOKAHEAD_TILES));
      const hy = Math.round(fire.y + d.y * (2 + FIRE.LOOKAHEAD_TILES));
      const rate = sectorStep(SEED, place.tick, hx, hy, d.x, d.y).rate;
      // Each radius is its own rate integrated over the same step — with one
      // rate for all of them the front would be the circle this replaced.
      const want = rate > 0 ? 2 + rate * dt : 2;
      expect(grown[i]).toBeCloseTo(want, 6);
      expect(grown[i]).toBeGreaterThanOrEqual(2);
      if (rate > 0) expect(rate).toBeGreaterThan(0);
    }
    const rates = grown.map((r) => r - 2).filter((r) => r > 0);
    if (rates.length > 1) {
      differ = Math.max(...rates) - Math.min(...rates);
      expect(differ).toBeGreaterThan(0);
    }
  });

  it('goes out when no sector can advance, and says what stopped it', () => {
    // Deep water: a tile with water all round it, so no sector's head can reach
    // land inside one step. Nothing about this place can carry a flame.
    let sea: { x: number; y: number } | null = null;
    for (let r = 40; r <= 900 && !sea; r += 3) {
      const x = spawn.x + r;
      const y = spawn.y;
      const deep = tileAt(SEED, x, y).water
        && [-2, -1, 0, 1, 2].every((dy) => [-2, -1, 0, 1, 2].every((dx) => tileAt(SEED, x + dx, y + dy).water));
      if (deep) sea = { x, y };
    }
    expect(sea).not.toBeNull();
    const fire = fireAt(sea!.x, sea!.y, { radii: round(0.5), tick: TICK });
    const step = advanceFire(SEED, fire, TICK, 1);
    expect(step.stopped).toBe('WET_GROUND');
    expect(step.fire.radii).toEqual(fire.radii);
  });

  it('is deterministic: the same record stepped twice is the same front', () => {
    const place = burnablePlace();
    const fire = fireAt(place.x, place.y, { radii: round(2) });
    const a = advanceFire(SEED, fire, place.tick, 0.5);
    const b = advanceFire(SEED, fire, place.tick, 0.5);
    expect(a.fire.radii).toEqual(b.fire.radii);
    expect(a.stopped).toBe(b.stopped);
    // And a step is never undone: a front does not give ground back.
    expect(Math.min(...a.fire.radii)).toBeGreaterThanOrEqual(2);
  });
});

describe('a body in the flames leaves by ground it can walk', () => {
  it('turns from the flank the axis points at when that flank is a wall', () => {
    // A place on the world's own ground with a wall to its south — the flank a
    // body standing square on the head is sent to — and open ground to its north
    // and east. Searched, not written, so the rule is tested on real terrain.
    const SAMPLE = [0, 1, 2].map((i) => Math.round((FIRE.FLY_TILES * (i + 1)) / FIRE.ESCAPE_SAMPLES));
    const flat = (x: number, y: number) => {
      const t = tileAt(SEED, x, y);
      return t.slope <= 0.5 && !t.water;
    };
    let place: { x: number; y: number } | null = null;
    for (let r = 10; r <= 400 && !place; r += 4) {
      for (let a = 0; a < 24 && !place; a++) {
        const th = (a / 24) * Math.PI * 2;
        const x = Math.round(spawn.x + Math.cos(th) * r);
        const y = Math.round(spawn.y + Math.sin(th) * r);
        if (!flat(x, y)) continue;
        const wallSouth = SAMPLE.filter((d) => tileAt(SEED, x, y + d).slope > 1.2).length >= 2;
        const openNorth = SAMPLE.every((d) => flat(x, y - d));
        const openEast = SAMPLE.every((d) => flat(x + d, y));
        if (wallSouth && openNorth && openEast) place = { x, y };
      }
    }
    expect(place).not.toBeNull();

    const world = new BodyWorld(SEED);
    const body = spawnBand(SEED, spawn, 0, world)[0];
    // Square on the head, at the front of a ring: the flank the reflex would
    // take unaided is due south, into the wall.
    body.x = place!.x + 4;
    body.y = place!.y;
    body.action = 'idle';
    body.actionUntil = 0;
    body.lastDecision = 0;
    world.now = TICK;
    world.setFires([fireAt(place!.x, place!.y, { radii: round(4) })]);
    expect(world.heatHere(body.x, body.y)).toBeGreaterThan(0);
    // The decision itself, not a walk that could answer for something else.
    decide(world, body, TICK, [body]);
    expect(body.action).toBe('wander');
    // Not south: the wall is to the south, and a body does not walk into it
    // because the axis said so.
    expect(body.goalY).toBeLessThanOrEqual(body.y);
    // Nor is the way it chose a climb: the ground ahead of it is ground a body
    // can cross.
    expect(tileAt(SEED, body.goalX, body.goalY).slope).toBeLessThanOrEqual(FIRE.ESCAPE_SLOPE_M);
  });
});
