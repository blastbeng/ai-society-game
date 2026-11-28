import { describe, expect, it } from 'vitest';
import {
  BODY, BodyWorld, COLLECTIVE, carriedDecisions, decide, findSpawn, spawnBand, type Body,
} from '../src';

/**
 * A decision that travels (S4).
 *
 * What is proven here: an order taken by a group is a *placed action* with a
 * lifetime, so a body that stands close enough to see it happen and holds no
 * order of its own falls in with it — the same place, the same need, the same
 * expiry, one hand further from the group; a body too far away is not reached;
 * a body with a plan keeps it; the order can be followed once more and then
 * stops being the group's order; the dead neither carry nor are told; and the
 * same band in the same state hands the same order to the same bodies, twice.
 */

const SEED = 1234;

function band(tick = 0): { world: BodyWorld; bodies: Body[] } {
  const spawn = findSpawn(SEED);
  const world = new BodyWorld(SEED);
  return { world, bodies: spawnBand(SEED, spawn, tick, world) };
}

/** A comfortable band with nothing failing and no order in force. */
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
  }
}

/** The order a group of four took: one bank, for the thirst they share. */
function groupOrder(x: number, y: number, until = 130) {
  return {
    action: 'drink' as const,
    x,
    y,
    minutes: COLLECTIVE.INTENT_MINUTES,
    because: '',
    issuedAt: 100,
    until,
    sharedBy: 4,
    need: 'body.water',
    hops: 0,
  };
}

describe('an order reaches the bodies that saw it happen', () => {
  it('gives a body with no plan of its own the place, the need and the expiry', () => {
    const { world, bodies } = band();
    settle(bodies);
    const [carrier, joiner, far] = bodies;
    carrier.x = 100;
    carrier.y = 100;
    carrier.intent = groupOrder(108, 100);
    joiner.x = 102;
    joiner.y = 100;
    far.x = 140;
    far.y = 100;
    const tells = carriedDecisions(bodies, 110);
    expect(tells).toHaveLength(1);
    expect(tells[0].by).toBe(carrier.id);
    expect(tells[0].to).toEqual([joiner.id]);
    expect(tells[0].need).toBe('body.water');
    expect(tells[0].hops).toBe(1);
    expect(tells[0].sharedBy).toBe(4);
    expect(joiner.intent).toMatchObject({
      action: 'drink',
      x: 108,
      y: 100,
      // The joiner inherits the group's clock, never a fresh one: an order
      // cannot renew itself by being overheard.
      until: 130,
      sharedBy: 4,
      need: 'body.water',
      hops: 1,
      carriedBy: carrier.id,
    });
    // Out of sight is out of the decision.
    expect(far.intent).toBeNull();
  });

  it('does not overwrite an order a body already holds', () => {
    const { world, bodies } = band();
    settle(bodies);
    const [carrier, other] = bodies;
    carrier.x = 100;
    carrier.y = 100;
    carrier.intent = groupOrder(108, 100);
    other.x = 103;
    other.y = 100;
    other.intent = {
      action: 'forage', x: 90, y: 90, minutes: 30, because: '', issuedAt: 100, until: 130, sharedBy: 0,
    };
    expect(carriedDecisions(bodies, 110)).toHaveLength(0);
    expect(other.intent!.action).toBe('forage');
    expect(other.intent!.x).toBe(90);
  });

  it('can be followed one more hand, and no further', () => {
    const { world, bodies } = band();
    settle(bodies);
    const [carrier, second, third] = bodies;
    carrier.x = 100;
    carrier.y = 100;
    carrier.intent = groupOrder(108, 100, 130);
    second.x = 102;
    second.y = 100;
    // Out of the group's sight, and inside the witness's: this body can only be
    // reached by the order changing hands.
    third.x = 105;
    third.y = 100;
    carriedDecisions(bodies, 110);
    expect(second.intent!.hops).toBe(1);
    expect(third.intent).toBeNull();
    // The witness now acts on it, and is seen in turn.
    carriedDecisions(bodies, 110);
    expect(third.intent).toMatchObject({ x: 108, hops: 2, carriedBy: second.id });
    // A third hand is a rumour: nothing more is passed on.
    const fourth = bodies[3];
    fourth.x = 107.5;
    fourth.y = 100;
    expect(carriedDecisions(bodies, 110)).toHaveLength(0);
    expect(fourth.intent).toBeNull();
  });

  it('is carried by nobody once it has expired', () => {
    const { world, bodies } = band();
    settle(bodies);
    const [carrier, joiner] = bodies;
    carrier.x = 100;
    carrier.y = 100;
    carrier.intent = groupOrder(108, 100, 130);
    joiner.x = 102;
    joiner.y = 100;
    expect(carriedDecisions(bodies, 131)).toHaveLength(0);
    expect(joiner.intent).toBeNull();
  });

  it('is neither carried by the dead nor told to them', () => {
    const { world, bodies } = band();
    settle(bodies);
    const [dead, joiner, carrier] = bodies;
    dead.x = 100;
    dead.y = 100;
    dead.cause = 'illness';
    dead.intent = groupOrder(108, 100);
    joiner.x = 102;
    joiner.y = 100;
    carrier.x = 104;
    carrier.y = 100;
    carrier.intent = groupOrder(108, 100);
    const tells = carriedDecisions(bodies, 110);
    expect(tells.map((t) => t.by)).toEqual([carrier.id]);
    expect(tells[0].to).toEqual([joiner.id]);
    expect(joiner.intent!.carriedBy).toBe(carrier.id);
  });

  it('hands the same order to the same bodies twice', () => {
    const run = () => {
      const { bodies } = band();
      settle(bodies);
      const [carrier, a, b] = bodies;
      carrier.x = 100;
      carrier.y = 100;
      carrier.intent = groupOrder(108, 100);
      a.x = 102;
      a.y = 100;
      b.x = 103;
      b.y = 101;
      return { tells: carriedDecisions(bodies, 110), bodies };
    };
    const one = run();
    const two = run();
    expect(JSON.stringify(one.tells)).toBe(JSON.stringify(two.tells));
    expect(one.tells[0].to).toEqual([one.bodies[1].id, one.bodies[2].id]);
  });
});

describe('the body that joined it acts on it', () => {
  it('walks to the place the group named, for the thirst it already had', () => {
    const { world, bodies } = band();
    settle(bodies);
    const [carrier, joiner] = bodies;
    carrier.x = 100;
    carrier.y = 100;
    carrier.intent = groupOrder(108, 100);
    joiner.x = 102;
    joiner.y = 100;
    joiner.waterL = 0;
    carriedDecisions(bodies, 100);
    expect(joiner.intent!.sharedBy).toBeGreaterThan(0);
    // A place has to be somewhere the legs can go: the bank the group agreed on
    // is read from the world, so the test uses the place the body itself finds.
    const alone = { ...structuredClone(joiner), id: `${joiner.id}~alone`, intent: null };
    decide(world, alone, 100, bodies);
    const bankX = alone.goalX;
    const bankY = alone.goalY;
    carrier.intent = groupOrder(bankX, bankY);
    carriedDecisions(bodies, 100);
    joiner.intent = { ...joiner.intent!, x: bankX, y: bankY };
    decide(world, joiner, 100, bodies);
    expect(joiner.action).toBe('drink');
    expect(joiner.goalX).toBe(bankX);
    expect(joiner.goalY).toBe(bankY);
  });
});
