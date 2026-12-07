/**
 * One record of the world's open ontology, told in a person's words.
 *
 * The Codex used to be a print-out of the record: a condition, a multiplier, a
 * count — and, where a mind belonged, the engine's own key for it (`#98x735-13`).
 * That key is the engine's name for a body, and a reader of the Codex is not the
 * engine: what a reader needs is **who** worked this out, **what** it does when
 * it applies, **what it costs** and **where** it was first held, so that the map
 * can be asked about it. This module turns the record into that, and it is pure
 * so that the rule "no engine key is ever read" can be tested without a browser.
 *
 * Nothing is authored here either: every word of these sentences comes from the
 * record's own fields (a fact key, an operation, a factor, a tick, a place) and
 * from the names the world gave to its own bodies. A record the world has not
 * named is *not named yet*, and a body nobody has named is *someone unnamed* —
 * never a number.
 */

import { worldTime, type ConceptView, type Effect, type Origin, type TechniqueView } from '@ais/world';
import { dict, type Lang } from '../i18n';
import type { PersonRef } from './chronicle';

/** Which label of the dictionary names each fact. Physical quantities only. */
const FACT_LABEL: Record<string, string> = {
  'body.water': 'bodyWater',
  'body.energy': 'energy',
  'body.fatigue': 'fatigue',
  'body.warmth': 'warmth',
  'body.coreC': 'coreTemp',
  'body.injury': 'injury',
  'body.health': 'health',
  'body.distress': 'distress',
  'body.fear': 'fearAffect',
  'air.temperature': 'temperature',
  'air.precipitation': 'precipitation',
  'air.windSpeed': 'wind',
  'air.daylight': 'daylight',
  'ground.food': 'food',
  'ground.shelter': 'shelter',
  'ground.water': 'water',
  'self.others': 'others',
};

/** The measured outcomes a rule may change, as a reader knows them. */
const OUTCOME_LABEL: Record<string, string> = {
  'forage.kcal': 'outcomeForage',
};

/** Facts that are a fraction of something, drawn as a percentage. */
const PERCENT = new Set([
  'body.water', 'body.energy', 'body.fatigue', 'body.warmth', 'body.injury',
  'body.health', 'body.distress', 'body.fear', 'air.daylight', 'ground.food', 'ground.shelter',
]);

const UNIT: Record<string, string> = {
  'body.coreC': ' °C',
  'air.temperature': ' °C',
  'air.windSpeed': ' m/s',
  'air.precipitation': ' mm/h',
};

const STORE_UNIT: Record<string, string> = { energyKcal: ' kcal', fatKcal: ' kcal', waterL: ' L' };

const OP: Record<string, string> = { lt: '<', lte: '≤', gt: '>', gte: '≥' };

function factLabel(t: Record<string, string>, fact: string): string {
  const key = FACT_LABEL[fact];
  return (key ? t[key] : '') || fact;
}

/**
 * A fact key as a reader knows it: `body.water` is "Water".
 *
 * The chronicle also records decisions *about a need*, so this is exported: one
 * table of names for the world's physical quantities, not two that can drift
 * apart and call the same thing by two names.
 */
export function factName(lang: Lang, fact: string): string {
  return factLabel(dict(lang), fact);
}

function outcomeLabel(t: Record<string, string>, outcome: string): string {
  const key = OUTCOME_LABEL[outcome];
  return (key ? t[key] : '') || outcome;
}

function formatValue(fact: string, value: number): string {
  if (PERCENT.has(fact)) return `${Math.round(value * 100)}%`;
  const unit = UNIT[fact] ?? '';
  const rounded = Math.abs(value) >= 10 ? Math.round(value) : Math.round(value * 10) / 10;
  return `${rounded}${unit}`;
}

/** One condition as it is read: `Energia ≥ 51%`. */
export function conditionText(lang: Lang, condition: TechniqueView['conditions'][number]): string {
  const t = dict(lang);
  const not = condition.negated ? (lang === 'it' ? 'non ' : 'not ') : '';
  return `${not}${factLabel(t, condition.fact)} ${OP[condition.op] ?? condition.op} ${formatValue(condition.fact, condition.value)}`;
}

/** One event of a record's life — who, and where — as the card shows it. */
export interface ConceptLine {
  text: string;
  /** The body it is about, when the record names one: the screen makes it a door. */
  person: PersonRef | null;
}

/** A record of the Codex, as the card draws it. */
export interface ConceptStory {
  title: string;
  kind: string;
  state: string;
  /** When it applies, and what it does: the one sentence a reader needs. */
  summary: string;
  /** The trials that decided it, and how many minds carry it. */
  trial: string;
  /** Who proposed it, and when it was first written down. */
  origin: ConceptLine | null;
  /** Where it was first held, in tiles, so the map can be asked about it. */
  place: { x: number; y: number } | null;
  /** The mind the word in use came from, when that is not its author. */
  named: ConceptLine | null;
  /** Where a copy came from, when the record was learned rather than worked out. */
  learned: ConceptLine | null;
  /** The words the holders say for it, when there is more than one. */
  words: string[];
}

