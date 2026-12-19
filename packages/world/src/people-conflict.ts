/**
 * The wrongs between two peoples (S6, issue #27).
 *
 * A `Conflict` is an occasion between two places whose claims overlap: it is
 * tied to one lens of shared ground and ends when that ground is spent, quiet
 * or left. A `People` outlives the places it holds, so the wrongs a people has
 * suffered from another people must outlive any one overlap too. This module is
 * that record: the measured history of takes between two different peoples,
 * spanning as many place-level grievances as the world opens between them.
 *
 * Nothing here is a nation, a war, a treaty or an alliance, and the engine has
 * no word for any of them. A record is opened by a take the world measured
 * (the first grievance between two different peoples), grows only when another
 * grievance between the same two peoples joins it, and closes by time (a year
 * without a take either way) or when one of the two peoples is no more. What a
 * society makes of that history is the society's; the record only keeps the
 * calories, takes, places and occasions, all measured.
 */

/** How the wrongs between two peoples closed. */
export type PeopleConflictResolution = 'quiet' | 'ended';

export interface PeopleConflictEnd {
  kind: PeopleConflictResolution;
  at: number;
  /** The people still standing when the other was no more; null otherwise. */
  by: string | null;
}

/** The measured wrongs between two distinct peoples, for as long as they last. */
export interface PeopleConflict {
  /** Stable id: the two peoples (canonically ordered) and the minute it opened. */
  id: string;
  /** The people with the smaller id; `a` and `b` are an unordered pair. */
  a: string;
  /** The people with the larger id. */
  b: string;
  /** The simulated minute the first wrong opened the record. */
  since: number;
  /** The minute it closed, or null while it lasts. */
  until: number | null;
  /** The place-level grievances between these two peoples that fed this record. */
  grievances: string[];
  /** The places whose overlap was taken across those grievances, once each. */
  camps: string[];
  /** Takes made by people `a` on the other's ground, and by people `b`. */
  pressesA: number;
  pressesB: number;
  /** kcal people `a` lost to `b`'s takes, and kcal people `b` lost to `a`'s. */
  lossA: number;
  lossB: number;
  /** The minute of the last take either way. */
  lastWrongAt: number;
  /** The bodies whose takes counted as wrongs between the two peoples. */
  involved: string[];
  /** How it closed, or null while it lasts. */
  resolved: PeopleConflictEnd | null;
}

/** Two different peoples in their canonical (unordered) order. */
function pair(peopleA: string, peopleB: string): [string, string] {
  return peopleA <= peopleB ? [peopleA, peopleB] : [peopleB, peopleA];
}

/** The record id: the two peoples, canonically ordered, and the minute it opened. */
export function peopleConflictId(peopleA: string, peopleB: string, since: number): string {
  const [a, b] = pair(peopleA, peopleB);
  return `pc:${a}>${b}:${Math.round(since)}`;
}

/** The open record between two peoples, in either order, or null. */
export function openPeopleConflictBetween(
  records: readonly PeopleConflict[],
  peopleA: string,
  peopleB: string,
): PeopleConflict | null {
  for (const record of records) {
    if (record.until !== null) continue;
    if ((record.a === peopleA && record.b === peopleB) || (record.a === peopleB && record.b === peopleA)) {
      return record;
    }
  }
  return null;
}

/** Every record still open, in the order they were opened. */
export function openPeopleConflicts(records: readonly PeopleConflict[]): PeopleConflict[] {
  return records.filter((record) => record.until === null);
}

/**
 * A record opened by one grievance between two different peoples.
 *
 * Counters begin at zero: the caller feeds the first wrong through
 * `notePeoplePress` on the same minute, so the opening take and every later one
 * follow the same accounting path.
 */
export function newPeopleConflict(
  peopleA: string,
  peopleB: string,
  conflictId: string,
  campA: string,
  campB: string,
  tick: number,
): PeopleConflict {
  const [a, b] = pair(peopleA, peopleB);
  const camps: string[] = [];
  for (const camp of [campA, campB]) if (camp && !camps.includes(camp)) camps.push(camp);
  return {
    id: peopleConflictId(a, b, tick),
    a,
    b,
    since: tick,
    until: null,
    grievances: [conflictId],
    camps,
    pressesA: 0,
    pressesB: 0,
    lossA: 0,
    lossB: 0,
    lastWrongAt: tick,
    involved: [],
    resolved: null,
  };
}

