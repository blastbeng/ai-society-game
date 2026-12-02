import { describe, expect, it } from 'vitest';
import {
  BODY, BodyWorld, NORM,
  applyPractices, bondOf, findSpawn, keepingNow, practiceKept, practiceMissed, sharedPractice, spawnBand,
  type Body, type Practice,
} from '../src';

/**
 * An expectation (S4): the social half of a practice.
 *
 * Session 98 made a practice a cue — a place a body walks to when a need fails.
 * What is proven here is what the *others* do to it: two people who know each
 * other and keep the same place for the same need in the same hour grow a little
 * trust; a companion that shares the practice, fails the same need, is within
 * reach and does not come is *felt* as a let-down (a little trust withdrawn, a
 * little resentment laid down) once a day, never as a punishment. All of it is
 * read from position, action and the bodies' own state — nothing is authored.
 */

const SEED = 1234;

function band(tick = 60): { world: BodyWorld; bodies: Body[] } {
  const spawn = findSpawn(SEED);
  const world = new BodyWorld(SEED);
  return { world, bodies: spawnBand(SEED, spawn, tick, world) };
}

/** Put every body in a healthy state, so the test's own failure is the only one. */
function settle(bodies: Body[]): void {
  for (const body of bodies) {
    body.waterL = BODY.WATER_CAPACITY_L_PER_KG * body.massKg;
    body.energyKcal = Math.max(body.energyKcal, BODY.GLYCOGEN_KCAL_PER_KG * body.massKg);
    body.fatigue = 0;
    body.coreC = BODY.TARGET_CORE_C;
    body.injury = 0;
    body.health = 1;
    body.intent = null;
    body.aware = [];
    body.practices = [];
    body.action = 'idle';
    body.goalX = null;
    body.goalY = null;
  }
}

/** A water practice held by `n` times, at a place. */
function waterPractice(x: number, y: number, times = NORM.REPEATS): Practice {
  return { need: 'body.water', action: 'drink', times, since: 0, lastAt: 0, x, y };
}

describe('a practice names where a body stands, and what two bodies share', () => {
  it('is kept only where the body stands, doing the verb it is about', () => {
    const place = waterPractice(10, 10);
    expect(keepingNow([place], 10, 10, 'drink')?.need).toBe('body.water');
    expect(keepingNow([place], 10 + NORM.SHARE_TILES, 10, 'drink')).not.toBeNull();
    expect(keepingNow([place], 10 + NORM.SHARE_TILES + 1, 10, 'drink')).toBeNull();
    // The verb is the practice's own: standing at the bank for another reason is
    // not keeping the practice.
    expect(keepingNow([place], 10, 10, 'forage')).toBeNull();
    // A note below the repeat threshold is not yet a practice.
    expect(keepingNow([waterPractice(10, 10, 1)], 10, 10, 'drink')).toBeNull();
  });

  it('is shared only for the same need and verb at the same place', () => {
    const a = [waterPractice(10, 10)];
    const drifter = [waterPractice(10 + NORM.SHARE_TILES, 10)];
    const other = [{ need: 'body.energy', action: 'forage', times: NORM.REPEATS, since: 0, lastAt: 0, x: 10, y: 10 } as Practice];
    expect(sharedPractice(a, drifter)).not.toBeNull();
    expect(sharedPractice(a, other)).toBeNull();
  });
});

