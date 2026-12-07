import { describe, expect, it } from 'vitest';
import { newPolicy, POLICY_ACTIONS, POLICY_FEATURES, sampleId, type PolicyRecord } from '@ais/policy';
import {
  BODY, BodyWorld, POLICY, WorldClock, curationInForce, decide, energyFraction, findSpawn, labelWorldBatch,
  spawnBand, stepBodies, waterFraction, worldTime, type Body, type Intention,
} from '../src/index';
import { curationObservation, curationPrompt, observe, parseCuration, parseIntention } from '../src/will';

/**
 * The will is an order, not a hand.
 *
 * These tests are about the boundary the constitution draws: a deliberation
 * arrives from outside the tick as a *claim*; the world validates it, the body
 * may refuse it, and the body's own reflexes always keep the last word. Nothing
 * here needs a model: the intention is what a model is allowed to produce.
 */

const SEED = 1234;

function band(tick = 0): { world: BodyWorld; body: Body } {
  const spawn = findSpawn(SEED);
  const world = new BodyWorld(SEED);
  const body = spawnBand(SEED, spawn, tick, world)[0];
  // A body that is not failing, so that the will has room to be obeyed.
  body.waterL = body.waterL + 4;
  body.energyKcal = 2_600;
  body.fatigue = 0;
  body.coreC = 37;
  body.health = 1;
  body.injury = 0;
  body.actionUntil = -1;
  body.lastDecision = -1_000;
  return { world, body };
}

function order(body: Body, action: Intention['action'], x: number | null = null, y: number | null = null, minutes = 10): Intention {
  return { action, x, y, minutes, because: 'test', issuedAt: body.lastDecision, until: body.lastDecision + BODY.INTENT_MINUTES };
}

describe('an intention is validated before it can reach a body', () => {
  it('accepts an order the body layer could perform, and stamps it with time', () => {
    const verdict = parseIntention({ action: 'forage', x: 12, y: -4, minutes: 5, because: 'hungry' }, { tick: 100, x: 10, y: 0 });
    expect(verdict.reason).toBeNull();
    expect(verdict.intention).toMatchObject({ action: 'forage', x: 12, y: -4, minutes: 5, issuedAt: 100, until: 100 + BODY.INTENT_MINUTES });
  });

  it('refuses a verb the body does not have: the vocabulary is the engine\'s, not the model\'s', () => {
    expect(parseIntention({ action: 'build a hut' }, { tick: 0, x: 0, y: 0 }).reason).toBe('schema');
    expect(parseIntention({ action: 'pray' }, { tick: 0, x: 0, y: 0 }).reason).toBe('schema');
    expect(parseIntention('idle', { tick: 0, x: 0, y: 0 }).reason).toBe('schema');
  });

  it('refuses half a place, a place too far, and a place that is not a number', () => {
    expect(parseIntention({ action: 'wander', x: 4 }, { tick: 0, x: 0, y: 0 }).reason).toBe('half-a-place');
    expect(parseIntention({ action: 'wander', x: 100_000, y: 0 }, { tick: 0, x: 0, y: 0 }).reason).toBe('too-far');
    expect(parseIntention({ action: 'wander', x: Number.NaN, y: 0 }, { tick: 0, x: 0, y: 0 }).reason).toBe('schema');
  });

  it('lets a share name a person it saw, and refuses one it never saw (S4, session 115)', () => {
    const ctx = { tick: 0, x: 0, y: 0, visible: ['a', 'b'] };
    const unseen = parseIntention({ action: 'share', of: 'c', minutes: 5 }, ctx);
    expect(unseen.intention).toBeNull();
    expect(unseen.reason).toBe('unknown-person');
    const seen = parseIntention({ action: 'share', of: 'b', minutes: 5 }, ctx);
    expect(seen.reason).toBeNull();
    expect(seen.intention).toMatchObject({ action: 'share', of: 'b', x: null, y: null });
    // With no person and no place the verb still has no object at all.
    expect(parseIntention({ action: 'share', minutes: 5 }, ctx).reason).toBe('no-place');
    // A named person belongs to `share`: on any other verb it is not kept.
    expect(parseIntention({ action: 'idle', of: 'b' }, ctx).intention).not.toHaveProperty('of');
  });

  it('clamps a long duration to the parameter, and refuses a duration that is not a duration', () => {
    const verdict = parseIntention({ action: 'idle', minutes: 600 }, { tick: 0, x: 0, y: 0 });
    expect(verdict.intention!.minutes).toBe(BODY.INTENT_MINUTES);
    expect(parseIntention({ action: 'idle', minutes: 10_000 }, { tick: 0, x: 0, y: 0 }).reason).toBe('schema');
  });
});

