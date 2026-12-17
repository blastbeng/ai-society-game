import { describe, expect, it } from 'vitest';
import {
  POLICY_ACTIONS, POLICY_FEATURES, POLICY_SHAPE, argmax, batchOf, effectiveWeights, featureVector, forward, newPolicy,
  newPolicyDelta, normalizeDelta, normalizePolicy, policyHash, sample, sampleId, totalVariation, train, trainDelta,
  type PolicyRecord, type PolicySample,
} from '../src';

/** The same mind twice: a fresh policy of one seed is a pure function of that seed. */
function twin(): [PolicyRecord, PolicyRecord] {
  return [newPolicy(31), newPolicy(31)];
}

/** The share of a decision left to chance: the world's documented default. */
const EXPLORE = 0.1;

/** A feature vector that is the same every call: a situation, not a body. */
function situation(fill = 0.3): number[] {
  return Array.from({ length: POLICY_SHAPE.features }, (_, i) => Math.min(1, fill + (i % 5) * 0.1));
}

function sampleOf(features: number[], action: number, gain: number): PolicySample {
  return { bodyId: 'body-1', tick: 0, features, action, gain };
}

/** A deterministic generator for the test's own coin tosses (never the world's). */
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

describe('the shape of a policy', () => {
  it('reads one feature per documented name and clamps each into its range', () => {
    const vector = featureVector({ water: 0.5, energy: 2, warmth: -3, fear: Number.NaN });
    expect(vector).toHaveLength(POLICY_FEATURES.length);
    expect(vector[POLICY_FEATURES.indexOf('water')]).toBe(0.5);
    expect(vector[POLICY_FEATURES.indexOf('energy')]).toBe(1);
    expect(vector[POLICY_FEATURES.indexOf('warmth')]).toBe(0);
    expect(vector[POLICY_FEATURES.indexOf('fear')]).toBe(0);
    expect(vector.every((v) => v >= 0 && v <= 1)).toBe(true);
  });

  it('has four verbs and no fifth', () => {
    expect([...POLICY_ACTIONS]).toEqual(['idle', 'wander', 'forage', 'shelter']);
  });

  it('starts from the seed and only from the seed', () => {
    const a = newPolicy(1234);
    const b = newPolicy(1234);
    const c = newPolicy(42);
    expect(b).toEqual(a);
    expect(c.hash).not.toBe(a.hash);
    expect(a.steps).toBe(0);
    expect(a.pool).toEqual([]);
    // An empty mind is close to uniform: the softmax of small zero-mean weights.
    const { probs } = forward(a, situation(), EXPLORE);
    expect(probs.reduce((x, y) => x + y, 0)).toBeCloseTo(1, 9);
    for (const p of probs) expect(p).toBeGreaterThan(0.05);
  });

  it('gives a distribution that sums to one and a choice that is in it', () => {
    const rec = newPolicy(7);
    const { probs } = forward(rec, situation(), EXPLORE);
    expect(probs.reduce((x, y) => x + y, 0)).toBeCloseTo(1, 9);
    expect(probs.every((p) => p >= 0 && p <= 1)).toBe(true);
    // Sampling is a walk of the cumulative distribution: 0 lands on the first
    // action, 1 (exclusive) on the last, and the same u always on the same one.
    expect(sample(probs, 0)).toBe(0);
    expect(sample(probs, 0.999999)).toBe(POLICY_ACTIONS.length - 1);
    expect(sample(probs, 0.37)).toBe(sample(probs, 0.37));
    expect(argmax(probs)).toBeGreaterThanOrEqual(0);
    expect(argmax(probs)).toBeLessThan(POLICY_ACTIONS.length);
  });
});

