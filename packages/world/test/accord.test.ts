import { describe, expect, it } from 'vitest';
import {
  ACCORD, WORLD, accordDue, accordId, accordQuestion, accordRetryMinutes, brokenAccordsOn, latestAccordBetween,
  latestAccordOnWrongs, newAccord, newPeopleConflict, normalizeAccord, openAccordBetween, openAccords,
  parseAccordAnswer, resolveAccord, wrongsLaidDown, type Accord, type AccordReading, type PeopleConflict,
} from '../src/index';

/**
 * The accord between two peoples (S6, issue #27).
 *
 * What these tests pin:
 *
 * 1. a record is one pair of peoples in canonical order: its id is what it is,
 *    either orientation finds it, and the bodies that spoke for each people
 *    swap with the order;
 * 2. a record closes once — kept by time, broken by a take, ended with one
 *    people gone — and the reflex threshold reads only the measured minutes
 *    and kcal of the wrongs, from documented parameters;
 * 3. the question shows only measured readings, its answer must be a boolean
 *    (schema refusal otherwise), and a record round-trips through a snapshot
 *    with bad records dropped and no past invented.
 */

const T0 = 10_000;

function opened(peopleA = 'p:a', peopleB = 'p:b', tick = T0): Accord {
  return newAccord(peopleA, peopleB, tick, { wrongs: 'pc:p:a>p:b:9000', by: 'b:a1', with: 'b:b1' });
}

