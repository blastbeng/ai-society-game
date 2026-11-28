import { describe, expect, it } from 'vitest';
import { LlmClient } from '@ais/llm';
import { COLLECTIVE, WORLD, collectiveCandidate } from '@ais/world';
import { Deliberator, type JournalEntry } from '../src/deliberate';
import { createRuntime, prepareSave, stateDigest, stepRuntime, type SimEvent, type WorldRuntime } from '../src/sim';

/**
 * How often the will may ask is a **real-time** gate (`WILL.MIN_REAL_MS`): the
 * cadences of a question are in simulated minutes, so at a fast clock every
 * question is due on every tick. A test that walks simulated days in a few real
 * milliseconds would therefore ask a handful of questions and report the world
 * as broken; the floor has its own test (`will-floor.test.ts`) and every other
 * test here says it is off.
 */
const GATE_OFF = { minRealMs: 0 } as const;

/**
 * The third question: what should we do, we who are in this together (S4).
 *
 * What is proven here: a group that the world finds on its own is asked once,
 * outside the tick; a model's answer binds every member as one intention and is
 * journaled with the minds it bound; an answer that cannot arrive or cannot be
 * validated leaves the group to agree on what its own bodies were about to do,
 * which is a decision with no language and no network; the world is identical
 * when the gateway is off; and the same state decides the same way twice.
 */

const SEED = 1234;

function runtime(tick = 0): WorldRuntime {
  return createRuntime({
    id: 'test', name: 'test', seed: SEED, owner_id: 'u', tick, speed: 1, paused: 0,
    sim_state: '{}', created_at: 0, updated_at: 0,
  });
}

/** A gateway that answers with whatever the test says, without a socket. */
function client(reply: (call: number) => { status?: number; content?: string; reject?: boolean }): LlmClient {
  let calls = 0;
  const fetchImpl = (async () => {
    calls++;
    const r = reply(calls);
    if (r.reject) throw new TypeError('fetch failed');
    return new Response(JSON.stringify({ choices: [{ message: { content: r.content ?? '' } }] }), { status: r.status ?? 200 });
  }) as unknown as typeof fetch;
  return new LlmClient(
    {
      baseUrl: 'http://gateway.invalid/v1',
      apiKey: 'test-key',
      timeoutMs: 1_000,
      budgetPerMinute: 100,
      chain: [[{ id: 'fake-model' }]],
      jsonMode: true,
    },
    { fetchImpl, random: () => 0.99, now: () => 1_000_000 },
  );
}

/**
 * Step the world until a group exists — the same loop a running world takes,
 * with nothing handed to it. Returns the tick at which the group was found.
 */
function stepToGroup(rt: WorldRuntime): number {
  const end = 3 * WORLD.MINUTES_PER_DAY;
  for (let tick = 0; tick < end; tick += 8) {
    rt.row.tick = tick;
    stepRuntime(rt);
    if (collectiveCandidate(rt.bodyWorld, rt.sim.bodies, rt.row.tick)) return rt.row.tick;
  }
  throw new Error('the band never had a need failing in common');
}