describe('a step of the policy gradient', () => {
  it('moves the weights in the direction of the gradient the calculus gives', () => {
    // One sample, its gain far above the (frozen) baseline: the update must be
    // exactly `lr · ∇log π(a|s)`, and the gradient is checked against a finite
    // difference of the log-probability itself.
    const rec = newPolicy(5);
    const features = situation(0.4);
    const action = 1;
    const logp = (r: PolicyRecord): number => Math.log(forward(r, features, EXPLORE).probs[action]);
    const h = 1e-6;
    const w2Before = rec.w2.slice();
    const numeric = w2Before.map((_, i) => {
      const bumped: PolicyRecord = { ...rec, w2: w2Before.slice() };
      bumped.w2[i] += h;
      return (logp(bumped) - logp(rec)) / h;
    });
    const lr = 0.01;
    const step = train(rec, [sampleOf(features, action, 1)], { lr, baselineTau: 1e9, explore: EXPLORE });
    expect(step.rejected).toBe(false);
    expect(step.after).not.toBe(step.before);
    for (let i = 0; i < w2Before.length; i++) {
      const moved = rec.w2[i] - w2Before[i];
      const expected = lr * numeric[i];
      expect(Math.abs(moved - expected), `w2[${i}] moved ${moved}, calculus says ${expected}`)
        .toBeLessThan(1e-6 + Math.abs(expected) * 1e-3);
    }
  });

  it('raises what a good act gave and lowers what a bad one took away', () => {
    const features = situation(0.5);
    const good = newPolicy(11);
    const bad = newPolicy(11);
    const before = forward(good, features, EXPLORE).probs[2];
    train(good, [sampleOf(features, 2, 5)], { lr: 0.1, baselineTau: 1e9, explore: EXPLORE });
    train(bad, [sampleOf(features, 2, -5)], { lr: 0.1, baselineTau: 1e9, explore: EXPLORE });
    expect(forward(good, features, EXPLORE).probs[2]).toBeGreaterThan(before);
    expect(forward(bad, features, EXPLORE).probs[2]).toBeLessThan(before);
  });

  it('learns the action a synthetic world gains, from its own samples', () => {
    // A bandit with four arms and one of them good: the policy is only ever told
    // what the arm it pulled gave, exactly as a body is only ever told what its
    // own act gave. After enough steps the good arm dominates by sampling probe.
    const rec = newPolicy(1234);
    const random = lcg(99);
    const good = 1;
    const features = situation(0.35);
    const start = forward(rec, features, EXPLORE).probs[good];
    for (let i = 0; i < 600; i++) {
      const { probs } = forward(rec, features, EXPLORE);
      const action = sample(probs, random());
      const gain = action === good ? 1 : 0;
      train(rec, [sampleOf(features, action, gain)], { lr: 0.05, baselineTau: 12, explore: EXPLORE });
    }
    const end = forward(rec, features, EXPLORE).probs[good];
    expect(end).toBeGreaterThan(start);
    expect(end).toBeGreaterThan(0.75);
    expect(rec.steps).toBe(600);
    // The baseline is the level of the reward, not a per-action value: it sits
    // between the bad arm's 0 and the good arm's 1, and never at either.
    expect(rec.baseline).toBeGreaterThan(0);
    expect(rec.baseline).toBeLessThan(1);
  });

  it('does not collapse onto one verb: the floor is what keeps a mind learning', () => {
    // The same bandit, run with and without the exploration floor. A plain
    // softmax has a fixed point at a point mass: once one verb's probability
    // reaches 1 nothing else is ever tried and nothing is ever learned again.
    // This is not hypothetical — a band stepped for thirty simulated days held
    // exactly one verb in its training pool before the floor existed, and the
    // mean outcome of its acts had fallen from −0.11 to −0.22 per hour.
    const features = situation(0.45);
    const run = (explore: number): number[] => {
      const rec = newPolicy(21);
      const random = lcg(7);
      for (let i = 0; i < 400; i++) {
        const { probs } = forward(rec, features, explore);
        const action = sample(probs, random());
        const gain = action === 2 ? 1 : 0;
        train(rec, [sampleOf(features, action, gain)], { lr: 0.05, baselineTau: 12, explore });
      }
      return forward(rec, features, explore).probs;
    };
    const bare = run(0);
    const kept = run(EXPLORE);
    expect(Math.min(...bare)).toBeLessThan(0.005);
    // With the floor the good verb still wins outright…
    expect(kept[2]).toBeGreaterThan(Math.max(...kept.filter((_, i) => i !== 2)));
    // …and the other three stay reachable, which is what a body's next act needs.
    expect(Math.min(...kept)).toBeGreaterThan(EXPLORE / POLICY_ACTIONS.length);
  });

  it('is deterministic: the same samples in the same order give the same policy', () => {
    const run = (): PolicyRecord => {
      const rec = newPolicy(8);
      const random = lcg(3);
      const features = situation(0.2);
      for (let i = 0; i < 50; i++) {
        const action = sample(forward(rec, features, EXPLORE).probs, random());
        train(rec, [sampleOf(features, action, random())], { lr: 0.05, baselineTau: 24, explore: EXPLORE });
      }
      return rec;
    };
    const a = run();
    const b = run();
    expect(b.hash).toBe(a.hash);
    expect(b.w1).toEqual(a.w1);
    expect(b.baseline).toEqual(a.baseline);
  });

  it('takes a step back when the update would leave the world of finite numbers', () => {
    const rec = newPolicy(2);
    const before = rec.hash;
    const weights = rec.w1.slice();
    const step = train(rec, [sampleOf(situation(), 0, Number.NaN)], { lr: 0.05, baselineTau: 24, explore: EXPLORE });
    expect(step.rejected).toBe(true);
    expect(rec.hash).toBe(before);
    expect(rec.w1).toEqual(weights);
    expect(rec.steps).toBe(0);
    expect(rec.w1.every((v) => Number.isFinite(v))).toBe(true);
    // And the mind keeps deciding with the last good weights.
    const { probs } = forward(rec, situation(), EXPLORE);
    expect(probs.reduce((x, y) => x + y, 0)).toBeCloseTo(1, 9);
  });
});

