import { describe, expect, it } from 'vitest';
import { describeEvent, kindLabel, placeOf } from '../src/ui/chronicle';
import type { ChronicleEvent } from '../src/types';

/**
 * The chronicle is what the world says about itself, and it is read by a person.
 *
 * What is proven here is that no record reaches the screen as a record: every
 * event kind the engine writes, and every kind it has not written yet, becomes a
 * headline, a sentence and a list of labelled numbers — never `{`, never
 * `undefined`, never an id where a name exists. The sentences come from the
 * event's own fields, so a new kind of event cannot fall off the chronicle.
 */

const event = (kind: string, data: Record<string, unknown> = {}): ChronicleEvent => ({
  id: 1,
  tick: 60,
  kind,
  severity: 1,
  data,
});

const names = (id: string): string | null => ({ 'b-1': 'Aru', 'b-2': 'Nemi', 'b-3': 'Savo' } as Record<string, string>)[id] ?? null;

/** Everything a reader would see, as one string. */
function rendered(lang: 'en' | 'it', e: ChronicleEvent, of = names): string {
  const story = describeEvent(lang, e, of);
  return [story.title, ...story.lines, ...story.facts.map((f) => `${f.label}: ${f.value}`)].join(' | ');
}

const KINDS = [
  'rain', 'snow', 'storm', 'fog', 'clear', 'frost', 'heat', 'drought', 'wind', 'flood',
  'fire', 'ground', 'birth', 'death', 'injury', 'technique', 'word', 'name', 'collective',
  // Two inhabitants talking: the one record made of words rather than quantities.
  'talk',
  // A death answered: who went to stand by the one who died.
  'mourn',
  // A band walking into a world that has lost everybody: the other way out of an
  // empty world, and an event like any other in the chronicle.
  'arrival',
  // A practice: the place a band goes back to after the decision is over.
  'norm',
  // A share of a meal: the first exchange of matter between two adults.
  'share',
  // A place set out for, taken or left: its ground, its people and its cause.
  'camp',
  // A group of living bodies that parted and took another ground (S6).
  'people',
  // The measured wrongs between two peoples, wider than any one overlap (S6, #27).
  'people-conflict',
  // Two peoples laying their wrongs down (S6, #27).
  'accord',
];

