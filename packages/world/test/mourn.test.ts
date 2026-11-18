import { describe, expect, it } from 'vitest';
import {
  BODY, BodyWorld, MOURN, WORLD, bodyView, bondOf, decide, facingToward, fatCapacity, findSpawn,
  glycogenCapacity, spawnBand, stepBodies, waterCapacity, type Body,
} from '../src';

/**
 * A death is answered by the people who knew the dead.
 *
 * What is claimed here, and nothing more:
 *
 * - **the answer is a hold, and it is state.** `body.mourn` says whom, where and
 *   until when, and it is read by `decide` low down — under every need — so a
 *   mourner that is thirsty drinks. Grief does not outrank thirst; it outranks
 *   standing around.
 * - **only its own are mourned.** A body with no bond toward the dead answers
 *   nothing: a stranger on the ground is ground.
 * - **the body stops where it can see the face**, not on top of the person lying
 *   there, and turns to it.
 * - **the loss is kept felt while it stands there**, above what the mood would
 *   otherwise settle to.
 * - **one death is one line.** The chronicle is written by the first body that
 *   comes, once, whatever the size of the band.
 * - **it ends because the world moved, not because a clock did**: when the air
 *   has taken the record there is nothing left to stand by.
 */

const SEED = 0x5eed;
const YEAR = WORLD.MINUTES_PER_YEAR;

/** A band that has just arrived: nobody has done anything yet. */
function band(): { world: BodyWorld; bodies: Body[] } {
  const spawn = findSpawn(SEED);
  const world = new BodyWorld(SEED);
  return { world, bodies: spawnBand(SEED, spawn, 0, world) };
}

/** Nobody is hungry, thirsty, cold, tired or hurt: only the death is happening. */
function comfortable(body: Body, tick: number): void {
  body.waterL = waterCapacity(body);
  body.energyKcal = glycogenCapacity(body);
  body.fatKcal = fatCapacity(body);
  body.health = 1;
  body.fatigue = 0;
  body.injury = 0;
  body.distress = 0;
  body.fear = 0;
  body.action = 'idle';
  body.actionUntil = tick;
  body.talk = null;
  body.talkAt = -1e6;
  body.mourn = null;
  body.mournedAt = null;
  body.cause = null;
  body.carriedBy = null;
  body.goalX = null;
  body.goalY = null;
  body.lastDecision = tick;
  // An adult, not a baby: `ageYearsAt` reads `bornAt` in simulated minutes.
  body.bornAt = tick - 30 * YEAR;
}

/**
 * Two adults who know each other, standing `apart` tiles apart. The bonds are
 * written by hand because a bond is the record of having shared something, and a
 * test that waited for a real year of shared nights would be testing the
 * calendar.
 */
function pair(bodies: Body[], apart = 4, tick = 0, affection = 0.6): [Body, Body] {
  const [a, b] = bodies;
  b.x = a.x + apart;
  b.y = a.y;
  b.level = a.level;
  comfortable(a, tick);
  comfortable(b, tick);
  bondOf(a, b.id, tick).affection = affection;
  bondOf(b, a.id, tick).affection = affection;
  return [a, b];
}

/** Somebody lies down for good where they stood. */
function dies(body: Body, tick: number): Body {
  body.cause = 'age';
  body.diedAt = tick;
  body.decay = 0;
  body.action = 'idle';
  body.carriedBy = null;
  return body;
}

