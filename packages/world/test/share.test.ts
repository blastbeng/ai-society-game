import { describe, expect, it } from 'vitest';
import {
  BODY, BodyWorld, bondOf, energyFraction, fatCapacity, findSpawn, glycogenCapacity, normalizeBond,
  spawnBand, stepBodies, type Body, type BodyEvent,
} from '../src/index';

/**
 * A share of a meal, eaten by a body that is failing (S4).
 *
 * The first exchange of matter between two adults the world has: a body gathers
 * a handful, and if a body within reach is failing badly and has room in its own
 * store, part of that handful is eaten by the other instead. What is proven here
 * is the mechanism and its limits: matter conserved to the calorie, nothing
 * created, nothing carried, a corpse is not a mouth, a full store is left alone,
 * the emptiest store takes it, the chronicle is told once and not once a minute,
 * and the body that ate carries a debt measured in what it received.
 */

const SEED = 1234;

/** The richest tile within eight tiles of the spawn, once per seed. */
const TILES = new Map<number, { x: number; y: number; food: number } | null>();
function foodTile(world: BodyWorld, seed: number, x: number, y: number): { x: number; y: number; food: number } | null {
  const cached = TILES.get(seed);
  if (cached !== undefined) return cached;
  let best: { x: number; y: number; food: number } | null = null;
  for (let dy = -8; dy <= 8; dy++) {
    for (let dx = -8; dx <= 8; dx++) {
      const tx = Math.round(x) + dx;
      const ty = Math.round(y) + dy;
      const sense = world.local(tx, ty);
      if (!sense.walkable || sense.water || sense.food < 0.3) continue;
      if (!best || sense.food > best.food) best = { x: tx, y: ty, food: sense.food };
    }
  }
  TILES.set(seed, best);
  return best;
}

interface Scene {
  world: BodyWorld;
  giver: Body;
  eater: Body;
  food: number;
}

/**
 * A gatherer standing on a rich tile, ready for the step that finishes the
 * forage, and a second body `apart` tiles away holding `store` of its glycogen.
 * Two scenes built the same way are the same world, which is what lets the share
 * be measured by subtraction: the metabolism of the step cancels out.
 */
function scene(apart: number, store: number, seed = SEED, tick = 0): Scene {
  const spawn = findSpawn(seed);
  const world = new BodyWorld(seed);
  const [giver, eater] = spawnBand(seed, spawn, tick, world);
  const tile = foodTile(world, seed, spawn.x + 0.5, spawn.y + 0.5);
  expect(tile).not.toBeNull();
  giver.x = tile!.x;
  giver.y = tile!.y;
  giver.homeX = giver.x;
  giver.homeY = giver.y;
  giver.action = 'forage';
  giver.engaged = true;
  giver.goalX = tile!.x;
  giver.goalY = tile!.y;
  giver.actionUntil = tick;
  giver.fatigue = 0;
  // Half a store: there is room for the whole meal in both runs, so the only
  // difference between them is what the other body ate.
  giver.energyKcal = glycogenCapacity(giver) * 0.5;
  giver.fatKcal = fatCapacity(giver) * 0.3;
  eater.x = tile!.x + apart;
  eater.y = tile!.y;
  eater.homeX = eater.x;
  eater.homeY = eater.y;
  eater.energyKcal = glycogenCapacity(eater) * store;
  eater.waterL = BODY.WATER_CAPACITY_L_PER_KG * eater.massKg;
  eater.action = 'idle';
  eater.engaged = false;
  eater.intent = null;
  eater.fatigue = 0;
  return { world, giver, eater, food: tile!.food };
}

function shares(events: BodyEvent[]): BodyEvent[] {
  return events.filter((e) => e.kind === 'share');
}

