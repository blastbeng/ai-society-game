import { describe, expect, it } from 'vitest';
import {
  BODY, BodyWorld, ageYearsAt, closePeople, findSpawn, foundedPeople, holdersOfPeople, joinPeople,
  normalizePeople, openPeoples, peopleId, peopleOf, peopleOfCamp, peopleSignature, peopleWord, splitPeople,
  spawnBand, stepBodies, wordHeldBy,
  type Body, type Lexeme, type People,
} from '../src/index';

/**
 * The people: a group of living bodies that outlives the place it holds (S6).
 *
 * What is proven here, and only here:
 *
 * 1. a people's id is what the people is (the minute it began and who led the
 *    parting), so two records with one id are one people;
 * 2. the band is born in one people, a hunger split founds a new people off the
 *    one its leader stood in, and a people ends only when nobody living stands
 *    in it any more;
 * 3. the people a place is held by is read off the living bodies that stand on
 *    it (most holders wins, ties to the older people and then to the smaller
 *    id), never stored on the place;
 * 4. a child is born into its mother's people and a carried child stands in the
 *    carrier's people;
 * 5. a word for a people is a word in the lexicons, read with the same rule as
 *    a place's name (`wordHeldBy`), and a snapshot round-trips the record.
 */

function body(id: string, peopleIdValue: string | null, campId: string | null, over: Partial<Body> = {}): Body {
  return { id, cause: null, peopleId: peopleIdValue, campId, lexicon: [], ...over } as unknown as Body;
}

function say(id: string, signature: string, word: string, since = 0): Lexeme {
  return {
    id: `${id}:w`,
    signature,
    word,
    kind: 'group',
    origin: { agent: id, tick: since, place: { x: 0, y: 0 }, via: 'model' },
    since,
    until: null,
  };
}

describe('a people is a group with its own identity', () => {
  it('is born with the band, and its id says when and who led the parting', () => {
    const born = foundedPeople(120);
    expect(born.id).toBe('p120:band');
    expect(born.since).toBe(120);
    expect(born.until).toBeNull();
    expect(born.origin).toBe('born');
    expect(born.fromId).toBeNull();
    expect(born.by).toBeNull();
    expect(born.fromCampId).toBeNull();
    expect(born.toCampId).toBeNull();
    expect(born.cause).toBe('born');
    // The minute is rounded: the clock advances in fractions of a minute and an
    // id is what people read.
    expect(peopleId(119.6, null)).toBe('p120:band');
    expect(peopleId(120, '7-3')).toBe('p120:7-3');
  });

  it('a parting names the people it came from, the places and the cause', () => {
    const parent = foundedPeople(0);
    const splinter = splitPeople(parent, '7-3', 'k0:12:8', 'k300:40:12', 'hunger', 300);
    expect(splinter.id).toBe('p300:7-3');
    expect(splinter.since).toBe(300);
    expect(splinter.until).toBeNull();
    expect(splinter.origin).toBe('split');
    expect(splinter.fromId).toBe(parent.id);
    expect(splinter.by).toBe('7-3');
    expect(splinter.fromCampId).toBe('k0:12:8');
    expect(splinter.toCampId).toBe('k300:40:12');
    expect(splinter.cause).toBe('hunger');
    // A parting whose parent the record no longer holds is still a people, with
    // no invented parent.
    const orphan = splitPeople(null, '7-4', null, 'k300:40:12', 'hunger', 300);
    expect(orphan.fromId).toBeNull();
    expect(orphan.id).toBe('p300:7-4');
  });

  it('is open while it lasts and closes on the minute it ends', () => {
    const a = foundedPeople(0);
    const b = splitPeople(a, '7-3', 'k1', 'k2', 'hunger', 300);
    expect(openPeoples([a, b])).toEqual([a, b]);
    closePeople([a, b], b.id, 600);
    expect(b.until).toBe(600);
    expect(a.until).toBeNull();
    expect(openPeoples([a, b])).toEqual([a]);
    // Closing twice changes nothing, and an unknown id is a no-op.
    closePeople([a, b], b.id, 700);
    expect(b.until).toBe(600);
    closePeople([a, b], 'p999:no', 700);
    expect([a, b].map((p) => p.until)).toEqual([null, 600]);
  });

  it('finds a people by id, and finds none for a missing id', () => {
    const a = foundedPeople(0);
    const list: People[] = [a];
    expect(peopleOf(list, a.id)).toBe(a);
    expect(peopleOf(list, null)).toBeNull();
    expect(peopleOf(list, 'p5:stranger')).toBeNull();
  });
});

