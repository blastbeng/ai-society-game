import { describe, expect, it } from 'vitest';
import {
  BODY, BodyWorld, COLLECTIVE, NORM, agreedDecision,
  applyCollective, bodyView, carriedDecisions, collectiveCandidate, decide, findSpawn, forgetPractices,
  holdsPractice, notePractice, practiceFor, practiceInReach, reflexChoices, spawnBand, stepBodies,
  type Body, type Practice,
} from '../src';

/**
 * A practice (S4): the place a group chose, remembered after the agreement.
 *
 * What is proven here: a place becomes a practice only after the same agreement
 * has been taken part in `NORM.REPEATS` times, and it is the *last* place, never
 * the earliest; a practice answers one need and one verb; it is forgotten by the
 * clock that forgets everything else; a body walks to the place its people use
 * when the need fails again, past a nearer one, and **the verb never changes** —
 * the practice is a place, and the body layer still decides what the body is
 * doing; a bank that is no longer a bank, a place out of reach and an order
 * already in force all take precedence over the memory; and the same state names
 * the same place twice.
 */

const SEED = 1234;

function band(tick = 0): { world: BodyWorld; bodies: Body[] } {
  const spawn = findSpawn(SEED);
  const world = new BodyWorld(SEED);
  return { world, bodies: spawnBand(SEED, spawn, tick, world) };
}

/** Put every body in the state the test is about, and nothing else wrong. */
function settle(bodies: Body[], over: Partial<Body> = {}): void {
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
    Object.assign(body, over);
  }
}

/** A place the world says a body can drink from, found in the ground itself. */
function banks(world: BodyWorld, cx: number, cy: number, r: number): Array<{ x: number; y: number }> {
  const out: Array<{ x: number; y: number }> = [];
  for (let y = Math.round(cy) - r; y <= Math.round(cy) + r; y++) {
    for (let x = Math.round(cx) - r; x <= Math.round(cx) + r; x++) {
      const sense = world.local(x, y);
      if (sense.waterNear && sense.walkable) out.push({ x, y });
    }
  }
  return out;
}

/**
 * A body of the band that has more than one bank within the reach a practice
 * has, so that "the place its people use" and "the nearest place" can be two
 * different tiles. The main spawn guarantees water within reach, so this is the
 * spawn's own promise and not a lucky seed.
 */
function bodyWithTwoBanks(world: BodyWorld, bodies: Body[]): { body: Body; near: { x: number; y: number }; far: { x: number; y: number } } {
  for (const body of bodies) {
    // The reach of a practice is a distance, not a square: a bank in the corner
    // of the scanned window is outside it and is not a candidate.
    const found = banks(world, body.x, body.y, Math.floor(NORM.REACH_TILES))
      .filter((b) => Math.hypot(b.x - body.x, b.y - body.y) <= NORM.REACH_TILES);
    if (found.length < 2) continue;
    const byDistance = found
      .map((b) => ({ ...b, d: Math.hypot(b.x - body.x, b.y - body.y) }))
      .sort((a, b) => a.d - b.d);
    // A bank is only a place the body can walk to if a way exists from where it
    // stands: the test asks the same question the decision asks, instead of
    // assuming a shore is reachable.
    const near = byDistance.find((b) => world.route(Math.round(body.x), Math.round(body.y), b.x, b.y) != null);
    const far = byDistance.slice().reverse().find((b) =>
      near != null && b.d > near.d + 1 && world.route(Math.round(body.x), Math.round(body.y), b.x, b.y) != null);
    if (!near || !far) continue;
    return { body, near: { x: near.x, y: near.y }, far: { x: far.x, y: far.y } };
  }
  throw new Error('the spawn has no shore with two banks in reach');
}

