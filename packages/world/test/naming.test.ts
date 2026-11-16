import { describe, expect, it } from 'vitest';
import {
  nameKey, parseConceptWord, parseName, reflexName, nameText,
} from '../src/naming';
import { languageOf, parseSpeech, repeatsSaid, speechPrompt } from '../src/speech';
import type { Observation } from '../src/will';

/**
 * Naming, as a capability: what a model may say, what the world refuses, and
 * what it says itself when no model answers.
 *
 * What is proven here is never a name — there is no name in this repository — it
 * is the gate: a name is one to three short sounds of letters, no two living
 * people carry one, the machinery a model leaks is refused, and the reflex that
 * speaks with the chain off is deterministic and marked as a reflex.
 */

describe('a name is a sound, and the world has the last word', () => {
  it('reads the shapes a model actually produces, and keeps the parts in order', () => {
    expect(parseName({ parts: ['Aru', 'Ken'] }).parts).toEqual(['Aru', 'Ken']);
    expect(parseName({ name: 'Aru Ken' }).parts).toEqual(['Aru', 'Ken']);
    expect(parseName('Aru').parts).toEqual(['Aru']);
    // A name is said, not written down: the punctuation a model adds is dropped.
    expect(parseName({ parts: ['-Aru-'] }).parts).toEqual(['Aru']);
  });

  it('refuses what is not a name, and says why', () => {
    expect(parseName({ parts: [''] }).reason).toBe('empty');
    expect(parseName({ parts: ['A'] }).reason).toBe('part-short');
    expect(parseName({ parts: ['Aru2'] }).reason).toBe('part-shape');
    expect(parseName({ parts: ['Aru', 'Ken', 'Tal', 'Mor'] }).reason).toBe('too-many-parts');
    expect(parseName({ parts: ['Aru', 'aru'] }).reason).toBe('repeated-part');
    // The words of the machinery are never a name: a model that answers as
    // itself has not named anybody.
    expect(parseName({ parts: ['json'] }).reason).toBe('machinery');
    expect(parseName({ parts: ['Player'] }).reason).toBe('machinery');
    // A name names one person: the one somebody already carries is refused.
    expect(parseName({ parts: ['Aru'] }, { taken: ['aru'] }).reason).toBe('taken');
    expect(parseName(null).reason).toBe('schema');
  });

  it('writes a name as it was said', () => {
    expect(nameText({ parts: ['Aru', 'Ken'], since: 0, by: { agent: 'x', via: 'model' } })).toBe('Aru Ken');
    expect(nameText(null)).toBe('');
  });

  it('falls back to a sound of its own when no mind answers, and says nothing twice', () => {
    const first = reflexName('seed-a');
    expect(first).toEqual(reflexName('seed-a'));
    expect(reflexName('seed-b')).not.toEqual(first);
    // The reflex is a name like any other: it passes the same gate.
    expect(parseName(first).parts).toEqual(first);
  });

  it('keeps the words for ideas to the same gate', () => {
    expect(parseConceptWord({ word: 'Karu', kind: 'Pek' })).toMatchObject({ word: 'Karu', kind: 'Pek' });
    expect(parseConceptWord('red water').word).toBe('red water');
    expect(parseConceptWord({ word: 'the' }, { taken: ['the'] }).reason).toBe('taken');
    expect(parseConceptWord({ word: 'a b c d' }).reason).toBe('too-many-words');
    expect(parseConceptWord({ word: 'JSON' }).reason).toBe('machinery');
    // A kind that is not a sound is dropped, and the word survives: the world
    // never invents a kind for a word that was said.
    expect(parseConceptWord({ word: 'Karu', kind: '1234' })).toMatchObject({ word: 'Karu', kind: '' });
  });

  it('folds a name for comparison, whatever the marks of the script', () => {
    expect(nameKey('  Áru   KEN ')).toBe('aru ken');
  });
});

describe('a body answers in the language it was addressed in', () => {
  const obs: Observation = {
    clock: { day: 1, hour: 12, minute: 0, season: 'summer', daylight: 1 },
    air: { category: 'clear', temperatureC: 20, precipitation: 0, humidity: 0.5, windMps: 1, windFrom: 'N' },
    body: {
      id: 'test-1', ageYears: 30, sex: 'female', heightM: 1.7, water: 0.9, energy: 0.8,
      reserve: 0.8, fat: 0.5, warmth: 0.9, coreC: 37, fatigue: 0.2, injury: 0, health: 1,
      distress: 0, fear: 0, action: 'forage', pregnantDays: null, nursing: false,
      carrying: null, homeDistance: 3,
    },
    ground: { biome: 'temperate forest', heightM: 100, toWater: 4, food: 0.6, shelter: 0.4, walkable: true },
    others: [],
  };

  it('detects the language of the sentence, and says so in the question', () => {
    expect(languageOf('Ciao, come stai? Ho sete').name).toBe('Italian');
    expect(languageOf('Where is the water, please?').name).toBe('English');
    expect(languageOf('?').name).toBe('');
    const prompt = speechPrompt(obs, { words: 'Ho sete, dove trovo acqua?', heard: [], lang: 'en' });
    expect(prompt.user).toContain('Italian');
    // The sentence said comes first: what was asked is the question.
    expect(prompt.user.indexOf('Ho sete')).toBeLessThan(prompt.user.indexOf('What you are'));
  });

  it('never shows the same line twice: a recording is not a person', () => {
    const stock = 'Ciao, sto bene grazie e tu come stai?';
    expect(repeatsSaid(stock, [stock])).toBe(true);
    expect(repeatsSaid('Ciao, sto bene grazie, e tu?', [stock])).toBe(true);
    // A person may say the same thing about a different day.
    expect(repeatsSaid('Sto bene, ma ho sete e cerco acqua.', [stock])).toBe(false);
  });

  it('refuses the line a body already said, and keeps a real answer', () => {
    const stock = 'Ciao, sto bene grazie e tu come stai?';
    expect(parseSpeech(stock, undefined, { previous: [stock] }).reason).toBe('repeated');
    expect(parseSpeech('Cerco acqua, ho la gola secca.', undefined, { previous: [stock] }).answer)
      .toBe('Cerco acqua, ho la gola secca.');
  });

  it('refuses an answer that leaves the world', () => {
    expect(parseSpeech('As an AI model I cannot answer.', undefined).reason).toBe('out-of-world');
  });
});
