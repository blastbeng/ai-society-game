import { describe, expect, it } from 'vitest';
import {
  BODY, BodyWorld, bondOf, decide, fatCapacity, findSpawn, glycogenCapacity,
  spawnBand, stepBodies, type Body,
} from '../src/index';

/**
 * A carried meal taken to the one it is owed to (S4, session 116).
 *
 * Session 113 gave a body a pair of hands that keep part of a picked meal for a
 * debt, and a hand-over pass that pays it wherever the two meet. What was still
 * missing is the *going*: the walk never turned toward the creditor, so a debt
 * owed to somebody who was not standing by was settled only when a forage
 * happened to bring them together. What is proven here is that the walk now
 * turns: a body that owes, is not itself failing and has nothing more urgent on
 * it decides to repay, walks to the creditor, and the hand-over pass settles the
 * account with the meal it was carrying — and that it does none of this when the
 * hands are empty, the debt is gone, the body is going under, or the creditor is
 * dead or too far to chase.
 */

const SEED = 1234;
const TICK = 0;

interface Pair {
  world: BodyWorld;
  debtor: Body;
  creditor: Body;
}

/**
 * Two living bodies `apart` tiles apart on the spawn, both well fed, watered and
 * warm — so that every layer above the debt-seek in `decide` (thirst, cold,
 * sleep, hunger) is quiet and the seek is the one thing left to decide. Nothing
 * is in their hands and no bond holds yet: each test sets the hand and the debt
 * it needs.
 *
 * The store is kept at 0.95 of capacity and the fat reserve at 0.8, above
 * `APPETITE_RESERVE_FULL`, so `appetiteBelow` sits at its base and a body this
 * fed is never hungry by day or by night — the test must not confuse the seek
 * with a body looking for food.
 */
