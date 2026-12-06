import { describe, expect, it } from 'vitest';
import {
  BODY, BodyWorld, bondOf, fatCapacity, findSpawn, glycogenCapacity, normalizeBody,
  spawnBand, stepBodies, type Body,
} from '../src/index';

/**
 * A meal carried for a debt, handed over where the two meet (S4, session 113).
 *
 * Until now matter changed hands only at the patch it grew on: a debt could be
 * settled only where a picker that owed somebody happened to gather food with
 * that body beside it. What is proven here is the carrying side of the exchange:
 * a body that owes and is not itself going under keeps part of its handful in
 * its hands, hands it over wherever the two actually stand, eats what it carries
 * when the debt no longer has a claim on it, and never invents or loses a
 * calorie on the way.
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

interface Forage {
  world: BodyWorld;
  debtor: Body;
  creditor: Body;
}

/**
 * A gatherer standing on a rich tile, ready for the step that finishes the
 * forage, and a body `apart` tiles away that holds a bond the gatherer owes.
 * The gatherer has half a store (it is not failing); the creditor stands well
 * out of reach unless the test puts it within `SHARE_REACH_TILES`.
 */
function forageScene(apart: number, store: number, seed = SEED, tick = 0): Forage {
  const spawn = findSpawn(seed);
  const world = new BodyWorld(seed);
  const [debtor, creditor] = spawnBand(seed, spawn, tick, world);
  const tile = foodTile(world, seed, spawn.x + 0.5, spawn.y + 0.5);
  expect(tile).not.toBeNull();
  for (const b of [debtor, creditor]) {
    b.handKcal = 0;
    b.fatigue = 0;
    b.action = 'idle';
    b.engaged = false;
    b.intent = null;
    b.actionUntil = 0;
  }
  debtor.x = tile!.x;
  debtor.y = tile!.y;
  debtor.homeX = debtor.x;
  debtor.homeY = debtor.y;
  debtor.action = 'forage';
  debtor.engaged = true;
  debtor.goalX = tile!.x;
  debtor.goalY = tile!.y;
  debtor.actionUntil = tick;
  debtor.energyKcal = glycogenCapacity(debtor) * 0.5;
  debtor.fatKcal = fatCapacity(debtor) * 0.3;
  creditor.x = tile!.x + apart;
  creditor.y = tile!.y;
  creditor.homeX = creditor.x;
  creditor.homeY = creditor.y;
  creditor.energyKcal = glycogenCapacity(creditor) * store;
  creditor.fatKcal = fatCapacity(creditor) * 0.3;
  creditor.waterL = BODY.WATER_CAPACITY_L_PER_KG * creditor.massKg;
  return { world, debtor, creditor };
}

interface Pair {
  world: BodyWorld;
  debtor: Body;
  creditor: Body;
}

/**
 * Two living bodies standing `apart` tiles apart, both idle and on half a store,
 * nothing in their hands and nothing owed. The tests set the hand, the debt and
 * the stores they need; a body that pairs the same way twice is the same world,
 * which is what lets a payment be measured by subtraction against a twin that
 * does not pay.
 */
function pair(apart: number, seed = SEED, tick = 0): Pair {
  const spawn = findSpawn(seed);
  const world = new BodyWorld(seed);
  const [debtor, creditor] = spawnBand(seed, spawn, tick, world);
  for (const b of [debtor, creditor]) {
    b.action = 'idle';
    b.engaged = false;
    b.intent = null;
    b.actionUntil = 0;
    b.fatigue = 0;
    b.handKcal = 0;
    b.energyKcal = glycogenCapacity(b) * 0.5;
    b.fatKcal = fatCapacity(b) * 0.3;
    b.waterL = BODY.WATER_CAPACITY_L_PER_KG * b.massKg;
  }
  debtor.x = spawn.x;
  debtor.y = spawn.y;
  debtor.homeX = debtor.x;
  debtor.homeY = debtor.y;
  creditor.x = spawn.x + apart;
  creditor.y = spawn.y;
  creditor.homeX = creditor.x;
  creditor.homeY = creditor.y;
  return { world, debtor, creditor };
}

