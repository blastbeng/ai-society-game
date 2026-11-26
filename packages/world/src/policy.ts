import {
  POLICY_ACTIONS,
  POLICY_FEATURES,
  batchCoverage,
  batchOf,
  featureVector,
  forward,
  labelBatch,
  newPolicy,
  normalizePolicy,
  sample,
  sampleId,
  train,
  type BatchCuration,
  type PolicyFeature,
  type PolicyRecord,
  type PolicySample,
  type PolicyStep,
} from '@ais/policy';
import { POLICY } from './params';

/**
 * The body layer's side of a mind's policy (S5).
 *
 * `@ais/policy` holds the mechanism — a network, a forward pass, one gradient
 * step and its rollback — and knows nothing about the world. This file is the
 * place where the world gives that mechanism its *situation* and its *gain*,
 * both of them read off quantities the body already has:
 *
 *   - a **situation** is a vector of physical facts (a fraction of a store, a
 *     light, a temperature, how many people it holds in mind, the strength of
 *     its own bonds). No culture, no name, no text: `POLICY_FEATURES` is the
 *     whole vocabulary and every entry is a number of the closed core.
 *   - an **outcome** is what the act gave, measured on the body's own stores
 *     per simulated hour: the water, the fuel, the warmth, the rest, the damage.
 *     A body cannot be given a gain for what it said, for what a model claimed, or
 *     for anything that is not a change in its own physiology.
 *
 * The policy is *one and shared*: every body of a world proposes from the same
 * weights, and two bodies decide differently because their situations differ —
 * which is exactly the constitution's shape (same architecture, individual
 * features, behaviours that diverge from individual histories).
 */

/** The verb the policy orders: one of the body's own discretionary actions. */
export type PolicyVerb = (typeof POLICY_ACTIONS)[number];

/**
 * The quiet verbs, in the order the network was built for. A verb is one of the
 * body's own primitive actions (`BodyAction`), never a cultural concept: what the
 * policy orders is a step, a rest, a gathering or a walk.
 */
export const POLICY_VERBS = POLICY_ACTIONS as readonly PolicyVerb[];

/** A situation as the body layer can fill it; every field is a documented feature. */
export type PolicySituation = Partial<Record<PolicyFeature, number>>;

/** The needs an outcome is measured on, at the moment an act is taken. */
export interface NeedsAt {
  /** Glycogen as a fraction of capacity. */
  energy: number;
  /** Body water as a fraction of capacity. */
  water: number;
  /** Core warmth mapped to 0..1. */
  warmth: number;
  /** Sleep pressure. */
  fatigue: number;
  /** Injury. */
  injury: number;
}

/**
 * What one body carries of its own learning.
 *
 * A mind's memory of an act is small on purpose: the *situation* of the last
 * discretionary act (so that the outcome can be attributed to it), the needs it
 * had at that moment, and the running statistics of what its acts have given.
 * The experiences themselves live in the shared training pool of the policy
 * (`PolicyRecord.pool`), with this body's id as their provenance.
 */
export interface BodyPolicyState {
  /** The features of the situation at the last discretionary act, or null. */
  situation: number[] | null;
  /** The action index taken there. */
  action: number;
  /** The needs it had when it took that act. */
  at: NeedsAt | null;
  /** The simulated minute of that act. */
  since: number;
  /** How many discretionary acts this body has taken. */
  acts: number;
  /** How many of them produced a measured outcome (a window long enough to read). */
  outcomes: number;
  /** The gain of the first `PROOF_WINDOW` acts: what it was before it learned. */
  firstSum: number;
  firstSq: number;
  firstN: number;
  /**
   * Everything it has measured since that first window: what it is *now*.
   *
   * This is deliberately not a rolling window of `PROOF_WINDOW`: comparing twelve
   * outcomes with twelve has a standard error of about `0.4 · sd`, so a body whose
   * acts really did get better by a normal amount could never be declared learned
   * — the test would be honest and useless. The "after" is every outcome since the
   * body's own beginning, which is the whole evidence its life has produced.
   */
  laterSum: number;
  laterSq: number;
  laterN: number;
  /** The gains of its most recent acts, for the sheet and the rollback check. */
  recent: number[];
}

