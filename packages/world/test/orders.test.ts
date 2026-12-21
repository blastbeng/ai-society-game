import { describe, expect, it } from 'vitest';
import { PROBE_ID_SUFFIX } from '@ais/policy';
import {
  BODY, BodyWorld, ORDER, STRUCTURE, decide, fatCapacity, findSpawn, glycogenCapacity,
  interpretClaim, normalizeOrder, openOrderFor, orderAgeDays, orderTakeable, ruleSignature, spawnBand,
  standingOrders, stepBodies, stepOrders, takeOrder, answerOrder, lapseOrder, releaseOrders, waterCapacity,
  type Body, type ClaimContext, type OrderEvent, type Structure, type Technique, type WorkOrder,
} from '../src';

/**
 * A request written on the ground (session 149).
 *
 * The hand cannot build, and this is the module that keeps it from pretending to:
 * an ask is a **record** — an idea the world already produced, plus a place —
 * answered only by a body that holds that shape of idea and has nothing failing
 * on it. What is pinned here:
 *
 *  1. the request exists as data: it stands until answered or lapsed, and a
 *     snapshot round-trips it field by field, dropping a malformed one rather
 *     than repairing it into a lie;
 *  2. a body hears only an ask in reach, only when nothing is failing, only when
 *     it is not already at work, and only for the shape of idea it actually holds
 *     — the hand cannot make it invent anything;
 *  3. one pair of hands at a time: an ask already taken stays with its taker, and
 *     a taker that has gone leaves it standing for anybody;
 *  4. the world closes an ask by itself — `raised` when a heap answers it,
 *     `expired` when nobody takes it — and says so once;
 *  5. end to end: a body picks the ask up, walks to the place, pays its own hours
 *     and the heap stands where the hand pointed; the ask records the answer.
 *
 * Nothing here names a hut, a wall or a granary: a request is about matter and a
 * place, never about a building.
 */

const SEED = 1234;
const spawn = findSpawn(SEED);
const TICK = 600;

function claim(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    kind: 'raising',
    label: '',
    when: { fact: 'air.temperature', op: 'lt', value: 60 },
    then: [{ op: 'create', record: 'structure', matterKg: 600, spanTiles: 1 }],
    cost: [{ target: 'energyKcal', amount: 40 }],
    ...over,
  };
}

function ctx(over: Partial<ClaimContext> = {}): ClaimContext {
  return { id: 'claim-1', agent: 'b-1', tick: TICK, place: { x: 10, y: 10 }, via: 'model', known: [], ...over };
}

/** A technique that raises a heap, built the way the world builds one. */
function raiser(over: Record<string, unknown> = {}, id = 'claim-1'): Technique {
  const verdict = interpretClaim(claim(over), ctx({ id }));
  expect(verdict.reason).toBeNull();
  return verdict.technique!;
}

/** A raiser whose firing condition never holds: the body holds it, but it never
 * fires on its own — so the only way the body raises is by answering a request. */
function sleepingRaiser(id = 'claim-sleep'): Technique {
  return raiser({ when: { fact: 'air.temperature', op: 'gt', value: 999 } }, id);
}

function openTiles(world: BodyWorld, count: number, apart = 6): Array<{ x: number; y: number }> {
  const found: Array<{ x: number; y: number; shelter: number }> = [];
  for (let dy = -12; dy <= 12; dy++) {
    for (let dx = -12; dx <= 12; dx++) {
      const x = Math.round(spawn.x) + dx;
      const y = Math.round(spawn.y) + dy;
      const t = world.tile(x, y);
      if (t.water || t.slope > STRUCTURE.MAX_SLOPE) continue;
      found.push({ x, y, shelter: world.local(x, y).shelter });
    }
  }
  found.sort((a, b) => a.shelter - b.shelter || a.y - b.y || a.x - b.x);
  const out: Array<{ x: number; y: number }> = [];
  for (const t of found) {
    if (out.length >= count) break;
    if (out.every((o) => Math.hypot(o.x - t.x, o.y - t.y) >= apart)) out.push({ x: t.x, y: t.y });
  }
  if (out.length < count) throw new Error('no dry gentle ground near the spawn');
  return out;
}

function flatDry(world: BodyWorld): { x: number; y: number } {
  return openTiles(world, 1)[0];
}

