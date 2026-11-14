import { describe, expect, it } from 'vitest';
import {
  BODY, BodyWorld, WorldClock, decide, energyFraction, findSpawn, spawnBand,
  stepBodies, waterFraction, worldTime, type Body, type Intention,
} from '../src/index';
import { observe, parseIntention } from '../src/will';

/**
 * The will is an order, not a hand.
 *
 * These tests are about the boundary the constitution draws: a deliberation
 * arrives from outside the tick as a *claim*; the world validates it, the body
 * may refuse it, and the body's own reflexes always keep the last word. Nothing
 * here needs a model: the intention is what a model is allowed to produce.
 */

const SEED = 1234;

function band(tick = 0): { world: BodyWorld; body: Body } {
  const spawn = findSpawn(SEED);
  const world = new BodyWorld(SEED);
  const body = spawnBand(SEED, spawn, tick, world)[0];
  // A body that is not failing, so that the will has room to be obeyed.
  body.waterL = body.waterL + 4;
  body.energyKcal = 2_600;
  body.fatigue = 0;
  body.coreC = 37;
  body.health = 1;
  body.injury = 0;
  body.actionUntil = -1;
  body.lastDecision = -1_000;
  return { world, body };
}

function order(body: Body, action: Intention['action'], x: number | null = null, y: number | null = null, minutes = 10): Intention {
  return { action, x, y, minutes, because: 'test', issuedAt: body.lastDecision, until: body.lastDecision + BODY.INTENT_MINUTES };
}

describe('an intention is validated before it can reach a body', () => {
  it('accepts an order the body layer could perform, and stamps it with time', () => {
    const verdict = parseIntention({ action: 'forage', x: 12, y: -4, minutes: 5, because: 'hungry' }, { tick: 100, x: 10, y: 0 });
    expect(verdict.reason).toBeNull();
    expect(verdict.intention).toMatchObject({ action: 'forage', x: 12, y: -4, minutes: 5, issuedAt: 100, until: 100 + BODY.INTENT_MINUTES });
  });

  it('refuses a verb the body does not have: the vocabulary is the engine\'s, not the model\'s', () => {
    expect(parseIntention({ action: 'build a hut' }, { tick: 0, x: 0, y: 0 }).reason).toBe('schema');
    expect(parseIntention({ action: 'pray' }, { tick: 0, x: 0, y: 0 }).reason).toBe('schema');
    expect(parseIntention('idle', { tick: 0, x: 0, y: 0 }).reason).toBe('schema');
  });

  it('refuses half a place, a place too far, and a place that is not a number', () => {
    expect(parseIntention({ action: 'wander', x: 4 }, { tick: 0, x: 0, y: 0 }).reason).toBe('half-a-place');
    expect(parseIntention({ action: 'wander', x: 100_000, y: 0 }, { tick: 0, x: 0, y: 0 }).reason).toBe('too-far');
    expect(parseIntention({ action: 'wander', x: Number.NaN, y: 0 }, { tick: 0, x: 0, y: 0 }).reason).toBe('schema');
  });

  it('clamps a long duration to the parameter, and refuses a duration that is not a duration', () => {
    const verdict = parseIntention({ action: 'idle', minutes: 600 }, { tick: 0, x: 0, y: 0 });
    expect(verdict.intention!.minutes).toBe(BODY.INTENT_MINUTES);
    expect(parseIntention({ action: 'idle', minutes: 10_000 }, { tick: 0, x: 0, y: 0 }).reason).toBe('schema');
  });
});

describe('the observation is the world\'s own state, compressed', () => {
  it('is deterministic and contains only what the body and the ground say', () => {
    const { world, body } = band();
    const a = observe(world, body, 0);
    const b = observe(world, body, 0);
    expect(b).toEqual(a);
    expect(a.body.id).toBe(body.id);
    expect(a.clock.season).toMatch(/spring|summer|autumn|winter/);
    expect(a.ground.biome.length).toBeGreaterThan(0);
    expect(Object.keys(a)).toEqual(['clock', 'air', 'body', 'ground', 'others']);
    // Attention is a mind's capacity, and the observation is bounded by it.
    expect(a.others.length).toBeLessThanOrEqual(BODY.ATTENTION_MAX);
  });

  it('sees the weather the body feels, from the same field as the header', () => {
    const { world, body } = band();
    const obs = observe(world, body, 600);
    expect(typeof obs.air.temperatureC).toBe('number');
    expect(typeof obs.air.windMps).toBe('number');
    expect(obs.air.category).toMatch(/clear|rain|snow|storm|fog|hail/);
  });
});

