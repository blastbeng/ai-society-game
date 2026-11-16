// What a band learns from its own life — the S5 unit's claim measured, not asserted.
//
//   npx tsx scripts/measure-policy.ts --days 30 --seeds 1234,42
//
// The band is stepped exactly as the server steps it (`createRuntime` +
// `stepRuntime`, the policy handed to the body layer by the same line the tick
// uses), no model and no gateway are involved, and nothing here is authored:
// the script asks the world what its people lived and counts it.
//
// What it prints per seed:
//   - the shared policy: training steps, weight hash before/after, the spread of
//     what the last batch gave, the size of the training pool;
//   - what the bodies did with their quiet time, per verb, from the experiences
//     the pool holds (never from a table of behaviours), and **what each verb
//     actually gave**: if the four verbs gave the same, the policy has nothing to
//     learn and these numbers say so instead of hiding it behind a moving hash;
//   - per body: its quiet acts, the outcomes measured, the mean gain of its first
//     window and of everything since, and the verdict — "learning demonstrated"
//     only when its own life proves it, "not yet" otherwise;
//   - how many bodies diverge (distinct first/last pairs), which is what "one
//     architecture, many histories" means in numbers;
//   - the CPU cost per simulated day.
//
// A policy that never moves its weights, or a band where every body has the same
// pair, is a defect of the mechanism: the script prints the numbers and does not
// smooth them.

import { POLICY, POLICY_VERBS, WORLD, freshWorldPolicy, learningOf, type Body, type PolicyRecord } from '@ais/world';
import { createRuntime, policySummary, stepRuntime } from '../apps/server/src/sim';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const DAYS = Number(arg('days', '30'));
const SEEDS = arg('seeds', '1234').split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n));
/**
 * Simulated minutes one step of this harness covers (the server's own tick is
 * 0.05). The band's step is cut at `BODY.MAX_STEP_MINUTES`, so a 4-minute step is
 * the same world cut coarser — the cadence of the policy is in simulated
 * minutes, so the numbers it prints are the ones the deployment produces.
 */
const STEP_MINUTES = Number(arg('step', '4'));

function mean(values: number[]): number {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
}

function report(seed: number): void {
  const rt = createRuntime({
    id: `measure-${seed}`, name: `measure-${seed}`, seed, owner_id: 'measure',
    tick: 0, speed: 1, paused: 0, sim_state: '{}', created_at: 0, updated_at: 0,
  });
  const start: PolicyRecord = freshWorldPolicy(seed);
  const end = DAYS * WORLD.MINUTES_PER_DAY;
  const started = Date.now();
  for (let tick = 0; tick < end; tick += STEP_MINUTES) {
    rt.row.tick = tick;
    stepRuntime(rt);
  }
  const seconds = (Date.now() - started) / 1000;
  const policy = rt.sim.policy;
  const alive = rt.sim.bodies.filter((b: Body) => !b.cause);

  // What the bodies did with the time nothing was failing: from the experiences
  // the trainer was actually given, one count per verb of the closed vocabulary,
  // and the mean gain of each verb — the signal the gradient is entitled to use.
  // If every verb gave the same, the policy has nothing to learn and the numbers
  // say so instead of hiding it behind a moving hash.
  const perVerb = new Map<string, number>();
  const verbGains = new Map<string, number[]>();
  for (const sample of policy.pool) {
    const verb = POLICY_VERBS[sample.action] ?? '?';
    perVerb.set(verb, (perVerb.get(verb) ?? 0) + 1);
    const list = verbGains.get(verb) ?? [];
    list.push(sample.gain);
    verbGains.set(verb, list);
  }
  const verbGain = Object.fromEntries([...verbGains.entries()]
    .map(([verb, list]) => [verb, Number(mean(list).toFixed(4))] as const)
    .sort((a, b) => b[1] - a[1]));
  const gains = policy.pool.map((s) => s.gain);

  const verdicts = alive.map((b) => ({ body: b, verdict: learningOf(b.policy!) }));
  const demonstrated = verdicts.filter((v) => v.verdict.demonstrated);
  const notYet = verdicts.filter((v) => !v.verdict.demonstrated);
  const pairs = new Set(verdicts.map((v) => `${v.verdict.first.toFixed(3)}|${v.verdict.recent.toFixed(3)}`));
  const acts = verdicts.map((v) => v.verdict.acts);

  console.log(JSON.stringify({
    seed,
    days: Number((rt.row.tick / WORLD.MINUTES_PER_DAY).toFixed(1)),
    cpuSeconds: Number(seconds.toFixed(1)),
    cpuSecondsPerDay: Number((seconds / Math.max(1, rt.row.tick / WORLD.MINUTES_PER_DAY)).toFixed(2)),
    people: alive.length,
    peopleAtStart: rt.sim.bodies.length,
    steps: policy.steps,
    hashAtStart: start.hash,
    hashAtEnd: policy.hash,
    weightsMoved: policy.hash !== start.hash,
    lastSpread: Number(policy.advantage.toFixed(4)),
    pool: policy.pool.length,
    poolWindow: POLICY.POOL,
    batch: POLICY.BATCH,
    cadenceMinutes: POLICY.TRAIN_EVERY_MINUTES,
    gainsMean: Number(mean(gains).toFixed(4)),
    gainsPositive: gains.filter((g) => g > 0).length,
    gainsNegative: gains.filter((g) => g < 0).length,
    verbs: Object.fromEntries([...perVerb.entries()].sort((a, b) => b[1] - a[1])),
    verbGain,
    quietActs: policySummary(rt).acts,
    demonstrated: demonstrated.length,
    notYet: notYet.length,
    verdicts: verdicts.slice(0, 6).map((v) => ({
      body: v.body.id,
      acts: v.verdict.acts,
      outcomes: v.verdict.samples,
      first: Number(v.verdict.first.toFixed(4)),
      recent: Number(v.verdict.recent.toFixed(4)),
      se: Number(v.verdict.se.toFixed(4)),
      verdict: v.verdict.verdict,
    })),
    // One architecture, many histories: how many different (before, after) pairs
    // the band really produced. A single pair across every body would be a defect.
    distinctOutcomes: pairs.size,
    actsMin: acts.length ? Math.min(...acts) : 0,
    actsMax: acts.length ? Math.max(...acts) : 0,
    stepsCeiling: Math.ceil(rt.row.tick / POLICY.TRAIN_EVERY_MINUTES),
  }));
}

for (const seed of SEEDS) report(seed);
