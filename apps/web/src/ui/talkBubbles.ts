import { TALK } from '@ais/world';

/**
 * Which words of a conversation this screen is allowed to draw, and when.
 *
 * Two rules, and both are about honesty rather than about taste:
 *
 * - **distance.** An exchange is heard only inside `TALK.READ_TILES` of where it
 *   happens. A player standing across a valley does not hear two people talking,
 *   so the map shows no words at all — only the badge over the heads, which is
 *   the difference between a rumour and a fact.
 * - **time.** The lines are released one after the other, never as a block: two
 *   people answering each other take a breath, and a transcript appearing at once
 *   is not a conversation. A line that arrives for a body whose earlier line is
 *   still up *replaces* it — a body has one mouth, and the bubble layer draws one
 *   bubble per body.
 *
 * This is a pure function of the record and of where the camera is, which is what
 * makes it testable at all: it decides nothing about the world and it writes
 * nothing into it. `seen` is the caller's memory of what has already been said
 * out loud, so the same exchange arriving again with the next tick (the live
 * conversations travel with the tick) is not said twice.
 */

export interface TalkLineView {
  who: 'a' | 'b';
  text: string;
}

/** A conversation as the wire carries it: the state's `Talk`, without the parts the screen does not read. */
export interface TalkViewLike {
  id: string;
  a: string;
  b: string;
  x: number;
  y: number;
  lines?: TalkLineView[];
  via?: string;
}

export interface PlannedLine {
  /** The body that says it: the bubble is anchored over this head. */
  bodyId: string;
  text: string;
  /** Real time to wait before it is drawn, in milliseconds: the turn-taking. */
  delayMs: number;
}

export function planTalkBubbles(
  talk: TalkViewLike,
  camera: { x: number; y: number } | null,
  seen: Set<string>,
  gapMs: number,
  reachTiles: number = TALK.READ_TILES,
): PlannedLine[] {
  const lines = talk.lines ?? [];
  if (!lines.length) return [];
  // Already said out loud: the words are not repeated on every tick the hold
  // survives, and not by a second message for the same exchange.
  if (seen.has(talk.id)) return [];
  if (!camera) return [];
  // Out of earshot: the exchange stays unseen on purpose, so that a player who
  // walks toward it while it still holds does hear it.
  if (Math.hypot(talk.x - camera.x, talk.y - camera.y) > reachTiles) return [];
  seen.add(talk.id);
  const out: PlannedLine[] = [];
  lines.forEach((line, i) => {
    const text = String(line.text ?? '');
    if (!text) return;
    out.push({
      bodyId: line.who === 'b' ? talk.b : talk.a,
      text,
      delayMs: i * gapMs,
    });
  });
  return out;
}
