import { describe, expect, it } from 'vitest';
import { peopleHoldingsLine, peopleName, peoplesHeadline } from '../src/ui/peoples';
import type { PeopleProfileView, PeoplesView } from '../src/types';

/**
 * The groups of living people in the World drawer (S7, issue #13). What is
 * pinned here: the name shown is the word the world's own lexicons gave the
 * group, and a position in the list when nobody named it yet; the holdings line
 * is composed from the counts the reader folded and reads in both languages;
 * the headline reports the open groups and how many differ from all the others.
 * Nothing here names a people and nothing here asks the player for anything.
 */

const profile: PeopleProfileView = {
  id: 'p100:b-1',
  since: 100,
  called: 'kora',
  holders: 7,
  words: [{ signature: 'sig-a', word: 'kora', kind: 'gathering', holders: 7 }],
  distinctWords: 2,
  ideas: ['sig-a', 'sig-b'],
  practices: [{ need: 'body.water', action: 'drink', holders: 3 }],
  places: [{ id: 'k-1:2:100', x: 1, y: 2, since: 100, word: 'temu' }],
  making: [{ kindId: 'c1', count: 2 }, { kindId: 'c2', count: 1 }],
};

describe('the peoples panel reads the world, never names it', () => {
  it('shows the word the world gave the group, and a position when nobody named it', () => {
    expect(peopleName(profile, 0, 'en')).toBe('kora');
    const unnamed = { ...profile, called: '' };
    expect(peopleName(unnamed, 1, 'en')).toBe('Group 2');
    expect(peopleName(unnamed, 1, 'it')).toBe('Gruppo 2');
  });

  it('lists what the group holds in both languages from the counts alone', () => {
    const en = peopleHoldingsLine(profile, 'en');
    const it = peopleHoldingsLine(profile, 'it');
    expect(en).toContain('7 people');
    expect(en).toContain('words 1');
    expect(en).toContain('ideas 2');
    expect(en).toContain('practices 1');
    expect(en).toContain('places 1');
    expect(en).toContain('raised 3');
    expect(it).toContain('7 persone');
    expect(it).toContain('parole 1');
    expect(it).toContain('pratiche 1');
    expect(it).toContain('eretti 3');
    expect(en).not.toBe(it);
  });

  it('heads the panel with the open groups and how many stand apart from all the others', () => {
    const view: PeoplesView = {
      format: 'ais-peoples/1',
      provenance: { world: 'w', seed: 1, source: 'state', tick: 0 },
      openPeoples: 3,
      peoples: [profile],
      pairs: [],
      distinguishable: 2,
    };
    expect(peoplesHeadline(view, 'en')).toContain('3 groups');
    expect(peoplesHeadline(view, 'en')).toContain('2');
    expect(peoplesHeadline(view, 'it')).toContain('3 gruppi');
    expect(peoplesHeadline(view, 'it')).not.toBe(peoplesHeadline(view, 'en'));
  });
});
