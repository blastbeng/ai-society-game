// The per-body policy checkpoint (S5, issue #15) — cost and behavior measured,
// not asserted.
//
//   npx tsx scripts/measure-checkpoint.ts --days 3 --seeds 1234
//
// A world is stepped exactly as the server steps it (`createRuntime` +
// `stepRuntime`), with the shared policy and the personal delta on top of it.
// Nothing here is authored and nothing is written: the script asks the world
// how much state one body's delta costs, how many bodies actually took a
// personal step, whether every delta hash agrees with its weights, what one
// decision costs on the overlay, what one personal step costs, and it
// demonstrates a refused step rolling back to the body's own last good weights
// while the shared network and every other body stay untouched.

import {
  POLICY, WORLD, bodyPolicyHash, decisionHealthy, exportBodyPolicy, normalizeBodyPolicy,
  situationVector, trainBodyPolicy, type Body, type BodyPolicyState,
} from '@ais/world';
import { effectiveWeights, forward, newPolicyDelta, policyHash, type PolicyRecord } from '@ais/policy';
import { createRuntime, policySummary, stepRuntime } from '../apps/server/src/sim';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const DAYS = Math.max(1, Number(arg('days', '3')));
const SEEDS = arg('seeds', '1234').split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n));
const STEP_MINUTES = Math.max(1, Number(arg('step', '4')));
const DECISIONS = 20_000;
const STEP_RUNS = 50;

const round = (value: number, digits: number): number => {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
};

const mean = (values: number[]): number =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;

const bytes = (text: string): number => Buffer.byteLength(text, 'utf8');

