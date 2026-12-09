import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ConceptView } from '@ais/world';
import { BodySheet } from '../src/ui/BodySheet';
import type { BodyView } from '../src/render/world';

/**
 * What the sheet puts on the screen, and not only what the sentence builder says.
 *
 * `technique.test.ts` pins the words of a record. This file pins the *panel*:
 * the card is one part of the sheet, the mother's line is another, and both of
 * them used to print the engine's key where a person goes (`#98x735-13`, and a
 * chip with the body's own id beside its name). A guarantee about the phrase
 * that never reaches the markup is not a guarantee about what a reader sees, so
 * the sheet is rendered whole and the markup is read.
 *
 * Two things are asserted: **no key survives anywhere** in the markup, in either
 * language, and **a person is a door** — a name is drawn as something to press,
 * and a body nobody has named is said to be unnamed rather than numbered.
 */

const ORIGIN = { agent: '98x735-6', tick: 60 * 24 * 3, place: { x: 98, y: 735 }, via: 'outcome' as const };

const record = (over: Partial<ConceptView> = {}): ConceptView => ({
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
  words: [{ word: 'Mnollas', kind: '', holders: 20, since: 10 }],
  ...over,
});

/** A body as the API hands it over: every field the sheet reads, nothing more. */
const body = (over: Partial<BodyView> = {}): BodyView => ({
  id: '98x735-13',
  name: null,
  x: 10,
  y: -4,
  level: 3,
  sex: 'female',
  ageYears: 31.4,
  heightM: 1.68,
  massKg: 61,
  skin: 0.4,
  hair: 0.2,
  hairStyle: 1,
  build: 0.5,
  facing: 2,
  action: 'forage',
  alive: true,
  cause: null,
  onGround: false,
  energy: 0.62,
  reserve: 0.3,
  water: 0.71,
  warmth: 0.8,
  fatigue: 0.25,
  health: 0.94,
  injury: 0,
  coreC: 36.8,
  livedMinutes: 60 * 24 * 400,
  pregnancyDays: null,
  gestationDays: 280,
  motherId: null,
  fertile: true,
  aware: [{ id: '98x735-0', distance: 9, bearing: 1.2, posture: 'standing', cry: 0, kin: 'mother', heard: false }],
  distress: 0.2,
  fear: 0.1,
  learning: null,
  bonds: [{ id: '98x735-0', trust: 0.7, fear: 0.05, affection: 0.8, resentment: 0, debtKcal: 120, dead: false }],
  knows: 0,
  intent: null,
  // The live view carries the count; the records themselves come from the
  // body's sheet, which the helper below passes the way the container does.
  techniqueCount: 1,
  ...over,
});

/** The names a world would have given, when somebody named them at all. */
const names = (id: string): string | null =>
  ({ '98x735-0': 'Aru', '98x735-13': 'Nemi', '98x735-77': 'Savo' } as Record<string, string>)[id] ?? null;

/** The whole sheet as markup, as a reader with a screen reader would meet it. */
function sheet(lang: 'en' | 'it', view: BodyView, of?: (id: string) => string | null): string {
  return renderToStaticMarkup(
    createElement(BodySheet, {
      lang,
      body: view,
      // The sheet's own records, as the container hands them over once the
      // body's sheet has been fetched (`BodySheetLive`).
      techniques: Array.from({ length: view.techniqueCount }, (_, i) => record({ id: `rule-${i + 1}` })),
      following: false,
      onClose: () => {},
      names: of,
      onPick: () => {},
      onLocate: () => {},
    }),
  );
}

describe('the inhabitant sheet is read, not decoded', () => {
  it('never prints an engine key, in either language', () => {
    for (const lang of ['en', 'it'] as const) {
      const html = sheet(lang, body({ motherId: '98x735-0' }), names);
      expect(html, lang).not.toMatch(/98x735/);
      // The `#` of the old chips and of `#{id}`: what follows it was a number,
      // so `#` followed by a digit is what must never be drawn. (A bare `#` is
      // not the defect: React writes an apostrophe as `&#x27;`, and prose has
      // apostrophes in it.)
      expect(html, lang).not.toMatch(/#\d/);
    }
  });

  it('names the people a body knows and perceives, and links them', () => {
    // Both lists used to print `#98x735-0` where a person goes — the one panel a
    // reader opens after clicking a name in the chronicle.
    const html = sheet('en', body(), names);
    expect(html).not.toMatch(/98x735/);
    expect(html).toContain('Aru');
    expect(html).toContain('class="who person-link"');
    // A body the world has not named is said to be unnamed, in the list too.
    const anonymous = sheet('en', body(), () => null);
    expect(anonymous).not.toMatch(/98x735/);
    expect(anonymous.match(/not named yet/g)?.length ?? 0).toBeGreaterThan(2);
  });

  it('draws the name the world gave as a person, and the mother as a door', () => {
    const html = sheet('en', body({ name: 'Nemi', motherId: '98x735-0' }), names);
    expect(html).toContain('Nemi');
    // The mother is a link to her own sheet, never a bare key.
    expect(html).toContain('class="person-link"');
    expect(html).toContain('Aru');
  });

  it('says that a body has no name yet instead of numbering it', () => {
    const html = sheet('en', body({ name: null, motherId: null }), names);
    expect(html).toContain('not named yet');
    expect(html).not.toMatch(/98x735/);
  });

  it('says whom a mourner is standing by, and that person is a door', () => {
    // Session 71: the sheet does not say "mourn" and leave the reader to guess.
    // It says what the body is doing and for whom, and Savo is named — he is in
    // no other list of this fixture, so his name can only come from this line.
    const html = sheet('en', body({ action: 'mourn', mournsFor: '98x735-77' }), names);
    expect(html).toContain('Standing by the dead');
    expect(html).toContain('Savo');
    expect(html).toContain('class="person-link"');
    expect(html).not.toMatch(/98x735/);
    // The same line in Italian, and a dead nobody has named is unnamed.
    const italian = sheet('it', body({ action: 'mourn', mournsFor: '98x735-77' }), () => null);
    expect(italian).toContain('Accanto a chi è morto');
    expect(italian).toContain('senza nome');
    expect(italian).not.toMatch(/98x735/);
  });

  it('shows the place a record was first held as something to go to', () => {
    const html = sheet('en', body(), names);
    // The chip carries the record's own ground and offers the map.
    expect(html).toContain('class="place-link"');
    expect(html).toContain('98, 735');
    expect(html).toContain('Show on the map');
  });
});