function standing(world: BodyWorld, x: number, y: number) {
  const body = spawnBand(SEED, spawn, TICK, world)[0];
  body.x = x;
  body.y = y;
  body.homeX = x;
  body.homeY = y;
  body.waterL = waterCapacity(body);
  body.energyKcal = glycogenCapacity(body);
  body.fatKcal = fatCapacity(body);
  body.fatigue = 0;
  body.coreC = BODY.TARGET_CORE_C;
  body.action = 'idle';
  body.actionUntil = TICK;
  body.engaged = false;
  body.crowding = 0;
  return body;
}

/** A request at a place, born of a technique's idea. */
function orderAt(technique: Technique, x: number, y: number, over: Partial<WorkOrder> = {}): WorkOrder {
  return {
    id: 'order:1',
    signature: ruleSignature(technique.rule),
    ruleId: technique.rule.id,
    conceptId: technique.concept.id,
    authorId: 'user-1',
    since: TICK,
    until: TICK + ORDER.LIFE_MINUTES,
    x,
    y,
    takenBy: null,
    takenAt: null,
    structureId: null,
    ...over,
  };
}

describe('a request is data, and the snapshot reads it back field by field', () => {
  it('keeps only the answers still standing', () => {
    const heap: WorkOrder = { ...orderAt(raiser(), 10, 10, { id: 'a' }), structureId: 'heap:1' };
    const open = orderAt(raiser(), 12, 12, { id: 'b' });
    expect(standingOrders([open, heap]).map((o) => o.id)).toEqual(['b']);
  });

  it('round-trips a request and drops one that lost its place or its idea', () => {
    const back = normalizeOrder(orderAt(raiser(), 7, -3, { takenBy: 'b-1', takenAt: TICK + 5 }));
    expect(back).not.toBeNull();
    expect(back).toMatchObject({ x: 7, y: -3, takenBy: 'b-1', takenAt: TICK + 5 });
    // No idea, no place, no life: not a request the world can carry.
    expect(normalizeOrder({ ...orderAt(raiser(), 7, -3), signature: '' })).toBeNull();
    expect(normalizeOrder({ ...orderAt(raiser(), 7, -3), x: NaN })).toBeNull();
    expect(normalizeOrder({ ...orderAt(raiser(), 7, -3), since: 'x' })).toBeNull();
    expect(normalizeOrder(null)).toBeNull();
  });
});