describe('the people of a place is read off the living bodies that stand on it', () => {
  it('joins living bodies and leaves the dead where they were', () => {
    const people = splitPeople(foundedPeople(0), '7-3', 'k1', 'k2', 'hunger', 300);
    const alive = body('b1', 'p0:band', 'k1');
    const dead = body('b2', 'p0:band', 'k1', { cause: 'age' });
    joinPeople([alive, dead], people);
    expect(alive.peopleId).toBe(people.id);
    expect(dead.peopleId).toBe('p0:band');
    // The dead do not hold a people open.
    expect(holdersOfPeople(people, [alive, dead])).toEqual([alive]);
    expect(holdersOfPeople(null, [alive, dead])).toEqual([]);
  });

  it('picks the people most living holders stand in, ties to the older then the smaller id', () => {
    const old = foundedPeople(0);
    const young = splitPeople(old, '7-3', 'k1', 'k2', 'hunger', 300);
    const sameMinute: People = { ...young, id: 'p300:7-2' };
    const bodies = [
      body('b1', old.id, 'k1'),
      body('b2', young.id, 'k1'),
      body('b3', young.id, 'k1'),
      body('b4', old.id, 'k1', { cause: 'age' }),
      body('b5', old.id, 'k2'),
      body('b6', null, 'k1'),
    ];
    // Two living holders stand in `young`, one in `old`: the dead holder and
    // the body of the other place do not count.
    expect(peopleOfCamp([old, young], bodies, 'k1')).toBe(young);
    // A tie goes to the older people.
    const tie = [body('b1', old.id, 'k1'), body('b2', young.id, 'k1')];
    expect(peopleOfCamp([old, young], tie, 'k1')).toBe(old);
    // Same minute: the smaller id wins.
    const twins = [body('b1', young.id, 'k1'), body('b2', sameMinute.id, 'k1')];
    expect(peopleOfCamp([old, young, sameMinute], twins, 'k1')).toBe(sameMinute);
    expect(peopleOfCamp([old, young, sameMinute], twins, 'k1')?.id).toBe('p300:7-2');
    // A place nobody stands on, or whose holders name no people, has none.
    expect(peopleOfCamp([old, young], bodies, 'k9')).toBeNull();
    expect(peopleOfCamp([old, young], [body('b1', null, 'k1')], 'k1')).toBeNull();
    expect(peopleOfCamp([], bodies, 'k1')).toBeNull();
  });
});

describe('a child is born into and carried in a people', () => {
  const SEED = 1234;
  const DAY = 1440;

  function band(): { world: BodyWorld; bodies: Body[] } {
    const spawn = findSpawn(SEED);
    const world = new BodyWorld(SEED);
    return { world, bodies: spawnBand(SEED, spawn, 0, world) };
  }

  it('a newborn stands in its mother\'s people', () => {
    const { world, bodies } = band();
    const mother = bodies.find((b) => b.sex === 'female' && ageYearsAt(b, 0) > 18 && ageYearsAt(b, 0) < 40)!;
    const father = bodies.find((b) => b.sex === 'male' && ageYearsAt(b, 0) > 18 && ageYearsAt(b, 0) < 50)!;
    const due = BODY.GESTATION_DAYS * DAY;
    const woman: Body = {
      ...mother,
      peopleId: 'p0:band',
      pregnant: { fatherId: father.id, conceivedAt: 0, dueAt: due },
      action: 'idle',
    };
    const born: Body[] = [woman];
    for (let t = due - 10; t <= due + 10; t += 4) stepBodies(world, born, t, 4);
    const child = born.find((b) => b !== woman);
    expect(child).toBeDefined();
    expect(child!.peopleId).toBe('p0:band');
  }, 60_000);

  it('a carried child stands in its carrier\'s people', () => {
    const { world, bodies } = band();
    const mother = bodies.find((b) => b.sex === 'female')!;
    mother.peopleId = 'p300:7-3';
    const child: Body = {
      ...mother,
      id: `${mother.id}.carried`,
      bornAt: -60,
      motherId: mother.id,
      carriedBy: mother.id,
      peopleId: 'p0:band',
      massKg: BODY.MASS_AT_BIRTH_KG,
      heightM: BODY.HEIGHT_AT_BIRTH_M,
      pregnant: null,
      nursingUntil: null,
    };
    bodies.push(child);
    stepBodies(world, bodies, 1, 1);
    expect(child.carriedBy).toBe(mother.id);
    expect(child.peopleId).toBe(mother.peopleId);
  });
});