/**
 * Count one measured take between the two peoples.
 *
 * `takerPeople` made the take and `wrongedPeople` lost the calories. The sides
 * must be the two sides of the record; an unrelated pair is ignored. The return
 * value is true only when this take brought a grievance the record had not held
 * before, which is what lets the chronicle say the record widened.
 */
export function notePeoplePress(
  record: PeopleConflict,
  takerPeople: string,
  wrongedPeople: string,
  kcal: number,
  conflictId: string,
  campA: string,
  campB: string,
  bodyId: string,
  tick: number,
): boolean {
  if (record.until !== null) return false;
  if (!Number.isFinite(kcal) || kcal <= 0) return false;
  if (takerPeople === wrongedPeople) return false;
  const takerIsA = takerPeople === record.a && wrongedPeople === record.b;
  const takerIsB = takerPeople === record.b && wrongedPeople === record.a;
  if (!takerIsA && !takerIsB) return false;
  let added = false;
  if (!record.grievances.includes(conflictId)) {
    record.grievances.push(conflictId);
    added = true;
  }
  if (campA && !record.camps.includes(campA)) record.camps.push(campA);
  if (campB && !record.camps.includes(campB)) record.camps.push(campB);
  if (takerIsA) {
    record.pressesA += 1;
    record.lossB += kcal;
  } else {
    record.pressesB += 1;
    record.lossA += kcal;
  }
  record.lastWrongAt = tick;
  if (!record.involved.includes(bodyId)) record.involved.push(bodyId);
  return added;
}

/** Close a record at `tick`; returns false when it was already closed. */
export function resolvePeopleConflict(
  record: PeopleConflict,
  kind: PeopleConflictResolution,
  tick: number,
  by: string | null = null,
): boolean {
  if (record.until !== null) return false;
  record.until = tick;
  record.resolved = { kind, at: tick, by };
  return true;
}

function num(raw: unknown, fallback: number): number {
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback;
}

function strings(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter((entry): entry is string => typeof entry === 'string') : [];
}

/** A record read back from a snapshot: the past is not invented, bad records are dropped. */
export function normalizePeopleConflict(raw: unknown): PeopleConflict | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || !r.id) return null;
  if (typeof r.a !== 'string' || !r.a || typeof r.b !== 'string' || !r.b) return null;
  if (r.a === r.b) return null;
  if (typeof r.since !== 'number' || !Number.isFinite(r.since)) return null;
  let a = r.a;
  let b = r.b;
  let pressesA = num(r.pressesA, 0);
  let pressesB = num(r.pressesB, 0);
  let lossA = num(r.lossA, 0);
  let lossB = num(r.lossB, 0);
  if (a > b) {
    [a, b] = [b, a];
    [pressesA, pressesB] = [pressesB, pressesA];
    [lossA, lossB] = [lossB, lossA];
  }
  const resolvedRaw = r.resolved as Record<string, unknown> | null | undefined;
  let resolved: PeopleConflictEnd | null = null;
  if (resolvedRaw && typeof resolvedRaw === 'object'
    && (resolvedRaw.kind === 'quiet' || resolvedRaw.kind === 'ended')) {
    resolved = {
      kind: resolvedRaw.kind,
      at: num(resolvedRaw.at, r.since),
      by: typeof resolvedRaw.by === 'string' ? resolvedRaw.by : null,
    };
  }
  return {
    id: r.id,
    a,
    b,
    since: r.since,
    until: typeof r.until === 'number' && Number.isFinite(r.until) ? r.until : null,
    grievances: strings(r.grievances),
    camps: strings(r.camps),
    pressesA,
    pressesB,
    lossA,
    lossB,
    lastWrongAt: num(r.lastWrongAt, r.since),
    involved: strings(r.involved),
    resolved,
  };
}