describe('what a body remembers of an agreement', () => {
  it('becomes a practice on the third time the same place is chosen together', () => {
    let practices: Practice[] = [];
    const place = { need: 'body.water' as const, action: 'drink' as const, x: 12, y: -3 };
    const first = notePractice(practices, { ...place, tick: 0 });
    expect(first.born).toBe(false);
    expect(holdsPractice(first.practices[0])).toBe(false);
    const second = notePractice(first.practices, { ...place, tick: 60 });
    expect(second.born).toBe(false);
    expect(holdsPractice(second.practices[0])).toBe(false);
    const third = notePractice(second.practices, { ...place, tick: 120 });
    expect(third.born).toBe(true);
    expect(third.practices[0].times).toBe(NORM.REPEATS);
    expect(holdsPractice(third.practices[0])).toBe(true);
    // The count keeps rising: the fourth agreement is not news again.
    const fourth = notePractice(third.practices, { ...place, tick: 180 });
    expect(fourth.born).toBe(false);
    expect(fourth.practices[0].times).toBe(NORM.REPEATS + 1);
    expect(fourth.practices).toHaveLength(1);
  });

  it('remembers the last place the group chose, not the first', () => {
    let practices: Practice[] = [];
    for (const [i, x] of [10, 20, 30].entries()) {
      practices = notePractice(practices, { need: 'body.water', action: 'drink', x, y: 0, tick: i * 60 }).practices;
    }
    expect(practices).toHaveLength(1);
    expect(practices[0].x).toBe(30);
    expect(practiceFor(practices, 'body.water', 'drink')!.x).toBe(30);
    expect(practices[0].since).toBe(0);
    expect(practices[0].lastAt).toBe(120);
  });

  it('answers its own need and its own verb, and nothing else', () => {
    let practices: Practice[] = [];
    for (let i = 0; i < 3; i++) {
      practices = notePractice(practices, { need: 'body.water', action: 'drink', x: 4, y: 5, tick: i }).practices;
    }
    expect(practiceFor(practices, 'body.water', 'drink')).not.toBeNull();
    expect(practiceFor(practices, 'body.energy', 'drink')).toBeNull();
    expect(practiceFor(practices, 'body.water', 'forage')).toBeNull();
  });

  it('is not a practice while it has only been taken part in twice', () => {
    let practices: Practice[] = [];
    for (let i = 0; i < 2; i++) {
      practices = notePractice(practices, { need: 'body.water', action: 'drink', x: 4, y: 5, tick: i }).practices;
    }
    expect(practiceFor(practices, 'body.water', 'drink')).toBeNull();
  });

  it('is forgotten by the same clock that forgets a bond', () => {
    let practices: Practice[] = [];
    for (let i = 0; i < 3; i++) {
      practices = notePractice(practices, { need: 'body.water', action: 'drink', x: 4, y: 5, tick: 0 }).practices;
    }
    const almost = forgetPractices(practices, NORM.FORGET_DAYS * 1440);
    expect(almost.forgotten).toHaveLength(0);
    expect(almost.practices).toBe(practices);
    const gone = forgetPractices(practices, NORM.FORGET_DAYS * 1440 + 1);
    expect(gone.forgotten).toHaveLength(1);
    expect(gone.forgotten[0].need).toBe('body.water');
    expect(gone.practices).toHaveLength(0);
  });

  it('is used only while the body still lives near the place', () => {
    const practice: Practice = {
      need: 'body.water', action: 'drink', times: NORM.REPEATS, since: 0, lastAt: 0, x: 100, y: 100,
    };
    expect(practiceInReach(practice, 100 + NORM.REACH_TILES, 100)).toBe(true);
    expect(practiceInReach(practice, 100 + NORM.REACH_TILES + 1, 100)).toBe(false);
  });
});

