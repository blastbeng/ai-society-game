import { describe, expect, it } from 'vitest';
import {
  LEADER, fadeStanding, isLeader, leaderOf, leadsWith, noteFollow, standingOf, type LeadBody,
} from '../src/index';

/**
 * A leader is a body the others follow (S4, `lead.ts`).
 *
 * What is pinned here is the whole mechanism, away from the band: following
 * accrues standing as the set of **distinct people** who took the lead, a person
 * counted once however often they follow, a stale or dead follower dropped, the
 * group following its most-followed living member and nobody else, and only a
 * *placed* answer that differs from the majority standing for the group. There is
 * no name, no rank and no rule anywhere in it.
 */

const T0 = 10_000;

function body(id: string, followers: string[], lastAt = T0, cause: string | null = null): LeadBody {
  return {
    id,
    cause,
    standing: followers.length ? { followers: followers.map((fid) => ({ id: fid, at: lastAt })) } : null,
  };
}

describe('standing is the distinct people who took the lead', () => {
  it('counts each person once, however many times they follow', () => {
    const one = noteFollow(null, ['a'], T0);
    expect(one.followers).toEqual([{ id: 'a', at: T0 }]);
    const again = noteFollow(one, ['a', 'a', 'a'], T0 + 30);
    expect(again.followers).toEqual([{ id: 'a', at: T0 + 30 }]);
    expect(standingOf({ id: 'l', standing: again }, T0 + 31)).toBe(1);
  });

  it('counts two people as two, and reports how many follow now', () => {
    expect(noteFollow(null, ['b', 'a'], T0).followers).toEqual([
      { id: 'a', at: T0 },
      { id: 'b', at: T0 },
    ]);
    expect(standingOf({ id: 'l', standing: noteFollow(null, ['a', 'b', 'c'], T0) }, T0)).toBe(3);
  });

  it('is kept in one order, so two runs that saw the same hands agree', () => {
    const at = noteFollow(null, ['z', 'm', 'a'], T0);
    const same = noteFollow(null, ['a', 'z', 'm'], T0);
    expect(JSON.stringify(at)).toBe(JSON.stringify(same));
    expect(at.followers.map((f) => f.id)).toEqual(['a', 'm', 'z']);
  });

  it('does not carry a follower that has already gone stale', () => {
    const stale = { followers: [{ id: 'old', at: T0 }] };
    const renewed = noteFollow(stale, ['new'], T0 + LEADER.FORGET_MINUTES + 1);
    expect(renewed.followers).toEqual([{ id: 'new', at: T0 + LEADER.FORGET_MINUTES + 1 }]);
    expect(standingOf({ id: 'l', standing: renewed }, T0 + LEADER.FORGET_MINUTES + 2)).toBe(1);
  });

  it('ignores a hand that is not a person', () => {
    const nobody = noteFollow(null, [''], T0);
    expect(nobody.followers).toEqual([]);
    expect(standingOf({ id: 'l', standing: nobody }, T0)).toBe(0);
  });

  it('fades each follower on its own clock, and is kept while somebody renews it', () => {
    // `b` fell in ten minutes after `a`: a month later `a` is gone and `b` is not.
    const later = { followers: [{ id: 'a', at: T0 }, { id: 'b', at: T0 + 10 }] };
    expect(standingOf({ id: 'l', standing: later }, T0 + 20)).toBe(2);
    expect(standingOf({ id: 'l', standing: later }, T0 + LEADER.FORGET_MINUTES + 1)).toBe(1);
    expect(standingOf({ id: 'l', standing: later }, T0 + LEADER.FORGET_MINUTES + 11)).toBe(0);
    expect(fadeStanding(later, T0 + 20)).toEqual(later);
    expect(fadeStanding(later, T0 + LEADER.FORGET_MINUTES + 11)).toBeNull();
    expect(fadeStanding(null, T0)).toBeNull();
  });

  it('drops a follower that is no longer alive', () => {
    const standing = noteFollow(null, ['a', 'b'], T0);
    const onlyA = fadeStanding(standing, T0 + 1, new Set(['a', 'l']));
    expect(onlyA).toEqual({ followers: [{ id: 'a', at: T0 }] });
    expect(fadeStanding(standing, T0 + 1, new Set(['l']))).toBeNull();
  });

  it('is a leader only past the threshold of people', () => {
    expect(isLeader(body('a', Array.from({ length: LEADER.MIN_FOLLOWS - 1 }, (_, i) => `f${i}`)), T0)).toBe(false);
    expect(isLeader(body('a', Array.from({ length: LEADER.MIN_FOLLOWS }, (_, i) => `f${i}`)), T0)).toBe(true);
    expect(isLeader(body('a', Array.from({ length: LEADER.MIN_FOLLOWS }, (_, i) => `f${i}`), T0 - LEADER.FORGET_MINUTES - 1), T0)).toBe(false);
  });
});

describe('a group follows the one it has been following', () => {
  it('has no leader when nobody is followed enough', () => {
    expect(leaderOf([body('a', ['x']), body('b', ['x', 'y']), body('c', [])], T0)).toBeNull();
  });

  it('picks the living member with the most distinct followers that still count', () => {
    const leader = leaderOf([body('a', ['1', '2', '3']), body('b', ['1', '2', '3', '4', '5', '6', '7']), body('c', ['1', '2', '3', '4', '5'])], T0);
    expect(leader?.id).toBe('b');
  });

  it('settles a tie by the band order, never by chance', () => {
    const members = [body('a', ['1', '2', '3']), body('b', ['1', '2', '3']), body('c', ['1', '2', '3'])];
    expect(leaderOf(members, T0)?.id).toBe('a');
    expect(leaderOf([...members].reverse(), T0)?.id).toBe('c');
  });

  it('never follows a body that is dead or has faded', () => {
    expect(leaderOf([body('dead', Array.from({ length: 20 }, (_, i) => `f${i}`), T0, 'age'), body('a', ['1', '2', '3'])], T0)?.id).toBe('a');
    expect(leaderOf([body('old', Array.from({ length: 20 }, (_, i) => `f${i}`), T0 - LEADER.FORGET_MINUTES - 1)], T0)).toBeNull();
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