describe('two people who know each other keep a place, or one is let down', () => {
  it('credits trust to two people who keep the same place together', () => {
    const { world, bodies } = band(60);
    settle(bodies);
    const [a, b] = bodies;
    bondOf(a, b.id, 0);
    bondOf(b, a.id, 0);
    const place = waterPractice(a.x, a.y);
    a.practices = [place];
    b.practices = [waterPractice(a.x + 1, a.y)];
    a.x = place.x;
    a.y = place.y;
    b.x = place.x + 1;
    b.y = place.y;
    a.waterL = 0;
    b.waterL = 0;
    a.action = 'drink';
    b.action = 'drink';
    const before = a.bonds[b.id].trust;
    const events = applyPractices(world, [a, b], 60);
    expect(a.bonds[b.id].trust).toBeGreaterThan(before);
    expect(b.bonds[a.id].trust).toBeGreaterThan(0);
    expect(events.some((e) => e.kind === 'norm' && (e.data as Record<string, unknown>).state === 'together')).toBe(true);
    // One hour, one keeping: the same minute is not counted twice.
    expect(a.bonds[b.id].keptAt).toBe(60);
  });

  it('withdraws a little trust from a companion that shares the practice and does not come', () => {
    const { world, bodies } = band(60);
    settle(bodies);
    const [a, b] = bodies;
    bondOf(a, b.id, 0).trust = 0.5;
    const place = waterPractice(a.x, a.y);
    a.practices = [place];
    b.practices = [waterPractice(place.x, place.y)];
    a.x = place.x;
    a.y = place.y;
    a.waterL = 0;
    a.action = 'drink';
    // B fails the same need, is within reach, and is not on its way there.
    b.x = place.x + 4;
    b.y = place.y;
    b.waterL = 0;
    b.action = 'idle';
    b.goalX = null;
    b.goalY = null;
    const before = a.bonds[b.id].trust;
    const events = applyPractices(world, [a, b], 60);
    expect(a.bonds[b.id].trust).toBeLessThan(before);
    expect(a.bonds[b.id].resentment).toBeGreaterThan(0);
    // Nothing is taken from the one that stayed away: no punishment, only a feeling.
    expect(b.bonds[a.id]).toBeUndefined();
    const letdown = events.find((e) => e.kind === 'norm' && (e.data as Record<string, unknown>).state === 'letdown');
    expect(letdown).toBeTruthy();
    expect((letdown!.data as Record<string, unknown>).otherId).toBe(b.id);
    expect((letdown!.data as Record<string, unknown>).need).toBe('body.water');
  });

  it('does not let down a companion that is already walking to the place', () => {
    const { world, bodies } = band(60);
    settle(bodies);
    const [a, b] = bodies;
    bondOf(a, b.id, 0).trust = 0.5;
    const place = waterPractice(a.x, a.y);
    a.practices = [place];
    b.practices = [waterPractice(place.x, place.y)];
    a.x = place.x;
    a.y = place.y;
    a.waterL = 0;
    a.action = 'drink';
    b.x = place.x + 4;
    b.y = place.y;
    b.waterL = 0;
    b.action = 'drink';
    b.goalX = place.x;
    b.goalY = place.y;
    const before = a.bonds[b.id].trust;
    const events = applyPractices(world, [a, b], 60);
    expect(a.bonds[b.id].trust).toBe(before);
    expect(events.some((e) => e.kind === 'norm' && (e.data as Record<string, unknown>).state === 'letdown')).toBe(false);
  });

  it('does not let down a companion that is not failing the same need', () => {
    const { world, bodies } = band(60);
    settle(bodies);
    const [a, b] = bodies;
    bondOf(a, b.id, 0).trust = 0.5;
    const place = waterPractice(a.x, a.y);
    a.practices = [place];
    b.practices = [waterPractice(place.x, place.y)];
    a.x = place.x;
    a.y = place.y;
    a.waterL = 0;
    a.action = 'drink';
    // B shares the practice and is in reach, but B is not thirsty.
    b.x = place.x + 4;
    b.y = place.y;
    b.waterL = BODY.WATER_CAPACITY_L_PER_KG * b.massKg;
    const before = a.bonds[b.id].trust;
    const events = applyPractices(world, [a, b], 60);
    expect(a.bonds[b.id].trust).toBe(before);
    expect(events.some((e) => e.kind === 'norm' && (e.data as Record<string, unknown>).state === 'letdown')).toBe(false);
  });
});

describe('an expectation is remembered on a clock, and never punished', () => {
  it('counts one wrong a day, not one an hour', () => {
    const { bodies } = band(60);
    settle(bodies);
    const [a, b] = bodies;
    bondOf(a, b.id, 0).trust = 0.5;
    expect(practiceMissed(a, b.id, 60)).toBe(true);
    expect(a.bonds[b.id].letDownAt).toBe(60);
    // The same hour, and the same day: one wrong.
    expect(practiceMissed(a, b.id, 120)).toBe(false);
    expect(practiceMissed(a, b.id, 60 + NORM.LETDOWN_REFIRE_MINUTES - 1)).toBe(false);
    // A day later the same absence is a new wrong.
    expect(practiceMissed(a, b.id, 60 + NORM.LETDOWN_REFIRE_MINUTES)).toBe(true);
  });

  it('credits at most one keeping an hour, and never a bond that is a memory', () => {
    const { bodies } = band(60);
    settle(bodies);
    const [a, b, c] = bodies;
    bondOf(a, b.id, 0);
    expect(practiceKept(a, b.id, 60)).toBe(true);
    expect(practiceKept(a, b.id, 61)).toBe(false);
    expect(practiceKept(a, b.id, 120)).toBe(true);
    // A dead bond is a memory: nothing moves it again.
    bondOf(a, c.id, 0);
    bondOf(a, c.id, 0).dead = true;
    expect(practiceKept(a, c.id, 60)).toBe(false);
    expect(practiceMissed(a, c.id, 60)).toBe(false);
  });
});