describe('a group decides together, and the world does not wait', () => {
  it('binds every member with one answer, and journals the minds it bound', async () => {
    const rt = runtime();
    const tick = stepToGroup(rt);
    const before = stateDigest(rt.row, rt.sim, 0);
    const deliberator = new Deliberator({ ...GATE_OFF,
      client: client(() => ({ content: JSON.stringify({ action: 'drink', x: null, y: null, minutes: 15, because: 'we are thirsty' }) })),
    });
    const done = deliberator.maybeConvene(rt);
    expect(done).toBeInstanceOf(Promise);
    await done;

    const entry = rt.sim.journal.find((e) => e.kind === 'collective') as JournalEntry | undefined;
    expect(entry).toBeTruthy();
    expect(entry!.accepted).toBe(true);
    expect(entry!.model).toBe('fake-model');
    expect(entry!.need).toBeTruthy();
    expect(entry!.members!.length).toBeGreaterThanOrEqual(COLLECTIVE.MIN_MEMBERS);
    expect(entry!.intention).toMatchObject({ action: 'drink', minutes: 15, because: 'we are thirsty' });
    // Every mind that was bound carries the same decision, and knows how many
    // minds took it.
    for (const id of entry!.members!) {
      const body = rt.sim.bodies.find((b) => b.id === id)!;
      expect(body.intent).toMatchObject({ action: 'drink', sharedBy: entry!.members!.length });
      expect(body.intent!.issuedAt).toBeCloseTo(tick, 3);
    }
    // The journal is state: it moves the digest, and it is in the snapshot.
    expect(stateDigest(rt.row, rt.sim, 0)).not.toBe(before);
    const saved = JSON.parse(prepareSave(rt).sim_state) as { journal: JournalEntry[] };
    expect(saved.journal.filter((e) => e.kind === 'collective')).toHaveLength(1);
    expect(deliberator.status(rt.sim.journal.length).convened).toBe(1);
  });

  it('agrees on what most of its own bodies were about to do when no model answers', async () => {
    const rt = runtime();
    const tick = stepToGroup(rt);
    const events: SimEvent[] = [];
    const deliberator = new Deliberator({ ...GATE_OFF, client: client(() => ({ reject: true })), emit: (event) => events.push(event) });
    await deliberator.maybeConvene(rt);

    // Nothing was journaled — no answer was used — and the group still decided.
    expect(rt.sim.journal.filter((e) => e.kind === 'collective')).toHaveLength(0);
    expect(deliberator.status(rt.sim.journal.length).convened).toBe(1);
    const bound = rt.sim.bodies.filter((b) => b.intent && (b.intent.sharedBy ?? 0) > 1);
    expect(bound.length).toBeGreaterThanOrEqual(COLLECTIVE.MIN_MEMBERS);
    for (const body of bound) {
      expect(body.intent!.until).toBeCloseTo(tick + COLLECTIVE.INTENT_MINUTES, 3);
      expect(body.intent!.because).toBe('');
    }
    // What the chronicle says, when it says anything at all, is the agreement
    // and not a model's sentence.
    for (const event of events) expect((event.data as Record<string, unknown>).via).toBe('outcome');
  });

  it('decides identically twice from the same state: a group is not a race', () => {
    const a = runtime();
    const b = runtime();
    expect(stepToGroup(a)).toBe(stepToGroup(b));
    const first = new Deliberator({ ...GATE_OFF, client: null });
    const second = new Deliberator({ ...GATE_OFF, client: null });
    return Promise.all([first.maybeConvene(a), second.maybeConvene(b)]).then(() => {
      expect(stateDigest(a.row, a.sim, 0)).toBe(stateDigest(b.row, b.sim, 0));
      expect(a.sim.bodies.map((body) => body.intent?.action ?? null))
        .toEqual(b.sim.bodies.map((body) => body.intent?.action ?? null));
    });
  });

  it('refuses an answer the vocabulary does not have, and keeps the group\'s own agreement', async () => {
    const rt = runtime();
    stepToGroup(rt);
    const deliberator = new Deliberator({ ...GATE_OFF, client: client(() => ({ content: '{"action":"sing together"}' })) });
    await deliberator.maybeConvene(rt);
    const entry = rt.sim.journal.find((e) => e.kind === 'collective') as JournalEntry;
    expect(entry.accepted).toBe(false);
    expect(entry.reason).toBe('schema');
    expect(entry.intention).toBeNull();
    expect(deliberator.status(rt.sim.journal.length).conveneRefused).toBe(1);
    // The group still acts: the fallback is the agreement of its own bodies.
    expect(rt.sim.bodies.some((b) => (b.intent?.sharedBy ?? 0) > 1)).toBe(true);
  });

  it('reaches a body that was not in the group, and the chronicle names the carrier', async () => {
    const rt = runtime();
    const tick = stepToGroup(rt);
    const events: SimEvent[] = [];
    const deliberator = new Deliberator({ ...GATE_OFF, client: null, emit: (event) => events.push(event) });
    await deliberator.maybeConvene(rt);
    const bound = rt.sim.bodies.filter((b) => (b.intent?.sharedBy ?? 0) > 1);
    expect(bound.length).toBeGreaterThanOrEqual(COLLECTIVE.MIN_MEMBERS);
    // A body that was not there and holds no plan of its own: the order is the
    // only plan it can act on, so what it does next is the order and nothing
    // else. (That a body with a plan keeps it is the carry layer's own test.)
    const outsider = rt.sim.bodies.find((b) => !bound.includes(b) && !b.intent);
    expect(outsider).toBeDefined();
    outsider!.intent = null;
    let carried: Record<string, unknown> | null = null;
    let carrier: (typeof bound)[number] | undefined;
    for (let t = tick; t <= tick + COLLECTIVE.INTENT_MINUTES && !carried; t += 2) {
      // The group walks, so the carrier is read again every step: the body that
      // still holds the decision is the one whose plan the outsider can meet.
      carrier = rt.sim.bodies.find((b) => bound.includes(b) && (b.intent?.sharedBy ?? 0) > 1);
      if (!carrier || !carrier.intent) break;
      outsider!.x = carrier.x + 2;
      outsider!.y = carrier.y;
      outsider!.intent = null;
      rt.row.tick = t + 2;
      const step = stepRuntime(rt);
      const found = step.find((e) => e.kind === 'collective' && (e.data as Record<string, unknown>).state === 'carried');
      if (found) carried = found.data as Record<string, unknown>;
    }
    expect(carried).not.toBeNull();
    expect(carried!.by).toBe(carrier!.id);
    expect(carried!.to).toContain(outsider!.id);
    expect(carried!.hops).toBe(1);
    expect(carried!.size).toBe(bound.length);
    expect(carried!.need).toBe('body.water');
    // The order the outsider holds is the group's: same place (the record rounds
    // it to a tenth of a tile), same expiry, and the hand it came from.
    const held = outsider!.intent!;
    expect(Number(held.x!.toFixed(1))).toBe(carried!.x);
    expect(Number(held.y!.toFixed(1))).toBe(carried!.y);
    // The record writes a tenth of a minute; the intention keeps the exact one.
    expect(Math.abs(held.until - (carried!.until as number))).toBeLessThanOrEqual(0.1);
    expect(held.carriedBy).toBe(carrier!.id);
    expect(held.need).toBe('body.water');
    expect(held.hops).toBe(1);
    // And the world says it in its own chronicle, not in a sentence of ours.
    expect(events.every((e) => (e.data as Record<string, unknown>).via === undefined
      || (e.data as Record<string, unknown>).via === 'outcome')).toBe(true);
  });

  it('carries the same order to the same body twice: a decision is not a race', async () => {
    const run = () => {
      const rt = runtime();
      const tick = stepToGroup(rt);
      return { rt, tick };
    };
    const a = run();
    const b = run();
    expect(a.tick).toBe(b.tick);
    const first = new Deliberator({ ...GATE_OFF, client: null });
    const second = new Deliberator({ ...GATE_OFF, client: null });
    await Promise.all([first.maybeConvene(a.rt), second.maybeConvene(b.rt)]);
    for (let t = a.tick; t < a.tick + 20; t += 2) {
      a.rt.row.tick = t + 2;
      b.rt.row.tick = t + 2;
      stepRuntime(a.rt);
      stepRuntime(b.rt);
    }
    expect(stateDigest(a.rt.row, a.rt.sim, 0)).toBe(stateDigest(b.rt.row, b.rt.sim, 0));
    expect(a.rt.sim.bodies.map((body) => [body.intent?.x ?? null, body.intent?.hops ?? 0]))
      .toEqual(b.rt.sim.bodies.map((body) => [body.intent?.x ?? null, body.intent?.hops ?? 0]));
  });

  it('asks nobody when the band has no need in common, and costs the world nothing', async () => {
    const rt = runtime();
    // A world whose bodies are comfortable: no group, no question, no answer.
    for (const body of rt.sim.bodies) {
      body.waterL = 4;
      body.energyKcal = 2000;
      body.fatigue = 0;
      body.coreC = 37;
      body.injury = 0;
    }
    const deliberator = new Deliberator({ ...GATE_OFF, client: client(() => ({ content: '{"action":"drink"}' })) });
    const before = JSON.stringify(rt.sim);
    const done = deliberator.maybeConvene(rt);
    expect(done).toBeNull();
    expect(JSON.stringify(rt.sim)).toBe(before);
    expect(deliberator.status(0).convened).toBe(0);
  });
});
