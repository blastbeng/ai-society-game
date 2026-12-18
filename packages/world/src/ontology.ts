/**
 * The open ontology: the records a mind can produce and the interpreter that
 * makes them executable.
 *
 * This module is *capability*, not content. It knows a closed vocabulary — the
 * facts of the core state a condition may read, the outcome of one primitive
 * action that a rule may change, a modifier with a bounded factor and duration,
 * and a cost paid out of the body's own store — and nothing else. It has no
 * word for a technique, a tool, a custom or a thing, and it never matches on a
 * label: `kind`, `label` and `props` are data the world produces at runtime.
 * At t=0 there are no records at all.
 *
 * There is no `eval` and no generated code anywhere: a rule is data, and this
 * file is its interpreter. An effect is a composition of the closed core
 * operations (a modifier on an outcome, a cost subtracted from a store), it is
 * validated against numeric limits and against conservation, and it is applied
 * by the same code for every body.
 *
 * The life of an invention is measured, not declared: a rule that fires is a
 * *trial*, each realisation of its outcome is compared with the body's own
 * baseline for that outcome, the cost it paid is subtracted, and the rule is
 * adopted or rejected by the result. A body forgets what it does not use.
 */

import { BODY, ONTOLOGY, STRUCTURE, WORLD } from './params';
import { clamp, hash4, hashId } from './noise';
import { cleanWord, wordIndex, type Lexeme } from './lexicon';
// Only the one formula is shared, and it is a physical one (kilograms over a
// body's labour rate): a rule that raises matter must be committed to exactly
// the work the raising takes, and two spellings of that number would drift.
import { windPaysForALee, workMinutesFor } from './structure';

/* -------------------------------------------------------------------------- */
/* The closed vocabulary                                                       */
/* -------------------------------------------------------------------------- */

/**
 * The facts a condition may read. Every one of them is a number the body layer
 * already computes for its own physiology, its own senses and the weather: the
 * ontology cannot see anything the body does not see.
 */
export const FACT_KEYS = [
  'body.water',
  'body.energy',
  'body.fatigue',
  'body.warmth',
  'body.coreC',
  'body.injury',
  'body.health',
  'body.distress',
  'body.fear',
  'air.temperature',
  'air.precipitation',
  'air.windSpeed',
  'air.daylight',
  'ground.food',
  'ground.shelter',
  'ground.water',
  'self.others',
] as const;

export type FactKey = (typeof FACT_KEYS)[number];

export type FactSheet = Record<FactKey, number>;

/**
 * The resolution at which each fact means something: how much a threshold moves
 * when the proposer names one. These are physical scales (a degree, a fraction
 * of a store, a metre per second), never tuned parameters of a decision.
 */
export const FACT_STEP: Record<FactKey, number> = {
  'body.water': 0.08,
  'body.energy': 0.08,
  'body.fatigue': 0.1,
  'body.warmth': 0.08,
  'body.coreC': 0.6,
  'body.injury': 0.1,
  'body.health': 0.1,
  'body.distress': 0.1,
  'body.fear': 0.1,
  'air.temperature': 3,
  'air.precipitation': 0.5,
  'air.windSpeed': 2,
  'air.daylight': 0.15,
  'ground.food': 0.15,
  'ground.shelter': 0.15,
  'ground.water': 0.5,
  'self.others': 1,
};

/**
 * The measured outcomes a rule may change. One per primitive action that has a
 * quantity worth measuring, in the unit that quantity already has: adding an
 * outcome is adding a call site where the action completes, never a new
 * mechanism.
 */
export const OUTCOMES = ['forage.kcal'] as const;
export type OutcomeKey = (typeof OUTCOMES)[number];

/** What an outcome costs to pursue, and what a cost may be paid in. */
export const COST_UNITS: Record<OutcomeKey, ResourceKey> = { 'forage.kcal': 'energyKcal' };

/** The stores a rule may spend. A rule never creates matter or energy. */
export const RESOURCES = ['energyKcal', 'waterL', 'fatKcal'] as const;
export type ResourceKey = (typeof RESOURCES)[number];

export type Comparator = 'lt' | 'lte' | 'gt' | 'gte';

/** A condition over the core state. Composed with `all`, `any` and `not`. */
export type Predicate =
  | { all: Predicate[] }
  | { any: Predicate[] }
  | { not: Predicate }
  | { fact: FactKey; op: Comparator; value: number };

/**
 * What a rule does. The closed operations of this session are:
 *
 * - `modifier`: the outcome of an action is multiplied for a number of minutes;
 * - `consume`: a quantity is subtracted from one of the body's own stores;
 * - `create`: a **mass of matter is raised on the ground** — the record names no
 *   kind, only how many kilograms and over how wide a footprint, and the world's
 *   own substance decides the rest (`structure.ts`). This is the first consumer
 *   of the closed core's `create`: the rule is the idea, the body's hands are
 *   the interpreter, and what stands afterwards is a heap of earth with a height
 *   and a lee, not a named object.
 *
 * `move`, `transform`, `bind` and `destroy` are part of the closed core the
 * constitution names, but they have no consumer in the body layer yet, so the
 * interpreter refuses them instead of pretending: a rule that cannot be applied
 * is not an invention, it is a sentence.
 */
export type Effect =
  | { op: 'modifier'; outcome: OutcomeKey; factor: number; minutes: number }
  | { op: 'consume'; target: ResourceKey; amount: number }
  | { op: 'create'; record: 'structure'; matterKg: number; spanTiles: number };

export interface Cost {
  target: ResourceKey;
  amount: number;
}

/** Where a record came from: who, when, where, and through which mind. */
export interface Origin {
  agent: string;
  tick: number;
  place: { x: number; y: number };
  /**
   * How it reached the mind that holds it: `model` when a deliberating model
   * proposed it, `outcome` when the body's own measured history did, and
   * `teaching`/`imitation` when it was copied from another body — shown, or
   * watched. All four go through the same validation, and none of them is
   * proof: only the trials of the holder are.
   */
  via: 'model' | 'outcome' | 'teaching' | 'imitation';
}

/** One measured realisation that justified (or contradicted) a record. */
export interface Evidence {
  tick: number;
  outcome: OutcomeKey;
  /** What the body got. */
  value: number;
  /** What it got above its own baseline, minus what the trial cost. */
  net: number;
}

export interface ConceptRecord {
  id: string;
  /** An invented string. Empty while nobody has named the thing. */
  kind: string;
  /** An invented word. Empty while the world has no word for it. */
  label: string;
  props: Record<string, number | string | boolean>;
  /** Concept ids this one was derived from. All of them must exist. */
  parents: string[];
  origin: Origin;
  evidence: Evidence[];
  since: number;
  until: number | null;
}

