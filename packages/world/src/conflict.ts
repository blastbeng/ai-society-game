/**
 * The grievance between two places whose claims overlap (S6, issue #12).
 *
 * A place answers for the ground around it (`claim.ts`); two places close
 * enough to each other answer for the same ground, and the overlap is a real
 * thing of the world — the tiles both claims cover, counted tile by tile on the
 * same ground the bodies eat from. This module is the record of that overlap
 * once somebody has taken from it: who took, which place was taken from, how
 * much the ground gave, how many times each side has come back to work it, and
 * how it ended.
 *
 * Nothing here is a nation, a border, a war or an alliance, and the engine has
 * no word for any of them: a grievance is an *occasion* between places with a
 * physical cause and a measurable loss, resolved by the ground itself (picked
 * out), by time (quiet), or by one place leaving (yielded). The actions the
 * world takes are only the gathering errands a camp already gives for food
 * (`sendPresser` in the server), and the wronged bodies' own bonds
 * (`wronged` in `relation.ts`). Whatever a society makes of it is the society's.
 */
import { type BodyWorld, workable } from './body';
import { PRESS } from './params';
import { claimCovers, type Claim } from './claim';

/** What the overlap of two claims looks like on the ground, measured now. */
export interface ConflictOverlap {
  /** The measured tile nearest the mean of the dry walkable tiles, in both claims. */
  x: number;
  y: number;
  /** Dry walkable tiles inside both claims. */
  tiles: number;
  /** Mean share of those tiles already picked out, 0..1. */
  picked: number;
  /** The best point inside the overlap to gather at, or null when none can be worked. */
  workable: { x: number; y: number } | null;
}

/** How a grievance ended: the world's own reason, never a verdict. */
export type ConflictResolution = 'quiet' | 'exhausted' | 'yielded';

export interface ConflictEnd {
  kind: ConflictResolution;
  at: number;
  /** The place left holding the ground when the other closed; null otherwise. */
  by: string | null;
}

/** The grievance between two places over the overlap of their claims. */
export interface Conflict {
  /** Stable id: the two places and the minute the grievance began. */
  id: string;
  /** The place whose claim was taken from (`Camp.id`). */
  a: string;
  /** The place that took from it (`Camp.id`). */
  b: string;
  /** The claim ids of the two places. */
  claimA: string;
  claimB: string;
  /**
   * The people most living holders of each place stood in when the grievance
   * began (`peopleOfCamp` in `people.ts`), or null when none could be read.
   *
   * The two sides are two peoples exactly when both are named and they differ —
   * a grief between a people and its own parting, for instance. It is a record
   * and nothing more: the engine still has no word for a nation, a war or a
   * treaty, and the only act a side takes is the gathering errand it already
   * has (`stepConflict` in the server).
   */
  peopleA: string | null;
  peopleB: string | null;
  /** The minute the grievance began. */
  since: number;
  /** The minute it ended, or null while it lasts. */
  until: number | null;
  /** Last measured centre of the overlap. */
  x: number;
  y: number;
  /** Last measured dry walkable tiles in the overlap. */
  tiles: number;
  /** The minute the overlap was last measured. */
  regardedAt: number;
  /** The minute each side was last sent to work the overlap. */
  sentAt: number;
  /** The minute of the last take either way. */
  lastPressAt: number;
  /** Takes made on the overlap by place A, and by place B. */
  pressesA: number;
  pressesB: number;
  /** kcal A's people lost to B's takes, and kcal B's people lost to A's takes. */
  lossA: number;
  lossB: number;
  /** The bodies that have taken from another place's claim in this grievance. */
  involved: string[];
  /** How it ended, or null while it lasts. */
  resolved: ConflictEnd | null;
}

/** The grievance id: the pressed place, the taker place and when it began. */
export function conflictId(a: string, b: string, since: number): string {
  return `g:${a}>${b}:${Math.round(since)}`;
}