describe('the accord between two peoples', () => {
  it('is identified by the two peoples in canonical order and the minute it opened', () => {
    expect(accordId('p:b', 'p:a', 12.4)).toBe('ac:p:a>p:b:12');
    expect(accordId('p:a', 'p:b', 12.4)).toBe(accordId('p:b', 'p:a', 12.4));
    const record = opened('p:b', 'p:a');
    expect(record.a).toBe('p:a');
    expect(record.b).toBe('p:b');
    expect(record.id).toBe(accordId('p:a', 'p:b', T0));
    expect(record.since).toBe(T0);
    expect(record.until).toBeNull();
    expect(record.resolved).toBeNull();
    expect(record.term).toBe('ground');
    expect(record.wrongs).toBe('pc:p:a>p:b:9000');
  });

  it('swaps the bodies that spoke with the sides when the pair is handed the other way round', () => {
    const asGiven = newAccord('p:a', 'p:b', T0, { by: 'b:a1', with: 'b:b1' });
    expect(asGiven.by).toBe('b:a1');
    expect(asGiven.with).toBe('b:b1');
    const reversed = newAccord('p:b', 'p:a', T0, { by: 'b:b1', with: 'b:a1' });
    expect(reversed.a).toBe('p:a');
    expect(reversed.b).toBe('p:b');
    // `by` always speaks for `a` and `with` for `b`, whatever order the caller used.
    expect(reversed.by).toBe('b:a1');
    expect(reversed.with).toBe('b:b1');
    expect(reversed.id).toBe(asGiven.id);
  });

  it('is found open between its two peoples in either order, and latest is the most recent', () => {
    const first = opened('p:a', 'p:b', T0);
    const records = [first];
    expect(openAccordBetween(records, 'p:a', 'p:b')).toBe(first);
    expect(openAccordBetween(records, 'p:b', 'p:a')).toBe(first);
    expect(openAccordBetween(records, 'p:a', 'p:c')).toBeNull();
    expect(openAccords(records)).toEqual([first]);
    expect(latestAccordBetween(records, 'p:b', 'p:a')).toBe(first);
    resolveAccord(first, 'kept', T0 + 100);
    expect(openAccordBetween(records, 'p:a', 'p:b')).toBeNull();
    expect(openAccords(records)).toEqual([]);
    expect(latestAccordBetween(records, 'p:a', 'p:b')).toBe(first);
    const second = opened('p:b', 'p:a', T0 + 5000);
    records.push(second);
    expect(latestAccordBetween(records, 'p:a', 'p:b')).toBe(second);
  });

  it('reads the accords of a record and of the records it carries on', () => {
    const wrong = newPeopleConflict('p:b', 'p:z', 'cf:2', 'camp:b', 'camp:z', T0 + 500);
    wrong.succeeds = 'pc:p:a>p:b:9000';
    const records: Accord[] = [];
    // An accord between the old pair over the record the new one carries on.
    const first = newAccord('p:a', 'p:b', T0, { wrongs: 'pc:p:a>p:b:9000' });
    records.push(first);
    resolveAccord(first, 'broken', T0 + 400, 'b:2', 100);
    expect(latestAccordOnWrongs(records, wrong, [wrong.id, 'pc:p:a>p:b:9000'])).toBe(first);
    expect(latestAccordOnWrongs(records, wrong, [wrong.id])).toBeNull();
    // A later accord made between the new pair is the latest one.
    const second = newAccord('p:b', 'p:z', T0 + 600, { wrongs: wrong.id });
    records.push(second);
    expect(latestAccordOnWrongs(records, wrong, [wrong.id, 'pc:p:a>p:b:9000'])).toBe(second);
    // An unrelated pair's accord bears on nothing here.
    const other = newAccord('p:q', 'p:r', T0 + 700, { wrongs: 'pc:q>r:1' });
    records.push(other);
    expect(latestAccordOnWrongs(records, wrong, [wrong.id, 'pc:p:a>p:b:9000'])).toBe(second);
    expect(latestAccordOnWrongs([other], wrong, [wrong.id])).toBeNull();
  });

  it('holds the wrongs laid down only while the latest accord was kept and no take came since', () => {
    const wrong = newPeopleConflict('p:a', 'p:b', 'cf:1', 'camp:a', 'camp:b', T0);
    const lineage = [wrong.id];
    const kept = newAccord('p:a', 'p:b', T0, { wrongs: wrong.id });
    resolveAccord(kept, 'kept', T0 + ACCORD.LIFE_MINUTES);
    expect(wrongsLaidDown([kept], wrong, lineage)).toBe(true);
    // A take after the accord closed makes the wrongs alive again.
    wrong.lastWrongAt = kept.until! + 1;
    expect(wrongsLaidDown([kept], wrong, lineage)).toBe(false);
    // An open accord has not laid anything down yet; a broken one neither.
    const open = newAccord('p:a', 'p:b', T0 + 100, { wrongs: wrong.id });
    expect(wrongsLaidDown([kept, open], wrong, lineage)).toBe(false);
    resolveAccord(open, 'broken', T0 + 200, 'b:1', 50);
    expect(wrongsLaidDown([kept, open], wrong, lineage)).toBe(false);
    expect(wrongsLaidDown([], wrong, lineage)).toBe(false);
  });

  it('counts the accords over the same wrongs that were laid down and broken since the last kept one, and doubles the wait', () => {
    const wrong = newPeopleConflict('p:a', 'p:b', 'cf:1', 'camp:a', 'camp:b', T0);
    const lineage = [wrong.id];
    // Never broken: no broken accord on these wrongs, and the base wait.
    expect(brokenAccordsOn([], wrong, lineage)).toBe(0);
    expect(accordRetryMinutes(0)).toBe(ACCORD.RETRY_MINUTES);
    expect(accordRetryMinutes(1)).toBe(ACCORD.RETRY_MINUTES);

    const first = newAccord('p:a', 'p:b', T0, { wrongs: wrong.id });
    const second = newAccord('p:a', 'p:b', T0 + 10_000, { wrongs: wrong.id });
    const third = newAccord('p:a', 'p:b', T0 + 30_000, { wrongs: wrong.id });
    // An accord between other peoples bears on nothing here.
    const unrelated = newAccord('p:q', 'p:r', T0 + 20_000, { wrongs: 'pc:q>r:1' });
    resolveAccord(first, 'broken', T0 + 100, 'b:1', 50);
    resolveAccord(second, 'broken', T0 + 10_100, 'b:2', 60);
    expect(brokenAccordsOn([first, second, unrelated], wrong, lineage)).toBe(2);
    expect(accordRetryMinutes(2)).toBe(ACCORD.RETRY_MINUTES * 2);
    resolveAccord(third, 'broken', T0 + 30_100, 'b:3', 70);
    expect(brokenAccordsOn([first, second, third, unrelated], wrong, lineage)).toBe(3);
    expect(accordRetryMinutes(3)).toBe(ACCORD.RETRY_MINUTES * 4);
    expect(accordRetryMinutes(4)).toBe(ACCORD.RETRY_MINUTES * 8);
    // The wait keeps doubling and never passes its documented ceiling.
    expect(accordRetryMinutes(50)).toBe(ACCORD.MAX_RETRY_MINUTES);
    // A kept accord clears the count: the wait returns to its base, and the
    // next broken accord starts the count over.
    const held = newAccord('p:a', 'p:b', T0 + 40_000, { wrongs: wrong.id });
    resolveAccord(held, 'kept', T0 + 40_000 + ACCORD.LIFE_MINUTES);
    expect(brokenAccordsOn([first, second, third, held], wrong, lineage)).toBe(0);
    const after = newAccord('p:a', 'p:b', T0 + 70_000, { wrongs: wrong.id });
    resolveAccord(after, 'broken', T0 + 70_100, 'b:4', 80);
    expect(brokenAccordsOn([first, second, third, held, after], wrong, lineage)).toBe(1);
    expect(accordRetryMinutes(1)).toBe(ACCORD.RETRY_MINUTES);
  });

  it('closes once, keeps why and how much, and refuses a second close', () => {
    const record = opened();
    expect(resolveAccord(record, 'broken', T0 + 30, 'b:b2', 240)).toBe(true);
    expect(record.until).toBe(T0 + 30);
    expect(record.resolved).toEqual({ kind: 'broken', at: T0 + 30, by: 'b:b2', kcal: 240 });
    expect(resolveAccord(record, 'kept', T0 + 60)).toBe(false);
    expect(record.until).toBe(T0 + 30);
    expect(record.resolved?.kind).toBe('broken');
    const kept = opened('p:c', 'p:d', T0);
    resolveAccord(kept, 'kept', T0 + 10, null, Number.NaN);
    expect(kept.resolved).toEqual({ kind: 'kept', at: T0 + 10, by: null, kcal: 0 });
  });

  it('lays the wrongs down by reflex only when both sides have lost enough for long enough', () => {
    const wrong: Pick<PeopleConflict, 'since' | 'lossA' | 'lossB'> = {
      since: T0, lossA: ACCORD.MIN_LOSS_KCAL, lossB: ACCORD.MIN_LOSS_KCAL,
    };
    expect(accordDue(wrong, T0 + ACCORD.MIN_MINUTES - 1)).toBe(false);
    expect(accordDue(wrong, T0 + ACCORD.MIN_MINUTES)).toBe(true);
    expect(accordDue({ ...wrong, lossA: ACCORD.MIN_LOSS_KCAL - 1 }, T0 + ACCORD.MIN_MINUTES)).toBe(false);
    expect(accordDue({ ...wrong, lossB: ACCORD.MIN_LOSS_KCAL - 1 }, T0 + ACCORD.MIN_MINUTES)).toBe(false);
    // One side alone having lost everything is not an accord between two.
    expect(accordDue({ ...wrong, lossB: 0 }, T0 + ACCORD.MIN_MINUTES * 10)).toBe(false);
  });

  it('documents its parameters with meaningfully ordered defaults', () => {
    expect(ACCORD.MIN_MINUTES).toBe(2 * WORLD.MINUTES_PER_DAY);
    expect(ACCORD.MIN_LOSS_KCAL).toBeGreaterThan(0);
    expect(ACCORD.LIFE_MINUTES).toBe(14 * WORLD.MINUTES_PER_DAY);
    expect(ACCORD.LIFE_MINUTES).toBeGreaterThan(ACCORD.MIN_MINUTES);
    expect(ACCORD.RETRY_MINUTES).toBeGreaterThan(0);
    expect(ACCORD.MAX_RETRY_MINUTES).toBe(365 * WORLD.MINUTES_PER_DAY);
    expect(ACCORD.MAX_RETRY_MINUTES).toBeGreaterThan(ACCORD.RETRY_MINUTES);
    expect(ACCORD.CADENCE_MINUTES).toBeGreaterThan(0);
    expect(ACCORD.ANSWER_TOKENS).toBeGreaterThan(0);
  });

  it('round-trips through a snapshot and canonicalises swapped sides with their bodies', () => {
    const record = opened();
    resolveAccord(record, 'broken', T0 + 40, 'b:b9', 120);
    expect(normalizeAccord(JSON.parse(JSON.stringify(record)))).toEqual(record);
    const swapped = normalizeAccord({
      id: 'ac:p:b>p:a:12', a: 'p:b', b: 'p:a', since: T0, until: null, wrongs: 'pc:1',
      by: 'b:for-b', with: 'b:for-a', resolved: null, term: 'ground',
    });
    expect(swapped?.a).toBe('p:a');
    expect(swapped?.b).toBe('p:b');
    expect(swapped?.by).toBe('b:for-a');
    expect(swapped?.with).toBe('b:for-b');
    expect(swapped?.term).toBe('ground');
  });

  it('drops non-records and fills honest defaults', () => {
    expect(normalizeAccord(null)).toBeNull();
    expect(normalizeAccord({})).toBeNull();
    expect(normalizeAccord({ id: 'ac:1', a: 'p:a', b: 'p:a', since: T0 })).toBeNull();
    expect(normalizeAccord({ id: 'ac:1', a: 'p:a', b: 'p:b', since: 'x' })).toBeNull();
    const bare = normalizeAccord({ id: 'ac:p:a>p:b:5', a: 'p:a', b: 'p:b', since: 5 });
    expect(bare).toEqual({
      id: 'ac:p:a>p:b:5', a: 'p:a', b: 'p:b', since: 5, until: null, term: 'ground',
      wrongs: null, by: null, with: null, resolved: null,
    });
    const legacy = normalizeAccord({
      id: 'ac:p:a>p:b:5', a: 'p:a', b: 'p:b', since: 5, until: 50, resolved: { kind: 'kept', at: 50 },
    });
    expect(legacy?.resolved).toEqual({ kind: 'kept', at: 50, by: null, kcal: 0 });
    const unknown = normalizeAccord({
      id: 'ac:p:a>p:b:5', a: 'p:a', b: 'p:b', since: 5, until: 50, resolved: { kind: 'war', at: 50 },
    });
    expect(unknown?.resolved).toBeNull();
  });
});

