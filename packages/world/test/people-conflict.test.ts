import { describe, expect, it } from 'vitest';
import {
  PRESS, WORLD, carryPeopleConflict, newPeopleConflict, normalizePeopleConflict, notePeoplePress,
  openPeopleConflictBetween, openPeopleConflicts, peopleConflictId, peopleConflictLineage, resolvePeopleConflict,
  type PeopleConflict,
} from '../src/index';

/**
 * The wrongs between two peoples (S6, issue #27).
 *
 * What these tests pin:
 *
 * 1. a record is one open history per unordered pair of peoples: its id is what
 *    it is, its sides are canonical, and either orientation finds it;
 * 2. a take is attributed to the side that made it and charged to the side that
 *    lost the calories, whichever side that is;
 * 3. a record spans grievances and places without duplicating them; a take
 *    inside an already counted grievance moves the numbers but is not news;
 * 4. a record closes once — quiet by time or ended when one people is no more —
 *    and round-trips through a snapshot, bad records dropped and no past invented.
 */

const T0 = 10_000;

function opened(peopleA = 'p:a', peopleB = 'p:b', conflictId = 'cf:1', tick = T0): PeopleConflict {
  const record = newPeopleConflict(peopleA, peopleB, conflictId, 'camp:a', 'camp:b', tick);
  notePeoplePress(record, peopleB, peopleA, 120, conflictId, 'camp:a', 'camp:b', 'b:1', tick);
  return record;
}

describe('the record between two peoples', () => {
  it('is identified by the two peoples in canonical order and the minute it opened', () => {
    expect(peopleConflictId('p:b', 'p:a', 12.4)).toBe('pc:p:a>p:b:12');
    expect(peopleConflictId('p:a', 'p:b', 12.4)).toBe(peopleConflictId('p:b', 'p:a', 12.4));
    const record = opened('p:b', 'p:a');
    expect(record.a).toBe('p:a');
    expect(record.b).toBe('p:b');
    expect(record.id).toBe(peopleConflictId('p:a', 'p:b', T0));
    expect(record.since).toBe(T0);
    expect(record.until).toBeNull();
    expect(record.resolved).toBeNull();
  });

  it('is found open between its two peoples in either order, and closed ones are not', () => {
    const record = opened();
    const records = [record];
    expect(openPeopleConflictBetween(records, 'p:a', 'p:b')).toBe(record);
    expect(openPeopleConflictBetween(records, 'p:b', 'p:a')).toBe(record);
    expect(openPeopleConflictBetween(records, 'p:a', 'p:c')).toBeNull();
    expect(openPeopleConflicts(records)).toEqual([record]);
    resolvePeopleConflict(record, 'quiet', T0 + 10);
    expect(openPeopleConflictBetween(records, 'p:a', 'p:b')).toBeNull();
    expect(openPeopleConflicts(records)).toEqual([]);
  });

  it('attributes a take to the side that made it and charges the calories to the other', () => {
    const record = opened();
    // The opening take was made by b (canonical second side) on a's ground.
    expect(record.pressesB).toBe(1);
    expect(record.pressesA).toBe(0);
    expect(record.lossA).toBe(120);
    expect(record.lossB).toBe(0);
    expect(record.involved).toEqual(['b:1']);
    expect(record.lastWrongAt).toBe(T0);
    // A take the other way round is charged to the other side.
    const added = notePeoplePress(record, 'p:a', 'p:b', 80, 'cf:1', 'camp:b', 'camp:a', 'b:2', T0 + 5);
    expect(added).toBe(false);
    expect(record.pressesA).toBe(1);
    expect(record.lossB).toBe(80);
    expect(record.lastWrongAt).toBe(T0 + 5);
    expect(record.involved).toEqual(['b:1', 'b:2']);
  });

  it('spans grievances and places without counting either twice', () => {
    const record = opened();
    // Same grievance again: numbers move, grievance list does not grow.
    expect(notePeoplePress(record, 'p:b', 'p:a', 50, 'cf:1', 'camp:a', 'camp:b', 'b:1', T0 + 2)).toBe(false);
    expect(record.grievances).toEqual(['cf:1']);
    expect(record.involved).toEqual(['b:1']);
    // A new grievance between the same peoples joins the same record.
    expect(notePeoplePress(record, 'p:b', 'p:a', 70, 'cf:2', 'camp:c', 'camp:d', 'b:3', T0 + 50)).toBe(true);
    expect(record.grievances).toEqual(['cf:1', 'cf:2']);
    expect(record.camps).toEqual(['camp:a', 'camp:b', 'camp:c', 'camp:d']);
    expect(record.pressesB).toBe(3);
    expect(record.lossA).toBe(120 + 50 + 70);
    expect(record.lastWrongAt).toBe(T0 + 50);
    expect(notePeoplePress(record, 'p:b', 'p:a', 10, 'cf:2', 'camp:c', 'camp:d', 'b:3', T0 + 60)).toBe(false);
    expect(record.grievances).toHaveLength(2);
  });

  it('ignores a take that is not between its two sides, not measured, or after closing', () => {
    const record = opened();
    expect(notePeoplePress(record, 'p:a', 'p:a', 10, 'cf:2', '', '', 'b:9', T0)).toBe(false);
    expect(notePeoplePress(record, 'p:c', 'p:a', 10, 'cf:2', '', '', 'b:9', T0)).toBe(false);
    expect(notePeoplePress(record, 'p:b', 'p:a', 0, 'cf:2', '', '', 'b:9', T0)).toBe(false);
    expect(notePeoplePress(record, 'p:b', 'p:a', Number.NaN, 'cf:2', '', '', 'b:9', T0)).toBe(false);
    expect(record.pressesA).toBe(0);
    expect(record.pressesB).toBe(1);
    expect(record.grievances).toEqual(['cf:1']);
    expect(resolvePeopleConflict(record, 'quiet', T0 + 100)).toBe(true);
    expect(record.until).toBe(T0 + 100);
    expect(record.resolved).toEqual({ kind: 'quiet', at: T0 + 100, by: null });
    // Closing twice changes nothing, and a closed record takes no more wrongs.
    expect(resolvePeopleConflict(record, 'ended', T0 + 200, 'p:a')).toBe(false);
    expect(record.until).toBe(T0 + 100);
    expect(record.resolved?.kind).toBe('quiet');
    expect(notePeoplePress(record, 'p:b', 'p:a', 10, 'cf:3', '', '', 'b:9', T0 + 300)).toBe(false);
    expect(record.grievances).toEqual(['cf:1']);
  });

  it('keeps no more wrongs than a year without one, and the parameter is documented', () => {
    expect(PRESS.PEOPLE_QUIET_MINUTES).toBe(WORLD.DAYS_PER_YEAR * WORLD.MINUTES_PER_DAY);
    expect(PRESS.PEOPLE_QUIET_MINUTES).toBeGreaterThan(PRESS.QUIET_MINUTES);
  });
});