export interface RuleRecord {
  id: string;
  when: Predicate;
  then: Effect[];
  cost: Cost[];
  origin: Origin;
  adoption: { state: 'trial' | 'adopted' | 'rejected'; realisations: number; wins: number; losses: number };
  since: number;
  until: number | null;
  /** The earliest simulated minute this rule may fire again. */
  cooldownUntil: number;
  /** Last minute it was used, adopted or not: what forgetting counts from. */
  lastUsed: number;
  /**
   * How this copy came out of another mind, when it did. A copy is a new
   * record with its own trials and no evidence: what somebody else measured is
   * not what this body measured, and transmission carries no proof.
   */
  transmission?: { mode: 'teaching' | 'imitation'; from: string; fidelity: number } | null;
}

/** A concept and the rule that makes it executable. Both live on the body
 *  that holds them: knowledge is a property of a mind, not of a place. */
export interface Technique {
  concept: ConceptRecord;
  rule: RuleRecord;
}

/** A rule in force on a body: what it changes, until when, and what it costs. */
export interface ActiveEffect {
  ruleId: string;
  outcome: OutcomeKey;
  factor: number;
  until: number;
  firedAt: number;
  /** Paid when it fired, in the outcome's own unit, and what the trial spent. */
  spent: number;
  /** The body's baseline for that outcome at the moment it fired. */
  baseline: number;
  /** What the outcome actually produced inside the window. */
  gained: number;
  realisations: number;
}

/** A body's own running mean of what an outcome gives it. */
export interface Baseline {
  mean: number;
  n: number;
}

/** The part of a body the interpreter reads and writes. Structural on purpose:
 *  `ontology.ts` never imports the body layer, so the body can import it. */
export interface RuleHost {
  id: string;
  x: number;
  y: number;
  energyKcal: number;
  waterL: number;
  fatKcal: number;
  /** Body mass, kg: the labour a heap costs this body is its own (`heapLabourKcal`). */
  massKg: number;
  /**
   * The heat the moving air takes from this body, kcal per simulated day as
   * measured over `BODY.WIND_MEASURE_MINUTES` — the burden a lee is proposed
   * from (`windPaysForALee`). 0 for a body that has measured nothing.
   */
  windKcal: number;
  techniques: Technique[];
  effects: ActiveEffect[];
  baselines: Record<string, Baseline>;
}

/** The facts of one body at one instant, assembled by the body layer. */
export interface RuleSubject {
  water: number;
  energy: number;
  warmth: number;
  coreC: number;
  fatigue: number;
  injury: number;
  health: number;
  distress: number;
  fear: number;
}

export interface RuleAir {
  temperature: number;
  precipitation: number;
  windSpeed: number;
}

export interface RuleGround {
  food: number;
  shelter: number;
  water: boolean;
}

export function factsOf(subject: RuleSubject, air: RuleAir, ground: RuleGround, daylight: number, others: number): FactSheet {
  return {
    'body.water': subject.water,
    'body.energy': subject.energy,
    'body.fatigue': subject.fatigue,
    'body.warmth': subject.warmth,
    'body.coreC': subject.coreC,
    'body.injury': subject.injury,
    'body.health': subject.health,
    'body.distress': subject.distress,
    'body.fear': subject.fear,
    'air.temperature': air.temperature,
    'air.precipitation': air.precipitation,
    'air.windSpeed': air.windSpeed,
    'air.daylight': daylight,
    'ground.food': ground.food,
    'ground.shelter': ground.shelter,
    'ground.water': ground.water ? 1 : 0,
    'self.others': others,
  };
}

/* -------------------------------------------------------------------------- */
/* Predicates                                                                  */
/* -------------------------------------------------------------------------- */

export function evalPredicate(predicate: Predicate, facts: FactSheet): boolean {
  if ('all' in predicate) return predicate.all.every((p) => evalPredicate(p, facts));
  if ('any' in predicate) return predicate.any.some((p) => evalPredicate(p, facts));
  if ('not' in predicate) return !evalPredicate(predicate.not, facts);
  const value = facts[predicate.fact];
  if (typeof value !== 'number' || !Number.isFinite(value)) return false;
  switch (predicate.op) {
    case 'lt': return value < predicate.value;
    case 'lte': return value <= predicate.value;
    case 'gt': return value > predicate.value;
    case 'gte': return value >= predicate.value;
    default: return false;
  }
}

/** The leaves of a condition, in reading order: what the sheet shows. */
export function conditionsOf(predicate: Predicate): Array<{ fact: FactKey; op: Comparator; value: number; negated: boolean }> {
  const out: Array<{ fact: FactKey; op: Comparator; value: number; negated: boolean }> = [];
  const walk = (p: Predicate, negated: boolean): void => {
    if ('all' in p) { for (const q of p.all) walk(q, negated); return; }
    if ('any' in p) { for (const q of p.any) walk(q, negated); return; }
    if ('not' in p) { walk(p.not, !negated); return; }
    out.push({ fact: p.fact, op: p.op, value: p.value, negated });
  };
  walk(predicate, false);
  return out;
}

export function termsOf(predicate: Predicate): number {
  return conditionsOf(predicate).length;
}

/* -------------------------------------------------------------------------- */
/* The interpreter                                                             */
/* -------------------------------------------------------------------------- */

/** How much a body's outcome is multiplied right now, and by which rules. */
export function modifierFactor(host: RuleHost, outcome: OutcomeKey, tick: number): number {
  let factor = 1;
  for (const effect of host.effects) {
    if (effect.outcome !== outcome || effect.until <= tick) continue;
    factor *= effect.factor;
  }
  // Stacking is bounded: two techniques that help are worth more than one, and
  // four of them are not a perpetual motion machine.
  return clamp(factor, ONTOLOGY.FACTOR_MIN / 2, ONTOLOGY.FACTOR_MAX * 2);
}

/**
 * Record what an outcome actually produced.
 *
 * The baseline is the body's own mean of that outcome *without* a rule, so it is
 * only updated while nothing modifies it: otherwise the technique would be
 * measured against itself and every invention would win. A realisation inside a
 * window is what a trial is measured on.
 */
export function noteOutcome(host: RuleHost, outcome: OutcomeKey, value: number, tick: number): void {
  if (!Number.isFinite(value) || value < 0) return;
  const active = host.effects.find((e) => e.outcome === outcome && e.until > tick);
  if (active) {
    active.gained += value;
    active.realisations += 1;
    return;
  }
  const baseline = host.baselines[outcome] ?? { mean: value, n: 0 };
  baseline.n += 1;
  baseline.mean += (value - baseline.mean) / Math.min(baseline.n, ONTOLOGY.BASELINE_TAU);
  host.baselines[outcome] = baseline;
}

/** What a rule fired, as the chronicle reports it. */
export interface Firing {
  technique: Technique;
  spent: number;
  until: number;
  /**
   * The kilograms a `create` effect asks to raise, or 0 when the rule raises
   * nothing. It is what the body layer turns into an errand: the firing of a
   * rule is the *decision* to raise; the raising itself costs the day.
   */
  creates: number;
}

/**
 * Weigh a body's rules against the facts of this instant, and start the ones
 * that hold. The cost is paid here, out of the body's own store: a rule that
 * cannot be paid for does not fire, because a technique is effort and effort
 * costs something.
 */
