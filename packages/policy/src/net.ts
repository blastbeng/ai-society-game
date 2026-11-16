/**
 * One mind's policy: a small network that says which of the body's own
 * primitive actions it would take next, and that changes with what happened to
 * the body that took them.
 *
 * This file is the whole mechanism and nothing else: no world, no clock, no
 * randomness the world can see, no import at all. A policy is a pure function
 * of its weights and of the numbers a body's situation is described by, so the
 * same weights and the same situation always give the same distribution — which
 * is what makes a replay of the world draw the same lives.
 *
 * The constitution's shape is followed exactly: **one shared network**, and the
 * *individual features in input* (identity, history, needs, what it perceives)
 * are what make two people decide differently. There is no per-character branch
 * and no authored behaviour anywhere in this file; a policy that has lived
 * nothing is a tabula rasa, and every number in it came from a body's own
 * measured outcome.
 */

/**
 * The discretionary verbs. These are the actions a body takes when nothing it
 * needs is failing — the tier the reflexes leave to the mind. They are the
 * closed vocabulary of `body.ts` (`BodyAction`), never a cultural concept: the
 * policy orders a body's own action, it does not invent one.
 *
 *   idle     stand and look
 *   wander   walk somewhere in the home range
 *   forage   gather what grows under the feet
 *   shelter  stand out of the wind
 */
export const POLICY_ACTIONS = ['idle', 'wander', 'forage', 'shelter'] as const;
export type PolicyAction = (typeof POLICY_ACTIONS)[number];

/**
 * What a situation is described by, in this order. Every entry is a physical
 * quantity of the closed core — a fraction of a store, a light, a temperature, a
 * distance, a count of people — so the features carry no culture, no name and
 * no free text. The list is the *contract* between the body layer (which fills
 * it) and the network (which weighs it); a feature added here is a change of
 * the input layer and of every stored policy, and it is versioned by the length.
 */
export const POLICY_FEATURES = [
  /** Body water as a fraction of its own capacity. */
  'water',
  /** Glycogen (the store spent through the day) as a fraction of capacity. */
  'energy',
  /** Fat reserve as a fraction of capacity. */
  'reserve',
  /** Core temperature mapped from cold to warm, 0..1. */
  'warmth',
  /** Sleep pressure, 0..1. */
  'fatigue',
  /** Injury, 0..1. */
  'injury',
  /** Health, 0..1. */
  'health',
  /** How much light there is, 0..1. */
  'daylight',
  /** 1 at night, 0 by day: the eyes and the air change with it. */
  'night',
  /** 1 when it rains or snows. */
  'rain',
  /** Air temperature mapped from −20 °C to +35 °C, 0..1. */
  'airC',
  /** Wind speed mapped to 0..1 at 20 m/s. */
  'wind',
  /** Rain and standing water on the skin, 0..1. */
  'wetness',
  /** Canopy overhead, 0..1. */
  'shade',
  /** Windbreak of this place, 0..1. */
  'shelter',
  /** What grows on this tile (flora productivity), 0..1. */
  'foodHere',
  /** 1 when there is water this body could drink at its feet. */
  'waterHere',
  /** How far from home it stands, as a fraction of its own leash, 0..1. */
  'drift',
  /** How many people it holds in mind, mapped to 0..1 at six. */
  'known',
  /** The strongest trust it holds toward anyone it perceives, 0..1. */
  'trust',
  /** The strongest fear it holds toward anyone it perceives, 0..1. */
  'fear',
  /** How far it is from what it needs, 0..1. */
  'distress',
  /** Its own caution, 0..1: a disposition, not a role. */
  'caution',
  /** Its own endurance, 0..1. */
  'endurance',
  /** How many people stand within a huddle radius, mapped to 0..1. */
  'company',
  /** Records it holds (what it has worked out), mapped to 0..1 at eight. */
  'techniques',
  /** 1 for a female body, 0 for a male one: the body's own biology. */
  'female',
  /** Shared warmth with the bodies around, 0..1. */
  'crowding',
] as const;

