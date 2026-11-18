import { describe, expect, it } from 'vitest';
import type { ConceptView } from '@ais/world';
import { conditionText, describeConcept } from '../src/ui/technique';

/**
 * The Codex is read by a person, and what it said was a print-out.
 *
 * The defect this file exists for: a concept was drawn with the engine's own
 * keys where the minds belonged — *copied by watching `#98x735-13`*, *named by
 * `#98x735-0`* — which tells a reader nothing except that the panel was written
 * for whoever wrote the engine. What a record must say instead is **who** (the
 * name the world gave, or that nobody has named them yet), **what** happens when
 * it applies, **what it costs**, and **where** it was first held, so the map can
 * be asked about it.
 *
 * So: no engine key may survive anywhere in the card, in either language; the
 * sentence must be a sentence; and the place must be the record's own.
 */

const ORIGIN = { agent: '98x735-6', tick: 60 * 24 * 3, place: { x: 98, y: 735 }, via: 'outcome' as const };

const view = (over: Partial<ConceptView> = {}): ConceptView => ({
  id: 'rule-1',
  kind: '',
  label: 'Mnollas',
  namedBy: { agent: '98x735-0', via: 'outcome', since: 60 * 24 * 2 },
  since: 60 * 24 * 2,
  until: null,
  state: 'adopted',
  realisations: 29,
  wins: 9,
  losses: 3,
  via: 'outcome',
  transmission: { mode: 'imitation', from: '98x735-13', fidelity: 0.89 },
  signature: 'energy|forage',
  conditions: [{ fact: 'body.energy', op: 'gte', value: 0.51, negated: false }],
  effects: [{ op: 'modifier', outcome: 'forage.kcal', factor: 1.55, minutes: 90 }],
  cost: [{ target: 'energyKcal', amount: 37.9 }],
  evidence: [],
  holders: 27,
  origin: ORIGIN,
  words: [{ word: 'Mnollas', kind: '', holders: 20, since: 10 }, { word: 'Mollsa', kind: '', holders: 7, since: 12 }],
  ...over,
});

/** The names a world would have given, when somebody named them at all. */
const names = (id: string): string | null =>
  ({ '98x735-0': 'Aru', '98x735-13': 'Nemi' } as Record<string, string>)[id] ?? null;

/** Everything the card would put on the screen, as one string. */
function read(lang: 'en' | 'it', v: ConceptView, of: ((id: string) => string | null) | undefined): string {
  const story = describeConcept(lang, v, { holders: v.holders, origin: v.origin, names: of });
  return [
    story.title,
    story.summary,
    story.trial,
    story.origin?.text,
    story.named?.text,
    story.learned?.text,
    ...story.words,
  ].filter(Boolean).join(' | ');
}

describe('a record of the Codex is read, not decoded', () => {
  it('never shows the engine key of a body, in either language', () => {
    for (const lang of ['en', 'it'] as const) {
      const text = read(lang, view(), undefined);
      // The whole defect in one assertion: no `#`, no id of the band's numbering.
      expect(text, lang).not.toMatch(/98x735/);
      expect(text, lang).not.toContain('#');
    }
  });

  it('says the name the world gave, and that nobody named the body when nobody did', () => {
    const known = read('en', view(), names);
    expect(known).toContain('Aru');
    expect(known).toContain('Nemi');
    // The author of the record has no name in this fixture: said, not keyed.
    expect(known).toContain('an unnamed person');
    expect(read('it', view(), names)).toContain('una persona senza nome');
  });

  it('turns the rule into one sentence: when, what, and what it costs', () => {
    const story = describeConcept('en', view(), { holders: 27, origin: ORIGIN, names });
    expect(story.summary).toBe('When Energy ≥ 51%, foraging yields ×1.55 for 90 min, at a cost of 37.9 kcal.');
    const it_ = describeConcept('it', view(), { holders: 27, origin: ORIGIN, names });
    expect(it_.summary).toBe('Quando Energia ≥ 51%, la raccolta rende ×1.55 per 90 min, al costo di 37.9 kcal.');
  });

  it('says always when the rule asks nothing of the world', () => {
    const story = describeConcept('en', view({ conditions: [] }), { origin: ORIGIN });
    expect(story.summary).toContain('When always');
    expect(describeConcept('it', view({ conditions: [] }), {}).summary).toContain('Quando sempre');
    // A rule whose effect the interpreter does not have yet is still described.
    expect(describeConcept('en', view({ effects: [] }), {}).summary).toContain('changes nothing measurable');
  });

  it('counts the trials in the reader\'s words, not in the engine\'s order', () => {
    const story = describeConcept('en', view(), { holders: 27, origin: ORIGIN, names });
    expect(story.trial).toBe('29 trials · 9 wins · 3 losses · 27 people hold it');
    const one = describeConcept('en', view(), { holders: 1, origin: ORIGIN, names });
    expect(one.trial).toContain('1 person holds it');
    expect(describeConcept('it', view(), { holders: 27, origin: ORIGIN, names }).trial)
      .toBe('29 prove · 9 riuscite · 3 fallite · 27 persone la possiedono');
  });

  it('carries the place it was first held, so the map can be asked about it', () => {
    const story = describeConcept('en', view(), { holders: 27, origin: ORIGIN, names });
    expect(story.place).toEqual({ x: 98, y: 735 });
    // A record with no origin — a body's own sheet, which shows the record it
    // holds and not the world's fold of it — has no door onto the map, and says
    // nothing false in its place.
    const folded = view();
    const { origin, ...own } = folded;
    expect(origin.place).toEqual({ x: 98, y: 735 });
    expect(describeConcept('en', own, {}).place).toBeNull();
    expect(describeConcept('en', own, {}).origin).toBeNull();
  });

  it('stamps when it was first held as a date, and does not repeat how it arose', () => {
    // "Proposed by X, day 4 of year 1" is the whole sentence: appending "proposed
    // by its own experience" to it says the same thing twice.
    expect(describeConcept('en', view(), { origin: ORIGIN, names }).origin?.text)
      .toMatch(/^Proposed by an unnamed person, day \d+ of year \d+$/);
    expect(describeConcept('it', view(), { origin: ORIGIN, names }).origin?.text)
      .toMatch(/^Proposta da una persona senza nome, giorno \d+ dell’anno \d+$/);
    // A rule a model proposed does say so: that is not in the name.
    const thought = { ...ORIGIN, via: 'model' as const };
    expect(describeConcept('en', view(), { origin: thought, names }).origin?.text)
      .toContain('proposed by a mind');
  });

  it('does not say the same mind twice: the name is its own line only when another mind gave it', () => {
    const same = view({ namedBy: { agent: ORIGIN.agent, via: ORIGIN.via, since: 10 } });
    expect(describeConcept('en', same, { origin: ORIGIN, names }).named).toBeNull();
    const other = view({ namedBy: { agent: '98x735-0', via: 'teaching', since: 10 } });
    expect(describeConcept('en', other, { origin: ORIGIN, names }).named?.text).toContain('Aru');
  });

  it('shows the words of every group that named the idea, never one of them', () => {
    const story = describeConcept('en', view(), { origin: ORIGIN, names });
    expect(story.words).toEqual(['Mnollas', 'Mollsa']);
  });

  it('reads a condition on its own, as the details of a record use it', () => {
    expect(conditionText('it', { fact: 'body.energy', op: 'gte', value: 0.51, negated: false })).toBe('Energia ≥ 51%');
    expect(conditionText('en', { fact: 'air.windSpeed', op: 'gt', value: 8, negated: true })).toBe('not Wind > 8 m/s');
  });
});
