import { describe, expect, it } from 'vitest';
import {
  BODY, BodyWorld, WORLD, blocked, bondOf, bondViews, decayBonds, decide, exchange, findSpawn, grieved, knows, nursed,
  fedBy, normalizeBond, roomBetween, sharedWarmth, spawnBand, stepBodies, updateAffect, warmthPreference,
  type Body, type Bond,
} from '../src/index';

/**
 * The relation between two bodies is a mechanism, not a catalogue of feelings.
 *
 * These tests are the mechanical form of the sentence: every quantity moves only
 * because something measurable happened between the two, the record is directed,
 * everything decays, and the quantity changes what a body does on the map. A bond
 * that could be set by writing it down, or a mood that never moved a decision,
 * would be decoration, and the tests below would not pass.
 */

/** The part of a body these tests need: nobody's physiology is under test here. */
function holder(): { bonds: Record<string, Bond>; distress: number; fear: number } {
  return { bonds: {}, distress: 0, fear: 0 };
}

const REF = BODY.BOND_WARMTH_REFERENCE_KCAL;

describe('a bond is made by what happened, never by being near', () => {
  it('is empty until an outcome occurs, and it is directed', () => {
    const a = holder();
    const b = holder();
    expect(Object.keys(a.bonds)).toHaveLength(0);
    sharedWarmth(a, 'b', REF, 0);
    expect(knows(a, 'b')).toBe(true);
    // The other body has learned nothing: it was the one giving the heat.
    expect(knows(b, 'a')).toBe(false);
    // One reference huddle closes the documented share of the gap.
    expect(a.bonds.b.trust).toBeCloseTo(BODY.BOND_TRUST_GAIN, 6);
    expect(a.bonds.b.affection).toBeCloseTo(BODY.BOND_AFFECTION_GAIN, 6);
    // Heat is not matter: nothing is owed for being warm beside somebody.
    expect(a.bonds.b.debtKcal).toBe(0);
    // And no heat, no bond at all.
    const c = holder();
    sharedWarmth(c, 'b', 0, 0);
    expect(knows(c, 'b')).toBe(false);
  });

  it('saturates: a night of huddling is trust, and never more than 1', () => {
    const a = holder();
    for (let i = 0; i < 200; i++) sharedWarmth(a, 'b', REF, i * 10);
    expect(a.bonds.b.trust).toBeLessThan(1);
    expect(a.bonds.b.trust).toBeGreaterThan(0.95);
    expect(a.bonds.b.affection).toBeGreaterThan(0.95);
  });

  it('counts occasions, not steps: a night is one night', () => {
    const a = holder();
    for (let i = 0; i < 60; i++) sharedWarmth(a, 'b', REF / 60, 0);
    expect(a.bonds.b.contacts).toBe(1);
    sharedWarmth(a, 'b', REF / 60, BODY.BOND_CONTACT_GAP_MINUTES);
    expect(a.bonds.b.contacts).toBe(2);
  });
});

describe('milk is a debt of matter and two records', () => {
  it('credits the child with what it received and the mother with the care', () => {
    const mother = { id: 'm', bonds: {} as Record<string, Bond> };
    const child = holder();
    nursed(child, mother, 'c', 500, true, 0);
    // The child owes the energy it could not get for itself...
    expect(child.bonds.m.debtKcal).toBe(500);
    expect(child.bonds.m.affection).toBeGreaterThan(0);
    // ...and the mother's own record of the child holds no debt: she was not paid,
    // she spent. Two bodies, two directions, two different histories.
    expect(mother.bonds.c.debtKcal).toBe(0);
    expect(mother.bonds.c.affection).toBeGreaterThan(0);
    // A cry that was answered is quiet: the child's fear falls.
    const scared = holder();
    scared.fear = 0.8;
    nursed(scared, mother, 'c', 0, false, 0);
    expect(scared.bonds.m).toBeUndefined();
    nursed(scared, mother, 'c', 0, true, 0);
    expect(scared.bonds.m.affection).toBeGreaterThan(0);
  });

  it('records the matter that moved, not what was offered', () => {
    const mother = { id: 'm', bonds: {} as Record<string, Bond> };
    const child = holder();
    nursed(child, mother, 'c', 0, false, 0);
    expect(knows(child, 'm')).toBe(false);
  });
});

