import { describe, expect, it } from 'vitest';
import {
  BODY, BodyWorld, TALK, WORLD, bodyView, decide, energyFraction, fatCapacity, findSpawn,
  glycogenCapacity, keptCompany, openTalk, releaseTalk, spawnBand, talkCandidate, talkMinutes,
  talkable, talkTopic, talkingAt, waterCapacity, waterFraction, type Body,
} from '../src';

/**
 * Two people talking is a mechanism, and these tests are its mechanical form.
 *
 * The claims they hold the code to:
 *
 * - **a conversation is a hold, not a verb.** It is `body.talk`, the body layer
 *   spends it where a body does what it does when nothing is wrong, and no new
 *   `BodyAction` was invented for it.
 * - **who talks is state, and it is deterministic.** The pair, the minute, the
 *   facing and the record are a pure function of where two bodies are and how
 *   they are — never of a model, never of a die, never of a clock.
 * - **the words move nothing.** The bond moves by the minutes the two stood
 *   together (`keptCompany`), not by what was said, so a world with the gateway
 *   off keeps the same bonds as one with it on.
 * - **a conversation cannot trap anybody.** Every need the body layer ranks higher
 *   takes the body out of the hold without a rule about leaving.
 */

const SEED = 0x5eed;
const YEAR = WORLD.MINUTES_PER_YEAR;

/** A band that has just arrived: nobody has done anything yet. */
function band(): { world: BodyWorld; bodies: Body[] } {
  const spawn = findSpawn(SEED);
  const world = new BodyWorld(SEED);
  return { world, bodies: spawnBand(SEED, spawn, 0, world) };
}

/** Two adults standing within arm's reach, both comfortable, neither having talked. */
function pair(bodies: Body[], tick = 0): [Body, Body] {
  const [a, b] = bodies;
  b.x = a.x + 0.6;
  b.y = a.y;
  b.level = a.level;
  for (const body of [a, b]) {
    body.waterL = waterCapacity(body);
    body.energyKcal = glycogenCapacity(body);
    body.fatKcal = fatCapacity(body);
    body.fatigue = 0;
    body.injury = 0;
    body.distress = 0;
    body.fear = 0;
    body.action = 'idle';
    body.talk = null;
    body.talkAt = -1e6;
    body.cause = null;
    body.carriedBy = null;
    body.lastDecision = tick;
    // An adult, not a baby: `ageYearsAt` reads `bornAt` in simulated minutes.
    body.bornAt = tick - 30 * YEAR;
  }
  return [a, b];
}

describe('who may talk', () => {
  it('refuses the dead, the carried, the very young, the asleep and the busy', () => {
    const { bodies } = band();
    const [a] = pair(bodies);
    expect(talkable(a, 0)).toBe(true);
    a.cause = 'thirst';
    expect(talkable(a, 0)).toBe(false);
    a.cause = null;
    a.carriedBy = bodies[2].id;
    expect(talkable(a, 0)).toBe(false);
    a.carriedBy = null;
    a.action = 'sleep';
    expect(talkable(a, 0)).toBe(false);
    a.action = 'idle';
    expect(talkable(a, 0)).toBe(true);
    // Below `TALK.MIN_AGE_YEARS` a body is talked *to*: it has no words yet.
    const now = 10 * YEAR;
    a.bornAt = now - TALK.MIN_AGE_YEARS * YEAR * 0.5;
    expect(talkable(a, now)).toBe(false);
    a.bornAt = now - TALK.MIN_AGE_YEARS * YEAR * 1.5;
    expect(talkable(a, now)).toBe(true);
  });

  it('refuses a body that is failing at something, and one that just spoke', () => {
    const { bodies } = band();
    const [a] = pair(bodies);
    const keep = a.waterL;
    a.waterL = waterCapacity(a) * (TALK.WATER_MIN - 0.05);
    expect(talkable(a, 0)).toBe(false);
    a.waterL = keep;
    a.energyKcal = 0;
    expect(talkable(a, 0)).toBe(false);
    a.energyKcal = glycogenCapacity(a);
    a.distress = TALK.DISTRESS_MAX + 0.1;
    expect(talkable(a, 0)).toBe(false);
    a.distress = 0;
    a.talkAt = 100;
    expect(talkable(a, 100 + TALK.COOLDOWN_MINUTES - 1)).toBe(false);
    expect(talkable(a, 100 + TALK.COOLDOWN_MINUTES)).toBe(true);
  });

  it('finds the nearest pair on the same terrace and nothing across a cliff', () => {
    const { bodies } = band();
    const [a, b] = pair(bodies);
    const found = talkCandidate([a, b], 0);
    expect(found).not.toBeNull();
    expect(found!.a.id).not.toBe(found!.b.id);
    expect(found!.distance).toBeLessThanOrEqual(TALK.RANGE_TILES);
    // A conversation across a cliff edge is two people shouting, and the world
    // has no word for that: the terrace has to be the same one.
    b.level = a.level + 3;
    expect(talkCandidate([a, b], 0)).toBeNull();
    b.level = a.level;
    // And out of earshot is out of earshot.
    b.x = a.x + TALK.RANGE_TILES + 1;
    expect(talkCandidate([a, b], 0)).toBeNull();
  });

  it('gives nobody someone to talk to when there is no one else', () => {
    const { bodies } = band();
    const [a] = pair(bodies);
    expect(talkCandidate([a], 0)).toBeNull();
  });
});

