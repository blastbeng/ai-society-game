import { describe, expect, it } from 'vitest';
import { PLAYER, WORLD, worldTime } from '@ais/world';
import { CHAT_GROUP_GAP_MINUTES, chatClock, chatRows, clockLabel, warmthAt } from '../src/ui/chat';
import type { ExchangeView } from '../src/types';

/**
 * The conversation window, as data.
 *
 * Three things a chat must get right and a test can decide without a browser:
 * **the day a line belongs to** (the transcript spans weeks of simulated time and
 * is loaded from the world's own memory), **when a line opens a new breath**
 * (a new day or a silence, so the speaker's name is printed once and not on
 * every bubble), and **what the hand may do to the air around a body** — which is
 * a fraction of the documented ceiling, never a number invented in the interface.
 */

const line = (tick: number, said = 'hello', answer = 'i hear you'): ExchangeView => ({
  tick, said, answer, via: 'network', model: 'test/model',
});

/** A minute of the world's own clock on which the calendar turns over. */
function midnightAfter(tick: number): number {
  const minuteOfDay = (tick + WORLD.EPOCH_MINUTES) % WORLD.MINUTES_PER_DAY;
  return tick + (WORLD.MINUTES_PER_DAY - minuteOfDay);
}

describe('the conversation window', () => {
  it('stamps a line with the world clock of its own minute', () => {
    const tick = 3 * 60 + 7;
    const clock = chatClock(tick);
    const world = worldTime(tick);
    expect(clock.year).toBe(world.year);
    expect(clock.dayOfYear).toBe(world.dayOfYear);
    expect(clock.hour).toBe(world.hour);
    expect(clock.minute).toBe(world.minute);
    expect(clockLabel(clock)).toMatch(/^\d{2}:\d{2}$/);
  });

  it('pads the hour and the minute the way a chat does', () => {
    expect(clockLabel({ year: 1, dayOfYear: 1, hour: 4, minute: 5 })).toBe('04:05');
    expect(clockLabel({ year: 1, dayOfYear: 1, hour: 23, minute: 59 })).toBe('23:59');
  });

  it('opens a day separator for each day of the world the transcript touches', () => {
    const turn = midnightAfter(600);
    const rows = chatRows([line(600), line(turn + 2), line(turn + 62)]);
    const days = rows.filter((r) => r.kind === 'day');
    expect(days.length).toBe(2);
    expect(rows[0].kind).toBe('day');
    // The second day separator sits between the two lines of the second day.
    const secondDay = rows.findIndex((r, i) => i > 0 && r.kind === 'day');
    expect(secondDay).toBe(2);
  });

  it('prints the speaker once per breath and again after a silence', () => {
    const rows = chatRows([line(100), line(101), line(101 + CHAT_GROUP_GAP_MINUTES), line(101 + CHAT_GROUP_GAP_MINUTES + 1)]);
    const turns = rows.filter((r) => r.kind === 'turn');
    expect(turns.map((r) => (r.kind === 'turn' ? r.startsGroup : false))).toEqual([true, false, true, false]);
  });

  it('carries no row for an empty transcript', () => {
    expect(chatRows([])).toEqual([]);
    expect(chatRows([], null)).toEqual([]);
    expect(chatRows([], '   ')).toEqual([]);
  });

  it('shows a line that has been said before the body has answered', () => {
    // The wait for an answer is the moment the words matter: the composer is
    // empty and the thread already holds the line, under the last turn.
    const rows = chatRows([line(100)], 'where is the river?');
    // day separator, the turn already in the transcript, then the new line.
    expect(rows.map((r) => r.kind)).toEqual(['day', 'turn', 'said']);
    expect(rows[2]).toEqual({ kind: 'said', key: 'pending-said', said: 'where is the river?' });
    // It is not a turn: it has no exchange and no clock until the world stamps it.
    expect(rows.filter((r) => r.kind === 'turn')).toHaveLength(1);
  });

  it('keeps one line only while it waits, and drops it when the answer lands', () => {
    const waiting = chatRows([line(100), line(101)], 'hello again');
    expect(waiting[waiting.length - 1].kind).toBe('said');
    const answered = chatRows([line(100), line(101), line(102, 'hello again', 'i hear you')], null);
    expect(answered.every((r) => r.kind !== 'said')).toBe(true);
    expect(answered[answered.length - 1].kind).toBe('turn');
  });

  it('warms the air with the smallest gesture the documented limits allow', () => {
    const warm = warmthAt({ x: 12.6, y: -4.4 }, 1);
    expect(warm.field).toBe('temperature');
    expect(warm.delta).toBe(PLAYER.FORCE_TEMP_MAX_K / 2);
    expect(warm.delta).toBeGreaterThan(0);
    expect(warm.delta).toBeLessThanOrEqual(PLAYER.FORCE_TEMP_MAX_K);
    expect(warm.radiusTiles).toBe(PLAYER.FORCE_RADIUS_MIN_TILES);
    expect(warm.minutes).toBe(PLAYER.FORCE_MINUTES_MIN);
    expect(warm.x).toBe(13);
    expect(warm.y).toBe(-4);
    expect(warmthAt({ x: 0, y: 0 }, -1).delta).toBe(-PLAYER.FORCE_TEMP_MAX_K / 2);
  });
});