describe('the question put to the mind', () => {
  const reading: AccordReading = {
    peopleA: 'p:a', peopleB: 'p:b', heldForMinutes: 4300, grievances: 2, places: 3,
    takesA: 10, takesB: 12, lossA: 21_000, lossB: 33_000, involved: 4,
    holdersA: 8, holdersB: 6,
    spokesA: { id: 'b:a1', name: 'Aru', ageYears: 30.2, sex: 'f' },
    spokesB: { id: 'b:b1', name: null, ageYears: 27, sex: 'm' },
  };

  it('shows only measured readings of the wrongs and the two peoples', () => {
    const prompt = accordQuestion({ wrongs: reading, lang: 'en' });
    expect(prompt.system).toContain('{"accord":true');
    const user = JSON.parse(prompt.user) as { the_wrongs: Record<string, unknown>; because_in: string };
    expect(user.because_in).toBe('English');
    expect(user.the_wrongs.between).toEqual(['p:a', 'p:b']);
    expect(user.the_wrongs.open_for_minutes).toBe(4300);
    expect(user.the_wrongs.grievances).toBe(2);
    expect(user.the_wrongs.takes_by_a).toBe(10);
    expect(user.the_wrongs.kcal_lost_by_b).toBe(33_000);
    expect(user.the_wrongs.bodies_involved).toBe(4);
    expect((user.the_wrongs.people_a as { holders: number }).holders).toBe(8);
    const it_ = JSON.parse(accordQuestion({ wrongs: reading, lang: 'it' }).user) as { because_in: string };
    expect(it_.because_in).toBe('italiano');
  });

  it('accepts only a boolean answer and one short reason', () => {
    expect(parseAccordAnswer({ accord: true, because: 'both sides have lost much' }))
      .toEqual({ accord: true, because: 'both sides have lost much', reason: null });
    expect(parseAccordAnswer({ accord: false })).toEqual({ accord: false, because: null, reason: null });
    expect(parseAccordAnswer({ accord: 'yes' })).toEqual({ accord: null, because: null, reason: 'schema' });
    expect(parseAccordAnswer(null)).toEqual({ accord: null, because: null, reason: 'schema' });
    const long = 'x'.repeat(400);
    expect(parseAccordAnswer({ accord: true, because: long }).because).toHaveLength(200);
  });
});