export type PolicyFeature = (typeof POLICY_FEATURES)[number];

/** The shape of one policy: the sizes of the three layers, in one place. */
export const POLICY_SHAPE = {
  features: POLICY_FEATURES.length,
  /** Hidden units: enough for an interaction of a few features, small enough to train on a CPU. */
  hidden: 12,
  actions: POLICY_ACTIONS.length,
} as const;

/**
 * One experience, exactly as the constitution asks for it:
 * `(situation, action, outcome, gain)` with a tick and a provenance.
 *
 * An experience is *the body's own*: it was that body's situation, that body's
 * act, that body's measured outcome. It is not a record of the world (the
 * chronicle is), and it is not knowledge (a technique is): it is what the mind
 * is trained on, and it is kept in the policy's training pool with the id of
 * the body that lived it so that a step can say where its samples came from.
 */
export interface PolicySample {
  /** Which body lived it. Provenance, never a feature. */
  bodyId: string;
  /** The simulated minute the act was taken. */
  tick: number;
  /** The situation, in `POLICY_FEATURES` order. */
  features: number[];
  /** Index into `POLICY_ACTIONS`. */
  action: number;
  /**
   * What the act gave, measured on the body's own stores per simulated hour:
   * positive for what it gained, negative for what it spent or lost.
   */
  gain: number;
}

/**
 * The weights, and everything a replay must have to produce the same lives.
 *
 * `w1`/`b1` are the input layer (features → hidden, row-major by hidden unit),
 * `w2`/`b2` the output layer (hidden → actions). The arrays are plain numbers so
 * that a snapshot is JSON and a digest is a hash, not a binary format.
 */
export interface PolicyRecord {
  w1: number[];
  b1: number[];
  w2: number[];
  b2: number[];
  /**
   * The running mean of what this policy's acts have given; `gain − baseline` is
   * the advantage of a sample. Without a baseline the gradient chases the level
   * of the reward instead of the difference between actions.
   *
   * It is **one number, not one per action**, and that is not a simplification: a
   * baseline that depends on the action is not a baseline. With `B_a = Q(a)` the
   * estimate becomes `Σ π_a (Q_a − Q_a) ∇log π_a = 0` — the gradient of a policy is
   * then exactly zero whatever that policy is, so the mind stops learning and
   * stays wherever noise last pushed it. Measured in session 49 with per-action
   * baselines: each tracked its own verb's mean (+0.67 for gathering against a
   * real +0.35, −0.45 for wandering against −0.23), the advantage collapsed to
   * nothing, and the band's shared policy drifted onto the *worst* verb and froze
   * there for the rest of the run.
   */
  baseline: number;
  /** How many training steps have really changed the weights. */
  steps: number;
  /** A stable digest of the weights (quantised), for the snapshot and the journal. */
  hash: string;
  /** The hash the last accepted step started from. */
  prevHash: string;
  /** Mean absolute advantage of the last batch: the spread of what the acts gave. */
  advantage: number;
  /** The simulated minute of the last step. */
  trainedAt: number;
  /** Experiences the trainer draws from, newest last (a training window, see `POLICY.POOL`). */
  pool: PolicySample[];
}

/** Deterministic 32-bit generator: init only, no clock, no `Math.random`. */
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

