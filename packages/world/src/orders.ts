/**
 * A request written on the ground: matter the band is asked to raise, and
 * nothing more than that.
 *
 * This module is the world's side of the hand's one *indirect* act of
 * construction. The constitution is explicit — the player may build **only what
 * the society has already invented**, and the inhabitants execute: what a hand
 * can do is leave a request at a place. The request is a record (state, in the
 * snapshot, in the digest, and answered or lapsed by the simulation), never an
 * instruction to a body:
 *
 *  - **an idea, not a building.** A request carries the *signature* of a record
 *    the world produced (`ruleSignature`), so any body's own copy of that idea —
 *    however it drifted, whatever it is called — can answer it. There is no kind
 *    in the engine's sense, no cost table and no name.
 *  - **a notice, not a command.** A body hears it only within `ORDER.SEEK_TILES`
 *    of the place, and only when nothing is failing on it: the survival layers
 *    of `body.ts` come first, and a body that is hungry or cold walks to its need
 *    instead. Whether the heap is raised at all is the band's choice.
 *  - **one pair of hands at a time.** The body that takes it is written on the
 *    request (`takenBy`), so two bodies do not carry earth to one spot; when that
 *    body dies or puts the work down, the request stands again for anybody.
 *  - **it can lapse.** A request nobody answers within `ORDER.LIFE_DAYS` is gone,
 *    and the world says so once: a hand's ask is a fact of the world's history as
 *    much as a rain is.
 *
 * Nothing here decides anything and nothing here builds anything: `body.ts`
 * adopts a standing request through the same `startRaising` an invented rule
 * uses, and `structure.ts` decides from the ground whether matter can stand
 * where the hand pointed.
 */

import { ORDER, WORLD } from './params';
import { ruleSignature, type Technique } from './ontology';
import { createEffectOf, type Structure } from './structure';

/**
 * One ask, standing at a place until it is answered or lapses.
 *
 * `signature` is the idea; `ruleId`/`conceptId` are the record the hand pointed
 * at, kept so the request can be read back with the provenance of what was
 * asked. `takenBy` is the body that has picked the work up, and `structureId` is
 * the heap that answered it.
 */
export interface WorkOrder {
  id: string;
  /** The shape of the idea asked for (`ruleSignature`): copies of it answer it. */
  signature: string;
  /** The record the hand pointed at. */
  ruleId: string;
  /** The idea's id, as the Codex showed it when the hand chose. */
  conceptId: string;
  /** The account that asked. Never a body: the hand is not in the world. */
  authorId: string;
  /** The simulated minute it was written, and the minute it stops standing. */
  since: number;
  until: number;
  /** The place asked for, in tiles. */
  x: number;
  y: number;
  /** The body that picked it up, and the minute it did — null while nobody has. */
  takenBy: string | null;
  takenAt: number | null;
  /** The heap that answered it. Written by the body layer when one stands. */
  structureId: string | null;
}

/** What the world says about a request, once, when its story is over. */
export interface OrderEvent {
  /** `raised`: a heap now stands where the hand pointed. `expired`: nobody took it. */
  kind: 'raised' | 'expired';
  orderId: string;
  structureId: string | null;
  takenBy: string | null;
  x: number;
  y: number;
  since: number;
  minutes: number;
}

/** A request the world still carries: written, not yet answered, not yet lapsed. */
export function standingOrders(orders: readonly WorkOrder[]): WorkOrder[] {
  return orders.filter((o) => o.structureId == null);
}

/** Whether this body may pick this request up, and why not when it may not. */
export function orderTakeable(
  order: WorkOrder,
  body: { id: string; x: number; y: number; cause?: string | null; raising?: unknown },
  holders: readonly { id: string; cause?: string | null; raising?: unknown }[],
  tick: number,
): boolean {
  if (order.structureId != null) return false;
  if (tick >= order.until) return false;
  if (body.cause) return false;
  if (body.raising) return false;
  // One pair of hands at a time: a request already taken stays with its taker
  // while that body is alive and still at the work. A taker that has put the
  // work down (or died) leaves the request standing for anybody, which is what
  // `stepOrders` writes.
  if (order.takenBy && order.takenBy !== body.id) {
    const taker = holders.find((h) => h.id === order.takenBy);
    if (taker && !taker.cause) return false;
  }
  const dx = order.x - body.x;
  const dy = order.y - body.y;
  return dx * dx + dy * dy <= ORDER.SEEK_TILES * ORDER.SEEK_TILES;
}

/**
 * The one look a body takes for work somebody asked for.
 *
 * The nearest standing request it may take, among the ideas it actually holds —
 * a request whose signature no record of this body carries is not its work. The
 * body's own technique is returned with it, because the mass and the footprint
 * are the *rule's* numbers and not the hand's.
 */
export function openOrderFor(
  orders: readonly WorkOrder[],
  techniques: readonly Technique[],
  body: { id: string; x: number; y: number; cause?: string | null; raising?: unknown },
  holders: readonly { id: string; cause?: string | null; raising?: unknown }[],
  tick: number,
): { order: WorkOrder; technique: Technique } | null {
  let best: { order: WorkOrder; technique: Technique; d2: number } | null = null;
  for (const order of orders) {
    if (!orderTakeable(order, body, holders, tick)) continue;
    const technique = techniques.find(
      (t) => createEffectOf(t) != null && ruleSignature(t.rule) === order.signature,
    );
    if (!technique) continue;
    const dx = order.x - body.x;
    const dy = order.y - body.y;
    const d2 = dx * dx + dy * dy;
    if (!best || d2 < best.d2) best = { order, technique, d2 };
  }
  return best ? { order: best.order, technique: best.technique } : null;
}

