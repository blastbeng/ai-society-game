import { describe, expect, it } from 'vitest';
import {
  BODY, BodyWorld, COLLECTIVE, POLICY, WORLD, agreedDecision, applyCollective, collectiveCandidate, decide,
  factsOfBody, failingNeedOf, findSpawn, freshWorldPolicy, recordSituation, reflexChoices, situationVector,
  spawnBand, stepBodies, type Body,
} from '../src';
// `Intention` lives behind its own entry point, exactly as the server reads it.
import type { Intention } from '../src/will';

/**
 * A decision taken together (S4).
 *
 * What is proven here: a group is the bodies that share *the same* failing need
 * within reach of each other, and nothing else — no rank, no role, no order of
 * speaking; the group's own agreement is what most of its bodies were about to
 * do, in a total order that two machines settle the same way; the decision
 * reaches every member as one intention with a count of minds on it; a body
 * whose reflex is taking the same action walks to the place the group named, and
 * a body doing something else is not moved; the dead are not participants; and
 * the same state produces the same group and the same deed, twice.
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
    Object.assign(body, over);
  }
}

/** Thirsty, all of them: the need the layer puts first. */
function thirsty(body: Body): void {
  body.waterL = 0;
}

describe('a group is a shared failing need within reach', () => {
  it('gathers the bodies whose own need is failing and are close enough to touch', () => {
    const { world, bodies } = band();
    settle(bodies);
    // The band is spawned around the spawn point; three of its bodies stand close.
    const core = bodies.slice(0, 5);
    const anchor = { x: core[0].x, y: core[0].y };
    for (const [i, body] of core.entries()) {
      body.x = anchor.x + i * 0.5;
      body.y = anchor.y;
      thirsty(body);
    }
    const cluster = collectiveCandidate(world, bodies, 0);
    expect(cluster).not.toBeNull();
    expect(cluster!.need.fact).toBe('body.water');
    expect(cluster!.need.depth).toBeGreaterThanOrEqual(COLLECTIVE.TRIGGER_DEPTH);
    expect(cluster!.members.map((m) => m.id)).toEqual(expect.arrayContaining(core.map((b) => b.id)));
    expect(cluster!.members.length).toBeGreaterThanOrEqual(COLLECTIVE.MIN_MEMBERS);
    // The mean of the members is where the group stands.
    expect(cluster!.x).toBeCloseTo(anchor.x + 1, 6);
    expect(cluster!.y).toBeCloseTo(anchor.y, 6);
  });

  it('leaves out a body that is far away, and one whose need is a different one', () => {
    const { world, bodies } = band();
    settle(bodies);
    const [a, b, c, far, hungry] = bodies;
    const anchor = { x: a.x, y: a.y };
    for (const [i, body] of [a, b, c].entries()) {
      body.x = anchor.x + i * 0.5;
      body.y = anchor.y;
      thirsty(body);
    }
    far.x = anchor.x + COLLECTIVE.REACH_TILES * 4;
    far.y = anchor.y;
    thirsty(far);
    hungry.x = anchor.x;
    hungry.y = anchor.y;
    hungry.energyKcal = 0;
    const cluster = collectiveCandidate(world, bodies, 0);
    expect(cluster).not.toBeNull();
    const ids = cluster!.members.map((m) => m.id);
    expect(ids).not.toContain(far.id);
    expect(ids).not.toContain(hungry.id);
  });

  it('is nobody when the band is merely comfortable', () => {
    const { world, bodies } = band();
    settle(bodies);
    expect(collectiveCandidate(world, bodies, 0)).toBeNull();
  });

  it('names the same group twice: no clock, no chance, no second table', () => {
    const { world, bodies } = band();
    settle(bodies);
    for (const body of bodies.slice(0, 6)) thirsty(body);
    const first = collectiveCandidate(world, bodies, 0);
    const second = collectiveCandidate(world, bodies, 0);
    expect(first!.members.map((m) => m.id)).toEqual(second!.members.map((m) => m.id));
    expect(first!.x).toBe(second!.x);
    expect(failingNeedOf(factsOfBody(world, bodies[0], 0))!.fact).toBe('body.water');
  });
});

