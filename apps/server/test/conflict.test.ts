import { describe, expect, it } from 'vitest';
import { LlmClient } from '@ais/llm';
import {
  ACCORD, BODY, CLAIM, PRESS, WORLD, accordDue, ageYearsAt, claimAt, claimCovers, claimOfCamp, currentCamp, energyFraction,
  foundedCamp, joinPeople, newAccord, newPeopleConflict, overlapOf, peopleOf, peopleOfCamp, rehome, resolveAccord,
  splitPeople, type Body, type Camp, type Claim, type PeopleConflict,
} from '@ais/world';
import { Deliberator } from '../src/deliberate';
import {
  createRuntime, prepareSave, stateDigest, stepRuntime,
  type SimEvent, type WorldRow,
} from '../src/sim';

/**
 * Claims and grievances between places, on the real runtime (S6, issue #12).
 *
 * The rules of the claim and the overlap live in
 * `packages/world/test/conflict.test.ts`; what is proved here is the wiring the
 * world cannot prove alone:
 *
 * 1. a take by a body on ground another place answers for opens a grievance on
 *    the chronicle whose cause is the take itself (who took, from which place,
 *    how many calories, on which ground), and the bodies of the wronged place
 *    that stood close enough feel it on their own bonds;
 * 2. the grievance and the claims survive the save and the digest covers them;
 * 3. a grievance ends by the ground's own state (`exhausted`), by time
 *    (`quiet`) or by one place leaving (`yielded`) — always without a blow, and
 *    always with a record of what it cost;
 * 4. the same prepared state stepped twice produces the same events, the same
 *    grievances and the same digest.
 */

function row(seed: number): WorldRow {
  return {
    id: 'conflict', name: 'conflict', seed, owner_id: 'u', tick: 0, speed: 1, paused: 0,
    sim_state: '{}', created_at: 0, updated_at: 0,
  };
}

/** Step the runtime in its own slices from a given minute. */
function stepFrom(rt: ReturnType<typeof createRuntime>, from: number, minutes: number): SimEvent[] {
  const events: SimEvent[] = [];
  for (let minute = 0; minute < minutes; minute += 4) {
    rt.row.tick = from + minute;
    events.push(...stepRuntime(rt));
  }
  return events;
}

/** How many minutes the helper is willing to step before giving up on a grievance. */
const WAIT_MINUTES = WORLD.MINUTES_PER_DAY;

interface Opened {
  rt: ReturnType<typeof createRuntime>;
  campA: Camp;
  campB: Camp;
  taker: Body;
  witness: Body;
  p: { x: number; y: number };
  grievance: SimEvent;
  events: SimEvent[];
}

/**
 * A take by one place's body on ground another place answers for, lived through
 * the real tick.
 *
 * The ground is the world's own: a second place is founded on the nearest offset
 * whose overlap with the first has a tile a body can gather on, one of the
 * second place's people is put to work that tile, and the runtime does the
 * rest — walking is not simulated here, the work is the body layer's own
 * `completeAction`, and the grievance is opened by the server from the `press`
 * event it leaves.
 */
function openGrievance(seed = 1234, otherPeople = false): Opened {
  const rt = createRuntime(row(seed));
  const tick = rt.sim.lastBodyTick;
  const campA = currentCamp(rt.sim.camps, rt.sim.bodies)!;
  const claimA = claimOfCamp(rt.sim.claims, campA.id) ?? (() => {
    const c = claimAt(campA, tick);
    rt.sim.claims.push(c);
    return c;
  })();

  // Two places far enough that one does not cover the other's own ground, yet
  // close enough that their claims overlap; if the country gives no such lens,
  // the nearer offsets are tried too.
  const offsets: Array<[number, number]> = [];
  for (let dx = 28; dx >= 20; dx -= 2) {
    for (const dy of [0, 4, -4, 8, -8]) offsets.push([dx, dy]);
  }
  for (let dx = 16; dx >= 8; dx -= 2) {
    for (const dy of [0, 4, -4, 8, -8]) offsets.push([dx, dy]);
  }
  let setup: { campB: Camp; claimB: Claim; p: { x: number; y: number } } | null = null;
  for (const [dx, dy] of offsets) {
    if (setup) break;
    if (dx * dx + dy * dy >= 4 * CLAIM.RADIUS_TILES * CLAIM.RADIUS_TILES) continue;
    const campB = foundedCamp(campA.x + dx, campA.y + dy, tick);
    const claimB = claimAt(campB, tick);
    const overlap = overlapOf(rt.bodyWorld, claimA, claimB);
    if (overlap.tiles <= 0 || !overlap.workable) continue;
    // The take must really feed: a tile whose only worth is game would need a
    // catch, and the test is about the claim and not about the hunt.
    const p = overlap.workable;
    if (rt.bodyWorld.local(p.x, p.y).food <= BODY.EDIBLE_FOOD) continue;
    setup = { campB, claimB, p };
  }
  expect(setup, 'a workable overlap must exist near the spawn').not.toBeNull();
  const { campB, claimB, p } = setup!;
  rt.sim.camps.push(campB);
  rt.sim.claims.push(claimB);

  const living = rt.sim.bodies.filter((b) => !b.cause);
  // The rest of the band is held in work that cannot finish inside this short
  // window: the test is about one take on another place's ground, and a band
  // foraging on its own account must not open a second grievance beside it.
  for (const b of living) {
    b.intent = null;
    b.action = 'forage';
    b.engaged = true;
    b.goalX = b.x;
    b.goalY = b.y;
    b.actionUntil = tick + WAIT_MINUTES;
    b.lastDecision = tick;
    b.lastMoved = tick;
    b.shareOf = null;
    b.handFor = null;
  }
  const taker = living.find((b) => ageYearsAt(b, tick) >= BODY.ADULT_AGE_YEARS
    && energyFraction(b) > PRESS.MIN_ENERGY
    && !rt.sim.talks.some((t) => t.a === b.id || t.b === b.id))!;
  expect(taker).toBeDefined();
  rehome([taker], campB);
  if (otherPeople) {
    // A people that parted from the wronged one: the taker stands in it alone,
    // so the take is between two peoples and the record must say so (S6).
    const parent = rt.sim.peoples.find((p) => p.id === taker.peopleId)!;
    const splinter = splitPeople(parent, taker.id, campA.id, campB.id, 'hunger', tick);
    rt.sim.peoples.push(splinter);
    joinPeople([taker], splinter);
  }
  // Put the taker on the contested tile, gathering: the same state an errand
  // to that tile leaves a body in once it has arrived there.
  taker.x = p.x;
  taker.y = p.y;
  taker.goalX = p.x;
  taker.goalY = p.y;
  taker.action = 'forage';
  taker.engaged = true;
  taker.actionUntil = tick + BODY.FORAGE_MINUTES;
  taker.lastDecision = tick;
  taker.lastMoved = tick;
  taker.intent = null;
  taker.shareOf = null;
  taker.handFor = null;

  // One person of the wronged place close enough to see the take: the bond is
  // the body's own, so the witness must not be the taker. It is held in work
  // that outlasts the window, so it stays where it was put.
  const witness = living.find((b) => b.id !== taker.id && b.campId === campA.id
    && ageYearsAt(b, tick) >= BODY.ADULT_AGE_YEARS)!;
  expect(witness).toBeDefined();
  witness.x = p.x;
  witness.y = p.y + 1;
  witness.goalX = witness.x;
  witness.goalY = witness.y;
  witness.action = 'forage';
  witness.engaged = true;
  witness.actionUntil = tick + WAIT_MINUTES;
  witness.lastDecision = tick;
  witness.lastMoved = tick;
  witness.intent = null;

  const events: SimEvent[] = [];
  let grievance: SimEvent | undefined;
  for (let minute = 0; minute < WAIT_MINUTES && !grievance; minute += 4) {
    rt.row.tick = tick + minute;
    for (const e of stepRuntime(rt)) {
      events.push(e);
      if (e.kind === 'conflict' && (e.data as { phase?: string }).phase === 'grievance') grievance = e;
    }
  }
  expect(grievance, 'the take on another place\'s ground must open a grievance').toBeDefined();
  return { rt, campA, campB, taker, witness, p, grievance: grievance!, events };
}

/**
 * Pick every tile of the overlap out through the body layer's own take, then
 * let the world regard it and end the grievance `exhausted`. Returns the
 * resolution event.
 */