/** The reader's words for a body: the world's name, or nothing at all. */
function personOf(names: ((id: string) => string | null) | undefined, id: string): PersonRef {
  return { id, name: (names ? names(id) : null) ?? null };
}

function nameText(t: Record<string, string>, person: PersonRef): string {
  return person.name ?? t.conceptUnnamedPerson;
}

/**
 * A record as a card.
 *
 * `origin` is passed separately because the Codex folds one idea out of many
 * holders and shows the oldest record: the origin it shows is *that* record's,
 * not the one this body happens to hold. A body's own sheet passes nothing and
 * gets its own record's origin.
 */
export function describeConcept(
  lang: Lang,
  view: TechniqueView | ConceptView,
  ctx: { holders?: number; origin?: Origin; names?: (id: string) => string | null } = {},
): ConceptStory {
  const t = dict(lang);
  const state = view.state === 'trial' ? t.stateTrial : view.state === 'adopted' ? t.stateAdopted : t.stateRejected;
  const names = ctx.names;

  // --- what it does, in one sentence ------------------------------------
  const when = view.conditions.length > 0
    ? view.conditions.map((c) => conditionText(lang, c)).join(' · ')
    : t.conceptAlways;
  // What the record does, in the record's own quantities. A `create` raises a
  // mass of matter over a footprint, and the card says exactly that — how many
  // kilograms, how wide — because what the heap is *called* is a word the world
  // invented and the Codex shows it as the record's own name, never supplies one.
  const effectText = (e: Effect): string => {
    if (e.op === 'modifier') {
      return `${outcomeLabel(t, e.outcome)} ${t.conceptYields} ×${e.factor} ${t.conceptFor} ${Math.round(e.minutes)} min`;
    }
    if (e.op === 'create') {
      const unit = e.spanTiles === 1 ? t.conceptTile : t.conceptTiles;
      return `${t.conceptRaises} ${e.matterKg} kg ${t.conceptOver} ${e.spanTiles} ${unit}`;
    }
    return `${t.conceptUsesUp} ${e.amount}${STORE_UNIT[e.target] ?? ''}`;
  };
  const then = view.effects.length > 0
    ? view.effects.map(effectText).join(lang === 'it' ? ' e ' : ' and ')
    : t.conceptNoEffect;
  const cost = view.cost.length > 0
    ? view.cost.map((c) => `${c.amount}${STORE_UNIT[c.target] ?? ''}`).join(' · ')
    : null;
  const summary = `${t.conceptWhen} ${when}, ${then}${cost ? `, ${t.conceptCostOf} ${cost}` : ''}.`;

  // --- the trials that decided it ---------------------------------------
  const holders = ctx.holders;
  const trial = [
    `${view.realisations} ${t.conceptTrials}`,
    `${view.wins} ${t.conceptWins}`,
    `${view.losses} ${t.conceptLosses}`,
    holders != null ? `${holders} ${holders === 1 ? t.holdersOne : t.holdersMany}` : null,
  ].filter(Boolean).join(' · ');

  // --- who, when, where --------------------------------------------------
  const originOf = ctx.origin ?? ('origin' in view ? view.origin : null);
  let origin: ConceptLine | null = null;
  let place: { x: number; y: number } | null = null;
  if (originOf) {
    const person = personOf(names, originOf.agent);
    const time = worldTime(originOf.tick);
    // Read as a date, in the reader's own grammar: "day 4 of year 1", never
    // "Year 1 · Day 4" — a stamp is not a table either.
    const stamp = `${t.dayLower} ${time.dayOfYear} ${t.ofYear} ${time.year}`;
    // How it came to be is worth a word only when it is *not* the author's own
    // experience: "proposed by Aru, on day 4 of year 1" already says the rest.
    const how = originOf.via === 'model' ? ` · ${t.viaModel}` : '';
    origin = { text: `${t.conceptProposedBy} ${nameText(t, person)}, ${stamp}${how}`, person };
    if (originOf.place && Number.isFinite(originOf.place.x) && Number.isFinite(originOf.place.y)) {
      place = { x: originOf.place.x, y: originOf.place.y };
    }
  }

  // The name and its author are shown only when they are another mind's answer:
  // a record its own author named would otherwise say the same thing twice.
  let named: ConceptLine | null = null;
  if (view.namedBy && (!originOf || view.namedBy.agent !== originOf.agent || view.namedBy.via !== originOf.via)) {
    const person = personOf(names, view.namedBy.agent);
    const since = worldTime(view.namedBy.since);
    named = { text: `${t.namedBy} ${nameText(t, person)} · ${t.dayLower} ${since.dayOfYear}`, person };
  }

  let learned: ConceptLine | null = null;
  if (view.transmission) {
    const person = personOf(names, view.transmission.from);
    const how = view.transmission.mode === 'teaching' ? t.viaTeaching : t.viaImitation;
    learned = {
      text: `${how} ${nameText(t, person)} · ${t.fidelity} ${Math.round(view.transmission.fidelity * 100)}%`,
      person,
    };
  }

  const words = 'words' in view ? view.words.map((w) => w.word) : [];

  return {
    title: view.label || t.conceptUnnamed,
    kind: view.kind ?? '',
    state,
    summary,
    trial,
    origin,
    place,
    named,
    learned,
    words,
  };
}