describe('a blocked way is the only harm one body does another', () => {
  it('leaves wariness and a grudge, and never a debt', () => {
    const a = holder();
    blocked(a, 'b', 0.5, 0);
    expect(a.bonds.b.fear).toBeCloseTo(BODY.BOND_BLOCK_FEAR * 0.5, 6);
    expect(a.bonds.b.resentment).toBeCloseTo(BODY.BOND_BLOCK_RESENTMENT * 0.5, 6);
    expect(a.bonds.b.debtKcal).toBe(0);
    // A shove that did not block anything teaches nothing at all.
    const c = holder();
    blocked(c, 'b', 0, 0);
    expect(knows(c, 'b')).toBe(false);
  });

  it('is worn down by heat received afterwards', () => {
    const a = holder();
    blocked(a, 'b', 1, 0);
    const grudge = a.bonds.b.resentment;
    const wariness = a.bonds.b.fear;
    sharedWarmth(a, 'b', REF, 10);
    expect(a.bonds.b.resentment).toBeLessThan(grudge);
    expect(a.bonds.b.fear).toBeLessThan(wariness);
  });
});

describe('grief is recognition, once', () => {
  it('raises distress and turns the bond into a memory that never moves again', () => {
    const a = holder();
    sharedWarmth(a, 'b', REF * 20, 0);
    const before = { ...a.bonds.b };
    expect(grieved(a, 'b', 100)).toBe(true);
    expect(a.distress).toBeGreaterThan(0);
    expect(a.bonds.b.dead).toBe(true);
    // Seen again on the ground, it is not a second loss.
    const distress = a.distress;
    expect(grieved(a, 'b', 200)).toBe(false);
    expect(a.distress).toBe(distress);
    // And nothing that happens now can reach the dead.
    sharedWarmth(a, 'b', REF * 5, 300);
    expect(a.bonds.b.trust).toBe(before.trust);
    // A body it never knew is only a body on the ground.
    expect(grieved(a, 'stranger', 300)).toBe(false);
    expect(a.distress).toBe(distress);
  });
});

describe('forgetting is a mechanism, not a cap', () => {
  it('fades what nothing renews, and drops it when nothing is left', () => {
    const a = holder();
    sharedWarmth(a, 'b', REF * 4, 0);
    const trust = a.bonds.b.trust;
    decayBonds(a, 0, 30 * WORLD.MINUTES_PER_DAY);
    expect(a.bonds.b.trust).toBeCloseTo(trust * Math.exp(-1), 4);
    // Two months of nothing and the body is a stranger again.
    let tick = 30 * WORLD.MINUTES_PER_DAY;
    for (let day = 0; day < 120; day++) {
      tick += WORLD.MINUTES_PER_DAY;
      decayBonds(a, tick, WORLD.MINUTES_PER_DAY);
    }
    expect(knows(a, 'b')).toBe(false);
  });

  it('keeps a debt while it is still a debt, and holds the dead longer', () => {
    const a = holder();
    const mother = { id: 'm', bonds: {} as Record<string, Bond> };
    nursed(a, mother, 'c', 4000, false, 0);
    let tick = 0;
    for (let day = 0; day < 120; day++) {
      tick += WORLD.MINUTES_PER_DAY;
      decayBonds(a, tick, WORLD.MINUTES_PER_DAY);
    }
    // Nothing of the feeling is left, but 4 000 kcal is not forgotten in a season.
    expect(knows(a, 'm')).toBe(true);
    expect(a.bonds.m.debtKcal).toBeGreaterThan(BODY.BOND_FORGET_DEBT_KCAL);

    const living = holder();
    const dead = holder();
    sharedWarmth(living, 'x', REF * 4, 0);
    sharedWarmth(dead, 'x', REF * 4, 0);
    grieved(dead, 'x', 0);
    const l0 = living.bonds.x.trust;
    const d0 = dead.bonds.x.trust;
    decayBonds(living, 0, 10 * WORLD.MINUTES_PER_DAY);
    decayBonds(dead, 0, 10 * WORLD.MINUTES_PER_DAY);
    expect(dead.bonds.x.trust / d0).toBeGreaterThan(living.bonds.x.trust / l0);
  });
});

