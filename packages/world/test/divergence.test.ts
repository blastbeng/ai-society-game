import { describe, expect, it } from 'vitest';
import { POLICY_ACTIONS, effectiveWeights, forward, policyHash, totalVariation } from '@ais/policy';
import {
  BodyWorld, POLICY, freshWorldPolicy, situationVector, spawnBand, trainBodyPolicy,
  type Body, type PolicyRecord, type PolicySample,
} from '../src/index';

/**
 * The S5 clause *two individuals of the same architecture and different
 * histories diverge*, asked at the level where it can be answered: the same
 * situation vector, two sets of effective weights `shared + delta`, and the
 * distance between the two action distributions (issue #16).
 */

function band(seed: number): { world: BodyWorld; policy: PolicyRecord; bodies: Body[] } {
  const world = new BodyWorld(seed);
  const policy = freshWorldPolicy(seed);
  world.setPolicy(policy);
  const bodies = spawnBand(seed, { x: 0, y: 0 }, 0, world);
  return { world, policy, bodies };
}

/** Put `n` of one body's own measured acts into the shared training pool. */
function experience(
  world: BodyWorld,
  bodyId: string,
  tick: number,
  action: (i: number) => number,
  gain: (i: number) => number,
  features: number[],
): PolicySample[] {
  const out: PolicySample[] = [];
  for (let i = 0; i < POLICY_ACTIONS.length + 4; i++) {
    const sample: PolicySample = { bodyId, tick: tick + i, features, action: action(i), gain: gain(i) };
    world.learn(sample);
    out.push(sample);
  }
  return out;
}

function distribution(policy: PolicyRecord, body: Body, features: number[]): number[] {
  return forward(effectiveWeights(policy, body.policy!.delta), features, POLICY.EXPLORE).probs;
}

describe('two bodies of one architecture and different histories diverge when asked the same situation', () => {
  it('answers identically when neither has lived anything: the shared network, distance zero', () => {
    const { policy, bodies } = band(9601);
    const probe = situationVector({ water: 0.5, energy: 0.5, warmth: 0.6, wind: 0.4 });
    const a = distribution(policy, bodies[0], probe);
    const b = distribution(policy, bodies[1], probe);
    expect(a).toEqual(b);
    expect(totalVariation(a, b)).toBe(0);
  });

  it('answers differently once their own measured outcomes moved their own deltas', () => {
    const { world, policy, bodies } = band(9602);
    const [a, b] = bodies;
    const probe = situationVector({ water: 0.5, energy: 0.5, warmth: 0.6, wind: 0.4 });
    // Same situation and the same strength of outcome; what paid was different.
    const ownA = experience(world, a.id, 100, () => 0, () => 0.25, probe);
    const ownB = experience(world, b.id, 100, () => 2, () => 0.25, probe);
    const sharedBefore = policyHash(policy);

    expect(trainBodyPolicy(policy, a.policy!, a.id, 500, ownA)!.rollback).toBeNull();
    expect(trainBodyPolicy(policy, b.policy!, b.id, 500, ownB)!.rollback).toBeNull();

    const pa = distribution(policy, a, probe);
    const pb = distribution(policy, b, probe);
    for (const p of [pa, pb]) {
      expect(p).toHaveLength(POLICY_ACTIONS.length);
      expect(p.reduce((x, y) => x + y, 0)).toBeCloseTo(1, 9);
    }
    expect(totalVariation(pa, pb)).toBeGreaterThan(1e-6);
    // The shared network is still one, and it did not move for either body.
    expect(policyHash(policy)).toBe(sharedBefore);
  });

  it('diverges even when both took the same action, when one was served and the other was hurt by it', () => {
    const { world, policy, bodies } = band(9603);
    const [a, b] = bodies;
    const probe = situationVector({ water: 0.8, energy: 0.35, warmth: 0.3 });
    const ownA = experience(world, a.id, 100, (i) => i % POLICY_ACTIONS.length, () => 0.3, probe);
    const ownB = experience(world, b.id, 100, (i) => i % POLICY_ACTIONS.length, () => -0.3, probe);

    expect(trainBodyPolicy(policy, a.policy!, a.id, 500, ownA)!.rollback).toBeNull();
    expect(trainBodyPolicy(policy, b.policy!, b.id, 500, ownB)!.rollback).toBeNull();

    expect(totalVariation(distribution(policy, a, probe), distribution(policy, b, probe))).toBeGreaterThan(1e-6);
    expect(a.policy!.delta.hash).not.toBe(b.policy!.delta.hash);
  });
});