describe('a people\'s name is a word the world gave it', () => {
  it('is read with the same rule as a place\'s name, and is null until somebody names it', () => {
    const people = splitPeople(foundedPeople(0), '7-3', 'k1', 'k2', 'hunger', 300);
    expect(peopleSignature(people.id)).toBe(`people:${people.id}`);
    expect(peopleWord([], people.id)).toBeNull();
    const a = { lexicon: [say('b1', peopleSignature(people.id), 'Karu', 100)] };
    const b = { lexicon: [say('b2', peopleSignature(people.id), 'Karu', 90)] };
    const c = { lexicon: [say('b3', peopleSignature(people.id), 'Vesh', 50)] };
    // A word held by more minds wins.
    expect(peopleWord([a, b, c], people.id)?.word).toBe('Karu');
    // A tie goes to the older word, then to the smaller one.
    const d = { lexicon: [say('b4', peopleSignature(people.id), 'Tora', 200)] };
    const e = { lexicon: [say('b5', peopleSignature(people.id), 'Tora', 80)] };
    const f = { lexicon: [say('b6', peopleSignature(people.id), 'Tora', 10)] };
    expect(peopleWord([a, d], people.id)?.word).toBe('Karu');
    expect(peopleWord([d, e, f], people.id)?.since).toBe(10);
    // The shared rule is the lexicon's own: no second copy of the formula.
    expect(peopleWord([a, b, c], people.id)).toEqual(wordHeldBy([a, b, c], peopleSignature(people.id)));
    // A word for another people is not this people's name.
    const other = { lexicon: [say('b7', peopleSignature('p9:other'), 'Nemi', 0)] };
    expect(peopleWord([other], people.id)).toBeNull();
  });
});

describe('a people round-trips through a snapshot', () => {
  it('keeps every field and drops a record that names no people', () => {
    const born = foundedPeople(0);
    const splinter = splitPeople(born, '7-3', 'k1', 'k2', 'hunger', 300);
    expect(normalizePeople(JSON.parse(JSON.stringify(splinter)))).toEqual(splinter);
    // A closed people keeps the minute it ended.
    splinter.until = 900;
    expect(normalizePeople(JSON.parse(JSON.stringify(splinter)))).toEqual(splinter);
    // Bad records are dropped, never invented.
    expect(normalizePeople(null)).toBeNull();
    expect(normalizePeople({})).toBeNull();
    expect(normalizePeople({ id: '', since: 0 })).toBeNull();
    expect(normalizePeople({ id: 'p1:x', since: 'no' })).toBeNull();
    // Missing optional fields read as null; an unknown origin is the band's birth.
    const old = normalizePeople({ id: 'p1:band', since: 1, origin: 'mystery' });
    expect(old).toEqual({
      id: 'p1:band', since: 1, until: null, origin: 'born', fromId: null, by: null,
      fromCampId: null, toCampId: null, cause: 'born',
    });
  });

  it('keeps a parting on a wrong, and heals a snapshot written before the cause to hunger', () => {
    const born = foundedPeople(0);
    const schism = splitPeople(born, '7-5', 'k1', 'k1', 'wrong', 400);
    expect(schism.cause).toBe('wrong');
    expect(normalizePeople(JSON.parse(JSON.stringify(schism)))).toEqual(schism);
    // A snapshot written before the cause existed carries none: it was a hunger
    // parting, the first the mechanism had, and nothing is invented.
    expect(normalizePeople({ id: 'p300:7-3', since: 300, origin: 'split' })?.cause).toBe('hunger');
    expect(normalizePeople({ id: 'p300:7-3', since: 300, origin: 'split', cause: 'mystery' })?.cause).toBe('hunger');
    // A people born with the band never takes a parting's cause.
    expect(normalizePeople({ id: 'p0:band', since: 0, origin: 'born', cause: 'wrong' })?.cause).toBe('born');
  });
});
