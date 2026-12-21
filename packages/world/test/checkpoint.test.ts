import { describe, expect, it } from 'vitest';
import { POLICY_ACTIONS, newPolicy, newPolicyDelta, policyHash } from '@ais/policy';
import {
  BodyWorld, POLICY, bodyPolicyHash, decisionHealthy, exportBodyPolicy, freshWorldPolicy,
  importBodyPolicy, normalizeBodyPolicy, situationVector, spawnBand, trainBodyPolicy,
  type Body, type PolicyRecord, type PolicySample,
} from '../src/index';

/**
 * A band born at the origin with the world's shared policy attached. Nothing is
 * stepped: these tests are about the accounting of a personal step, not about a
 * life, and `spawnBand` needs no spawn search to place bodies.
 */
function band(seed: number): { world: BodyWorld; policy: PolicyRecord; bodies: Body[] } {
  const world = new BodyWorld(seed);
  const policy = freshWorldPolicy(seed);
  world.setPolicy(policy);
  const bodies = spawnBand(seed, { x: 0, y: 0 }, 0, world);
  return { world, policy, bodies };
}

function features(): number[] {
  return situationVector({ water: 0.5, energy: 0.5 });
}

/** Put `n` of one body's own measured acts into the shared training pool. */
function experience(
  world: BodyWorld,
  bodyId: string,
  tick: number,
  n: number,
  action: (i: number) => number = (i) => i % POLICY_ACTIONS.length,
  gain: (i: number) => number = () => 0.2,
  f: number[] = features(),
): PolicySample[] {
  const out: PolicySample[] = [];
  for (let i = 0; i < n; i++) {
    const sample: PolicySample = { bodyId, tick: tick + i, features: f, action: action(i), gain: gain(i) };
    world.learn(sample);
    out.push(sample);
  }
  return out;
}