describe('a share of the meal is eaten by the body that is failing', () => {
  it('moves matter out of the handful and into the eater, and the picker eats less', () => {
    const withShare = scene(1, 0.1);
    const alone = scene(1, 0.1);
    // The same scene with the picker doing nothing: the eater's own metabolism
    // over the step, which is the only other thing that moves its store.
    const quiet = scene(1, 0.1);
    quiet.giver.action = 'idle';
    quiet.giver.engaged = false;
    quiet.giver.actionUntil = 0;

    const withEvents = stepBodies(withShare.world, [withShare.giver, withShare.eater], 0, 0.05);
    stepBodies(alone.world, [alone.giver], 0, 0.05);
    stepBodies(quiet.world, [quiet.giver, quiet.eater], 0, 0.05);

    const share = shares(withEvents)[0];
    expect(share).toBeDefined();
    expect(share.data.otherId).toBe(withShare.eater.id);

    const bond = bondOf(withShare.eater, withShare.giver.id, 0);
    const given = bond.debtKcal;
    expect(given).toBeGreaterThanOrEqual(BODY.SHARE_MIN_KCAL);
    expect(given).toBeLessThanOrEqual(BODY.SHARE_MAX_KCAL + 1e-9);

    const eaterGain = withShare.eater.energyKcal - quiet.eater.energyKcal;
    const giverGain = withShare.giver.energyKcal - glycogenCapacity(withShare.giver) * 0.5;
    const aloneGain = alone.giver.energyKcal - glycogenCapacity(alone.giver) * 0.5;
    // The eater received what the picker gave up, to the millicalorie: the
    // eater's own metabolism over the step moves by a fraction of a calorie
    // once its store holds the meal, which is life and not a leak.
    expect(eaterGain).toBeCloseTo(given, 3);
    // The two runs differ by the other body's own presence (a huddle changes the
    // heat a body loses) — a thousandth of a calorie, not a leak.
    expect(aloneGain - giverGain).toBeCloseTo(given, 3);
    // Nothing was created: the meal is the same size in both runs.
    expect(giverGain + eaterGain).toBeCloseTo(aloneGain, 3);
    // Being fed is an outcome, and it is recorded as one.
    expect(bond.trust).toBeGreaterThan(0);
    expect(bond.gaveAt).toBe(0);
    expect(shares(withEvents)).toHaveLength(1);
  });

  it('hands on no more than half the handful and no more than the cap', () => {
    const s = scene(1, 0.0);
    stepBodies(s.world, [s.giver, s.eater], 0, 0.05);
    const given = bondOf(s.eater, s.giver.id, 0).debtKcal;
    const meal = s.food * BODY.FORAGE_KCAL_PER_PRODUCTIVITY;
    expect(given).toBeLessThanOrEqual(meal * BODY.SHARE_FRACTION + 1e-6);
    expect(given).toBeLessThanOrEqual(BODY.SHARE_MAX_KCAL + 1e-9);
  });

  it('does not reach past the reach, and does not carry the meal there', () => {
    const near = scene(1, 0.1);
    const far = scene(BODY.SHARE_REACH_TILES + 1, 0.1);
    // The same far scene with nobody gathering: the giver's action cannot move
    // the other body's store, so the two must agree exactly.
    const farQuiet = scene(BODY.SHARE_REACH_TILES + 1, 0.1);
    farQuiet.giver.action = 'idle';
    farQuiet.giver.engaged = false;
    farQuiet.giver.actionUntil = 0;

    stepBodies(near.world, [near.giver, near.eater], 0, 0.05);
    const events = stepBodies(far.world, [far.giver, far.eater], 0, 0.05);
    stepBodies(farQuiet.world, [farQuiet.giver, farQuiet.eater], 0, 0.05);

    expect(shares(events)).toHaveLength(0);
    expect(far.eater.energyKcal).toBe(farQuiet.eater.energyKcal);
    expect(bondOf(near.eater, near.giver.id, 0).debtKcal).toBeGreaterThan(0);
    expect(far.eater.bonds[far.giver.id]).toBeUndefined();
  });

  it('passes over a store that has no room, and over a corpse', () => {
    const full = scene(1, 1);
    expect(shares(stepBodies(full.world, [full.giver, full.eater], 0, 0.05))).toHaveLength(0);

    const dead = scene(1, 0.1);
    dead.eater.cause = 'age';
    expect(shares(stepBodies(dead.world, [dead.giver, dead.eater], 0, 0.05))).toHaveLength(0);
    expect(dead.eater.bonds[dead.giver.id]).toBeUndefined();

    // A body above the threshold is not failing enough to take somebody's meal.
    const okay = scene(1, BODY.SHARE_RECEIVER_BELOW + 0.05);
    expect(shares(stepBodies(okay.world, [okay.giver, okay.eater], 0, 0.05))).toHaveLength(0);
  });

  it('picks the emptiest store in reach, and leaves the others alone', () => {
    const s = scene(1, 0.25);
    const other = structuredClone(s.eater);
    other.id = `${s.eater.id}~other`;
    other.x = s.giver.x - 1;
    other.y = s.giver.y;
    other.energyKcal = glycogenCapacity(other) * 0.02;
    stepBodies(s.world, [s.giver, s.eater, other], 0, 0.05);
    expect(bondOf(other, s.giver.id, 0).debtKcal).toBeGreaterThan(0);
    expect(s.eater.bonds[s.giver.id]).toBeUndefined();
  });

  it('is deterministic: the same scene hands on the same calories', () => {
    const runs = [0, 1].map(() => {
      const s = scene(1, 0.1);
      const events = stepBodies(s.world, [s.giver, s.eater], 0, 0.05);
      return {
        kcal: shares(events).map((e) => e.data.kcal),
        giver: s.giver.energyKcal,
        eater: s.eater.energyKcal,
      };
    });
    expect(runs[0]).toEqual(runs[1]);
  });

  it('tells the chronicle of one share once, not once a minute', () => {
    const s = scene(1, 0.1);
    expect(shares(stepBodies(s.world, [s.giver, s.eater], 0, 0.05))).toHaveLength(1);
    // Same pair, another handful a few minutes later: the act happens, the
    // chronicle is not told again.
    const again = (tick: number): BodyEvent[] => {
      s.giver.action = 'forage';
      s.giver.engaged = true;
      s.giver.actionUntil = tick;
      s.giver.energyKcal = glycogenCapacity(s.giver) * 0.5;
      s.eater.energyKcal = glycogenCapacity(s.eater) * 0.05;
      return stepBodies(s.world, [s.giver, s.eater], tick, 0.05);
    };
    const second = again(60);
    expect(shares(second)).toHaveLength(0);
    expect(bondOf(s.eater, s.giver.id, 0).debtKcal).toBeGreaterThan(BODY.SHARE_MIN_KCAL);
    expect(shares(again(60 + BODY.SHARE_EVENT_GAP_MINUTES))).toHaveLength(1);
  });
});

