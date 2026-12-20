import { describe, expect, it } from 'vitest';
import {
  BODY, BodyWorld, WORLD, bodyView, cryOf, decide, energyFraction, facingToward, findSpawn, glycogenCapacity, lineOfSight, perceive,
  postureOf, signalOf, spawnBand, stepBodies, waterCapacity, waterFraction,
  type Body, type BodySignal, type Ground,
} from '../src/index';

/**
 * Perception is geometry and attention: what the eyes reach over the elevation
 * field, what the ears carry over a crest, and which few bodies a mind holds.
 * These tests are the mechanical form of that sentence; the behaviour that comes
 * out of it (a mother answering a cry) is tested at the end, because perception
 * that changes nothing would be a diagram.
 */

const DAY = WORLD.MINUTES_PER_DAY;

/**
 * The spawn search is the expensive part of any test that needs a band (a
 * deterministic search over thousands of candidate places), and it is a pure
 * function of the seed: it is computed once here and reused.
 */
const spawns = new Map<number, ReturnType<typeof findSpawn>>();
function spawnOf(seed: number): ReturnType<typeof findSpawn> {
  let spawn = spawns.get(seed);
  if (!spawn) {
    spawn = findSpawn(seed);
    spawns.set(seed, spawn);
  }
  return spawn;
}

/** A flat or shaped ground, in metres, for the sight lines. */
function groundAt(height: (x: number, y: number) => number): Ground {
  return { tile: (x, y) => ({ height: height(x, y) }) };
}

function signal(over: Partial<BodySignal> & { id: string; x: number; y: number }): BodySignal {
  return {
    level: 0,
    heightM: 1.75,
    sex: 'male',
    ageYears: 30,
    posture: 'standing',
    injury: 0,
    pregnancy: false,
    cry: 0,
    kin: null,
    ...over,
  };
}

const self = { id: 'me', x: 0, y: 0, heightM: 1.75 };

describe('a sight line is drawn against the elevation field', () => {
  const flat = groundAt(() => 0);

  it('sees what stands on open ground', () => {
    expect(lineOfSight(flat, 0, 0, 1.6, 30, 0, 1.6)).toBe(true);
  });

  it('does not see over a crest', () => {
    // A 40 m ridge five tiles along the line, between two people in a valley.
    const ridge = groundAt((x) => (x === 5 ? 40 : 0));
    expect(lineOfSight(ridge, 0, 0, 1.6, 10, 0, 1.6)).toBe(false);
  });

  it('sees across a shallow rise: a knoll is not a wall', () => {
    const knoll = groundAt((x) => (x === 5 ? 0.9 : 0));
    expect(lineOfSight(knoll, 0, 0, 1.6, 10, 0, 1.6)).toBe(true);
  });

  it('sees downhill into a valley and not through the shoulder of a ridge', () => {
    // Two people on the same slope with a spur between them at the shoulder.
    const spur = groundAt((x, y) => (x === 8 && y === 0 ? 30 : 0));
    expect(lineOfSight(spur, 0, 0, 1.6, 20, 0, 1.6)).toBe(false);
    expect(lineOfSight(flat, 0, 0, 1.6, 20, 0, 1.6)).toBe(true);
  });
});

