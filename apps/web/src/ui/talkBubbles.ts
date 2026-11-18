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

/** A bubble as the layer has measured it, before anything has been decided. */
export interface BubbleBox {
  key: string;
  /** Where the bubble wants to be: the centre of the head, and its foot above it. */
  left: number;
  top: number;
  w: number;
  h: number;
  /** The order the line was said in, so a stack reads in the order of the words. */
  at: number;
}

/** A bubble where it will be drawn. */
export interface PlacedBubble extends BubbleBox {
  /** It had to leave the head it belongs to: its tail would point at nothing. */
  moved: boolean;
}

/**
 * Where the bubbles of one frame actually go.
 *
 * Two bubbles are not independent, and the case that proves it is the one this
 * feature exists for: two inhabitants talking stand a tile or two apart, so the
 * two lines of their exchange want the same patch of screen and the second one
 * covers the first completely — the conversation reads as a single line, which is
 * the opposite of a conversation. The pass is therefore two steps: where each
 * bubble wants to be, then where it can be.
 *
 * The rules, in order:
 *
 * - **inside the screen.** A bubble is centred on its head and slides in at the
 *   borders instead of half-disappearing.
 * - **the newest keeps the head.** Among bubbles that want the same height, the
 *   last one said stays over its own head and the ones it answers are lifted
 *   above it, so the stack reads top to bottom in the order of the words.
 * - **a whole bubble of room.** The lifted one clears the one below it entirely,
 *   so the gap is visible and the words never touch.
 * - **never off the top.** A bubble with nowhere left to go stays where it is,
 *   half over the one beneath, rather than leaving the viewport.
 *
 * It is a pure function of the measured boxes and the viewport, which is what
 * makes it testable: no DOM, no clock, no engine.
 */
export function placeBubbles(boxes: BubbleBox[], viewport: { w: number; h: number }): PlacedBubble[] {
  const wanted: PlacedBubble[] = boxes.map((box) => {
    const half = box.w / 2;
    const left = Math.min(Math.max(box.left, half + 6), Math.max(half + 6, viewport.w - half - 6));
    return { ...box, left, moved: false };
  });
  // Lowest first, and among equals the newest first (see the rules above).
  wanted.sort((a, b) => (a.top - b.top) || (b.at - a.at));
  const taken: PlacedBubble[] = [];
  for (const box of wanted) {
    let top = box.top;
    for (let guard = 0; guard < 8; guard++) {
      const hit = taken.find((other) => (
        box.left - box.w / 2 < other.left + other.w / 2 + 4
        && box.left + box.w / 2 > other.left - other.w / 2 - 4
        && top - box.h < other.top
        && top > other.top - other.h
      ));
      if (!hit) break;
      top = hit.top - box.h - 6;
      box.moved = true;
    }
    box.top = Math.max(4, top);
    taken.push(box);
  }
  return wanted;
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
