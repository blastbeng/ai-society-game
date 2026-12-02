/**
 * A practice (S4): the first thing a group keeps after the decision is over.
 *
 * `collective.ts` answers *who decides together*, `carry.ts` answers *how far a
 * decision reaches*, and both of them are about a decision that has a clock:
 * `COLLECTIVE.INTENT_MINUTES` after it is taken, the order stops binding and
 * every body is alone again. A band that has to convene every time it is
 * thirsty has no memory of ever having agreed, and nothing it does can outlive
 * the thirty minutes of the agreement — which is what a norm is.
 *
 * This module is the memory, and only the memory. A body that has taken part
 * in the same agreement about the same need, performed with the same verb,
 * `NORM.REPEATS` times, **holds a practice**: when that need fails again it
 * walks to the place the group last went for it, without waiting for anybody to
 * convene. It is the same one thing an agreement is allowed to change — the
 * place of an action the body was about to take anyway — remembered instead of
 * heard.
 *
 * Three limits, all physical and all documented in `params.ts`:
 * - **repetition** (`NORM.REPEATS`): a place visited once is a coincidence; the
 *   same place chosen three times by people who were failing the same way is
 *   the band's own.
 * - **reach** (`NORM.REACH_TILES`): a practice is a place a body still lives
 *   near. A band that has moved on does not send its people back across the
 *   map to the bank of a river they left a season ago.
 * - **forgetting** (`NORM.FORGET_DAYS`): a practice nobody has taken part in
 *   for a month is gone. What is remembered is what keeps being done.
 *
 * Nothing here is named. The record holds a need as the body layer names it
 * (`body.water`) and a verb of the body's own (`drink`); the words a reader sees
 * are composed where they are read, in the reader's language, exactly as the
 * memory of a death is (`apps/web/src/ui/memoryline.ts`). A practice is not a
 * custom, a law, a rite or an institution: it is this body's own memory of
 * where its people went, and it is forgotten by the same clock that forgets
 * everything else.
 */

import type { BodyAction } from './body';
import type { FactKey } from './ontology';
import { NORM } from './params';

/** One place a body has gone to with its own people, often enough to remember. */
export interface Practice {
  /** The failing need it answers, as the body layer names it. */
  need: FactKey;
  /** The primitive verb it is performed with. */
  action: BodyAction;
  /** How many times this body has taken part in the agreement. */
  times: number;
  /** The simulated minute of the first one it remembers. */
  since: number;
  /** The simulated minute of the last one — an agreement or a hand joined. */
  lastAt: number;
  /** Where the group went for it, in tiles: the place the hands remember. */
  x: number;
  y: number;
}

/** What one agreement adds to a body's memory, and whether it made a practice. */
export interface PracticeNote {
  need: FactKey;
  action: BodyAction;
  x: number;
  y: number;
  tick: number;
}

/** A body holds a practice once the same agreement has been taken part in often
 *  enough that the place is *where its people go*, not where they happened to be. */
export function holdsPractice(practice: Practice): boolean {
  return practice.times >= NORM.REPEATS;
}

/**
 * The practice this body holds for a need and a verb, if it holds one.
 *
 * The most recently taken part in wins: a band that has moved its water twice
 * remembers the last place, never the average of two banks. The list is short by
 * construction (one entry per need-and-verb pair, and there are six needs), so a
 * scan is the honest implementation.
 */
export function practiceFor(
  practices: Practice[],
  need: FactKey,
  action: BodyAction,
): Practice | null {
  let best: Practice | null = null;
  for (const practice of practices) {
    if (practice.need !== need || practice.action !== action) continue;
    if (!holdsPractice(practice)) continue;
    if (!best || practice.lastAt > best.lastAt) best = practice;
  }
  return best;
}

/**
 * Note that this body has taken part in an agreement — or has fallen in with one
 * that reached it (`carry.ts`) — about a need, a verb and a place.
 *
 * Returns the new list and whether this note is the one that turned the tally
 * into a practice (a fact the chronicle says once, at the crossing, and never
 * again). The note is placed at the *last* place the group chose: a practice is
 * not a statistic about the band, it is where its people go now.
 */
export function notePractice(
  practices: Practice[],
  note: PracticeNote,
): { practices: Practice[]; born: boolean } {
  const next = practices.slice();
  const i = next.findIndex((p) => p.need === note.need && p.action === note.action);
  if (i < 0) {
    next.push({
      need: note.need,
      action: note.action,
      times: 1,
      since: note.tick,
      lastAt: note.tick,
      x: note.x,
      y: note.y,
    });
    return { practices: next, born: false };
  }
  const was = next[i];
  const times = was.times + 1;
  next[i] = { ...was, times, lastAt: note.tick, x: note.x, y: note.y };
  return { practices: next, born: times === NORM.REPEATS };
}

/**
 * What a body still remembers.
 *
 * A practice not taken part in for `NORM.FORGET_DAYS` is dropped, and the caller
 * is told which ones went: a forgotten practice is a thing the world did, and
 * the chronicle says it (`state: 'forgotten'`). Nothing else is dropped — there
 * is no budget of practices, because the list is one entry per need and verb and
 * the needs and the verbs are the body's own.
 */
export function forgetPractices(practices: Practice[], tick: number): { practices: Practice[]; forgotten: Practice[] } {
  const horizon = NORM.FORGET_DAYS * 1440;
  const kept: Practice[] = [];
  const forgotten: Practice[] = [];
  for (const practice of practices) {
    if (tick - practice.lastAt > horizon) forgotten.push(practice);
    else kept.push(practice);
  }
  if (!forgotten.length) return { practices, forgotten };
  return { practices: kept, forgotten };
}

/**
 * Whether the place a practice names is close enough to walk to for it.
 *
 * It is the practice's own limit and not a search: a body standing twenty tiles
 * from the bank its people use is not held to it, and looks for water where it
 * stands. That is also what keeps a band that has moved from being dragged back
 * to the places of its old life.
 */
export function practiceInReach(practice: Practice, x: number, y: number): boolean {
  return Math.hypot(practice.x - x, practice.y - y) <= NORM.REACH_TILES;
}

/**
 * The practice a body is *keeping right now*: it stands where the practice says
 * its people go, and it is doing the verb the practice is about.
 *
 * This is the social half of a practice (S4). Until now a practice was only a
 * cue — a place to walk to when a need failed. Being there, with the others who
 * hold it, is what turns the memory into something shared: the same two tiles,
 * the same act, the same hour. It is read from position and action alone, so a
 * body cannot be said to keep a practice it did not physically go and do.
 */
export function keepingNow(
  practices: Practice[],
  x: number,
  y: number,
  action: BodyAction,
): Practice | null {
  for (const practice of practices) {
    if (!holdsPractice(practice) || practice.action !== action) continue;
    if (Math.hypot(practice.x - x, practice.y - y) <= NORM.SHARE_TILES) return practice;
  }
  return null;
}

/**
 * The practice two bodies hold in common: the same need, the same verb, and a
 * place within `NORM.SHARE_TILES` of each other.
 *
 * A practice is a place, and two people who go to the same bank for water have
 * the same custom even if one of them learned it a tile off. The place is
 * allowed to drift by the width of a shore; the need and the verb never drift.
 */
export function sharedPractice(a: Practice[], b: Practice[]): Practice | null {
  for (const p of a) {
    if (!holdsPractice(p)) continue;
    for (const q of b) {
      if (!holdsPractice(q)) continue;
      if (p.need !== q.need || p.action !== q.action) continue;
      if (Math.hypot(p.x - q.x, p.y - q.y) <= NORM.SHARE_TILES) return p;
    }
  }
  return null;
}