describe('what a body perceives of another', () => {
  const flat = groundAt(() => 0);

  it('sees a body inside the reach of the eyes and not beyond it', () => {
    const near = perceive(flat, self, [signal({ id: 'a', x: 20, y: 0 })]);
    expect(near.bodies).toHaveLength(1);
    expect(near.bodies[0].heard).toBe(false);
    expect(near.bodies[0].distance).toBeCloseTo(20, 6);
    expect(near.bodies[0].bearing).toBeCloseTo(0, 6);

    const far = perceive(flat, self, [signal({ id: 'a', x: BODY.SIGHT_TILES + 5, y: 0 })]);
    expect(far.bodies).toHaveLength(0);
  });

  it('hears a cry over a ridge, and nothing else over it', () => {
    const ridge = groundAt((x) => (x === 10 ? 60 : 0));
    const crying = signal({ id: 'child', x: 25, y: 0, heightM: 0.8, ageYears: 0.2, cry: 0.8 });
    const silent = signal({ id: 'adult', x: 25, y: 1, cry: 0 });
    const seen = perceive(ridge, self, [crying, silent]);
    expect(seen.bodies.map((b) => b.id)).toEqual(['child']);
    expect(seen.bodies[0].heard).toBe(true);
  });

  it('hears a cry further than it sees, and only a loud enough one', () => {
    const heard = perceive(flat, self, [signal({ id: 'c', x: 70, y: 0, cry: 0.3, ageYears: 0.1 })]);
    expect(heard.bodies.map((b) => b.id)).toEqual(['c']);
    expect(heard.bodies[0].heard).toBe(true);

    const whisper = perceive(flat, self, [signal({ id: 'c', x: 70, y: 0, cry: BODY.CRY_AUDIBLE / 2, ageYears: 0.1 })]);
    expect(whisper.bodies).toHaveLength(0);
  });

  it('holds a few bodies in attention, the most urgent first', () => {
    const signals: BodySignal[] = [];
    // Twelve ordinary bodies inside the reach of the eyes, one cry beyond them.
    for (let i = 0; i < 12; i++) signals.push(signal({ id: `b${i}`, x: 4 + i * 1.5, y: 0 }));
    signals.push(signal({ id: 'cry', x: 40, y: 0, cry: 0.9, ageYears: 0.1 }));
    const seen = perceive(flat, self, signals);
    expect(seen.bodies).toHaveLength(BODY.ATTENTION_MAX);
    // The cry outranks a body standing closer to the perceiver.
    expect(seen.bodies[0].id).toBe('cry');
    // Everything the senses reached is still there for a question with a radius.
    expect(seen.all.length).toBe(13);
    expect(seen.nearest!.distance).toBeLessThan(seen.all[seen.all.length - 1].distance + 1e-9);
  });

  it('reads a body on the ground as lying and a dead body as dead', () => {
    const asleep: Body = { ...spawnBand(3, spawnOf(3), 0, new BodyWorld(3))[0] };
    asleep.action = 'sleep';
    // A body that has decided to sleep is not lying yet: it is walking to its
    // bed, and the drawing laid it down for the whole walk (live world, 3 953
    // steps of a "lying" body in motion, 2026-11-21).
    asleep.goalX = asleep.x + 8;
    asleep.goalY = asleep.y;
    asleep.engaged = false;
    expect(postureOf(asleep)).toBe('walking');
    // Arrived — nothing left to walk to — it stops, and then it is on the ground.
    asleep.goalX = null;
    asleep.goalY = null;
    expect(postureOf(asleep)).toBe('lying');
    const dead: Body = { ...asleep, cause: 'age' };
    expect(postureOf(dead)).toBe('dead');
    // And it carries no cry and no intent to walk.
    expect(signalOf(dead, 0).cry).toBe(0);
    expect(signalOf(dead, 0).posture).toBe('dead');
    // The view says the same thing once, so no layer has to guess it again.
    expect(bodyView(dead, 0).onGround).toBe(true);
  });

  it('gives a body nothing to perceive when it is alone', () => {
    const alone = perceive(flat, self, []);
    expect(alone.bodies).toHaveLength(0);
    expect(alone.nearest).toBeNull();
    expect(alone.cry).toBeNull();
  });
});

describe('a cry is the distress of a body that cannot say what is wrong', () => {
  function infant(tick: number): Body {
    const spawn = spawnOf(5);
    const world = new BodyWorld(5);
    const body: Body = { ...spawnBand(5, spawn, tick, world)[0] };
    body.bornAt = tick - 120 * DAY;
    body.sex = 'female';
    body.action = 'idle';
    return body;
  }

  it('is silent in an adult and loud in a hungry infant', () => {
    const tick = 0;
    const adult = infant(tick);
    adult.bornAt = tick - 30 * WORLD.MINUTES_PER_YEAR;
    expect(cryOf(adult, tick)).toBe(0);

    const child = infant(tick);
    child.energyKcal = glycogenCapacity(child) * 0.1;
    expect(cryOf(child, tick)).toBeGreaterThan(0.4);

    child.energyKcal = glycogenCapacity(child);
    child.waterL = 10;
    child.injury = 0;
    child.coreC = BODY.TARGET_CORE_C;
    expect(cryOf(child, tick)).toBe(0);
  });
});