describe('the practice is the band, and the body still decides', () => {
  it('walks a thirsty body to the place its people use, past the nearer bank', () => {
    const { world, bodies } = band(600);
    settle(bodies);
    const { body, near, far } = bodyWithTwoBanks(world, bodies);
    // Alone, the body goes to the nearest bank the ground offers.
    body.waterL = 0;
    decide(world, body, 600, bodies);
    expect(body.action).toBe('drink');
    const alone = { x: body.goalX, y: body.goalY };
    // The legs' own answer is not the practice place — that is the whole point.
    expect(alone).not.toEqual({ x: far.x, y: far.y });
    // With the place its people have chosen three times, it goes there.
    body.practices = [{
      need: 'body.water', action: 'drink', times: NORM.REPEATS, since: 0, lastAt: 600, x: far.x, y: far.y,
    }];
    const blood = { x: body.x, y: body.y, waterL: body.waterL };
    decide(world, body, 600, bodies);
    expect(body.action).toBe('drink');
    expect({ x: body.goalX, y: body.goalY }).toEqual({ x: far.x, y: far.y });
    // What the practice cost: the body walked past the nearest bank the ground
    // offers, because the place is not chosen by the legs but by the band.
    // (The reflex alone is not a fair yardstick here: `waterPath` floods to the
    // bank a *walk* ends at, which can lie beyond the nearest one.)
    const walked = Math.hypot(far.x - blood.x, far.y - blood.y);
    const nearest = Math.hypot(near.x - blood.x, near.y - blood.y);
    expect(walked).toBeGreaterThan(nearest);
    expect(Math.hypot(far.x - near.x, far.y - near.y)).toBeGreaterThan(0);
  });

  it('never changes the verb: a thirsty body drinks either way', () => {
    const { world, bodies } = band(600);
    settle(bodies);
    const { body, far } = bodyWithTwoBanks(world, bodies);
    body.waterL = 0;
    decide(world, body, 600, bodies);
    const aloneAction = body.action;
    body.practices = [{
      need: 'body.water', action: 'drink', times: NORM.REPEATS, since: 0, lastAt: 600, x: far.x, y: far.y,
    }];
    decide(world, body, 600, bodies);
    expect(body.action).toBe(aloneAction);
    expect(body.action).toBe('drink');
  });

  it('does not walk to a place that is no longer a bank', () => {
    const { world, bodies } = band(600);
    settle(bodies);
    const { body } = bodyWithTwoBanks(world, bodies);
    // A place with no water beside it, inside the reach: the memory of a lake
    // that has dried is not a reason to die of thirst beside it.
    let dry: { x: number; y: number } | null = null;
    for (let y = Math.round(body.y) - 4; y <= Math.round(body.y) + 4 && !dry; y++) {
      for (let x = Math.round(body.x) - 4; x <= Math.round(body.x) + 4 && !dry; x++) {
        const sense = world.local(x, y);
        if (sense.walkable && !sense.water && !sense.waterNear) dry = { x, y };
      }
    }
    expect(dry).not.toBeNull();
    body.waterL = 0;
    body.practices = [{
      need: 'body.water', action: 'drink', times: NORM.REPEATS, since: 0, lastAt: 600, x: dry!.x, y: dry!.y,
    }];
    decide(world, body, 600, bodies);
    expect({ x: body.goalX, y: body.goalY }).not.toEqual(dry);
    expect(body.action).toBe('drink');
  });

  it('is not used from across the valley, where a band has moved', () => {
    const { world, bodies } = band(600);
    settle(bodies);
    const { body, far } = bodyWithTwoBanks(world, bodies);
    body.waterL = 0;
    decide(world, body, 600, bodies);
    const alone = { x: body.goalX, y: body.goalY };
    // The same place, now a hundred tiles away: the body looks for water where
    // it stands instead of walking back to the life it left.
    body.practices = [{
      need: 'body.water', action: 'drink', times: NORM.REPEATS, since: 0, lastAt: 600,
      x: far.x + 100, y: far.y + 100,
    }];
    decide(world, body, 600, bodies);
    expect({ x: body.goalX, y: body.goalY }).toEqual(alone);
  });

  it('obeys an order already in force over the memory', () => {
    const { world, bodies } = band(600);
    settle(bodies);
    const { body, near, far } = bodyWithTwoBanks(world, bodies);
    body.waterL = 0;
    body.practices = [{
      need: 'body.water', action: 'drink', times: NORM.REPEATS, since: 0, lastAt: 600, x: far.x, y: far.y,
    }];
    // A group is at the nearer bank right now: the living order is news the
    // practice is not.
    body.intent = {
      action: 'drink', x: near.x, y: near.y, minutes: 30, because: '', issuedAt: 590,
      until: 630, sharedBy: 4, need: 'body.water', hops: 0,
    };
    decide(world, body, 600, bodies);
    expect({ x: body.goalX, y: body.goalY }).toEqual({ x: near.x, y: near.y });
  });

  it('names the same place twice: no clock, no chance', () => {
    const { world, bodies } = band(600);
    settle(bodies);
    const { body, far } = bodyWithTwoBanks(world, bodies);
    body.waterL = 0;
    body.practices = [{
      need: 'body.water', action: 'drink', times: NORM.REPEATS, since: 0, lastAt: 600, x: far.x, y: far.y,
    }];
    decide(world, body, 600, bodies);
    const first = { x: body.goalX, y: body.goalY, action: body.action };
    body.waterL = 0;
    decide(world, body, 600, bodies);
    expect({ x: body.goalX, y: body.goalY, action: body.action }).toEqual(first);
  });
});