function exhaustGrievance(opened: Opened): SimEvent {
  const { rt } = opened;
  const conflict = rt.sim.conflicts[0]!;
  const claimA = rt.sim.claims.find((c) => c.id === conflict.claimA)!;
  const claimB = rt.sim.claims.find((c) => c.id === conflict.claimB)!;
  const x0 = Math.max(claimA.x - claimA.radius, claimB.x - claimB.radius);
  const x1 = Math.min(claimA.x + claimA.radius, claimB.x + claimB.radius);
  const y0 = Math.max(claimA.y - claimA.radius, claimB.y - claimB.radius);
  const y1 = Math.min(claimA.y + claimA.radius, claimB.y + claimB.radius);
  const now = rt.sim.lastBodyTick;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (!claimCovers(claimA, x, y) || !claimCovers(claimB, x, y)) continue;
      const sense = rt.bodyWorld.local(x, y);
      if (!sense.walkable || sense.water) continue;
      // Pick the tile out through the body layer's own take, so the mark is
      // written into the very list and index the world measures.
      for (let n = 0; n < 16 && rt.bodyWorld.pickedHere(x, y) < 0.9; n++) {
        rt.bodyWorld.takeFrom(x, y, now, null);
      }
    }
  }
  conflict.regardedAt = now - PRESS.REGARD_MINUTES - 1;
  const events = stepFrom(rt, now, 16);
  const resolved = events.find((e) => e.kind === 'conflict' && (e.data as { phase?: string }).phase === 'resolved');
  expect(resolved, 'the spent overlap must end the grievance exhausted').toBeDefined();
  return resolved!;
}

/** Put the taker back to gathering at the contested tile and step the world. */
function takeAgain(opened: Opened, minutes: number, stopOnGrievance = false): SimEvent[] {
  const { rt, campB, taker, p } = opened;
  const tick = rt.sim.lastBodyTick;
  rehome([taker], campB);
  taker.x = p.x;
  taker.y = p.y;
  taker.goalX = p.x;
  taker.goalY = p.y;
  taker.action = 'forage';
  taker.engaged = true;
  taker.actionUntil = tick + BODY.FORAGE_MINUTES;
  taker.lastDecision = tick;
  taker.lastMoved = tick;
  taker.intent = null;
  taker.shareOf = null;
  taker.handFor = null;
  const events: SimEvent[] = [];
  for (let minute = 0; minute < minutes; minute += 4) {
    rt.row.tick = tick + minute;
    const step = stepRuntime(rt);
    events.push(...step);
    if (stopOnGrievance && step.some((e) => e.kind === 'conflict' && (e.data as { phase?: string }).phase === 'grievance')) break;
  }
  return events;
}

describe('a take on another place\'s ground opens a grievance with its cause on the record', () => {
  it('says who took, from which place, how much, on which shared ground', () => {
    const { rt, campA, campB, taker, grievance } = openGrievance();
    const d = grievance.data as Record<string, unknown>;
    expect(d.conflict).toBe(rt.sim.conflicts[0]!.id);
    expect(d.campA).toBe(campA.id);
    expect(d.campB).toBe(campB.id);
    expect(d.claimA).toBe(claimOfCamp(rt.sim.claims, campA.id)!.id);
    expect(d.claimB).toBe(claimOfCamp(rt.sim.claims, campB.id)!.id);
    expect(d.by).toBe(taker.id);
    expect(typeof d.kcal).toBe('number');
    expect(d.kcal as number).toBeGreaterThan(0);
    expect(typeof d.x).toBe('number');
    expect(typeof d.y).toBe('number');
    expect(typeof d.tiles).toBe('number');
    expect(d.tiles as number).toBeGreaterThan(0);
    expect(d.a).toEqual({ x: Math.round(campA.x), y: Math.round(campA.y) });
    expect(d.b).toEqual({ x: Math.round(campB.x), y: Math.round(campB.y) });
    expect((d.clock as { tick?: number } | undefined)?.tick ?? d.clock).toBeDefined();
  });

  it('keeps the grievance in the state: two claims, the taker counted, the loss measured, the overlap known', () => {
    const { rt, campA, campB, taker, grievance } = openGrievance();
    const d = grievance.data as { kcal: number };
    expect(rt.sim.conflicts).toHaveLength(1);
    const conflict = rt.sim.conflicts[0]!;
    expect(conflict.a).toBe(campA.id);
    expect(conflict.b).toBe(campB.id);
    expect(conflict.until).toBeNull();
    expect(conflict.resolved).toBeNull();
    expect(conflict.pressesB).toBe(1);
    expect(conflict.pressesA).toBe(0);
    expect(Math.round(conflict.lossA)).toBe(d.kcal);
    expect(conflict.lossB).toBe(0);
    expect(conflict.involved).toEqual([taker.id]);
    expect(conflict.tiles).toBeGreaterThan(0);
    expect(conflict.since).toBeLessThanOrEqual(rt.sim.lastBodyTick);
    // The claims of both places are in the state, open and on the ground they name.
    expect(claimOfCamp(rt.sim.claims, campA.id)?.until).toBeNull();
    expect(claimOfCamp(rt.sim.claims, campB.id)?.until).toBeNull();
    expect(claimOfCamp(rt.sim.claims, campB.id)!.x).toBe(campB.x);
  });

  it('names the people each side stood in: one band by default, two peoples when one parted', () => {
    const same = openGrievance();
    const band = same.rt.sim.peoples[0]!;
    const dSame = same.grievance.data as Record<string, unknown>;
    expect(dSame.peopleA).toBe(band.id);
    expect(dSame.peopleB).toBe(band.id);
    expect(same.rt.sim.conflicts[0]!.peopleA).toBe(band.id);
    expect(same.rt.sim.conflicts[0]!.peopleB).toBe(band.id);

    const parted = openGrievance(1234, true);
    const dParted = parted.grievance.data as Record<string, unknown>;
    expect(typeof dParted.peopleA).toBe('string');
    expect(typeof dParted.peopleB).toBe('string');
    expect(dParted.peopleA).not.toBe(dParted.peopleB);
    expect(dParted.peopleA).toBe(band.id);
    const conflict = parted.rt.sim.conflicts[0]!;
    expect(conflict.peopleA).toBe(dParted.peopleA);
    expect(conflict.peopleB).toBe(dParted.peopleB);
    // The record keeps both peoples across the save and the reload.
    const restored = createRuntime(prepareSave(parted.rt));
    expect(restored.sim.peoples).toEqual(parted.rt.sim.peoples);
    expect(restored.sim.conflicts[0]!.peopleA).toBe(conflict.peopleA);
    expect(restored.sim.conflicts[0]!.peopleB).toBe(conflict.peopleB);
    expect(stateDigest(restored.row, restored.sim, 0)).toBe(stateDigest(parted.rt.row, parted.rt.sim, 0));
  });

  it('leaves the wrong felt on the witness\'s own bond — by the measured share and nothing else', () => {
    const { rt, taker, witness } = openGrievance();
    const live = rt.sim.bodies.find((b) => b.id === witness.id)!;
    const bond = live.bonds[taker.id];
    expect(bond, 'the witness must hold a bond toward the taker').toBeDefined();
    expect(bond!.resentment).toBeGreaterThan(0);
    expect(bond!.resentment).toBeLessThanOrEqual(PRESS.WRONG_RESENTMENT);
    // Nobody in the wronged place was moved or hurt by the grievance itself.
    expect(live.cause).toBeNull();
  });

  it('survives the save with the same claims, the same grievance and the same digest', () => {
    const { rt, campB, taker } = openGrievance();
    const digest = stateDigest(rt.row, rt.sim, 0);
    const restored = createRuntime(prepareSave(rt));
    expect(restored.sim.claims).toEqual(rt.sim.claims);
    expect(restored.sim.conflicts).toEqual(rt.sim.conflicts);
    expect(claimOfCamp(restored.sim.claims, campB.id)?.campId).toBe(campB.id);
    expect(restored.sim.conflicts[0]!.involved).toContain(taker.id);
    expect(stateDigest(restored.row, restored.sim, 0)).toBe(digest);
  });

  it('is deterministic: the same prepared state stepped twice gives the same grievance and digest', () => {
    const { rt } = openGrievance();
    // Rewind to the state before the grievance opened is not possible, so the
    // determinism is proved on the state the grievance lives in: two runtimes
    // opened from the same snapshot step the same minutes and agree on
    // everything the digest covers.
    const a = createRuntime(prepareSave(rt));
    const b = createRuntime(prepareSave(rt));
    const tick = a.row.tick;
    const eventsA = stepFrom(a, tick, 120);
    const eventsB = stepFrom(b, tick, 120);
    const conflictsA = eventsA.filter((e) => e.kind === 'conflict').map((e) => e.data);
    const conflictsB = eventsB.filter((e) => e.kind === 'conflict').map((e) => e.data);
    expect(conflictsA).toEqual(conflictsB);
    expect(a.sim.conflicts).toEqual(b.sim.conflicts);
    expect(a.sim.claims).toEqual(b.sim.claims);
    expect(stateDigest(a.row, a.sim, 0)).toBe(stateDigest(b.row, b.sim, 0));
  });
});

