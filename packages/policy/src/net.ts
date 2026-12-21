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
  /**
   * How many training steps have already read this experience.
   *
   * It is state and not a report: the only way a mind can know that a window has
   * been learned from is to have counted the reading. Session 49 measured what
   * happens without it — a batch chosen by size of gain replayed the same thirty-two
   * extreme windows every hour of a thirty-day run while the rest of the pool was
   * never seen twice — and a batch that is only a queue has the opposite failure:
   * it cannot tell an experience that mattered from one that was merely recent.
   * Absent means never read.
   */
  used?: number;
}

/**
 * One experience chosen for a batch, with how much it counts in that step.
 *
 * The id is the sample's own key (`bodyId|tick|action`), never its place in the
 * pool: the pool grows while a choice is in flight, and an index taken before a
 * new experience arrived would point at a different life afterwards.
 */
export interface BatchPick {
  id: string;
  /** How much this experience counts, before the world clamps it. */
  credit: number;
  /** Why it was chosen, in the chooser's own words. The gradient never reads it. */
  why?: string;
}

/**
 * What the next batch is made of, and who decided it.
 *
 * This is S5's clause made executable: the pipeline that curates the batch is the
 * LLM chain asked *outside* the tick, and what it says is data with provenance —
 * it never computes a gradient. `by` records who chose: `reflex` for the world's
 * own outcome-derived label, otherwise the model that answered. A step reads the
 * curation in force, so the same state plus the same journal gives the same
 * weights, with the chain on or off.
 */
export interface BatchCuration {
  /** The simulated minute the choice was made. */
  tick: number;
  /** Who made it: `reflex`, or the name of the model that answered. */
  by: string;
  picks: BatchPick[];
  /** The chooser's short reason, for the sheet. The engine does not read it. */
  because: string;
  /**
   * The simulated minute a step read this choice, or null while it awaits one.
   *
   * A choice is read by exactly one step. Without this, a choice made this morning
   * would be the batch of every hour until it went stale, and the pool would be
   * trained on the same thirty-two lives — the exact failure the batch is meant to
   * avoid. Kept after it is read, because the sheet says who the mind last learned
   * from.
   */
  readAt: number | null;
}

/**
 * The key of one experience: whose life it was, at what minute, doing what.
 *
 * A body takes at most one discretionary act per decision and a window shorter
 * than the world's measurable minimum never becomes an experience, so no two
 * experiences of one body share a minute. The action is in the key because a body
 * that acted twice in the same minute — a step and a rest, one after the other —
 * lived two different things.
 */
export function sampleId(sample: Pick<PolicySample, 'bodyId' | 'tick' | 'action'>): string {
  return `${sample.bodyId}|${sample.tick}|${sample.action}`;
}

/**
 * The suffix a reflex copy of a body carries (`reflexChoices` in the world's
 * collective layer): a copy asked "what would this body do?", never a body that
 * lived. A probe takes no act of its own, so no experience is filed under its
 * name — the pool holds lives, and a probe lived nothing.
 *
 * It is here, beside the key of an experience, because the pool is what must
 * never carry one: `normalizePolicy` drops any that an older build let in.
 */
export const PROBE_ID_SUFFIX = '~probe';