describe('a mother hears her child and goes to it', () => {
  function pair(seed: number): { world: BodyWorld; mother: Body; child: Body; band: Body[] } {
    // Midday: the mother is not driven into a windbreak by the night, so what is
    // measured here is the answer to the cry and nothing else.
    const tick = 600;
    const spawn = spawnOf(seed);
    const world = new BodyWorld(seed);
    const band = spawnBand(seed, spawn, tick, world);
    const mother: Body = { ...band.find((b) => b.sex === 'female')! };
    mother.id = 'mother';
    mother.x = spawn.x;
    mother.y = spawn.y;
    mother.action = 'idle';
    mother.actionUntil = tick;
    mother.lastDecision = tick - BODY.DECISION_MINUTES;
    mother.nursingUntil = tick + 200 * DAY;
    mother.pregnant = null;
    const child: Body = {
      ...mother,
      id: 'child',
      sex: 'male',
      bornAt: tick - 120 * DAY,
      motherId: 'mother',
      pregnant: null,
      nursingUntil: null,
      carriedBy: null,
      injury: 0,
      health: 1,
      coreC: BODY.TARGET_CORE_C,
      // Hungry: the store is nearly empty, so the cry is loud and unmistakable.
      energyKcal: glycogenCapacity(mother) * 0.08,
      x: mother.x + 20,
      y: mother.y,
      // A child asleep where it lies: it does not wander off while the test
      // watches her answer its cry.
      action: 'sleep',
      actionUntil: tick + 10 * DAY,
      fatigue: 0.95,
      goalX: mother.x + 20,
      goalY: mother.y,
    };
    return { world, mother, child, band: [mother, child] };
  }

  it('walks to a crying child she cannot be nursing from, and the milk flows', () => {
    const { world, mother, child, band } = pair(42);
    // The child is beyond nursing range but inside hearing: a cry, not a sight.
    expect(Math.hypot(child.x - mother.x, child.y - mother.y)).toBeGreaterThan(BODY.NURSING_RANGE_TILES);

    decide(world, mother, 600, band);
    expect(mother.aware.some((p) => p.id === 'child' && p.kin === 'child' && p.cry > 0)).toBe(true);
    expect(mother.action).toBe('nurse');
    expect(mother.goalX).toBeCloseTo(child.x, 6);

    // Twenty tiles at the ten-minute day's 0.140625 tiles a simulated minute is
    // ~142 minutes of straight walking; the ground slows it, and thirst or a
    // windbreak can stand in the way before the cry is answered. A whole
    // simulated day (1 440 minutes) is the budget, and a miss names what she
    // was doing instead.
    let t = 600;
    let closest = Infinity;
    for (let i = 0; i < 480; i++) {
      t += 3;
      stepBodies(world, band, t, 3);
      closest = Math.min(closest, Math.hypot(child.x - mother.x, child.y - mother.y));
    }
    // She closed the distance she heard across.
    const where = `closest ${closest.toFixed(2)} at t=${t}: action ${mother.action} engaged ${mother.engaged} goal ${mother.goalX?.toFixed(1)},${mother.goalY?.toFixed(1)} at ${mother.x.toFixed(1)},${mother.y.toFixed(1)} water ${waterFraction(mother).toFixed(2)} energy ${energyFraction(mother).toFixed(2)} cause ${mother.cause} child at ${child.x.toFixed(1)},${child.y.toFixed(1)}`;
    expect(closest, where).toBeLessThanOrEqual(BODY.NURSING_RANGE_TILES);
  }, 120_000);

  it('the milk comes out of her own store, not out of the air', () => {
    const { world, mother, child } = pair(44);
    // At arm's length from the first step: the walk is not what is measured.
    child.x = mother.x + 1;
    child.goalX = child.x;
    const withMother = { mother: mother.energyKcal, child: child.energyKcal };
    stepBodies(world, [mother, child], 600, 30);
    const motherCost = withMother.mother - mother.energyKcal;

    // The same child, the same half hour, alone: what it burns is what it has.
    const alone: Body = { ...child, energyKcal: withMother.child, motherId: 'gone', x: child.x, y: child.y };
    stepBodies(world, [alone], 600, 30);
    // A nursed child can still run a deficit — a newborn burns more than a
    // breast gives — so the quantity to measure is the advantage the milk
    // bought, not a gain: it ends the half hour with more than it would have
    // had alone, and it has no more than its mother gave up.
    const advantage = child.energyKcal - alone.energyKcal;
    expect(advantage).toBeGreaterThan(0);
    expect(motherCost).toBeGreaterThan(0);
    expect(advantage).toBeLessThanOrEqual(motherCost);
  });

  it('does not answer a child she cannot hear, nor one she is already feeding', () => {
    const { world, mother, child, band } = pair(43);
    // Too far for a cry to carry.
    child.x = mother.x + BODY.CRY_HEAR_TILES + 30;
    decide(world, mother, 600, band);
    expect(mother.action).not.toBe('nurse');

    // Within reach already: nursing happens every step without an action.
    child.x = mother.x + 1;
    child.goalX = child.x;
    decide(world, mother, 600, band);
    expect(mother.action).not.toBe('nurse');
  });
});

