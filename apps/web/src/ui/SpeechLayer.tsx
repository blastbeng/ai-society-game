import { useEffect, useRef } from 'react';
import type { WorldEngine } from '../render/world';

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
  bubbles, engine, onExpire, onPick,
}: {
  bubbles: Bubble[];
  engine: WorldEngine | null;
  onExpire: (key: string) => void;
  onPick: (bodyId: string) => void;
}) {
  const nodes = useRef(new Map<string, HTMLDivElement>());

  useEffect(() => {
    let frame = 0;
    const step = (): void => {
      const now = Date.now();
      for (const bubble of bubbles) {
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
        if (point) {
          // The bubble is centred on the head and must not be cut by the edge of
          // the screen: near a border it slides in instead of half-disappearing.
          const half = node.offsetWidth / 2;
          const left = Math.min(Math.max(point.x, half + 6), window.innerWidth - half - 6);
          node.style.left = `${Math.round(left)}px`;
          node.style.top = `${Math.round(point.y - point.headPx - 10)}px`;
        }
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [bubbles, engine, onExpire]);

  return (
    <div className="speech-layer" aria-live="polite" aria-atomic="false">
      {bubbles.map((bubble) => (
        <div
          key={bubble.key}
          ref={(node) => {
            if (node) nodes.current.set(bubble.key, node);
            else nodes.current.delete(bubble.key);
          }}
          className={`speech-bubble via-${bubble.via} kind-${bubble.kind ?? 'chat'}`}
          role="status"
          title={bubble.text}
          onClick={() => onPick(bubble.bodyId)}
        >
          {bubble.text}
        </div>
      ))}
    </div>
  );
}
