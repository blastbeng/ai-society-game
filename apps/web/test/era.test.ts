import { describe, expect, it } from 'vitest';
import { eraLabel } from '../src/ui/era';
import type { EraRecordView } from '../src/types';

/**
 * An era label is composed from the world's own counts — never a written age
 * name and never a calendar. What is pinned here: the label is a pure function
 * of the era record and the interface dictionary, it names the era and the
 * generation it opened at, it carries every count the world recorded in that
 * era, and it reads in both languages.
 */

const era: EraRecordView = {
  index: 2,
  since: 100,
  until: null,
  minutes: 2500,
  open: true,
  label: {
    generation: 1,
    births: 14,
    deaths: 3,
    ideas: 6,
    ideasLost: 2,
    ideasRediscovered: 1,
    placesFounded: 4,
    peoplesFounded: 5,
  },
};

describe('an era label is composed from the world counts', () => {
  it('names the era, the generation and every count in both languages', () => {
    const en = eraLabel(era, 'en');
    const it = eraLabel(era, 'it');
    for (const text of [en, it]) {
      expect(text).toContain('Era 2');
      expect(text).toContain('gen 1');
      expect(text).toContain('14');
      expect(text).toContain('3');
      expect(text).toContain('6');
      expect(text).toContain('2');
      expect(text).toContain('1');
      expect(text).toContain('4');
      expect(text).toContain('5');
    }
    expect(en).toContain('born 14');
    expect(en).toContain('ideas 6');
    expect(en).toContain('places 4');
    expect(it).toContain('nati 14');
    expect(it).toContain('luoghi 4');
    expect(en).not.toBe(it);
  });

  it('follows the record: the same era always reads the same, another count reads differently', () => {
    const again = eraLabel(era, 'en');
    expect(eraLabel(era, 'en')).toBe(again);
    const changed = eraLabel({ ...era, label: { ...era.label, births: 15 } }, 'en');
    expect(changed).not.toBe(again);
    expect(changed).toContain('born 15');
  });
});