function report(seed: number): void {
  const rt = createRuntime({
    id: `measure-ckpt-${seed}`, name: `measure-ckpt-${seed}`, seed, owner_id: 'measure',
    tick: 0, speed: 1, paused: 0, sim_state: '{}', created_at: 0, updated_at: 0,
  });
  const end = DAYS * WORLD.MINUTES_PER_DAY;
  const started = Date.now();
  for (let tick = 0; tick < end; tick += STEP_MINUTES) {
    rt.row.tick = tick;
    stepRuntime(rt);
  }
  const seconds = (Date.now() - started) / 1000;
  const policy = rt.sim.policy;
  const alive: Body[] = rt.sim.bodies.filter((b: Body) => !b.cause && b.policy);
  const summary = policySummary(rt);
  const probe = situationVector({ water: 0.5, energy: 0.5 });

  const personalSteps = alive.reduce((sum, b) => sum + (b.policy as BodyPolicyState).delta.steps, 0);
  const rollbacks = alive.reduce((sum, b) => sum + (b.policy as BodyPolicyState).delta.rollbacks, 0);
  const moved = alive.filter((b) => (b.policy as BodyPolicyState).delta.steps > 0).length;
  const deltas = alive.map((b) => (b.policy as BodyPolicyState).delta);
  const deltaBytes = alive.map((b) => bytes(exportBodyPolicy(b.policy as BodyPolicyState)));
  const deltaHashOk = deltas.every((d) => d.hash === policyHash(d));
  const effectiveHashOk = alive.every((b) => {
    const state = b.policy as BodyPolicyState;
    return bodyPolicyHash(policy, state) === policyHash(effectiveWeights(policy, state.delta));
  });
  const decisionsOk = alive.every((b) => {
    const state = b.policy as BodyPolicyState;
    return decisionHealthy(effectiveWeights(policy, state.delta), probe);
  });

  // One decision's cost: the shared network alone against the overlay a body
  // actually decides with (`effectiveWeights(base, delta)` then `forward`).
  const sampleBody = alive.find((b) => (b.policy as BodyPolicyState).delta.steps > 0) ?? alive[0];
  const sampleDelta = sampleBody ? (sampleBody.policy as BodyPolicyState).delta : newPolicyDelta();
  const timeDecisions = (withDelta: boolean): number => {
    const t0 = process.hrtime.bigint();
    for (let i = 0; i < DECISIONS; i++) {
      const weights: Pick<PolicyRecord, 'w1' | 'b1' | 'w2' | 'b2'> = withDelta
        ? effectiveWeights(policy, sampleDelta)
        : policy;
      forward(weights, probe, POLICY.EXPLORE);
    }
    return Number(process.hrtime.bigint() - t0) / 1000 / DECISIONS;
  };
  const sharedUs = timeDecisions(false);
  const overlayUs = timeDecisions(true);

  // One personal step's cost: a copy of a real body state, stepped STEP_RUNS
  // times on its own experiences (or a synthetic batch of the documented floor
  // when the body has too few of its own).
  let personalStepUs = 0;
  if (sampleBody) {
    const state = sampleBody.policy as BodyPolicyState;
    const own = policy.pool.filter((s) => s.bodyId === sampleBody.id).map((s) => ({ ...s }));
    const work = own.length >= POLICY.PERSONAL_MIN_SAMPLES
      ? own
      : Array.from({ length: POLICY.PERSONAL_MIN_SAMPLES }, (_, i) => ({
          bodyId: sampleBody.id, tick: i, features: probe, action: i % 4, gain: 0.1,
        }));
    const copy = normalizeBodyPolicy(JSON.parse(JSON.stringify(state)));
    const t0 = process.hrtime.bigint();
    for (let i = 0; i < STEP_RUNS; i++) {
      copy.trainedAt = 0;
      trainBodyPolicy(policy, copy, sampleBody.id, 10_000 + i * POLICY.PERSONAL_TRAIN_EVERY_MINUTES, work);
    }
    personalStepUs = Number(process.hrtime.bigint() - t0) / 1000 / STEP_RUNS;
  }

  // The rollback demonstrated on a copy of a real body: a batch of measured
  // gains that are not numbers must restore that body's own last good weights
  // and touch nothing else.
  let rollbackDemo: Record<string, unknown> | null = null;
  if (sampleBody) {
    const state = normalizeBodyPolicy(JSON.parse(JSON.stringify(sampleBody.policy as BodyPolicyState)));
    state.trainedAt = 0;
    const before = bodyPolicyHash(policy, state);
    const sharedBefore = policyHash(policy);
    const deltaBefore = JSON.stringify({ ...state.delta, rollbacks: 0 });
    const nanOwn = Array.from({ length: POLICY.PERSONAL_MIN_SAMPLES }, (_, i) => ({
      bodyId: sampleBody.id, tick: 90_000 + i, features: probe, action: i % 4, gain: Number.NaN,
    }));
    const refused = trainBodyPolicy(policy, state, sampleBody.id, 200_000, nanOwn);
    rollbackDemo = {
      body: sampleBody.id,
      reason: refused?.rollback?.reason ?? null,
      before: refused?.rollback?.before ?? null,
      after: refused?.rollback?.after ?? null,
      hashRestored: bodyPolicyHash(policy, state) === before,
      weightsUnchanged: JSON.stringify({ ...state.delta, rollbacks: 0 }) === deltaBefore,
      sharedUntouched: policyHash(policy) === sharedBefore,
      rollbackCount: state.delta.rollbacks,
    };
  }

  console.log(JSON.stringify({
    seed,
    days: Number((rt.row.tick / WORLD.MINUTES_PER_DAY).toFixed(1)),
    cpuSeconds: round(seconds, 1),
    cpuSecondsPerDay: round(seconds / Math.max(1, rt.row.tick / WORLD.MINUTES_PER_DAY), 2),
    people: alive.length,
    peopleWithPersonalStep: moved,
    personalSteps,
    personalRollbacks: rollbacks,
    summaryPersonal: summary.personal,
    summaryRollbacks: summary.rollbacks,
    deltaBytesMean: Math.round(mean(deltaBytes)),
    deltaBytesMax: deltaBytes.length ? Math.max(...deltaBytes) : 0,
    sharedWeightsBytes: bytes(JSON.stringify({
      w1: policy.w1, b1: policy.b1, w2: policy.w2, b2: policy.b2,
    })),
    deltaHashConsistent: deltaHashOk,
    effectiveHashConsistent: effectiveHashOk,
    decisionsHealthy: decisionsOk,
    decisionMicroseconds: {
      shared: round(sharedUs, 3),
      withDelta: round(overlayUs, 3),
      overlay: round(overlayUs - sharedUs, 3),
    },
    personalStepMicroseconds: round(personalStepUs, 1),
    parameters: {
      personalBatch: POLICY.PERSONAL_BATCH,
      personalMinSamples: POLICY.PERSONAL_MIN_SAMPLES,
      personalTrainEveryMinutes: POLICY.PERSONAL_TRAIN_EVERY_MINUTES,
      batch: POLICY.BATCH,
      lr: POLICY.LR,
    },
    rollbackDemo,
  }));
}

for (const seed of SEEDS) report(seed);