describe('a policy read back from a snapshot', () => {
  it('survives JSON as itself', () => {
    const rec = newPolicy(55);
    train(rec, [sampleOf(situation(0.6), 3, 0.4)], { lr: 0.05, baselineTau: 24, explore: EXPLORE });
    const back = normalizePolicy(JSON.parse(JSON.stringify(rec)), 55);
    expect(back.hash).toBe(rec.hash);
    expect(back.steps).toBe(rec.steps);
    expect(forward(back, situation(0.6), EXPLORE).probs).toEqual(forward(rec, situation(0.6), EXPLORE).probs);
    expect(policyHash(back)).toBe(rec.hash);
  });

  it('is the seed itself when the record cannot be explained', () => {
    const fresh = newPolicy(55);
    for (const broken of [null, {}, { w1: [1, 2] }, { ...fresh, w1: [Number.NaN, ...fresh.w1.slice(1)] }]) {
      const back = normalizePolicy(broken, 55);
      expect(back.hash).toBe(fresh.hash);
      expect(back.steps).toBe(0);
    }
  });

  it('keeps the experiences it was trained on, and drops the ones that are not experiences', () => {
    const rec = newPolicy(4);
    const good = sampleOf(situation(), 1, 0.2);
    const back = normalizePolicy({ ...rec, pool: [good, { bodyId: 3 }, { ...good, action: 99 }, { ...good, gain: Number.NaN }] }, 4);
    expect(back.pool).toHaveLength(1);
    expect(back.pool[0]).toEqual(good);
  });

  it('keeps a batch choice only while the lives it names are still in the pool', () => {
    const rec = newPolicy(4);
    const lived = sampleOf(situation(), 1, 0.2);
    rec.pool.push(lived);
    const mine = {
      tick: 12,
      by: 'a-model',
      picks: [{ id: sampleId(lived), credit: 1.5, why: 'it taught something' }],
      because: 'one life that stood out',
      readAt: null,
    };
    expect(normalizePolicy({ ...rec, curation: mine }, 4).curation).toEqual(mine);
    // A choice about a life that has left the window is a choice about nothing.
    expect(normalizePolicy({ ...rec, curation: { ...mine, picks: [{ id: 'nobody|1|0', credit: 1 }] } }, 4).curation).toBeNull();
    // A record written before a batch was ever curated loads with nothing waiting.
    expect(normalizePolicy(rec, 4).curation).toBeNull();
  });
});