describe('the wrongs carried on by the group that keeps the wronged ground', () => {
  it('carries the history to the new people with the sides in canonical order', () => {
    const record = opened('p:a', 'p:b');
    // b took 120 kcal from a; then a took 80 kcal from b.
    notePeoplePress(record, 'p:a', 'p:b', 80, 'cf:2', 'camp:b', 'camp:c', 'b:2', T0 + 30);
    const carried = carryPeopleConflict(record, 'p:a', 'p:z', T0 + 100)!;
    expect(carried).not.toBeNull();
    expect(carried.id).toBe(peopleConflictId('p:z', 'p:b', record.since));
    expect(carried.a).toBe('p:b');
    expect(carried.b).toBe('p:z');
    // The side that stayed (`p:b`) was canonical `b` over; now it is canonical `a`.
    expect(carried.pressesA).toBe(record.pressesB);
    expect(carried.pressesB).toBe(record.pressesA);
    expect(carried.lossA).toBe(record.lossB);
    expect(carried.lossB).toBe(record.lossA);
    expect(carried.since).toBe(record.since);
    expect(carried.until).toBeNull();
    expect(carried.resolved).toBeNull();
    expect(carried.grievances).toEqual(['cf:1', 'cf:2']);
    expect(carried.camps).toEqual(['camp:a', 'camp:b', 'camp:c']);
    expect(carried.involved).toEqual(['b:1', 'b:2']);
    expect(carried.lastWrongAt).toBe(T0 + 100);
    expect(carried.sentAt).toBe(T0 + 100);
    expect(carried.succeeds).toBe(record.id);
    // The arrays are copies: the old record is history and is not mutated.
    carried.grievances.push('cf:9');
    expect(record.grievances).toEqual(['cf:1', 'cf:2']);
  });

  it('keeps the sides when the old people was the larger id', () => {
    const record = opened('p:a', 'p:z');
    const carried = carryPeopleConflict(record, 'p:z', 'p:m', T0 + 100)!;
    expect(carried.a).toBe('p:a');
    expect(carried.b).toBe('p:m');
    expect(carried.pressesA).toBe(record.pressesA);
    expect(carried.pressesB).toBe(record.pressesB);
    expect(carried.lossA).toBe(record.lossA);
    expect(carried.lossB).toBe(record.lossB);
  });

  it('carries nothing for a closed record, an unrelated side or the other side already', () => {
    const record = opened('p:a', 'p:b');
    expect(carryPeopleConflict(record, 'p:a', 'p:a', T0 + 10)).toBeNull();
    expect(carryPeopleConflict(record, 'p:a', 'p:b', T0 + 10)).toBeNull();
    expect(carryPeopleConflict(record, 'p:c', 'p:z', T0 + 10)).toBeNull();
    expect(carryPeopleConflict(record, '', 'p:z', T0 + 10)).toBeNull();
    resolvePeopleConflict(record, 'ended', T0 + 20, 'p:a');
    expect(carryPeopleConflict(record, 'p:a', 'p:z', T0 + 30)).toBeNull();
  });

  it('names the record and every one it carries on, newest first, and stops on a cycle', () => {
    const first = opened('p:a', 'p:b');
    const second = carryPeopleConflict(first, 'p:a', 'p:z', T0 + 100)!;
    const third = carryPeopleConflict(second, 'p:z', 'p:y', T0 + 200)!;
    const records = [first, second, third];
    expect(peopleConflictLineage(records, first)).toEqual([first.id]);
    expect(peopleConflictLineage(records, second)).toEqual([second.id, first.id]);
    expect(peopleConflictLineage(records, third)).toEqual([third.id, second.id, first.id]);
    // A snapshot that named a cycle cannot make the walk run forever.
    const looped = { ...opened('p:a', 'p:b'), succeeds: 'pc:missing' };
    expect(peopleConflictLineage([looped], looped)).toEqual([looped.id, 'pc:missing']);
    const self = { ...opened('p:a', 'p:b') };
    self.succeeds = self.id;
    expect(peopleConflictLineage([self], self)).toEqual([self.id]);
  });
});