/** A body that has lived nothing: no situation pending, nothing measured. */
export function newBodyPolicy(): BodyPolicyState {
  return {
    situation: null,
    action: 0,
    at: null,
    since: 0,
    acts: 0,
    outcomes: 0,
    firstSum: 0,
    firstSq: 0,
    firstN: 0,
    laterSum: 0,
    laterSq: 0,
    laterN: 0,
    recent: [],
  };
}

/**
 * A state read back from a snapshot. A record that does not fit is not repaired
 * into something the world never measured: the body starts its learning again
 * from the next act it takes, with its history of acts kept when that history is
 * whole.
 */
export function normalizeBodyPolicy(raw: unknown): BodyPolicyState {
  const fresh = newBodyPolicy();
  if (!raw || typeof raw !== 'object') return fresh;
  const r = raw as Partial<BodyPolicyState>;
  const situation = Array.isArray(r.situation) && r.situation.every((v) => typeof v === 'number' && Number.isFinite(v))
    ? r.situation.slice()
    : null;
  const atRaw = r.at as unknown as Record<string, unknown> | null | undefined;
  const at = atRaw && typeof atRaw === 'object'
    && ['energy', 'water', 'warmth', 'fatigue', 'injury'].every((k) => typeof atRaw[k] === 'number')
    ? { ...(atRaw as unknown as NeedsAt) }
    : null;
  const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  if (typeof r.action !== 'number' || !Number.isInteger(r.action) || r.action < 0 || r.action >= POLICY_ACTIONS.length) {
    return { ...fresh, acts: Math.max(0, Math.floor(num(r.acts))) };
  }
  return {
    situation: situation && situation.length === POLICY_FEATURES.length ? situation : null,
    action: r.action,
    at,
    since: num(r.since),
    acts: Math.max(0, Math.floor(num(r.acts))),
    outcomes: Math.max(0, Math.floor(num(r.outcomes))),
    firstSum: num(r.firstSum),
    firstSq: num(r.firstSq),
    firstN: Math.max(0, Math.floor(num(r.firstN))),
    laterSum: num(r.laterSum),
    laterSq: num(r.laterSq),
    laterN: Math.max(0, Math.floor(num(r.laterN))),
    recent: Array.isArray(r.recent) ? r.recent.filter((v) => typeof v === 'number' && Number.isFinite(v)).slice(-POLICY.PROOF_WINDOW) : [],
  };
}

/** The features of a situation, in the network's order and range. */
export function situationVector(situation: PolicySituation): number[] {
  return featureVector(situation);
}

/**
 * What one act gave the body that took it, per simulated hour.
 *
 * Only the body's own stores are read, and only what *changed* between the
 * moment the act was taken and the moment the next decision is due: a body that
 * ends a window with more water, more fuel, less fatigue and less damage has
 * been served by what it did, and one that ends colder, hungrier or hurt has
 * not. Death is the one outcome that is not a rate: it is the end of the
 * possibility of acting, so it is priced as such and not as a big number of
 * kcal.
 */
export function gainOf(before: NeedsAt, after: NeedsAt, minutes: number, alive: boolean): number {
  if (!alive) return -POLICY.DEATH_PENALTY;
  const hours = Math.max(POLICY.MIN_WINDOW_MINUTES, minutes) / 60;
  const gain = POLICY.W_ENERGY * (after.energy - before.energy)
    + POLICY.W_WATER * (after.water - before.water)
    + POLICY.W_WARMTH * (after.warmth - before.warmth)
    + POLICY.W_REST * (before.fatigue - after.fatigue)
    + POLICY.W_INJURY * (before.injury - after.injury);
  return gain / hours;
}