export function fireTechniques(host: RuleHost, facts: FactSheet, tick: number): Firing[] {
  const fired: Firing[] = [];
  for (const technique of host.techniques) {
    const rule = technique.rule;
    if (rule.until != null && rule.until <= tick) continue;
    if (rule.adoption.state === 'rejected') continue;
    if (rule.cooldownUntil > tick) continue;
    if (!evalPredicate(rule.when, facts)) continue;

    // Everything the rule costs: the price recorded on it and any store an
    // effect consumes. A rule can never spend what the body does not have, so a
    // technique that cannot be paid for simply does not fire.
    // What the trial may be charged for is what was paid in the unit its
    // outcome is measured in: any other store is spent, but cannot be
    // subtracted from a number in a different unit (see `cost-unit`).
    const measured = rule.then.find((e) => e.op === 'modifier') as { op: 'modifier'; outcome: OutcomeKey } | undefined;
    const unit = measured ? COST_UNITS[measured.outcome] : null;
    const charges: Array<{ target: ResourceKey; amount: number }> = [...rule.cost];
    for (const effect of rule.then) if (effect.op === 'consume') charges.push({ target: effect.target, amount: effect.amount });
    const total = new Map<ResourceKey, number>();
    for (const charge of charges) total.set(charge.target, (total.get(charge.target) ?? 0) + charge.amount);
    let payable = true;
    for (const [target, amount] of total) if (storeOf(host, target) < amount) payable = false;
    if (!payable) continue;

    let spent = 0;
    for (const charge of charges) {
      const before = storeOf(host, charge.target);
      const after = Math.max(0, before - charge.amount);
      setStore(host, charge.target, after);
      if (unit && charge.target === unit) spent += before - after;
    }

    const creates = rule.then.find((e) => e.op === 'create');
    const raisedKg = creates && creates.op === 'create' ? creates.matterKg : 0;
    let until = tick;
    for (const effect of rule.then) {
      if (effect.op !== 'modifier') continue;
      until = Math.max(until, tick + effect.minutes);
      const baseline = host.baselines[effect.outcome]?.mean ?? 0;
      // One window per rule and outcome: a second firing replaces the first
      // rather than stacking two identical effects in the same list.
      host.effects = host.effects.filter((e) => e.ruleId !== rule.id || e.until <= tick);
      host.effects.push({
        ruleId: rule.id,
        outcome: effect.outcome,
        factor: effect.factor,
        until: tick + effect.minutes,
        firedAt: tick,
        spent,
        baseline,
        gained: 0,
        realisations: 0,
      });
    }
    // A rule that raises matter commits the body to the work it takes: it cannot
    // fire again until that work is done, or the idea would be re-decided every
    // tick and a heap would never be finished.
    const work = raisedKg > 0 ? workMinutesFor(raisedKg) : 0;
    rule.cooldownUntil =
      Math.max(until, tick + ONTOLOGY.MODIFIER_MIN_MINUTES, tick + work) + ONTOLOGY.RULE_GAP_MINUTES;
    rule.lastUsed = tick;
    fired.push({ technique, spent, until, creates: raisedKg });
  }
  return fired;
}

/** What happened to a rule when its window closed. */
export interface RuleSettlement {
  technique: Technique;
  /** What it yielded above the body's baseline, minus what it cost. */
  net: number;
  realisations: number;
  /** The adoption state after this window, and whether it changed. */
  state: RuleRecord['adoption']['state'];
  changed: boolean;
  /** True when this window made the record decidable. */
  decided: boolean;
}

/**
 * The one place a trial becomes a verdict: once a rule has enough realisations,
 * the share of them that paid decides whether the world keeps the idea. Every
 * operation that produces realisations — a modifier window, a raising — goes
 * through here, so no operation can invent its own arithmetic of adoption.
 */
function settleAdoption(rule: RuleRecord): boolean {
  const before = rule.adoption.state;
  if (rule.adoption.state === 'trial' && rule.adoption.realisations >= ONTOLOGY.TRIAL_REALISATIONS) {
    const windows = rule.adoption.wins + rule.adoption.losses;
    const ratio = windows ? rule.adoption.wins / windows : 0;
    if (ratio >= ONTOLOGY.ADOPT_WIN_FRACTION) rule.adoption.state = 'adopted';
    else if (ratio <= ONTOLOGY.REJECT_WIN_FRACTION) rule.adoption.state = 'rejected';
  }
  return rule.adoption.state !== before;
}

/**
 * Record one realisation of a `create` rule, and whether the act paid.
 *
 * Two things are measured here, and both are outcomes the act really has:
 *
 *  - a raising the ground *refused* (water, a face, no earth within reach, no
 *    room) is a heap that does not stand, so the rule lost that realisation;
 *  - a heap that stood is measured over `STRUCTURE.LEE_TRIAL_DAYS` against the
 *    metabolic fuel its hours cost: it wins only if the warmth its lee really
 *    returned is at least `STRUCTURE.LEE_WORTH_RATIO` times that fuel
 *    (`body.ts`, `settleRaisingTrial`). Until session 128 standing was enough,
 *    which adopted a rule on a heap that never sheltered anybody; the benefit
 *    is now the heap's own measurement, not a price written for it.
 *
 * A body that never tries collects no evidence either way, so inaction cannot
 * adopt anything.
 */
export function noteRaising(
  host: RuleHost,
  ruleId: string,
  raised: boolean,
  tick: number,
): { state: RuleRecord['adoption']['state']; changed: boolean } | null {
  const technique = host.techniques.find((t) => t.rule.id === ruleId);
  if (!technique) return null;
  const rule = technique.rule;
  rule.adoption.realisations += 1;
  if (raised) rule.adoption.wins += 1;
  else rule.adoption.losses += 1;
  const changed = settleAdoption(rule);
  rule.lastUsed = Math.max(rule.lastUsed, tick);
  return { state: rule.adoption.state, changed };
}

/**
 * Keep a record's trail to the realisations its readers can see.
 *
 * The trail is the record's own measured history (the constitution's
 * `Concept.evidence[]`), and it is a cache, not a log: nothing in the engine
 * reads past the latest `ONTOLOGY.EVIDENCE_KEEP` realisations, which are the ones
 * the sheet's view carries. Two writers have to agree on that number — the
 * settlement that appends and the load that heals a snapshot written when the
 * trail was longer — and with one function they cannot drift.
 *
 * Measured on the deployed world (session 144): 24 realisations per record,
 * 6 170 kB of an 11 512 kB state (53.6 %), of which everything past the sixth was
 * carried in every save, every snapshot and every digest for no reader.
 */
export function trimEvidence(technique: Technique): void {
  const trail = technique.concept?.evidence;
  if (!Array.isArray(trail) || trail.length <= ONTOLOGY.EVIDENCE_KEEP) return;
  trail.splice(0, trail.length - ONTOLOGY.EVIDENCE_KEEP);
}

