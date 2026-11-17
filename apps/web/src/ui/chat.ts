import { PLAYER, worldTime } from '@ais/world';
import type { ExchangeView } from '../types';

/**
 * The conversation with one body, as data.
 *
 * The window that draws it (`NpcChat`) is a chat, and a chat is three things
 * that are easy to get wrong and easy to test: **where in the world's own
 * calendar each line sits**, **when a line starts a new group** (a new day, or a
 * pause long enough that the two lines are no longer one breath), and **what the
 * hand is allowed to do to the air around a body** — which is a perturbation of
 * the documented limits, never a number written here.
 *
 * Nothing in this file is content: the day is the world's day, the hour is the
 * world's hour, and the gesture is a fraction of `PLAYER`'s own ceiling.
 */

/** A line's place in the world's calendar, as the window stamps it. */
export interface ChatClock {
  year: number;
  dayOfYear: number;
  hour: number;
  minute: number;
}

/** How long a silence must last before the next line is a new group. */
export const CHAT_GROUP_GAP_MINUTES = 10;

export function chatClock(tick: number): ChatClock {
  const c = worldTime(tick);
  return { year: c.year, dayOfYear: c.dayOfYear, hour: c.hour, minute: c.minute };
}

export type ChatRow =
  | { kind: 'day'; key: string; year: number; dayOfYear: number }
  | { kind: 'turn'; key: string; exchange: ExchangeView; clock: ChatClock; startsGroup: boolean }
  /**
   * A line the hand has already said whose answer has not come back yet.
   *
   * It is in the thread from the instant it is sent, not when the world
   * answers: a composer that keeps the words until the body replies is a
   * composer that looks as if the hand had not spoken at all, and the wait for
   * an answer is exactly when the words matter most. It carries no clock —
   * there is no world minute in it yet, because the server stamps the exchange
   * it will make of it.
   */
  | { kind: 'said'; key: string; said: string };

/**
 * The transcript, flattened with its day separators.
 *
 * A day separator is not decoration: the transcript is loaded from the world's
 * memory and can span weeks of simulated time, so the only way to read it is to
 * know which day each line belongs to. `startsGroup` marks the line that opens a
 * breath — the first of a day, or one that comes after a silence — so the window
 * shows the speaker's name once instead of on every bubble.
 */
export function chatRows(exchanges: readonly ExchangeView[], pending?: string | null): ChatRow[] {
  const rows: ChatRow[] = [];
  let previous: ExchangeView | null = null;
  for (let i = 0; i < exchanges.length; i++) {
    const exchange = exchanges[i];
    const clock = chatClock(exchange.tick);
    const dayBreak = !previous
      || chatClock(previous.tick).dayOfYear !== clock.dayOfYear
      || chatClock(previous.tick).year !== clock.year;
    if (dayBreak) {
      rows.push({
        kind: 'day',
        key: `day-${exchange.tick}-${i}`,
        year: clock.year,
        dayOfYear: clock.dayOfYear,
      });
    }
    rows.push({
      kind: 'turn',
      key: `turn-${exchange.tick}-${i}`,
      exchange,
      clock,
      startsGroup: dayBreak || !previous || exchange.tick - previous.tick >= CHAT_GROUP_GAP_MINUTES,
    });
    previous = exchange;
  }
  // The line that is on its way to the world sits under the last turn, where
  // the eye already is: a day separator of its own would name a day it does not
  // know yet.
  const line = pending?.trim();
  if (line) rows.push({ kind: 'said', key: 'pending-said', said: line });
  return rows;
}

/** The perturbation a hand makes around one body, in `PLAYER`'s own units. */
export interface WarmthRequest {
  field: 'temperature';
  delta: number;
  x: number;
  y: number;
  radiusTiles: number;
  minutes: number;
}

/**
 * A body's air, warmed or cooled by the hand.
 *
 * The gesture is deliberately the smallest the documented limits allow: half the
 * ceiling of the field (6 K), the tightest radius (4 tiles — sixteen metres, the
 * ground a person stands on) and the shortest life (30 simulated minutes). A
 * hand that could do more at a touch would be a hand that rewrites the weather
 * instead of nudging it, and the act is reversible because it is a record with an
 * `until` like every other perturbation.
 */
export function warmthAt(body: { x: number; y: number }, sign: 1 | -1): WarmthRequest {
  return {
    field: 'temperature',
    delta: sign * (PLAYER.FORCE_TEMP_MAX_K / 2),
    x: Math.round(body.x),
    y: Math.round(body.y),
    radiusTiles: PLAYER.FORCE_RADIUS_MIN_TILES,
    minutes: PLAYER.FORCE_MINUTES_MIN,
  };
}

/** The clock as the window prints it: `14:05`, never `14:5`. */
export function clockLabel(clock: ChatClock): string {
  return `${String(clock.hour).padStart(2, '0')}:${String(clock.minute).padStart(2, '0')}`;
}