/** Whether an id names a reflex copy rather than a body that lives in the world. */
export function isProbeId(bodyId: string): boolean {
  return bodyId.endsWith(PROBE_ID_SUFFIX);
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
  /**
   * The batch choice in force, or null while the world's own label is what trains.
   *
   * It is written between two ticks, by whoever is curating, and read by the next
   * step; it is state because it changes what the step does. An answer that came
   * from a model reaches it through the journal, so a replay delivers the same
   * choice to the same weights without a network.
   */
  curation: BatchCuration | null;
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
    curation: null,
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

/**
 * Total variation distance between two distributions over the same actions:
 * half the L1 difference (`0.5 · Σ |pᵢ − qᵢ|`), which for two distributions is
 * the largest difference between the probability they give to any event. It is
 * 0 when the two agree on every action and 1 when they share no action at all.
 *
 * It is the number the divergence probe of S5 uses to answer whether two bodies
 * of the same architecture, asked the same situation, decide differently: a
 * distance of zero with an identical history and a positive one with different
 * histories is the clause measured instead of asserted.
 */
export function totalVariation(p: readonly number[], q: readonly number[]): number {
  if (p.length !== q.length) throw new Error(`policy: distributions differ in length (${p.length} vs ${q.length})`);
  let sum = 0;
  for (let i = 0; i < p.length; i++) sum += Math.abs(p[i] - q[i]);
  return sum / 2;
}

/** What one training step did. */
export interface PolicyStep {
  /** Samples the step was taken on. */
  samples: number;
  /** Mean absolute advantage of the batch: how much the acts differed from each other. */
  advantage: number;
  /**
   * The mean emphasis the batch was read with: 1 when every experience counted the
   * same, otherwise the average of the credits the batch was curated with. The
   * step's *size* does not depend on it — the update is divided by the total
   * emphasis — so curating moves learning inside a batch without making the step
   * bigger than `lr` says it should be.
   */
  emphasis: number;
  /** The hash before and after, for the journal. */
  before: string;
  after: string;
  /** True when the step was thrown away because the update diverged. */
  rejected: boolean;
  /**
   * Why a step was thrown away and the weights restored, when it was: an update
   * that produced a value that is not a finite number (`non-finite`), or one
   * that would have pushed a weight past `WEIGHT_MAX` (`out-of-bounds`).
   */
  reason?: StepRejectReason;
}

/** The reasons a step can be rolled back to its own checkpoint for. */
export type StepRejectReason = 'non-finite' | 'out-of-bounds' | 'invalid-action';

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
  /**
   * The bounds an emphasis may not cross, for a batch that was curated. Absent
   * means "read the emphasis as it was given", which is what an uncurated batch
   * needs: every sample carries no credit and counts as one.
   */
  creditMin?: number;
  creditMax?: number;
}

/**
 * One step of the policy gradient (REINFORCE with a running baseline).
 *
 * For each sample the gradient of `advantage · log π(a|s)` is taken through the
 * mixed policy, the softmax and the ReLU; the step is the batch's gradient divided
 * by its *total* emphasis, so a batch someone curated and a batch nobody curated
 * of the same size move the weights the same distance — curating decides what a
 * mind learns from, not how hard it learns.
 * The update is local, deterministic and small, and the step is **reversible on
 * evidence**: if any weight comes out non-finite or past `WEIGHT_MAX` the weights
 * are put back exactly as they were and the step is reported as rejected, which
 * is the rollback the constitution asks for — the last good checkpoint is what
 * the body keeps deciding with.
 */