describe('the agreement of a group that has no language', () => {
  it('is what most of its own bodies were about to do, and the place is one of them', () => {
    const { world, bodies } = band();
    settle(bodies);
    for (const body of bodies.slice(0, 6)) thirsty(body);
    const cluster = collectiveCandidate(world, bodies, 0)!;
    const choices = reflexChoices(world, cluster, 0, bodies);
    // Every member is thirsty, so every member's own body drinks.
    expect(choices.every((c) => c.action === 'drink')).toBe(true);
    const decision = agreedDecision(choices, cluster)!;
    expect(decision.action).toBe('drink');
    expect(decision.x).not.toBeNull();
    expect(decision.y).not.toBeNull();
    // The place is one a member's own legs were going to, never an average.
    expect(choices.some((c) => c.x === decision.x && c.y === decision.y)).toBe(true);
  });

  it('settles a tie by a total order, so two machines agree', () => {
    const cluster = {
      need: { fact: 'body.water' as const, healthy: 'gte' as const, depth: 2 },
      members: [], seed: {} as Body, x: 0, y: 0, spreadTiles: 0,
    };
    const decision = agreedDecision([
      { id: 'a', action: 'forage', x: 1, y: 1 },
      { id: 'b', action: 'drink', x: 2, y: 2 },
    ], cluster)!;
    expect(decision.action).toBe('drink');
    expect({ x: decision.x, y: decision.y }).toEqual({ x: 2, y: 2 });
  });
});

describe('the decision reaches the bodies, and the body has the last word', () => {
  it('binds every member with one intention that says how many minds took it', () => {
    const { world, bodies } = band();
    settle(bodies);
    for (const body of bodies.slice(0, 5)) thirsty(body);
    const cluster = collectiveCandidate(world, bodies, 0)!;
    const decision = agreedDecision(reflexChoices(world, cluster, 0, bodies), cluster)!;
    const { given } = applyCollective(cluster.members, decision, 30);
    expect(given).toHaveLength(cluster.members.length);
    for (const member of cluster.members) {
      expect(member.intent).toMatchObject({
        action: decision.action,
        x: decision.x,
        y: decision.y,
        sharedBy: cluster.members.length,
        issuedAt: 30,
        until: 30 + COLLECTIVE.INTENT_MINUTES,
      });
    }
  });

  /**
   * S4, session 115: an agreement is a place its people walk to, and it may not
   * take away a decision a member made for itself. Until this guard existed a
   * group's answer written on the same turn as one member's own deliberation
   * silently replaced that member's order — it happened to a body walking to
   * feed a person it had named, measured on seed 1234 of
   * `scripts/measure-share-named.ts`, where the errand was swapped for the
   * group's forage and never fed anybody.
   */
  it('keeps the order a member is already carrying, and binds the rest', () => {
    const { world, bodies } = band();
    settle(bodies);
    for (const body of bodies.slice(0, 5)) thirsty(body);
    const cluster = collectiveCandidate(world, bodies, 0)!;
    const decision = agreedDecision(reflexChoices(world, cluster, 0, bodies), cluster)!;
    const walker = cluster.members[0];
    const own: Intention = {
      action: 'forage', x: walker.x + 2, y: walker.y, minutes: 20,
      because: 'it is going under', issuedAt: 0, until: 20,
    };
    walker.intent = own;
    const { given } = applyCollective(cluster.members, decision, 0);
    expect(given).not.toContain(walker.id);
    expect(walker.intent).toBe(own);
    expect(given).toHaveLength(cluster.members.length - 1);
  });

  it('sends a body doing the agreed action to the agreed place, and nobody else', () => {
    const { world, bodies } = band();
    settle(bodies);
    const members = bodies.slice(0, 5);
    for (const body of members) thirsty(body);
    const cluster = collectiveCandidate(world, bodies, 0)!;
    const decision = agreedDecision(reflexChoices(world, cluster, 0, bodies), cluster)!;
    applyCollective(cluster.members, decision, 0);
    const walker = cluster.members[0];
    walker.x = decision.x!;
    walker.y = decision.y!;
    decide(world, walker, 0, bodies);
    // A place the group named is walked to: the body's goal is the group's,
    // whichever bank its own legs would have chosen alone.
    expect(walker.action).toBe('drink');
    expect(walker.goalX).toBe(decision.x);
    expect(walker.goalY).toBe(decision.y);
  });

  it('is refused when the body is about to do something else', () => {
    const { world, bodies } = band();
    settle(bodies);
    const walker = bodies[0];
    thirsty(walker);
    // A group that agreed on foraging does not make a thirsty body forage.
    walker.intent = {
      action: 'forage', x: walker.x + 3, y: walker.y, minutes: COLLECTIVE.INTENT_MINUTES,
      because: '', issuedAt: 0, until: COLLECTIVE.INTENT_MINUTES, sharedBy: 6,
    };
    decide(world, walker, 0, bodies);
    expect(walker.action).toBe('drink');
    expect(walker.goalX).not.toBe(walker.x + 3);
  });

  it('does not count the dead, and does not bind them', () => {
    const { world, bodies } = band();
    settle(bodies);
    const members = bodies.slice(0, 4);
    for (const body of members) thirsty(body);
    const cluster = collectiveCandidate(world, bodies, 0)!;
    const decision = agreedDecision(reflexChoices(world, cluster, 0, bodies), cluster)!;
    members[1].cause = 'illness';
    members[1].intent = null;
    const { given } = applyCollective(cluster.members, decision, 0);
    expect(given).not.toContain(members[1].id);
    expect(members[1].intent).toBeNull();
    expect(given.length).toBe(cluster.members.length - 1);
  });

  it('ignores a place the body cannot walk to, and goes where it would have gone', () => {
    const { world, bodies } = band();
    settle(bodies);
    const walker = bodies[0];
    thirsty(walker);
    // A place beyond anywhere the legs can search: the agreement names it, and
    // the body does not walk into the air for it.
    const unreachable = { x: walker.x + 5000, y: walker.y + 5000 };
    walker.intent = {
      action: 'drink', x: unreachable.x, y: unreachable.y, minutes: COLLECTIVE.INTENT_MINUTES,
      because: '', issuedAt: 0, until: COLLECTIVE.INTENT_MINUTES, sharedBy: 4,
    };
    decide(world, walker, 0, bodies);
    expect(walker.action).toBe('drink');
    expect({ x: walker.goalX, y: walker.goalY }).not.toEqual(unreachable);
  });
});

