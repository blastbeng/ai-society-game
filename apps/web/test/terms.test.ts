import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { dict } from '../src/i18n';
import { BodySheet } from '../src/ui/BodySheet';
import type { BodyView } from '../src/render/world';

/**
 * The words the interface uses for the individuals who live in the world.
 *
 * They are people — *persone*, *people* — and the interface used to call them
 * bodies: "Corpo", "Corpi", "Nessun corpo", "il corpo è morto", "Corpi in vista".
 * A body is the engine's word for the physical record (mass, water, warmth, the
 * thing the world moves and buries); reading it on the sheet of somebody who
 * has a name, a mother and a memory of a death made the world sound like an
 * anatomy table. The two words are not synonyms in this project and the
 * interface may only use the second.
 *
 * So the dictionaries are read whole, in both languages, and asked for the
 * engine's word — not for a particular sentence, since a sentence is rewritten
 * every time the world gains a system, and a new one would reintroduce the word
 * without anybody noticing. The sheet is rendered too: a guarantee about the
 * dictionary is worth nothing if the panel does not read it.
 */

/** The engine's word for a person, in the languages the game speaks. */
const ENGINE_WORD = /\b(bodies|body|corpo|corpi|corpses?|cadaver[ei]?|salme?)\b/i;

describe('the interface says people, never bodies', () => {
  it('has no string in either dictionary that calls a person a body', () => {
    for (const lang of ['en', 'it'] as const) {
      const words = dict(lang);
      const offending = Object.entries(words)
        .filter(([, text]) => ENGINE_WORD.test(text))
        .map(([key, text]) => `${key}: ${text}`);
      expect(offending, lang).toEqual([]);
    }
  });

  it('names the sheet of an inhabitant as the sheet of a person', () => {
    for (const lang of ['en', 'it'] as const) {
      const html = sheet(lang);
      // The panel's own name, announced by a screen reader before anything else.
      expect(html, lang).toContain(`aria-label="${lang === 'it' ? 'Persona' : 'Person'}: `);
      expect(text(html), lang).not.toMatch(ENGINE_WORD);
    }
  });
});

/** What a reader meets: the markup's words, with the tags and their classes out
 *  of the way — `class="body-sheet"` is the engine's name for a box, not a word
 *  anybody reads. */
function text(html: string): string {
  return html.replace(/<[^>]*>/g, ' ');
}

/** The sheet of one living person, with the least the panel needs to draw it. */
function sheet(lang: 'en' | 'it'): string {
  return renderToStaticMarkup(
    createElement(BodySheet, {
      lang,
      body: view(),
      following: false,
      onClose: () => {},
      names: () => null,
      onPick: () => {},
      onLocate: () => {},
    }),
  );
}

function view(over: Partial<BodyView> = {}): BodyView {
  return {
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
    decay: 0,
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
  };
}