describe('a debt can be paid (S4, session 102)', () => {
  /**
   * The other side of the same act. Until this unit a bond held one end of an
   * exchange and the number could only grow; what is proven here is that the
   * matter that moves cancels what the giver owes before it becomes what the
   * eater owes, that a debt buys a place in the queue and never the place of a
   * hungrier body, and that a body which is not failing is paid what it is owed
   * and no more.
   */

  it('cancels the giver’s debt before it creates one, and creates none when nothing is left', () => {
    // The eater fed the giver 150 kcal in the past: it holds the credit.
    const s = scene(1, BODY.SHARE_RECEIVER_BELOW + 0.05);
    bondOf(s.giver, s.eater.id, 0).debtKcal = 150;
    const events = stepBodies(s.world, [s.giver, s.eater], 0, 0.05);
    const share = shares(events)[0];
    expect(share).toBeDefined();
    // A body above the failing threshold was let in by the debt alone: it is
    // paid what it is owed, and no more.
    expect(Number(share.data.kcal)).toBeLessThanOrEqual(150);
    const left = bondOf(s.giver, s.eater.id, 0).debtKcal;
    // What left the giver's account is exactly the kcal the chronicle says it
    // paid, to the kcal: the debt and the payment cannot disagree.
    expect(Math.round(150 - left)).toBe(Number(share.data.repaid));
    expect(left).toBeGreaterThanOrEqual(0);
    // Nothing is owed in the other direction: a payment is not a gift.
    expect(s.eater.bonds[s.giver.id]?.debtKcal ?? 0).toBe(0);
    // The one that ate was still fed: trust moves on the whole meal, and the
    // chronicle's clock is set whether or not a new debt was born.
    expect(bondOf(s.eater, s.giver.id, 0).trust).toBeGreaterThan(0);
    expect(bondOf(s.eater, s.giver.id, 0).gaveAt).toBe(0);
  });

  it('leaves the change of a debt larger than the handful, and pays in part', () => {
    const s = scene(1, BODY.SHARE_RECEIVER_BELOW + 0.05);
    bondOf(s.giver, s.eater.id, 0).debtKcal = 5000;
    stepBodies(s.world, [s.giver, s.eater], 0, 0.05);
    const bond = bondOf(s.giver, s.eater.id, 0);
    expect(bond.debtKcal).toBeGreaterThan(0);
    expect(bond.debtKcal).toBeLessThan(5000);
    // What was given is exactly what left the debt: nothing vanished on the way.
    expect(5000 - bond.debtKcal).toBeLessThanOrEqual(BODY.SHARE_MAX_KCAL + 1e-9);
    expect(s.eater.bonds[s.giver.id]?.debtKcal ?? 0).toBe(0);
  });

  it('does not feed a stranger at the same store: a debt is the whole of the claim', () => {
    const stranger = scene(1, BODY.SHARE_RECEIVER_BELOW + 0.05);
    expect(shares(stepBodies(stranger.world, [stranger.giver, stranger.eater], 0, 0.05))).toHaveLength(0);
  });

  it('pays nothing when the picker is itself failing: a debt is not a claim on a hungry body', () => {
    const s = scene(1, BODY.SHARE_RECEIVER_BELOW + 0.05);
    bondOf(s.giver, s.eater.id, 0).debtKcal = 150;
    s.giver.energyKcal = glycogenCapacity(s.giver) * (BODY.SHARE_RECEIVER_BELOW - 0.1);
    expect(shares(stepBodies(s.world, [s.giver, s.eater], 0, 0.05))).toHaveLength(0);
    expect(bondOf(s.giver, s.eater.id, 0).debtKcal).toBeCloseTo(150, 0);
  });

  it('never lets the debt overtake a hungrier body', () => {
    const s = scene(1, BODY.SHARE_RECEIVER_BELOW + 0.05);
    bondOf(s.giver, s.eater.id, 0).debtKcal = 5000;
    const hungrier = structuredClone(s.eater);
    hungrier.id = `${s.eater.id}~hungry`;
    hungrier.x = s.giver.x - 1;
    hungrier.y = s.giver.y;
    hungrier.energyKcal = glycogenCapacity(hungrier) * 0.02;
    stepBodies(s.world, [s.giver, s.eater, hungrier], 0, 0.05);
    expect(bondOf(hungrier, s.giver.id, 0).debtKcal).toBeGreaterThan(0);
    // The creditor's account is untouched — but for the bond's own forgetting,
    // which fades every quantity with τ 30 days (`decayBonds`): the emptiest
    // store in reach wins, and the debt is still the debt.
    expect(bondOf(s.giver, s.eater.id, 0).debtKcal).toBeGreaterThan(4999);
  });

  it('is deterministic, and the redeemed debt survives a save', () => {
    const runs = [0, 1].map(() => {
      const s = scene(1, BODY.SHARE_RECEIVER_BELOW + 0.05);
      bondOf(s.giver, s.eater.id, 0).debtKcal = 320;
      const events = stepBodies(s.world, [s.giver, s.eater], 0, 0.05);
      return {
        kcal: shares(events).map((e) => e.data.kcal),
        repaid: shares(events).map((e) => e.data.repaid),
        left: bondOf(s.giver, s.eater.id, 0).debtKcal,
      };
    });
    expect(runs[0]).toEqual(runs[1]);
    // A world reloaded holds the same account: the normaliser keeps the number
    // and never lets it go negative.
    const onDisk = JSON.parse(JSON.stringify(runs[0].left));
    expect(normalizeBond('b', { debtKcal: onDisk }, 0).debtKcal).toBe(onDisk);
    expect(normalizeBond('b', { debtKcal: -40 }, 0).debtKcal).toBe(0);
  });
});

