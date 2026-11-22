import { useEffect, useRef } from 'react';
import type { WorldEngine } from '../render/world';
import { createFrameGate } from '../render/framerate';
import { placeBubbles, type BubbleBox } from './talkBubbles';

/**
 * The speech bubbles: what a body answered, drawn over its head.
 *
 * It is a DOM layer and not a sprite on purpose. The map is scaled by the zoom
 * inside the WebGL stage, so a `Text` inside the world would be a bitmap blown
 * up 2× at the follow zoom and unreadable; the interface's own typeface, at the
 * interface's own size, stays crisp at every zoom and costs one composited layer
 * instead of a texture per line.
 *
 * The layer owns its own animation frame and writes `left`/`top` straight onto
 * the nodes: a bubble follows a walking body at the frame rate of the screen,
 * without re-rendering the application once.
 */

export interface Bubble {
  /** Unique per line, so two answers from the same body never share a node. */
  key: string;
  bodyId: string;
  text: string;
  /** Real time, not simulated: a bubble is an interface thing. */
  until: number;
  via: 'network' | 'fallback';
  /**
   * Whose words these are. `chat` is an answer to the player — the one
   * conversation this screen is part of — and `talk` is an exchange between two
   * inhabitants that the viewer happens to be standing close enough to hear. They
   * are drawn differently on purpose: the player's own conversation is the
   * brightest thing in the world, and the world's own talk is quieter.
   */
  kind?: 'chat' | 'talk';
}

export function SpeechLayer({
  bubbles, engine, onExpire, onPick, nameOf,
}: {
  bubbles: Bubble[];
  engine: WorldEngine | null;
  onExpire: (key: string) => void;
  onPick: (bodyId: string) => void;
  /**
   * Whose mouth this is, read from the live band rather than copied into the
   * bubble: a name is not a caption of a sentence, it is a fact about a body,
   * and if the body is not in the band (or has no name yet) the bubble simply
   * has no heading instead of inventing one.
   */
  nameOf?: (bodyId: string) => string | null;
}) {
  const nodes = useRef(new Map<string, HTMLDivElement>());

  useEffect(() => {
    let frame = 0;
    // A bubble is pinned to a head, and the head moves with the map: the layer
    // writes at the player's frame rate, the same one the camera runs on. A line
    // therefore leaves the screen at most one frame (a 33rd of a second at the
    // default) after its moment, which is a fade and not a lost word.
    const gate = createFrameGate();
    const step = (): void => {
      frame = requestAnimationFrame(step);
      if (!gate.due()) return;
      const now = Date.now();
      // Where each bubble *wants* to be, measured from the live nodes: the width
      // of a line is a fact of the typeface, not something the layer can know.
      const boxes: Array<BubbleBox & { node: HTMLDivElement }> = [];
      for (let at = 0; at < bubbles.length; at++) {
        const bubble = bubbles[at];
        const node = nodes.current.get(bubble.key);
        if (!node) continue;
        if (now > bubble.until) {
          onExpire(bubble.key);
          continue;
        }
        const point = engine?.bodyScreenPoint(bubble.bodyId) ?? null;
        // A body that walked off the stream has no place on screen: its bubble
        // waits, invisible, instead of being pinned to a stale coordinate.
        node.style.visibility = point && point.visible ? 'visible' : 'hidden';
        if (!point) continue;
        boxes.push({
          key: bubble.key,
          node,
          left: point.x,
          top: point.y - point.headPx - 10,
          w: node.offsetWidth,
          h: node.offsetHeight,
          at,
        });
      }
      // Where each bubble can be: the placement is a pure function (and tested as
      // one), because the anchors are not independent — two inhabitants talking
      // stand a tile or two apart and their two lines want the same screen.
      const byKey = new Map(boxes.map((box) => [box.key, box.node]));
      for (const spot of placeBubbles(boxes, { w: window.innerWidth, h: window.innerHeight })) {
        const node = byKey.get(spot.key);
        if (!node) continue;
        node.style.left = `${Math.round(spot.left)}px`;
        node.style.top = `${Math.round(spot.top)}px`;
        // A bubble that had to leave its head loses its tail: a tail aimed at
        // nothing is worse than no tail at all.
        node.dataset.lift = spot.moved ? '1' : '0';
      }
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [bubbles, engine, onExpire]);

  return (
    <div className="speech-layer" aria-live="polite" aria-atomic="false">
      {bubbles.map((bubble) => {
        const who = nameOf?.(bubble.bodyId) ?? null;
        return (
          <div
            key={bubble.key}
            ref={(node) => {
              if (node) nodes.current.set(bubble.key, node);
              else nodes.current.delete(bubble.key);
            }}
            className={`speech-bubble via-${bubble.via} kind-${bubble.kind ?? 'chat'}`}
            role="status"
            title={who ? `${who}: ${bubble.text}` : bubble.text}
            onClick={() => onPick(bubble.bodyId)}
          >
            {who ? <span className="speech-who">{who}</span> : null}
            {bubble.text}
          </div>
        );
      })}
    </div>
  );
}
