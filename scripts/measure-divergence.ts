// Two individuals of one architecture and different histories — the S5 clause
// measured, not asserted (issue #16).
//
//   npx tsx scripts/measure-divergence.ts --days 30 --seeds 1234,7,20260101
//
// A band is stepped exactly as the server steps it (`createRuntime` +
// `stepRuntime`), gateway off (no model and no network are involved). Every
// living body has its own `PolicyDelta` on the one shared network (session 158).
//
// The probe asks the same question of every pair: the same situation vector,
// chosen as the band's own mean latest situation (the mean over each living
// body's most recent experience in the training pool), plus a fixed neutral
// situation (`water 0.5, energy 0.5`) for comparability with the checkpoint
// harness. For each body the effective weights are `shared + delta`; its action
// distribution is `forward(effective, situation, POLICY.EXPLORE).probs`. The
// distance between two bodies is the total variation distance
// `0.5 · Σ |pᵢ − qᵢ|` — 0 for identical, 1 for disjoint.
//
// What it prints per seed:
//   - the probe situations and the bodies (age, camp, reserve, mean measured
//     gain, personal steps, delta hash);
//   - per pair: the two action distributions at the band probe, the total
//     variation distance at both probes, the age gap, whether they share a camp
//     and their gaps in reserve and measured gain;
//   - the aggregate: mean / median / min / max pair distance, the shared control
//     (zero delta on both sides, distance 0 by construction), a 95 % confidence
//     interval of the mean pair distance by bootstrap over the bodies
//     (deterministic PRNG), and the verdict — `divergence demonstrated` only
//     when the interval excludes zero.
//
// Nothing here is authored and nothing is written: the script asks the world
// what its people lived and counts it.

import {
  POLICY_ACTIONS, POLICY_FEATURES, effectiveWeights, forward, totalVariation,
  type PolicyRecord, type PolicySample,
} from '@ais/policy';
import {
  POLICY, WORLD, ageYearsAt, learningOf, reserveFraction, situationVector,
  type Body, type BodyPolicyState,
} from '@ais/world';
import { createRuntime, stepRuntime } from '../apps/server/src/sim';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const DAYS = Math.max(1, Number(arg('days', '30')));
const SEEDS = arg('seeds', '1234,7,20260101')
  .split(',')
  .map((s) => Number(s.trim()))
  .filter((n) => Number.isFinite(n));
const STEP_MINUTES = Math.max(1, Number(arg('step', '4')));
const BOOTSTRAP = Math.max(200, Number(arg('bootstrap', '2000')));

const round = (value: number, digits: number): number => {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
};
const rounds = (values: number[], digits: number): number[] => values.map((v) => round(v, digits));
const mean = (values: number[]): number =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
const median = (values: number[]): number => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

/** Deterministic 32-bit PRNG for the bootstrap only: no clock, no Math.random. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Mean pair distance over the distinct body indices present in one resample. */
function meanPairDistance(probs: number[][], ids: number[]): number {
  const unique = [...new Set(ids)];
  if (unique.length < 2) return 0;
  let sum = 0;
  let pairs = 0;
  for (let i = 0; i < unique.length; i++) {
    for (let j = i + 1; j < unique.length; j++) {
      sum += totalVariation(probs[unique[i]], probs[unique[j]]);
      pairs += 1;
    }
  }
  return pairs ? sum / pairs : 0;
}

/** 95 % percentile interval of the mean pair distance, resampling bodies. */
function bootstrapMean(probs: number[][], resamples: number, seed: number): [number, number] {
  if (probs.length < 2) return [0, 0];
  const next = mulberry32(seed);
  const means: number[] = [];
  for (let b = 0; b < resamples; b++) {
    const draw: number[] = [];
    for (let i = 0; i < probs.length; i++) draw.push(Math.floor(next() * probs.length));
    if (new Set(draw).size < 2) continue;
    means.push(meanPairDistance(probs, draw));
  }
  if (!means.length) return [0, 0];
  means.sort((a, b) => a - b);
  const at = (q: number): number => means[Math.min(means.length - 1, Math.max(0, Math.floor(q * (means.length - 1))))];
  return [at(0.025), at(0.975)];
}

interface Person {
  body: Body;
  state: BodyPolicyState;
  id: string;
  ageYears: number;
  campId: string | null;
  reserve: number;
  energy: number;
  storeKcal: number;
  gain: number;
  outcomes: number;
  deltaSteps: number;
  deltaHash: string;
  probs: number[];
  probsNeutral: number[];
}