describe('a body hears only what it may answer', () => {
  const technique = raiser();
  const body = { id: 'b-1', x: 10, y: 10 };
  const far = { id: 'b-2', x: 10 + ORDER.SEEK_TILES + 5, y: 10 };

  it('is silent beyond reach, once the ask has lapsed, or for one already answered', () => {
    expect(orderTakeable(orderAt(technique, 10, 10), body, [body], TICK)).toBe(true);
    expect(orderTakeable(orderAt(technique, 10 + ORDER.SEEK_TILES + 1, 10), body, [body], TICK)).toBe(false);
    expect(orderTakeable(orderAt(technique, 10, 10, { until: TICK }), body, [body], TICK)).toBe(false);
    expect(orderTakeable(orderAt(technique, 10, 10, { structureId: 'heap:1' }), body, [body], TICK)).toBe(false);
  });

  it('is not heard by a body that is failing or already at work', () => {
    const order = orderAt(technique, 10, 10);
    expect(orderTakeable(order, { ...body, cause: 'thirst' }, [body], TICK)).toBe(false);
    expect(orderTakeable(order, { ...body, raising: {} }, [body], TICK)).toBe(false);
  });

  it('stays with its taker while that taker is at work, and frees itself when the taker goes', () => {
    const taken = orderAt(technique, 10, 10, { takenBy: 'b-2', takenAt: TICK });
    // b-1 may not steal a job b-2 is doing.
    const aliveTaker = [{ id: 'b-2', x: 10, y: 10 }];
    expect(orderTakeable(taken, body, aliveTaker, TICK)).toBe(false);
    // The taker is now failing (so it put the work down): anybody may take it.
    expect(orderTakeable(taken, body, [{ id: 'b-2', cause: 'hunger' }], TICK)).toBe(true);
    // The taker is gone from the band: nobody holds it, so it frees itself.
    expect(orderTakeable(taken, body, [], TICK)).toBe(true);
    // The taker itself always keeps its own job.
    expect(orderTakeable(taken, { id: 'b-2', x: 10, y: 10 }, aliveTaker, TICK)).toBe(true);
  });

  it('frees a request whose taker has put the work down, and never one it is still at', () => {
    const taken = orderAt(technique, 10, 10, { takenBy: 'b-2', takenAt: TICK });
    // Still raising at that very place: the hands are on it.
    releaseOrders([taken], [{ id: 'b-2', raising: { x: 10, y: 10 } }]);
    expect(taken.takenBy).toBe('b-2');
    // The same hands, no longer raising anything: the ask is nobody's again.
    releaseOrders([taken], [{ id: 'b-2', raising: null }]);
    expect(taken.takenBy).toBeNull();
    expect(taken.takenAt).toBeNull();
  });

  it('frees it when the errand stands elsewhere or the taker is dead, and never re-opens an answer', () => {
    const elsewhere = orderAt(technique, 10, 10, { takenBy: 'b-2', takenAt: TICK });
    releaseOrders([elsewhere], [{ id: 'b-2', raising: { x: 12, y: 10 } }]);
    expect(elsewhere.takenBy).toBeNull();
    const dead = orderAt(technique, 10, 10, { takenBy: 'b-2', takenAt: TICK });
    releaseOrders([dead], [{ id: 'b-2', cause: 'cold', raising: { x: 10, y: 10 } }]);
    expect(dead.takenBy).toBeNull();
    // A heap answered this one: its story is over and nobody can take it again.
    const answered = orderAt(technique, 10, 10, { takenBy: 'b-2', takenAt: TICK, structureId: 'heap:1' });
    releaseOrders([answered], []);
    expect(answered.takenBy).toBe('b-2');
  });

  it('offers the nearest ask only for the shape of idea the body actually holds', () => {
    const near = orderAt(technique, 11, 10, { id: 'near' });
    const farOrder = orderAt(technique, 20, 10, { id: 'far' });
    const here = { id: 'b-1', x: 10, y: 10 };
    // The body holds the idea: it takes the nearer of two asks in reach.
    expect(openOrderFor([farOrder, near], [technique], here, [here], TICK)?.order.id).toBe('near');
    // A body that holds no such idea — a different shape — has no work here.
    const other = raiser({ then: [{ op: 'create', record: 'structure', matterKg: 900, spanTiles: 1 }] }, 'claim-other');
    expect(ruleSignature(other.rule)).not.toBe(near.signature);
    expect(openOrderFor([near], [other], here, [here], TICK)).toBeNull();
    expect(openOrderFor([near], [], here, [here], TICK)).toBeNull();
    // An idea that raises nothing is never work.
    const noRaise = interpretClaim(claim({ then: [{ op: 'consume', target: 'energyKcal', amount: 40 }] }), ctx({ id: 'c' })).technique;
    expect(noRaise).toBeNull();
  });
});

describe('the world closes an ask by itself, and says so once', () => {
  it('says raised when a heap answered it, expired when nobody took it, and keeps the rest', () => {
    const raised = orderAt(raiser(), 10, 10, { id: 'raised', takenBy: 'b-1', takenAt: TICK + 1, structureId: 'heap:1' });
    const expired = orderAt(raiser(), 12, 12, { id: 'expired', until: TICK + 10 });
    const kept = orderAt(raiser(), 14, 14, { id: 'kept' });
    const { kept: left, events } = stepOrders([raised, expired, kept], TICK + 20);
    expect(left.map((o) => o.id)).toEqual(['kept']);
    const byId = (kind: OrderEvent['kind'], id: string) => events.find((e) => e.kind === kind && e.orderId === id);
    expect(byId('raised', 'raised')?.structureId).toBe('heap:1');
    expect(byId('raised', 'raised')?.takenBy).toBe('b-1');
    expect(byId('expired', 'expired')?.minutes).toBe(TICK + 20 - TICK);
    // A world with no ask says nothing: an untouched world grows no events here.
    expect(stepOrders([], TICK)).toEqual({ kept: [], events: [] });
  });

  it('writes the taker on the ask, lapses it where the ground refused, and stamps the heap that answered', () => {
    const orders = [orderAt(raiser(), 10, 10, { id: 'o1' }), orderAt(raiser(), 20, 20, { id: 'o2' })];
    expect(takeOrder(orders, 'o1', 'b-1', TICK + 3)?.takenBy).toBe('b-1');
    expect(orders[0].takenAt).toBe(TICK + 3);
    // The ground refused o2: it stops standing at the minute it was found so.
    lapseOrder(orders, 'o2', TICK + 7);
    expect(orders[1].until).toBe(TICK + 7);
    // A heap on o1's place, built by its taker, answers it.
    const heap = { id: 'heap:9', x: 10, y: 10 } as unknown as Structure;
    expect(answerOrder(orders, 'b-1', heap)?.structureId).toBe('heap:9');
    // A heap by somebody else, or on another place, answers nothing.
    expect(answerOrder([orderAt(raiser(), 10, 10, { id: 'o3', takenBy: 'b-1' })], 'b-2', heap)).toBeNull();
    expect(orderAgeDays(orderAt(raiser(), 10, 10, { since: TICK - 2880 }), TICK)).toBeCloseTo(2, 6);
  });
});

