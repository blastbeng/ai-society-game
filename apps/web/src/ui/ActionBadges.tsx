import { useEffect, useMemo, useRef } from 'react';
import type { BodyView, WorldEngine } from '../render/world';
import { createFrameGate } from '../render/framerate';
import { dict, type Lang } from '../i18n';

/**
 * What a body is doing, over its head — the answer the map gives at every zoom.
 *
 * A conversation is only legible while the camera is close (`TALK.READ_TILES`):
 * beyond that distance the world shows no words, because a player standing across
 * a valley does not hear two people talking. What it shows instead is this: a
 * small badge above each body that says, without a single word, that something is
 * happening to it — that it is speaking to somebody, drinking, gathering,
 * sheltering from the wind, asleep, holding its child.
 *
 * Three rules make it honest:
 *
 * - **it is drawn from the state and nothing else.** The badge of a body is
 *   `body.action` and `body.talkWith`, both of which the simulation already has;
 *   the layer never guesses an action from a sprite or a timer.
 * - **it never contradicts the words.** A body whose line is on screen keeps no
 *   badge: two marks for one event is the interface talking over itself.
 * - **it is a rendering budget, never a cap on the world.** At most
 *   `BADGE_BUDGET` badges are drawn at once, nearest the centre of the screen
 *   first, because three hundred foraging people must not cost three hundred DOM
 *   nodes. Every one of those people is still in the world, still on the map and
 *   still in the inhabitants drawer.
 */

const BADGE_BUDGET = 60;

/** Which states announce themselves, in the order a tie is broken. */
const ORDER = ['talk', 'settle', 'build', 'mourn', 'nurse', 'share', 'repay', 'shelter', 'sleep', 'drink', 'forage'] as const;
type Badge = (typeof ORDER)[number];

/**
 * The badge a body wears, or null for the resting states.
 *
 * `idle` and `wander` carry nothing: a person standing or walking is the world's
 * default, and a badge over every one of them would be a screen full of marks
 * saying nothing. A conversation is the exception — the body *is* standing, and
 * the one thing worth saying about it is who it is standing with.
 */
function badgeOf(view: BodyView): Badge | null {
  if (!view.alive || !view.action) return null;
  if (view.talkWith) return 'talk';
  const action = view.action as Badge | 'idle' | 'wander';
  if (
    action === 'mourn' || action === 'drink' || action === 'forage'
    || action === 'sleep' || action === 'shelter' || action === 'nurse'
    || action === 'settle' || action === 'share' || action === 'repay'
    || action === 'build'
  ) {
    // `settle` is a walk with a purpose — a body carrying the band to another
    // ground — and it is worth announcing: it is the only time people move home.
    return action;
  }
  return null;
}

export function ActionBadges({
  bodies, engine, lang, speaking, enabled, onPick,
}: {
  bodies: BodyView[];
  engine: WorldEngine | null;
  lang: Lang;
  /** Bodies whose words are on screen: their badge would be a second mark. */
  speaking: ReadonlySet<string>;
  enabled: boolean;
  onPick: (bodyId: string) => void;
}) {
  const nodes = useRef(new Map<string, HTMLDivElement>());
  const t = dict(lang);

  // What is worth a badge at all. Recomputed when the band changes, not per
  // frame: the position is the frame's business, the *state* is the tick's.
  const rows = useMemo(() => {
    const out: Array<{ id: string; badge: Badge }> = [];
    for (const view of bodies) {
      const badge = badgeOf(view);
      if (!badge) continue;
      if (badge === 'talk' && speaking.has(view.id)) continue;
      out.push({ id: view.id, badge });
    }
    return out;
  }, [bodies, speaking]);

  useEffect(() => {
    if (!enabled || !engine) return;
    let frame = 0;
    // The nodes the last frame kept, so a badge that falls out of the budget or
    // off the screen is hidden without touching the ones that stayed.
    let shown: HTMLDivElement[] = [];
    // The badges are pinned to the camera, so they move as often as the camera
    // does: the map is capped by the player's frame rate, and re-placing a badge
    // against a camera that has not moved is work that shows nothing.
    const gate = createFrameGate();
    const step = (): void => {
      frame = requestAnimationFrame(step);
      if (!gate.due()) return;
      const cx = window.innerWidth / 2;
      const cy = window.innerHeight / 2;
      const near: Array<{ node: HTMLDivElement; d: number }> = [];
      for (const row of rows) {
        const node = nodes.current.get(row.id);
        if (!node) continue;
        node.style.visibility = 'hidden';
        const point = engine.bodyScreenPoint(row.id);
        if (!point || !point.visible) continue;
        near.push({ node, d: (point.x - cx) ** 2 + (point.y - cy) ** 2 });
        // Placed every frame whether or not it wins the budget: the cost is two
        // style writes, and a badge that appears the instant another leaves is
        // better than one that appears a budget later.
        node.style.left = `${Math.round(point.x)}px`;
        node.style.top = `${Math.round(point.y - point.headPx - 6)}px`;
      }
      near.sort((p, q) => p.d - q.d);
      const keep = near.slice(0, BADGE_BUDGET);
      for (const item of keep) item.node.style.visibility = 'visible';
      shown = keep.map((item) => item.node);
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      for (const node of shown) node.style.visibility = 'hidden';
    };
  }, [rows, engine, enabled]);

  if (!enabled) return null;
  return (
    <div className="badge-layer" aria-hidden="true">
      {rows.map((row) => (
        <div
          key={row.id}
          ref={(node) => {
            if (node) nodes.current.set(row.id, node);
            else nodes.current.delete(row.id);
          }}
          className={`action-badge badge-${row.badge}`}
          title={label(t, row.badge)}
          onClick={() => onPick(row.id)}
        >
          <Glyph badge={row.badge} />
        </div>
      ))}
    </div>
  );
}