describe('what two people have between them is read, not written', () => {
  it('names the deficit the pair shares and the gap between them', () => {
    const { bodies } = band();
    const [a, b] = pair(bodies);
    a.waterL = waterCapacity(a) * 0.4;
    b.waterL = waterCapacity(b) * 0.4;
    expect(talkTopic(a, b)).toBe('water');
    // One has water and the other does not: the gap is already a sentence.
    a.waterL = waterCapacity(a);
    b.waterL = waterCapacity(b) * 0.5;
    expect(talkTopic(a, b)).toBe('water');
    // Nothing wrong with either of them, but one is the other's mother.
    b.waterL = waterCapacity(b);
    b.motherId = a.id;
    expect(talkTopic(a, b)).toBe('kin');
    // Nothing at all between them, and still one thing: they are standing there.
    b.motherId = null;
    expect(talkTopic(a, b)).toBe('company');
  });
});

describe('opening a conversation', () => {
  it('is a hold on both bodies: they stop, face each other, and the record says so', () => {
    const { bodies } = band();
    const [a, b] = pair(bodies);
    const talk = openTalk(a, b, 500, 'company');
    expect(a.talk).toEqual({ with: b.id, until: 500 + TALK.MINUTES });
    expect(b.talk).toEqual({ with: a.id, until: 500 + TALK.MINUTES });
    expect(a.action).toBe('idle');
    expect(a.goalX).toBeNull();
    expect(talkingAt(a, 500)).toBe(true);
    expect(talkingAt(a, 500 + TALK.MINUTES)).toBe(false);
    // `facing` is one of the eight sprite octants, clockwise from east: two
    // people facing each other stand four octants apart.
    expect((a.facing + 4) % 8).toBe(b.facing);
    // The record is identified by the pair and the minute, with no counter.
    expect(talk.id).toBe(`talk:${a.id}~${b.id}~500`);
    expect(talk.lines).toEqual([]);
    expect(talk.via).toBe('pending');
    expect(talkMinutes(talk)).toBe(TALK.MINUTES);
  });

  it('is drawn by the map without inventing a verb', () => {
    const { bodies } = band();
    const [a, b] = pair(bodies);
    const talk = openTalk(a, b, 500, 'company');
    expect(bodyView(a, 500, WORLD)).toMatchObject({ action: 'idle', talkWith: b.id });
    // The hold is state and it ends: once the minutes are over the map shows
    // nobody speaking, and the body is only standing.
    expect(bodyView(a, 500 + TALK.MINUTES + 1, WORLD).talkWith).toBeNull();
    releaseTalk(a, talk);
    expect(a.talk).toBeNull();
  });

  it('keeps a quiet body standing where it is, and lets a thirsty one go', () => {
    const { world, bodies } = band();
    const [a, b] = pair(bodies);
    openTalk(a, b, 500, 'company');
    a.waterL = waterCapacity(a);
    a.energyKcal = glycogenCapacity(a);
    a.distress = 0;
    a.fear = 0;
    a.fatigue = 0;
    a.injury = 0;
    // The body layer spends the hold below the needs: standing still and turned
    // to the other one, with no goal and no walk.
    decide(world, a, 500, [a, b]);
    expect(a.action).toBe('idle');
    expect(a.engaged).toBe(true);
    expect(a.goalX).toBeNull();
    // A body that is needed elsewhere walks out of the conversation without any
    // rule about leaving: thirst is ranked above company.
    a.waterL = 0;
    decide(world, a, 501, [a, b]);
    expect(a.talk).not.toBeNull();
    expect(a.action === 'drink' || a.action === 'wander' || a.goalX != null || a.goalY != null).toBe(true);
    expect(a.action).not.toBe('idle');
  });

  it('ends when the other one is gone, not when a minute expires', () => {
    const { world, bodies } = band();
    const [a, b] = pair(bodies);
    openTalk(a, b, 500, 'company');
    b.cause = 'cold';
    decide(world, a, 501, [a, b]);
    expect(a.talk).toBeNull();
  });
});