describe('end to end: the hand asks, a body that holds the idea answers with its own hours', () => {
  it('picks the ask up, walks to the place, and the heap stands where the hand pointed', () => {
    const world = new BodyWorld(SEED);
    const at = flatDry(world);
    const body = standing(world, at.x, at.y);
    // The body holds the idea but its rule never fires on its own: the only way
    // it raises here is by answering the hand's request.
    const idea = sleepingRaiser();
    body.techniques.push(idea);
    const order = orderAt(idea, at.x, at.y);
    world.setOrders([order]);

    decide(world, body, TICK, [body]);
    expect(body.action).toBe('build');
    expect(body.raising).not.toBeNull();
    expect(order.takenBy).toBe(body.id);

    let tick = TICK;
    for (let i = 0; i < 20 && world.structuresOf().length === 0; i++) {
      tick += 10;
      stepBodies(world, [body], tick, 10);
    }
    // The heap is in the world, and the request now carries its answer.
    expect(world.structuresOf()).toHaveLength(1);
    const heap = world.structuresOf()[0];
    expect(heap.builderId).toBe(body.id);
    expect(order.structureId).toBe(heap.id);

    const closed = stepOrders(world.ordersOf() as WorkOrder[], tick + 1);
    expect(closed.events.find((e) => e.kind === 'raised')?.structureId).toBe(heap.id);
    expect(closed.kept).toHaveLength(0);
  });

  it('a reflex copy asked about a request takes it for nobody and lapses nothing', () => {
    const world = new BodyWorld(SEED);
    const at = flatDry(world);
    const body = standing(world, at.x, at.y);
    const idea = sleepingRaiser();
    body.techniques.push(idea);
    const order = orderAt(idea, at.x, at.y);
    world.setOrders([order]);
    const probe: Body = { ...structuredClone(body), id: `${body.id}${PROBE_ID_SUFFIX}` };

    decide(world, probe, TICK, [body]);
    // The copy shows what the body would do (it would answer the ask) and leaves
    // the request exactly as it found it: no taker, nothing raised.
    expect(probe.action).toBe('build');
    expect(probe.raising).not.toBeNull();
    expect(order.takenBy).toBeNull();
    expect(order.takenAt).toBeNull();
    expect(world.structuresOf()).toHaveLength(0);

    // A request the ground refuses is not lapsed by a question either.
    let refused: { x: number; y: number } | null = null;
    for (let r = 1; r <= ORDER.SEEK_TILES && !refused; r++) {
      for (let dy = -r; dy <= r && !refused; dy++) {
        for (let dx = -r; dx <= r && !refused; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          if (Math.hypot(dx, dy) >= ORDER.SEEK_TILES) continue;
          const x = Math.round(at.x) + dx;
          const y = Math.round(at.y) + dy;
          const t = world.tile(x, y);
          if (t.water || t.slope > STRUCTURE.MAX_SLOPE) refused = { x, y };
        }
      }
    }
    expect(refused).not.toBeNull();
    const unreachable = orderAt(idea, refused!.x, refused!.y, { id: 'order:2' });
    world.setOrders([unreachable]);
    const fresh: Body = { ...structuredClone(body), id: `${body.id}${PROBE_ID_SUFFIX}` };
    decide(world, fresh, TICK, [body]);
    expect(unreachable.until).toBe(TICK + ORDER.LIFE_MINUTES);
    expect(fresh.raising).toBeNull();
    expect(fresh.action).not.toBe('build');
  });

  it('leaves the ask standing when no body holds the shape of idea it names', () => {
    const world = new BodyWorld(SEED);
    const at = flatDry(world);
    const body = standing(world, at.x, at.y);
    // The body holds nothing that raises matter.
    expect(body.techniques).toHaveLength(0);
    const order = orderAt(raiser(), at.x, at.y);
    world.setOrders([order]);

    decide(world, body, TICK, [body]);
    expect(body.raising).toBeNull();
    expect(order.takenBy).toBeNull();
    expect(world.structuresOf()).toHaveLength(0);
  });
});