describe('a reflex copy is a question, never a life', () => {
  /**
   * Session 177: `reflexChoices` ran `decide` on a clone of each member, and
   * `decide` closed the member's open act on the clone and filed it in the
   * shared pool under the copy's name. Each probe re-filed the same key, the
   * pool held the one life many times, the label picked it twice — and the
   * reload probe of seed 7 (day 30) caught a live curation of 32 picks that came
   * back as 28, because `normalizePolicy` drops repeats.
   */
  it('files no experience and leaves the member\'s open act for the member to close', () => {
    const { world, bodies } = band();
    settle(bodies);
    const policy = freshWorldPolicy(SEED);
    world.setPolicy(policy);
    for (const body of bodies.slice(0, 6)) thirsty(body);
    const cluster = collectiveCandidate(world, bodies, 0)!;
    // Every member carries the open act of a quiet decision, old enough to measure.
    for (const member of cluster.members) {
      recordSituation(member.policy!, situationVector({ water: 0.5, energy: 0.5 }), 0, {
        energy: 0.5, water: 0.5, warmth: 0.6, fatigue: 0.2, injury: 0,
      }, 0);
    }
    const tick = POLICY.MIN_WINDOW_MINUTES + 30;
    const choices = reflexChoices(world, cluster, tick, bodies);
    expect(choices.every((c) => c.action === 'drink')).toBe(true);
    // The world's mind is untouched: the copy lived nothing, so nothing was filed.
    expect(policy.pool).toHaveLength(0);
    expect(policy.curation).toBeNull();
    expect(policy.steps).toBe(0);
    // The member's open act is still open: the probe closed its own copy only.
    for (const member of cluster.members) {
      expect(member.policy!.situation).not.toBeNull();
      expect(member.policy!.outcomes).toBe(0);
    }
    // Asking again files nothing either.
    reflexChoices(world, cluster, tick + 4, bodies);
    expect(policy.pool).toHaveLength(0);
  });
});

describe('the group is made of the world it stands in', () => {
  it('forms again after a day of real weather, without anybody telling it to', () => {
    const { world, bodies } = band();
    // No settling: a real band, in the real spawn, stepped by the real clock.
    let groups = 0;
    const end = WORLD.MINUTES_PER_DAY;
    for (let tick = 0; tick < end; tick += 8) {
      stepBodies(world, bodies, tick, 8);
      if (collectiveCandidate(world, bodies, tick)) groups++;
    }
    expect(groups).toBeGreaterThan(0);
  });
});