function report(seed: number): void {
  const rt = createRuntime({
    id: `measure-div-${seed}`, name: `measure-div-${seed}`, seed, owner_id: 'measure',
    tick: 0, speed: 1, paused: 0, sim_state: '{}', created_at: 0, updated_at: 0,
  });
  const end = DAYS * WORLD.MINUTES_PER_DAY;
  const started = Date.now();
  for (let tick = 0; tick < end; tick += STEP_MINUTES) {
    rt.row.tick = tick;
    stepRuntime(rt);
  }
  const seconds = (Date.now() - started) / 1000;
  const tick = rt.row.tick;
  const policy: PolicyRecord = rt.sim.policy;
  const living: Body[] = rt.sim.bodies.filter((b: Body) => !b.cause && b.policy
    && (b.policy as BodyPolicyState).delta.steps > 0);

  // The band's own mean latest situation: one latest sample per living body
  // from the shared pool, averaged feature by feature. It is one vector asked of
  // everybody, so the difference between two answers cannot be the situation.
  const latest = new Map<string, PolicySample>();
  for (const sample of policy.pool) {
    const prev = latest.get(sample.bodyId);
    if (!prev || sample.tick >= prev.tick) latest.set(sample.bodyId, sample);
  }
  const mealFeatures: number[][] = [];
  for (const body of living) {
    const sample = latest.get(body.id);
    if (sample) mealFeatures.push(sample.features);
  }
  const bandProbe: number[] = new Array(POLICY_FEATURES.length).fill(0);
  if (mealFeatures.length) {
    for (const features of mealFeatures) {
      for (let f = 0; f < bandProbe.length; f++) bandProbe[f] += features[f];
    }
    for (let f = 0; f < bandProbe.length; f++) bandProbe[f] /= mealFeatures.length;
  } else {
    bandProbe.splice(0, bandProbe.length, ...situationVector({ water: 0.5, energy: 0.5 }));
  }
  const neutralProbe = situationVector({ water: 0.5, energy: 0.5 });

  const sharedBand = forward(policy, bandProbe, POLICY.EXPLORE).probs;
  const sharedNeutral = forward(policy, neutralProbe, POLICY.EXPLORE).probs;

  const people: Person[] = living.map((body) => {
    const state = body.policy as BodyPolicyState;
    const verdict = learningOf(state);
    return {
      body,
      state,
      id: body.id,
      ageYears: ageYearsAt(body, tick),
      campId: body.campId ?? null,
      reserve: reserveFraction(body),
      energy: body.energyKcal,
      storeKcal: body.storeKcal,
      gain: state.laterN > 0 ? verdict.recent : state.firstN > 0 ? verdict.first : 0,
      outcomes: verdict.samples,
      deltaSteps: state.delta.steps,
      deltaHash: state.delta.hash,
      probs: forward(effectiveWeights(policy, state.delta), bandProbe, POLICY.EXPLORE).probs,
      probsNeutral: forward(effectiveWeights(policy, state.delta), neutralProbe, POLICY.EXPLORE).probs,
    };
  });

  const pairRows: Array<Record<string, unknown>> = [];
  const tvds: number[] = [];
  const tvdsNeutral: number[] = [];
  const sameCampTvds: number[] = [];
  for (let i = 0; i < people.length; i++) {
    for (let j = i + 1; j < people.length; j++) {
      const a = people[i];
      const b = people[j];
      const tvd = totalVariation(a.probs, b.probs);
      const tvdNeutral = totalVariation(a.probsNeutral, b.probsNeutral);
      tvds.push(tvd);
      tvdsNeutral.push(tvdNeutral);
      const sameCamp = a.campId != null && a.campId === b.campId;
      if (sameCamp) sameCampTvds.push(tvd);
      pairRows.push({
        a: a.id,
        b: b.id,
        tvd: round(tvd, 4),
        tvdNeutral: round(tvdNeutral, 4),
        probsA: rounds(a.probs, 4),
        probsB: rounds(b.probs, 4),
        ageGapYears: round(Math.abs(a.ageYears - b.ageYears), 2),
        sameCamp,
        reserveGap: round(Math.abs(a.reserve - b.reserve), 3),
        gainGap: round(Math.abs(a.gain - b.gain), 4),
      });
    }
  }

  const [ciLo, ciHi] = bootstrapMean(people.map((p) => p.probs), BOOTSTRAP, 0x51f15e ^ seed);
  const [ciLoNeutral, ciHiNeutral] = bootstrapMean(people.map((p) => p.probsNeutral), BOOTSTRAP, 0x51f15e ^ seed ^ 0x9e37);
  const closestAge = pairRows.length
    ? [...pairRows].sort((x, y) => (x.ageGapYears as number) - (y.ageGapYears as number)
      || String(x.a).localeCompare(String(y.a)) || String(x.b).localeCompare(String(y.b)))[0]
    : null;
  const bandDemonstrated = tvds.length > 0 && ciLo > 0;
  const neutralDemonstrated = tvdsNeutral.length > 0 && ciLoNeutral > 0;
  const demonstrated = bandDemonstrated || neutralDemonstrated;

  console.log(JSON.stringify({
    seed,
    days: round(tick / WORLD.MINUTES_PER_DAY, 1),
    cpuSeconds: round(seconds, 1),
    peopleLiving: rt.sim.bodies.filter((b: Body) => !b.cause).length,
    peopleWithPersonalStep: people.length,
    probe: {
      kind: 'band-mean latest situation, one vector asked of every body',
      sources: mealFeatures.length,
      vector: rounds(bandProbe, 4),
      featureOrder: POLICY_FEATURES,
    },
    neutralProbe: rounds(neutralProbe, 4),
    actions: POLICY_ACTIONS,
    sharedDistribution: rounds(sharedBand, 4),
    sharedNeutralDistribution: rounds(sharedNeutral, 4),
    sharedControlTvd: round(totalVariation(sharedBand, sharedBand), 2),
    sharedControlTvdNeutral: round(totalVariation(sharedNeutral, sharedNeutral), 2),
    bodies: people.map((p) => ({
      id: p.id,
      ageYears: round(p.ageYears, 2),
      campId: p.campId,
      reserve: round(p.reserve, 3),
      energyKcal: round(p.energy, 0),
      storeKcal: round(p.storeKcal, 0),
      meanGain: round(p.gain, 4),
      outcomes: p.outcomes,
      deltaSteps: p.deltaSteps,
      deltaHash: p.deltaHash,
      distribution: rounds(p.probs, 4),
      distributionNeutral: rounds(p.probsNeutral, 4),
    })),
    pairs: pairRows,
    summary: {
      bodies: people.length,
      pairs: pairRows.length,
      distinctDeltas: new Set(people.map((p) => p.deltaHash)).size,
      pairsThatDiffer: tvds.filter((d) => d > 0).length,
      sameCampPairs: sameCampTvds.length,
      meanTvdSameCamp: sameCampTvds.length ? round(mean(sameCampTvds), 6) : null,
      closestAgePair: closestAge ? {
        a: closestAge.a, b: closestAge.b, ageGapYears: closestAge.ageGapYears, tvd: closestAge.tvd,
      } : null,
      // Two probes, one question each: the band's mean latest situation (what
      // the band is actually facing) and one fixed neutral vector (the same
      // situation for everybody). Each carries its own interval and verdict;
      // the overall verdict is demonstrated only when an interval excludes zero.
      band: {
        probe: 'mean latest situation of the living band',
        meanTvd: round(mean(tvds), 6),
        medianTvd: round(median(tvds), 6),
        minTvd: tvds.length ? round(Math.min(...tvds), 6) : 0,
        maxTvd: tvds.length ? round(Math.max(...tvds), 6) : 0,
        ci95: [round(ciLo, 6), round(ciHi, 6)],
        verdict: bandDemonstrated ? 'divergence demonstrated' : 'divergence not demonstrated',
      },
      neutral: {
        probe: 'fixed neutral vector (water 0.5, energy 0.5, the rest 0)',
        meanTvd: round(mean(tvdsNeutral), 6),
        medianTvd: round(median(tvdsNeutral), 6),
        minTvd: tvdsNeutral.length ? round(Math.min(...tvdsNeutral), 6) : 0,
        maxTvd: tvdsNeutral.length ? round(Math.max(...tvdsNeutral), 6) : 0,
        ci95: [round(ciLoNeutral, 6), round(ciHiNeutral, 6)],
        verdict: neutralDemonstrated ? 'divergence demonstrated' : 'divergence not demonstrated',
      },
      verdict: demonstrated ? 'divergence demonstrated' : 'divergence not demonstrated',
      verdictRule: 'an interval of the mean pair total variation distance (95 % bootstrap over bodies) excludes zero',
    },
    parameters: {
      days: DAYS,
      stepMinutes: STEP_MINUTES,
      bootstrapResamples: BOOTSTRAP,
      explore: POLICY.EXPLORE,
      personalBatch: POLICY.PERSONAL_BATCH,
      personalMinSamples: POLICY.PERSONAL_MIN_SAMPLES,
      personalTrainEveryMinutes: POLICY.PERSONAL_TRAIN_EVERY_MINUTES,
      lr: POLICY.LR,
      features: POLICY_FEATURES.length,
      actions: POLICY_ACTIONS.length,
    },
  }));
}

for (const seed of SEEDS) report(seed);
