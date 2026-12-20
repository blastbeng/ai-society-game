import { describe, expect, it } from 'vitest';
import { LlmClient } from '@ais/llm';
import { BODY, energyFraction, fatCapacity, glycogenCapacity } from '@ais/world';
// The will lives behind its own entry point, exactly as the server reads it.
import { COLLECTIVE_ACTIONS, INTENT_ACTIONS, parseIntention } from '@ais/world/will';
import { Deliberator } from '../src/deliberate';
import { createRuntime, simMinutesPerTick, stepRuntime, type WorldRuntime } from '../src/sim';

/**
 * The will's own verb to give a meal away (S4, session 114).
 *
 * Until this unit a meal changed hands only when a reflex found somebody failing
 * at the patch somebody was picking: the body could give, and no mind could ask
 * it to. What is proven here is that the verb exists in the closed vocabulary,
 * that it is refused when it has no object, that a group is never asked for it
 * (a gift is one store to one mouth), and that an order the world accepts ends
 * in matter actually moving from the giver's store to the eater's — with the
 * body's own limits intact, and with nothing at all happening when nobody is
 * failing.
 */

const GATE_OFF = { minRealMs: 0 } as const;
const SEED = 1234;

function runtime(tick = 0): WorldRuntime {
  return createRuntime({
    id: 'test', name: 'test', seed: SEED, owner_id: 'u', tick, speed: 1, paused: 0,
    sim_state: '{}', created_at: 0, updated_at: 0,
  });
}

/**
 * A band with one body that can give and one that is failing.
 *
 * The eater is put beside the giver, because what the verb names is a place: the
 * meal is handed over where the two actually meet. Every other body is left fed,
 * so the only mouth in reach is the one the test is about.
 */
function band(): { rt: WorldRuntime; giver: (typeof rt)['sim']['bodies'][number]; eater: (typeof rt)['sim']['bodies'][number] } {
  const rt = runtime(10);
  const giver = rt.sim.bodies[0];
  const eater = rt.sim.bodies[1];
  for (const body of rt.sim.bodies) {
    body.energyKcal = glycogenCapacity(body) * 0.9;
    body.fatKcal = fatCapacity(body) * 0.9;
    body.waterL = body.waterL;
  }
  eater.energyKcal = glycogenCapacity(eater) * 0.08;
  for (const body of [giver, eater]) {
    body.x = giver.x;
    body.y = giver.y;
    body.homeX = giver.x;
    body.homeY = giver.y;
    body.goalX = giver.x;
    body.goalY = giver.y;
    body.carriedBy = null;
  }
  // The giver is not failing in any way of its own, so nothing above `share` in
  // the decision order can answer first: it is free to carry out the order.
  giver.action = 'idle';
  giver.lastDecision = 0;
  giver.lastMoved = 10;
  giver.fatigue = 0;
  return { rt, giver, eater };
}