/**
 * The emphasis a batch is read with (S5). A curated batch must change *what* the
 * mind learns from and not how far the weights move: the step is divided by the
 * total emphasis, so the same learning rate still means the same step.
 */
describe('the emphasis a batch is read with', () => {
  const options = { lr: 0.05, baselineTau: 24, explore: EXPLORE, creditMin: 0.25, creditMax: 2 };

  it('takes exactly the step it took before when nobody curated', () => {
    const [plain, curated] = twin();
    const batch = [sampleOf(situation(0.2), 0, 0.4), sampleOf(situation(0.6), 2, -0.3)];
    const a = train(plain, batch, { lr: 0.05, baselineTau: 24, explore: EXPLORE });
    const b = train(curated, batch.map((s) => ({ ...s, credit: 1 })), options);
    expect(curated.w1).toEqual(plain.w1);
    expect(curated.w2).toEqual(plain.w2);
    expect(curated.b1).toEqual(plain.b1);
    expect(curated.b2).toEqual(plain.b2);
    expect(curated.baseline).toBe(plain.baseline);
    expect(a.emphasis).toBe(1);
    expect(b.emphasis).toBe(1);
    expect(curated.hash).toBe(plain.hash);
  });

  it('moves the weights as far as an uncurated batch of the same size, whatever the credits', () => {
    const [plain, loud] = twin();
    const one = sampleOf(situation(0.4), 1, 0.5);
    train(plain, [one], { lr: 0.05, baselineTau: 24, explore: EXPLORE });
    // One experience read with twice the emphasis is the same step divided by
    // twice the emphasis: curating redistributes, it does not multiply.
    const step = train(loud, [{ ...one, credit: 2 }], options);
    expect(loud.w1).toEqual(plain.w1);
    expect(loud.w2).toEqual(plain.w2);
    expect(loud.hash).toBe(plain.hash);
    expect(step.emphasis).toBe(2);
    expect(step.samples).toBe(1);
  });

  it('prefers what it was told to prefer, inside a batch of the same size', () => {
    const [even, biased] = twin();
    const strong = sampleOf(situation(0.2), 0, 0.6);
    const weak = sampleOf(situation(0.8), 3, 0.1);
    const opts = { lr: 0.05, baselineTau: 24, explore: EXPLORE };
    train(even, [strong, weak], opts);
    const step = train(biased, [{ ...strong, credit: 2 }, { ...weak, credit: 0.5 }], options);
    // Same batch, same total emphasis divided out of the step, different weight:
    // the mind leaned toward the life it was told to lean toward.
    expect(biased.w1).not.toEqual(even.w1);
    expect(biased.hash).not.toBe(even.hash);
    expect(step.samples).toBe(2);
    expect(step.emphasis).toBeCloseTo(1.25, 9);
  });

  it('clamps an emphasis a step could not survive', () => {
    const [bounded, absurd] = twin();
    const s = sampleOf(situation(), 2, 0.3);
    train(bounded, [{ ...s, credit: 2 }], options);
    train(absurd, [{ ...s, credit: 1e12 }], options);
    expect(absurd.w1).toEqual(bounded.w1);
    expect(absurd.hash).toBe(bounded.hash);
  });

  it('learns nothing from an experience given no emphasis', () => {
    const [both, alone] = twin();
    const ignored = sampleOf(situation(0.1), 1, 0.9);
    const read = sampleOf(situation(0.7), 2, -0.2);
    train(both, [{ ...ignored, credit: 0 }, { ...read, credit: 1 }], { ...options, creditMin: 0 });
    train(alone, [read], { lr: 0.05, baselineTau: 24, explore: EXPLORE });
    expect(both.w1).toEqual(alone.w1);
    expect(both.hash).toBe(alone.hash);
  });

  it('resolves a choice by the experience it names, and drops the ones that are gone', () => {
    const rec = newPolicy(7);
    const a = sampleOf(situation(0.2), 0, 0.3);
    const b = sampleOf(situation(0.8), 1, -0.3);
    rec.pool.push(a, b);
    const picks = batchOf(rec, {
      tick: 1, by: 'reflex', readAt: null, because: '',
      picks: [
        { id: sampleId(a), credit: 9 },
        { id: sampleId(a), credit: 3 },
        { id: 'nobody|9|0', credit: 1 },
        { id: sampleId(b), credit: -4 },
      ],
    }, { batch: 4, creditMin: 0.25, creditMax: 2 });
    expect(picks.map((p) => sampleId(p.sample))).toEqual([sampleId(a), sampleId(b)]);
    expect(picks.map((p) => p.credit)).toEqual([2, 0.25]);
  });
});