/** The open grievance between two places, in either role, or null. */
export function openConflictBetween(conflicts: readonly Conflict[], campA: string, campB: string): Conflict | null {
  for (const conflict of conflicts) {
    if (conflict.until !== null) continue;
    if ((conflict.a === campA && conflict.b === campB) || (conflict.a === campB && conflict.b === campA)) {
      return conflict;
    }
  }
  return null;
}

/**
 * The exhausted grievance between two places whose ground is still resting, or
 * null when the rest has passed.
 *
 * A grievance that ended `exhausted` records that the overlap was picked out.
 * Until the flora has had `PRESS.REST_MINUTES` to grow back, a take on the same
 * shared ground must not open another occasion between the same two places:
 * without the rest, every next take opened a fresh grievance that died at its
 * first regard on the same spent lens (57 of 67 grievances on seed 7, session
 * 163). Only `exhausted` rests — `quiet` and `yielded` leave the pair free. The
 * pair is unordered: either role matches. The most recent exhausted ending of
 * the pair decides the rest.
 */
export function restingConflictBetween(
  conflicts: readonly Conflict[],
  campA: string,
  campB: string,
  tick: number,
): Conflict | null {
  let latest: Conflict | null = null;
  let latestAt = -Infinity;
  for (const conflict of conflicts) {
    const resolved = conflict.resolved;
    if (conflict.until === null || !resolved || resolved.kind !== 'exhausted') continue;
    if (!((conflict.a === campA && conflict.b === campB) || (conflict.a === campB && conflict.b === campA))) continue;
    if (resolved.at > latestAt) {
      latest = conflict;
      latestAt = resolved.at;
    }
  }
  if (!latest || tick - latestAt >= PRESS.REST_MINUTES) return null;
  return latest;
}

/** A grievance begun on the minute of the first take, with the overlap it was measured on. */
export function newConflict(
  campA: string,
  campB: string,
  claimA: Claim,
  claimB: Claim,
  overlap: ConflictOverlap,
  tick: number,
  peoples: { a: string | null; b: string | null } = { a: null, b: null },
): Conflict {
  return {
    id: conflictId(campA, campB, tick),
    a: campA,
    b: campB,
    claimA: claimA.id,
    claimB: claimB.id,
    peopleA: peoples.a,
    peopleB: peoples.b,
    since: tick,
    until: null,
    x: overlap.x,
    y: overlap.y,
    tiles: overlap.tiles,
    regardedAt: tick,
    // A new grievance sends a worker on its first regard, not after a full cadence.
    sentAt: tick - PRESS.SEND_EVERY_MINUTES,
    lastPressAt: tick,
    pressesA: 0,
    pressesB: 0,
    lossA: 0,
    lossB: 0,
    involved: [],
    resolved: null,
  };
}

/**
 * Measure the overlap of two claims on the ground.
 *
 * Every integer tile inside both discs is read — no sampling stride — and the
 * dry walkable ones are kept: a lens only one or two tiles wide is a real
 * overlap, and a coarser grid read it as empty (session 163; the measured
 * `tiles: 0` grievances of session 162 were takes outside the taker's own
 * claim, and a tile grid would have missed a thin lens as well). The mean
 * picked share is the same `pickedHere` the body layer reads, so the world's
 * account of how spent the overlap is and a body's own feet cannot disagree;
 * the best workable point is read with the body's own rule (`workable`), so an
 * errand sent there is one the body would accept anywhere. The reported centre
 * is the measured tile nearest the mean of them, so a thin lens reports a tile
 * that is really in both claims.
 */
