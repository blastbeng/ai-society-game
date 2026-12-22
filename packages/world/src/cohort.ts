/**
 * Cohorts: a distant ground's people lived at a coarser clock (S7, issue #13).
 *
 * The world's population stops being one band the moment a place splits: a
 * people can hold several grounds, and the world reports the one with the most
 * living holders as its current place (`currentCamp`). The bodies whose own
 * place lies farther than `COHORT.WATCH_TILES` from it are a **cohort**.
 *
 * Nothing here removes a body, merges two bodies or drops a record. A cohort is
 * a record of the clock a distant ground is lived by — opened when its place
 * becomes distant, closed when the place closes or becomes the current one —
 * and the partition of the band the tick reads: the bodies near the current
 * place, and one group per distant cohort. Granularity, not existence: the
 * bodies of a cohort keep their ids, names, stores, bonds, memories and
 * records, and are stepped by `stepCohort` at the cohort's clock instead of the
 * body layer's `BODY.MAX_STEP_MINUTES`.
 *
 * There is no camera in this decision, by design: the simulation is
 * authoritative and runs with nobody watching, so what is lived finely is a
 * fact of the world (which ground holds its life) and never a fact of a screen.
 */

import { currentCamp, type Camp } from './camp';
import type { Body } from './body';
import { COHORT } from './params';

/**
 * A distant ground's people, for as long as they are distant.
 *
 * The record is the clock and the lifetime, nothing else: who stands in the
 * cohort is read off the bodies every slice (`campId` is their place), so the
 * record can never disagree with the people on the ground.
 */
export interface Cohort {
  /** Stable id: the place it is the people of, and the minute it opened. */
  id: string;
  /** The held place whose people this is. */
  campId: string;
  /** The simulated minute the place became a cohort. */
  since: number;
  /** The minute it stopped being one (place closed, or it became the current place), or null. */
  until: number | null;
  /** The simulated minute of the cohort's last coarse step — the cohort clock. */
  lastStepTick: number;
}

/** The record id: the place it is the people of, and the minute it opened. */
export function cohortId(campId: string, since: number): string {
  return `co:${campId}:${Math.round(since)}`;
}

/** Every cohort still lived at the cohort clock, in the order they opened. */
export function openCohorts(cohorts: readonly Cohort[]): Cohort[] {
  return cohorts.filter((cohort) => cohort.until === null);
}

/** The open cohort of one place, or null. */
export function openCohortOfCamp(cohorts: readonly Cohort[], campId: string): Cohort | null {
  for (const cohort of cohorts) {
    if (cohort.until === null && cohort.campId === campId) return cohort;
  }
  return null;
}

/** Whether a held place is far enough from the current place to be a cohort. */
export function isDistantCamp(camp: Camp, watch: Camp, tiles: number = COHORT.WATCH_TILES): boolean {
  if (camp.id === watch.id) return false;
  return Math.hypot(camp.x - watch.x, camp.y - watch.y) > tiles;
}

/** What one slice of the tick reads: the bodies near the current place and the cohorts. */
export interface CohortSplit {
  /** The cohort records after the slice's openings and closings, in state order. */
  cohorts: Cohort[];
  /** One group per open cohort: the bodies of its place, alive and dead, in the band's order. */
  groups: Array<{ cohort: Cohort; bodies: Body[] }>;
  /** Every other body, in the band's order: lived at full frequency. */
  near: Body[];
}

/**
 * The partition of the band a slice is stepped by.
 *
 * The current place is read off the living bodies (`currentCamp`), so a world
 * with one ground has no cohort at all, and a world with no living holder has
 * none either. A place with no living holder is not a cohort: it is an open
 * record waiting to be closed, and `regardCamp` does that on its own clock.
 * `COHORT.SLICE_MINUTES <= 0` turns the cohort clock off: the distant places
 * are still recorded as cohorts (opened and closed as their ground changes),
 * but every body is lived at full frequency — the partition names `near` as the
 * band's own array and steps no group coarsely.
 *
 * Pure in its inputs: same state and minute, same partition. It opens a cohort
 * with `since = tick` and `lastStepTick = tick` (its first coarse step falls due
 * one slice later) and closes one with `until = tick`; a closed record is kept —
 * the history of the world, not a cache.
 */