describe('a band is a group of bodies that occupy the ground', () => {
  it('never puts two bodies in the same place', () => {
    const seed = 17;
    const spawn = spawnOf(seed);
    const world = new BodyWorld(seed);
    const bodies = spawnBand(seed, spawn, 0, world);
    for (let t = 0; t < DAY; t += 3) stepBodies(world, bodies, t, 3);

    let closest = Infinity;
    let spread = 0;
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        if (bodies[i].carriedBy || bodies[j].carriedBy) continue;
        const d = Math.hypot(bodies[i].x - bodies[j].x, bodies[i].y - bodies[j].y);
        closest = Math.min(closest, d);
        spread = Math.max(spread, d);
      }
    }
    // A tight pair is a terracing push that the ground refused; a pile is a bug.
    expect(closest).toBeGreaterThan(BODY.PERSONAL_SPACE_TILES * 0.5);
    expect(spread).toBeGreaterThan(3);
  }, 120_000);

  it('turns an idle body toward the body it perceives', () => {
    const seed = 19;
    const spawn = spawnOf(seed);
    const world = new BodyWorld(seed);
    const bodies = spawnBand(seed, spawn, 0, world);
    const a = bodies[0];
    const b = bodies[1];
    b.x = a.x + 3;
    b.y = a.y;
    b.action = 'idle';
    b.actionUntil = 1e9;
    a.fatigue = 0.05;
    // Fed, watered and warm: no need may take the decision before attention.
    a.energyKcal = glycogenCapacity(a) * 0.95;
    a.waterL = waterCapacity(a);
    a.coreC = BODY.TARGET_CORE_C;

    let looked = false;
    // Midday of a warm day: neither sleep nor a windbreak can take the decision
    // before attention does.
    for (let t = 600; t < 660; t += 2) {
      decide(world, a, t, [a, b]);
      const near = a.aware.find((p) => p.id === b.id);
      if (near && a.action === 'idle') {
        expect(a.facing).toBe(facingToward(near.bearing));
        looked = true;
      }
    }
    expect(looked).toBe(true);
  });
});

describe('perception is deterministic', () => {
  function lived(seed: number): string {
    const spawn = spawnOf(seed);
    const world = new BodyWorld(seed);
    const bodies = spawnBand(seed, spawn, 0, world);
    for (let t = 0; t < 2 * DAY; t += 3) stepBodies(world, bodies, t, 3);
    return JSON.stringify(bodies.map((b) => b.aware));
  }

  it('two runs of the same seed see the same world', () => {
    expect(lived(23)).toBe(lived(23));
  }, 120_000);
});