export function overlapOf(world: BodyWorld, claimA: Claim, claimB: Claim): ConflictOverlap {
  const x0 = Math.max(claimA.x - claimA.radius, claimB.x - claimB.radius);
  const x1 = Math.min(claimA.x + claimA.radius, claimB.x + claimB.radius);
  const y0 = Math.max(claimA.y - claimA.radius, claimB.y - claimB.radius);
  const y1 = Math.min(claimA.y + claimA.radius, claimB.y + claimB.radius);
  let tiles = 0;
  let pickSum = 0;
  let sx = 0;
  let sy = 0;
  let best: { x: number; y: number; food: number } | null = null;
  const measured: Array<{ x: number; y: number }> = [];
  if (x1 >= x0 && y1 >= y0) {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (!claimCovers(claimA, x, y) || !claimCovers(claimB, x, y)) continue;
        const sense = world.local(x, y);
        if (!sense.walkable || sense.water) continue;
        tiles++;
        sx += x;
        sy += y;
        measured.push({ x, y });
        pickSum += world.pickedHere(x, y);
        if (workable(sense) && (!best || sense.food > best.food)) {
          best = { x, y, food: sense.food };
        }
      }
    }
  }
  if (tiles === 0) {
    return {
      x: Math.round((claimA.x + claimB.x) / 2),
      y: Math.round((claimA.y + claimB.y) / 2),
      tiles: 0,
      picked: 0,
      workable: null,
    };
  }
  const cx = sx / tiles;
  const cy = sy / tiles;
  let centre = measured[0]!;
  let centreD2 = (centre.x - cx) * (centre.x - cx) + (centre.y - cy) * (centre.y - cy);
  for (let i = 1; i < measured.length; i++) {
    const m = measured[i]!;
    const d2 = (m.x - cx) * (m.x - cx) + (m.y - cy) * (m.y - cy);
    if (d2 < centreD2) {
      centre = m;
      centreD2 = d2;
    }
  }
  return {
    x: centre.x,
    y: centre.y,
    tiles,
    picked: pickSum / tiles,
    workable: best ? { x: best.x, y: best.y } : null,
  };
}

function num(raw: unknown, fallback: number): number {
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback;
}

/** A grievance read back from a snapshot: the past is not invented, bad records are dropped. */
export function normalizeConflict(raw: unknown): Conflict | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || typeof r.a !== 'string' || typeof r.b !== 'string') return null;
  if (typeof r.since !== 'number' || !Number.isFinite(r.since)) return null;
  const resolvedRaw = r.resolved as Record<string, unknown> | null | undefined;
  let resolved: ConflictEnd | null = null;
  if (resolvedRaw && typeof resolvedRaw === 'object'
    && (resolvedRaw.kind === 'quiet' || resolvedRaw.kind === 'exhausted' || resolvedRaw.kind === 'yielded')) {
    resolved = {
      kind: resolvedRaw.kind,
      at: num(resolvedRaw.at, r.since),
      by: typeof resolvedRaw.by === 'string' ? resolvedRaw.by : null,
    };
  }
  const involved = Array.isArray(r.involved)
    ? r.involved.filter((id): id is string => typeof id === 'string')
    : [];
  return {
    id: r.id,
    a: r.a,
    b: r.b,
    claimA: typeof r.claimA === 'string' ? r.claimA : '',
    claimB: typeof r.claimB === 'string' ? r.claimB : '',
    peopleA: typeof r.peopleA === 'string' ? r.peopleA : null,
    peopleB: typeof r.peopleB === 'string' ? r.peopleB : null,
    since: r.since,
    until: typeof r.until === 'number' && Number.isFinite(r.until) ? r.until : null,
    x: num(r.x, 0),
    y: num(r.y, 0),
    tiles: num(r.tiles, 0),
    regardedAt: num(r.regardedAt, r.since),
    sentAt: num(r.sentAt, r.since),
    lastPressAt: num(r.lastPressAt, r.since),
    pressesA: num(r.pressesA, 0),
    pressesB: num(r.pressesB, 0),
    lossA: num(r.lossA, 0),
    lossB: num(r.lossB, 0),
    involved,
    resolved,
  };
}