describe('the verb a mind can ask for', () => {
  it('is in the closed vocabulary of the will, and not in the group\'s', () => {
    expect(INTENT_ACTIONS).toContain('share');
    expect(COLLECTIVE_ACTIONS).not.toContain('share');
  });

  it('names a person, so a share with nowhere to go is refused', () => {
    const nowhere = parseIntention({ action: 'share', minutes: 5 }, { tick: 0, x: 0, y: 0 });
    expect(nowhere.intention).toBeNull();
    expect(nowhere.reason).toBe('no-place');
    const somewhere = parseIntention({ action: 'share', x: 1, y: 1, minutes: 5 }, { tick: 0, x: 0, y: 0 });
    expect(somewhere.reason).toBeNull();
    expect(somewhere.intention).toMatchObject({ action: 'share', x: 1, y: 1 });
  });

  it('is refused to a group, which decides about a place and not about a gift', () => {
    const verdict = parseIntention({ action: 'share', x: 1, y: 1, minutes: 5 }, { tick: 0, x: 0, y: 0, group: true });
    expect(verdict.intention).toBeNull();
    expect(verdict.reason).toBe('not-a-group-act');
    const group = parseIntention({ action: 'forage', minutes: 5 }, { tick: 0, x: 0, y: 0, group: true });
    expect(group.reason).toBeNull();
  });

  it('is accepted through the deliberation boundary and lands on the body the world asked', async () => {
    const { rt, giver, eater } = band();
    const fetchImpl = (async () => new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify({ action: 'share', x: eater.x, y: eater.y, minutes: 5, because: 'it is going under' }) } }],
    }), { status: 200 })) as unknown as typeof fetch;
    const client = new LlmClient(
      { baseUrl: 'http://gateway.invalid/v1', apiKey: 'k', timeoutMs: 1000, budgetPerMinute: 100, chain: [[{ id: 'fake-model' }]], jsonMode: true },
      { fetchImpl, random: () => 0.99, now: () => 1_000_000 },
    );
    const deliberator = new Deliberator({ ...GATE_OFF, client });
    const done = deliberator.maybe(rt);
    expect(done).toBeInstanceOf(Promise);
    await done;
    expect(rt.sim.journal).toHaveLength(1);
    expect(rt.sim.journal[0].accepted).toBe(true);
    expect(rt.sim.journal[0].bodyId).toBe(giver.id);
    expect(giver.intent).toMatchObject({ action: 'share' });
  });
});

describe('with no mind answering, nothing about the world changes', () => {
  it('never gives from a store: the verb is the will\'s, not a reflex', () => {
    // The reflex layer already gives at a patch (`handOver`) and pays a debt out
    // of the hands (session 113). What must not happen is the *new* path firing
    // on its own: with the gateway off, the band lives exactly as it did, and a
    // `share` event marked `fromStore` is the fingerprint of a mind at work.
    const rt = runtime(0);
    let fromStore = 0;
    let intent = 0;
    // Two and a half simulated hours at the server's own pace, whatever the
    // pace constant puts in one tick.
    const steps = Math.round(150 / simMinutesPerTick());
    for (let step = 0; step < steps; step++) {
      for (const e of stepRuntime(rt)) {
        if (e.kind === 'share' && (e.data as { fromStore?: number }).fromStore) fromStore++;
      }
      for (const body of rt.sim.bodies) if (body.intent?.action === 'share') intent++;
    }
    expect(fromStore).toBe(0);
    expect(intent).toBe(0);
    expect(rt.sim.bodies.some((b) => !b.cause)).toBe(true);
  });
});

describe('a meal the world agreed can be given', () => {
  it('moves matter from the giver\'s store to the failing body it walked to', () => {
    const { rt, giver, eater } = band();
    giver.intent = {
      action: 'share', x: eater.x, y: eater.y, minutes: 5, because: 'test',
      issuedAt: 10, until: 10 + 600,
    };
    const before = { giver: giver.energyKcal, eater: eater.energyKcal };
    const events = stepRuntime(rt);
    const share = events.find((e) => e.kind === 'share');
    expect(share).toBeDefined();
    const data = share!.data as { otherId: string; kcal: number; fromStore?: number };
    expect(data.otherId).toBe(eater.id);
    expect(data.fromStore).toBe(1);
    expect(data.kcal).toBeGreaterThanOrEqual(BODY.SHARE_MIN_KCAL);
    expect(data.kcal).toBeLessThanOrEqual(BODY.SHARE_MAX_KCAL);
    // The mechanical heart of it: what left one store arrived in the other —
    // metabolism aside, the eater gains at least the meal and the giver loses it.
    expect(eater.energyKcal).toBeGreaterThan(before.eater + data.kcal - 1);
    expect(giver.energyKcal).toBeLessThan(before.giver - data.kcal + 1);
    // One order is one meal: the errand is spent, and the body weighs its own
    // needs again instead of handing out food for as long as the sentence lives.
    expect(giver.intent).toBeNull();
  });

  it('does nothing at all when nobody in reach is failing', () => {
    const { rt, giver, eater } = band();
    eater.energyKcal = glycogenCapacity(eater) * 0.95;
    giver.intent = {
      action: 'share', x: eater.x, y: eater.y, minutes: 5, because: 'test',
      issuedAt: 10, until: 10 + 600,
    };
    const events = stepRuntime(rt);
    expect(events.filter((e) => e.kind === 'share')).toHaveLength(0);
    expect(energyFraction(eater)).toBeGreaterThan(BODY.SHARE_RECEIVER_BELOW);
    expect(giver.intent).toBeNull();
  });

  it('is refused to a giver that is itself going under', () => {
    const { rt, giver, eater } = band();
    giver.energyKcal = glycogenCapacity(giver) * 0.05;
    giver.intent = {
      action: 'share', x: eater.x, y: eater.y, minutes: 5, because: 'test',
      issuedAt: 10, until: 10 + 600,
    };
    const events = stepRuntime(rt);
    expect(events.filter((e) => e.kind === 'share')).toHaveLength(0);
  });
});