describe('a take outside the taker\'s own place opens nothing between places', () => {
  it('does not open a grievance when the two claims share no ground', () => {
    const rt = createRuntime(row(1234));
    const tick = rt.sim.lastBodyTick;
    const campA = currentCamp(rt.sim.camps, rt.sim.bodies)!;
    const claimA = claimOfCamp(rt.sim.claims, campA.id) ?? (() => {
      const c = claimAt(campA, tick);
      rt.sim.claims.push(c);
      return c;
    })();
    // A second place far enough that the two claims do not reach each other.
    const campB = foundedCamp(campA.x + 2 * CLAIM.RADIUS_TILES + 8, campA.y, tick);
    const claimB = claimAt(campB, tick);
    rt.sim.camps.push(campB);
    rt.sim.claims.push(claimB);

    // A workable tile on A's ground that B's claim does not cover.
    let p: { x: number; y: number } | null = null;
    for (let dy = -8; dy <= 8 && !p; dy++) {
      for (let dx = -8; dx <= 8 && !p; dx++) {
        const x = Math.round(campA.x) + dx;
        const y = Math.round(campA.y) + dy;
        if (!claimCovers(claimA, x, y) || claimCovers(claimB, x, y)) continue;
        const sense = rt.bodyWorld.local(x, y);
        if (sense.walkable && !sense.water && sense.food > BODY.EDIBLE_FOOD) p = { x, y };
      }
    }
    expect(p, 'a workable tile on A\'s ground outside B\'s claim').not.toBeNull();

    const living = rt.sim.bodies.filter((b) => !b.cause);
    for (const b of living) {
      b.intent = null;
      b.action = 'forage';
      b.engaged = true;
      b.goalX = b.x;
      b.goalY = b.y;
      b.actionUntil = tick + WAIT_MINUTES;
      b.lastDecision = tick;
      b.lastMoved = tick;
      b.shareOf = null;
      b.handFor = null;
    }
    const taker = living.find((b) => ageYearsAt(b, tick) >= BODY.ADULT_AGE_YEARS
      && energyFraction(b) > PRESS.MIN_ENERGY
      && !rt.sim.talks.some((t) => t.a === b.id || t.b === b.id))!;
    expect(taker).toBeDefined();
    rehome([taker], campB);
    taker.x = p!.x;
    taker.y = p!.y;
    taker.goalX = p!.x;
    taker.goalY = p!.y;
    taker.action = 'forage';
    taker.engaged = true;
    taker.actionUntil = tick + BODY.FORAGE_MINUTES;
    taker.lastDecision = tick;
    taker.lastMoved = tick;
    taker.intent = null;
    taker.shareOf = null;
    taker.handFor = null;

    const events: SimEvent[] = [];
    for (let minute = 0; minute < WAIT_MINUTES; minute += 4) {
      rt.row.tick = tick + minute;
      events.push(...stepRuntime(rt));
    }
    // The meal really happened — it is on the pick mark with the taker's place —
    // and there is no shared ground for a grievance to be about.
    expect(rt.sim.foraged.some((m) => m.x === p!.x && m.y === p!.y && m.camp === campB.id)).toBe(true);
    expect(events.filter((e) => e.kind === 'conflict')).toEqual([]);
    expect(rt.sim.conflicts).toEqual([]);
  });
});

describe('a grievance ends by the ground, by time or by a place leaving — never by a script', () => {
  it('ends exhausted when the shared ground has been picked out', () => {
    const opened = openGrievance();
    const { rt } = opened;
    const conflict = rt.sim.conflicts[0]!;
    const resolved = exhaustGrievance(opened);
    const d = resolved.data as Record<string, unknown>;
    expect(d.how).toBe('exhausted');
    expect(d.lossA).toBe(Math.round(conflict.lossA));
    expect(d.pressesB).toBe(conflict.pressesB);
    expect(d.involved).toBe(conflict.involved.length);
    expect(conflict.until).not.toBeNull();
    expect(conflict.resolved?.kind).toBe('exhausted');
    expect(conflict.resolved?.by).toBeNull();
  });

  it('ends quiet when nobody has worked the shared ground for a season', () => {
    const { rt } = openGrievance();
    const conflict = rt.sim.conflicts[0]!;
    const now = rt.sim.lastBodyTick;
    conflict.lastPressAt = now - PRESS.QUIET_MINUTES - 1;
    conflict.regardedAt = now - PRESS.REGARD_MINUTES - 1;
    const events = stepFrom(rt, now, 16);
    const resolved = events.find((e) => e.kind === 'conflict' && (e.data as { phase?: string }).phase === 'resolved');
    expect(resolved).toBeDefined();
    const d = resolved!.data as Record<string, unknown>;
    expect(d.how).toBe('quiet');
    expect(d.lossA).toBeGreaterThan(0);
    expect(conflict.resolved?.kind).toBe('quiet');
    expect(conflict.until).not.toBeNull();
  });

  it('ends yielded without a blow when one of the two places closes', () => {
    const { rt, campA, campB } = openGrievance();
    const conflict = rt.sim.conflicts[0]!;
    // The taker's place is left empty/closed by its own record, as a place that
    // moved or died out closes: the grievance is ended by that fact alone.
    campB.until = rt.sim.lastBodyTick;
    const events = stepFrom(rt, rt.sim.lastBodyTick, 16);
    const resolved = events.find((e) => e.kind === 'conflict' && (e.data as { phase?: string }).phase === 'resolved');
    expect(resolved).toBeDefined();
    const d = resolved!.data as Record<string, unknown>;
    expect(d.how).toBe('yielded');
    expect(d.stays).toBe(campA.id);
    expect(conflict.resolved?.kind).toBe('yielded');
    expect(conflict.resolved?.by).toBe(campA.id);
    // The closed place gave up its claim with the place.
    expect(claimOfCamp(rt.sim.claims, campB.id)).toBeNull();
    expect(claimOfCamp(rt.sim.claims, campA.id)).not.toBeNull();
  });
});

describe('a spent overlap rests before a new grievance can open between the same places', () => {
  it('opens no new grievance on a take while the ground has not grown back', () => {
    const opened = openGrievance();
    const { rt, p } = opened;
    exhaustGrievance(opened);
    const conflict = rt.sim.conflicts[0]!;
    const pickedBefore = rt.bodyWorld.pickedHere(p.x, p.y);
    const events = takeAgain(opened, 40);
    // The take really happened on the shared tile — the body took another
    // share of what stood there — while no new occasion opened over the rest.
    expect(rt.bodyWorld.pickedHere(p.x, p.y)).toBeGreaterThan(pickedBefore);
    expect(events.filter((e) => e.kind === 'conflict' && (e.data as { phase?: string }).phase === 'grievance')).toEqual([]);
    expect(rt.sim.conflicts).toHaveLength(1);
    expect(conflict.resolved?.kind).toBe('exhausted');
  });

  it('opens a new grievance again once the rest has passed', () => {
    const opened = openGrievance();
    const { rt } = opened;
    exhaustGrievance(opened);
    const conflict = rt.sim.conflicts[0]!;
    const tick = rt.sim.lastBodyTick;
    // The rest is measured from the exhausted ending: move it back past
    // PRESS.REST_MINUTES, the ground has had its time to grow back.
    conflict.resolved!.at = tick - PRESS.REST_MINUTES - 1;
    const events = takeAgain(opened, WAIT_MINUTES, true);
    const grievance = events.find((e) => e.kind === 'conflict' && (e.data as { phase?: string }).phase === 'grievance');
    expect(grievance, 'a take after the rest must open a new grievance').toBeDefined();
    expect(rt.sim.conflicts).toHaveLength(2);
    expect(rt.sim.conflicts[1]!.until).toBeNull();
    expect(rt.sim.conflicts[1]!.id).not.toBe(conflict.id);
  });
});