/**
 * Close the pending act, if there is one, and return the experience it is worth.
 *
 * Returns null when there is nothing to close, and when the window is shorter
 * than `POLICY.MIN_WINDOW_MINUTES` — an act that ended before a measurable
 * change could happen is not an outcome, and a mind that learned from a window
 * of zero minutes would learn from its own noise.
 */
export function settlePolicy(state: BodyPolicyState, needs: NeedsAt, tick: number, alive: boolean): PolicySample | null {
  if (!state.situation || !state.at) {
    state.situation = null;
    state.at = null;
    return null;
  }
  const minutes = tick - state.since;
  const before = state.at;
  const sample: PolicySample | null = minutes >= POLICY.MIN_WINDOW_MINUTES
    ? {
      // Provenance is filled by the caller, which is the only place that knows
      // whose body this is.
      bodyId: '',
      tick: state.since,
      features: state.situation,
      action: state.action,
      gain: gainOf(before, needs, minutes, alive),
    }
    : null;
  state.situation = null;
  state.at = null;
  return sample;
}

/** Remember the situation of a discretionary act, so its outcome can be attributed. */
export function recordSituation(state: BodyPolicyState, features: number[], action: number, needs: NeedsAt, tick: number): void {
  state.situation = features;
  state.action = action;
  state.at = needs;
  state.since = tick;
  state.acts += 1;
}

/**
 * Book the gain of a closed act on the body's own learning statistics.
 *
 * The first `PROOF_WINDOW` outcomes are kept as the body's "before" and are never
 * mixed with what follows; every outcome after them accumulates into the "after".
 */
export function noteGain(state: BodyPolicyState, gain: number): void {
  state.outcomes += 1;
  if (state.firstN < POLICY.PROOF_WINDOW) {
    state.firstN += 1;
    state.firstSum += gain;
    state.firstSq += gain * gain;
  } else {
    state.laterN += 1;
    state.laterSum += gain;
    state.laterSq += gain * gain;
  }
  state.recent.push(gain);
  if (state.recent.length > POLICY.PROOF_WINDOW) state.recent.shift();
}

/** What the body layer hands the policy to choose with. */
export interface PolicyChoice {
  /** Index into `POLICY_ACTIONS`. */
  index: number;
  verb: PolicyVerb;
  /** The distribution the mind proposed with, for the record. */
  probs: number[];
}

/**
 * Ask the policy which discretionary verb to take.
 *
 * `u` is a number in [0, 1) drawn from the body's own identity and the minute,
 * never from a clock: the sample is as deterministic as the rest of the world.
 * The distribution is read as it is; whether the verb can actually be taken is
 * the *caller's* question (`mayTake` in `body.ts`), because only the body layer
 * knows the ground it stands on.
 */
export function chooseDiscretionary(rec: PolicyRecord, situation: readonly number[], u: number): PolicyChoice {
  const { probs } = forward(rec, situation, POLICY.EXPLORE);
  const index = sample(probs, u);
  return { index, verb: POLICY_ACTIONS[index], probs };
}

/** Whether a training step is due at this simulated minute. */
export function trainingDue(rec: PolicyRecord, tick: number): boolean {
  return rec.pool.length >= POLICY.MIN_SAMPLES && tick - rec.trainedAt >= POLICY.TRAIN_EVERY_MINUTES;
}

/**
 * The world's own labeling of the next batch — the fallback the constitution asks
 * for when the chain is off, degraded or refusing.
 *
 * It reads measured outcomes and nothing else: what each experience left (its
 * advantage, compressed), how unlike the situations already read its situation was,
 * how many times it has already been read, and how long ago it was. It is a pure
 * function of the pool, so a world with no model anywhere still curates, and a
 * replay labels the same batch.
 *
 * **Verdict on the batch this replaces (2026-11-23).** The newest `BATCH`
 * experiences — session 49's fix for a pool of extremes replayed every hour — is a
 * queue, and a queue carries the failure it was written to escape in another shape:
 * it cannot tell an experience that mattered from one that was merely recent, and
 * while a band's life is steady the newest thirty-two are thirty-two near copies of
 * the same afternoon. Measured on three seeds over 30 simulated days
 * (`scripts/measure-policy.ts`), the queue read a small share of what the band had
 * lived while its pool kept growing, and a body whose loudest experience was the
 * loss of a relative had that one experience re-read hour after hour. The label
 * below is the same mechanism with the four things a mind actually learns from, and
 * it is measured against the queue rather than asserted.
 */