describe('the bond moves the body on the map', () => {
  it('widens the room two bodies keep, and is symmetric', () => {
    const a = holder();
    const b = holder();
    expect(roomBetween(a, 'b', b, 'a')).toBeCloseTo(BODY.PERSONAL_SPACE_TILES, 9);
    blocked(a, 'b', 1, 0);
    const afraid = roomBetween(a, 'b', b, 'a');
    expect(afraid).toBeGreaterThan(BODY.PERSONAL_SPACE_TILES);
    // The room is a gap between two bodies: whichever of them is wary, it is the
    // same gap, and the push moves them apart by the same amount each.
    expect(roomBetween(b, 'a', a, 'b')).toBeCloseTo(afraid, 9);
    expect(roomBetween(a, 'b', b, 'a')).toBeLessThanOrEqual(BODY.PERSONAL_SPACE_TILES * (1 + BODY.BOND_FEAR_SPACE));
  });

  it('is worth a few tiles in the choice of whom to be warm beside', () => {
    const a = holder();
    sharedWarmth(a, 'trusted', REF * 6, 0);
    blocked(a, 'feared', 1, 0);
    expect(warmthPreference(a, 'trusted')).toBeGreaterThan(0);
    expect(warmthPreference(a, 'feared')).toBeLessThan(0);
    expect(warmthPreference(a, 'stranger')).toBe(0);
  });

  it('a cold body walks to the one it trusts, not to the one it fears', () => {
    const seed = 42;
    const spawn = findSpawn(seed);
    const world = new BodyWorld(seed);
    const bodies = spawnBand(seed, spawn, 0, world);
    const self = bodies[0];
    const trusted = bodies[1];
    const feared = bodies[2];
    const others = bodies.slice(3);
    // Two bodies at the same distance, in two different directions: without a
    // bond the choice is a tie broken by the walk, with one it is not a tie.
    self.x = spawn.x;
    self.y = spawn.y;
    trusted.x = self.x + 6;
    trusted.y = self.y;
    feared.x = self.x;
    feared.y = self.y + 6;
    for (const other of others) {
      other.x = self.x + 400;
      other.y = self.y + 400;
    }
    // Cold, fed and watered: the only thing left to want is warmth.
    self.coreC = BODY.HUDDLE_BELOW_C - 1.2;
    self.distress = 0;
    self.energyKcal = 9999;
    self.waterL = 99;
    self.fatigue = 0;
    sharedWarmth(self, trusted.id, REF * 8, 0);
    blocked(self, feared.id, 1, 0);
    // A tick on which it is not raining: huddling with the soaked keeps nobody dry.
    let tick = 0;
    while (world.sensed(tick, self.x, self.y).precipitation > 0.4 && tick < 1440) tick += 4;
    decide(world, self, tick, bodies);
    expect(self.action === 'shelter' || self.action === 'sleep').toBe(true);
    const gx = self.goalX ?? self.x;
    const gy = self.goalY ?? self.y;
    const toTrusted = Math.hypot(gx - trusted.x, gy - trusted.y);
    const toFeared = Math.hypot(gx - feared.x, gy - feared.y);
    expect(toTrusted).toBeLessThan(toFeared);
    expect(toTrusted).toBeLessThan(1.5);
  });
});