describe('the wrongs between two peoples outlive any one grievance between places (S6, issue #27)', () => {
  it('opens a record between two distinct peoples on the first take, with the take as its cause', () => {
    const { rt, campA, campB, taker, events } = openGrievance(1234, true);
    expect(rt.sim.peopleConflicts).toHaveLength(1);
    const record = rt.sim.peopleConflicts[0]!;
    const conflict = rt.sim.conflicts[0]!;
    const takerPeople = taker.peopleId!;
    const wrongedPeople = conflict.peopleA!;
    expect(takerPeople).not.toBe(wrongedPeople);
    expect([record.a, record.b].sort()).toEqual([takerPeople, wrongedPeople].sort());
    expect(record.until).toBeNull();
    expect(record.resolved).toBeNull();
    expect(record.since).toBeLessThanOrEqual(rt.sim.lastBodyTick);
    expect(record.grievances).toEqual([conflict.id]);
    expect(record.camps).toContain(campA.id);
    expect(record.camps).toContain(campB.id);
    expect(record.involved).toEqual([taker.id]);
    expect(record.lastWrongAt).toBe(record.since);
    // The take that opened it is counted on the side that made it.
    const open = events.find((e) => e.kind === 'people-conflict' && (e.data as { phase?: string }).phase === 'open');
    expect(open, 'the first wrong between two peoples must be on the chronicle').toBeDefined();
    const d = open!.data as Record<string, unknown>;
    expect(d.peopleConflict).toBe(record.id);
    expect(d.peopleA).toBe(record.a);
    expect(d.peopleB).toBe(record.b);
    expect(d.takerPeople).toBe(takerPeople);
    expect(d.wrongedPeople).toBe(wrongedPeople);
    expect(d.conflict).toBe(conflict.id);
    expect(d.campA).toBe(campA.id);
    expect(d.campB).toBe(campB.id);
    expect(d.by).toBe(taker.id);
    expect(d.kcal).toBe(Math.round(conflict.lossA));
    expect(d.grievances).toBe(1);
    expect(d.camps).toBe(2);
    if (takerPeople === record.a) {
      expect(record.pressesA).toBe(1);
      expect(record.pressesB).toBe(0);
      expect(Math.round(record.lossB)).toBe(Math.round(conflict.lossA));
      expect(record.lossA).toBe(0);
    } else {
      expect(record.pressesB).toBe(1);
      expect(record.pressesA).toBe(0);
      expect(Math.round(record.lossA)).toBe(Math.round(conflict.lossA));
      expect(record.lossB).toBe(0);
    }
  });

  it('opens no record when the two places are held by one and the same people', () => {
    const { rt, events } = openGrievance();
    expect(rt.sim.conflicts).toHaveLength(1);
    expect(rt.sim.conflicts[0]!.peopleA).toBe(rt.sim.conflicts[0]!.peopleB);
    expect(rt.sim.peopleConflicts).toEqual([]);
    expect(events.filter((e) => e.kind === 'people-conflict')).toEqual([]);
  });

  it('survives the save with the same record and the same digest', () => {
    const { rt } = openGrievance(1234, true);
    const digest = stateDigest(rt.row, rt.sim, 0);
    const restored = createRuntime(prepareSave(rt));
    expect(restored.sim.peopleConflicts).toEqual(rt.sim.peopleConflicts);
    expect(stateDigest(restored.row, restored.sim, 0)).toBe(digest);
  });

  it('widens the same record when a new grievance between the same two peoples opens', () => {
    const opened = openGrievance(1234, true);
    const { rt, taker } = opened;
    const record = rt.sim.peopleConflicts[0]!;
    expect(record.grievances).toHaveLength(1);
    const firstPresses = record.pressesA + record.pressesB;
    const firstLoss = record.lossA + record.lossB;
    const firstConflict = rt.sim.conflicts[0]!;
    exhaustGrievance(opened);
    // The wrongs between the peoples do not end with the place-level grievance.
    expect(record.until).toBeNull();
    expect(rt.sim.peopleConflicts).toHaveLength(1);
    const tick = rt.sim.lastBodyTick;
    firstConflict.resolved!.at = tick - PRESS.REST_MINUTES - 1;
    const events = takeAgain(opened, WAIT_MINUTES, true);
    const spread = events.find((e) => e.kind === 'people-conflict' && (e.data as { phase?: string }).phase === 'spread');
    expect(spread, 'a second grievance between the same two peoples must widen the record').toBeDefined();
    expect(rt.sim.conflicts).toHaveLength(2);
    expect(rt.sim.peopleConflicts).toHaveLength(1);
    expect(record.grievances).toHaveLength(2);
    expect(record.grievances).toContain(firstConflict.id);
    expect(record.grievances).toContain(rt.sim.conflicts[1]!.id);
    expect(record.pressesA + record.pressesB).toBeGreaterThan(firstPresses);
    expect(record.lossA + record.lossB).toBeGreaterThan(firstLoss);
    expect(record.until).toBeNull();
    expect(record.lastWrongAt).toBeGreaterThan(record.since);
    const d = spread!.data as Record<string, unknown>;
    expect(d.peopleConflict).toBe(record.id);
    expect(d.by).toBe(taker.id);
    expect(d.grievances).toBe(2);
    expect(d.kcal as number).toBeGreaterThan(0);
    // The new grievance joined as a place too, when the two places differ.
    expect(record.camps.length).toBeGreaterThanOrEqual(2);
  });

  it('falls quiet after a year without a take either way', () => {
    const { rt, taker } = openGrievance(1234, true);
    const record = rt.sim.peopleConflicts[0]!;
    const conflict = rt.sim.conflicts[0]!;
    const now = rt.sim.lastBodyTick;
    // Hold the taker in work that cannot finish inside the window and let the
    // place-level grievance fall quiet too, so nothing new is taken and only
    // the record's own clock decides.
    taker.actionUntil = now + WAIT_MINUTES;
    taker.lastDecision = now;
    taker.lastMoved = now;
    conflict.lastPressAt = now - PRESS.QUIET_MINUTES - 1;
    conflict.regardedAt = now - PRESS.REGARD_MINUTES - 1;
    record.since = now - PRESS.PEOPLE_QUIET_MINUTES - 100;
    record.lastWrongAt = now - PRESS.PEOPLE_QUIET_MINUTES - 1;
    const events = stepFrom(rt, now, 16);
    const closed = events.find((e) => e.kind === 'people-conflict' && (e.data as { phase?: string }).phase === 'closed');
    expect(closed).toBeDefined();
    const d = closed!.data as Record<string, unknown>;
    expect(d.how).toBe('quiet');
    expect(d.stays).toBeNull();
    expect(d.peopleConflict).toBe(record.id);
    expect(d.duration as number).toBeGreaterThan(PRESS.PEOPLE_QUIET_MINUTES);
    expect(d.grievances).toBe(record.grievances.length);
    expect(record.until).not.toBeNull();
    expect(record.resolved?.kind).toBe('quiet');
    expect(record.resolved?.by).toBeNull();
  });

  it('closes ended when one of the two peoples is no more, keeping the one still standing', () => {
    const { rt, taker } = openGrievance(1234, true);
    const record = rt.sim.peopleConflicts[0]!;
    const now = rt.sim.lastBodyTick;
    taker.actionUntil = now + WAIT_MINUTES;
    taker.lastDecision = now;
    taker.lastMoved = now;
    const gone = rt.sim.peoples.find((p) => p.id === record.b)!;
    gone.until = now;
    const events = stepFrom(rt, now, 8);
    const closed = events.find((e) => e.kind === 'people-conflict' && (e.data as { phase?: string }).phase === 'closed');
    expect(closed).toBeDefined();
    const d = closed!.data as Record<string, unknown>;
    expect(d.how).toBe('ended');
    expect(d.stays).toBe(record.a);
    expect(record.resolved?.kind).toBe('ended');
    expect(record.resolved?.by).toBe(record.a);
    // The record is kept: the wrongs are history and the reload tells the same story.
    const restored = createRuntime(prepareSave(rt));
    expect(restored.sim.peopleConflicts).toEqual(rt.sim.peopleConflicts);
  });

  it('heals a snapshot written before the record existed as empty, not invented', () => {
    const { rt } = openGrievance(1234, true);
    const legacy = JSON.parse(JSON.stringify(prepareSave(rt))) as WorldRow;
    const parsed = JSON.parse(legacy.sim_state) as Record<string, unknown>;
    delete parsed.peopleConflicts;
    legacy.sim_state = JSON.stringify(parsed);
    expect(createRuntime(legacy).sim.peopleConflicts).toEqual([]);
  });

  it('is deterministic: the same prepared state stepped twice gives the same record and digest', () => {
    const { rt } = openGrievance(1234, true);
    const a = createRuntime(prepareSave(rt));
    const b = createRuntime(prepareSave(rt));
    const tick = a.row.tick;
    const eventsA = stepFrom(a, tick, 120);
    const eventsB = stepFrom(b, tick, 120);
    const peopleA = eventsA.filter((e) => e.kind === 'people-conflict').map((e) => e.data);
    const peopleB = eventsB.filter((e) => e.kind === 'people-conflict').map((e) => e.data);
    expect(peopleA).toEqual(peopleB);
    expect(a.sim.peopleConflicts).toEqual(b.sim.peopleConflicts);
    expect(stateDigest(a.row, a.sim, 0)).toBe(stateDigest(b.row, b.sim, 0));
  });
});

