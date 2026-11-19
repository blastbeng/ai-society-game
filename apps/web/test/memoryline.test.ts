import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { dict } from '../src/i18n';
import { MemoryRow } from '../src/ui/Memories';
import { causeLabel, memoryKindLabel, memoryLine } from '../src/ui/memoryline';
import type { MemoryHit } from '../src/types';

/**
 * The words of a memory belong to whoever is reading it.
 *
 * A memory is a fact — who, of what — and the sentence is composed here, in the
 * reader's language, from the facts the store keeps. What this file refuses to
 * let happen again: an Italian opening the sheet of their own person and meeting
 * *"Aru died of thirst"* under the heading *Ricorda*. It also holds the two
 * honest fallbacks: a row from before the facts existed keeps its sentence, and
 * a cause the dictionary does not know is shown in the world's own word rather
 * than in a translation nobody measured.
 */

const death = (facts: Record<string, string> | null, text = 'stored sentence') => ({ kind: 'death', text, facts });

describe('a death reads in the reader\'s language, and agrees with the one who died', () => {
  it('says it in Italian, with the participle the sex asks for', () => {
    expect(memoryLine(death({ name: 'Nemi', cause: 'hypothermia', sex: 'female' }), 'it'))
      .toBe('Nemi è morta di freddo');
    expect(memoryLine(death({ name: 'Aru', cause: 'dehydration', sex: 'male' }), 'it'))
      .toBe('Aru è morto di sete');
  });

  it('says it in English, where nothing has to agree', () => {
    expect(memoryLine(death({ name: 'Nemi', cause: 'hypothermia', sex: 'female' }), 'en'))
      .toBe('Nemi died of cold');
    expect(memoryLine(death({ name: 'Aru', cause: 'dehydration', sex: 'male' }), 'en'))
      .toBe('Aru died of thirst');
  });

  it('defaults to the masculine when the sex is not in the bag, and never leaves a token behind', () => {
    const line = memoryLine(death({ name: 'Aru', cause: 'age' }), 'it');
    expect(line).toBe('Aru è morto di vecchiaia');
    expect(line).not.toMatch(/[{}]/);
  });

  it('has every cause the body layer can write in both languages, and none of them as its own word', () => {
    // The closed vocabulary of `Body['cause']` plus the two the world writes by
    // hand: a cause is a physical fact, never a cultural one.
    const causes = ['dehydration', 'starvation', 'hypothermia', 'hyperthermia', 'injury', 'age', 'fire', 'unknown'];
    for (const cause of causes) {
      for (const lang of ['en', 'it'] as const) {
        expect(causeLabel(cause, lang), `${cause}/${lang}`).not.toBe(cause);
      }
    }
    // Two languages must not agree on a word by accident: this is a translation,
    // not a copy.
    expect(causeLabel('dehydration', 'it')).not.toBe(causeLabel('dehydration', 'en'));
    expect(causeLabel('age', 'it')).not.toBe(causeLabel('age', 'en'));
  });

  it('shows a cause nobody translated in the world\'s own word', () => {
    expect(memoryLine(death({ name: 'Aru', cause: 'sunstroke' }), 'it')).toContain('sunstroke');
    expect(memoryLine(death({ name: 'Aru', cause: 'sunstroke' }), 'en')).toContain('sunstroke');
  });

  it('gives a person the world has not named the interface\'s own word', () => {
    expect(memoryLine(death({ cause: 'hypothermia', sex: 'female' }), 'it')).toBe('qualcuno è morta di freddo');
    expect(memoryLine(death({ cause: 'hypothermia', sex: 'female' }), 'en')).toBe('someone died of cold');
  });
});

describe('a conversation is said in the reader\'s language, and the words stay as they were spoken', () => {
  it('frames the exchange in the reader\'s language and never translates it', () => {
    const line = { kind: 'talk', text: 'stored', facts: { name: 'Nemi', said: 'l\'acqua è bassa' } };
    expect(memoryLine(line, 'it')).toBe('Ho parlato con Nemi: l\'acqua è bassa');
    expect(memoryLine(line, 'en')).toBe('I spoke with Nemi: l\'acqua è bassa');
  });

  it('gives an exchange with a person still unnamed the interface\'s own word', () => {
    expect(memoryLine({ kind: 'talk', text: 'stored', facts: { said: 'yes' } }, 'it')).toBe('Ho parlato con qualcuno: yes');
  });
});