function label(t: ReturnType<typeof dict>, badge: Badge): string {
  switch (badge) {
    case 'talk': return t.actionTalk;
    case 'settle': return t.actionSettle;
    case 'build': return t.actionBuild;
    case 'mourn': return t.actionMourn;
    case 'share': return t.actionShare;
    case 'repay': return t.actionRepay;
    case 'drink': return t.actionDrink;
    case 'forage': return t.actionForage;
    case 'sleep': return t.actionSleep;
    case 'shelter': return t.actionShelter;
    default: return t.actionNurse;
  }
}

/**
 * The marks themselves: one 16-pixel glyph each, drawn with the interface's own
 * stroke weight so they read at any zoom and never pretend to be sprite art.
 * They are shapes of *what is happening*, not icons of a profession or a thing —
 * a droplet, a hand, a roof, a closed eye, a heart, two lines of speech.
 */
function Glyph({ badge }: { badge: Badge }) {
  const common = {
    width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none',
    stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const,
  };
  switch (badge) {
    case 'talk':
      return (
        <svg {...common}>
          <path d="M4.2 5.4h7.6M4.2 8.4h5.2" />
          <path d="M2.6 11.2c0-4 2.4-7 5.4-7s5.4 3 5.4 7" opacity=".45" />
        </svg>
      );
    case 'settle':
      // A footprint and an arrow leaving it: a walk that means another ground,
      // not a stroll. The shape says "on the way", never "a place I know".
      return (
        <svg {...common}>
          <path d="M4.6 12.6 11.6 5.4" />
          <path d="M8.4 5.4h3.2v3.2" />
          <circle cx="4.2" cy="13" r="1" opacity=".55" />
        </svg>
      );
    case 'mourn':
      // A ground line, a low mound on it and a body standing beside: the shape
      // of what is happening, not a symbol of a rite the world has not invented.
      return (
        <svg {...common}>
          <path d="M2.2 11.8h11.6" />
          <path d="M5 11.8a2.8 2.8 0 0 1 5.6 0" />
          <path d="M12.6 5.4v6.4" opacity=".5" />
        </svg>
      );
    case 'drink':
      return (
        <svg {...common}>
          <path d="M8 2.4c2.1 2.6 3.3 4.4 3.3 6a3.3 3.3 0 0 1-6.6 0c0-1.6 1.2-3.4 3.3-6z" />
        </svg>
      );
    case 'forage':
      return (
        <svg {...common}>
          <path d="M3.2 8.4h9.6l-1 4.4H4.2z" />
          <path d="M6.2 8.4V6a1.8 1.8 0 0 1 3.6 0v2.4" />
        </svg>
      );
    case 'sleep':
      return (
        <svg {...common}>
          <path d="M11.6 9.8A5 5 0 0 1 6 3.2a5.2 5.2 0 1 0 5.6 6.6z" />
        </svg>
      );
    case 'shelter':
      return (
        <svg {...common}>
          <path d="M2.4 7.6 8 3l5.6 4.6" />
          <path d="M4.2 7.6v5h7.6v-5" />
        </svg>
      );
    case 'share':
      // One hand holding a morsel out to another: the shape of matter changing
      // hands, not a symbol of generosity — the world measures the need of the
      // one that eats, and never the virtue of the one that gives.
      return (
        <svg {...common}>
          <path d="M3 9.4c0 2 2.2 3.4 5 3.4s5-1.4 5-3.4" />
          <path d="M3 9.4h10" opacity=".5" />
          <circle cx="6.2" cy="6.4" r="1.1" />
          <circle cx="9.5" cy="6.1" r="1" opacity=".65" />
        </svg>
      );
    case 'repay':
      // A morsel held and an arrow turned back toward a hand: a meal carried to
      // the one it is owed to — a debt being paid, not a new gift.
      return (
        <svg {...common}>
          <circle cx="4.8" cy="11" r="1.6" />
          <path d="M9.4 10.9a4 4 0 0 0-1.7-6.6" />
          <path d="M6.1 3.1 9.3 4.2l-1.1 2.7" opacity=".85" />
        </svg>
      );
    case 'build':
      // Three stacked bars narrowing to a peak: matter piled up from the ground.
      // It is the shape of the act (lifting earth), never a picture of a thing —
      // what is being raised is a word the world has still to invent.
      return (
        <svg {...common}>
          <path d="M2.6 12.8h10.8" />
          <path d="M4 10.4h8" opacity=".8" />
          <path d="M5.6 8h4.8" opacity=".6" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <path d="M8 12.6S3 9.7 3 6.5a2.6 2.6 0 0 1 5-1 2.6 2.6 0 0 1 5 1c0 3.2-5 6.1-5 6.1z" />
        </svg>
      );
  }
}