describe('the agreement writes the memory, and the memory is what travels', () => {
  it('binds the group and notes the place on every member', () => {
    const { world, bodies } = band(0);
    settle(bodies);
    for (const body of bodies.slice(0, 5)) body.waterL = 0;
    const cluster = collectiveCandidate(world, bodies, 0)!;
    const decision = agreedDecision(reflexChoices(world, cluster, 0, bodies), cluster)!;
    const third = [0, 60, 120].map((tick) => applyCollective(cluster.members, decision, tick, 'body.water'));
    expect(third[0].born).toHaveLength(0);
    expect(third[1].born).toHaveLength(0);
    // The third agreement is the one that makes the place theirs, for every
    // member at once, and it says so.
    expect(third[2].born).toHaveLength(cluster.members.length);
    for (const member of cluster.members) {
      const practice = practiceFor(member.practices, 'body.water', 'drink');
      expect(practice).not.toBeNull();
      expect({ x: practice!.x, y: practice!.y }).toEqual({ x: decision.x, y: decision.y });
      expect(member.intent!.until).toBe(120 + COLLECTIVE.INTENT_MINUTES);
    }
  });

  it('is remembered by a body that sees the order happen and falls in with it', () => {
    const { world, bodies } = band(0);
    settle(bodies);
    const [carrier, joiner] = bodies;
    const order = { x: Math.round(carrier.x) + 2, y: Math.round(carrier.y) };
    joiner.x = carrier.x + 1;
    joiner.y = carrier.y;
    /** The carrier does the thing, the one beside it sees it and falls in. */
    const order_ = (tick: number) => {
      carrier.intent = {
        action: 'drink', x: order.x, y: order.y, minutes: 30, because: '', issuedAt: tick,
        until: tick + 30, sharedBy: 4, need: 'body.water', hops: 0,
      };
      carrier.waterL = 0;
      joiner.waterL = 0;
    };
    const step = (tick: number) => {
      order_(tick);
      return stepBodies(world, [carrier, joiner], tick, 4);
    };
    // A tell is a body-layer act, not a model's: `carriedDecisions` names it.
    // Read on copies — the probe must not spend the one hand the step below is
    // about to hand over.
    order_(0);
    const tells = carriedDecisions([{ ...carrier }, { ...joiner }], 1);
    expect(tells).toHaveLength(1);
    expect(tells[0].to).toEqual([joiner.id]);
    expect(tells[0].need).toBe('body.water');
    // …and the body layer is what writes the memory down, once per sighting.
    const first = step(2);
    expect(joiner.practices).toHaveLength(1);
    expect(joiner.practices[0]).toMatchObject({ need: 'body.water', action: 'drink', times: 1 });
    // Nothing is said at the first sighting: a place seen once is a coincidence.
    expect(first.some((e) => e.kind === 'norm')).toBe(false);
    // A body that is still acting on the order it fell in with keeps it: the
    // next sighting is possible only after that order has expired, which is the
    // physical limit of the carry, not the test's convenience.
    const second = step(40);
    expect(joiner.practices[0].times).toBe(2);
    expect(second.some((e) => e.kind === 'norm')).toBe(false);
    const third = step(80);
    expect(joiner.practices[0].times).toBe(NORM.REPEATS);
    // The third time is the crossing, and the chronicle hears it once.
    const born = third.filter((e) => e.kind === 'norm');
    expect(born).toHaveLength(1);
    expect(born[0].bodyId).toBe(joiner.id);
    expect(born[0].data).toMatchObject({ state: 'joined', need: 'body.water', action: 'drink', times: NORM.REPEATS });
  });
});

describe('the sheet is a window: it shows what the body holds, not what it is counting', () => {
  it('lists only the places the body has made its own', () => {
    const { bodies } = band(0);
    const body = bodies[0];
    let practices: Practice[] = [];
    // One place taken part in three times: held. One taken part in once: a note
    // the world is keeping, and not yet something this person does with anybody.
    for (let i = 0; i < NORM.REPEATS; i++) {
      practices = notePractice(practices, { need: 'body.water', action: 'drink', x: 4, y: 5, tick: i * 30 }).practices;
    }
    practices = notePractice(practices, { need: 'body.energy', action: 'forage', x: 9, y: 9, tick: 90 }).practices;
    expect(practices).toHaveLength(2);
    body.practices = practices;

    const view = bodyView(body, 120);
    expect(view.practices).toHaveLength(1);
    expect(view.practices![0].need).toBe('body.water');
    expect(view.practices![0].action).toBe('drink');
    expect(view.practices![0].times).toBe(NORM.REPEATS);
    // The state keeps both: the view is a window, not the memory itself.
    expect(body.practices).toHaveLength(2);
  });
});