export function cohortSplit(
  camps: readonly Camp[],
  cohorts: readonly Cohort[],
  bodies: readonly Body[],
  tick: number,
): CohortSplit {
  const clock = COHORT.SLICE_MINUTES > 0;
  const watch = currentCamp(camps, bodies);
  const distant = new Map<string, Camp>();
  if (watch) {
    for (const camp of camps) {
      if (camp.until !== null) continue;
      if (!isDistantCamp(camp, watch)) continue;
      let living = 0;
      for (const body of bodies) if (!body.cause && body.campId === camp.id) living += 1;
      if (living > 0) distant.set(camp.id, camp);
    }
  }
  // One record per distant place: open the missing ones, close the ones whose
  // ground is no longer distant or no longer held, keep the rest open. A new
  // array and new record objects only when something changed, so a world with
  // no change keeps the very arrays the state holds.
  let next: Cohort[] = cohorts as Cohort[];
  let changed = false;
  const byCamp = new Map<string, Cohort>();
  for (const cohort of cohorts) {
    if (cohort.until === null && !distant.has(cohort.campId)) {
      if (!changed) { next = [...cohorts]; changed = true; }
      const closed = { ...cohort, until: tick };
      next[next.indexOf(cohort)] = closed;
      continue;
    }
    if (cohort.until === null) byCamp.set(cohort.campId, cohort);
  }
  for (const camp of distant.values()) {
    if (byCamp.has(camp.id)) continue;
    const record: Cohort = {
      id: cohortId(camp.id, tick),
      campId: camp.id,
      since: tick,
      until: null,
      lastStepTick: tick,
    };
    if (!changed) { next = [...cohorts]; changed = true; }
    next.push(record);
    byCamp.set(camp.id, record);
  }
  const near: Body[] = [];
  const groups: Array<{ cohort: Cohort; bodies: Body[] }> = [];
  const groupOf = new Map<string, Body[]>();
  for (const cohort of byCamp.values()) {
    // In the order the records stand, so the partition is stable between reads.
    const list: Body[] = [];
    groups.push({ cohort, bodies: list });
    groupOf.set(cohort.campId, list);
  }
  /**
   * The ground a body is lived on: a carried child is never separated from the
   * arms that carry it. Its own `campId` may still name the ground the carrier
   * left (the carry copies it on the next slice), so the partition follows the
   * carrier: a group that held the child without its carrier would see an arm
   * around nobody and put the child down.
   */
  const byId = new Map<string, Body>();
  for (const body of bodies) byId.set(body.id, body);
  const campOfBody = (body: Body): string | null => {
    let at = body;
    for (let steps = 0; at.carriedBy && steps < 8; steps += 1) {
      const carrier = byId.get(at.carriedBy);
      if (!carrier) break;
      at = carrier;
    }
    return at.campId ?? null;
  };
  for (const body of bodies) {
    const campId = campOfBody(body);
    const list = campId ? groupOf.get(campId) : undefined;
    if (list) list.push(body);
    else near.push(body);
  }
  // With the clock off (the default until the coarse step is faithful, see
  // `COHORT.SLICE_MINUTES`) the distant places are still read and recorded as
  // cohorts — the world knows its distant peoples and serves them — but every
  // body is lived at full frequency on the band's own array.
  if (!clock) return { cohorts: next, groups: [], near: bodies as Body[] };
  return { cohorts: next, groups, near };
}

/**
 * Read a cohort record back from a snapshot, or null when the record is not one.
 *
 * Field by field, like every record of the world: a snapshot written before
 * cohorts holds none, and a malformed record is dropped instead of guessed at.
 */
export function normalizeCohort(raw: unknown): Cohort | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || !r.id) return null;
  if (typeof r.campId !== 'string' || !r.campId) return null;
  if (typeof r.since !== 'number' || !Number.isFinite(r.since)) return null;
  const lastStepTick = typeof r.lastStepTick === 'number' && Number.isFinite(r.lastStepTick)
    ? r.lastStepTick
    : r.since;
  return {
    id: r.id,
    campId: r.campId,
    since: r.since,
    until: typeof r.until === 'number' && Number.isFinite(r.until) ? r.until : null,
    lastStepTick,
  };
}
