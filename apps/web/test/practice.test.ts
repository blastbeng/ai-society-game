import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BodySheet } from '../src/ui/BodySheet';
import type { BodyView } from '../src/render/world';

/**
 * A practice on the sheet: a place a body goes back to, and only while it lives.
 *
 * `norm.test.ts` (in `packages/world`) pins the mechanism: a body that has joined
 * the same agreement three times remembers the place. `chronicle.test.ts` pins
 * the sentence the world tells. What is left is the panel — the one place where a
 * reader meets a practice — and two things about it can be wrong without any test
 * in those files noticing: the row can print the engine's verb (`body.water`) or
 * its English key, and it can be drawn for a corpse, which describes a body that
 * is not there and offers a camera move to a place nobody will walk to.
 *
 * So the whole sheet is rendered, in both languages, and the markup is read.
 */

const PRACTICE = {
  need: 'body.water',
  action: 'drink' as const,
  times: 4,
  since: 60 * 24 * 3,
  lastAt: 60 * 24 * 9,
  x: 12,
  y: -3,
};

const body = (over: Partial<BodyView> = {}): BodyView => ({
  id: '98x735-13',
  name: 'Nemi',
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
  action: 'idle',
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
  aware: [],
  distress: 0.2,
  fear: 0.1,
  learning: null,
  bonds: [],
  knows: 0,
  intent: null,
  techniques: [],
  techniqueCount: 0,
  ...over,
});

function sheet(lang: 'en' | 'it', view: BodyView): string {
  return renderToStaticMarkup(
    createElement(BodySheet, {
      lang,
      body: view,
      following: false,
      onClose: () => {},
      names: () => null,
      onPick: () => {},
      onLocate: () => {},
    }),
  );
}

describe('a practice is a place a living body goes back to', () => {
  it('reads the verb and the need in the reader’s language, with the count', () => {
    const en = sheet('en', body({ practices: [PRACTICE] }));
    expect(en).toContain('What it does with its people');
    expect(en).toContain('Drinking');
    expect(en).toContain('Water');
    expect(en).toContain('4 times');
    // The place is a door: pressing the row shows the ground it happens on.
    expect(en).toContain('Centre on this place');
    // No engine key survives, in either the need or the verb.
    expect(en).not.toMatch(/body\.water/);

    const it = sheet('it', body({ practices: [PRACTICE] }));
    expect(it).toContain('Quello che fa con la sua gente');
    expect(it).toContain('Beve');
    expect(it).toContain('Acqua');
    expect(it).toContain('4 volte');
    expect(it).toContain('Centra su questo posto');
    expect(it).not.toMatch(/body\.water/);
  });

  it('says that there is no practice yet, and never that there is none forever', () => {
    const en = sheet('en', body({ practices: [] }));
    expect(en).toContain('No place it goes back to yet');
    expect(en).not.toContain('Centre on this place');
  });

  it('draws no practice for the dead: a corpse walks nowhere', () => {
    for (const lang of ['en', 'it'] as const) {
      const html = sheet(lang, body({ alive: false, cause: 'dehydration', practices: [PRACTICE] }));
      expect(html, lang).not.toContain('Drinking');
      expect(html, lang).not.toContain('Centre on this place');
      expect(html, lang).not.toContain(lang === 'en' ? 'What it does with its people' : 'Quello che fa con la sua gente');
      // The death itself is still told: the section is gone, the person is not.
      expect(html, lang).not.toMatch(/98x735/);
    }
  });
});