/** FNV-1a over the quantised weights: a hash a snapshot can carry as text. */
function fnv(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  let h2 = 0x9e3779b9;
  for (let i = text.length - 1; i >= 0; i--) {
    h2 ^= text.charCodeAt(i);
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return (h >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

/**
 * The digest of a policy: the weights, quantised to a millionth, in a fixed
 * order. Two policies that decide the same way hash the same, and a step that
 * moved nothing is visible as an unchanged hash.
 */
export function policyHash(rec: Pick<PolicyRecord, 'w1' | 'b1' | 'w2' | 'b2'>): string {
  const parts: string[] = [];
  for (const arr of [rec.w1, rec.b1, rec.w2, rec.b2]) {
    for (const v of arr) parts.push(Math.round(v * 1e6).toString(36));
  }
  return fnv(parts.join(','));
}

/**
 * A policy that has lived nothing: small weights drawn from the seed alone.
 *
 * The draw is the *identity of the world*, not of a person: two bodies of the
 * same world start from the same tabula rasa and diverge because their
 * situations and their outcomes differ. Nothing here is a behaviour — the
 * softmax of small zero-mean weights is close to uniform, which is exactly what
 * an empty mind should propose.
 */
export function newPolicy(seed: number): PolicyRecord {
  const next = mulberry32((seed ^ 0x5f356495) >>> 0);
  const { features, hidden, actions } = POLICY_SHAPE;
  const w1: number[] = [];
  const b1: number[] = [];
  const w2: number[] = [];
  const b2: number[] = [];
  const spread = 0.6;
  for (let h = 0; h < hidden; h++) {
    for (let f = 0; f < features; f++) w1.push((next() * 2 - 1) * spread);
    b1.push(0);
  }
  for (let a = 0; a < actions; a++) {
    for (let h = 0; h < hidden; h++) w2.push((next() * 2 - 1) * spread);
    b2.push(0);
  }
  const rec: PolicyRecord = {
    w1,
    b1,
    w2,
    b2,
    baseline: 0,
    steps: 0,
    hash: '',
    prevHash: '',
    advantage: 0,
    trainedAt: 0,
    pool: [],
  };
  rec.hash = policyHash(rec);
  rec.prevHash = rec.hash;
  return rec;
}

/** The raw softmax of the logits: what the weights say, before anything is mixed in. */
function softmaxOf(
  rec: Pick<PolicyRecord, 'w1' | 'b1' | 'w2' | 'b2'>,
  features: readonly number[],
): { hidden: number[]; soft: number[] } {
  const { features: nf, hidden: nh, actions: na } = POLICY_SHAPE;
  if (features.length !== nf) throw new Error(`policy: expected ${nf} features, got ${features.length}`);
  const hidden: number[] = new Array(nh);
  for (let h = 0; h < nh; h++) {
    let sum = rec.b1[h];
    const row = h * nf;
    for (let f = 0; f < nf; f++) sum += rec.w1[row + f] * features[f];
    // ReLU: a zero is a feature the mind is not using, not a missing value.
    hidden[h] = sum > 0 ? sum : 0;
  }
  const logits: number[] = new Array(na);
  let max = -Infinity;
  for (let a = 0; a < na; a++) {
    let sum = rec.b2[a];
    const row = a * nh;
    for (let h = 0; h < nh; h++) sum += rec.w2[row + h] * hidden[h];
    logits[a] = sum;
    if (sum > max) max = sum;
  }
  const soft: number[] = new Array(na);
  let total = 0;
  for (let a = 0; a < na; a++) {
    const e = Math.exp(logits[a] - max);
    soft[a] = e;
    total += e;
  }
  for (let a = 0; a < na; a++) soft[a] /= total;
  return { hidden, soft };
}

/**
 * One forward pass: the hidden layer and the distribution the mind decides with.
 *
 * That distribution is a **mixture**: `(1 − explore) · softmax(z) + explore / n`.
 * The mixture is not decoration and not a tuning trick. A softmax alone has a
 * fixed point at a point mass — as one verb's probability `p` reaches 1 its own
 * gradient `(1 − p)` vanishes, so the mind stops trying the others *and* stops
 * learning at all; a band stepped for thirty simulated days ended with exactly
 * one verb in its training pool and 256 experiences of it. Mixing in a small
 * uniform floor does two things at once and with one number: it keeps every verb
 * of the body's own repertoire reachable whatever the weights believe, and it
 * keeps `log π` finite at saturation so the gradient never dies. `explore` comes
 * from the world's documented parameters; this file still knows no world.
 */
export function forward(
  rec: Pick<PolicyRecord, 'w1' | 'b1' | 'w2' | 'b2'>,
  features: readonly number[],
  explore: number,
): { hidden: number[]; probs: number[] } {
  // A caller that forgets the floor would otherwise get a silent NaN throughout:
  // the mixture is part of the contract, so a missing number is an error.
  if (!Number.isFinite(explore)) throw new Error('policy: forward needs a finite explore share');
  const { hidden, soft } = softmaxOf(rec, features);
  const floor = Math.min(1, Math.max(0, explore)) / soft.length;
  const probs = soft.map((p) => (1 - Math.min(1, Math.max(0, explore))) * p + floor);
  return { hidden, probs };
}

/** The verb the policy would take: the most probable, ties broken by order. */
export function argmax(probs: readonly number[]): number {
  let best = 0;
  for (let i = 1; i < probs.length; i++) if (probs[i] > probs[best]) best = i;
  return best;
}

/**
 * Sample the distribution with a number in [0, 1) the body layer draws from its
 * own identity and clock. The policy explores because a mind that never tries
 * the other thing never learns what the other thing gives.
 */
export function sample(probs: readonly number[], u: number): number {
  let acc = 0;
  for (let i = 0; i < probs.length; i++) {
    acc += probs[i];
    if (u < acc) return i;
  }
  return probs.length - 1;
}

/** What one training step did. */
export interface PolicyStep {
  /** Samples the step was taken on. */
  samples: number;
  /** Mean absolute advantage of the batch: how much the acts differed from each other. */
  advantage: number;
  /** The hash before and after, for the journal. */
  before: string;
  after: string;
  /** True when the step was thrown away because the update diverged. */
  rejected: boolean;
}

/** Bounds a weight may not cross: past them the mind is not learning, it is exploding. */
const WEIGHT_MAX = 1e4;

/** The smallest advantage spread a batch is normalised by: no division by zero. */
const ADVANTAGE_FLOOR = 1e-9;

/** What one step is tuned by, every number supplied by the world's parameters. */
export interface PolicyTrainOptions {
  /** How far a step of the normalised gradient moves the weights. */
  lr: number;
  /** Time constant, in samples, of the running gain baseline. */
  baselineTau: number;
  /**
   * The share of the decision left to chance — the same number `forward` mixes
   * in, and it must be the same one, or the gradient is taken through a policy
   * the body does not use.
   */
  explore: number;
}

/**
 * One step of the policy gradient (REINFORCE with a running baseline).
 *
 * For each sample the gradient of `advantage · log π(a|s)` is taken through the
 * mixed policy, the softmax and the ReLU; the step is the mean over the batch.
 * The update is local, deterministic and small, and the step is **reversible on
 * evidence**: if any weight comes out non-finite or past `WEIGHT_MAX` the weights
 * are put back exactly as they were and the step is reported as rejected, which
 * is the rollback the constitution asks for — the last good checkpoint is what
 * the body keeps deciding with.
 */
export function train(
  rec: PolicyRecord,
  samples: readonly PolicySample[],
  options: PolicyTrainOptions,
): PolicyStep {
  const { lr, baselineTau } = options;
  const explore = Math.min(1, Math.max(0, options.explore));
  const before = rec.hash;
  if (!samples.length) {
    return { samples: 0, advantage: 0, before, after: before, rejected: false };
  }
  const { features: nf, hidden: nh, actions: na } = POLICY_SHAPE;
  const keep = {
    w1: rec.w1.slice(),
    b1: rec.b1.slice(),
    w2: rec.w2.slice(),
    b2: rec.b2.slice(),
    baseline: rec.baseline,
  };
  const dW1 = new Array(nf * nh).fill(0);
  const dB1 = new Array(nh).fill(0);
  const dW2 = new Array(na * nh).fill(0);
  const dB2 = new Array(na).fill(0);
  // The advantage of a sample is what its act gave above what the policy's acts
  // give on average, and the batch is normalised by the mean size of that
  // difference. The gain of the world is measured in fractions of a store per
  // hour — a few thousandths — so without the normalisation the same learning
  // rate would mean a different step in every situation. Normalised, a step is a
  // step of the weights and `lr` is a number a session can reason about.
  let advantageSum = 0;
  for (const sample of samples) advantageSum += Math.abs(sample.gain - rec.baseline);
  const spread = Math.max(ADVANTAGE_FLOOR, advantageSum / samples.length);
  for (const sample of samples) {
    const { hidden, soft } = softmaxOf(rec, sample.features);
    const raw = sample.gain - rec.baseline;
    const advantage = raw / spread;
    // The baseline follows what the policy's acts give, with a slow time constant
    // and *without* knowing which action gave it: the reference is the level of
    // the reward, and what is learned is which act is above or below that level.
    rec.baseline += (sample.gain - rec.baseline) / baselineTau;
    // The gradient of `log π(a|s)` where π is the *mixed* policy the body decides
    // with: π = (1 − explore)·soft + explore/n, so
    //   d log π(a)/dz_b = (1 − explore) · soft_b · (δ_ab − soft_a) / π(a).
    // Dividing by π(a) is what keeps the step alive when the weights are sure:
    // with a floor, π(a) never reaches zero, so no verb becomes unlearnable.
    const taken = (1 - explore) * soft[sample.action] + explore / na;
    const dz = new Array(na).fill(0);
    if (taken > 1e-12) {
      const factor = advantage * (1 - explore) / taken;
      for (let a = 0; a < na; a++) {
        dz[a] = factor * soft[a] * ((a === sample.action ? 1 : 0) - soft[sample.action]);
      }
    }
    for (let a = 0; a < na; a++) {
      dB2[a] += dz[a];
      const row = a * nh;
      for (let h = 0; h < nh; h++) dW2[row + h] += dz[a] * hidden[h];
    }
    const dh = new Array(nh).fill(0);
    for (let h = 0; h < nh; h++) {
      let sum = 0;
      for (let a = 0; a < na; a++) sum += rec.w2[a * nh + h] * dz[a];
      // ReLU's own derivative: a unit that did not fire learns nothing.
      dh[h] = hidden[h] > 0 ? sum : 0;
    }
    for (let h = 0; h < nh; h++) {
      dB1[h] += dh[h];
      const row = h * nf;
      for (let f = 0; f < nf; f++) dW1[row + f] += dh[h] * sample.features[f];
    }
  }
  const scale = lr / samples.length;
  for (let i = 0; i < dW1.length; i++) rec.w1[i] = rec.w1[i] + scale * dW1[i];
  for (let i = 0; i < dB1.length; i++) rec.b1[i] = rec.b1[i] + scale * dB1[i];
  for (let i = 0; i < dW2.length; i++) rec.w2[i] = rec.w2[i] + scale * dW2[i];
  for (let i = 0; i < dB2.length; i++) rec.b2[i] = rec.b2[i] + scale * dB2[i];
  const healthy = [...rec.w1, ...rec.b1, ...rec.w2, ...rec.b2].every((v) => Number.isFinite(v) && Math.abs(v) <= WEIGHT_MAX);
  if (!healthy) {
    rec.w1 = keep.w1;
    rec.b1 = keep.b1;
    rec.w2 = keep.w2;
    rec.b2 = keep.b2;
    rec.baseline = keep.baseline;
    rec.hash = before;
    rec.prevHash = before;
    return { samples: samples.length, advantage: advantageSum / samples.length, before, after: before, rejected: true };
  }
  rec.steps += 1;
  rec.prevHash = before;
  rec.hash = policyHash(rec);
  rec.advantage = advantageSum / samples.length;
  return { samples: samples.length, advantage: rec.advantage, before, after: rec.hash, rejected: false };
}


/**
 * The features as the numbers the network reads: clamped to the range each one
 * is documented in, so a body standing in a storm or a flame front can never
 * push an input past what the weights were trained on.
 */
export function featureVector(values: Partial<Record<PolicyFeature, number>>): number[] {
  const out: number[] = new Array(POLICY_FEATURES.length);
  for (let i = 0; i < POLICY_FEATURES.length; i++) {
    const raw = values[POLICY_FEATURES[i]] ?? 0;
    out[i] = Number.isFinite(raw) ? (raw > 1 ? 1 : raw < 0 ? 0 : raw) : 0;
  }
  return out;
}

/**
 * A record read back from a snapshot. The shape is checked, never trusted: a
 * snapshot written by another build, a truncated array or a NaN leaves a policy
 * that is exactly the seed's, so a world never comes back with a mind it cannot
 * explain. This is a *gate*, not a repair: what does not fit is not used.
 */
export function normalizePolicy(raw: unknown, seed: number): PolicyRecord {
  const fresh = newPolicy(seed);
  if (!raw || typeof raw !== 'object') return fresh;
  const r = raw as Partial<PolicyRecord>;
  const { features, hidden, actions } = POLICY_SHAPE;
  const sizes: Array<[unknown, number]> = [
    [r.w1, hidden * features],
    [r.b1, hidden],
    [r.w2, actions * hidden],
    [r.b2, actions],
  ];
  for (const [arr, n] of sizes) {
    if (!Array.isArray(arr) || arr.length !== n || !arr.every((v) => typeof v === 'number' && Number.isFinite(v))) {
      return fresh;
    }
  }
  // The baseline is one number. A record written before it was (an array per
  // action, which the gradient could not use) is not silently reinterpreted:
  // its weights are kept and the baseline starts again from the mean it held.
  const baselineRaw = r.baseline as unknown;
  const baseline = typeof baselineRaw === 'number' && Number.isFinite(baselineRaw)
    ? baselineRaw
    : Array.isArray(baselineRaw) && baselineRaw.every((v) => typeof v === 'number' && Number.isFinite(v))
      ? (baselineRaw.length ? baselineRaw.reduce((a: number, b: number) => a + b, 0) / baselineRaw.length : 0)
      : null;
  if (baseline === null) return fresh;
  const pool = Array.isArray(r.pool)
    ? r.pool.filter((s): s is PolicySample => !!s
      && typeof s.bodyId === 'string'
      && typeof s.tick === 'number'
      && Number.isFinite(s.tick)
      && typeof s.action === 'number'
      && s.action >= 0 && s.action < actions
      && typeof s.gain === 'number'
      && Number.isFinite(s.gain)
      && Array.isArray(s.features)
      && s.features.length === features
      && s.features.every((v) => typeof v === 'number' && Number.isFinite(v)))
    : [];
  const rec: PolicyRecord = {
    w1: (r.w1 as number[]).slice(),
    b1: (r.b1 as number[]).slice(),
    w2: (r.w2 as number[]).slice(),
    b2: (r.b2 as number[]).slice(),
    baseline,
    steps: typeof r.steps === 'number' && Number.isFinite(r.steps) && r.steps >= 0 ? Math.floor(r.steps) : 0,
    hash: '',
    prevHash: '',
    advantage: typeof r.advantage === 'number' && Number.isFinite(r.advantage) ? r.advantage : 0,
    trainedAt: typeof r.trainedAt === 'number' && Number.isFinite(r.trainedAt) ? r.trainedAt : 0,
    pool: pool.slice(),
  };
  // The weights are the truth and the hash is their digest: a snapshot whose
  // two halves disagree is not refused (it is a whole policy either way) — the
  // digest is recomputed from the weights so that a journal can never lie about
  // what the mind it belongs to decides with.
  rec.hash = policyHash(rec);
  rec.prevHash = typeof r.prevHash === 'string' && r.prevHash ? r.prevHash : rec.hash;
  return rec;
}