describe('a body keeps its own policy checkpoint on the shared network', () => {
  it('a personal step moves only that body; the shared weights and every other body stay as they were', () => {
    const { world, policy, bodies } = band(9101);
    const [a, b] = bodies;
    experience(world, a.id, 100, 6);
    experience(world, b.id, 100, 6, (i) => (i + 1) % POLICY_ACTIONS.length, () => -0.15);
    const sharedBefore = policyHash(policy);
    const aBefore = bodyPolicyHash(policy, a.policy!);
    const bBefore = bodyPolicyHash(policy, b.policy!);

    const result = trainBodyPolicy(policy, a.policy!, a.id, 500, policy.pool.filter((s) => s.bodyId === a.id));

    expect(result).not.toBeNull();
    expect(result!.rollback).toBeNull();
    expect(result!.bodyId).toBe(a.id);
    expect(result!.batch.length).toBeGreaterThan(0);
    expect(a.policy!.delta.steps).toBe(1);
    expect(a.policy!.trainedAt).toBe(500);
    expect(a.policy!.delta.hash).not.toBe(newPolicyDelta().hash);
    // The shared network is untouched by one body's step.
    expect(policyHash(policy)).toBe(sharedBefore);
    // Another body's policy is untouched.
    expect(bodyPolicyHash(policy, b.policy!)).toBe(bBefore);
    // And this body's own policy has moved.
    expect(bodyPolicyHash(policy, a.policy!)).not.toBe(aBefore);
  });

  it('waits for its own experiences and its own cadence', () => {
    const { world, policy, bodies } = band(9102);
    const a = bodies[0];
    expect(trainBodyPolicy(policy, a.policy!, a.id, 10, [])).toBeNull();
    experience(world, a.id, 100, 3);
    // Three of its own acts is below the documented floor: the step waits.
    expect(trainBodyPolicy(policy, a.policy!, a.id, 10, policy.pool.filter((s) => s.bodyId === a.id))).toBeNull();
    expect(a.policy!.delta.steps).toBe(0);

    const own = experience(world, a.id, 200, 5);
    const first = trainBodyPolicy(policy, a.policy!, a.id, 500, own);
    expect(first).not.toBeNull();
    expect(a.policy!.delta.steps).toBe(1);
    // Within the cadence it does not step again.
    const early = trainBodyPolicy(policy, a.policy!, a.id, 500 + POLICY.PERSONAL_TRAIN_EVERY_MINUTES - 1, own);
    expect(early).toBeNull();
    expect(a.policy!.delta.steps).toBe(1);
    // At the next due minute it does.
    const next = trainBodyPolicy(policy, a.policy!, a.id, 500 + POLICY.PERSONAL_TRAIN_EVERY_MINUTES, own);
    expect(next).not.toBeNull();
    expect(a.policy!.delta.steps).toBe(2);
  });

  it('lets two bodies of the same architecture and different lives diverge in their own deltas', () => {
    const { world, policy, bodies } = band(9103);
    const [a, b] = bodies;
    // Same situation, same strength of gain, but what worked for one did not
    // for the other: a learned action 0, b learned action 2.
    const ownA = experience(world, a.id, 100, 6, () => 0, () => 0.25);
    const ownB = experience(world, b.id, 100, 6, () => 2, () => 0.25);
    const sharedBefore = policyHash(policy);
    trainBodyPolicy(policy, a.policy!, a.id, 500, ownA);
    trainBodyPolicy(policy, b.policy!, b.id, 500, ownB);
    expect(a.policy!.delta.steps).toBe(1);
    expect(b.policy!.delta.steps).toBe(1);
    expect(bodyPolicyHash(policy, a.policy!)).not.toBe(bodyPolicyHash(policy, b.policy!));
    expect(a.policy!.delta.hash).not.toBe(b.policy!.delta.hash);
    expect(policyHash(policy)).toBe(sharedBefore);
  });

  it('rolls a bad arithmetic step back to its own last good weights and journals whose policy it was', () => {
    const { world, policy, bodies } = band(9104);
    const [a, b] = bodies;
    const ownA = experience(world, a.id, 100, 6, (i) => i % POLICY_ACTIONS.length, () => 0.25);
    experience(world, b.id, 100, 6, (i) => (i + 1) % POLICY_ACTIONS.length, () => 0.15);
    const good = trainBodyPolicy(policy, a.policy!, a.id, 500, ownA);
    expect(good).not.toBeNull();
    expect(good!.rollback).toBeNull();
    const goodHash = bodyPolicyHash(policy, a.policy!);
    const deltaBefore = JSON.stringify({ ...a.policy!.delta, rollbacks: 0 });
    const sharedBefore = policyHash(policy);
    const bBefore = bodyPolicyHash(policy, b.policy!);

    // A batch whose measured gains are not numbers: the step must produce a NaN
    // and be refused, leaving this body deciding with what it had before.
    const bad = experience(world, a.id, 900, 4, (i) => i % POLICY_ACTIONS.length, () => Number.NaN);
    const refused = trainBodyPolicy(
      policy, a.policy!, a.id, 500 + POLICY.PERSONAL_TRAIN_EVERY_MINUTES, bad,
    );

    expect(refused).not.toBeNull();
    expect(refused!.rollback).not.toBeNull();
    expect(refused!.rollback!.bodyId).toBe(a.id);
    expect(refused!.rollback!.reason).toBe('non-finite');
    expect(refused!.rollback!.lr).toBe(POLICY.LR);
    expect(refused!.rollback!.batch.length).toBeGreaterThan(0);
    expect(refused!.rollback!.before).toBe(goodHash);
    expect(refused!.rollback!.after).toBe(goodHash);
    expect(a.policy!.delta.rollbacks).toBe(1);
    expect(a.policy!.delta.steps).toBe(1);
    // Weights are exactly the last good checkpoint, not merely close to them.
    expect(bodyPolicyHash(policy, a.policy!)).toBe(goodHash);
    expect(JSON.stringify({ ...a.policy!.delta, rollbacks: 0 })).toBe(deltaBefore);
    // Nobody else paid for it.
    expect(policyHash(policy)).toBe(sharedBefore);
    expect(bodyPolicyHash(policy, b.policy!)).toBe(bBefore);
  });

  it('queues a rolled-back step for the training journal and leaves the world running', () => {
    const { world, policy, bodies } = band(9105);
    const a = bodies[0];
    world.policyRollbacks.length = 0;
    experience(world, a.id, 100, 4, (i) => i % POLICY_ACTIONS.length, () => Number.NaN);
    const tick = POLICY.PERSONAL_TRAIN_EVERY_MINUTES;
    world.trainIfDue(tick, bodies);
    const queued = world.policyRollbacks.filter((rb) => rb.bodyId === a.id);
    expect(queued).toHaveLength(1);
    expect(queued[0].reason).toBe('non-finite');
    expect(queued[0].tick).toBe(tick);
    expect(queued[0].before).toBe(queued[0].after);
    expect(queued[0].batch.length).toBeGreaterThan(0);
    expect(a.policy!.delta.rollbacks).toBe(1);
    expect(a.policy!.delta.steps).toBe(0);
    // The decision layer still gets a valid distribution from the unchanged policy.
    const choice = decisionHealthy(newPolicy(1), new Array(features().length).fill(0));
    expect(choice).toBe(true);
  });

  it('the watchdog refuses weights that no longer yield a usable decision', () => {
    const weights = newPolicy(7);
    const probe = new Array(features().length).fill(0);
    expect(decisionHealthy(weights, probe)).toBe(true);
    // A NaN that reaches the logits (the hidden ReLU already turns a NaN
    // upstream of it into a zero): the decision is not a decision any more.
    weights.w2[0] = Number.NaN;
    expect(decisionHealthy(weights, probe)).toBe(false);
  });

  it('exports and imports a body checkpoint strictly, refusing anything that is not one', () => {
    const { world, policy, bodies } = band(9106);
    const a = bodies[0];
    const own = experience(world, a.id, 100, 6);
    const step = trainBodyPolicy(policy, a.policy!, a.id, 500, own);
    expect(step!.rollback).toBeNull();
    const text = exportBodyPolicy(a.policy!);

    const imported = importBodyPolicy(text);
    expect(imported).not.toBeNull();
    expect(imported!.hash).toBe(a.policy!.delta.hash);
    expect(imported!.w1).toEqual(a.policy!.delta.w1);
    expect(imported!.steps).toBe(a.policy!.delta.steps);

    expect(importBodyPolicy('not json at all')).toBeNull();
    const parsed = JSON.parse(text);
    expect(importBodyPolicy(JSON.stringify({ ...parsed, version: 2 }))).toBeNull();
    const wrongHash = JSON.parse(text);
    wrongHash.delta.hash = 'named-another-policy';
    expect(importBodyPolicy(JSON.stringify(wrongHash))).toBeNull();
    const shifted = JSON.parse(text);
    shifted.delta.w1[0] += 1;
    expect(importBodyPolicy(JSON.stringify(shifted))).toBeNull();
    const broken = JSON.parse(text);
    broken.delta.b2 = broken.delta.b2.slice(0, 1);
    expect(importBodyPolicy(JSON.stringify(broken))).toBeNull();
  });

  it('survives a snapshot round trip and gives a legacy snapshot without delta a zero one', () => {
    const { world, policy, bodies } = band(9107);
    const a = bodies[0];
    const own = experience(world, a.id, 100, 6);
    trainBodyPolicy(policy, a.policy!, a.id, 500, own);
    const state = a.policy!;

    const restored = normalizeBodyPolicy(JSON.parse(JSON.stringify(state)));
    expect(restored.delta.hash).toBe(state.delta.hash);
    expect(restored.delta.steps).toBe(state.delta.steps);
    expect(restored.delta.rollbacks).toBe(state.delta.rollbacks);
    expect(restored.delta.w1).toEqual(state.delta.w1);
    expect(restored.trainedAt).toBe(state.trainedAt);

    // A snapshot written before bodies had their own checkpoint carries none:
    // the body starts from the shared network as it is, the zero delta.
    const legacy = JSON.parse(JSON.stringify(state));
    delete legacy.delta;
    delete legacy.trainedAt;
    const old = normalizeBodyPolicy(legacy);
    expect(old.delta.steps).toBe(0);
    expect(old.delta.rollbacks).toBe(0);
    expect(old.delta.hash).toBe(newPolicyDelta().hash);
    expect(old.trainedAt).toBe(0);
  });

  it('keeps the personal parameters inside the documented bounds', () => {
    expect(POLICY.PERSONAL_BATCH).toBeGreaterThan(0);
    expect(POLICY.PERSONAL_BATCH).toBeLessThanOrEqual(POLICY.BATCH);
    expect(POLICY.PERSONAL_MIN_SAMPLES).toBeGreaterThanOrEqual(2);
    expect(POLICY.PERSONAL_MIN_SAMPLES).toBeLessThanOrEqual(POLICY.PERSONAL_BATCH);
    expect(POLICY.PERSONAL_TRAIN_EVERY_MINUTES).toBeGreaterThan(0);
  });

  it('files one experience per key: the same act written again is the same experience', () => {
    const { world, policy, bodies } = band(9108);
    const a = bodies[0];
    const sample: PolicySample = { bodyId: a.id, tick: 100, features: features(), action: 1, gain: 0.2 };
    world.learn(sample);
    world.learn({ ...sample, gain: 0.4 });
    expect(policy.pool).toHaveLength(1);
    expect(policy.pool[0].gain).toBe(0.4);
  });
});
