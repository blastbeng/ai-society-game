import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BodySheet } from '../src/ui/BodySheet';
import type { BodyView } from '../src/render/world';

/**
 * The sheet shows an account, and an account has two ends.
 *
 * What one person owes another is on **its own** bond (`debtKcal`); what it is
 * owed is on the *other* person's bond. Session 102 made the number fall when a
 * meal is paid back, and a sheet that showed only the first end would tell a
 * player about half of what two people have between them — and, before this
 * unit, the label said "kcal received" because the number could only grow.
 */

/** One living person, drawn with the least the panel needs. */
function view(over: Partial<BodyView> = {}): BodyView {
  return {
    id: 'a',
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
  } as BodyView;
}

function bond(id: string, debtKcal: number) {
  return { id, trust: 0.3, fear: 0, affection: 0.2, resentment: 0, debtKcal, dead: false };
}

function sheet(lang: 'en' | 'it', bodies?: BodyView[]): string {
  return renderToStaticMarkup(
    createElement(BodySheet, {
      lang,
      body: view({ bonds: [bond('b', 240)] }),
      bodies,
      following: false,
      onClose: () => {},
      names: () => null,
      onPick: () => {},
      onLocate: () => {},
    }),
  );
}

describe('the sheet says what is owed, from both ends of the account', () => {
  it('shows the debt this person carries, in kcal', () => {
    const html = sheet('en');
    expect(html).toContain('240 kcal owed');
    expect(sheet('it')).toContain('240 kcal dovute');
  });

  it('shows what another person owes this one, read from the other’s bond', () => {
    // `b` owes `a` 310 kcal: the record is on `b`, and the sheet on `a` must
    // still be able to say it.
    const other = view({ id: 'b', bonds: [bond('a', 310)] });
    const html = sheet('en', [view(), other]);
    expect(html).toContain('240 kcal owed');
    expect(html).toContain('310 kcal owed to it');
    const it_ = sheet('it', [view(), other]);
    expect(it_).toContain('310 kcal in suo credito');
  });

  it('says nothing when nobody owes anybody: a zero is not an account', () => {
    const other = view({ id: 'b', bonds: [bond('a', 0)] });
    const html = sheet('en', [view(), other]);
    expect(html).not.toContain('owed to it');
  });
});