/**
 * Close the windows whose effect is over and decide what they proved.
 *
 * A window with no realisation is *no evidence* — the body paid for a technique
 * that had nothing to apply to — and is not counted either way; it is only
 * remembered as a use. A window with realisations is a trial: the excess over
 * the body's own baseline, minus what the firing cost, is the verdict.
 */
export function settleTechniques(host: RuleHost, tick: number): RuleSettlement[] {
  const out: RuleSettlement[] = [];
  const open = host.effects.filter((e) => e.until > tick);
  const closed = host.effects.filter((e) => e.until <= tick);
  host.effects = open;
  for (const effect of closed) {
    const technique = host.techniques.find((t) => t.rule.id === effect.ruleId);
    if (!technique) continue;
    const rule = technique.rule;
    const excess = effect.gained - effect.baseline * effect.realisations;
    const net = excess - effect.spent;
    const before = rule.adoption.state;
    if (effect.realisations > 0) {
      rule.adoption.realisations += effect.realisations;
      if (net > 0) rule.adoption.wins += 1;
      else rule.adoption.losses += 1;
    }
    const decided = settleAdoption(rule);
    technique.concept.evidence.push({ tick, outcome: effect.outcome, value: effect.gained, net });
    trimEvidence(technique);
    rule.lastUsed = Math.max(rule.lastUsed, tick);
    out.push({ technique, net, realisations: effect.realisations, state: rule.adoption.state, changed: rule.adoption.state !== before, decided });
  }
  return out;
}

/**
 * Forgetting. A technique nobody has used for `FORGET_DAYS` is dropped, and a
 * rejected rule is kept only long enough for the record to be read. Knowledge
 * is not a file: what is not used is lost, which is what makes it history.
 */
export function forgetTechniques(host: RuleHost, tick: number): Technique[] {
  const forgotten: Technique[] = [];
  const keep: Technique[] = [];
  for (const technique of host.techniques) {
    const age = tick - technique.rule.lastUsed;
    const rejected = technique.rule.adoption.state === 'rejected';
    const limit = (rejected ? ONTOLOGY.REJECT_KEEP_DAYS : ONTOLOGY.FORGET_DAYS) * WORLD.MINUTES_PER_DAY;
    if (age > limit) {
      technique.rule.until = tick;
      technique.concept.until = tick;
      forgotten.push(technique);
    } else {
      keep.push(technique);
    }
  }
  if (forgotten.length) host.techniques = keep;
  return forgotten;
}

/** The body's baseline for an outcome, or null when it has never measured it. */
export function baselineOf(host: RuleHost, outcome: OutcomeKey): Baseline | null {
  const baseline = host.baselines[outcome];
  return baseline && baseline.n > 0 ? baseline : null;
}

function storeOf(host: RuleHost, target: ResourceKey): number {
  if (target === 'waterL') return host.waterL;
  if (target === 'fatKcal') return host.fatKcal;
  return host.energyKcal;
}

function setStore(host: RuleHost, target: ResourceKey, value: number): void {
  if (target === 'waterL') host.waterL = value;
  else if (target === 'fatKcal') host.fatKcal = value;
  else host.energyKcal = value;
}

/* -------------------------------------------------------------------------- */
/* Validation of a claim                                                       */
/* -------------------------------------------------------------------------- */

export interface ClaimContext {
  id: string;
  agent: string;
  tick: number;
  place: { x: number; y: number };
  via: Origin['via'];
  /** Concept ids that already exist in the world: a parent must be one of them. */
  known: string[];
}

export interface ClaimVerdict {
  technique: Technique | null;
  /**
   * The word the mind invented for the idea, when it invented one. A word is a
   * record of its own (see `lexicon.ts`): it is carried by the body that says
   * it, it can be shown to somebody else, and it can drift without the rule
   * changing. Null is the honest state of a claim that named nothing.
   */
  lexeme: Lexeme | null;
  reason: string | null;
}

/**
 * Validate what a mind — a model, or the body's own measured history — claims.
 *
 * Structural checks are here, semantic checks are the world's: a fact that does
 * not exist, a modifier outside its bounds, an outcome the body layer does not
 * measure, a cost in the wrong unit and a rule that changes nothing are all
 * refused. Nothing here matches on a word: `kind` and `label` are carried into
 * the record untouched, because their meaning is the world's business.
 */
export function interpretClaim(raw: unknown, ctx: ClaimContext): ClaimVerdict {
  if (!isRecord(raw)) return { technique: null, lexeme: null, reason: 'schema' };

  const kind = typeof raw.kind === 'string' ? sanitize(raw.kind) : '';
  const label = typeof raw.label === 'string' ? sanitize(raw.label) : '';
  if (label.length > ONTOLOGY.LABEL_MAX) return { technique: null, lexeme: null, reason: 'label-length' };

  const when = parsePredicate(raw.when);
  if (!when) return { technique: null, lexeme: null, reason: 'predicate' };
  if (termsOf(when) === 0) return { technique: null, lexeme: null, reason: 'empty-condition' };
  if (termsOf(when) > ONTOLOGY.PREDICATE_MAX_TERMS) return { technique: null, lexeme: null, reason: 'too-many-terms' };

  if (!Array.isArray(raw.then) || raw.then.length === 0) return { technique: null, lexeme: null, reason: 'no-effect' };
  const then: Effect[] = [];
  for (const item of raw.then) {
    const effect = parseEffect(item);
    if (!effect) return { technique: null, lexeme: null, reason: 'effect' };
    then.push(effect);
  }
  // A rule must change something a body can be measured on: a modified outcome,
  // or matter raised off the ground. A rule that only spends is a sentence.
  if (!then.some((e) => e.op === 'modifier' || e.op === 'create')) return { technique: null, lexeme: null, reason: 'no-effect' };

  const cost: Cost[] = [];
  if (raw.cost != null) {
    if (!Array.isArray(raw.cost)) return { technique: null, lexeme: null, reason: 'cost' };
    for (const item of raw.cost) {
      if (!isRecord(item)) return { technique: null, lexeme: null, reason: 'cost' };
      const target = RESOURCES.find((r) => r === item.target);
      if (!target) return { technique: null, lexeme: null, reason: 'unknown-cost' };
      const amount = num(item.amount);
      if (amount == null || amount < 0 || amount > ONTOLOGY.COST_MAX) return { technique: null, lexeme: null, reason: 'cost-range' };
      cost.push({ target, amount });
    }
  }
  // Conservation of the *experiment*: what a technique costs must be paid in the
  // unit its outcome is measured in, otherwise the trial cannot be compared with
  // its own price and the adoption would be decided by incomparable numbers.
  for (const effect of then) {
    if (effect.op !== 'modifier') continue;
    const unit = COST_UNITS[effect.outcome];
    for (const c of cost) if (c.target !== unit) return { technique: null, lexeme: null, reason: 'cost-unit' };
  }

  const parents: string[] = [];
  if (raw.parents != null) {
    if (!Array.isArray(raw.parents)) return { technique: null, lexeme: null, reason: 'parents' };
    for (const p of raw.parents) {
      if (typeof p !== 'string' || !ctx.known.includes(p)) return { technique: null, lexeme: null, reason: 'unknown-parent' };
      parents.push(p);
    }
  }

  const props = parseProps(raw.props);
  if ('reason' in props) return { technique: null, lexeme: null, reason: props.reason };

  const concept: ConceptRecord = {
    id: `${ctx.id}:c`,
    kind,
    label,
    props: props.props,
    parents,
    origin: { agent: ctx.agent, tick: ctx.tick, place: ctx.place, via: ctx.via },
    evidence: [],
    since: ctx.tick,
    until: null,
  };
  const rule: RuleRecord = {
    id: ctx.id,
    when,
    then,
    cost,
    origin: { agent: ctx.agent, tick: ctx.tick, place: ctx.place, via: ctx.via },
    adoption: { state: 'trial', realisations: 0, wins: 0, losses: 0 },
    since: ctx.tick,
    until: null,
    cooldownUntil: ctx.tick,
    lastUsed: ctx.tick,
  };
  // The word, when the mind invented one, is a record of its own: it can be
  // shown to somebody who already knows the trick, it can drift without the rule
  // changing, and it can be lost while the technique survives.
  const lexeme: Lexeme | null = label
    ? {
      id: `${ctx.id}:w`,
      signature: ruleSignature(rule),
      word: label,
      kind,
      origin: { ...concept.origin },
      since: ctx.tick,
      until: null,
    }
    : null;
  return { technique: { concept, rule }, lexeme, reason: null };
}