export function labelWorldBatch(rec: PolicyRecord, tick: number): BatchCuration {
  return labelBatch(rec, {
    batch: POLICY.BATCH,
    now: tick,
    recencyMinutes: POLICY.RECENCY_MINUTES,
    noveltyScale: POLICY.NOVELTY_SCALE,
    noveltyWeight: POLICY.NOVELTY_WEIGHT,
    creditMin: POLICY.CREDIT_MIN,
    creditMax: POLICY.CREDIT_MAX,
  });
}

/** The emphasis the world puts on a pick: the same clamp whoever chose it. */
export function clampCredit(credit: number): number {
  return Math.min(POLICY.CREDIT_MAX, Math.max(POLICY.CREDIT_MIN, Number.isFinite(credit) ? credit : 1));
}

/**
 * The choice a step should read, or null when nothing is waiting for one.
 *
 * A choice is in force while it has not been read and the world it was made about
 * has not moved past `POLICY.CURATE_STALE_MINUTES`. A model's answer that arrives
 * late — after the band walked a day — is not read: the situations it described are
 * no longer the ones the pool holds, and `batchOf` would find most of its ids gone.
 */
export function curationInForce(rec: PolicyRecord, tick: number): BatchCuration | null {
  const c = rec.curation;
  if (!c || c.readAt !== null || !c.picks.length) return null;
  if (tick - c.tick > POLICY.CURATE_STALE_MINUTES) return null;
  const picks = batchOf(rec, c, {
    batch: POLICY.BATCH,
    creditMin: POLICY.CREDIT_MIN,
    creditMax: POLICY.CREDIT_MAX,
  });
  return picks.length ? c : null;
}

/**
 * One training step, taken on the batch in force or on the world's own label.
 *
 * The step marks every experience it read (`used`), which is what lets the next
 * label prefer a window nobody has read yet, and it stamps the choice it read so the
 * sheet can say who the mind last learned from. Emphasis moves learning *inside* the
 * batch: `train` divides the update by the total credit, so a curated step is no
 * bigger than an uncurated one of the same size.
 */
export function trainPolicy(rec: PolicyRecord, tick: number): PolicyStep | null {
  if (!trainingDue(rec, tick)) return null;
  const chosen = curationInForce(rec, tick) ?? labelWorldBatch(rec, tick);
  const picks = batchOf(rec, chosen, {
    batch: POLICY.BATCH,
    creditMin: POLICY.CREDIT_MIN,
    creditMax: POLICY.CREDIT_MAX,
  });
  if (chosen.by !== 'reflex') {
    // A chain chooses *priority*, never *exposure*. It is shown a context budget
    // of lives (`CURATE_CANDIDATES`) and names the ones worth reading first; the
    // rest of the step is filled from the world's own label, so an experience it
    // did not mention is still read and the step is never smaller than
    // `POLICY.BATCH` because a model had less room.
    const reflex = labelWorldBatch(rec, tick);
    const have = new Set(picks.map(({ sample }) => sampleId(sample)));
    for (const pick of batchOf(rec, reflex, {
      batch: POLICY.BATCH,
      creditMin: POLICY.CREDIT_MIN,
      creditMax: POLICY.CREDIT_MAX,
    })) {
      if (picks.length >= POLICY.BATCH) break;
      const id = sampleId(pick.sample);
      if (have.has(id)) continue;
      have.add(id);
      picks.push(pick);
    }
  }
  if (!picks.length) return null;
  const examples = picks.map(({ sample, credit }) => {
    // Reading is state, not a counter for a report: a mind that cannot tell which
    // windows it has already learned from will learn from the same ones forever.
    sample.used = (sample.used ?? 0) + 1;
    return { ...sample, credit: clampCredit(credit) };
  });
  const step = train(rec, examples, {
    lr: POLICY.LR,
    baselineTau: POLICY.BASELINE_TAU,
    explore: POLICY.EXPLORE,
    creditMin: POLICY.CREDIT_MIN,
    creditMax: POLICY.CREDIT_MAX,
  });
  chosen.readAt = tick;
  // Keep exactly the picks this step could read: a choice about an experience
  // that had already left the window is not what the mind learned from, and
  // keeping it would make the live world differ from the same world reloaded.
  const read = new Set(picks.map(({ sample }) => sampleId(sample)));
  rec.curation = { ...chosen, picks: chosen.picks.filter((p) => read.has(p.id)) };
  rec.trainedAt = tick;
  return step;
}

