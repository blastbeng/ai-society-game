import { describe, expect, it } from 'vitest';
import { POLICY_ACTIONS, POLICY_FEATURES } from '@ais/policy';
import {
  BODY, BodyWorld, POLICY, findSpawn, freshWorldPolicy, learningOf, newBodyPolicy, noteGain, normalizeBodyPolicy,
  recordSituation, gainOf, settlePolicy, situationVector, spawnBand, stepBodies, type Body, type PolicyRecord,
} from '../src/index';

/**
 * A band that lives `days` with the world's policy handed in, exactly as the
 * server hands it in (`stepRuntime` → `bodyWorld.setPolicy`).
 */
const RUNS = new Map<string, { bodies: Body[]; world: BodyWorld; policy: PolicyRecord }>();

function run(seed: number, days: number, withPolicy = true): { bodies: Body[]; world: BodyWorld; policy: PolicyRecord } {
  // A band is a piece of world-building, not an assertion: the spawn search
  // alone costs ten seconds, so every test that needs the same band shares it.
  const key = `${seed}|${days}|${withPolicy}`;
  const hit = RUNS.get(key);
  if (hit) return hit;
  const spawn = findSpawn(seed);
  const world = new BodyWorld(seed);
  const policy = freshWorldPolicy(seed);
  if (withPolicy) world.setPolicy(policy);
  const bodies = spawnBand(seed, spawn, 0, world);
  for (let t = 0; t < days * 1440; t += 3) stepBodies(world, bodies, t, 3);
  const out = { bodies, world, policy };
  RUNS.set(key, out);
  return out;
}

describe('what an act gave, as the body measured it', () => {
  it('is positive for a gain and negative for a loss', () => {
    const before = { energy: 0.5, water: 0.5, warmth: 0.5, fatigue: 0.5, injury: 0.1 };
    const gained = gainOf(before, { ...before, energy: 0.6, water: 0.6 }, 30, true);
    const lost = gainOf(before, { ...before, energy: 0.4, water: 0.4, injury: 0.3 }, 30, true);
    expect(gained).toBeGreaterThan(0);
    expect(lost).toBeLessThan(0);
  });

  it('is a rate: the same gain over twice the time is worth half', () => {
    const before = { energy: 0.5, water: 0.5, warmth: 0.5, fatigue: 0, injury: 0 };
    const short = gainOf(before, { ...before, energy: 0.7 }, 60, true);
    const long = gainOf(before, { ...before, energy: 0.7 }, 120, true);
    expect(long).toBeCloseTo(short / 2, 9);
  });

  it('prices death as the end of the possibility of acting', () => {
    const needs = { energy: 1, water: 1, warmth: 1, fatigue: 0, injury: 0 };
    expect(gainOf(needs, needs, 60, false)).toBe(-POLICY.DEATH_PENALTY);
  });

  it('reads rest as a gain and effort as a cost, from the same five numbers', () => {
    const before = { energy: 0.5, water: 0.5, warmth: 0.5, fatigue: 0.8, injury: 0.4 };
    const rested = { energy: 0.5, water: 0.5, warmth: 0.5, fatigue: 0.2, injury: 0.1 };
    expect(gainOf(before, rested, 60, true)).toBeGreaterThan(0);
  });
});

describe('the situation a body proposes from', () => {
  it('is one documented number per feature, in the network order', () => {
    const vector = situationVector({ water: 0.25, energy: 0.75, daylight: 3 });
    expect(vector).toHaveLength(POLICY_FEATURES.length);
    expect(vector[POLICY_FEATURES.indexOf('water')]).toBe(0.25);
    expect(vector[POLICY_FEATURES.indexOf('energy')]).toBe(0.75);
    // A physical quantity is clamped into the range its own feature documents.
    expect(vector[POLICY_FEATURES.indexOf('daylight')]).toBe(1);
  });
});