describe('the observation is the world\'s own state, compressed', () => {
  it('is deterministic and contains only what the body and the ground say', () => {
    const { world, body } = band();
    const a = observe(world, body, 0);
    const b = observe(world, body, 0);
    expect(b).toEqual(a);
    expect(a.body.id).toBe(body.id);
    expect(a.clock.season).toMatch(/spring|summer|autumn|winter/);
    expect(a.ground.biome.length).toBeGreaterThan(0);
    expect(Object.keys(a)).toEqual(['clock', 'air', 'body', 'ground', 'others']);
    // Attention is a mind's capacity, and the observation is bounded by it.
    expect(a.others.length).toBeLessThanOrEqual(BODY.ATTENTION_MAX);
  });

  it('sees the weather the body feels, from the same field as the header', () => {
    const { world, body } = band();
    const obs = observe(world, body, 600);
    expect(typeof obs.air.temperatureC).toBe('number');
    expect(typeof obs.air.windMps).toBe('number');
    expect(obs.air.category).toMatch(/clear|rain|snow|storm|fog|hail/);
  });

  it('reads the condition of each person it can see, and only of those it can see (S4, session 115)', () => {
    const { world, body } = band();
    // A person in front of it, failing. Perception is state — the observation
    // reads the look the body already had — so the look is set here rather than
    // recomputed, exactly as the body layer leaves it after a decision.
    const other = { ...body, id: `${body.id}~other` } as Body;
    other.energyKcal = 0;
    other.waterL = 0;
    body.aware = [{ id: other.id, distance: 3, bearing: 0, posture: 'standing', cry: 0, kin: null, heard: false }];
    const seen = observe(world, body, 0, [body, other]);
    expect(seen.others).toHaveLength(1);
    expect(seen.others[0].condition).not.toBeNull();
    expect(seen.others[0].condition).toMatchObject({ energy: 0, water: 0, failing: true });
    // Somebody only heard is somebody not seen: a cry carries, a body does not.
    body.aware = [{ ...body.aware[0], heard: true }];
    expect(observe(world, body, 0, [body, other]).others[0].condition).toBeNull();
    // And a mind whose band was not handed in has nobody's condition to read:
    // the observation never invents a store it was not given.
    body.aware = [{ ...body.aware[0], heard: false }];
    expect(observe(world, body, 0).others[0].condition).toBeNull();
  });
});

describe('the body obeys an order, and keeps the last word', () => {
  it('walks to the place the will named', () => {
    const { world, body } = band();
    const target = { x: body.x + 2, y: body.y + 1 };
    body.intent = order(body, 'wander', target.x, target.y);
    decide(world, body, body.lastDecision + 1, [body]);
    expect(body.action).toBe('wander');
    expect(body.goalX).toBe(target.x);
    expect(body.goalY).toBe(target.y);
  });

  it('stands still when the will says idle', () => {
    const { world, body } = band();
    body.intent = order(body, 'idle');
    decide(world, body, body.lastDecision + 1, [body]);
    expect(body.action).toBe('idle');
    expect(body.goalX).toBeNull();
  });

  it('is not talked out of thirst: a thirsty body drinks, whatever the will ordered', () => {
    const { world, body } = band();
    body.intent = order(body, 'wander', body.x + 40, body.y);
    // The body is dried out; the order is still in force and still wrong.
    body.waterL = 0.2;
    decide(world, body, body.lastDecision + 1, [body]);
    expect(body.action).toBe('drink');
    expect(body.goalX).not.toBeNull();
  });

  it('refuses a verb it cannot perform: a body that is not lactating cannot nurse', () => {
    const { world, body } = band();
    body.nursingUntil = null;
    body.intent = order(body, 'nurse', body.x + 1, body.y);
    decide(world, body, body.lastDecision + 1, [body]);
    expect(body.action).not.toBe('nurse');
  });

  it('forgets an order that has expired, and goes back to being a body', () => {
    const { world, body } = band();
    // The reflex of a body with nothing wrong is `idle` or `wander`, chosen by a
    // hash of where it stands — so "the action is not wander" cannot tell an
    // order from a reflex. The property that can is the one this test now
    // asserts: an expired order leaves the body deciding exactly as a body that
    // was never given one.
    const never = { ...body } as Body;
    body.intent = order(body, 'wander', body.x + 3, body.y);
    body.intent.until = 0;
    decide(world, body, 1_000, [body]);
    decide(world, never, 1_000, [never]);
    expect(body.intent).toBeNull();
    expect(body.action).toBe(never.action);
    expect(body.goalX).toBe(never.goalX);
    expect(body.goalY).toBe(never.goalY);
  });

  it('does not turn an order into a teleport: the body still has to walk', () => {
    const { world, body } = band();
    const x0 = body.x;
    body.intent = order(body, 'wander', body.x + 3, body.y, 20);
    let t = body.lastDecision;
    let worst = 0;
    let x = body.x;
    let y = body.y;
    for (let i = 0; i < 240; i++) {
      stepBodies(world, [body], t, 0.05);
      t += 0.05;
      worst = Math.max(worst, Math.hypot(body.x - x, body.y - y));
      x = body.x;
      y = body.y;
    }
    // At 0.05 simulated minutes a step buys 0.084 tiles; anything near a tile
    // would be a place the body was put rather than a place it walked to.
    expect(worst).toBeLessThan(0.4);
    expect(Math.hypot(body.x - x0, body.y - body.y)).toBeLessThan(6);
  });
});

