/**
 * A decision that travels (S4).
 *
 * `collective.ts` answers *who decides together*: the bodies that share the same
 * failing need within reach of each other. That answer stops at the edge of the
 * group, and the order it produces is a thing people **do** — they walk to one
 * pool, one bank, one windbreak. Doing a thing is visible to whoever is standing
 * nearby, and that is all this module knows: a body that sees others heading
 * somewhere for the same reason falls in with them, and can be followed in turn.
 *
 * Nothing here is said, named or voted on. There is no messenger, no rank, no
 * announcement and no institution: there is an order with a placed action and a
 * lifetime, and bodies close enough to see it happen. That is the mechanism by
 * which a decision taken by some can reach people who were not there — the
 * missing half of S4's open question ("a group has no way to grow").
 *
 * Three limits, all physical:
 * - **reach** (`COLLECTIVE.CARRY_REACH_TILES`): you can only fall in with people
 *   you can see heading somewhere;
 * - **hands** (`COLLECTIVE.CARRY_HOPS`): a decision passed hand to hand is still
 *   the group's place; a fourth hand is a rumour;
 * - **the clock**: the joiner inherits the order's own expiry, never a fresh
 *   one, so a decision cannot renew itself by being overheard and live forever.
 *
 * The function is pure in (bodies, tick): the same band in the same state hands
 * the same order to the same bodies, on every machine and every replay.
 */

import { COLLECTIVE } from './params';
import type { BodyAction } from './body';
import type { Intention } from './will';

/** The part of a body this module reads and writes. Structural on purpose, so
 *  the body layer can import this file without this file importing it back. */
export interface CarryBody {
  id: string;
  x: number;
  y: number;
  cause: string | null;
  intent: Intention | null;
}

/** One order handed to the bodies that saw it happen. */
export interface CarryTell {
  /** The body that was seen acting on the decision. */
  by: string;
  /** The bodies that fell in with it, in the band's own order. */
  to: string[];
  action: BodyAction;
  x: number;
  y: number;
  /** The need the decision was about, as the body layer names it. */
  need: string | null;
  /** How many hands the order has now passed through, after this tell. */
  hops: number;
  /** How many minds took the decision the order came from. */
  sharedBy: number;
  /** The minute the order stops binding: the joiner's expiry is the group's. */
  until: number;
}

/** An order in force: placed, shared by more than one mind, not yet expired. */
function activeShared(intent: Intention | null, tick: number): intent is Intention {
  if (!intent) return false;
  if (!intent.sharedBy) return false;
  if (intent.x == null || intent.y == null) return false;
  return tick <= intent.until;
}

/**
 * The orders that reach a body which was not there, this step.
 *
 * A carrier is a living body acting on a shared, placed, unexpired order that
 * has not spent its hands. A joiner is a living body within
 * `COLLECTIVE.CARRY_REACH_TILES` of it that holds **no order in force of its
 * own**: a body with a plan keeps it, because falling in with others must never
 * overwrite a decision the body itself made.
 *
 * The joiner is given the same place, the same need and the same expiry, with
 * `hops` one deeper and `carriedBy` naming the body it saw. Whether the joiner
 * then *walks* there is the body layer's question, and it answers it as it
 * answers every shared order: only for the action it was about to take anyway.
 */
export function carriedDecisions(bodies: CarryBody[], tick: number): CarryTell[] {
  const tells: CarryTell[] = [];
  const living = bodies.filter((b) => !b.cause);
  // Who was already acting on an order when this step began. The list is read
  // before anything is handed out, so a body that hears the order now carries it
  // at the *next* step: an order travels one hand per step, never through the
  // whole band in the instant it is first seen.
  const carriers = living.filter((b) => {
    if (!activeShared(b.intent, tick)) return false;
    return (b.intent.hops ?? 0) < COLLECTIVE.CARRY_HOPS;
  });
  for (const carrier of carriers) {
    const order = carrier.intent as Intention;
    const hops = order.hops ?? 0;
    const to: string[] = [];
    for (const other of living) {
      if (other.id === carrier.id) continue;
      if (Math.hypot(other.x - carrier.x, other.y - carrier.y) > COLLECTIVE.CARRY_REACH_TILES) continue;
      // A body with an order of its own keeps it.
      if (other.intent && tick <= other.intent.until) continue;
      const handed: Intention = {
        action: order.action,
        x: order.x,
        y: order.y,
        minutes: Math.max(1, Math.round(order.until - tick)),
        because: '',
        issuedAt: tick,
        until: order.until,
        sharedBy: order.sharedBy,
        need: order.need,
        hops: hops + 1,
        carriedBy: carrier.id,
      };
      other.intent = handed;
      to.push(other.id);
    }
    if (!to.length) continue;
    tells.push({
      by: carrier.id,
      to,
      action: order.action,
      x: order.x as number,
      y: order.y as number,
      need: order.need ?? null,
      hops: hops + 1,
      sharedBy: order.sharedBy as number,
      until: order.until,
    });
  }
  return tells;
}
