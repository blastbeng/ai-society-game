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
 * body they followed acquires **standing**: the set of *distinct people* who have
 * taken its lead, forgotten when nobody renews it. A body whose standing passes
 * `LEADER.MIN_FOLLOWS` is *presumed* when its group convenes next: the group
 * adopts that body's own answer — the place it was going to walk to anyway —
 * instead of the majority of everyone's. That is a **form of decision the world
 * grows**, born from who is actually followed, not a chief, a rank or a vote:
 * nothing is named, nothing is written down, and a body whose lead nobody takes
 * for a month is nobody's any more.
 *
 * Three limits, all physical:
 * - **followers** (`LEADER.MIN_FOLLOWS`): one person falling in is a coincidence;
 *   three *distinct* people taking the same body as a lead is the band's own
 *   answer. A follower is counted once however often it follows — the measure is
 *   **how many people**, not how many times (session 112: a tally of events made
 *   nearly everybody a leader, and a leader everybody has is nobody).
 * - **silence** (`LEADER.FORGET_DAYS`): a follower counts for a month after the
 *   last time it fell in; standing is a property of what is being done now, never
 *   a title. A body nobody has followed for a month has none.
 * - **reach** (`carry.ts`'s own hand): standing is only ever acquired where an
 *   order could actually travel; a body alone in the hills is nobody's lead
 *   because nobody saw it go.
 *
 * Nothing here imports the body layer (the body layer imports this): the types
 * are structural, exactly as `carry.ts` reads a body.
 */

import { LEADER } from './params';

/** One person who has fallen in with a body's lead, and when it last did. */
export interface Follower {
  /** The distinct body that took the lead. */
  id: string;
  /** The simulated minute of the last time it did. */
  at: number;
}

/**
 * The standing a body has earned by being followed: one entry per distinct
 * person that took its lead recently. Kept sorted by id so that the same band in
 * the same state hashes to the same value on every machine and every replay.
 */
export interface Standing {
  followers: Follower[];
}

/** The part of a body this module reads. Structural, so the body layer can
 *  import it without this file importing the body layer back. */
export interface LeadBody {
  id: string;
  cause?: string | null;
  standing?: Standing | null;
}

/** Whether a follower still counts at `tick`: it fell in within the window. */
function fresh(follower: Follower, tick: number): boolean {
  return Number.isFinite(follower.at) && tick - follower.at <= LEADER.FORGET_MINUTES;
}

/** The standing that still counts at `tick`: the distinct people still inside
 *  the window, or 0 once nobody is. */
export function standingOf(body: LeadBody, tick: number): number {
  const s = body.standing;
  if (!s || !Array.isArray(s.followers) || s.followers.length === 0) return 0;
  let n = 0;
  for (const f of s.followers) if (fresh(f, tick)) n++;
  return n;
}

/** Whether this body is followed often enough to be presumed by a group. */
export function isLeader(body: LeadBody, tick: number): boolean {
  return standingOf(body, tick) >= LEADER.MIN_FOLLOWS;
}

/**
 * The standing after these bodies fell in with one body's lead at `tick`.
 *
 * A person is counted **once**: the same follower renews its own entry instead
 * of adding another, because the question the world asks is *how many people
 * follow this body now*, not how many times they did. A stale follower is not
 * carried over — the window is what counts — and the result is sorted by id so
 * two runs that saw the same hands agree on the same record. The caller writes
 * the returned record back onto the body; nothing about a crowd is stored
 * anywhere but on the body that led.
 */
export function noteFollow(
  standing: Standing | null | undefined,
  joiners: readonly string[],
  tick: number,
): Standing {
  const kept = new Map<string, Follower>();
  if (standing && Array.isArray(standing.followers)) {
    for (const f of standing.followers) {
      if (!f || typeof f.id !== 'string' || !fresh(f, tick)) continue;
      kept.set(f.id, f);
    }
  }
  for (const id of joiners) {
    if (typeof id !== 'string' || id.length === 0) continue;
    kept.set(id, { id, at: tick });
  }
  const followers = [...kept.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { followers };
}

/**
 * Forget followers nobody has renewed, and any follower that is no longer alive
 * (`alive`, when the caller knows the band). `null` when there is nothing left.
 */
export function fadeStanding(
  standing: Standing | null | undefined,
  tick: number,
  alive?: ReadonlySet<string>,
): Standing | null {
  if (!standing || !Array.isArray(standing.followers)) return null;
  const followers = standing.followers.filter(
    (f) => f && typeof f.id === 'string' && fresh(f, tick) && (!alive || alive.has(f.id)),
  );
  if (followers.length === standing.followers.length) return standing;
  if (followers.length === 0) return null;
  return { followers };
}

/**
 * The body a group would follow, if it has one: the living member with the most
 * distinct followers that still count and are at least `MIN_FOLLOWS`, ties
 * settled by the band's own order (the first), so two machines and two replays
 * agree on who spoke for the group.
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