function pair(apart: number, seed = SEED): Pair {
  const spawn = findSpawn(seed);
  const world = new BodyWorld(seed);
  const [debtor, creditor] = spawnBand(seed, spawn, TICK, world);
  for (const b of [debtor, creditor]) {
    b.action = 'idle';
    b.engaged = false;
    b.intent = null;
    b.actionUntil = 0;
    b.fatigue = 0;
    b.handKcal = 0;
    b.coreC = BODY.TARGET_CORE_C;
    b.energyKcal = glycogenCapacity(b) * 0.95;
    b.fatKcal = fatCapacity(b) * 0.8;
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

describe('a carried meal is taken to the one it is owed to (S4, session 116)', () => {
  it('a debtor carrying a meal with nothing failing decides to walk to its creditor', () => {
    const { world, debtor, creditor } = pair(6);
    debtor.handKcal = 200;
    bondOf(debtor, creditor.id, TICK).debtKcal = 200;

    decide(world, debtor, TICK, [debtor, creditor]);

    // The purpose is the debt: the walk now turns toward the one it is owed to.
    expect(debtor.action).toBe('repay');
    expect(debtor.goalX).toBeCloseTo(creditor.x, 6);
    expect(debtor.goalY).toBeCloseTo(creditor.y, 6);
    // It is a walk, not a place to stand: engaged is set only once it arrives.
    expect(debtor.engaged).toBe(false);
  });

  it('does not chase a creditor beyond HAND_SEEK_TILES', () => {
    const { world, debtor, creditor } = pair(0);
    creditor.x = debtor.x + BODY.HAND_SEEK_TILES + 3;
    creditor.y = debtor.y;
    debtor.handKcal = 200;
    bondOf(debtor, creditor.id, TICK).debtKcal = 200;

    decide(world, debtor, TICK, [debtor, creditor]);

    // Beyond the radius the meal waits in the hands for a meeting: a creditor
    // who has gone far is not a reason to walk off the ground a body lives on.
    expect(debtor.action).not.toBe('repay');
  });

  it('seeks neither with empty hands nor a debt it does not hold', () => {
    const empty = pair(6);
    bondOf(empty.debtor, empty.creditor.id, TICK).debtKcal = 200;
    decide(empty.world, empty.debtor, TICK, [empty.debtor, empty.creditor]);
    expect(empty.debtor.action).not.toBe('repay');

    const noDebt = pair(6);
    noDebt.debtor.handKcal = 200;
    decide(noDebt.world, noDebt.debtor, TICK, [noDebt.debtor, noDebt.creditor]);
    expect(noDebt.debtor.action).not.toBe('repay');
  });

  it('does not walk to a creditor whose store is full: it could not take the meal', () => {
    const { world, debtor, creditor } = pair(6);
    debtor.handKcal = 200;
    bondOf(debtor, creditor.id, TICK).debtKcal = 200;
    // A creditor at capacity: the hand-over pass would refuse every step, so a
    // carrier walking to it would only stand beside it re-deciding. The errand
    // never opens; the meal waits in the hands for the creditor to have room.
    creditor.energyKcal = glycogenCapacity(creditor);

    decide(world, debtor, TICK, [debtor, creditor]);

    expect(debtor.action).not.toBe('repay');
  });

  it('a body that is itself going under does not go to pay: a debt is not a claim on a hungry body', () => {
    const { world, debtor, creditor } = pair(6);
    debtor.handKcal = 200;
    bondOf(debtor, creditor.id, TICK).debtKcal = 200;
    debtor.energyKcal = glycogenCapacity(debtor) * (BODY.SHARE_RECEIVER_BELOW - 0.1);

    decide(world, debtor, TICK, [debtor, creditor]);

    expect(debtor.action).not.toBe('repay');
  });

  it('does not seek a creditor that is dead: a corpse is not a larder', () => {
    const { world, debtor, creditor } = pair(6);
    debtor.handKcal = 200;
    bondOf(debtor, creditor.id, TICK).debtKcal = 200;
    creditor.cause = 'injury';

    decide(world, debtor, TICK, [debtor, creditor]);

    expect(debtor.action).not.toBe('repay');
  });

  it('is deterministic: two decisions on two identical worlds agree', () => {
    const run = (): { action: string; x: number | null; y: number | null } => {
      const { world, debtor, creditor } = pair(6);
      debtor.handKcal = 200;
      bondOf(debtor, creditor.id, TICK).debtKcal = 200;
      decide(world, debtor, TICK, [debtor, creditor]);
      return { action: debtor.action, x: debtor.goalX, y: debtor.goalY };
    };
    expect(run()).toEqual(run());
  });
});

describe('the walk to the creditor pays the carried meal where they meet (S4, session 116)', () => {
  it('closes the distance and the hand-over pass settles the account', () => {
    const { world, debtor, creditor } = pair(6);
    debtor.handKcal = 300;
    bondOf(debtor, creditor.id, TICK).debtKcal = 300;
    // A creditor with room in its store, so the payment is not capped by what it
    // can hold; it is not failing, so it is not a mouth a store-gift is owed.
    creditor.energyKcal = glycogenCapacity(creditor) * 0.5;
    const creditorX = creditor.x;
    const creditorY = creditor.y;
    const startedApart = Math.hypot(creditor.x - debtor.x, creditor.y - debtor.y);
    const creditorStart = creditor.energyKcal;

    // The decision that opens the errand. From here the stepBody layer is tested:
    // the walk, the arrival and the hand-over pass.
    decide(world, debtor, TICK, [debtor, creditor]);
    expect(debtor.action).toBe('repay');

    let minApart = startedApart;
    for (let tick = 0; tick < 240; tick++) {
      // Pin the creditor where it was: the only walk under test is the debtor's,
      // and an idle, non-deciding body neither wanders nor re-decides.
      creditor.x = creditorX;
      creditor.y = creditorY;
      creditor.action = 'idle';
      creditor.engaged = true;
      creditor.goalX = null;
      creditor.goalY = null;
      creditor.actionUntil = Number.POSITIVE_INFINITY;
      creditor.lastDecision = tick;

      stepBodies(world, [debtor, creditor], tick, 1);
      minApart = Math.min(minApart, Math.hypot(creditor.x - debtor.x, creditor.y - debtor.y));
      if (debtor.handKcal < BODY.SHARE_MIN_KCAL && debtor.bonds[creditor.id]!.debtKcal < 1) break;
    }

    // It walked toward the creditor, close enough for the hand-over pass ...
    expect(minApart).toBeLessThanOrEqual(BODY.SHARE_REACH_TILES + 1e-6);
    expect(minApart).toBeLessThan(startedApart);
    // ... and the carried meal was handed over: the hands are empty, the account
    // is settled, and the matter that left the hands reached the creditor's
    // store — nothing was created on the way.
    expect(debtor.handKcal).toBe(0);
    expect(debtor.bonds[creditor.id]!.debtKcal).toBeLessThan(1);
    expect(creditor.energyKcal).toBeGreaterThan(creditorStart);
  });
});
