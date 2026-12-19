import { describe, expect, it } from 'vitest';
import {
  FIRE, WORLD, BODY, advanceFire, burntAreaTiles, burntAt, fallFires, fireAllSpent, fireHeatAt,
  fireShape, groundFood, headOf, ignitionRefusal, sectorSpent, tileAt,
} from '@ais/world';
import type { ClimateForcing, Fall, Fire } from '@ais/world';
import { createRuntime, freshSimState, spawnFor, stepRuntime, type WorldRuntime } from '../src/sim';

/**
 * A fire is an event of the world, and an event has an end.
 *
 * The defect these tests hold shut is the one an operator reports as "fires
 * arrive and kill everybody": a front whose sectors were merely *held* — by a
 * river, a bare patch, the damp of the evening — kept a ring of flame standing
 * on the same ground for the ten days the record lived, heating whoever stood
 * there, while the fire itself grew until it covered a continent. A front is
 * not one flame: it is twenty-four heads, each lit on the ground it reached,
 * and a head that meets ground or air that will not carry it is *out*. The fire
 * ends when its last head does, which is a thing the weather and the terrain
 * decide, and no body is cooked by a fire that is no longer there.
 *
 * The numbers here are the ones the mechanism already documents (a refused head
 * stops, `FIRE.REGROWTH_DAYS` is how long a scar lives); nothing in this file is
 * a cap on the world.
 */

const DAY = WORLD.MINUTES_PER_DAY;

/** A world of one seed, at the minute it is asked for, with its band. */
function runtime(seed: number, tick = 0): WorldRuntime {
  const spawn = spawnFor(seed);
  const sim = freshSimState(seed, spawn, tick);
  return createRuntime({
    id: 'fire-life', name: 'fire-life', seed, owner_id: 'test', tick, speed: 1, paused: 0,
    sim_state: JSON.stringify(sim), created_at: 0, updated_at: 0,
  });
}

/** A minute at which the air over this place would take a spark. */
function dryMinute(seed: number, x: number, y: number, from: number): number {
  let tick = from;
  for (let i = 0; i < 4 * 24 * 60; i++) {
    if (!ignitionRefusal(seed, tick, x, y)) return tick;
    tick += 10;
  }
  throw new Error('no dry minute in four days of this place');
}

function spark(seed: number, x: number, y: number, tick: number, id: string): Fire {
  const head = headOf(seed, tick, x, y);
  return {
    id, x, y, tick, dx: head.dx, dy: head.dy, windSpeed: head.windSpeed,
    radii: new Array(FIRE.SECTORS).fill(FIRE.SPARK_TILES), until: null, by: 'test',
  };
}