describe('a body that owes keeps part of its meal in its hands (S4, session 113)', () => {
  it('carries what it owes when the creditor is not at the patch', () => {
    const far = forageScene(BODY.SHARE_REACH_TILES + 2, 0.6);
    bondOf(far.debtor, far.creditor.id, 0).debtKcal = 400;
    stepBodies(far.world, [far.debtor, far.creditor], 0, 0.05);
    // A meal picked for a debt that is not standing here is carried, not eaten:
    // the picker keeps a share of the handful in its hands.
    expect(far.debtor.handKcal).toBeGreaterThanOrEqual(BODY.SHARE_MIN_KCAL);
    expect(far.debtor.handKcal).toBeLessThanOrEqual(400 + 1e-9);
    expect(far.debtor.handKcal).toBeLessThanOrEqual(BODY.HAND_KCAL_MAX + 1e-9);

    // The same gatherer who owes nobody keeps nothing: the mechanism is the
    // debt, not the picking.
    const free = forageScene(BODY.SHARE_REACH_TILES + 2, 0.6);
    stepBodies(free.world, [free.debtor, free.creditor], 0, 0.05);
    expect(free.debtor.handKcal).toBe(0);
  });

  it('keeps at most what is still owed', () => {
    const small = forageScene(BODY.SHARE_REACH_TILES + 2, 0.6);
    bondOf(small.debtor, small.creditor.id, 0).debtKcal = 60;
    stepBodies(small.world, [small.debtor, small.creditor], 0, 0.05);
    // A handful is bigger than the debt; the hands carry the debt, not the meal.
    expect(small.debtor.handKcal).toBeLessThanOrEqual(60 + 1e-9);
  });

  it('keeps no more than the hands can hold', () => {
    const big = forageScene(BODY.SHARE_REACH_TILES + 2, 0.6);
    bondOf(big.debtor, big.creditor.id, 0).debtKcal = 100000;
    stepBodies(big.world, [big.debtor, big.creditor], 0, 0.05);
    expect(big.debtor.handKcal).toBeLessThanOrEqual(BODY.HAND_KCAL_MAX + 1e-9);
    expect(big.debtor.handKcal).toBeGreaterThan(0);
  });

  it('keeps nothing when the picker is itself going under: a debt is not a claim on a hungry body', () => {
    const hungry = forageScene(BODY.SHARE_REACH_TILES + 2, 0.6);
    bondOf(hungry.debtor, hungry.creditor.id, 0).debtKcal = 400;
    hungry.debtor.energyKcal = glycogenCapacity(hungry.debtor) * (BODY.SHARE_RECEIVER_BELOW - 0.1);
    stepBodies(hungry.world, [hungry.debtor, hungry.creditor], 0, 0.05);
    expect(hungry.debtor.handKcal).toBe(0);
  });
});

/**
 * A twin that holds the same hand and the same debt but whose debtor stands too
 * far to be paid. The creditor stays where it was, so its own metabolism is the
 * same in both runs and the difference between the two is exactly the payment.
 */
function tooFar(hand: number, debt: number): Pair {
  const far = pair(1);
  far.debtor.handKcal = hand;
  bondOf(far.debtor, far.creditor.id, 0).debtKcal = debt;
  far.debtor.x = far.creditor.x + BODY.SHARE_REACH_TILES + 2;
  far.debtor.y = far.creditor.y;
  return far;
}