function parsePredicate(raw: unknown, depth = 0): Predicate | null {
  if (!isRecord(raw) || depth > 3) return null;
  if (Array.isArray(raw.all)) {
    const all = raw.all.map((p) => parsePredicate(p, depth + 1));
    return all.some((p) => p == null) ? null : { all: all as Predicate[] };
  }
  if (Array.isArray(raw.any)) {
    const any = raw.any.map((p) => parsePredicate(p, depth + 1));
    return any.some((p) => p == null) ? null : { any: any as Predicate[] };
  }
  if (raw.not != null) {
    const inner = parsePredicate(raw.not, depth + 1);
    return inner ? { not: inner } : null;
  }
  const fact = FACT_KEYS.find((k) => k === raw.fact);
  if (!fact) return null;
  if (raw.op !== 'lt' && raw.op !== 'lte' && raw.op !== 'gt' && raw.op !== 'gte') return null;
  const value = num(raw.value);
  if (value == null) return null;
  return { fact, op: raw.op, value };
}

function parseEffect(raw: unknown): Effect | null {
  if (!isRecord(raw)) return null;
  if (raw.op === 'modifier') {
    const outcome = OUTCOMES.find((o) => o === raw.outcome);
    if (!outcome) return null;
    const factor = num(raw.factor);
    const minutes = num(raw.minutes);
    if (factor == null || factor < ONTOLOGY.FACTOR_MIN || factor > ONTOLOGY.FACTOR_MAX) return null;
    if (factor === 1) return null;
    if (minutes == null || minutes < ONTOLOGY.MODIFIER_MIN_MINUTES || minutes > ONTOLOGY.MODIFIER_MAX_MINUTES) return null;
    return { op: 'modifier', outcome, factor, minutes };
  }
  if (raw.op === 'consume') {
    const target = RESOURCES.find((r) => r === raw.target);
    const amount = num(raw.amount);
    if (!target || amount == null || amount < 0 || amount > ONTOLOGY.COST_MAX) return null;
    return { op: 'consume', target, amount };
  }
  if (raw.op === 'create') {
    // One record kind exists, because one consumer exists: a mass of matter the
    // body layer knows how to raise. A claim that creates anything else is not
    // refused for being wrong — it is refused because nothing would happen.
    if (raw.record !== 'structure') return null;
    const matterKg = num(raw.matterKg);
    const spanTiles = num(raw.spanTiles);
    if (matterKg == null || matterKg < STRUCTURE.MATTER_MIN_KG || matterKg > STRUCTURE.MATTER_MAX_KG) return null;
    if (spanTiles == null || spanTiles < STRUCTURE.SPAN_MIN_TILES || spanTiles > STRUCTURE.SPAN_MAX_TILES) return null;
    return { op: 'create', record: 'structure', matterKg: Math.round(matterKg), spanTiles: Math.round(spanTiles) };
  }
  // `move`, `transform`, `bind`, `destroy`: named by the closed core, not yet
  // interpreted, and therefore refused rather than half-applied.
  return null;
}

/* -------------------------------------------------------------------------- */
/* The proposer of last resort                                                 */
/* -------------------------------------------------------------------------- */

/**
 * The needs a body can work something out *about*, with the level at which each
 * of them stops being comfortable and the direction a healthy body is in.
 *
 * A hypothesis is about what is failing. A body short of water works out
 * something about water, not about the wind, and this is the only place where
 * the choice is made. The thresholds are the body layer's own (a physiological
 * limit, never a cultural one) and the facts are the same numbers the
 * interpreter already reads: this table adds no vocabulary to the world.
 *
 * `healthy` is the direction the body must be in for the rule to apply, which
 * is also the direction in which it can act at all: a fed body experiments
 * (`fireTechniques` runs only above hunger), a tired, hurt or overheated one
 * stops. A condition placed on the unhealthy side of a store would be a
 * sentence the body can never be in the state to try.
 */
const FAILING_NEEDS: ReadonlyArray<{ fact: FactKey; healthy: Comparator; threshold: number }> = [
  { fact: 'body.energy', healthy: 'gte', threshold: BODY.HUNGER_BELOW },
  { fact: 'body.water', healthy: 'gte', threshold: BODY.THIRST_BELOW },
  { fact: 'body.coreC', healthy: 'gte', threshold: BODY.COLD_SEEK_BELOW_C },
  { fact: 'body.fatigue', healthy: 'lte', threshold: BODY.SLEEP_ABOVE },
  { fact: 'body.coreC', healthy: 'lte', threshold: BODY.HOT_SEEK_ABOVE_C },
  { fact: 'body.injury', healthy: 'lte', threshold: BODY.INJURY_FAILS_ABOVE },
];

/**
 * The need that is failing hardest, measured in resolution steps of its own
 * fact, or null when the body is comfortable in every one of them. `depth` is
 * how far past the body layer's own threshold the need is, in those steps —
 * the one quantity that says how urgent it is, in the unit of the fact itself.
 *
 * It is exported because a group is a group *of the same failing need* (S4):
 * the alternative was a second table of thresholds for people who decide
 * together, and a second table is a second world.
 */