describe('affect is state, and it is smoothed', () => {
  it('rises towards what the needs say and never past it', () => {
    const body = { distress: 0, fear: 0, coreC: BODY.TARGET_CORE_C, injury: 0, health: 1 };
    updateAffect(body, 1, 1, 60);
    expect(body.distress).toBeCloseTo(0, 6);
    // Thirsty: the target is the deficit, reached over hours rather than at once.
    updateAffect(body, 0, 1, 60);
    expect(body.distress).toBeGreaterThan(0);
    expect(body.distress).toBeLessThan(1);
    const oneHour = body.distress;
    for (let i = 0; i < 10; i++) updateAffect(body, 0, 1, 60);
    expect(body.distress).toBeGreaterThan(oneHour);
    expect(body.distress).toBeLessThanOrEqual(1);
    expect(body.distress).toBeGreaterThan(0.95);
  });

  it('fears down to nothing unless the world pushes it back up', () => {
    const body = { distress: 0, fear: 1, coreC: BODY.TARGET_CORE_C, injury: 0, health: 1 };
    for (let i = 0; i < 24 * 30; i++) updateAffect(body, 1, 1, 60);
    expect(body.fear).toBeLessThan(0.001);
  });
});

describe('a band that lives together comes to know each other', () => {
  const spawn = findSpawn(1234);

  function live(days: number): { bodies: Body[]; world: BodyWorld } {
    const world = new BodyWorld(1234);
    const bodies = spawnBand(1234, spawn, 0, world);
    for (let t = 0; t < days * WORLD.MINUTES_PER_DAY; t += 3) stepBodies(world, bodies, t, 3);
    return { bodies, world };
  }

  function bondDigest(bodies: Body[]): string {
    let h = 2166136261;
    const feed = (v: number): void => {
      h ^= Math.round(v * 1000) | 0;
      h = Math.imul(h, 16777619);
    };
    for (const b of bodies) {
      for (const id of Object.keys(b.bonds).sort()) {
        const bond = b.bonds[id];
        feed(bond.trust + bond.fear + bond.affection + bond.resentment);
        feed(bond.debtKcal);
      }
      feed(b.distress);
      feed(b.fear);
    }
    return (h >>> 0).toString(16);
  }

  it('makes bonds out of shared warmth, and they are not symmetric', () => {
    const { bodies } = live(20);
    const alive = bodies.filter((b) => !b.cause);
    const withBonds = alive.filter((b) => Object.keys(b.bonds).length > 0);
    expect(withBonds.length).toBeGreaterThan(0);
    // Two bodies do not know each other equally: they were not warm for the same
    // minutes, they did not give each other the same things.
    let asymmetric = 0;
    for (const b of alive) {
      for (const id of Object.keys(b.bonds)) {
        const other = bodies.find((o) => o.id === id);
        if (!other) continue;
        const back = other.bonds[b.id];
        const here = b.bonds[id];
        if (!back || Math.abs(here.trust - back.trust) > 0.01) asymmetric += 1;
      }
    }
    expect(asymmetric).toBeGreaterThan(0);
    // Nobody is born knowing anybody: every bond above was made by an outcome.
    for (const body of bodies) {
      for (const id of Object.keys(body.bonds)) {
        expect(id).not.toBe(body.id);
        expect(body.bonds[id].contacts).toBeGreaterThan(0);
      }
    }
    // The sheet shows the strongest bonds and says how many there are.
    for (const body of withBonds) {
      const views = bondViews(body);
      expect(views.length).toBeLessThanOrEqual(BODY.BOND_VIEW_MAX);
      expect(views.length).toBeGreaterThan(0);
    }
  }, 300_000);

  it('is deterministic: the same seed makes the same relations', () => {
    const a = live(10);
    const b = live(10);
    expect(bondDigest(a.bodies)).toBe(bondDigest(b.bodies));
  }, 300_000);
});