describe('a carried meal is handed over where the two meet (S4, session 113)', () => {
  it('moves matter out of the hands into the creditor, and the debt falls by exactly what moved', () => {
    const near = pair(1);
    near.debtor.handKcal = 300;
    bondOf(near.debtor, near.creditor.id, 0).debtKcal = 300;
    const far = tooFar(300, 300);

    stepBodies(near.world, [near.debtor, near.creditor], 0, 0.05);
    stepBodies(far.world, [far.debtor, far.creditor], 0, 0.05);

    // What the creditor received is the difference against the twin that could
    // not be reached: its own metabolism cancels out (same body, same place),
    // and only the payment is left. Matter is conserved to the millicalorie —
    // the mouth got exactly what the hands lost, and the account fell by the
    // same kcal that reached the mouth.
    const received = near.creditor.energyKcal - far.creditor.energyKcal;
    const handLost = far.debtor.handKcal - near.debtor.handKcal;
    const debtLost = far.debtor.bonds[far.creditor.id]!.debtKcal - near.debtor.bonds[near.creditor.id]!.debtKcal;
    expect(received).toBeCloseTo(300, 3);
    expect(handLost).toBeCloseTo(received, 3);
    // The account forgets a fraction of a millicalorie a minute (bond tau), so
    // the debt falls by what moved, to the scale of the payment.
    expect(debtLost).toBeCloseTo(received, 2);
    expect(near.debtor.handKcal).toBeCloseTo(0, 6);
    expect(near.debtor.bonds[near.creditor.id]!.debtKcal).toBeGreaterThanOrEqual(0);
  });

  it('pays no more than the debt, and carries the change', () => {
    const near = pair(1);
    near.debtor.handKcal = 300;
    bondOf(near.debtor, near.creditor.id, 0).debtKcal = 120;
    const far = tooFar(300, 120);

    stepBodies(near.world, [near.debtor, near.creditor], 0, 0.05);
    stepBodies(far.world, [far.debtor, far.creditor], 0, 0.05);

    const received = near.creditor.energyKcal - far.creditor.energyKcal;
    // The debt is the ceiling: 120 kcal reach the mouth, the rest stays carried.
    expect(received).toBeCloseTo(120, 3);
    expect(near.debtor.handKcal).toBeCloseTo(300 - 120, 3);
    expect(near.debtor.bonds[near.creditor.id]!.debtKcal).toBeLessThanOrEqual(1e-6);
  });

  it('pays no more than the creditor can hold', () => {
    const near = pair(1);
    near.debtor.handKcal = 300;
    bondOf(near.debtor, near.creditor.id, 0).debtKcal = 300;
    // Fifty kcal of room in the creditor's store: a full store takes what fits
    // and never overflows, and the rest stays carried and owed.
    near.creditor.energyKcal = glycogenCapacity(near.creditor) - 50;
    const far = tooFar(300, 300);
    far.creditor.energyKcal = glycogenCapacity(far.creditor) - 50;

    stepBodies(near.world, [near.debtor, near.creditor], 0, 0.05);
    stepBodies(far.world, [far.debtor, far.creditor], 0, 0.05);

    const received = near.creditor.energyKcal - far.creditor.energyKcal;
    // Only the room the store had, and never past the cap.
    expect(received).toBeGreaterThan(40);
    expect(received).toBeLessThan(60);
    expect(near.creditor.energyKcal).toBeLessThanOrEqual(glycogenCapacity(near.creditor) + 1e-6);
    // What did not fit stayed in the hands and on the account, in the same kcal.
    expect(far.debtor.handKcal - near.debtor.handKcal).toBeCloseTo(received, 3);
    expect(far.debtor.bonds[far.creditor.id]!.debtKcal - near.debtor.bonds[near.creditor.id]!.debtKcal).toBeCloseTo(received, 3);
  });

  it('pays at most a share per step, not the whole store', () => {
    const near = pair(1);
    near.debtor.handKcal = BODY.HAND_KCAL_MAX;
    bondOf(near.debtor, near.creditor.id, 0).debtKcal = BODY.HAND_KCAL_MAX;
    near.creditor.energyKcal = glycogenCapacity(near.creditor) * 0.1;
    const far = tooFar(BODY.HAND_KCAL_MAX, BODY.HAND_KCAL_MAX);
    far.creditor.energyKcal = glycogenCapacity(far.creditor) * 0.1;

    stepBodies(near.world, [near.debtor, near.creditor], 0, 0.05);
    stepBodies(far.world, [far.debtor, far.creditor], 0, 0.05);

    const received = near.creditor.energyKcal - far.creditor.energyKcal;
    expect(received).toBeCloseTo(BODY.SHARE_MAX_KCAL, 3);
    expect(near.debtor.handKcal).toBeCloseTo(BODY.HAND_KCAL_MAX - BODY.SHARE_MAX_KCAL, 3);
  });
});