/** What share of the band's lived experience a mind has actually read. */
export function poolCoverage(rec: PolicyRecord): number {
  return batchCoverage(rec);
}

/**
 * The proof of learning, for one body, as the constitution asks it: a pre/post
 * comparison on a window of its own outcomes, with a confidence interval, and an
 * explicit "not yet demonstrated" when there is not enough evidence.
 *
 * `demonstrated` is never a claim: it is "everything since its first window is
 * better than its first window" by more than `PROOF_MARGIN` *and* by more than
 * `PROOF_Z` standard errors of the difference (Welch), on at least
 * `PROOF_WINDOW` outcomes in both halves.
 */
export interface LearningVerdict {
  /** Discretionary acts this body has taken. */
  acts: number;
  /** Outcomes measured. */
  samples: number;
  /** Mean gain of the first window (what it was). */
  first: number;
  /** Mean gain of the most recent window (what it is). */
  recent: number;
  /** The standard error of the difference, 0 when there is not enough data. */
  se: number;
  /** True only when the difference is both large enough and significant. */
  demonstrated: boolean;
  /** What the interface says, in the world's own words. */
  verdict: 'learning demonstrated' | 'learning not yet demonstrated';
}

export function learningOf(state: BodyPolicyState): LearningVerdict {
  const n = state.laterN;
  const first = state.firstN ? state.firstSum / state.firstN : 0;
  const recent = n ? state.laterSum / n : 0;
  const sd = (sum: number, sq: number, count: number): number => {
    if (count < 2) return 0;
    const mean = sum / count;
    const variance = Math.max(0, sq / count - mean * mean);
    return Math.sqrt(variance);
  };
  const firstSd = sd(state.firstSum, state.firstSq, state.firstN);
  const recentSd = sd(state.laterSum, state.laterSq, n);
  const se = state.firstN > 1 && n > 1
    ? Math.sqrt((firstSd * firstSd) / state.firstN + (recentSd * recentSd) / n)
    : 0;
  const enough = state.firstN >= POLICY.PROOF_WINDOW && n >= POLICY.PROOF_WINDOW;
  const difference = recent - first;
  const demonstrated = enough
    && difference >= POLICY.PROOF_MARGIN
    && (se > 0 ? difference >= POLICY.PROOF_Z * se : true);
  return {
    acts: state.acts,
    samples: state.outcomes,
    first,
    recent,
    se,
    demonstrated,
    verdict: demonstrated ? 'learning demonstrated' : 'learning not yet demonstrated',
  };
}

/** The policy a world starts with: the seed's tabula rasa. */
export function freshWorldPolicy(seed: number): PolicyRecord {
  return newPolicy(seed);
}

/** A policy read back from a snapshot: the same gate as `normalizeBodyPolicy`. */
export function normalizeWorldPolicy(raw: unknown, seed: number): PolicyRecord {
  return normalizePolicy(raw, seed);
}