describe('the body is still alive without a will', () => {
  it('lives a day with an intention that is nonsense for its state, as before', () => {
    const { world, body } = band();
    body.intent = null;
    let t = body.lastDecision;
    for (let i = 0; i < 1_440; i++) {
      stepBodies(world, [body], t, 1);
      t += 1;
    }
    expect(body.cause).toBeNull();
    expect(waterFraction(body)).toBeGreaterThan(0.2);
    expect(energyFraction(body)).toBeGreaterThan(0.05);
    const clock: WorldClock = worldTime(t);
    expect(clock.dayOfYear).toBeGreaterThanOrEqual(1);
  }, 60_000);
});

/**
 * The question about what the mind learns from (S5).
 *
 * The constitution lets the LLM chain curate the training batch — credit
 * assignment, case priority, curriculum — and requires that what it says is
 * validated, journaled and never a gradient, and that the world keeps learning
 * without it. So the question and the answer are both tested here, without a
 * network: what a chooser is shown, and what it is allowed to change.
 */
describe('the question about what a mind learns from', () => {
  /** A mind with `n` lived experiences in its pool. */
  function lived(n: number): PolicyRecord {
    const rec = newPolicy(2026);
    let s = 5150;
    const rnd = (): number => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < n; i++) {
      rec.pool.push({
        bodyId: `b${i % 4}`,
        tick: 600 + i * 60,
        features: POLICY_FEATURES.map(() => rnd()),
        action: i % POLICY_ACTIONS.length,
        gain: (rnd() - 0.45) * 0.7,
      });
    }
    return rec;
  }

  const ctx = (rec: PolicyRecord, tick: number) => ({
    tick,
    by: 'a-model-that-answered',
    ids: new Set(rec.pool.map(sampleId)),
    batch: POLICY.BATCH,
    creditMin: POLICY.CREDIT_MIN,
    creditMax: POLICY.CREDIT_MAX,
  });

  it('shows a chooser the same pool twice, in the same words', () => {
    const a = lived(40);
    const b = lived(40);
    const obs = curationObservation(a, 4_000, labelWorldBatch(a, 4_000));
    expect(JSON.stringify(curationObservation(b, 4_000, labelWorldBatch(b, 4_000)))).toBe(JSON.stringify(obs));
    // And the question is numbers and verbs, not a story: the situation is the
    // mind's own features in the mind's own order, two digits each, and the only
    // nouns anywhere in it are those feature names, stated once in the system
    // prompt, and the body's own verbs.
    const situation = obs.candidates[0].situation;
    expect(situation).toMatch(new RegExp(`^(\\d{2}){${POLICY_FEATURES.length}}$`));
    expect(POLICY_ACTIONS).toContain(obs.candidates[0].act);
    expect(curationPrompt(obs).user).toContain('"advantage"');
    // The legend is not repeated per candidate: it is stated once, in the system.
    expect(curationPrompt(obs).system).toContain(POLICY_FEATURES.join(' '));
    expect(curationPrompt(obs).user).not.toContain(POLICY_FEATURES[0] + '"');
  });

  it('asks a question a small model can pay for, and says what it left out', () => {
    const rec = lived(200);
    const obs = curationObservation(rec, 4_000, labelWorldBatch(rec, 4_000));
    const prompt = curationPrompt(obs);
    // Measured against the live gateway: 54 000 characters of names made every
    // model time out or refuse. The compact question is an order of magnitude
    // smaller, and this bound is what keeps it that way.
    expect(prompt.system.length + prompt.user.length).toBeLessThan(16_000);
  });

  it('asks about a budget of experiences and says what it left out', () => {
    const rec = lived(200);
    const obs = curationObservation(rec, 4_000, labelWorldBatch(rec, 4_000));
    expect(obs.candidates.length).toBe(POLICY.CURATE_CANDIDATES);
    expect(obs.omitted).toBe(200 - POLICY.CURATE_CANDIDATES);
    // The reflex choice it is shown is a yardstick, in the shape of the answer —
    // and it names only lives the chooser can actually pick, because a block of
    // ids outside the question is a thousand characters of noise on a question
    // that has one attempt to be answered.
    expect(obs.reflex.length).toBeGreaterThan(0);
    expect(obs.reflex.length).toBeLessThanOrEqual(POLICY.CURATE_CANDIDATES);
    const shown = new Set(obs.candidates.map((c) => c.id));
    for (const pick of obs.reflex) expect(shown.has(pick.id)).toBe(true);
    expect(obs.bounds.creditMin).toBe(POLICY.CREDIT_MIN);
    expect(obs.bounds.creditMax).toBe(POLICY.CREDIT_MAX);
  });

  it('accepts an answer about lives that exist, and reads it once', () => {
    const rec = lived(40);
    const mine = rec.pool.slice(0, 3).map((s) => ({ id: sampleId(s), credit: 1.4, why: 'unlike what it has read' }));
    const verdict = parseCuration({ picks: mine, because: 'three lives that stand apart' }, ctx(rec, 4_000));
    expect(verdict.reason).toBeNull();
    expect(verdict.curation!.by).toBe('a-model-that-answered');
    expect(verdict.curation!.readAt).toBeNull();
    expect(verdict.curation!.picks.map((p) => p.id)).toEqual(mine.map((p) => p.id));
    // A step reads it and marks it read; the next step has nothing waiting.
    rec.curation = verdict.curation!;
    expect(curationInForce(rec, 4_060)).not.toBeNull();
    expect(curationInForce(rec, 4_120)).not.toBeNull();
  });

  it('clamps an emphasis the step could not carry', () => {
    const rec = lived(40);
    const id = sampleId(rec.pool[0]);
    const verdict = parseCuration(
      { picks: [{ id, credit: 1e9 }, { id: sampleId(rec.pool[1]), credit: -5 }] },
      ctx(rec, 4_000),
    );
    expect(verdict.curation!.picks.map((p) => p.credit)).toEqual([POLICY.CREDIT_MAX, POLICY.CREDIT_MIN]);
  });

  it('cuts a batch bigger than a step reads, and drops a life named twice', () => {
    const rec = lived(40);
    const picks = rec.pool.slice(0, POLICY.BATCH + 6).map((s) => ({ id: sampleId(s), credit: 1 }));
    picks.push(picks[0]);
    const verdict = parseCuration({ picks }, ctx(rec, 4_000));
    expect(verdict.curation!.picks).toHaveLength(POLICY.BATCH);
    const ids = verdict.curation!.picks.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('refuses a sentence about lives nobody lived, and a sentence with no shape', () => {
    const rec = lived(40);
    expect(parseCuration({ picks: [{ id: 'nobody|1|0', credit: 1 }] }, ctx(rec, 4_000)).reason).toBe('no-known-experience');
    expect(parseCuration({ picks: [] }, ctx(rec, 4_000)).reason).toBe('schema');
    expect(parseCuration({ picks: [{ id: sampleId(rec.pool[0]), credit: 'much' }] }, ctx(rec, 4_000)).reason).toBe('schema');
    expect(parseCuration('not json', ctx(rec, 4_000)).reason).toBe('schema');
    // A refusal leaves the batch to the world's own label, which is already there.
    expect(labelWorldBatch(rec, 4_000).by).toBe('reflex');
  });
});