describe('per-body checkpoint — PolicyDelta', () => {
  it('a zero delta decides exactly as the shared network and hashes as zero weights', () => {
    const base = newPolicy(1245);
    const delta = newPolicyDelta();
    expect(delta.steps).toBe(0);
    expect(delta.rollbacks).toBe(0);
    expect(delta.hash).toBe(policyHash(delta));
    const effective = effectiveWeights(base, delta);
    expect(effective.w1).toEqual(base.w1);
    expect(effective.b2).toEqual(base.b2);
    expect(forward(effective, situation(), EXPLORE).probs).toEqual(forward(base, situation(), EXPLORE).probs);
  });

  it('a personal step moves only the delta and leaves the shared network untouched', () => {
    const base = newPolicy(3141);
    const baseSnapshot = JSON.stringify(base);
    const delta = newPolicyDelta();
    const before = policyHash(effectiveWeights(base, delta));
    const step = trainDelta(base, delta, [sampleOf(situation(0.4), 2, 0.3)], {
      lr: 0.01, baselineTau: 1e9, explore: EXPLORE,
    });
    expect(step.rejected).toBe(false);
    expect(step.before).toBe(before);
    expect(step.after).not.toBe(step.before);
    expect(delta.steps).toBe(1);
    expect(delta.rollbacks).toBe(0);
    expect(delta.hash).toBe(policyHash(delta));
    // The shared network is byte-for-byte what it was.
    expect(JSON.stringify(base)).toBe(baseSnapshot);
    // And the body's effective weights are no longer the shared ones.
    expect(policyHash(effectiveWeights(base, delta))).not.toBe(before);
  });

  it('the same base, delta and experiences give the same delta hash twice', () => {
    const run = (): { deltaHash: string; before: string; after: string } => {
      const base = newPolicy(555);
      const delta = newPolicyDelta();
      const step = trainDelta(base, delta, [sampleOf(situation(0.3), 1, 0.2), sampleOf(situation(0.7), 3, -0.1)], {
        lr: 0.02, baselineTau: 24, explore: EXPLORE,
      });
      return { deltaHash: delta.hash, before: step.before, after: step.after };
    };
    expect(run()).toEqual(run());
  });

  it('a NaN gain is refused: the delta is left at its last good weights and the rollback is counted', () => {
    const base = newPolicy(8888);
    const delta = newPolicyDelta();
    const good = trainDelta(base, delta, [sampleOf(situation(0.4), 0, 0.3)], {
      lr: 0.01, baselineTau: 1e9, explore: EXPLORE,
    });
    expect(good.rejected).toBe(false);
    const weightsBefore = JSON.stringify({ ...delta, rollbacks: 0 });
    const before = policyHash(effectiveWeights(base, delta));
    const bad = trainDelta(base, delta, [sampleOf(situation(0.4), 1, Number.NaN)], {
      lr: 0.01, baselineTau: 1e9, explore: EXPLORE,
    });
    expect(bad.rejected).toBe(true);
    expect(bad.reason).toBe('non-finite');
    expect(bad.before).toBe(before);
    expect(bad.after).toBe(before);
    expect(delta.rollbacks).toBe(1);
    expect(JSON.stringify({ ...delta, rollbacks: 0 })).toBe(weightsBefore);
  });

  it('a step that would push a weight past the bound is refused as out-of-bounds', () => {
    const base = newPolicy(777);
    const delta = newPolicyDelta();
    const weightsBefore = JSON.stringify({ ...delta, rollbacks: 0 });
    const step = trainDelta(base, delta, [sampleOf(situation(0.5), 2, 0.5)], {
      lr: 1e9, baselineTau: 1e9, explore: EXPLORE,
    });
    expect(step.rejected).toBe(true);
    expect(step.reason).toBe('out-of-bounds');
    expect(delta.rollbacks).toBe(1);
    expect(delta.steps).toBe(0);
    expect(JSON.stringify({ ...delta, rollbacks: 0 })).toBe(weightsBefore);
  });

  it('normalizeDelta keeps a valid delta and returns a fresh zero delta for a broken one', () => {
    const base = newPolicy(42);
    const delta = newPolicyDelta();
    trainDelta(base, delta, [sampleOf(situation(0.4), 0, 0.3)], {
      lr: 0.01, baselineTau: 1e9, explore: EXPLORE,
    });
    const kept = normalizeDelta(JSON.parse(JSON.stringify(delta)));
    expect(kept.hash).toBe(delta.hash);
    expect(kept.steps).toBe(delta.steps);
    expect(kept.w1).toEqual(delta.w1);
    for (const broken of [
      null,
      { w1: [1, 2], b1: [3], w2: [4], b2: [5] },
      { ...delta, w1: [Number.NaN, ...delta.w1.slice(1)] },
      { ...delta, b2: delta.b2.slice(0, 1) },
    ]) {
      const fresh = normalizeDelta(broken);
      expect(fresh.steps).toBe(0);
      expect(fresh.hash).toBe(newPolicyDelta().hash);
      expect(fresh.w1).toEqual(newPolicyDelta().w1);
    }
  });
});