describe('an accord between two peoples lays their wrongs down (S6, issue #27)', () => {
  /** Hold every living body in work that cannot finish inside the window. */
  function holdAll(rt: ReturnType<typeof createRuntime>, now: number): void {
    for (const b of rt.sim.bodies) {
      if (b.cause) continue;
      b.intent = null;
      b.action = 'forage';
      b.engaged = true;
      b.goalX = b.x;
      b.goalY = b.y;
      b.actionUntil = now + WAIT_MINUTES;
      b.lastDecision = now;
      b.lastMoved = now;
      b.shareOf = null;
      b.handFor = null;
    }
  }

  it('is made by the reflex when the wrongs are measured due, and recorded on the chronicle', async () => {
    const { rt } = openGrievance(1234, true);
    const wrong = rt.sim.peopleConflicts[0]!;
    const tick = rt.row.tick;
    wrong.since = tick - ACCORD.MIN_MINUTES - 1;
    wrong.lossA = ACCORD.MIN_LOSS_KCAL + 100;
    wrong.lossB = ACCORD.MIN_LOSS_KCAL + 100;
    const emitted: SimEvent[] = [];
    const deliberator = new Deliberator({ client: null, emit: (e) => emitted.push(e), minRealMs: 0 });
    const pending = deliberator.maybeAccord(rt);
    expect(pending).not.toBeNull();
    await pending;
    expect(rt.sim.accords).toHaveLength(1);
    const record = rt.sim.accords[0]!;
    expect(record.a).toBe(wrong.a);
    expect(record.b).toBe(wrong.b);
    expect(record.since).toBe(tick);
    expect(record.until).toBeNull();
    expect(record.wrongs).toBe(wrong.id);
    expect(record.by).toBeTruthy();
    expect(record.with).toBeTruthy();
    expect(record.by).not.toBe(record.with);
    const made = emitted.find((e) => e.kind === 'accord' && (e.data as { phase?: string }).phase === 'made');
    expect(made, 'the made accord must be on the chronicle').toBeDefined();
    const d = made!.data as Record<string, unknown>;
    expect(d.accord).toBe(record.id);
    expect(d.peopleA).toBe(record.a);
    expect(d.peopleB).toBe(record.b);
    expect(d.wrongs).toBe(wrong.id);
    expect(d.by).toBe(record.by);
    expect(d.with).toBe(record.with);
    expect(d.via).toBe('reflex');
    expect(d.grievances).toBe(wrong.grievances.length);
    expect(d.loss).toBe(Math.round(wrong.lossA + wrong.lossB));
    const entry = rt.sim.journal[rt.sim.journal.length - 1]!;
    expect(entry.kind).toBe('accord');
    expect(entry.via).toBe('outcome');
    expect(entry.accepted).toBe(false);
    // The accord survives the snapshot and the digest like any other record.
    const restored = createRuntime(prepareSave(rt));
    expect(restored.sim.accords).toEqual(rt.sim.accords);
    expect(stateDigest(restored.row, restored.sim, 0)).toBe(stateDigest(rt.row, rt.sim, 0));
  });

  /**
   * A world with two open records of wrongs: an older pair whose losses stayed
   * short on one side (the reflex will never lay them down) and a newer pair
   * the reflex measures due on both sides.
   */
  function twoWrongs(): { rt: ReturnType<typeof createRuntime>; tick: number; older: PeopleConflict; due: PeopleConflict } {
    const opened = openGrievance(1234, true);
    const { rt, campA, campB, witness } = opened;
    // A minute late enough that the older record's whole age is of the past.
    const tick = 10 * WORLD.MINUTES_PER_DAY;
    rt.row.tick = tick;
    const older = rt.sim.peopleConflicts[0]!;
    const parent = rt.sim.peoples.find((p) => p.id === witness.peopleId)!;
    const splinter = splitPeople(parent, witness.id, campA.id, campB.id, 'hunger', tick);
    rt.sim.peoples.push(splinter);
    joinPeople([witness], splinter);
    older.since = tick - 5 * WORLD.MINUTES_PER_DAY;
    older.lastWrongAt = older.since;
    older.lossA = ACCORD.MIN_LOSS_KCAL * 10;
    older.lossB = 1;
    const due = newPeopleConflict(older.b, splinter.id, 'cf:due', campB.id, campA.id, tick - ACCORD.MIN_MINUTES - 100);
    due.lossA = ACCORD.MIN_LOSS_KCAL + 100;
    due.lossB = ACCORD.MIN_LOSS_KCAL + 100;
    rt.sim.peopleConflicts.push(due);
    return { rt, tick, older, due };
  }

  /** A gateway that answers every question with whatever the test says, without a socket. */
  function client(reply: () => { status?: number; content?: string }): LlmClient {
    const fetchImpl = (async () => {
      const r = reply();
      return new Response(JSON.stringify({ choices: [{ message: { content: r.content ?? '' } }] }), { status: r.status ?? 200 });
    }) as unknown as typeof fetch;
    return new LlmClient(
      {
        baseUrl: 'http://gateway.invalid/v1',
        apiKey: 'test-key',
        timeoutMs: 1_000,
        budgetPerMinute: 100,
        chain: [[{ id: 'fake-model' }]],
        jsonMode: true,
      },
      { fetchImpl, random: () => 0.99, now: () => 1_000_000 },
    );
  }

  it('is not asked while the wrongs are small — the cadence is not spent on a certain refusal — nor between one and the same people', async () => {
    const small = openGrievance(1234, true);
    const wrong = small.rt.sim.peopleConflicts[0]!;
    wrong.since = small.rt.row.tick - ACCORD.MIN_MINUTES - 1;
    wrong.lossA = ACCORD.MIN_LOSS_KCAL + 100;
    wrong.lossB = 1;
    const quiet = new Deliberator({ client: null, emit: () => {}, minRealMs: 0 });
    expect(quiet.maybeAccord(small.rt), 'a wrong the reflex measures short is no question').toBeNull();
    expect(small.rt.sim.accords).toEqual([]);
    expect(quiet.status(0).refusedAccords).toBe(0);
    // The same mind asks on the minute the wrongs become due: the cadence was
    // not spent on the wrongs that were short.
    wrong.lossB = ACCORD.MIN_LOSS_KCAL + 100;
    const pending = quiet.maybeAccord(small.rt);
    expect(pending).not.toBeNull();
    await pending;
    expect(small.rt.sim.accords).toHaveLength(1);

    const one = openGrievance();
    const same = new Deliberator({ client: null, emit: () => {}, minRealMs: 0 });
    expect(one.rt.sim.peopleConflicts).toEqual([]);
    expect(same.maybeAccord(one.rt)).toBeNull();
    expect(one.rt.sim.accords).toEqual([]);
  });

  it('no longer lets an old pair whose losses never grew starve a due pair of the question', async () => {
    const { rt, tick, older, due } = twoWrongs();
    expect(accordDue(older, tick), 'the older record is short on one side').toBe(false);
    expect(accordDue(due, tick), 'the newer record is due on both sides').toBe(true);
    const deliberator = new Deliberator({ client: null, emit: () => {}, minRealMs: 0 });
    const pending = deliberator.maybeAccord(rt);
    expect(pending, 'the due record must be put to the question').not.toBeNull();
    await pending;
    expect(rt.sim.accords).toHaveLength(1);
    const record = rt.sim.accords[0]!;
    expect(record.wrongs).toBe(due.id);
    expect([record.a, record.b]).toEqual([due.a, due.b]);
    // The older record is still open and still short: the next cadence asks nobody.
    rt.row.tick = tick + ACCORD.CADENCE_MINUTES;
    expect(deliberator.maybeAccord(rt)).toBeNull();
    expect(rt.sim.accords).toHaveLength(1);
  });

  it('gives each record its turn when a mind declines, instead of asking the oldest on every cadence', async () => {
    const { rt, tick, older } = twoWrongs();
    // To a mind both records are questions, even the one the reflex calls short.
    older.lossB = ACCORD.MIN_LOSS_KCAL + 100;
    const deliberator = new Deliberator({
      client: client(() => ({ content: JSON.stringify({ accord: false, because: 'not yet' }) })),
      emit: () => {},
      minRealMs: 0,
    });
    for (let n = 0; n < 3; n++) {
      rt.row.tick = tick + n * ACCORD.CADENCE_MINUTES;
      const pending = deliberator.maybeAccord(rt);
      expect(pending, `question ${n + 1} must be asked`).not.toBeNull();
      await pending;
    }
    const which = rt.sim.journal
      .filter((e) => e.kind === 'accord')
      .map((e) => (e.input as { wrongs?: string }).wrongs);
    expect(which).toHaveLength(3);
    // The first two questions go to the two different records; the third returns to the first.
    expect(new Set(which.slice(0, 2)).size).toBe(2);
    expect(which[2]).toBe(which[0]);
    expect(rt.sim.accords).toEqual([]);
  });

  it('is broken by the next take between the two peoples, and the take is still counted', () => {
    const opened = openGrievance(1234, true);
    const { rt, witness, taker } = opened;
    const wrong = rt.sim.peopleConflicts[0]!;
    const now = rt.sim.lastBodyTick;
    const record = newAccord(wrong.a, wrong.b, now, { wrongs: wrong.id, by: witness.id, with: taker.id });
    rt.sim.accords.push(record);
    const pressesBefore = wrong.pressesA + wrong.pressesB;
    const events = takeAgain(opened, 40);
    const broken = events.find((e) => e.kind === 'accord' && (e.data as { phase?: string }).phase === 'broken');
    expect(broken, 'a take between the two peoples breaks the accord').toBeDefined();
    const d = broken!.data as Record<string, unknown>;
    expect(d.accord).toBe(record.id);
    expect(d.peopleA).toBe(record.a);
    expect(d.peopleB).toBe(record.b);
    expect(d.taker).toBe(taker.id);
    expect(d.kcal as number).toBeGreaterThan(0);
    expect(record.until).not.toBeNull();
    expect(record.resolved?.kind).toBe('broken');
    expect(record.resolved?.by).toBe(taker.id);
    expect(record.resolved?.kcal).toBe(d.kcal);
    // The take that broke it is still a wrong between the two peoples.
    expect(wrong.pressesA + wrong.pressesB).toBeGreaterThan(pressesBefore);
  });

  it('parts the wronged ground from its people when the take breaks their accord, and nobody moves or dies', () => {
    const opened = openGrievance(1234, true);
    const { rt, campA, taker, witness } = opened;
    const wrong = rt.sim.peopleConflicts[0]!;
    const now = rt.sim.lastBodyTick;
    const band = peopleOfCamp(rt.sim.peoples, rt.sim.bodies, campA.id)!;
    expect(band.id).toBe(wrong.a);
    const record = newAccord(wrong.a, wrong.b, now, { wrongs: wrong.id, by: witness.id, with: taker.id });
    rt.sim.accords.push(record);
    const livingBefore = rt.sim.bodies.filter((b) => !b.cause).map((b) => b.id).sort();
    const parters = rt.sim.bodies.filter((b) => !b.cause && b.campId === campA.id && b.peopleId === band.id);
    expect(parters.length).toBeGreaterThan(0);
    const events = takeAgain(opened, 40);
    const split = events.find((e) => e.kind === 'people'
      && (e.data as { phase?: string; cause?: string }).phase === 'split'
      && (e.data as { cause?: string }).cause === 'wrong');
    expect(split, 'the wronged ground must part from the people that laid the wrongs down').toBeDefined();
    const d = split!.data as Record<string, unknown>;
    expect(d.fromPeople).toBe(band.id);
    expect(d.from).toEqual({ x: Math.round(campA.x), y: Math.round(campA.y) });
    expect(d.to).toEqual({ x: Math.round(campA.x), y: Math.round(campA.y) });
    expect(parters.some((b) => b.id === d.by), 'the parting is led by a holder of the wronged ground').toBe(true);
    expect(d.movers).toBe(parters.length);
    expect(d.stayed).toBe(0);
    const born = peopleOf(rt.sim.peoples, d.people as string)!;
    expect(born.origin).toBe('split');
    expect(born.cause).toBe('wrong');
    expect(born.fromId).toBe(band.id);
    expect(born.fromCampId).toBe(campA.id);
    expect(born.toCampId).toBe(campA.id);
    expect(born.by).toBe(d.by);
    // The ground stays held by the people that stood on it and parted; the old
    // people, which held nothing else, closes in the same tick.
    expect(peopleOfCamp(rt.sim.peoples, rt.sim.bodies, campA.id)?.id).toBe(born.id);
    for (const body of parters) expect(rt.sim.bodies.find((b) => b.id === body.id)!.peopleId).toBe(born.id);
    expect(band.until).not.toBeNull();
    expect(events.some((e) => e.kind === 'people'
      && (e.data as { phase?: string; people?: string }).phase === 'ended'
      && (e.data as { people?: string }).people === band.id)).toBe(true);
    // Nobody was moved and nobody died from the parting.
    expect(rt.sim.bodies.filter((b) => !b.cause).map((b) => b.id).sort()).toEqual(livingBefore);
    for (const body of parters) expect(rt.sim.bodies.find((b) => b.id === body.id)!.campId).toBe(campA.id);
    // The record and the digest keep the parting.
    const restored = createRuntime(prepareSave(rt));
    expect(restored.sim.peoples).toEqual(rt.sim.peoples);
    expect(stateDigest(restored.row, restored.sim, 0)).toBe(stateDigest(rt.row, rt.sim, 0));
  });

  it('leaves the old people standing on the other ground it holds when one ground parts from it', () => {
    const opened = openGrievance(1234, true);
    const { rt, campA, taker, witness } = opened;
    const now = rt.sim.lastBodyTick;
    const wrong = rt.sim.peopleConflicts[0]!;
    const band = peopleOfCamp(rt.sim.peoples, rt.sim.bodies, campA.id)!;
    // One holder of the band keeps a second ground of its own, far from the
    // contested lens: the band then holds two places.
    const keeper = rt.sim.bodies.find((b) => !b.cause && b.id !== taker.id && b.id !== witness.id
      && b.campId === campA.id && b.peopleId === band.id)!;
    expect(keeper).toBeDefined();
    const campC = foundedCamp(campA.x - 200, campA.y, now);
    rt.sim.camps.push(campC);
    rehome([keeper], campC);
    expect(peopleOfCamp(rt.sim.peoples, rt.sim.bodies, campC.id)?.id).toBe(band.id);
    rt.sim.accords.push(newAccord(wrong.a, wrong.b, now, { wrongs: wrong.id, by: witness.id, with: taker.id }));
    const events = takeAgain(opened, 40);
    const split = events.find((e) => e.kind === 'people'
      && (e.data as { phase?: string; cause?: string }).phase === 'split'
      && (e.data as { cause?: string }).cause === 'wrong');
    expect(split).toBeDefined();
    const d = split!.data as Record<string, unknown>;
    expect(d.fromPeople).toBe(band.id);
    expect(d.stayed).toBe(1);
    const born = peopleOf(rt.sim.peoples, d.people as string)!;
    expect(born.cause).toBe('wrong');
    // The old people keeps the other ground and lives; the wronged ground is
    // held by the people that parted from it.
    expect(band.until).toBeNull();
    expect(peopleOfCamp(rt.sim.peoples, rt.sim.bodies, campC.id)?.id).toBe(band.id);
    expect(peopleOfCamp(rt.sim.peoples, rt.sim.bodies, campA.id)?.id).toBe(born.id);
    expect(rt.sim.bodies.find((b) => b.id === keeper.id)!.peopleId).toBe(band.id);
  });

  it('parts nobody when no accord was broken, carries the wrongs to the new people, and counts later takes on it', () => {
    const noAccord = openGrievance(1234, true);
    const peoplesBefore = noAccord.rt.sim.peoples.length;
    const quiet = takeAgain(noAccord, 40);
    expect(quiet.some((e) => e.kind === 'people'
      && (e.data as { phase?: string; cause?: string }).phase === 'split'
      && (e.data as { cause?: string }).cause === 'wrong')).toBe(false);
    expect(noAccord.rt.sim.peoples).toHaveLength(peoplesBefore);

    const opened = openGrievance(1234, true);
    const { rt, campA, taker, witness } = opened;
    const wrong = rt.sim.peopleConflicts[0]!;
    const now = rt.sim.lastBodyTick;
    const band = peopleOfCamp(rt.sim.peoples, rt.sim.bodies, campA.id)!;
    rt.sim.accords.push(newAccord(wrong.a, wrong.b, now, { wrongs: wrong.id, by: witness.id, with: taker.id }));
    const first = takeAgain(opened, 40);
    const split = first.find((e) => e.kind === 'people'
      && (e.data as { phase?: string; cause?: string }).phase === 'split'
      && (e.data as { cause?: string }).cause === 'wrong');
    expect(split).toBeDefined();
    const newPeopleId = (split!.data as { people: string }).people;
    // Nobody stayed in the old people: it closes, its record closes ended, and
    // the wrongs of the ground are carried on by the people that keeps it.
    expect(band.until).not.toBeNull();
    expect(wrong.until).not.toBeNull();
    expect(wrong.resolved?.kind).toBe('ended');
    const carried = rt.sim.peopleConflicts.find((p) => p.until === null)!;
    expect(carried, 'the wrongs of the ground outlive the people that held it').toBeDefined();
    expect(carried.id).not.toBe(wrong.id);
    expect(carried.succeeds).toBe(wrong.id);
    expect(carried.since).toBe(wrong.since);
    expect([carried.a, carried.b].sort()).toEqual([newPeopleId, taker.peopleId!].sort());
    expect(carried.grievances).toEqual(wrong.grievances);
    expect(carried.camps).toEqual(wrong.camps);
    expect(carried.pressesA + carried.pressesB).toBeGreaterThanOrEqual(wrong.pressesA + wrong.pressesB);
    expect(carried.lossA + carried.lossB).toBeGreaterThanOrEqual(wrong.lossA + wrong.lossB - 1e-6);
    expect(carried.sentAt).toBeGreaterThanOrEqual(wrong.sentAt);
    const carriedEvent = first.find((e) => e.kind === 'people-conflict'
      && (e.data as { phase?: string }).phase === 'carried');
    expect(carriedEvent, 'the chronicle must hear that the wrongs were carried on').toBeDefined();
    const cd = carriedEvent!.data as Record<string, unknown>;
    expect(cd.peopleConflict).toBe(carried.id);
    expect(cd.peopleA).toBe(carried.a);
    expect(cd.peopleB).toBe(carried.b);
    expect(cd.wrongs).toBe(wrong.id);
    expect(cd.fromPeople).toBe(band.id);
    expect(cd.by).toBe((split!.data as { by: string }).by);
    expect(cd.grievances).toBe(carried.grievances.length);
    expect(cd.camps).toBe(carried.camps.length);
    expect(rt.sim.peopleConflicts.filter((p) => p.until === null)).toEqual([carried]);
    // The next take is counted on the carried record; no second record is
    // opened for the new pair.
    const pressesBefore = carried.pressesA + carried.pressesB;
    const second = takeAgain(opened, 40);
    expect(rt.sim.peopleConflicts.filter((p) => p.until === null)).toEqual([carried]);
    expect(carried.pressesA + carried.pressesB).toBeGreaterThan(pressesBefore);
    expect(second.filter((e) => e.kind === 'people-conflict'
      && (e.data as { phase?: string }).phase === 'open')).toEqual([]);
    // The carried record and the closing of the old one survive the snapshot.
    const restored = createRuntime(prepareSave(rt));
    expect(restored.sim.peopleConflicts).toEqual(rt.sim.peopleConflicts);
    expect(stateDigest(restored.row, restored.sim, 0)).toBe(stateDigest(rt.row, rt.sim, 0));
  });

  it('spans more than one grievance: a carried record widens when a new grievance opens', () => {
    const opened = openGrievance(1234, true);
    const { rt, campA, taker, witness } = opened;
    const wrong = rt.sim.peopleConflicts[0]!;
    const now = rt.sim.lastBodyTick;
    rt.sim.accords.push(newAccord(wrong.a, wrong.b, now, { wrongs: wrong.id, by: witness.id, with: taker.id }));
    takeAgain(opened, 40);
    const carried = rt.sim.peopleConflicts.find((p) => p.until === null)!;
    expect(carried.succeeds).toBe(wrong.id);
    expect(carried.grievances).toHaveLength(1);
    const newPeopleId = peopleOfCamp(rt.sim.peoples, rt.sim.bodies, campA.id)!.id;
    expect([carried.a, carried.b]).toContain(newPeopleId);
    // The shared ground is picked out, the grievance ends and the rest passes:
    // the next take opens a new occasion that joins the carried record.
    exhaustGrievance(opened);
    const conflict = rt.sim.conflicts[0]!;
    expect(conflict.resolved?.kind).toBe('exhausted');
    const tick = rt.sim.lastBodyTick;
    conflict.resolved!.at = tick - PRESS.REST_MINUTES - 1;
    const events = takeAgain(opened, WAIT_MINUTES, true);
    const spread = events.find((e) => e.kind === 'people-conflict' && (e.data as { phase?: string }).phase === 'spread');
    expect(spread, 'a second grievance between the same two peoples must widen the carried record').toBeDefined();
    const d = spread!.data as Record<string, unknown>;
    expect(d.peopleConflict).toBe(carried.id);
    expect(d.wrongedPeople).toBe(newPeopleId);
    expect(d.takerPeople).toBe(taker.peopleId);
    expect(d.grievances).toBe(2);
    expect(rt.sim.peopleConflicts).toHaveLength(2);
    expect(carried.until).toBeNull();
    expect(carried.grievances).toHaveLength(2);
    expect(carried.grievances).toContain(conflict.id);
    expect(rt.sim.conflicts).toHaveLength(2);
    expect(rt.sim.peopleConflicts.filter((p) => p.grievances.length > 1)).toEqual([carried]);
    // The spanning record survives the snapshot and the digest.
    const restored = createRuntime(prepareSave(rt));
    expect(restored.sim.peopleConflicts).toEqual(rt.sim.peopleConflicts);
    expect(stateDigest(restored.row, restored.sim, 0)).toBe(stateDigest(rt.row, rt.sim, 0));
  });

  it('sends both places to the shared ground while the wrongs stand, and stops once an accord is kept', () => {
    const opened = openGrievance(1234, true);
    const { rt, campA, campB } = opened;
    const now = rt.sim.lastBodyTick;
    holdAll(rt, now);
    const conflict = rt.sim.conflicts[0]!;
    const wrong = rt.sim.peopleConflicts[0]!;
    const claimA = rt.sim.claims.find((c) => c.id === conflict.claimA)!;
    const claimB = rt.sim.claims.find((c) => c.id === conflict.claimB)!;
    const workable = overlapOf(rt.bodyWorld, claimA, claimB).workable!;
    expect(workable).toBeTruthy();
    // The place-level grievance falls quiet with nobody taking; the wrongs
    // between the peoples still stand, and they send the places back to work.
    conflict.lastPressAt = now - PRESS.QUIET_MINUTES - 1;
    conflict.regardedAt = now - PRESS.REGARD_MINUTES - 1;
    wrong.sentAt = now - PRESS.SEND_EVERY_MINUTES - 1;
    const events = stepFrom(rt, now, 8);
    const resolved = events.find((e) => e.kind === 'conflict' && (e.data as { phase?: string }).phase === 'resolved');
    expect(resolved).toBeDefined();
    expect(conflict.resolved?.kind).toBe('quiet');
    expect(wrong.until).toBeNull();
    const sent = (): Body[] => rt.sim.bodies.filter((b) => !b.cause && b.intent?.action === 'forage'
      && b.intent.because === 'claim:press'
      && Math.round(b.intent.x ?? NaN) === workable.x && Math.round(b.intent.y ?? NaN) === workable.y);
    const camps = new Set(sent().map((b) => b.campId));
    expect(camps.has(campA.id), 'the wronged place is sent to the shared ground').toBe(true);
    expect(camps.has(campB.id), 'the other place is sent to the shared ground').toBe(true);
    expect(wrong.sentAt).toBeGreaterThan(now);

    // Laid down in an accord that was kept: the places send nobody, and the
    // wrongs are not put to the question again until a new take.
    const laid = openGrievance(1234, true);
    const lrt = laid.rt;
    const lnow = lrt.sim.lastBodyTick;
    holdAll(lrt, lnow);
    const lconflict = lrt.sim.conflicts[0]!;
    const lwrong = lrt.sim.peopleConflicts[0]!;
    const kept = newAccord(lwrong.a, lwrong.b, lnow - ACCORD.LIFE_MINUTES, {
      wrongs: lwrong.id, by: laid.witness.id, with: laid.taker.id,
    });
    lrt.sim.accords.push(kept);
    stepFrom(lrt, lnow, 8);
    expect(kept.resolved?.kind).toBe('kept');
    const later = lrt.sim.lastBodyTick;
    holdAll(lrt, later);
    lconflict.regardedAt = later - PRESS.REGARD_MINUTES - 1;
    lconflict.sentAt = later - PRESS.SEND_EVERY_MINUTES - 1;
    lwrong.sentAt = later - PRESS.SEND_EVERY_MINUTES - 1;
    stepFrom(lrt, later, 8);
    const stillSent = lrt.sim.bodies.filter((b) => !b.cause && b.intent?.action === 'forage'
      && b.intent.because === 'claim:press');
    expect(stillSent, 'no errand to the shared ground while the wrongs are laid down').toEqual([]);
    const quiet = new Deliberator({ client: null, emit: () => {}, minRealMs: 0 });
    expect(quiet.maybeAccord(lrt), 'the wrongs laid down are not asked again').toBeNull();
  });

  it('does not put carried wrongs to the question again until the broken accord is old enough', async () => {
    const opened = openGrievance(1234, true);
    const { rt, taker, witness } = opened;
    const wrong = rt.sim.peopleConflicts[0]!;
    const now = rt.sim.lastBodyTick;
    const accord = newAccord(wrong.a, wrong.b, now, { wrongs: wrong.id, by: witness.id, with: taker.id });
    rt.sim.accords.push(accord);
    takeAgain(opened, 40);
    const carried = rt.sim.peopleConflicts.find((p) => p.until === null)!;
    expect(carried.succeeds).toBe(wrong.id);
    expect(carried.until).toBeNull();
    expect(accord.resolved?.kind).toBe('broken');
    // The wrongs are measurable due, but the accord broken over the predecessor
    // was broken on a recent minute: asking again waits `ACCORD.RETRY_MINUTES`.
    const tick = rt.row.tick;
    carried.since = tick - ACCORD.MIN_MINUTES - 10;
    carried.lossA = ACCORD.MIN_LOSS_KCAL + 100;
    carried.lossB = ACCORD.MIN_LOSS_KCAL + 100;
    const fresh = new Deliberator({ client: null, emit: () => {}, minRealMs: 0 });
    expect(fresh.maybeAccord(rt), 'a fresh mind must wait after the accord was broken').toBeNull();
    expect(rt.sim.accords).toHaveLength(1);
    // Once the retry window has passed the question may be put again.
    const old = tick - ACCORD.RETRY_MINUTES - 1;
    accord.until = old;
    accord.resolved = { ...accord.resolved!, at: old };
    const patient = new Deliberator({ client: null, emit: () => {}, minRealMs: 0 });
    const pending = patient.maybeAccord(rt);
    expect(pending).not.toBeNull();
    await pending;
    expect(rt.sim.accords).toHaveLength(2);
    const second = rt.sim.accords[1]!;
    expect(second.wrongs).toBe(carried.id);
    expect([second.a, second.b]).toEqual([carried.a, carried.b]);
  });

  it('doubles the wait each time the same wrongs are laid down and broken again, instead of asking on the same week forever', async () => {
    const opened = openGrievance(1234, true);
    const { rt, taker, witness } = opened;
    const wrong = rt.sim.peopleConflicts[0]!;
    const now = rt.sim.lastBodyTick;
    const first = newAccord(wrong.a, wrong.b, now, { wrongs: wrong.id, by: witness.id, with: taker.id });
    rt.sim.accords.push(first);
    takeAgain(opened, 40);
    const carried = rt.sim.peopleConflicts.find((p) => p.until === null)!;
    expect(carried.succeeds).toBe(wrong.id);
    expect(first.resolved?.kind).toBe('broken');
    const tick = rt.row.tick;
    carried.since = tick - ACCORD.MIN_MINUTES - 10;
    carried.lossA = ACCORD.MIN_LOSS_KCAL + 100;
    carried.lossB = ACCORD.MIN_LOSS_KCAL + 100;
    // The first broken accord waits its base week, then the wrongs are asked again.
    first.until = tick - ACCORD.RETRY_MINUTES - 1;
    first.resolved = { ...first.resolved!, at: first.until };
    const patient = new Deliberator({ client: null, emit: () => {}, minRealMs: 0 });
    const pending = patient.maybeAccord(rt);
    expect(pending).not.toBeNull();
    await pending;
    expect(rt.sim.accords).toHaveLength(2);
    const second = rt.sim.accords[1]!;
    expect(second.wrongs).toBe(carried.id);
    // The second accord over the same wrongs is broken as well: from now on
    // the question waits twice the base week, not one.
    const broke = rt.row.tick + 5;
    resolveAccord(second, 'broken', broke, taker.id, 300);
    rt.row.tick = broke + ACCORD.RETRY_MINUTES + 100;
    const early = new Deliberator({ client: null, emit: () => {}, minRealMs: 0 });
    expect(early.maybeAccord(rt), 'two broken accords over the same wrongs wait twice the base clock').toBeNull();
    expect(rt.sim.accords).toHaveLength(2);
    rt.row.tick = broke + ACCORD.RETRY_MINUTES * 2;
    const later = new Deliberator({ client: null, emit: () => {}, minRealMs: 0 });
    const third = later.maybeAccord(rt);
    expect(third, 'once the doubled wait has passed the wrongs are asked again').not.toBeNull();
    await third;
    expect(rt.sim.accords).toHaveLength(3);
    expect(rt.sim.accords[2]!.wrongs).toBe(carried.id);
  });

  it('closes kept after a fortnight when nothing breaks it, and ended when one people is no more', () => {
    const keptOpened = openGrievance(1234, true);
    const keptRt = keptOpened.rt;
    const keptWrong = keptRt.sim.peopleConflicts[0]!;
    const keptNow = keptRt.sim.lastBodyTick;
    holdAll(keptRt, keptNow);
    const kept = newAccord(keptWrong.a, keptWrong.b, keptNow - ACCORD.LIFE_MINUTES, {
      wrongs: keptWrong.id, by: keptOpened.witness.id, with: keptOpened.taker.id,
    });
    keptRt.sim.accords.push(kept);
    const keptEvents = stepFrom(keptRt, keptNow, 8);
    const keptEvent = keptEvents.find((e) => e.kind === 'accord' && (e.data as { phase?: string }).phase === 'kept');
    expect(keptEvent, 'an accord that stands a fortnight closes kept').toBeDefined();
    const kd = keptEvent!.data as Record<string, unknown>;
    expect(kd.accord).toBe(kept.id);
    expect(kd.stays).toBeNull();
    expect(kd.duration as number).toBeGreaterThanOrEqual(ACCORD.LIFE_MINUTES);
    expect(kept.until).not.toBeNull();
    expect(kept.resolved?.kind).toBe('kept');
    expect(kept.resolved?.by).toBeNull();

    const endedOpened = openGrievance(1234, true);
    const endedRt = endedOpened.rt;
    const endedWrong = endedRt.sim.peopleConflicts[0]!;
    const endedNow = endedRt.sim.lastBodyTick;
    holdAll(endedRt, endedNow);
    const ended = newAccord(endedWrong.a, endedWrong.b, endedNow, {
      wrongs: endedWrong.id, by: endedOpened.witness.id, with: endedOpened.taker.id,
    });
    endedRt.sim.accords.push(ended);
    const gone = endedRt.sim.peoples.find((p) => p.id === ended.b)!;
    gone.until = endedNow;
    const endedEvents = stepFrom(endedRt, endedNow, 8);
    const endedEvent = endedEvents.find((e) => e.kind === 'accord' && (e.data as { phase?: string }).phase === 'ended');
    expect(endedEvent, 'an accord whose people is no more closes ended').toBeDefined();
    const ed = endedEvent!.data as Record<string, unknown>;
    expect(ed.accord).toBe(ended.id);
    expect(ed.stays).toBe(ended.a);
    expect(ended.resolved?.kind).toBe('ended');
    expect(ended.resolved?.by).toBe(ended.a);
    // Both closed records are kept in the state and in the reload.
    const restored = createRuntime(prepareSave(keptRt));
    expect(restored.sim.accords).toEqual(keptRt.sim.accords);
  });

  it('stops sending the two places to work the shared ground while the accord stands', () => {
    const opened = openGrievance(1234, true);
    const { rt, witness, taker } = opened;
    const conflict = rt.sim.conflicts[0]!;
    const wrong = rt.sim.peopleConflicts[0]!;
    const now = rt.sim.lastBodyTick;
    const claimA = rt.sim.claims.find((c) => c.id === conflict.claimA)!;
    const claimB = rt.sim.claims.find((c) => c.id === conflict.claimB)!;
    const workable = overlapOf(rt.bodyWorld, claimA, claimB).workable!;
    expect(workable).toBeTruthy();
    holdAll(rt, now);
    const record = newAccord(wrong.a, wrong.b, now, { wrongs: wrong.id, by: witness.id, with: taker.id });
    rt.sim.accords.push(record);
    conflict.regardedAt = now - PRESS.REGARD_MINUTES - 1;
    conflict.sentAt = now - PRESS.SEND_EVERY_MINUTES - 1;
    stepFrom(rt, now, 8);
    const sentAt = (x: number, y: number): number => rt.sim.bodies.filter((b) => !b.cause
      && b.intent?.action === 'forage'
      && Math.round(b.intent.x ?? NaN) === x && Math.round(b.intent.y ?? NaN) === y).length;
    expect(sentAt(workable.x, workable.y), 'no errand to the shared ground while the accord stands').toBe(0);
    // Once the accord is no longer open, the next regard sends the places' own
    // people to the overlap again.
    const after = rt.sim.lastBodyTick;
    record.until = after - 1;
    record.resolved = { kind: 'broken', at: record.until, by: taker.id, kcal: 1 };
    holdAll(rt, after);
    conflict.regardedAt = after - PRESS.REGARD_MINUTES - 1;
    conflict.sentAt = after - PRESS.SEND_EVERY_MINUTES - 1;
    stepFrom(rt, after, 8);
    expect(sentAt(workable.x, workable.y), 'the errands resume once the accord is no longer open').toBeGreaterThan(0);
  });

  it('heals a snapshot written before the accord existed as empty, not invented', () => {
    const { rt } = openGrievance(1234, true);
    const legacy = JSON.parse(JSON.stringify(prepareSave(rt))) as WorldRow;
    const parsed = JSON.parse(legacy.sim_state) as Record<string, unknown>;
    delete parsed.accords;
    legacy.sim_state = JSON.stringify(parsed);
    expect(createRuntime(legacy).sim.accords).toEqual([]);
  });
});