describe('a record is never shown as a record', () => {
  it('says something in words for every kind the engine writes, in both languages', () => {
    const data: Record<string, unknown> = {
      bodyId: 'b-1', motherId: 'b-2', fatherId: 'b-3', from: 'b-2',
      x: 120.4, y: -34.2, biome: 'temperateForest',
      temperature: 12.34, soil: 0.42, precipitation: 3.1, windSpeed: 8.2, windFrom: 'N',
      tiles: 4, massKg: 3.2, ageYears: 34.7, size: 5, action: 'move', need: 'water',
      diverged: 2, holders: 7, word: 'tara', label: 'tara', cause: 'exposure',
      // Two people reached by a decision carried to them: a list of persons, and
      // a list of persons is a list of names, never a list of engine keys.
      to: ['b-2', 'b-3'], hops: 2,
      otherId: 'b-2', kcal: 120,
      names: [{ name: 'Aru' }, { name: 'Nemi' }], signature: 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6',
      state: 'named', clock: 61, weather: { cloud: 0.4, wind: 2 },
    };
    for (const kind of KINDS) {
      for (const lang of ['en', 'it'] as const) {
        const text = rendered(lang, event(kind, data));
        expect(text.length, `${kind}/${lang}`).toBeGreaterThan(0);
        // No JSON, no `undefined`, no `[object Object]`, no empty field.
        expect(text, `${kind}/${lang}`).not.toMatch(/[{}[\]"]|undefined|null|object Object/);
      }
    }
  });

  it('tells a kind it has never seen by its fields, not by a dump', () => {
    const text = rendered('en', event('riverFell', { x: 10, y: 20, dropM: 1.25 }));
    // The kind is humanised ("River Fell") and the numbers are the story, once.
    expect(text).toContain('River Fell');
    expect(text).toContain('1.25');
    expect(text.match(/1\.25/g)).toHaveLength(1);
    expect(text).not.toMatch(/[{}[\]"]/);
  });

  it('reads a death answered, with the person who died and never with an id', () => {
    const stopped = event('mourn', { bodyId: 'b-3', deadId: 'b-1', cause: 'exposure', ageYears: 34, x: 12, y: 8 });
    expect(rendered('en', stopped)).toContain('Savo stood by Aru');
    expect(rendered('it', stopped)).toContain('Savo è rimasto accanto a Aru');
    expect(rendered('en', stopped)).toContain('exposure');
    expect(rendered('en', stopped)).toContain('12, 8');
    // Two people in one line, and neither of them is a key of the engine.
    expect(rendered('en', stopped)).not.toMatch(/b-[1-3]/);
    // Somebody the world has not named is said to be unnamed, not numbered.
    const unnamed = event('mourn', { bodyId: 'b-3', deadId: 'b-9', cause: 'age', ageYears: 3 });
    expect(rendered('en', unnamed)).toContain('stood by');
    expect(rendered('en', unnamed)).not.toContain('b-9');
  });

  it('says where, and never twice, and never with a bare id', () => {
    const text = rendered('en', event('death', { bodyId: 'b-1', cause: 'exposure', ageYears: 34, x: 12, y: 8, clock: 9 }));
    expect(text).toContain('Aru died');
    expect(text).toContain('exposure');
    expect(text).toContain('12, 8');
    // The clock is in the headline of the list and `y` is half a position.
    expect(text).not.toContain('Clock');
    expect(text).not.toContain('b-1');
  });

  it('reads a birth with the names the world gave, and not-named when it has none', () => {
    const born = event('birth', { bodyId: 'b-3', motherId: 'b-2', fatherId: 'b-1', massKg: 3.1, sex: 'female' });
    expect(rendered('en', born)).toContain('Savo was born');
    expect(rendered('en', born)).toContain('Nemi and Aru');
    expect(rendered('it', born)).toContain('una bambina');
    const unnamed = event('birth', { bodyId: 'b-9', motherId: 'b-2', massKg: 3.1, sex: 'male' });
    // A body born before anybody named it says so, in the reader's words — and
    // its id is never what stands where a name would go.
    expect(rendered('en', unnamed)).toContain('someone unnamed was born');
    expect(rendered('it', unnamed)).toContain('qualcuno senza nome');
    expect(rendered('en', unnamed)).not.toContain('b-9');
  });

  it('reads a worn ground taken with the same people, in both languages', () => {
    const taken = event('camp', {
      phase: 'taken', x: 12, y: 8, by: 'b-1', because: 'thin', distance: 34, holders: 9,
      split: true, moved: 6, stayed: 3, seed: 7,
    });
    const en = rendered('en', taken);
    expect(en).toContain('the ground was getting thin');
    expect(en).toContain('Aru');
    expect(en).not.toMatch(/[{}[\]"]|undefined|null/);
    const it = rendered('it', taken);
    expect(it).toContain('la terra si stava diradando');
    expect(it).not.toMatch(/[{}[\]"]|undefined|null/);
  });

  it('reads the weather from the same numbers the header reads', () => {
    const text = rendered('en', event('rain', { temperature: 11.4, windSpeed: 6.2, windFrom: 'NW' }));
    expect(text).toContain('11.4 °C');
    expect(text).toContain('6.2 m/s NW');
    expect(rendered('en', event('rain', { temperature: 11.4 }))).toContain('Rain');
  });

  it('names a kind in the reader\'s language', () => {
    expect(kindLabel('en', 'birth')).toBe('Birth');
    expect(kindLabel('it', 'birth')).toBe('Nascita');
    // A kind nobody mapped is still a word, not a key.
    expect(kindLabel('en', 'riverFell')).toBe('River Fell');
    expect(kindLabel('it', 'riverFell')).toBe('River Fell');
  });

  it('carries the place of the event, so the reader can be taken there', () => {
    // Two ways the engine writes a position, one answer: a body's place at the
    // top level, a system's own centre in `at`.
    expect(placeOf({ x: 120.4, y: -34.2 })).toEqual({ x: 120.4, y: -34.2 });
    expect(placeOf({ at: { x: 812, y: 640 }, radiusTiles: 3 })).toEqual({ x: 812, y: 640 });
    expect(placeOf({ place: { x: 5, y: 6 } })).toEqual({ x: 5, y: 6 });
    // No place is no door: a record that happened nowhere gets no map button.
    expect(placeOf({ bodyId: 'b-1' })).toBeNull();
    expect(placeOf({ x: 'left', y: 4 })).toBeNull();
    // And the story carries it, from either shape.
    expect(describeEvent('en', event('fire', { x: 12, y: 8 }), names).place).toEqual({ x: 12, y: 8 });
    expect(describeEvent('en', event('quake', { at: { x: 3, y: 4 } }), names).place).toEqual({ x: 3, y: 4 });
  });

  it('does not print the place a second time in the list under the door', () => {
    // The ground is the door above the sentence. Listing `x: 12` and
    // `place: x 3 y 4` under it told the reader the same thing twice, in the
    // engine's own shape — which is what a reader cannot use.
    const facts = (data: Record<string, unknown>) =>
      describeEvent('en', event('fire', data), names).facts.map((f) => f.key);
    expect(facts({ x: 12, y: 8, radiusTiles: 3 })).toEqual(['radiusTiles']);
    expect(facts({ at: { x: 3, y: 4 }, magnitude: 5 })).toEqual(['magnitude']);
    expect(facts({ place: { x: 3, y: 4 }, fidelity: 0.89 })).toEqual(['fidelity']);
    // A field called `at` that is *not* a position is still a fact.
    expect(facts({ at: 60, what: 'rain' })).toEqual(['at', 'what']);
  });

  it('lists the people it names, with the name the world gave and never a key', () => {
    const story = describeEvent('en', event('birth', { bodyId: 'b-9', motherId: 'b-2', fatherId: 'b-1' }), names);
    // The cast carries the engine's shape (the map is asked for an id) and the
    // name the reader is shown. A body nobody named is in it with `name: null`.
    expect(story.cast).toEqual([
      { id: 'b-9', name: null },
      { id: 'b-2', name: 'Nemi' },
      { id: 'b-1', name: 'Aru' },
    ]);
    // Nobody is named twice, however many fields name them.
    const two = describeEvent('en', event('technique', { bodyId: 'b-1', from: 'b-1' }), names);
    expect(two.cast).toEqual([{ id: 'b-1', name: 'Aru' }]);
  });

  it('quotes a conversation and describes a silence, and never confuses the two', () => {
    const spoken = event('talk', {
      state: 'spoke', bodyId: 'b-1', withId: 'b-2', topic: 'water', first: true,
      via: 'network', model: 'someone',
      spoken: [{ who: 'a', text: 'Hai ancora un po’ d’acqua?' }, { who: 'b', text: 'Poca.' }],
      x: 10, y: 20,
    });
    const en = rendered('en', spoken, names);
    // Who, with whom, about what, and the words as words — attributed, quoted.
    expect(en).toContain('Aru spoke with Nemi');
    expect(en).toContain('water');
    expect(en).toContain('Aru: “Hai ancora un po’ d’acqua?”');
    expect(en).toContain('Nemi: “Poca.”');
    expect(en).toContain('the first time they spoke');
    // The exchange is quoted above, so it is not listed a second time as data.
    expect(en).not.toContain('What was said');
    // No id where a name belongs, in either language.
    expect(rendered('it', spoken, names)).toContain('ha parlato con');
    expect(rendered('en', spoken, names)).not.toContain('b-1');

    // With no mind answering there is nothing to quote: what the world saw of the
    // two is a description, and it must not wear quotation marks.
    const silent = event('talk', {
      state: 'spoke', bodyId: 'b-1', withId: 'b-2', topic: 'food', first: true,
      via: 'fallback', model: null,
      spoken: [{ who: 'a', text: 'Indica il cibo, senza parole.' }],
      x: 10, y: 20,
    });
    const quiet = rendered('en', silent, names);
    expect(quiet).toContain('Indica il cibo, senza parole.');
    expect(quiet).not.toMatch(/[“”«»]/);
  });

  it('tells a decision carried to somebody who was not there when it was taken', () => {
    // A group agreed; one of them walked off and the plan met other bodies. They
    // did not deliberate, so they are not "minds who decided together": the
    // record says who carried it, how many joined, what it was about and where.
    const carried = event('collective', {
      state: 'carried', by: 'b-1', to: ['b-2', 'b-3'], action: 'forage', need: 'body.water',
      hops: 2, size: 4, until: 900, x: 120.4, y: -34.2,
    });
    const en = rendered('en', carried);
    expect(en).toContain('2 fell in with a decision');
    expect(en).toContain('following Aru');
    // The verb is a body's own word for what it was doing, in the reader's
    // language — never the engine's key `forage`.
    expect(en).toContain('they went to look for food');
    expect(en).not.toContain('forage');
    // The need is the world's word for a physical quantity, not the engine's key.
    expect(en).toContain('Water');
    expect(en).not.toContain('body.water');
    expect(en).toContain('the order had already changed hands');
    expect(en).toContain('120.4, -34.2');
    // The joiners are people: their names, never their ids.
    expect(en).toContain('Nemi, Savo');
    expect(en).not.toMatch(/b-[1-3]/);

    const it_ = rendered('it', carried);
    expect(it_).toContain('si sono uniti a una decisione');
    expect(it_).toContain('seguendo Aru');
    expect(it_).toContain('sono andati a cercare cibo');
    expect(it_).toContain('Acqua');
    expect(it_).not.toMatch(/b-[1-3]/);

    // A decision still in its first hand is not told as second-hand.
    const first = event('collective', { state: 'carried', by: 'b-1', to: ['b-2'], action: 'forage', hops: 1 });
    expect(rendered('en', first)).not.toContain('changed hands');
    expect(rendered('en', first)).toContain('1 fell in with a decision');
  });

  it('tells a practice as a place the band keeps going back to', () => {
    // A practice was born: the same people walked to the same place for the
    // same reason three times. It is a place and a reason, never a rule: nobody
    // announced it and nobody can be punished for it.
    const kept = event('norm', {
      state: 'kept', bodyId: 'b-1', need: 'body.water', action: 'drink', times: 3, x: 12.5, y: -7,
    });
    const en = rendered('en', kept);
    expect(en).toContain('Aru kept a practice');
    expect(en).toContain('they go to drink');
    expect(en).toContain('because they lack Water');
    expect(en).toContain('3 times running');
    expect(en).toContain('12.5, -7');
    expect(en).not.toContain('body.water');
    expect(en).not.toMatch(/b-[1-3]/);

    const it_ = rendered('it', kept);
    expect(it_).toContain('ha preso una consuetudine');
    expect(it_).toContain('si va a bere');
    expect(it_).toContain('per la 3ª volta');
    expect(it_).toContain('Acqua');
    expect(it_).not.toMatch(/b-[1-3]/);

    // A practice let go: the clock took it back, and it says how long it lasted.
    const gone = event('norm', {
      state: 'forgotten', bodyId: 'b-2', need: 'body.water', action: 'drink', keptFor: 31.4, times: 4,
    });
    const ended = rendered('en', gone);
    expect(ended).toContain('Nemi let a practice go');
    expect(ended).toContain('kept for 31.4 days');
    expect(ended).toContain('used to go to drink');
    expect(rendered('it', gone)).toContain('ha lasciato andare una consuetudine');
  });

  it('says who handed a meal to whom, and how much of it', () => {
    // The first exchange of matter between two adults: it is told as what
    // happened — a meal, two people, a place — and never as generosity, because
    // nothing in the engine knows what generosity is.
    const e = event('share', { bodyId: 'b-1', otherId: 'b-2', kcal: 274, x: 12.5, y: -7 });
    const en = rendered('en', e);
    expect(en).toContain('Aru handed a meal to Nemi');
    expect(en).toContain('274 kcal');
    expect(en).toContain('12.5, -7');
    expect(en).not.toMatch(/b-[1-3]/);
    const it_ = rendered('it', e);
    expect(it_).toContain('Aru ha dato da mangiare a Nemi');
    expect(it_).toContain('274 kcal');
    expect(it_).not.toMatch(/b-[1-3]/);
    // The kind has a name a reader can filter by, in both languages.
    expect(kindLabel('en', 'share')).toBeTruthy();
    expect(kindLabel('it', 'share')).toBeTruthy();
  });

  it('tells a meal that settled a debt as a payment, and says how much of it was owed', () => {
    // The other side of the same act (session 102): the giver was paying back
    // what it had eaten, and the sentence must not call that a gift.
    const e = event('share', { bodyId: 'b-1', otherId: 'b-2', kcal: 180, repaid: 120, x: 12.5, y: -7 });
    const en = rendered('en', e);
    expect(en).toContain('Aru paid a meal back to Nemi');
    expect(en).toContain('180 kcal');
    expect(en).toContain('120 kcal of what it owed');
    expect(en).not.toContain('handed a meal to');
    const it_ = rendered('it', e);
    expect(it_).toContain('Aru ha restituito un pasto a Nemi');
    expect(it_).toContain('120 kcal di quanto doveva');
  });

  it('tells a people parting, its naming, and a grievance between two peoples', () => {
    // A group of living bodies that stood apart: led by somebody, for a cause
    // the world measured, how many went and how many stayed. Never a nation.
    const split = event('people', { phase: 'split', by: 'b-1', cause: 'hunger', movers: 4, stayed: 3, to: { x: 10, y: 20 }, from: { x: 2, y: 3 } });
    const en = rendered('en', split, names);
    expect(en).toContain('A part of the band parted and took another ground');
    expect(en).toContain('led by Aru');
    expect(en).toContain('4 people');
    expect(en).toContain('3 stayed');
    expect(en).not.toMatch(/b-[1-3]/);
    const it_ = rendered('it', split, names);
    expect(it_).toContain('Una parte della banda si è separata');
    expect(it_).toContain('guidati da Aru');
    expect(it_).toContain('4 persone');
    expect(it_).toContain('3 rimaste');

    // A ground wronged after its people had laid the wrongs down in an accord
    // parts from that people and keeps its ground: the cause is the wrong, not
    // hunger, and nobody took another ground.
    const schism = event('people', { phase: 'split', by: 'b-1', cause: 'wrong', movers: 6, stayed: 0, from: { x: 10, y: 20 }, to: { x: 10, y: 20 } });
    const sEn = rendered('en', schism, names);
    expect(sEn).toContain('A place parted from the group it stood in and keeps its ground');
    expect(sEn).toContain('led by Aru');
    expect(sEn).toContain('the wrong broke the accord they had laid down');
    expect(sEn).toContain('6 people');
    expect(sEn).not.toContain('took another ground');
    const sIt = rendered('it', schism, names);
    expect(sIt).toContain('Una terra si è separata dal gruppo in cui stava e tiene il proprio suolo');
    expect(sIt).toContain('guidati da Aru');
    expect(sIt).toContain('il torto ha rotto l’accordo che avevano deposto');
    expect(sIt).toContain('6 persone');
    expect(sIt).not.toContain('un’altra terra');

    // The end of a group nobody living stands in any more: no cause, no blame,
    // only how long it lasted.
    const ended = event('people', { phase: 'ended', lastedMinutes: 1440 * 12 });
    expect(rendered('en', ended)).toContain('A group that stood apart is no more');
    expect(rendered('en', ended)).toContain('12 days');
    expect(rendered('it', ended)).toContain('Un gruppo separato non c’è più');
    expect(rendered('it', ended)).toContain('12 giorni');

    // A word for a people is a word for what the band is, not for a place or a
    // thing it does.
    const named = event('word', { state: 'named', scope: 'people', bodyId: 'b-1', word: 'Karu', holders: 5 });
    expect(rendered('en', named, names)).toContain('Aru named the group they belong to');
    expect(rendered('en', named, names)).toContain('“Karu”');
    expect(rendered('it', named, names)).toContain('ha dato un nome al gruppo a cui appartiene');
    expect(rendered('en', event('word', { state: 'named', scope: 'place', bodyId: 'b-1', word: 'Karu', holders: 5 }), names))
      .toContain('named a place the band holds');

    // A grievance between two places held by two different peoples says so; the
    // same band on both sides does not, and a record without peoples still reads.
    const grievance = event('conflict', {
      phase: 'grievance', by: 'b-1', campA: 'c1', campB: 'c2', peopleA: 'p0:band', peopleB: 'p9:other',
      claimA: 'k1', claimB: 'k2', a: { x: 1, y: 2 }, b: { x: 3, y: 4 }, tiles: 6, kcal: 120,
    });
    expect(rendered('en', grievance, names)).toContain('two groups stood on the two sides');
    expect(rendered('it', grievance, names)).toContain('due gruppi stavano dai due lati');
    expect(rendered('en', event('conflict', {
      phase: 'grievance', by: 'b-1', a: { x: 1, y: 2 }, b: { x: 3, y: 4 }, tiles: 6, kcal: 120,
      peopleA: 'p0:band', peopleB: 'p0:band',
    }), names)).not.toContain('two groups');
    expect(rendered('en', event('conflict', {
      phase: 'grievance', by: 'b-1', a: { x: 1, y: 2 }, b: { x: 3, y: 4 }, tiles: 6, kcal: 120,
    }), names)).not.toContain('two groups');
  });

  it('tells a record of wrongs between two peoples opening, widening and closing', () => {
    // The first take between two distinct peoples: who took, how much, and how
    // many grievances and places the record holds so far. Never a nation, a
    // war or a treaty — only what the world measured.
    const open = event('people-conflict', {
      phase: 'open', by: 'b-1', takerPeople: 'p9:other', wrongedPeople: 'p0:band',
      peopleA: 'p0:band', peopleB: 'p9:other', peopleConflict: 'pc:p0:band>p9:other:100',
      conflict: 'cf:1', campA: 'c1', campB: 'c2', x: 10, y: 20, kcal: 220,
      grievances: 1, camps: 2, pressesA: 0, pressesB: 1, lossA: 220, lossB: 0,
    });
    const en = rendered('en', open, names);
    expect(en).toContain('A record of wrongs opened between two groups');
    expect(en).toContain('Aru · 220 kcal');
    expect(en).toContain('1 grievance');
    expect(en).toContain('2 places');
    expect(en).not.toMatch(/b-[1-3]/);
    const it_ = rendered('it', open, names);
    expect(it_).toContain('Un registro di torti si è aperto tra due gruppi');
    expect(it_).toContain('Aru · 220 kcal');
    expect(it_).toContain('1 contesa');
    expect(it_).toContain('2 luoghi');

    // Another grievance between the same two peoples joins the same record.
    const spread = event('people-conflict', {
      phase: 'spread', by: 'b-2', takerPeople: 'p9:other', wrongedPeople: 'p0:band',
      peopleA: 'p0:band', peopleB: 'p9:other', peopleConflict: 'pc:p0:band>p9:other:100',
      conflict: 'cf:2', campA: 'c3', campB: 'c2', x: 30, y: 40, kcal: 90,
      grievances: 2, camps: 3, pressesA: 1, pressesB: 2, lossA: 310, lossB: 60,
    });
    const spreadEn = rendered('en', spread, names);
    expect(spreadEn).toContain('Another grievance joined the wrongs between two groups');
    expect(spreadEn).toContain('Nemi · 90 kcal');
    expect(spreadEn).toContain('2 grievances');
    expect(spreadEn).toContain('3 places');
    expect(rendered('it', spread, names)).toContain('Un’altra contesa si è aggiunta ai torti tra due gruppi');

    // The wronged ground parted from its people and the group that kept the
    // ground carries the wrongs on: the same grievances and places, said as
    // carried, with who led the parting and never a raw id.
    const carried = event('people-conflict', {
      phase: 'carried', peopleConflict: 'pc:p0:band>p9:other:100', peopleA: 'p0:band', peopleB: 'p9:other',
      wrongs: 'pc:p5:x>p9:other:100', fromPeople: 'p5:x', by: 'b-1', x: 10, y: 20,
      grievances: 1, camps: 2, pressesA: 0, pressesB: 1, lossA: 220, lossB: 0, since: 100,
    });
    const carriedEn = rendered('en', carried, names);
    expect(carriedEn).toContain('A group that parted carries on the wrongs of the ground it keeps');
    expect(carriedEn).toContain('Aru');
    expect(carriedEn).toContain('1 grievance');
    expect(carriedEn).toContain('2 places');
    expect(carriedEn).not.toMatch(/b-[1-3]/);
    const carriedIt = rendered('it', carried, names);
    expect(carriedIt).toContain('Un gruppo che si è separato porta avanti i torti del luogo che tiene');
    expect(carriedIt).toContain('Aru');
    expect(carriedIt).toContain('1 contesa');
    expect(carriedIt).toContain('2 luoghi');

    // A closed record says how it closed and what it cost in all: the two
    // sides' calories are told as one measured sum, never as praise or blame.
    const quiet = event('people-conflict', {
      phase: 'closed', how: 'quiet', peopleA: 'p0:band', peopleB: 'p9:other',
      peopleConflict: 'pc:p0:band>p9:other:100', grievances: 2, camps: 3,
      pressesA: 1, pressesB: 2, lossA: 310, lossB: 60, involved: 2,
      since: 100, duration: 1440 * 400,
    });
    const quietEn = rendered('en', quiet);
    expect(quietEn).toContain('The wrongs between two groups fell quiet');
    expect(quietEn).toContain('370 kcal · 3 takes · 400 days');
    expect(quietEn).toContain('2 grievances');
    expect(rendered('it', quiet)).toContain('I torti tra due gruppi si sono spenti nel silenzio');
    expect(rendered('it', quiet)).toContain('370 kcal · 3 prese · 400 giorni');

    const ended = event('people-conflict', {
      phase: 'closed', how: 'ended', stays: 'p0:band', peopleA: 'p0:band', peopleB: 'p9:other',
      peopleConflict: 'pc:p0:band>p9:other:100', grievances: 1, camps: 2,
      pressesA: 0, pressesB: 1, lossA: 220, lossB: 0, involved: 1,
      since: 100, duration: 1440 * 12,
    });
    const endedEn = rendered('en', ended);
    expect(endedEn).toContain('The wrongs between two groups closed with one group gone');
    expect(endedEn).toContain('220 kcal · 1 take · 12 days');
    expect(rendered('it', ended)).toContain('I torti tra due gruppi si sono chiusi con un gruppo in meno');
    expect(rendered('it', ended)).toContain('220 kcal · 1 presa · 12 giorni');
    // A reader never sees the engine's raw form or an undefined field.
    for (const text of [en, it_, spreadEn, carriedEn, carriedIt, quietEn, endedEn]) {
      expect(text).not.toContain('undefined');
      expect(text).not.toContain('{');
    }
  });

  it('tells an accord between two peoples being made, keeping, breaking and ending', () => {
    // Two peoples laid their wrongs down: the two bodies that spoke for them,
    // what the wrongs had cost in all, and how many takes and grievances they
    // spanned. Never a nation, a war or a treaty — only what the world measured.
    const made = event('accord', {
      phase: 'made', accord: 'ac:p0:band>p9:other:100', peopleA: 'p0:band', peopleB: 'p9:other',
      wrongs: 'pc:p0:band>p9:other:90', by: 'b-1', with: 'b-2',
      grievances: 2, camps: 3, takes: 6, loss: 820, via: 'reflex',
    });
    const madeEn = rendered('en', made, names);
    expect(madeEn).toContain('Two groups laid their wrongs down');
    expect(madeEn).toContain('Aru ↔ Nemi');
    expect(madeEn).toContain('820 kcal · 6 takes');
    expect(madeEn).toContain('2 grievances');
    expect(madeEn).not.toMatch(/b-[1-3]/);
    const madeIt = rendered('it', made, names);
    expect(madeIt).toContain('Due gruppi hanno deposto i loro torti');
    expect(madeIt).toContain('820 kcal · 6 prese');
    expect(madeIt).toContain('2 contese');

    const kept = event('accord', {
      phase: 'kept', accord: 'ac:p0:band>p9:other:100', peopleA: 'p0:band', peopleB: 'p9:other',
      by: 'b-1', with: 'b-2', stays: null, since: 100, duration: 1440 * 14,
    });
    expect(rendered('en', kept, names)).toContain('The accord between two groups held');
    expect(rendered('en', kept, names)).toContain('Aru ↔ Nemi');
    expect(rendered('it', kept, names)).toContain('L’accordo tra due gruppi ha tenuto');
    expect(rendered('it', kept, names)).toContain('14 giorni');

    const broken = event('accord', {
      phase: 'broken', accord: 'ac:p0:band>p9:other:100', peopleA: 'p0:band', peopleB: 'p9:other',
      taker: 'b-3', takerPeople: 'p9:other', wrongedPeople: 'p0:band', kcal: 120,
      since: 100, duration: 1440 * 3,
    });
    const brokenEn = rendered('en', broken, names);
    expect(brokenEn).toContain('The accord between two groups was broken');
    expect(brokenEn).toContain('Savo · 120 kcal');
    expect(brokenEn).toContain('3 days');
    expect(rendered('it', broken, names)).toContain('L’accordo tra due gruppi è stato rotto');
    expect(rendered('it', broken, names)).toContain('3 giorni');

    const ended = event('accord', {
      phase: 'ended', accord: 'ac:p0:band>p9:other:100', peopleA: 'p0:band', peopleB: 'p9:other',
      stays: 'p0:band', since: 100, duration: 1440 * 20,
    });
    expect(rendered('en', ended, names)).toContain('The accord ended with one group gone');
    expect(rendered('it', ended, names)).toContain('L’accordo è finito con un gruppo in meno');

    for (const text of [madeEn, madeIt, rendered('en', kept, names), brokenEn, rendered('en', ended, names)]) {
      expect(text).not.toContain('undefined');
      expect(text).not.toContain('{');
    }
  });

  it('does not shorten what it has no reason to shorten', () => {
    // A signature is a fingerprint and is shown short on purpose; a sentence the
    // world wrote is not a fingerprint and is shown whole.
    const long = 'the band went down to the water and came back with nothing';
    const text = rendered('en', event('word', { bodyId: 'b-1', note: long }));
    expect(text).toContain(long);
  });
});