/**
 * The mind is given the condition of the people it can see, and it can name the
 * one to feed (S4, session 115). These tests are about the second half of that:
 * the world obeys the aim, never a nearer or an emptier mouth — and it still
 * refuses a person it never saw and a gift from a body that is itself going
 * under.
 */
describe('a mind can name the person to feed', () => {
  const named = (
    giver: ReturnType<typeof band>['giver'],
    id: string,
  ): void => {
    giver.shareOf = id;
    giver.intent = {
      action: 'share', x: giver.x, y: giver.y, of: id, minutes: 5, because: 'they are going under',
      issuedAt: 10, until: 10 + 600,
    };
  };

  it('feeds the named person even when a hungrier body stands nearer', () => {
    const { rt, giver, eater } = band();
    const bystander = rt.sim.bodies[2];
    for (const b of [eater, bystander]) {
      b.x = giver.x;
      b.y = giver.y;
      b.carriedBy = null;
    }
    // The named person fails; the bystander fails harder. The reflex would feed
    // the emptiest — the mind chose the named one, and that is who eats.
    eater.energyKcal = glycogenCapacity(eater) * 0.2;
    bystander.energyKcal = glycogenCapacity(bystander) * 0.05;
    named(giver, eater.id);
    const events = stepRuntime(rt);
    const share = events.find((e) => e.kind === 'share' && (e.data as { fromStore?: number }).fromStore);
    expect(share).toBeDefined();
    expect((share!.data as { otherId: string }).otherId).toBe(eater.id);
    expect((share!.data as { otherId: string }).otherId).not.toBe(bystander.id);
    expect(energyFraction(bystander)).toBeLessThan(BODY.SHARE_RECEIVER_BELOW);
  });

  it('gives nothing to the named person when they are fed, even if another is failing', () => {
    const { rt, giver, eater } = band();
    const bystander = rt.sim.bodies[2];
    for (const b of [eater, bystander]) {
      b.x = giver.x;
      b.y = giver.y;
      b.carriedBy = null;
    }
    eater.energyKcal = glycogenCapacity(eater) * 0.95; // the named person is fed
    bystander.energyKcal = glycogenCapacity(bystander) * 0.05; // a failing bystander
    named(giver, eater.id);
    const events = stepRuntime(rt);
    // No reflex substitutes for the mind's aim: a gift for somebody else is not
    // a gift for the person who was named.
    expect(events.filter((e) => e.kind === 'share' && (e.data as { fromStore?: number }).fromStore)).toHaveLength(0);
    expect(energyFraction(bystander)).toBeLessThan(BODY.SHARE_RECEIVER_BELOW);
    // One order, one meal, spent whether or not it could be handed over.
    expect(giver.intent).toBeNull();
  });

  it('does not fall back to the place when the named person is gone', () => {
    const { rt, giver, eater } = band();
    eater.cause = 'age';
    eater.diedAt = 10;
    named(giver, eater.id);
    const events = stepRuntime(rt);
    expect(events.filter((e) => e.kind === 'share')).toHaveLength(0);
    expect(giver.intent).toBeNull();
  });
});
