import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  COHORT, WORLD, ageYearsAt, foundedCamp, openCohorts, rehome, type Body,
} from '@ais/world';
import {
  createRuntime, prepareSave, simMinutesPerTick, stateDigest, stepRuntime,
  type SimEvent, type WorldRow, type WorldRuntime,
} from '../src/sim';

/**
 * The cohort clock on the real runtime (S7, issue #13).
 *
 * The rules of the cohort live in `packages/world/test/cohort.test.ts`; what is
 * proved here is the wiring: that a ground far from the world's current place
 * opens a cohort record in the state, that its bodies are stepped at the cohort
 * clock while the people around the current place keep full frequency, that no
 * body is lost or duplicated by the partition (a child born in a cohort enters
 * the band), that the record survives a save, and that `COHORT.SLICE_MINUTES = 0`
 * leaves everyone at full frequency.
 */

function row(seed: number): WorldRow {
  return {
    id: 'cohort', name: 'cohort', seed, owner_id: 'u', tick: 0, speed: 1, paused: 0,
    sim_state: '{}', created_at: 0, updated_at: 0,
  };
}

/** Step the runtime minute by minute to `until` (simulated minutes). */
function stepTo(rt: WorldRuntime, from: number, until: number): SimEvent[] {
  const events: SimEvent[] = [];
  const advance = simMinutesPerTick();
  for (let minute = from; minute < until; minute += 1) {
    rt.row.tick = Math.max(rt.row.tick, minute - advance);
    events.push(...stepRuntime(rt));
  }
  return events;
}

/** A band with a second ground 200 tiles east holding five living bodies. */
function twoGrounds(): { rt: WorldRuntime; far: ReturnType<typeof foundedCamp>; farIds: string[] } {
  const rt = createRuntime(row(1234));
  const spawn = rt.spawn;
  const far = foundedCamp(Math.round(spawn.x) + 200, Math.round(spawn.y), 0);
  rt.sim.camps.push(far);
  const living = rt.sim.bodies.filter((b) => !b.cause);
  // A grown woman among the movers, so a child can be born in the cohort.
  const woman = living.find((b) => b.sex === 'female' && ageYearsAt(b, 0) >= 18)
    ?? living.find((b) => b.sex === 'female')!;
  const movers: Body[] = [woman, ...living.filter((b) => b !== woman).slice(0, 4)];
  for (const body of movers) {
    body.campId = far.id;
    body.homeX = far.x;
    body.homeY = far.y;
    body.x = far.x + (body.x - spawn.x);
    body.y = far.y + (body.y - spawn.y);
  }
  rehome(movers, far);
  return { rt, far, farIds: movers.map((b) => b.id) };
}

// The cohort clock is off by default (measured, see `COHORT.SLICE_MINUTES`):
// these tests turn it on and restore the shipped default after each of them.
let clockWas = COHORT.SLICE_MINUTES;
beforeEach(() => { clockWas = COHORT.SLICE_MINUTES; COHORT.SLICE_MINUTES = 20; });
afterEach(() => { COHORT.SLICE_MINUTES = clockWas; });

describe('a distant ground is a cohort on the world tick', () => {
  it('opens a cohort record, steps its bodies at the cohort clock, and keeps every body', () => {
    const { rt, far, farIds } = twoGrounds();
    const before = rt.sim.bodies.length;
    stepTo(rt, 0, 90);
    const open = openCohorts(rt.sim.cohorts);
    expect(open).toHaveLength(1);
    const cohort = open[0];
    expect(cohort.campId).toBe(far.id);
    expect(cohort.since).toBeGreaterThan(0);
    expect(cohort.until).toBeNull();
    // The clock is a cohort clock: the last coarse step is behind the tick by
    // less than one slice, and it moved past its opening minute.
    expect(cohort.lastStepTick).toBeGreaterThan(cohort.since);
    expect(rt.row.tick - cohort.lastStepTick).toBeLessThan(COHORT.SLICE_MINUTES);
    // No body was removed, merged or retyped by the partition.
    expect(rt.sim.bodies.length).toBe(before);
    for (const id of farIds) {
      const body = rt.sim.bodies.find((b) => b.id === id);
      expect(body).toBeDefined();
      expect(body!.campId).toBe(far.id);
      expect(Number.isFinite(body!.x) && Number.isFinite(body!.y)).toBe(true);
    }
  });

  it('with the clock off records the cohort and never steps it coarsely', () => {
    const { rt, far } = twoGrounds();
    COHORT.SLICE_MINUTES = 0;
    stepTo(rt, 0, 60);
    const open = openCohorts(rt.sim.cohorts);
    expect(open).toHaveLength(1);
    expect(open[0].campId).toBe(far.id);
    // Never stepped at a cohort clock: its clock stands where it opened.
    expect(open[0].lastStepTick).toBe(open[0].since);
  });

  it('keeps a child born in a cohort in the band, in its mother\'s ground', () => {
    const { rt, far, farIds } = twoGrounds();
    const mother = rt.sim.bodies.find((b) => farIds.includes(b.id) && b.sex === 'female')!;
    expect(mother).toBeDefined();
    mother.pregnant = { fatherId: null, conceivedAt: -1000, dueAt: 1 };
    const before = rt.sim.bodies.length;
    const events = stepTo(rt, 0, 60);
    const birth = events.find((e) => e.kind === 'birth' && e.data.motherId === mother.id);
    expect(birth).toBeDefined();
    const child = rt.sim.bodies.find((b) => b.id === birth!.data.bodyId);
    expect(child).toBeDefined();
    expect(child!.campId).toBe(far.id);
    expect(rt.sim.bodies.length).toBe(before + 1);
  });

  it('survives a save and a reload byte for byte and with the same digest', () => {
    const { rt } = twoGrounds();
    stepTo(rt, 0, 70);
    expect(openCohorts(rt.sim.cohorts)).toHaveLength(1);
    const digest = stateDigest(rt.row, rt.sim, 0);
    const restored = createRuntime(prepareSave(rt));
    expect(JSON.stringify(restored.sim.cohorts)).toBe(JSON.stringify(rt.sim.cohorts));
    expect(stateDigest(restored.row, restored.sim, 0)).toBe(digest);
  });

  it('closes the cohort when its ground is left, and keeps the closed record', () => {
    const { rt, far } = twoGrounds();
    stepTo(rt, 0, 30);
    expect(openCohorts(rt.sim.cohorts)).toHaveLength(1);
    far.until = rt.row.tick + 1;
    stepTo(rt, Math.floor(rt.row.tick), Math.floor(rt.row.tick) + 10);
    expect(openCohorts(rt.sim.cohorts)).toHaveLength(0);
    const closed = rt.sim.cohorts.find((c) => c.campId === far.id);
    expect(closed?.until).not.toBeNull();
  });

  it('reads the cohort clock from the documented parameters, not from a literal', () => {
    const { rt } = twoGrounds();
    // Noon of day one is more than a day in: the clock must still be the
    // documented slice and the cohort must still be open.
    stepTo(rt, 0, WORLD.MINUTES_PER_DAY);
    const cohort = openCohorts(rt.sim.cohorts)[0];
    expect(cohort).toBeDefined();
    expect(rt.row.tick - cohort.lastStepTick).toBeLessThan(COHORT.SLICE_MINUTES + 1);
  });
});