/** Write the body that picked a request up. Returns the request, or null. */
export function takeOrder(
  orders: WorkOrder[],
  orderId: string,
  bodyId: string,
  tick: number,
): WorkOrder | null {
  const order = orders.find((o) => o.id === orderId);
  if (!order || order.structureId != null) return null;
  order.takenBy = bodyId;
  order.takenAt = tick;
  return order;
}

/**
 * Close a request where the world cannot answer it: the ground refused.
 *
 * A request names a place, and the ground under it can change between the ask
 * and the walk — a heap may already stand in that lee, water may have moved. The
 * body that finds it so does not carry the refusal as a loss of *its* rule (the
 * ask was not its own): the request lapses at the minute it was found impossible
 * and the next pass of `stepOrders` says so once.
 */
export function lapseOrder(orders: WorkOrder[], orderId: string, tick: number): void {
  const order = orders.find((o) => o.id === orderId);
  if (!order || order.structureId != null) return;
  order.until = Math.min(order.until, tick);
}

/**
 * The heap that answered a request, written on it from the body layer.
 *
 * It is matched on the *taker* and the place, never on the heap's own idea: the
 * body raised it from its own copy of the record, and the request is about the
 * ground it named. Returns the request, so the caller can say so in the
 * chronicle if it wants; the world says it once, in `stepOrders`.
 */
export function answerOrder(
  orders: WorkOrder[],
  bodyId: string,
  structure: Structure,
): WorkOrder | null {
  const order = orders.find(
    (o) => o.structureId == null && o.takenBy === bodyId && o.x === structure.x && o.y === structure.y,
  );
  if (!order) return null;
  order.structureId = structure.id;
  return order;
}

/**
 * A request whose taker has put the work down stands again for anybody.
 *
 * `takenBy` is what keeps two bodies from carrying earth to one spot, but it is
 * not a claim: a pair of hands can stop. The walk to the place gives up after
 * `BODY.TRAVEL_LIMIT_MINUTES`, a record forgotten mid-errand leaves nothing to
 * raise, and a body whose heap the ground refuses walks away — in every one of
 * those the errand is gone and the body is alive and well. Without this pass the
 * ask would stay booked to a body that will never carry it until the ten days
 * run out, which is the hand's request dying of somebody else's change of mind.
 *
 * A taker that is dead counts as gone, and so does one whose errand now stands
 * on another place: the request names a place, and what answers it must be a
 * heap there.
 */
export function releaseOrders(
  orders: WorkOrder[],
  band: readonly { id: string; cause?: string | null; raising?: { x: number; y: number } | null }[],
): void {
  for (const order of orders) {
    if (order.structureId != null || order.takenBy == null) continue;
    const taker = band.find((b) => b.id === order.takenBy);
    const site = taker?.raising;
    if (!taker || taker.cause || !site || site.x !== Math.round(order.x) || site.y !== Math.round(order.y)) {
      order.takenBy = null;
      order.takenAt = null;
    }
  }
}

/**
 * The requests the world closes by itself: one that a heap answered, and one
 * nobody took in time.
 *
 * The answered request is closed here rather than in the body layer so that the
 * world's history is written in one place, by the same pass that expires a
 * lapsed ask: a heap carries its own line in the chronicle (`completeBuild`) and
 * the request carries the *answer* to the hand.
 */
export function stepOrders(orders: WorkOrder[], tick: number): { kept: WorkOrder[]; events: OrderEvent[] } {
  if (orders.length === 0) return { kept: orders as WorkOrder[], events: [] };
  const kept: WorkOrder[] = [];
  const events: OrderEvent[] = [];
  for (const order of orders) {
    const minutes = Math.max(0, tick - order.since);
    if (order.structureId != null) {
      events.push({
        kind: 'raised',
        orderId: order.id,
        structureId: order.structureId,
        takenBy: order.takenBy,
        x: order.x,
        y: order.y,
        since: order.since,
        minutes,
      });
      continue;
    }
    if (tick >= order.until) {
      events.push({
        kind: 'expired',
        orderId: order.id,
        structureId: null,
        takenBy: order.takenBy,
        x: order.x,
        y: order.y,
        since: order.since,
        minutes,
      });
      continue;
    }
    kept.push(order);
  }
  return { kept, events };
}

/** Where a request stands in the day of the world: the text the sheet needs. */
export function orderAgeDays(order: WorkOrder, tick: number): number {
  return Math.max(0, tick - order.since) / WORLD.MINUTES_PER_DAY;
}

/**
 * A request read back from a snapshot.
 *
 * A world written before the hand could ask carries none, and one written by a
 * later build may carry a field this build does not know: the record is read
 * field by field, and a request without a place and an idea is dropped rather
 * than repaired into a lie.
 */
export function normalizeOrder(raw: unknown): WorkOrder | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);
  const id = typeof o.id === 'string' ? o.id : null;
  const signature = typeof o.signature === 'string' ? o.signature : null;
  const x = num(o.x);
  const y = num(o.y);
  const since = num(o.since);
  const until = num(o.until);
  if (!id || !signature || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  if (!Number.isFinite(since) || !Number.isFinite(until)) return null;
  return {
    id,
    signature,
    ruleId: typeof o.ruleId === 'string' ? o.ruleId : '',
    conceptId: typeof o.conceptId === 'string' ? o.conceptId : '',
    authorId: typeof o.authorId === 'string' ? o.authorId : '',
    since,
    until,
    x,
    y,
    takenBy: typeof o.takenBy === 'string' ? o.takenBy : null,
    takenAt: Number.isFinite(num(o.takenAt)) ? num(o.takenAt) : null,
    structureId: typeof o.structureId === 'string' ? o.structureId : null,
  };
}
