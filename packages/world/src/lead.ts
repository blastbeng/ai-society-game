/**
 * A body the others follow (S4).
 *
 * `collective.ts` answers *who decides together*, `carry.ts` answers *how far a
 * decision reaches*, `norm.ts` answers *what a band remembers of a place it has
 * gone to together*. None of them says which of several people a group actually
 * follows when they all had the same thing in mind — the fallback of an
 * agreement with no language is a majority, and a majority is nobody.
 *
 * This module is the other shape a decision can take, and it is **capability,
 * not content**. When people fall in with somebody who is heading somewhere for
 * a need they share (`carry.ts` hands the order to the hands that see it), the
 * body they followed acquires **standing**: a count of the hands that took its
 * lead, forgotten when nobody renews it. A body whose standing passes
 * `LEADER.MIN_FOLLOWS` is *presumed* when its group convenes next: the group
 * adopts that body's own answer — the place it was going to walk to anyway —
 * instead of the majority of everyone's. That is a **form of decision the world
 * grows**, born from who is actually followed, not a chief, a rank or a vote:
 * nothing is named, nothing is written down, and a body whose lead nobody takes
 * for a month is nobody's any more.
 *
 * Three limits, all physical:
 * - **follows** (`LEADER.MIN_FOLLOWS`): one hand falling in is a coincidence;
 *   the same body taken as a lead three times is the band's own answer.
 * - **silence** (`LEADER.FORGET_DAYS`): standing is a property of what is being
 *   done now, not a title. A body nobody has followed for a month has none.
 * - **reach** (`carry.ts`'s own hand): standing is only ever acquired where an
 *   order could actually travel; a body alone in the hills is nobody's lead
 *   because nobody saw it go.
 *
 * Nothing here imports the body layer (the body layer imports this): the types
 * are structural, exactly as `carry.ts` reads a body.
 */

import { LEADER } from './params';

/** The standing a body has earned by being followed, and when it was last so. */
export interface Standing {
  /** How many hands have fallen in with this body's placed orders. */
  follows: number;
  /** The simulated minute of the last one. Standing fades in silence. */
  lastAt: number;
}

/** The part of a body this module reads. Structural, so the body layer can
 *  import it without this file importing the body layer back. */
export interface LeadBody {
  id: string;
  cause?: string | null;
  standing?: Standing | null;
}

/** The standing that still counts at `tick`, or 0 once it has faded. */
export function standingOf(body: LeadBody, tick: number): number {
  const s = body.standing;
  if (!s || s.follows <= 0) return 0;
  if (tick - s.lastAt > LEADER.FORGET_MINUTES) return 0;
  return s.follows;
}

/** Whether this body is followed often enough to be presumed by a group. */
export function isLeader(body: LeadBody, tick: number): boolean {
  return standingOf(body, tick) >= LEADER.MIN_FOLLOWS;
}

/**
 * The standing after `joiners` more hands fell in with this body at `tick`.
 *
 * A stale standing is not added to: a body that lost its following and starts
 * again begins from zero, because what is being counted is the lead it holds
 * now. The caller writes the returned record back onto the body; nothing about
 * a crowd is stored anywhere but on the body that led.
 */
export function noteFollow(standing: Standing | null | undefined, joiners: number, tick: number): Standing {
  const fresh = standing && tick - standing.lastAt <= LEADER.FORGET_MINUTES ? standing.follows : 0;
  return { follows: fresh + Math.max(0, Math.trunc(joiners)), lastAt: tick };
}

/** Forget standing nobody has renewed; `null` when there is nothing left. */
export function fadeStanding(standing: Standing | null | undefined, tick: number): Standing | null {
  if (!standing) return null;
  if (tick - standing.lastAt > LEADER.FORGET_MINUTES) return null;
  return standing;
}

/**
 * The body a group would follow, if it has one: the living member with the most
 * standing that still counts and is at least `MIN_FOLLOWS`, ties settled by the
 * band's own order (the first), so two machines and two replays agree on who
 * spoke for the group.
 */
export function leaderOf<T extends LeadBody>(members: readonly T[], tick: number): T | null {
  let best: T | null = null;
  let bestStanding = 0;
  for (const member of members) {
    if (member.cause) continue;
    const standing = standingOf(member, tick);
    if (standing < LEADER.MIN_FOLLOWS) continue;
    if (!best || standing > bestStanding) {
      best = member;
      bestStanding = standing;
    }
  }
  return best;
}

/**
 * Whether a leader's own answer should replace the group's majority.
 *
 * Only a **placed** answer can lead — a body that would stand still cannot walk
 * a group anywhere — and only one that differs from what the majority was about
 * to do is a decision the world can tell apart from the crowd's. Everything else
 * falls back to the majority unchanged, so a group with no standing in it decides
 * exactly as it did before there were leaders at all.
 */
export function leadsWith(
  majority: { action: string; x: number | null; y: number | null } | null,
  choice: { action: string; x: number | null; y: number | null } | null,
): boolean {
  if (!majority || !choice) return false;
  if (choice.x == null || choice.y == null) return false;
  return choice.action !== majority.action || choice.x !== majority.x || choice.y !== majority.y;
}