describe('a bond comes back as it was written', () => {
  it('keeps the order of the keys, and a clock set later stays where the runtime put it', () => {
    // The state is hashed as the JSON a save writes, so the record a reload hands
    // back has to be the record the save wrote — byte for byte, order included.
    const a = holder();
    const bond = bondOf(a, 'b', 10);
    const asMade = Object.keys(bond);
    expect(fedBy(a, 'b', 300, 50)).toBe(true);
    // The runtime appends the clock at the end of the record, after the fields
    // the bond was born with.
    expect(Object.keys(a.bonds.b)).toEqual([...asMade, 'gaveAt']);
    const onDisk = JSON.parse(JSON.stringify(a.bonds.b)) as Bond;
    const back = normalizeBond('b', onDisk, 60);
    expect(JSON.stringify(back)).toBe(JSON.stringify(a.bonds.b));
    expect(back.gaveAt).toBe(50);
    expect(back.debtKcal).toBe(a.bonds.b.debtKcal);
  });

  it('never invents a clock, and never keeps one that is not a number', () => {
    const old = normalizeBond('c', { trust: 0.2, spokeAt: 'yesterday' } as unknown as Partial<Bond>, 7);
    expect('spokeAt' in old).toBe(false);
    expect('gaveAt' in old).toBe(false);
    expect(old.lastAt).toBe(7);
    expect(old.trust).toBeCloseTo(0.2, 10);
  });
});

describe('an exchange has two sides, and a debt can be paid', () => {
  it('cancels what the giver owes before it creates what the eater owes', () => {
    const giver = { ...holder(), id: 'a' };
    const eater = { ...holder(), id: 'b' };
    // `b` fed `a` 60 kcal some time ago: `a` carries the debt.
    bondOf(giver, 'b', 0).debtKcal = 60;
    const settled = exchange(giver, eater, 100, 10);
    expect(settled.paid).toBeCloseTo(60, 10);
    expect(settled.owed).toBeCloseTo(40, 10);
    // paid + owed is the whole transfer: nothing is created, nothing is lost.
    expect(settled.paid + settled.owed).toBeCloseTo(100, 10);
    expect(giver.bonds.b.debtKcal).toBe(0);
    expect(eater.bonds.b).toBeUndefined();
    expect(eater.bonds.a.debtKcal).toBeCloseTo(40, 10);
    // Being fed is an outcome whether it was a gift or a payment.
    expect(eater.bonds.a.trust).toBeGreaterThan(0);
    expect(settled.occasion).toBe(true);
  });

  it('creates no account on the giver for a body it never exchanged with', () => {
    const giver = { ...holder(), id: 'a' };
    const eater = { ...holder(), id: 'b' };
    const settled = exchange(giver, eater, 120, 5);
    expect(settled.paid).toBe(0);
    expect(settled.owed).toBeCloseTo(120, 10);
    // Looking an account up is not making one: a body does not "know" whoever
    // it fed once.
    expect(giver.bonds.b).toBeUndefined();
    expect(eater.bonds.a.debtKcal).toBeCloseTo(120, 10);
  });

  it('never pays more than is owed, and never lets a debt go negative', () => {
    const giver = { ...holder(), id: 'a' };
    const eater = { ...holder(), id: 'b' };
    bondOf(giver, 'b', 0).debtKcal = 30;
    exchange(giver, eater, 500, 1);
    expect(giver.bonds.b.debtKcal).toBe(0);
    exchange(giver, eater, 500, 2);
    expect(giver.bonds.b.debtKcal).toBe(0);
    // The second meal is entirely the eater's debt, and it grows by that much:
    // 470 + 500, and the giver's own account is untouched by it.
    expect(eater.bonds.a.debtKcal).toBeCloseTo(970, 6);
    expect(giver.bonds.b.debtKcal).toBe(0);
  });

  it('pays nothing when there is no matter to move', () => {
    const giver = { ...holder(), id: 'a' };
    const eater = { ...holder(), id: 'b' };
    bondOf(giver, 'b', 0).debtKcal = 90;
    const settled = exchange(giver, eater, 0, 0);
    expect(settled).toEqual({ paid: 0, owed: 0, occasion: false });
    expect(giver.bonds.b.debtKcal).toBe(90);
    expect(eater.bonds.a).toBeUndefined();
  });
});