describe('the distance between two action distributions', () => {
  it('is zero for identical distributions, one for disjoint ones and symmetric in between', () => {
    const p = [0.4, 0.3, 0.2, 0.1];
    const q = [0.1, 0.2, 0.3, 0.4];
    expect(totalVariation(p, p)).toBe(0);
    expect(totalVariation([1, 0, 0, 0], [0, 1, 0, 0])).toBe(1);
    expect(totalVariation(p, q)).toBeCloseTo(totalVariation(q, p), 12);
    expect(totalVariation(p, q)).toBeCloseTo(0.4, 12);
    expect(totalVariation(p, q)).toBeGreaterThanOrEqual(0);
    expect(totalVariation(p, q)).toBeLessThanOrEqual(1);
    expect(() => totalVariation([1, 0], [1, 0, 0])).toThrow();
  });

  it('is positive when one body has learned what another has not, at the same situation', () => {
    const base = newPolicy(5150);
    const a = newPolicyDelta();
    const b = newPolicyDelta();
    const probe = situation(0.5);
    trainDelta(base, a, [sampleOf(probe, 0, 0.4)], { lr: 0.05, baselineTau: 1e9, explore: EXPLORE });
    trainDelta(base, b, [sampleOf(probe, 2, 0.4)], { lr: 0.05, baselineTau: 1e9, explore: EXPLORE });
    const pa = forward(effectiveWeights(base, a), probe, EXPLORE).probs;
    const pb = forward(effectiveWeights(base, b), probe, EXPLORE).probs;
    const shared = forward(base, probe, EXPLORE).probs;
    expect(totalVariation(shared, forward(effectiveWeights(base, newPolicyDelta()), probe, EXPLORE).probs)).toBe(0);
    expect(totalVariation(pa, pb)).toBeGreaterThan(0);
    expect(totalVariation(pa, pb)).toBeLessThanOrEqual(1);
  });
});