export function failingNeedOf(facts: FactSheet): { fact: FactKey; healthy: Comparator; depth: number } | null {
  let worst: { fact: FactKey; healthy: Comparator; depth: number } | null = null;
  let depth = 0;
  for (const need of FAILING_NEEDS) {
    const value = facts[need.fact];
    if (typeof value !== 'number' || !Number.isFinite(value)) continue;
    const past = need.healthy === 'gte' ? need.threshold - value : value - need.threshold;
    const severity = past > 0 ? past / FACT_STEP[need.fact] : 0;
    if (severity > depth) {
      depth = severity;
      worst = { fact: need.fact, healthy: need.healthy, depth: severity };
    }
  }
  return worst;
}

/**
 * A hypothesis drawn from a body's own measured history.
 *
 * This is the proposer that exists when no mind is available: it does not know
 * what anything is called and it invents no word. It looks at the outcome the
 * body has actually measured, conditions the rule on the need that is failing
 * (or on a fact drawn over the vocabulary when nothing is), at the resolution of
 * that fact, and tries a factor and a price from a small documented grid.
 *
 * The one problem whose answer is not a modifier is the wind: the thing a body
 * that pays for the moving air can make that a body in still air cannot is a
 * lee, so such a body proposes a `create` of matter (a heap of earth) whenever
 * the air is moving and the ground around it is open. It is the same producer
 * and the same interpreter — the deterministic mind invents a construction, not
 * only a better way to forage — which is what lets a world with no model raise a
 * windbreak it wants.
 */
export function proposeFromHistory(host: RuleHost, facts: FactSheet, tick: number): ClaimVerdict {
  const baseline = baselineOf(host, 'forage.kcal');
  if (!baseline || baseline.n < ONTOLOGY.PROPOSE_MIN_REALISATIONS) return { technique: null, lexeme: null, reason: 'no-experience' };
  // One idea at a time: a body that is already testing a hypothesis finishes the
  // trial before it works out another. The trial that counts is **its own**
  // (`origin.agent` is this body): a record a body *learned* from somebody else
  // is not an experiment it designed, and letting a copy block the mind that
  // holds it made knowledge suppress invention. Measured before this rule
  // (seed 1234, band of 18, 40 days): 5 ideas in 960 asks, because 103 copied
  // trials were sitting on the band and a copy lives until it is forgotten
  // (`FORGET_DAYS`). One idea at a time means one *experiment* at a time.
  if (host.techniques.some((t) => t.rule.adoption.state === 'trial'
    && t.rule.origin.agent === host.id
    && (t.rule.until == null || t.rule.until > tick))) {
    return { technique: null, lexeme: null, reason: 'already-trying' };
  }
  const roll = hash4(hashId(host.id), Math.floor(tick), 0x51ee, 3);
  if (roll > ONTOLOGY.PROPOSE_CHANCE) return { technique: null, lexeme: null, reason: 'not-now' };

  // What is failing decides the subject of the idea. Because that choice follows
  // from the body's state instead of from a draw over the whole vocabulary, the
  // same problem can produce the same idea again in another life — which is the
  // only way the world can *rediscover* something it has lost (S3).
  //
  // A comfortable body has no problem to solve, so it explores instead: the
  // subject is drawn over the whole vocabulary as it always was. Idle curiosity
  // is what keeps a band's ideas from collapsing onto its hungers.
  const failing = failingNeedOf(facts);

  // A body that pays for the wind has a problem its own hands can answer, and the
  // answer is not a word: it is the act of raising a mass of earth on open ground
  // where the air moves, so that the ground it stands on afterwards gives a lee.
  // The idea is therefore a `create` rule, not a modifier: *while I am still warm
  // enough to labour, and the ground around me gives me no shelter, and the air is
  // moving, take the largest mass a pair of hands can raise and heap it here.*
  //
  // **What is asked has changed (session 146), and it is the whole defect this
  // unit is.** The branch used to fire when the body was *cold at the instant the
  // world asked it* — cold failing as the deepest need, at the moment of a turn.
  // Measured on seed 1234 over 40 simulated days: the band is cold-failing in
  // **1.05 %** of its body-minutes, while the moving air takes a mean **279
  // kcal/day** from each body — the two are not the same quantity at all, because a
  // naked body defends its core (vasoconstriction, shivering) and pays for the wind
  // in fuel long before its temperature crosses `COLD_SEEK_BELOW_C`. So the heap
  // could only be invented in the rare minute both coincided, and on seed 7, whose
  // air is warm (the wind takes 97 kcal/day and the band hardly shivers), never.
  //
  // Now the question is the one the world can answer with a measurement: **does
  // the heat the air has taken from me pay for the hours a heap costs?**
  // (`windPaysForALee`: `Body.windKcal` held for the trial window against the
  // labour of the largest heap, both in kcal, one yardstick with the trial that
  // will judge it). It fires whether or not the body is cold at that instant, and
  // it does not fire in a world with no cold in it — which is the world's answer,
  // and the difference between a mechanism and a lucky threshold.
  //
  // A more urgent problem is not displaced: a body that is hungry, thirsty, tired
  // or hurt proposes about that, and a lee is worked out when nothing else is
  // failing or when the cold is what is failing.
  const leeIsTheAnswer = (failing == null || (failing.fact === 'body.coreC' && failing.healthy === 'gte'))
    && windPaysForALee(host);
  if (leeIsTheAnswer) {
    const claim = {
      kind: '',
      label: '',
      props: { fact: 'body.coreC' as const, step: FACT_STEP['body.coreC'] },
      // The condition is on the **healthy** side of the cold store, on purpose and
      // for the same reason as every other hypothesis: a body that is already too
      // cold to work does not begin a day of hard labour — it seeks a lee or
      // huddles — so a rule written on the cold side would be a sentence the body
      // can never be in the state to try. It also needs the air moving and the
      // ground open, which is where a lee is worth anything at all.
      when: {
        all: [
          { fact: 'body.coreC', op: 'gte', value: BODY.COLD_SEEK_BELOW_C },
          { fact: 'ground.shelter', op: 'lt', value: BODY.SHELTER_MIN },
          { fact: 'air.windSpeed', op: 'gt', value: ONTOLOGY.SHELTER_RAISE_WIND_MPS },
        ],
      },
      // The largest mass one body lifts in a day, on the narrowest footprint that
      // stands tall enough to break the wind: a smaller heap is a bucket of earth
      // with no lee, and a broader one only spreads the same matter thinner.
      then: [{ op: 'create', record: 'structure', matterKg: STRUCTURE.MATTER_MAX_KG, spanTiles: STRUCTURE.SPAN_MIN_TILES }],
      cost: [],
      parents: [],
    };
    const verdict = interpretClaim(claim, {
      id: `${host.id}:${Math.floor(tick)}`,
      agent: host.id,
      tick,
      place: { x: host.x, y: host.y },
      via: 'outcome',
      known: host.techniques.map((t) => t.concept.id),
    });
    // A mind that already holds this answer does not work it out a second time.
    // It falls through to the general draw instead of refusing outright: a body
    // with the heap in hand still has something to think about, and the shape it
    // would have proposed is exactly one it already knows.
    if (!verdict.technique || !holdsSignature(host, ruleSignature(verdict.technique.rule))) return verdict;
  }

  const fact = failing?.fact
    ?? FACT_KEYS[Math.floor(hash4(hashId(host.id), Math.floor(tick), 1, 5) * FACT_KEYS.length) % FACT_KEYS.length];
  const step = FACT_STEP[fact];
  const current = facts[fact];
  // The threshold sits one resolution past the body's own value, on the healthy
  // side: the rule applies as soon as the body is a little closer to well than
  // it was when it measured the outcome, which is when it is able to act on it.
  const healthy: Comparator = failing
    ? failing.healthy
    : hash4(hashId(host.id), Math.floor(tick), 2, 9) < 0.5 ? 'gte' : 'lte';
  const raise = hash4(hashId(host.id), Math.floor(tick), 3, 11);
  const value = healthy === 'gte' ? current + step * (0.5 + raise) : current - step * (0.5 + raise);
  const op: Comparator = healthy;
  const factors = [1.15, 1.25, 1.35, 1.5, 1.7];
  const factor = factors[Math.floor(hash4(hashId(host.id), Math.floor(tick), 4, 13) * factors.length) % factors.length];
  const prices = [0.08, 0.15, 0.25, 0.4];
  const price = prices[Math.floor(hash4(hashId(host.id), Math.floor(tick), 5, 17) * prices.length) % prices.length];
  const minutes = ONTOLOGY.MODIFIER_MIN_MINUTES + Math.round(hash4(hashId(host.id), Math.floor(tick), 6, 19) * 4) * 30;

  const claim = {
    kind: '',
    label: '',
    props: { fact, step },
    when: { fact, op, value },
    then: [{ op: 'modifier', outcome: 'forage.kcal', factor, minutes }],
    cost: [{ target: COST_UNITS['forage.kcal'], amount: Math.round(baseline.mean * price * 10) / 10 }],
    parents: [],
  };
  const verdict = interpretClaim(claim, {
    id: `${host.id}:${Math.floor(tick)}`,
    agent: host.id,
    tick,
    place: { x: host.x, y: host.y },
    via: 'outcome',
    known: host.techniques.map((t) => t.concept.id),
  });
  // The draw can land on a shape this mind already holds: a threshold one step
  // past a fact it worked out before, the same factor and the same price. That
  // is not a discovery, it is the same thought arriving twice, and it is refused
  // with the reason a screen can show (`holdsSignature`).
  if (verdict.technique && holdsSignature(host, ruleSignature(verdict.technique.rule))) {
    return { technique: null, lexeme: null, reason: 'known-idea' };
  }
  return verdict;
}