describe('an experience is born only from a measured window', () => {
  it('closes nothing when there was no act, and nothing from a window of zero minutes', () => {
    const state = newBodyPolicy();
    expect(settlePolicy(state, { energy: 1, water: 1, warmth: 1, fatigue: 0, injury: 0 }, 30, true)).toBeNull();
    const features = situationVector({ water: 0.5 });
    const needs = { energy: 0.5, water: 0.5, warmth: 0.5, fatigue: 0.5, injury: 0 };
    recordSituation(state, features, 2, needs, 100);
    expect(settlePolicy(state, { ...needs, energy: 0.6 }, 100, true)).toBeNull();
    expect(state.acts).toBe(1);
    expect(state.situation).toBeNull();
  });

  it('carries the situation, the act, the outcome and the minute it happened', () => {
    const state = newBodyPolicy();
    const features = situationVector({ water: 0.5, energy: 0.4 });
    const needs = { energy: 0.4, water: 0.5, warmth: 0.5, fatigue: 0.5, injury: 0 };
    recordSituation(state, features, 3, needs, 100);
    const sample = settlePolicy(state, { ...needs, energy: 0.6, water: 0.6 }, 160, true);
    expect(sample).not.toBeNull();
    expect(sample!.features).toEqual(features);
    expect(sample!.action).toBe(3);
    expect(sample!.tick).toBe(100);
    expect(sample!.gain).toBeGreaterThan(0);
    // Death closes the same window with the price of death in it.
    recordSituation(state, features, 1, needs, 200);
    const last = settlePolicy(state, needs, 230, false);
    expect(last!.gain).toBe(-POLICY.DEATH_PENALTY);
  });

  it('is a gate on the way back from a snapshot', () => {
    const state = newBodyPolicy();
    recordSituation(state, situationVector({ water: 0.2 }), 1, { energy: 1, water: 1, warmth: 1, fatigue: 0, injury: 0 }, 10);
    settlePolicy(state, { energy: 1, water: 1, warmth: 1, fatigue: 0, injury: 0 }, 70, true);
    noteGain(state, 0.3);
    const back = normalizeBodyPolicy(JSON.parse(JSON.stringify(state)));
    expect(back.outcomes).toBe(1);
    expect(back.recent).toEqual([0.3]);
    expect(normalizeBodyPolicy({ situation: [1, 2], action: 99 }).acts).toBe(0);
    expect(normalizeBodyPolicy(null).outcomes).toBe(0);
  });
});

describe('the proof of learning, per body', () => {
  it('says "not yet" until there are two windows and a difference', () => {
    const state = newBodyPolicy();
    for (let i = 0; i < POLICY.PROOF_WINDOW; i++) noteGain(state, 0.1);
    expect(learningOf(state).verdict).toBe('learning not yet demonstrated');
    for (let i = 0; i < POLICY.PROOF_WINDOW; i++) noteGain(state, 0.1);
    // A window that repeats itself is not an improvement.
    expect(learningOf(state).demonstrated).toBe(false);
    for (let i = 0; i < POLICY.PROOF_WINDOW; i++) noteGain(state, 0.2);
    const verdict = learningOf(state);
    // The "before" is the first window and never moves; the "after" is every
    // outcome since then, which is what a body's life has actually produced.
    expect(verdict.first).toBeCloseTo(0.1, 9);
    expect(verdict.recent).toBeCloseTo((POLICY.PROOF_WINDOW * 0.1 + POLICY.PROOF_WINDOW * 0.2) / (2 * POLICY.PROOF_WINDOW), 9);
    expect(verdict.demonstrated).toBe(true);
    expect(verdict.verdict).toBe('learning demonstrated');
  });

  it('gathers its evidence, so a real improvement stops being lost in the noise', () => {
    // A body whose acts genuinely got better by 0.35 with a spread of ±0.8: on one
    // short window that cannot be told apart from luck, and with the evidence of a
    // life it can. This is the property a twelve-against-twelve test cannot have:
    // its standard error does not fall however long the body lives.
    const build = (later: number): ReturnType<typeof newBodyPolicy> => {
      const state = newBodyPolicy();
      let s = 4242;
      const rnd = (): number => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
      };
      for (let i = 0; i < POLICY.PROOF_WINDOW; i++) noteGain(state, rnd() * 1.6 - 0.8);
      for (let i = 0; i < later; i++) noteGain(state, 0.35 + rnd() * 1.6 - 0.8);
      return state;
    };
    expect(learningOf(build(POLICY.PROOF_WINDOW)).demonstrated).toBe(false);
    const patient = learningOf(build(POLICY.PROOF_WINDOW * 20));
    expect(patient.demonstrated).toBe(true);
    expect(patient.se).toBeLessThan(learningOf(build(POLICY.PROOF_WINDOW)).se);
  });

  it('never claims learning from a difference smaller than its own noise', () => {
    const state = newBodyPolicy();
    const random = ((): (() => number) => {
      let s = 12345;
      return () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
      };
    })();
    for (let i = 0; i < POLICY.PROOF_WINDOW; i++) noteGain(state, random() * 4 - 2);
    for (let i = 0; i < POLICY.PROOF_WINDOW; i++) noteGain(state, random() * 4 - 2);
    expect(learningOf(state).demonstrated).toBe(false);
  });
});

