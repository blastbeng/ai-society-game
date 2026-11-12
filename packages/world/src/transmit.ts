/**
 * Transmission: how a record moves from one mind to another.
 *
 * This module is *capability*, not content. It knows that a body which has done
 * a thing and stands close to a body it trusts may show it, that a body which
 * watches another do a thing may copy it without being shown, and that a copy is
 * never the thing itself: the numbers drift, the words are sometimes lost, and
 * the copy carries no evidence at all, because what the teacher measured is not
 * what the learner measured. Whether the copy is any good is decided afterwards
 * by the learner's own trials, in `ontology.ts`, exactly as if it had thought of
 * it alone.
 *
 * Nothing here names a technique, a custom or a thing, and nothing is decided on
 * a label: a record is copied because it is held and used, never because of what
 * it is called.
 *
 * The draw is deterministic in (learner id, teacher id, the record, the tick
 * bucket): the same world replayed copies the same record at the same minute.
 */

import { ONTOLOGY } from './params';
import { clamp, hash4, hashId } from './noise';
import {
  FACT_STEP, interpretClaim, ruleSignature,
  type Cost, type Effect, type Predicate, type Technique,
} from './ontology';

/** The part of a body transmission reads and writes. Structural on purpose:
 *  `transmit.ts` never imports the body layer, so the body can import it. */
export interface TransmitBody {
  id: string;
  x: number;
  y: number;
  cause: string | null;
  carriedBy: string | null;
  techniques: Technique[];
  /** Only the expectation that being near this one ends well is needed here. */
  bonds: Record<string, { trust: number }>;
  /** Who this body is paying attention to, and how far away they are. */
  aware: Array<{ id: string; distance: number; heard: boolean }>;
}

export type TransmissionMode = 'teaching' | 'imitation';

/** One record that changed hands. */
export interface Transmission {
  mode: TransmissionMode;
  /** The body it came from. */
  from: string;
  /** The body that now holds a copy. */
  to: string;
  tick: number;
  /**
   * How much of the record's numeric content survived the copy, 0..1. One is a
   * copy faithful to the last decimal; below one the learner got a version that
   * may be better or worse, and only its own trials can say which.
   */
  fidelity: number;
  /** The copy has no word for what it now holds, although the original had one. */
  labelLost: boolean;
  /** The idea both records are versions of. */
  signature: string;
  technique: Technique;
}

/**
 * The record a body would show: the one it used most recently among those it
 * has actually done and not abandoned. A body shows what it is doing, not a
 * catalogue.
 */
export function shownTechnique(body: TransmitBody): Technique | null {
  let best: Technique | null = null;
  for (const technique of body.techniques) {
    const rule = technique.rule;
    // A record marked as ended is a memory of a record, not one in hand.
    if (rule.until != null) continue;
    if (rule.adoption.state === 'rejected') continue;
    if (rule.adoption.realisations < ONTOLOGY.TRANSMIT_MIN_REALISATIONS) continue;
    if (!best
      || rule.lastUsed > best.rule.lastUsed
      || (rule.lastUsed === best.rule.lastUsed && rule.id < best.rule.id)) {
      best = technique;
    }
  }
  return best;
}

/**
 * Who learns from whom, once per cadence.
 *
 * `dtMinutes` is how much of the world's time this step covers: the mechanism
 * runs when a cadence boundary falls inside the step, so a world stepped in
 * one-minute or in ten-minute slices transmits at exactly the same minutes.
 */
export function transmissions(bodies: TransmitBody[], tick: number, dtMinutes: number): Transmission[] {
  const cadence = ONTOLOGY.TRANSMIT_CHECK_MINUTES;
  const bucket = Math.floor(tick / cadence);
  if (bucket === Math.floor((tick - dtMinutes) / cadence)) return [];
  const byId = new Map<string, TransmitBody>();
  for (const body of bodies) byId.set(body.id, body);
  const out: Transmission[] = [];
  for (const learner of bodies) {
    if (learner.cause || learner.carriedBy) continue;
    // A body learns from what it is paying attention to, nearest first: a
    // lesson is a thing done in front of somebody, not a broadcast.
    const seen = [...learner.aware].filter((p) => !p.heard).sort((a, b) => a.distance - b.distance || (a.id < b.id ? -1 : 1));
    for (const perceived of seen) {
      const teacher = byId.get(perceived.id);
      if (!teacher || teacher.cause) continue;
      const source = shownTechnique(teacher);
      if (!source) continue;
      const signature = ruleSignature(source.rule);
      // Already held: a mind does not keep two copies of one idea.
      if (learner.techniques.some((t) => ruleSignature(t.rule) === signature)) continue;
      const trust = teacher.bonds[learner.id]?.trust ?? 0;
      const rollTeach = hash4(hashId(learner.id), hashId(teacher.id), bucket, 0x7ea2);
      const rollImitate = hash4(hashId(learner.id), hashId(teacher.id), bucket, 0x1a17);
      const recent = tick - source.rule.lastUsed <= ONTOLOGY.IMITATE_WINDOW_MINUTES;
      let mode: TransmissionMode | null = null;
      if (perceived.distance <= ONTOLOGY.TEACH_REACH_TILES
        && trust >= ONTOLOGY.TEACH_TRUST_MIN
        && rollTeach < ONTOLOGY.TEACH_CHANCE) mode = 'teaching';
      else if (recent && rollImitate < ONTOLOGY.IMITATE_CHANCE) mode = 'imitation';
      if (!mode) continue;
      const copy = copyTechnique(teacher, learner, source, mode, tick, bucket);
      if (!copy) continue;
      learner.techniques.push(copy.technique);
      out.push(copy);
      // One record per learner per cadence: knowledge spreads at the pace of a
      // life, not of an algorithm.
      break;
    }
  }
  return out;
}