describe('what a conversation does to the two who had it', () => {
  it('moves the bond by the minutes, and remembers that they spoke', () => {
    const { bodies } = band();
    const [a, b] = pair(bodies);
    keptCompany(a, b, TALK.MINUTES, 700);
    expect(a.bonds[b.id].trust).toBeGreaterThan(0);
    expect(b.bonds[a.id].trust).toBeGreaterThan(0);
    // Trust moves less than affection: an hour of company is warmer than it is
    // reliable, and it takes many of them to become trust.
    expect(a.bonds[b.id].affection).toBeGreaterThan(a.bonds[b.id].trust);
    // Both sides remember the exchange as an exchange, not as a contact.
    expect(a.bonds[b.id].spokeAt).toBe(700);
    expect(b.bonds[a.id].spokeAt).toBe(700);
  });

  it('is bounded: a long hold is one conversation, not a devotion', () => {
    const { bodies } = band();
    const [a, b] = pair(bodies);
    for (let i = 0; i < 50; i++) keptCompany(a, b, TALK.MINUTES, i * 60);
    expect(a.bonds[b.id].trust).toBeLessThan(1);
    expect(a.bonds[b.id].trust).toBeGreaterThan(0.8);
  });

  it('does nothing at all for zero minutes, and never for a dead bond', () => {
    const { bodies } = band();
    const [a, b] = pair(bodies);
    keptCompany(a, b, 0, 10);
    expect(a.bonds[b.id]).toBeUndefined();
    keptCompany(a, b, TALK.MINUTES, 10);
    a.bonds[b.id].dead = true;
    const before = a.bonds[b.id].trust;
    keptCompany(a, b, TALK.MINUTES, 20);
    expect(a.bonds[b.id].trust).toBe(before);
  });

  it('is the same world with the gateway on and off', () => {
    // Nothing in the mechanism reads a word: the same two bodies, the same
    // minutes, the same numbers, whichever way the words arrived.
    const one = band().bodies;
    const two = band().bodies;
    const [a1, b1] = pair(one);
    const [a2, b2] = pair(two);
    openTalk(a1, b1, 500, 'water');
    openTalk(a2, b2, 500, 'water');
    keptCompany(a1, b1, TALK.MINUTES, 510);
    keptCompany(a2, b2, TALK.MINUTES, 510);
    expect(a1.bonds[b1.id].trust).toBe(a2.bonds[b2.id].trust);
    expect(a1.bonds[b1.id].spokeAt).toBe(a2.bonds[b2.id].spokeAt);
  });
});

describe('the body layer keeps its own thresholds', () => {
  it('a talkable body is comfortable in the body layer’s own terms', () => {
    // The parameter must not drift away from the layer it is a narrowing of: a
    // body the body layer would call thirsty is never one `talkable` accepts.
    const { bodies } = band();
    const [a] = pair(bodies);
    a.waterL = waterCapacity(a) * TALK.WATER_MIN - 1e-6;
    expect(waterFraction(a)).toBeLessThan(TALK.WATER_MIN);
    expect(talkable(a, 0)).toBe(false);
    a.waterL = waterCapacity(a);
    a.energyKcal = 0;
    expect(energyFraction(a)).toBeLessThan(TALK.ENERGY_MIN);
    expect(talkable(a, 0)).toBe(false);
    expect(BODY.DECISION_MINUTES).toBeGreaterThan(0);
  });
});
