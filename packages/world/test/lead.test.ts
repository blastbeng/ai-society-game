import { describe, expect, it } from 'vitest';
import {
  LEADER, fadeStanding, isLeader, leaderOf, leadsWith, noteFollow, standingOf, type LeadBody,
} from '../src/index';

/**
 * A leader is a body the others follow (S4, `lead.ts`).
 *
 * What is pinned here is the whole mechanism, away from the band: following
 * accrues standing, a stale standing is not added to, standing fades after the
 * same month a practice does, the group follows its most-followed living member
 * and nobody else, and only a *placed* answer that differs from the majority may
 * stand for the group. There is no name, no rank and no rule anywhere in it.
 */

const T0 = 10_000;

function body(id: string, follows: number, lastAt = T0, cause: string | null = null): LeadBody {
  return { id, cause, standing: follows > 0 ? { follows, lastAt } : null };
}

describe('standing is what being followed leaves behind', () => {
  it('counts the hands that fell in with a body, and remembers when', () => {
    const first = noteFollow(null, 2, T0);
    expect(first).toEqual({ follows: 2, lastAt: T0 });
    const second = noteFollow(first, 3, T0 + 30);
    expect(second).toEqual({ follows: 5, lastAt: T0 + 30 });
  });

  it('does not add to a standing that has already gone stale', () => {
    const stale = { follows: 9, lastAt: T0 };
    const renewed = noteFollow(stale, 1, T0 + LEADER.FORGET_MINUTES + 1);
    expect(renewed.follows).toBe(1);
  });

  it('ignores a negative or fractional count: a hand is a whole hand', () => {
    expect(noteFollow(null, -4, T0).follows).toBe(0);
    expect(noteFollow(null, 2.9, T0).follows).toBe(2);
  });

  it('fades in silence and is kept while it is renewed', () => {
    const fresh = { follows: 4, lastAt: T0 };
    expect(standingOf({ id: 'a', standing: fresh }, T0 + 1)).toBe(4);
    expect(standingOf({ id: 'a', standing: fresh }, T0 + LEADER.FORGET_MINUTES + 1)).toBe(0);
    expect(fadeStanding(fresh, T0 + 1)).toBe(fresh);
    expect(fadeStanding(fresh, T0 + LEADER.FORGET_MINUTES + 1)).toBeNull();
    expect(fadeStanding(null, T0)).toBeNull();
  });

  it('is a leader only past the threshold', () => {
    expect(isLeader(body('a', LEADER.MIN_FOLLOWS - 1), T0)).toBe(false);
    expect(isLeader(body('a', LEADER.MIN_FOLLOWS), T0)).toBe(true);
    expect(isLeader(body('a', LEADER.MIN_FOLLOWS, T0 - LEADER.FORGET_MINUTES - 1), T0)).toBe(false);
  });
});

describe('a group follows the one it has been following', () => {
  it('has no leader when nobody is followed enough', () => {
    expect(leaderOf([body('a', 1), body('b', 2), body('c', 0)], T0)).toBeNull();
  });

  it('picks the living member with the most standing that still counts', () => {
    const leader = leaderOf([body('a', 3), body('b', 7), body('c', 5)], T0);
    expect(leader?.id).toBe('b');
  });

  it('settles a tie by the band order, never by chance', () => {
    const members = [body('a', 4), body('b', 4), body('c', 4)];
    expect(leaderOf(members, T0)?.id).toBe('a');
    expect(leaderOf([...members].reverse(), T0)?.id).toBe('c');
  });

  it('never follows a body that is dead or has faded', () => {
    expect(leaderOf([body('dead', 20, T0, 'age'), body('a', 3)], T0)?.id).toBe('a');
    expect(leaderOf([body('old', 20, T0 - LEADER.FORGET_MINUTES - 1)], T0)).toBeNull();
  });
});

describe('only a placed answer that differs from the majority may lead', () => {
  const majority = { action: 'drink', x: 10, y: 4 };

  it('needs a placed answer: a body standing still leads nowhere', () => {
    expect(leadsWith(majority, { action: 'idle', x: null, y: null })).toBe(false);
    expect(leadsWith(majority, { action: 'drink', x: null, y: 4 })).toBe(false);
  });

  it('leads when the action differs', () => {
    expect(leadsWith(majority, { action: 'forage', x: 10, y: 4 })).toBe(true);
  });

  it('leads when only the place differs — the group goes elsewhere together', () => {
    expect(leadsWith(majority, { action: 'drink', x: 11, y: 4 })).toBe(true);
  });

  it('is not a lead when it is exactly the majority already', () => {
    expect(leadsWith(majority, { action: 'drink', x: 10, y: 4 })).toBe(false);
  });

  it('never replaces a majority that does not exist', () => {
    expect(leadsWith(null, { action: 'drink', x: 10, y: 4 })).toBe(false);
  });
});