describe('a front burns the ground it can reach, and then it is out', () => {
  it('goes out on its own, on ground it can reach, without a hand to put it out', () => {
    const seed = 511910741;
    const rt = runtime(seed);
    const camp = rt.sim.bodies.find((b) => !b.cause)!;
    const tick = dryMinute(seed, Math.round(camp.x), Math.round(camp.y), 12 * 60);
    rt.row.tick = tick;
    rt.sim.lastBodyTick = tick;
    rt.sim.fires = [spark(seed, Math.round(camp.x), Math.round(camp.y), tick, 'front')];

    let out: number | null = null;
    let fire = rt.sim.fires[0];
    const events = [];
    for (let i = 0; i < 8 * DAY && out == null; i++) {
      events.push(...stepRuntime(rt));
      fire = rt.sim.fires.find((f) => f.id === 'front') ?? fire;
      if (fire.until != null) out = fire.until - tick;
    }

    // The front is out, and it was the ground and the air that put it out: every
    // one of its heads met something that would not carry it.
    expect(out, 'the front never went out: a stall is not an end').not.toBeNull();
    expect(fireAllSpent(fire)).toBe(true);
    expect(out!).toBeGreaterThan(0);
    expect(out!).toBeLessThan(2 * DAY);
    // The chronicle says what stopped it, from the same mechanism that ran it.
    const gone = events.find((e) => e.kind === 'fire' && (e.data as { state?: string }).state === 'out');
    expect(gone).toBeTruthy();
    expect(['WET_GROUND', 'NO_FUEL', 'TOO_DAMP', 'RAINING']).toContain((gone!.data as { reason: string }).reason);
    expect((gone!.data as { minutes: number }).minutes).toBe(Math.round(out!));
    // What it took it keeps: a front that ran is a scar, and the ground says so.
    const shape = fireShape(fire);
    expect(burntAreaTiles(fire)).toBeGreaterThan(0);
    expect(shape.reach).toBeGreaterThan(0);
  }, 300_000);

  it('does not kill the band it crosses', () => {
    const seed = 20260101;
    const rt = runtime(seed);
    const camp = rt.sim.bodies.find((b) => !b.cause)!;
    const x = Math.round(camp.x);
    const y = Math.round(camp.y);
    const tick = dryMinute(seed, x, y, 12 * 60);
    rt.row.tick = tick;
    rt.sim.lastBodyTick = tick;
    const alive = rt.sim.bodies.filter((b) => !b.cause).length;
    expect(alive).toBeGreaterThan(10);
    // A front lit *on* the band's own ground: the people run from it, and the
    // fire is not a blowtorch that holds them in a ring of flame for days.
    rt.sim.fires = [spark(seed, x, y, tick, 'camp-fire')];
    // A front is twenty-four heads standing on a ring, not one flame on the
    // ignition tile: `heatHere` at the camp itself is zero in this geometry
    // (session 140), so a test that lit the spark and watched the band proved
    // nothing — nobody was ever under the fire. One of the band is put on a
    // head's own tile, the premise is read off the same function the physiology
    // reads, and only then does the loop measure what the reflex layer does.
    const lit = rt.sim.fires[0]!;
    const litShape = fireShape(lit);
    const headAt = litShape.radii.indexOf(Math.max(...litShape.radii));
    const victim = rt.sim.bodies.find((b) => !b.cause && b.motherId === null)!;
    victim.x = lit.x + litShape.dirs[headAt]!.x * litShape.radii[headAt]!;
    victim.y = lit.y + litShape.dirs[headAt]!.y * litShape.radii[headAt]!;
    expect(fireHeatAt(rt.sim.fires, Math.round(victim.x), Math.round(victim.y), tick),
      'the body was not put in the front: the test proves nothing').toBeGreaterThan(0);
    const events = [];
    // A body the fire is under has one answer and it is the same one the
    // physiology reads: it runs. Every body that the flame front reaches is
    // stepping away from it in the same minute it is burnt, which is what the
    // tile the body stands on decides for both layers.
    let hot = 0;
    // How long each body has been in the heat without running from it. The
    // reflex layer answers on the body's own decision cadence, so the contract
    // is *within `BODY.DECISION_MINUTES`*, not "before the same tick".
    const standing = new Map<string, { since: number; most: number }>();
    for (let i = 0; i < 8 * DAY; i++) {
      // Whether the front is under a body must be read at the minute the step
      // *starts* from. The reflex layer answers inside the step, so a body that
      // was in the flame when the step began has already stepped out of it when
      // the step returns: read afterwards, the count stayed zero on a body that
      // was demonstrably in the front, and the probe proved nothing (session 140
      // — under this seed the whole front is spent within its first tenth of a
      // minute, so there was no later minute in which to catch anybody).
      const inFront = new Map<string, boolean>();
      for (const body of rt.sim.bodies) {
        if (body.cause) continue;
        inFront.set(body.id, fireHeatAt(rt.sim.fires, Math.round(body.x), Math.round(body.y), rt.row.tick) > 0);
      }
      events.push(...stepRuntime(rt));
      for (const body of rt.sim.bodies) {
        if (body.cause) continue;
        if (inFront.get(body.id)) hot++;
        const burnt = rt.bodyWorld.heatHere(body.x, body.y) > 0;
        if (!burnt || body.action === 'wander') {
          standing.delete(body.id);
          continue;
        }
        const had = standing.get(body.id) ?? { since: rt.row.tick, most: 0 };
        had.most = Math.max(had.most, rt.row.tick - had.since);
        standing.set(body.id, had);
      }
      const fire = rt.sim.fires.find((f) => f.id === 'camp-fire');
      if (fire && fire.until != null) break;
    }
    expect(hot, 'the front never reached anybody: the test proves nothing').toBeGreaterThan(0);
    for (const [id, spell] of standing) {
      expect(spell.most, `${id} stood in a flame front instead of running from it`)
        .toBeLessThanOrEqual(BODY.DECISION_MINUTES);
    }
    const dead = rt.sim.bodies.filter((b) => b.cause);
    const burned = dead.filter((b) => b.cause === 'burn' || b.cause === 'hyperthermia');
    expect(burned.map((b) => `${b.id}:${b.cause}`)).toEqual([]);
    // A fire lit under a band hurts it — burns are the record of that — and it
    // does not wipe it out.
    expect(events.some((e) => e.kind === 'death')).toBe(false);
    expect(rt.sim.bodies.filter((b) => !b.cause).length).toBe(alive);
  }, 300_000);

  it('heats the ground of a burning head and not the ground of a spent one', () => {
    const seed = 511910741;
    const tick = 12 * 60;
    const base = spark(seed, spawnFor(seed).x, spawnFor(seed).y, tick, 'hand');
    const fire: Fire = {
      ...base,
      radii: new Array(FIRE.SECTORS).fill(6),
      // Every head is out but one: the fire is still running on that one.
      spent: ((1 << FIRE.SECTORS) - 1) & ~1,
    };
    const shape = fireShape(fire);
    const at = (i: number) => ({
      x: Math.round(fire.x + shape.dirs[i].x * shape.radii[i]),
      y: Math.round(fire.y + shape.dirs[i].y * shape.radii[i]),
    });
    // The sector that still burns heats the ring its flames stand on.
    const live = at(0);
    expect(fireHeatAt([fire], live.x, live.y, tick)).toBe(1);
    // A head that went out does not: no flame, no heat, no body cooked in place.
    for (const i of [1, 5, 12, 23]) {
      expect(sectorSpent(fire, i)).toBe(true);
      const put = at(i);
      expect(fireHeatAt([fire], put.x, put.y, tick)).toBe(0);
    }
  });

  it('gives the state back the record once its scar has regrown', () => {
    const seed = 511910741;
    const rt = runtime(seed);
    const old = FIRE.REGROWTH_DAYS * DAY + 1;
    rt.row.tick = 30 * DAY;
    rt.sim.lastBodyTick = rt.row.tick;
    rt.sim.fires = [{
      ...spark(seed, spawnFor(seed).x, spawnFor(seed).y, 0, 'forgotten'),
      radii: new Array(FIRE.SECTORS).fill(8),
      until: rt.row.tick - old,
    }];
    // The scar is gone by the same law that draws it, so dropping the record
    // takes nothing from the world: the ground is the ground the seed gives.
    expect(burntAt(rt.sim.fires, rt.sim.fires[0].x, rt.sim.fires[0].y, rt.row.tick)).toBe(0);
    stepRuntime(rt);
    expect(rt.sim.fires.some((f) => f.id === 'forgotten')).toBe(false);

    // A fire still burning is state, however old.
    rt.sim.fires = [{ ...spark(seed, spawnFor(seed).x, spawnFor(seed).y, rt.row.tick, 'alive'), until: null }];
    stepRuntime(rt);
    expect(rt.sim.fires.some((f) => f.id === 'alive')).toBe(true);
  }, 300_000);

  it('lights one tile once, however many sparks one impact throws', () => {
    const seed = 511910741;
    const spawn = spawnFor(seed);
    const tick = dryMinute(seed, spawn.x, spawn.y, 12 * 60);
    const fall: Fall = { energyT: 40, x: spawn.x, y: spawn.y, tick, by: 'world' };
    const fires = fallFires(seed, fall, 1);
    const tiles = fires.map((f) => `${f.x},${f.y}`);
    expect(new Set(tiles).size).toBe(tiles.length);
    expect(fires.length).toBeLessThanOrEqual(WORLD.FALL_FIRES_MAX);
    for (const fire of fires) {
      expect(tileAt(seed, fire.x, fire.y).water).toBeFalsy();
      expect(ignitionRefusal(seed, tick, fire.x, fire.y)).toBeNull();
      expect(groundFood(tileAt(seed, fire.x, fire.y).biome, tileAt(seed, fire.x, fire.y).moisture, false))
        .toBeGreaterThan(0);
    }
  });
});