export function train(
  rec: PolicyRecord,
  samples: readonly TrainingExample[],
  options: PolicyTrainOptions,
): PolicyStep {
  const { lr, baselineTau } = options;
  const explore = Math.min(1, Math.max(0, options.explore));
  const before = rec.hash;
  if (!samples.length) {
    return { samples: 0, advantage: 0, emphasis: 0, before, after: before, rejected: false };
  }
  // What each experience counts. A batch nobody curated carries no credit, and
  // then every one of them counts as exactly one — which is the step such a batch
  // has always taken. The bounds are the world's, so a choice that came from a
  // model cannot ask for an emphasis a step cannot survive.
  const creditMin = Number.isFinite(options.creditMin ?? 0) ? (options.creditMin ?? 0) : 0;
  const creditMax = Number.isFinite(options.creditMax)
    ? Math.max(creditMin, options.creditMax as number)
    : Number.POSITIVE_INFINITY;
  const credits = samples.map((s) => {
    const raw = Number.isFinite(s.credit ?? 1) ? (s.credit ?? 1) : 1;
    return Math.min(creditMax, Math.max(creditMin, raw));
  });
  // The step is divided by the *total* emphasis and not by the number of samples, so
  // a curated batch moves the weights exactly as far as an uncurated one of the
  // same size: curating decides what the mind learns from, not how hard it learns.
  let creditSum = 0;
  for (const c of credits) creditSum += c;
  if (!(creditSum > 0)) {
    return { samples: samples.length, advantage: 0, emphasis: 0, before, after: before, rejected: false };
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
  // The spread is the mean advantage of the experiences the mind actually reads:
  // an experience given no emphasis is not read, so it neither teaches nor sets the
  // scale the teaching is measured against.
  let advantageSum = 0;
  let read = 0;
  for (let i = 0; i < samples.length; i++) {
    if (credits[i] <= 0) continue;
    advantageSum += Math.abs(samples[i].gain - rec.baseline);
    read += 1;
  }
  const spread = Math.max(ADVANTAGE_FLOOR, advantageSum / Math.max(1, read));
  for (let i = 0; i < samples.length; i++) {
    const sample = samples[i];
    // Emphasis moves the gradient and not the baseline: what the policy believes
    // its acts give is the level of the whole batch, and a mind must not be told
    // its life was louder than it was. An experience with no emphasis is not read
    // at all — neither taught nor counted in the level.
    const credit = credits[i];
    if (credit <= 0) continue;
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
      const factor = advantage * credit * (1 - explore) / taken;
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
  const scale = lr / creditSum;
  for (let i = 0; i < dW1.length; i++) rec.w1[i] = rec.w1[i] + scale * dW1[i];
  for (let i = 0; i < dB1.length; i++) rec.b1[i] = rec.b1[i] + scale * dB1[i];
  for (let i = 0; i < dW2.length; i++) rec.w2[i] = rec.w2[i] + scale * dW2[i];
  for (let i = 0; i < dB2.length; i++) rec.b2[i] = rec.b2[i] + scale * dB2[i];
  const next = [...rec.w1, ...rec.b1, ...rec.w2, ...rec.b2];
  const finite = next.every((v) => Number.isFinite(v));
  const bounded = finite && next.every((v) => Math.abs(v) <= WEIGHT_MAX);
  if (!bounded) {
    rec.w1 = keep.w1;
    rec.b1 = keep.b1;
    rec.w2 = keep.w2;
    rec.b2 = keep.b2;
    rec.baseline = keep.baseline;
    rec.hash = before;
    rec.prevHash = before;
    return {
      samples: read, advantage: advantageSum / Math.max(1, read), emphasis: creditSum / Math.max(1, read),
      before, after: before, rejected: true, reason: finite ? 'out-of-bounds' : 'non-finite',
    };
  }
  rec.steps += 1;
  rec.prevHash = before;
  rec.hash = policyHash(rec);
  rec.advantage = advantageSum / Math.max(1, read);
  return {
    samples: read, advantage: rec.advantage, emphasis: creditSum / Math.max(1, read),
    before, after: rec.hash, rejected: false,
  };
}


/**
 * What a batch is made of, and how much each experience counts in the step.
 *
 * `credit` absent means "this experience counts exactly as much as any other": a
 * caller that curates nothing gets the plain batch, which is what a policy with no
 * curation and no label trains on.
 */
export type TrainingExample = PolicySample & { credit?: number };

/** The four weight arrays of a network — the part of a policy that decides. */
export type PolicyWeights = Pick<PolicyRecord, 'w1' | 'b1' | 'w2' | 'b2'>;

/**
 * One body's own part of the policy: the delta its updates applied on top of the
 * shared network (S5, per-body checkpoint).
 *
 * The constitution's shape is kept exactly — **one network, one architecture** —
 * and what belongs to the individual is what its own measured outcomes added to
 * it. A body decides with `base + delta`; its step is taken on a copy of those
 * effective weights, and only the change is written back into its own delta. So
 * one body's bad update is paid by nobody else: the shared network is never
 * written by a body's step, and every other body's delta is untouched.
 *
 * The delta is also the body's own **checkpoint**: a step that would leave the
 * world of finite numbers is refused, the delta is left exactly as it was (its
 * last known-good weights) and the refusal is counted in `rollbacks` and sent to
 * the training journal. `hash` is the digest of the delta's own weights — it is
 * state, so the world's state hash covers every body's policy separately.
 */
export interface PolicyDelta {
  w1: number[];
  b1: number[];
  w2: number[];
  b2: number[];
  /** The body's own running mean of what its acts gave. */
  baseline: number;
  /** Personal steps that were accepted. */
  steps: number;
  /** Digest of the delta weights alone (quantised): the body's policy hash. */
  hash: string;
  /** The simulated minute of the last accepted step. */
  at: number;
  /** Steps refused and rolled back to this body's last known-good weights. */
  rollbacks: number;
}

/** A delta that has lived nothing: every weight zero, the shared network as it is. */
export function newPolicyDelta(): PolicyDelta {
  const { features, hidden, actions } = POLICY_SHAPE;
  const delta: PolicyDelta = {
    w1: new Array(hidden * features).fill(0),
    b1: new Array(hidden).fill(0),
    w2: new Array(actions * hidden).fill(0),
    b2: new Array(actions).fill(0),
    baseline: 0,
    steps: 0,
    hash: '',
    at: 0,
    rollbacks: 0,
  };
  delta.hash = policyHash(delta);
  return delta;
}

/** A delta read back from a snapshot: the shape is a gate, never a repair. */
export function normalizeDelta(raw: unknown): PolicyDelta {
  const fresh = newPolicyDelta();
  if (!raw || typeof raw !== 'object') return fresh;
  const r = raw as Partial<PolicyDelta>;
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
  const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  const delta: PolicyDelta = {
    w1: (r.w1 as number[]).slice(),
    b1: (r.b1 as number[]).slice(),
    w2: (r.w2 as number[]).slice(),
    b2: (r.b2 as number[]).slice(),
    baseline: num(r.baseline),
    steps: Math.max(0, Math.floor(num(r.steps))),
    hash: '',
    at: num(r.at),
    rollbacks: Math.max(0, Math.floor(num(r.rollbacks))),
  };
  delta.hash = policyHash(delta);
  return delta;
}

/** The weights a body decides with: the shared network plus its own delta. */
export function effectiveWeights(
  base: Pick<PolicyRecord, 'w1' | 'b1' | 'w2' | 'b2'>,
  delta: Pick<PolicyDelta, 'w1' | 'b1' | 'w2' | 'b2'>,
): PolicyWeights {
  return {
    w1: base.w1.map((v, i) => v + delta.w1[i]),
    b1: base.b1.map((v, i) => v + delta.b1[i]),
    w2: base.w2.map((v, i) => v + delta.w2[i]),
    b2: base.b2.map((v, i) => v + delta.b2[i]),
  };
}

/**
 * One personal step: the same gradient as `train`, taken on the body's own
 * effective weights (`base + delta`) and applied to its own delta alone.
 *
 * The step is computed on a copy; only if it is healthy is the difference from
 * the shared network written back into the delta. A refused step leaves the
 * delta exactly as it was — the body's last known-good weights — counts the
 * refusal in `rollbacks` and returns the reason, so the caller can journal it.
 */
export function trainDelta(
  base: Pick<PolicyRecord, 'w1' | 'b1' | 'w2' | 'b2'>,
  delta: PolicyDelta,
  samples: readonly TrainingExample[],
  options: PolicyTrainOptions,
): PolicyStep {
  const merged = effectiveWeights(base, delta);
  const before = policyHash(merged);
  const rec: PolicyRecord = {
    ...merged,
    baseline: delta.baseline,
    steps: delta.steps,
    hash: before,
    prevHash: before,
    advantage: 0,
    trainedAt: delta.at,
    pool: [],
    curation: null,
  };
  const step = train(rec, samples, options);
  if (step.rejected) {
    delta.rollbacks += 1;
    return { ...step, before, after: before, rejected: true, reason: step.reason ?? 'non-finite' };
  }
  // `train` returns early on an empty or unweighted batch without touching the
  // record: nothing was applied and nothing is written back.
  if (rec.steps !== delta.steps + 1) {
    return { ...step, before, after: before };
  }
  for (let i = 0; i < delta.w1.length; i++) delta.w1[i] = rec.w1[i] - base.w1[i];
  for (let i = 0; i < delta.b1.length; i++) delta.b1[i] = rec.b1[i] - base.b1[i];
  for (let i = 0; i < delta.w2.length; i++) delta.w2[i] = rec.w2[i] - base.w2[i];
  for (let i = 0; i < delta.b2.length; i++) delta.b2[i] = rec.b2[i] - base.b2[i];
  delta.baseline = rec.baseline;
  delta.steps += 1;
  delta.hash = policyHash(delta);
  return { ...step, before, after: rec.hash };
}

/** What a batch is chosen by, every number supplied by the world's parameters. */
export interface BatchLabelOptions {
  /** How many experiences one step reads. */
  batch: number;
  /** The simulated minute the label is made at. */
  now: number;
  /** Time constant, in simulated minutes, of how much a past experience still teaches. */
  recencyMinutes: number;
  /** Mean feature difference at which a situation counts as entirely new. */
  noveltyScale: number;
  /** How much of the choice is novelty rather than what the experience gave, 0..1. */
  noveltyWeight: number;
  /** The least and most emphasis one experience may get. */
  creditMin: number;
  creditMax: number;
}

/**
 * The world's own choice of a batch, computed from what the experiences gave.
 *
 * Four things decide it, and all four are read off the pool — no model, no text,
 * no goal:
 *
 *   - **what it gave**: the size of the advantage, compressed by a square root. A
 *     death is louder than a mild hour and should be read, but `gain` is measured
 *     in fractions of a store per hour and one death is twenty times a mild hour;
 *     uncompressed, the loudest thirty experiences of a month would be the batch
 *     of every hour, which is the failure session 49 measured.
 *   - **how new the situation was**: the mean feature difference from the
 *     situations the policy has already read. A batch of thirty-two near copies of
 *     one life teaches the same thing thirty-two times.
 *   - **how often it has already been read**: a sample read three times is worth a
 *     third of one never read. This is what `used` exists for.
 *   - **how long ago it was**: an experience from last week still teaches, less.
 *
 * Ties break on the experience's own key, so the label is a function of the state
 * alone: the same pool at the same minute always gives the same batch.
 */
export function labelBatch(rec: PolicyRecord, options: BatchLabelOptions): BatchCuration {
  const pool = rec.pool;
  const size = Math.max(1, Math.floor(options.batch));
  const recency = Math.max(1, options.recencyMinutes);
  const noveltyScale = Math.max(1e-6, options.noveltyScale);
  const noveltyWeight = Math.min(1, Math.max(0, options.noveltyWeight));
  const creditMin = options.creditMin;
  const creditMax = Math.max(options.creditMin, options.creditMax);
  if (!pool.length) return { tick: options.now, by: 'reflex', picks: [], because: 'nothing lived yet', readAt: null };

  // What the policy has already read, averaged: the reference a new situation is
  // measured against. A policy that has never stepped has nothing read, and then
  // every situation is new — which is correct, and costs nothing to compute.
  const read = pool.filter((s) => (s.used ?? 0) > 0);
  const centroid = new Array(POLICY_SHAPE.features).fill(0);
  if (read.length) {
    for (const s of read) for (let f = 0; f < centroid.length; f++) centroid[f] += s.features[f];
    for (let f = 0; f < centroid.length; f++) centroid[f] /= read.length;
  }

  let maxAdv = ADVANTAGE_FLOOR;
  for (const s of pool) {
    const adv = Math.abs(s.gain - rec.baseline);
    if (adv > maxAdv) maxAdv = adv;
  }

  const scored = pool.map((s) => {
    const strength = Math.sqrt(Math.abs(s.gain - rec.baseline) / maxAdv);
    let diff = 0;
    for (let f = 0; f < centroid.length; f++) diff += Math.abs(s.features[f] - centroid[f]);
    const novelty = read.length ? 1 - Math.exp(-diff / centroid.length / noveltyScale) : 1;
    const repetition = 1 / (1 + (s.used ?? 0));
    const fresh = Math.exp(-Math.max(0, options.now - s.tick) / recency);
    const score = strength * (1 - noveltyWeight + noveltyWeight * novelty) * repetition * fresh;
    return { sample: s, score };
  });
  // The order is total: score first, then the experience's own key, so a pool with
  // two equal scores never depends on the order things were pushed into it.
  scored.sort((a, b) => (b.score - a.score) || sampleId(a.sample).localeCompare(sampleId(b.sample)));

  const top = scored.slice(0, size);
  const best = top.length ? Math.max(1e-9, top[0].score) : 1;
  const picks: BatchPick[] = top.map(({ sample, score }) => ({
    id: sampleId(sample),
    credit: Math.min(creditMax, Math.max(creditMin, creditMin + (creditMax - creditMin) * (score / best))),
  }));
  const readCount = pool.filter((s) => (s.used ?? 0) > 0).length;
  return {
    tick: options.now,
    by: 'reflex',
    picks,
    readAt: null,
    because: `${picks.length} of ${pool.length} experiences, ${readCount} already read: chosen by what they gave, how new the situation was and how often they had been read`,
  };
}

/**
 * The experiences a curation points at, with the emphasis it gives them.
 *
 * An id that is no longer in the pool is dropped, not guessed at: the world moves,
 * a training window slides, and a choice about an experience that has left the
 * window is a choice about nothing. Credits are clamped here, so a model that
 * answered with a number the step could not survive is answered with a step that
 * can.
 */
export function batchOf(
  rec: PolicyRecord,
  curation: BatchCuration,
  options: { batch: number; creditMin: number; creditMax: number },
): Array<{ sample: PolicySample; credit: number }> {
  const byId = new Map<string, PolicySample>();
  for (const s of rec.pool) byId.set(sampleId(s), s);
  const creditMax = Math.max(options.creditMin, options.creditMax);
  const out: Array<{ sample: PolicySample; credit: number }> = [];
  const taken = new Set<string>();
  for (const pick of curation.picks) {
    if (out.length >= Math.max(1, Math.floor(options.batch))) break;
    if (taken.has(pick.id)) continue;
    const sample = byId.get(pick.id);
    if (!sample) continue;
    taken.add(pick.id);
    const raw = Number.isFinite(pick.credit) ? pick.credit : 1;
    out.push({ sample, credit: Math.min(creditMax, Math.max(options.creditMin, raw)) });
  }
  return out;
}

/** What share of the training pool a step has actually read at least once. */
export function batchCoverage(rec: PolicyRecord): number {
  if (!rec.pool.length) return 0;
  return rec.pool.filter((s) => (s.used ?? 0) > 0).length / rec.pool.length;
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
 * A batch choice read back from a snapshot, or null.
 *
 * The same gate as the rest of a record: what does not fit is dropped, and a
 * dropped choice means the world's own label trains the next step — never a
 * repaired choice the world never made. A pick whose experience has left the
 * training window is dropped with it, because it is no longer a choice about
 * anything.
 */
/**
 * Drop the picks of a label whose experiences have left the training window.
 *
 * A label is a promise about the samples the pool held when it was set; once one
 * of them is gone there is nothing left to read, and keeping it would make the
 * in-memory world differ from the same world reloaded - which is what the digest
 * is for. `normalizePolicy` does the same thing on the way in.
 */
export function pruneCuration(rec: PolicyRecord): void {
  const c = rec.curation;
  if (!c) return;
  const stale = new Set(c.picks.map((p) => p.id));
  for (const s of rec.pool) stale.delete(sampleId(s));
  if (!stale.size) return;
  const kept = c.picks.filter((p) => !stale.has(p.id));
  rec.curation = kept.length ? { ...c, picks: kept } : null;
}

function normalizeCuration(raw: unknown, pool: readonly PolicySample[]): BatchCuration | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<BatchCuration>;
  if (typeof r.tick !== 'number' || !Number.isFinite(r.tick)) return null;
  if (typeof r.by !== 'string' || !r.by || r.by.length > 96) return null;
  if (!Array.isArray(r.picks) || !r.picks.length) return null;
  const live = new Set(pool.map(sampleId));
  const seen = new Set<string>();
  const picks: BatchPick[] = [];
  for (const p of r.picks) {
    if (!p || typeof p !== 'object') continue;
    if (typeof p.id !== 'string' || !live.has(p.id) || seen.has(p.id)) continue;
    if (typeof p.credit !== 'number' || !Number.isFinite(p.credit) || p.credit < 0) continue;
    seen.add(p.id);
    picks.push({
      id: p.id,
      credit: p.credit,
      ...(typeof p.why === 'string' && p.why ? { why: p.why.slice(0, 160) } : {}),
    });
  }
  if (!picks.length) return null;
  const readAt = r.readAt == null || (typeof r.readAt === 'number' && Number.isFinite(r.readAt))
    ? (r.readAt as number | null)
    : null;
  return { tick: r.tick, by: r.by, picks, readAt, because: typeof r.because === 'string' ? r.because.slice(0, 320) : '' };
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
  const valid = Array.isArray(r.pool)
    ? r.pool.filter((s): s is PolicySample => !!s
      && typeof s.bodyId === 'string'
      && !isProbeId(s.bodyId)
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
  // An experience is its own key (`sampleId`): the same key filed twice is one
  // experience, the latest filing of it. A pool written by an older build that
  // let a reflex copy file its act carried the same key many times — the label
  // then picked one life as two and a reload dropped the repeats (session 177).
  const pool: PolicySample[] = [];
  const keys = new Set<string>();
  for (let i = valid.length - 1; i >= 0; i--) {
    const key = sampleId(valid[i]);
    if (keys.has(key)) continue;
    keys.add(key);
    pool.push(valid[i]);
  }
  pool.reverse();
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
    curation: normalizeCuration(r.curation, pool),
  };
  // The weights are the truth and the hash is their digest: a snapshot whose
  // two halves disagree is not refused (it is a whole policy either way) — the
  // digest is recomputed from the weights so that a journal can never lie about
  // what the mind it belongs to decides with.
  rec.hash = policyHash(rec);
  rec.prevHash = typeof r.prevHash === 'string' && r.prevHash ? r.prevHash : rec.hash;
  return rec;
}