/* -------------------------------------------------------------------------- */
/* Identity of an idea                                                         */
/* -------------------------------------------------------------------------- */

/** The signature of every rule already seen, keyed on the rule itself. */
const SIGNATURES = new WeakMap<object, string>();

/**
 * The signature of a thought: what two records must agree on to be the same
 * idea held by two minds.
 *
 * It is the *shape* of the record and not its numbers, on purpose. A copy that
 * drifts a threshold by one step or a factor by a tenth is a version of the same
 * idea, and a body that learned a slightly worse way of doing a thing still
 * holds the thing: what makes it a different idea is a different condition or a
 * different effect. Grouping by signature is what makes *one concept with
 * twenty holders* possible; the same signature turning up after the record had
 * been lost is what a rediscovery is.
 */
export function ruleSignature(rule: Pick<RuleRecord, 'when' | 'then' | 'cost'>): string {
  // A record's shape never changes after it is written (`when`, `then` and
  // `cost` are only ever replaced by a whole new record), so the signature is
  // computed once per record and kept beside it. It is read on every look a
  // body takes at its own knowledge — the map's body view, the naming scan, the
  // transmission check — and a band that has lived long enough to hold a few
  // thousand records was spending a measurable share of the tick rebuilding the
  // same strings. The cache is a cache of a function, never state of the world:
  // it is keyed on the record's own identity, it dies with it, and a snapshot
  // reloaded from disk simply fills it again (the same strings, the same world).
  const cached = SIGNATURES.get(rule as object);
  if (cached !== undefined) return cached;
  const effects = rule.then.map(effectKey).sort().join('+');
  const cost = rule.cost.map((c) => c.target).sort().join('+');
  const signature = `${predicateKey(rule.when)}|${effects}|${cost}`;
  SIGNATURES.set(rule as object, signature);
  return signature;
}

/**
 * Whether a mind already holds an idea of this shape.
 *
 * **One idea, one copy.** Two records with the same signature are versions of
 * one thought (`ruleSignature`): a copy that drifts a threshold or a factor is
 * still the same thing known, and a mind that holds it twice does not know it
 * twice. It pays for it twice — every copy fires on its own clock, and two live
 * windows of the same modifier multiply each other (`modifierFactor`) — and it
 * carries the copy in every snapshot, every digest and every reload for as long
 * as memory lasts.
 *
 * The transmission path refused to hand a mind a second copy of the shape the
 * *teacher* showed (what can still change hands is the *word*, see `transmit.ts`),
 * and the delivery of an invention did not, so a body that re-derived something
 * it knew appended a duplicate. Measured on the deployed world at tick 259 685
 * (2026-12-10, 17 living bodies, the engine's own `ruleSignature`): **4 319
 * records against 715 distinct shapes**, of which **1 119 (25.9 %) were a second …
 * fifteenth copy of a shape the same mind already held**, and `techniques` were
 * **9.69 MB of the state's 11.19 MB**. The transmission path also compared the
 * teacher's signature rather than the copy's, which let drifted copies through;
 * it now reads the copy's own. A snapshot written before this rule is read back
 * one copy per shape (`collapseTechniques`).
 */
export function holdsSignature(host: { techniques: Technique[] }, signature: string): boolean {
  return host.techniques.some((t) => ruleSignature(t.rule) === signature);
}

function predicateKey(predicate: Predicate): string {
  if ('all' in predicate) return `all(${predicate.all.map(predicateKey).join(',')})`;
  if ('any' in predicate) return `any(${predicate.any.map(predicateKey).join(',')})`;
  if ('not' in predicate) return `not(${predicateKey(predicate.not)})`;
  return `${predicate.fact}${predicate.op}`;
}

function effectKey(effect: Effect): string {
  if (effect.op === 'modifier') {
    const band = effect.factor > 1.05 ? 'up' : effect.factor < 0.95 ? 'down' : 'same';
    return `${effect.outcome}:${band}:${Math.round(effect.minutes / 120)}`;
  }
  if (effect.op === 'create') {
    // Two rules that raise a mass of the same size are the same idea even when
    // they were claimed with different words; two sizes are two ideas.
    return `${effect.record}:${effect.matterKg}:${effect.spanTiles}`;
  }
  return `${effect.target}-`;
}

/* -------------------------------------------------------------------------- */
/* Views                                                                       */
/* -------------------------------------------------------------------------- */