describe('the body obeys an order, and keeps the last word', () => {
  it('walks to the place the will named', () => {
    const { world, body } = band();
    const target = { x: body.x + 2, y: body.y + 1 };
    body.intent = order(body, 'wander', target.x, target.y);
    decide(world, body, body.lastDecision + 1, [body]);
    expect(body.action).toBe('wander');
    expect(body.goalX).toBe(target.x);
    expect(body.goalY).toBe(target.y);
  });

  it('stands still when the will says idle', () => {
    const { world, body } = band();
    body.intent = order(body, 'idle');
    decide(world, body, body.lastDecision + 1, [body]);
    expect(body.action).toBe('idle');
    expect(body.goalX).toBeNull();
  });

  it('is not talked out of thirst: a thirsty body drinks, whatever the will ordered', () => {
    const { world, body } = band();
    body.intent = order(body, 'wander', body.x + 40, body.y);
    // The body is dried out; the order is still in force and still wrong.
    body.waterL = 0.2;
    decide(world, body, body.lastDecision + 1, [body]);
    expect(body.action).toBe('drink');
    expect(body.goalX).not.toBeNull();
  });

  it('refuses a verb it cannot perform: a body that is not lactating cannot nurse', () => {
    const { world, body } = band();
    body.nursingUntil = null;
    body.intent = order(body, 'nurse', body.x + 1, body.y);
    decide(world, body, body.lastDecision + 1, [body]);
    expect(body.action).not.toBe('nurse');
  });

  it('forgets an order that has expired, and goes back to being a body', () => {
    const { world, body } = band();
    // The reflex of a body with nothing wrong is `idle` or `wander`, chosen by a
    // hash of where it stands — so "the action is not wander" cannot tell an
    // order from a reflex. The property that can is the one this test now
    // asserts: an expired order leaves the body deciding exactly as a body that
    // was never given one.
    const never = { ...body } as Body;
    body.intent = order(body, 'wander', body.x + 3, body.y);
    body.intent.until = 0;
    decide(world, body, 1_000, [body]);
    decide(world, never, 1_000, [never]);
    expect(body.intent).toBeNull();
    expect(body.action).toBe(never.action);
    expect(body.goalX).toBe(never.goalX);
    expect(body.goalY).toBe(never.goalY);
  });

  it('does not turn an order into a teleport: the body still has to walk', () => {
    const { world, body } = band();
    const x0 = body.x;
    body.intent = order(body, 'wander', body.x + 3, body.y, 20);
    let t = body.lastDecision;
    let worst = 0;
    let x = body.x;
    let y = body.y;
    for (let i = 0; i < 240; i++) {
      stepBodies(world, [body], t, 0.05);
      t += 0.05;
      worst = Math.max(worst, Math.hypot(body.x - x, body.y - y));
      x = body.x;
      y = body.y;
    }
    // At 0.05 simulated minutes a step buys 0.084 tiles; anything near a tile
    // would be a place the body was put rather than a place it walked to.
    expect(worst).toBeLessThan(0.4);
    expect(Math.hypot(body.x - x0, body.y - body.y)).toBeLessThan(6);
  });
});

describe('the body is still alive without a will', () => {
  it('lives a day with an intention that is nonsense for its state, as before', () => {
    const { world, body } = band();
    body.intent = null;
    let t = body.lastDecision;
    for (let i = 0; i < 1_440; i++) {
      stepBodies(world, [body], t, 1);
      t += 1;
    }
    expect(body.cause).toBeNull();
    expect(waterFraction(body)).toBeGreaterThan(0.2);
    expect(energyFraction(body)).toBeGreaterThan(0.05);
    const clock: WorldClock = worldTime(t);
    expect(clock.dayOfYear).toBeGreaterThanOrEqual(1);
  }, 60_000);
});