describe('a death among its own is answered', () => {
  it('opens a hold on the first look that reads the loss', () => {
    const { world, bodies } = band();
    const [griever, dead] = pair(bodies, 4, 100);
    dies(dead, 100);

    decide(world, griever, 100, bodies);

    expect(griever.mourn).not.toBeNull();
    expect(griever.mourn?.of).toBe(dead.id);
    expect(griever.mourn?.until).toBe(100 + MOURN.MINUTES);
    expect(griever.action).toBe('mourn');
    // The distance is not yet the standing one: the goal it walks to is.
    expect(Math.hypot(dead.x - griever.x, dead.y - griever.y)).toBeGreaterThan(MOURN.STAND_TILES);
    expect(griever.goalX).not.toBeNull();
    const toGoal = Math.hypot(griever.goalX! - dead.x, griever.goalY! - dead.y);
    expect(toGoal).toBeCloseTo(MOURN.STAND_TILES, 6);
  });

  it('walks over, stops at its own distance and turns to the dead', () => {
    const { world, bodies } = band();
    const [griever, dead] = pair(bodies, 4);
    dies(dead, 0);
    for (let minute = 0; minute < 60; minute += BODY.MAX_STEP_MINUTES) {
      stepBodies(world, bodies, minute + BODY.MAX_STEP_MINUTES, BODY.MAX_STEP_MINUTES);
    }

    expect(griever.mourn?.of).toBe(dead.id);
    const apart = Math.hypot(dead.x - griever.x, dead.y - griever.y);
    // Standing by, not on: the mourner stops at its own radius, so several of
    // them spread around the body instead of piling onto it.
    expect(apart).toBeLessThan(MOURN.STAND_TILES + BODY.ARRIVE_TILES + 0.05);
    expect(apart).toBeGreaterThan(0.5);
    // Facing the person on the ground: `facing` is one of the eight directions
    // the sprites are drawn in, so the claim is the direction itself.
    expect(griever.facing).toBe(facingToward(Math.atan2(dead.y - griever.y, dead.x - griever.x)));
    // Still standing by: the hold is what the body is doing at this minute, and
    // the screen is told whom it is for.
    expect(griever.action).toBe('mourn');
    expect(bodyView(griever, 60).mournsFor).toBe(dead.id);
  });

  it('keeps the loss felt for as long as it stands there', () => {
    const { world, bodies } = band();
    // No affection: the grief the loss itself writes is below the floor this
    // block is, which is what makes the assertion about the floor and not about
    // `grieved`.
    const [griever, dead] = pair(bodies, 4, 0, 0);
    dies(dead, 0);
    expect(BODY.BOND_GRIEF_DISTRESS * 0.35).toBeLessThan(MOURN.DISTRESS);

    decide(world, griever, 0, bodies);

    expect(griever.distress).toBeGreaterThanOrEqual(MOURN.DISTRESS);
  });

  it('a stranger on the ground is ground', () => {
    const { world, bodies } = band();
    const [griever, dead] = pair(bodies, 4);
    // Nobody they knew: the spawn band's own kin links are cleared as well.
    griever.bonds = {};
    dies(dead, 0);

    decide(world, griever, 0, bodies);

    expect(griever.mourn).toBeNull();
    expect(griever.action).not.toBe('mourn');
  });

  it('thirst comes before grief, and the grief waits', () => {
    const { world, bodies } = band();
    const [griever, dead] = pair(bodies, 4);
    dies(dead, 0);
    griever.waterL = waterCapacity(griever) * 0.5;

    decide(world, griever, 0, bodies);

    // The hold is open — the loss happened at the look — but the body goes for
    // water, because every need ranks above standing by the dead.
    expect(griever.mourn?.of).toBe(dead.id);
    expect(griever.action).toBe('drink');
  });

  it('ends when the air has taken the record, not when the minutes are over', () => {
    const { world, bodies } = band();
    const [griever, dead] = pair(bodies, 2);
    dies(dead, 0);
    decide(world, griever, 0, bodies);
    expect(griever.mourn).not.toBeNull();

    // An hour later — inside the hold — the body is gone from the ground.
    const kept = bodies.filter((body) => body !== dead);
    decide(world, griever, 60, kept);

    expect(griever.mourn).toBeNull();
    expect(griever.action).not.toBe('mourn');
  });

  it('a hold that has run out is dropped, so a life can answer more than one death', () => {
    const { world, bodies } = band();
    const [griever, first] = pair(bodies, 2);
    const second = bodies[2];
    comfortable(second, 0);
    second.x = griever.x - 2;
    second.y = griever.y;
    second.level = griever.level;
    dies(first, 0);
    bondOf(griever, second.id, 0).affection = 0.6;

    decide(world, griever, 0, bodies);
    expect(griever.mourn?.of).toBe(first.id);

    // The minutes are over: the hold is not left behind as a thing the body is
    // still doing, and the next loss can be answered on the same look.
    decide(world, griever, MOURN.MINUTES + 1, bodies);
    expect(griever.mourn).toBeNull();

    dies(second, MOURN.MINUTES + 1);
    decide(world, griever, MOURN.MINUTES + 1, bodies);
    expect(griever.mourn?.of).toBe(second.id);
  });
});

describe('the chronicle answers a death once', () => {
  it('writes one line for the first to come, however many come', () => {
    const { world, bodies } = band();
    const [first, second] = pair(bodies, 2);
    const dead = dies(bodies[2], 0);
    comfortable(dead, 0);
    dies(dead, 0);
    dead.x = first.x + 1.2;
    dead.y = first.y + 1.2;
    dead.level = first.level;
    // Both knew the dead, and both are within the distance a body stands at.
    for (const body of [first, second]) bondOf(body, dead.id, 0).affection = 0.6;

    const lines: Array<{ tick: number; data: Record<string, unknown> }> = [];
    for (let minute = 0; minute < 30; minute += BODY.MAX_STEP_MINUTES) {
      const tick = minute + BODY.MAX_STEP_MINUTES;
      for (const event of stepBodies(world, bodies, tick, BODY.MAX_STEP_MINUTES)) {
        if (event.kind === 'mourn') lines.push({ tick, data: event.data });
      }
    }

    expect(lines).toHaveLength(1);
    expect(lines[0].data.deadId).toBe(dead.id);
    expect(lines[0].data.cause).toBe('age');
    expect(dead.mournedAt).not.toBeNull();
  });

  it('a replay stands in the same place and writes the same line', () => {
    const run = (): string => {
      const { world, bodies } = band();
      const [griever, dead] = pair(bodies, 4);
      dies(dead, 0);
      const lines: string[] = [];
      for (let minute = 0; minute < 40; minute += BODY.MAX_STEP_MINUTES) {
        const tick = minute + BODY.MAX_STEP_MINUTES;
        for (const event of stepBodies(world, bodies, tick, BODY.MAX_STEP_MINUTES)) {
          if (event.kind === 'mourn') lines.push(`mourn:${String(event.data.deadId)}`);
        }
      }
      return `${griever.x.toFixed(4)},${griever.y.toFixed(4)}|${griever.facing.toFixed(4)}|${lines.join(',')}`;
    };
    expect(run()).toBe(run());
  });
});

describe('the view carries the person, not the record', () => {
  it('names whom a body is standing by, and forgets it when the hold is over', () => {
    const { world, bodies } = band();
    const [griever, dead] = pair(bodies, 2);
    dies(dead, 0);
    decide(world, griever, 0, bodies);

    expect(bodyView(griever, 1).mournsFor).toBe(dead.id);
    // The hold expires by itself: after its minutes the view says nothing, even
    // if the body has not decided again yet.
    expect(bodyView(griever, MOURN.MINUTES + 1).mournsFor).toBeNull();
    expect(bodyView(dead, 1).mournsFor).toBeNull();
  });
});