export interface TechniqueView {
  id: string;
  kind: string;
  label: string;
  /** Who named it, when the word in use came from a mind other than its author. */
  namedBy: { agent: string; via: Origin['via']; since: number } | null;
  since: number;
  until: number | null;
  state: RuleRecord['adoption']['state'];
  realisations: number;
  wins: number;
  losses: number;
  via: Origin['via'];
  /** Where a copy came from, when this record was learned rather than worked out. */
  transmission: RuleRecord['transmission'] | null;
  /** The idea this record is a version of: copies of one thought share it. */
  signature: string;
  conditions: Array<{ fact: FactKey; op: Comparator; value: number; negated: boolean }>;
  effects: Effect[];
  cost: Cost[];
  evidence: Evidence[];
}

/**
 * What the inhabitant sheet shows of a body's knowledge.
 *
 * The word comes from the body's own lexicon, not from the record: a body that
 * learned the trick by watching has the rule and no name for it, and a body that
 * was told the name of an idea it already held has the name without a new rule.
 * The record's own `label` is what its author called it at the moment it was
 * written — etymology, kept for the archive, never overwritten by a copy.
 */
export function techniqueViews(host: { techniques: Technique[]; lexicon: Lexeme[] }): TechniqueView[] {
  // One pass over the lexicon for the whole body, not one pass per technique
  // (see `wordIndex`): the sheet of a mind that holds hundreds of records is
  // read on every drawn frame of the map.
  const words = wordIndex(host);
  return host.techniques.map((t) => {
    const signature = ruleSignature(t.rule);
    const word = words.get(signature) ?? null;
    return {
      id: t.rule.id,
      kind: word ? word.kind || t.concept.kind : t.concept.kind,
      label: word ? word.word : t.concept.label,
      namedBy: word ? { agent: word.origin.agent, via: word.origin.via, since: word.since } : null,
      since: t.concept.since,
      until: t.concept.until,
      state: t.rule.adoption.state,
      realisations: t.rule.adoption.realisations,
      wins: t.rule.adoption.wins,
      losses: t.rule.adoption.losses,
      via: t.rule.origin.via,
      transmission: t.rule.transmission ?? null,
      signature,
      conditions: conditionsOf(t.rule.when),
      effects: t.rule.then,
      cost: t.rule.cost,
      // The latest realisations, and the only ones a record keeps
      // (`ONTOLOGY.EVIDENCE_KEEP`): the view must not be able to show more than
      // the settlement writes, or the number would be two numbers again.
      evidence: (t.concept.evidence ?? []).slice(-ONTOLOGY.EVIDENCE_KEEP),
    };
  });
}

/** One word, as the Codex shows it: how many minds say it, and since when. */
export interface ConceptWord {
  word: string;
  kind: string;
  holders: number;
  since: number;
}

/** One record of the world's model of itself, as the Codex renders it. */
export interface ConceptView extends TechniqueView {
  /** How many living or dead bodies hold this record. */
  holders: number;
  origin: Origin;
  /**
   * Every word the holders use for this idea. One entry is a shared name; two
   * entries are two groups that worked out the same thing and called it
   * differently, which is a divergence and not a defect.
   */
  words: ConceptWord[];
}

/**
 * The world's ontology, folded out of the bodies that hold it. There is no
 * separate table and no separate truth: a concept exists because somebody
 * carries it, and a record held by twenty people is one concept with twenty
 * holders. The words are folded with it, because a name is a thing people say
 * to each other and not a property of the rule.
 */
export function codexOf(bodies: Array<{ techniques: Technique[]; lexicon: Lexeme[] }>): ConceptView[] {
  // One entry per *idea*, not per record: two bodies that hold the same
  // signature hold the same thought, whether one showed it to the other or both
  // worked it out. The earliest record is the one the Codex shows, because a
  // record's age is the age of the idea it carries.
  const bySignature = new Map<string, ConceptView>();
  for (const body of bodies) {
    for (const view of techniqueViews(body)) {
      const held = bySignature.get(view.signature);
      if (held) {
        held.holders += 1;
        countWord(held.words, view);
        if (view.since < held.since) {
          const technique = body.techniques.find((t) => t.rule.id === view.id)!;
          held.since = view.since;
          held.id = view.id;
          held.origin = technique.rule.origin;
        }
        continue;
      }
      const technique = body.techniques.find((t) => t.rule.id === view.id)!;
      const words: ConceptWord[] = [];
      countWord(words, view);
      bySignature.set(view.signature, { ...view, holders: 1, origin: technique.rule.origin, words });
    }
  }
  return [...bySignature.values()].sort((a, b) => a.since - b.since || (a.id < b.id ? -1 : 1));
}

/** Add one holder's word to the list of words the idea is called by. */
function countWord(words: ConceptWord[], view: TechniqueView): void {
  if (!view.label) return;
  const held = words.find((w) => w.word === view.label);
  if (held) {
    held.holders += 1;
    if (view.namedBy && view.namedBy.since < held.since) held.since = view.namedBy.since;
    return;
  }
  words.push({ word: view.label, kind: view.kind, holders: 1, since: view.namedBy?.since ?? view.since });
}

/* -------------------------------------------------------------------------- */

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function num(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/** Keep a word the world invented, minus anything that is not a word. */
function sanitize(text: string): string {
  return text.replace(/[\u0000-\u001f\u007f]/g, '').trim();
}

/**
 * The property bag of a concept, read as the mind said it.
 *
 * This is a *gate*, not a filter: a bag outside its bounds is refused with the
 * reason, because a record the interpreter quietly shortened would be a record
 * the world never made — a silent cap on its own inventions, which is the one
 * shape of cap the constitution forbids. At the bound nothing is cut: the
 * longest allowed key and text are kept character for character.
 */
function parseProps(raw: unknown): { props: ConceptRecord['props'] } | { reason: string } {
  if (raw == null) return { props: {} };
  if (!isRecord(raw)) return { reason: 'props' };
  const entries = Object.entries(raw);
  if (entries.length > ONTOLOGY.PROPS_MAX) return { reason: 'too-many-props' };
  const out: ConceptRecord['props'] = {};
  for (const [rawKey, value] of entries) {
    // A key is a word the world invented, so it is cleaned like one; what is
    // left of it must still be a name of an allowed length.
    const key = sanitize(rawKey);
    if (!key) return { reason: 'prop-key' };
    if (key.length > ONTOLOGY.PROP_KEY_MAX) return { reason: 'prop-key-length' };
    // Cleaning two keys can make them one word; the second would overwrite the
    // first, which is a property the mind said and the record would not hold.
    if (key in out) return { reason: 'duplicate-prop' };
    if (typeof value === 'number' && Number.isFinite(value)) out[key] = value;
    else if (typeof value === 'boolean') out[key] = value;
    else if (typeof value === 'string') {
      const text = sanitize(value);
      if (text.length > ONTOLOGY.PROP_VALUE_MAX) return { reason: 'prop-value-length' };
      out[key] = text;
    } else return { reason: 'prop-type' };
  }
  return { props: out };
}