describe('food in the hands is not food in the stomach (S4, session 113)', () => {
  it('eats the carried meal when there is no living creditor left', () => {
    const s = pair(1);
    s.debtor.handKcal = 300;
    const twin = pair(1);
    twin.debtor.handKcal = 0;

    stepBodies(s.world, [s.debtor, s.creditor], 0, 0.05);
    stepBodies(twin.world, [twin.debtor, twin.creditor], 0, 0.05);

    // Nobody is owed, so nobody's claim stands between the carrier and its meal:
    // it goes into the store exactly as a meal eaten at the patch would.
    expect(s.debtor.handKcal).toBe(0);
    expect(s.debtor.energyKcal - twin.debtor.energyKcal).toBeCloseTo(300, 3);
  });

  it('eats the carried meal when the carrier is itself going under, whatever it owes', () => {
    const s = pair(BODY.SHARE_REACH_TILES + 2);
    s.debtor.handKcal = 300;
    s.debtor.energyKcal = glycogenCapacity(s.debtor) * (BODY.SHARE_RECEIVER_BELOW - 0.1);
    bondOf(s.debtor, s.creditor.id, 0).debtKcal = 300;
    const twin = pair(BODY.SHARE_REACH_TILES + 2);
    twin.debtor.handKcal = 0;
    twin.debtor.energyKcal = glycogenCapacity(twin.debtor) * (BODY.SHARE_RECEIVER_BELOW - 0.1);
    bondOf(twin.debtor, twin.creditor.id, 0).debtKcal = 300;

    stepBodies(s.world, [s.debtor, s.creditor], 0, 0.05);
    stepBodies(twin.world, [twin.debtor, twin.creditor], 0, 0.05);

    expect(s.debtor.handKcal).toBe(0);
    expect(s.debtor.energyKcal - twin.debtor.energyKcal).toBeCloseTo(300, 3);
  });

  it('is paid to nobody when the creditor is dead: a corpse is not a larder', () => {
    const s = pair(1);
    s.debtor.handKcal = 300;
    bondOf(s.debtor, s.creditor.id, 0).debtKcal = 300;
    s.creditor.cause = 'injury';
    const twin = pair(1);
    twin.debtor.handKcal = 0;
    bondOf(twin.debtor, twin.creditor.id, 0).debtKcal = 300;
    twin.creditor.cause = 'injury';

    stepBodies(s.world, [s.debtor, s.creditor], 0, 0.05);
    stepBodies(twin.world, [twin.debtor, twin.creditor], 0, 0.05);

    // The dead creditor's store is identical whether or not the carrier held a
    // meal: nothing was handed to a corpse.
    expect(s.creditor.energyKcal).toBeCloseTo(twin.creditor.energyKcal, 6);
    // With no living creditor the meal is its own, and the carrier eats it.
    expect(s.debtor.handKcal).toBe(0);
  });

  it('carries nothing into death: what was in the hands goes with the body', () => {
    const s = pair(1);
    s.debtor.handKcal = 300;
    bondOf(s.debtor, s.creditor.id, 0).debtKcal = 300;
    // A lethal core temperature: the body dies this step, before the payment pass.
    s.debtor.coreC = 20;

    stepBodies(s.world, [s.debtor, s.creditor], 0, 0.05);

    expect(s.debtor.cause).not.toBeNull();
    expect(s.debtor.handKcal).toBe(0);
  });
});

describe('a carried meal is kept in the snapshot and rebuilt the same way (S4, session 113)', () => {
  it('is deterministic, hand, store and account alike', () => {
    const run = (): { hand: number; store: number; debt: number } => {
      const s = pair(1);
      s.debtor.handKcal = 320;
      bondOf(s.debtor, s.creditor.id, 0).debtKcal = 320;
      stepBodies(s.world, [s.debtor, s.creditor], 0, 0.05);
      return {
        hand: s.debtor.handKcal,
        store: s.creditor.energyKcal,
        debt: s.debtor.bonds[s.creditor.id]!.debtKcal,
      };
    };
    const a = run();
    const b = run();
    expect(a).toEqual(b);
  });

  it('gives an old snapshot nothing in the hands, and keeps a real value', () => {
    const { debtor } = pair(1);
    // A body saved before food was carried: the past is not invented.
    const old = JSON.parse(JSON.stringify(debtor)) as Body;
    delete (old as unknown as { handKcal?: number }).handKcal;
    expect(normalizeBody(old, 0).handKcal).toBe(0);
    // A real value survives the reload untouched, and a negative one is not a
    // debt the body is owed.
    debtor.handKcal = 250;
    expect(normalizeBody(JSON.parse(JSON.stringify(debtor)) as Body, 0).handKcal).toBe(250);
    debtor.handKcal = -5;
    expect(normalizeBody(debtor, 0).handKcal).toBe(0);
  });
});