/**
 * A shore of standing water with dry ground on both sides: the one place where
 * a front that steps over its own ground shows itself, because the far bank is
 * every bit as burnable as the near one.
 */
function lakeShore(seed: number): { x: number; y: number } {
  const spawn = spawnFor(seed);
  for (let r = 4; r < 300; r++) {
    for (let a = 0; a < 32; a++) {
      const ang = (a / 32) * Math.PI * 2;
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      const x0 = Math.round(spawn.x + dx * r);
      const y0 = Math.round(spawn.y + dy * r);
      if (tileAt(seed, x0, y0).water) continue;
      let land = 0;
      while (land < 9 && !tileAt(seed, Math.round(x0 + dx * (land + 1)), Math.round(y0 + dy * (land + 1))).water) land++;
      if (land < 1 || land > 6) continue;
      let wide = 0;
      while (wide < 12 && tileAt(seed, Math.round(x0 + dx * (land + 1 + wide)), Math.round(y0 + dy * (land + 1 + wide))).water) wide++;
      const beyond = tileAt(seed, Math.round(x0 + dx * (land + 2 + wide)), Math.round(y0 + dy * (land + 2 + wide)));
      if (!beyond.water) return { x: x0, y: y0 };
    }
  }
  throw new Error('no lake near the spawn of this seed');
}