describe('a record is never worse than it was', () => {
  it('shows a row written before the facts existed exactly as it was stored', () => {
    // No facts: the sentence is all that life left, and it is shown unchanged.
    expect(memoryLine({ kind: 'death', text: 'Aru died of thirst', facts: null }, 'it')).toBe('Aru died of thirst');
    expect(memoryLine({ kind: 'talk', text: 'I spoke with Nemi: water?' }, 'it')).toBe('I spoke with Nemi: water?');
  });

  it('falls back to the sentence when the facts are not enough to compose one', () => {
    expect(memoryLine(death({ name: 'Aru' }), 'it')).toBe('stored sentence');
    expect(memoryLine({ kind: 'talk', text: 'stored', facts: { name: 'Nemi' } }, 'it')).toBe('stored');
    // A kind the interface has no words for is shown as itself, with whatever
    // sentence its writer composed — a new kind must not vanish from the sheet.
    expect(memoryLine({ kind: 'injury', text: 'a cut on the arm', facts: { x: '1' } }, 'it')).toBe('a cut on the arm');
  });
});

describe('the badge names the kind in the reader\'s language', () => {
  it('translates the kinds it has words for', () => {
    expect(memoryKindLabel('death', 'it')).toBe('morte');
    expect(memoryKindLabel('death', 'en')).toBe('death');
    expect(memoryKindLabel('talk', 'it')).toBe('conversazione');
    expect(memoryKindLabel('talk', 'en')).toBe('conversation');
  });

  it('shows an unknown kind as the engine wrote it instead of hiding it', () => {
    expect(memoryKindLabel('injury', 'it')).toBe('injury');
    expect(memoryKindLabel('injury', 'en')).toBe('injury');
  });
});

/**
 * The panel, not only the composer: a guarantee about a function is worth
 * nothing if the row does not read it. This is the same door `terms.test.ts`
 * uses for the sheet — the markup, rendered over a record shaped like the ones
 * `/api/world/body/:id/memories` serves.
 */
describe('the row the sheet draws says what the composer says', () => {
  const hit = (over: Partial<MemoryHit>): MemoryHit => ({
    id: 'm1',
    at: 60 * 24 * 3,
    kind: 'death',
    about: 'b2',
    place: { x: 1, y: 2 },
    text: 'stored sentence',
    salience: 0.5,
    provenance: 'death',
    ...over,
  });
  const words = (html: string): string => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');

  it('names the kind and speaks the sentence in Italian, with no English left in it', () => {
    const html = renderToStaticMarkup(createElement(MemoryRow, {
      memory: hit({ facts: { name: 'Nemi', cause: 'hypothermia', sex: 'female' } }),
      lang: 'it',
    }));
    expect(words(html)).toContain('morte');
    expect(words(html)).toContain('Nemi è morta di freddo');
    expect(words(html)).not.toContain('death');
    expect(words(html)).not.toContain('died');
    // The world's own clock, not the computer's: three days after the first
    // minute of the world, at six in the morning.
    expect(words(html)).toContain('1-004 06:00');
  });

  it('speaks it in English for an English reader', () => {
    const html = renderToStaticMarkup(createElement(MemoryRow, {
      memory: hit({ kind: 'talk', facts: { name: 'Nemi', said: 'the river is low' } }),
      lang: 'en',
    }));
    expect(words(html)).toContain('conversation');
    expect(words(html)).toContain('I spoke with Nemi: the river is low');
  });
});

describe('no sentence of a memory can carry a word of the other language', () => {
  it('has no English cause word in an Italian line, over every cause and both sexes', () => {
    const englishCauses = ['dehydration', 'starvation', 'hypothermia', 'hyperthermia', 'injury', 'age', 'fire', 'unknown']
      .map((cause) => dict('en')[`deathCause${cause[0].toUpperCase()}${cause.slice(1)}`]);
    for (const cause of ['dehydration', 'starvation', 'hypothermia', 'hyperthermia', 'injury', 'age', 'fire', 'unknown']) {
      for (const sex of ['female', 'male']) {
        const line = memoryLine(death({ name: 'Aru', cause, sex }), 'it');
        for (const word of englishCauses) {
          // `the fire` and `old age` are phrases: checked as their own words.
          const first = word.split(' ').pop() ?? word;
          expect(line.toLowerCase(), `${cause}/${sex}`).not.toContain(first.toLowerCase());
        }
      }
    }
  });
});