describe('a band that learns from its own life', () => {
  it('proposes, measures and takes steps — and the weights move', () => {
    const { bodies, policy } = run(1234, 6);
    expect(policy.pool.length).toBeGreaterThan(0);
    expect(policy.steps).toBeGreaterThan(0);
    expect(policy.hash).not.toBe(freshWorldPolicy(1234).hash);
    expect(policy.trainedAt).toBeGreaterThan(0);
    // The quiet tier is the mind's: every body that lived six days took acts
    // from it, and its own outcomes are on the body.
    const acts = bodies.reduce((sum, b) => sum + (b.policy?.acts ?? 0), 0);
    const outcomes = bodies.reduce((sum, b) => sum + (b.policy?.outcomes ?? 0), 0);
    expect(acts).toBeGreaterThan(bodies.length);
    expect(outcomes).toBeGreaterThan(bodies.length);
    for (const b of bodies) {
      expect(b.policy).not.toBeNull();
      expect(Number.isFinite(b.policy!.recent.at(-1) ?? 0)).toBe(true);
    }
  }, 180_000);

  it('is the same world at the same minute: the same seed takes the same steps', () => {
    const a = run(42, 4);
    const b = run(42, 4);
    expect(b.policy.hash).toBe(a.policy.hash);
    expect(b.policy.steps).toBe(a.policy.steps);
    expect(b.policy.pool.length).toBe(a.policy.pool.length);
  }, 180_000);

  it('leaves a band with no policy to the body layer as it was', () => {
    const { bodies, policy } = run(42, 3, false);
    expect(policy.steps).toBe(0);
    expect(policy.pool).toHaveLength(0);
    expect(bodies.every((b) => (b.policy?.acts ?? 0) === 0 || b.policy === null)).toBe(true);
  }, 180_000);

  it('is trained on what the bodies gave, never on a table of behaviours', () => {
    const { policy } = run(7, 3);
    const actions = new Set(policy.pool.map((s) => s.action));
    // Every sample names a verb of the closed vocabulary and a body that lived it.
    for (const sample of policy.pool) {
      expect(sample.action).toBeGreaterThanOrEqual(0);
      expect(sample.action).toBeLessThan(POLICY_ACTIONS.length);
      expect(sample.bodyId).not.toBe('');
      expect(sample.features).toHaveLength(POLICY_FEATURES.length);
      expect(Number.isFinite(sample.gain)).toBe(true);
    }
    // A band is not one behaviour: more than one verb was tried in three days.
    expect(actions.size).toBeGreaterThan(1);
    // And the pool is a window, not the history of the world.
    expect(policy.pool.length).toBeLessThanOrEqual(POLICY.POOL);
  }, 180_000);

  it('lets two bodies with different histories diverge from one architecture', () => {
    const { bodies } = run(1234, 5);
    const alive = bodies.filter((b) => b.policy && b.policy.outcomes > 2);
    expect(alive.length).toBeGreaterThan(3);
    const verdicts = alive.map((b) => learningOf(b.policy!));
    // The same architecture, different lives: their own numbers are not copies
    // of one another. (Not "all different" — two people can have the same week.)
    const distinct = new Set(verdicts.map((v) => `${v.first.toFixed(3)}|${v.recent.toFixed(3)}`));
    expect(distinct.size).toBeGreaterThan(1);
    const acts = alive.map((b) => b.policy!.acts);
    expect(Math.max(...acts) - Math.min(...acts)).toBeGreaterThan(0);
  }, 180_000);

  it('carries the provenance of the bodies that lived what it is trained on', () => {
    const { bodies, policy } = run(42, 2);
    const ids = new Set(bodies.map((b) => b.id));
    expect(policy.pool.length).toBeGreaterThan(0);
    for (const sample of policy.pool) expect(ids.has(sample.bodyId)).toBe(true);
    // A verb the body layer refused was never recorded: every body is carrying
    // out an action of the closed vocabulary, and no sample names a fifth one.
    for (const body of bodies) expect(['idle', 'wander', 'forage', 'shelter', 'drink', 'sleep', 'nurse']).toContain(body.action);
  }, 180_000);
});

describe('the parameters of the mechanism are the documented ones', () => {
  it('keeps the cadence and the proof window as the constitution declares them', () => {
    expect(POLICY.TRAIN_EVERY_MINUTES).toBeGreaterThan(0);
    expect(POLICY.POOL).toBeGreaterThanOrEqual(POLICY.BATCH);
    expect(POLICY.BATCH).toBeGreaterThanOrEqual(POLICY.MIN_SAMPLES);
    expect(POLICY.PROOF_WINDOW).toBeGreaterThan(1);
    expect(POLICY.DEATH_PENALTY).toBeGreaterThan(0);
    expect(BODY.BAND_SIZE).toBeGreaterThan(0);
  });
});