/**
 * Copy one record from a body that holds it to one that does not.
 *
 * The copy goes through `interpretClaim`, the same validator a model's claim
 * passes: a copy that drifts outside what the world allows is not a worse
 * record, it is not a record at all, and a body that learned such a thing learns
 * nothing.
 */
export function copyTechnique(
  teacher: TransmitBody,
  learner: TransmitBody,
  source: Technique,
  mode: TransmissionMode,
  tick: number,
  bucket = Math.floor(tick / ONTOLOGY.TRANSMIT_CHECK_MINUTES),
): Transmission | null {
  const draw = (salt: number): number => hash4(hashId(learner.id), hashId(source.rule.id), bucket, salt);
  const drift = { moved: false };
  const when = driftPredicate(source.rule.when, draw, drift);

  let factorDrift = 0;
  const then: Effect[] = source.rule.then.map((effect) => {
    if (effect.op !== 'modifier') return { ...effect };
    const raw = effect.factor * (1 + (draw(9) * 2 - 1) * ONTOLOGY.TRANSMIT_FACTOR_DRIFT);
    const factor = Math.round(clamp(raw, ONTOLOGY.FACTOR_MIN, ONTOLOGY.FACTOR_MAX) * 100) / 100;
    factorDrift = Math.abs(factor - effect.factor);
    return { ...effect, factor };
  });
  const cost: Cost[] = source.rule.cost.map((c) => ({ ...c }));

  const wordsKept = draw(21) < ONTOLOGY.TRANSMIT_LABEL_KEPT;
  const claim = {
    kind: wordsKept ? source.concept.kind : '',
    label: wordsKept ? source.concept.label : '',
    props: {},
    when,
    then,
    cost,
    parents: [],
  };
  const verdict = interpretClaim(claim, {
    // The copy is a record of the learner, made at the minute it learned it.
    id: `${learner.id}:${Math.floor(tick)}:t`,
    // The record came from the teacher: provenance is where it came from, not
    // who typed it.
    agent: teacher.id,
    tick,
    place: { x: teacher.x, y: teacher.y },
    via: mode,
    known: learner.techniques.map((t) => t.concept.id),
  });
  if (!verdict.technique) return null;

  const span = ONTOLOGY.FACTOR_MAX - ONTOLOGY.FACTOR_MIN;
  const fidelity = clamp(
    1 - ((factorDrift / span) * 2 + (drift.moved ? 1 : 0) / ONTOLOGY.PREDICATE_MAX_TERMS) / 2,
    0,
    1,
  );
  verdict.technique.rule.transmission = { mode, from: teacher.id, fidelity };
  return {
    mode,
    from: teacher.id,
    to: learner.id,
    tick,
    fidelity,
    labelLost: !wordsKept && (source.concept.label !== '' || source.concept.kind !== ''),
    signature: ruleSignature(verdict.technique.rule),
    technique: verdict.technique,
  };
}

/** A copy is never exact: one threshold may move by its own resolution. */
function driftPredicate(predicate: Predicate, draw: (salt: number) => number, drift: { moved: boolean }): Predicate {
  if ('all' in predicate) return { all: predicate.all.map((p) => driftPredicate(p, draw, drift)) };
  if ('any' in predicate) return { any: predicate.any.map((p) => driftPredicate(p, draw, drift)) };
  if ('not' in predicate) return { not: driftPredicate(predicate.not, draw, drift) };
  if (drift.moved) return { ...predicate };
  const roll = draw(1);
  if (roll >= ONTOLOGY.TRANSMIT_THRESHOLD_DRIFT) return { ...predicate };
  drift.moved = true;
  const step = FACT_STEP[predicate.fact];
  const sign = draw(2) < 0.5 ? -1 : 1;
  return { ...predicate, value: predicate.value + sign * step };
}