describe('a record read back from a snapshot', () => {
  it('round-trips unchanged', () => {
    const record = opened();
    notePeoplePress(record, 'p:a', 'p:b', 40, 'cf:2', 'camp:b', 'camp:c', 'b:2', T0 + 30);
    expect(normalizePeopleConflict(JSON.parse(JSON.stringify(record)))).toEqual(record);
  });

  it('canonicalises swapped sides together with their counts and losses', () => {
    const raw = {
      ...opened(),
      a: 'p:z',
      b: 'p:a',
      pressesA: 3,
      pressesB: 1,
      lossA: 300,
      lossB: 50,
      resolved: { kind: 'ended', at: T0 + 20, by: 'p:z' },
      until: T0 + 20,
    };
    const fixed = normalizePeopleConflict(raw)!;
    expect(fixed.a).toBe('p:a');
    expect(fixed.b).toBe('p:z');
    expect(fixed.pressesA).toBe(1);
    expect(fixed.pressesB).toBe(3);
    expect(fixed.lossA).toBe(50);
    expect(fixed.lossB).toBe(300);
    expect(fixed.resolved).toEqual({ kind: 'ended', at: T0 + 20, by: 'p:z' });
  });

  it('drops what is not a record and fills honest defaults for missing counters', () => {
    expect(normalizePeopleConflict(null)).toBeNull();
    expect(normalizePeopleConflict('nope')).toBeNull();
    expect(normalizePeopleConflict({ id: '', a: 'p:a', b: 'p:b', since: 0 })).toBeNull();
    expect(normalizePeopleConflict({ id: 'pc', a: 'p:a', b: 'p:a', since: 0 })).toBeNull();
    expect(normalizePeopleConflict({ id: 'pc', a: 'p:a', b: 'p:b', since: Number.NaN })).toBeNull();
    const bare = normalizePeopleConflict({ id: 'pc:1', a: 'p:a', b: 'p:b', since: 5 })!;
    expect(bare.until).toBeNull();
    expect(bare.grievances).toEqual([]);
    expect(bare.camps).toEqual([]);
    expect(bare.pressesA).toBe(0);
    expect(bare.pressesB).toBe(0);
    expect(bare.lossA).toBe(0);
    expect(bare.lossB).toBe(0);
    expect(bare.lastWrongAt).toBe(5);
    expect(bare.sentAt).toBe(5);
    expect(bare.succeeds).toBeNull();
    expect(bare.involved).toEqual([]);
    expect(bare.resolved).toBeNull();
    // A resolution with an unknown kind is not a resolution.
    const bad = normalizePeopleConflict({
      id: 'pc:2', a: 'p:a', b: 'p:b', since: 5, resolved: { kind: 'unknown', at: 9 },
    })!;
    expect(bad.resolved).toBeNull();
  });
});