describe('a front takes the ground one tile at a time', () => {
  it('stops at a lake instead of stepping over it', () => {
    const seed = 511910741;
    const shore = lakeShore(seed);
    const tick = dryMinute(seed, shore.x, shore.y, 0);
    // Dry air over the lake for a month: the only thing left that can stop the
    // front is the water itself, so what it does at the shore is what it did.
    const dry: ClimateForcing[] = [
      {
        id: 'dry', field: 'humidity', delta: -0.55, x: shore.x, y: shore.y,
        radiusTiles: 200, from: tick, until: tick + 30 * WORLD.MINUTES_PER_DAY,
      },
    ];
    let fire = spark(seed, shore.x, shore.y, tick, 'lake');
    let stopped = false;
    for (let m = 0; m < 8 * 60 && !stopped; m += 16) {
      const step = advanceFire(seed, fire, tick + m, 16, dry);
      fire = step.fire;
      stopped = step.stopped;
    }
    const shape = fireShape(fire);
    // It ran: a front that sat on its spark would satisfy the invariant for the
    // wrong reason.
    expect(shape.reach).toBeGreaterThan(FIRE.LOOKAHEAD_TILES * 4);
    const crossed: string[] = [];
    for (let i = 0; i < FIRE.SECTORS; i++) {
      const d = shape.dirs[i];
      for (let t = 1; t <= shape.radii[i]; t += 0.5) {
        const x = Math.round(shape.cx + d.x * t);
        const y = Math.round(shape.cy + d.y * t);
        if (tileAt(seed, x, y).water) {
          crossed.push(`sector ${i} at ${x},${y}`);
          break;
        }
      }
    }
    expect(crossed, `the front burnt its way over standing water: ${crossed.join('; ')}`).toEqual([]);
  });
});