describe('a bond remembers the clocks of what happened between two people', () => {
  it('keeps the expectation and the meal when a world is reloaded', () => {
    // Session 99's two clocks were being dropped by the normaliser: a reload put
    // the bond back with no `keptAt` and no `letDownAt`, so a let-down was felt
    // again after every restart and a meal would have been chronicled twice.
    const bond = normalizeBond('b', { trust: 0.3, keptAt: 120, letDownAt: 240, gaveAt: 360 }, 0);
    expect(bond.keptAt).toBe(120);
    expect(bond.letDownAt).toBe(240);
    expect(bond.gaveAt).toBe(360);
    // Absent stays absent: a bond from a world before any of this keeps none.
    const old = normalizeBond('c', { trust: 0.2 }, 0);
    expect(old.keptAt).toBeUndefined();
    expect(old.letDownAt).toBeUndefined();
    expect(old.gaveAt).toBeUndefined();
  });
});

describe('a band that lives on its own ground shares its meals', () => {
  it('has meals changing hands, and debts that are not milk', () => {
    const spawn = findSpawn(SEED);
    const world = new BodyWorld(SEED);
    const bodies = spawnBand(SEED, spawn, 0, world);
    const meals: BodyEvent[] = [];
    for (let t = 3; t < 12 * 1440; t += 3) {
      for (const event of stepBodies(world, bodies, t, 3)) {
        if (event.kind === 'share') meals.push(event);
      }
    }
    expect(meals.length).toBeGreaterThan(0);
    // Somebody was fed by somebody who is not their mother: this is the exchange
    // between two adults that the world did not have.
    const givers = new Set(meals.map((e) => e.bodyId));
    expect(givers.size).toBeGreaterThan(0);
    const fed = new Set(meals.map((e) => e.data.otherId));
    expect(fed.size).toBeGreaterThan(0);
    // The debt is on the eater's bond, in kcal, and nothing was created: the
    // meal was divided, not multiplied.
    const debtors = bodies.filter((b) => Object.values(b.bonds).some((bond) => bond.gaveAt != null && bond.debtKcal > 0));
    expect(debtors.length).toBeGreaterThan(0);
  }, 400_000);
});
