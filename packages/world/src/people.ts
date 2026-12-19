/**
 * The people: a group that outlives the place it holds (S6, issue #10/#12).
 *
 * A `Camp` is a place with a lifetime; a `Settlement` is that place measured on
 * the ground. Neither is a group that endures: when a camp moves whole the old
 * place closes and a new one opens, and when a camp splits on hunger two places
 * exist beside each other. The bodies are the only things that persist across
 * those minutes — so "who is a people" has to be read off the bodies and not
 * off the ground under their feet.
 *
 * This module is that record, and it is deliberately thin: a people is born
 * with the band, it is founded by a parting when a part of a place leaves to
 * take another ground (`splitPeople`, called by the server on the minute of a
 * split), and it ends when nobody living stands in it any more. Every body
 * holds the people it stood in (`Body.peopleId`), the way it holds the place it
 * stands on (`Body.campId`); a child is born into its mother's people and a
 * carried child stays with the one who carries it.
 *
 * There is no nation, no tribe, no culture and no people's name in the engine:
 * a people is a set of living bodies that claim a shared origin, a parting has
 * a physical cause the world measured (hunger, or a take that broke the accord
 * the people had laid down), and what the people is called is
 * a word a mind says (`peopleSignature` / `peopleWord`), like any other word in
 * the lexicon. Two peoples clashing is a `Conflict` whose two sides carry the
 * peoples they stood in (`Conflict.peopleA` / `peopleB`) — still only a take,
 * a loss in kcal and the overlap of two claims.
 */
import { type Body } from './body';
import { type Lexeme, type NamedWord, wordHeldBy } from './lexicon';

/** How a people came to exist. */
export type PeopleOrigin = 'born' | 'split';

/**
 * Why a people came to exist, as the world measured it: the band's own birth,
 * a parting when the ground could not feed everybody (`hunger`), or a ground
 * parting from its people when a take broke the accord they had laid down
 * (`wrong`).
 */
export type PeopleCause = 'born' | 'hunger' | 'wrong';

/**
 * A group of living bodies that claim a shared origin, for as long as somebody
 * stands in it.
 *
 * Deliberately no name, no kind, no territory, no law: the name lives in the
 * lexicons of the bodies who say it, and the ground a people holds is read off
 * the camps its bodies are on (`peopleOfCamp`). What the record keeps is when it
 * began and ended, who led the parting it came from, the places given up and
 * taken at that parting, and the cause the world had measured.
 */
export interface People {
  /** What the people is: the minute it began and who led the parting (`peopleId`). */
  id: string;
  /** The simulated minute the people began. */
  since: number;
  /** The minute it ended (nobody living stood in it), or null while it lasts. */
  until: number | null;
  /** Born with the band here, or parted from another people. */
  origin: PeopleOrigin;
  /** The people this one parted from, or null when it was born with the band. */
  fromId: string | null;
  /** The body that led the parting, or null at the band's birth. */
  by: string | null;
  /** The place that was left at the parting, or null at birth. */
  fromCampId: string | null;
  /** The place that was taken at the parting, or null at birth. */
  toCampId: string | null;
  /** The cause the world measured, never a script: birth, hunger, or a broken accord. */
  cause: PeopleCause;
}

/**
 * A people's id is what the people is: the minute it began and who led the
 * parting (`band` at the world's birth).
 *
 * Rounding the minute is the same statement `campId` makes: the clock advances
 * in fractions of a minute and an id is read by people. Two partings led by the
 * same body in the same rounded minute cannot exist — the leader settles on one
 * ground and the errand is spent (`takePlace`).
 */
export function peopleId(since: number, by: string | null): string {
  return `p${Math.round(since)}:${by ?? 'band'}`;
}

/** The people of a band that has lived nothing yet: born with it, held by nobody until bodies join. */
export function foundedPeople(tick: number): People {
  return {
    id: peopleId(tick, null),
    since: tick,
    until: null,
    origin: 'born',
    fromId: null,
    by: null,
    fromCampId: null,
    toCampId: null,
    cause: 'born',
  };
}

/**
 * A people founded by a parting: the bodies that left one ground to take
 * another and the body that led them.
 *
 * The parting is a fact the world has already measured — the place was failing
 * some of its mouths and they set out (`comersTo`), or a take broke the accord
 * the people had laid down and a ground parted from it — and this record only
 * keeps it: who led, which people they came from, the place given up and the
 * place taken, the cause, the minute. Handing the bodies to it is `joinPeople`.
 */
export function splitPeople(
  from: People | null,
  by: string | null,
  fromCampId: string | null,
  toCampId: string | null,
  cause: PeopleCause,
  tick: number,
): People {
  return {
    id: peopleId(tick, by),
    since: tick,
    until: null,
    origin: 'split',
    fromId: from ? from.id : null,
    by,
    fromCampId,
    toCampId,
    cause,
  };
}

/** Every people somebody living still stands in, in the order they were founded. */
export function openPeoples(peoples: readonly People[]): People[] {
  return peoples.filter((people) => people.until === null);
}

/** The people a body's `peopleId` names, or null when the world never had it. */
export function peopleOf(peoples: readonly People[], id: string | null): People | null {
  if (!id) return null;
  for (const people of peoples) if (people.id === id) return people;
  return null;
}

/** The living bodies that stand in a people: the dead do not hold a people open. */
export function holdersOfPeople(people: People | null, bodies: readonly Body[]): Body[] {
  if (!people) return [];
  return bodies.filter((body) => !body.cause && body.peopleId === people.id);
}

/**
 * The people a place is held by: the one most of its living holders stand in,
 * ties to the oldest people and then to the smaller id.
 *
 * Derived from the bodies every time it is asked, never stored on the place: a
 * camp cannot disagree with the people standing on it, and a single body that
 * moved onto another ground changes the answer only if it changes who stands
 * there most. A place nobody living stands on (or whose holders all lack a
 * people in a damaged record) has none.
 */
export function peopleOfCamp(peoples: readonly People[], bodies: readonly Body[], campId: string | null): People | null {
  if (!campId) return null;
  const count = new Map<string, number>();
  for (const body of bodies) {
    if (body.cause || body.campId !== campId || !body.peopleId) continue;
    count.set(body.peopleId, (count.get(body.peopleId) ?? 0) + 1);
  }
  let best: People | null = null;
  let bestCount = 0;
  for (const people of peoples) {
    const holders = count.get(people.id) ?? 0;
    if (holders === 0) continue;
    if (holders > bestCount
      || (holders === bestCount && best !== null && (people.since < best.since
        || (people.since === best.since && people.id < best.id)))) {
      best = people;
      bestCount = holders;
    }
  }
  return bestCount > 0 ? best : null;
}

/**
 * Hand a people to bodies: every living body named stands in it from this minute.
 *
 * The mirror of `rehome`: nobody is moved, only the group they hold changes.
 * The dead keep whatever they had — they are the ground's, not the group's.
 */
export function joinPeople(bodies: readonly Body[], people: People): void {
  for (const body of bodies) {
    if (body.cause) continue;
    body.peopleId = people.id;
  }
}

/** Close a people at `tick` (no-op when unknown or already closed). */
export function closePeople(peoples: readonly People[], id: string, tick: number): void {
  for (const people of peoples) {
    if (people.id === id && people.until === null) people.until = tick;
  }
}

/** The signature a people's word carries in a lexicon (one word per people). */
export function peopleSignature(id: string): string {
  return `people:${id}`;
}

/**
 * The word the world has given a people, read off the lexicons of the minds
 * that say it. The rule is `wordHeldBy` in `lexicon.ts` — the very one a place's
 * name is read with: a word held by more minds wins, ties go to the older word
 * and then to the smaller one. Null while nobody has named the people.
 */
export function peopleWord(hosts: ReadonlyArray<{ lexicon: readonly Lexeme[] }>, peopleId: string): NamedWord | null {
  return wordHeldBy(hosts, peopleSignature(peopleId));
}

/** A people read back from a snapshot: the past is not invented, bad records are dropped. */
export function normalizePeople(raw: unknown): People | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || !r.id) return null;
  if (typeof r.since !== 'number' || !Number.isFinite(r.since)) return null;
  const origin: PeopleOrigin = r.origin === 'split' ? 'split' : 'born';
  // A parting keeps the cause it was saved with; a snapshot written before a
  // cause existed (or with an unknown one) is a hunger parting, the first the
  // mechanism had.
  const cause: PeopleCause = origin === 'split' ? (r.cause === 'wrong' ? 'wrong' : 'hunger') : 'born';
  return {
    id: r.id,
    since: r.since,
    until: typeof r.until === 'number' && Number.isFinite(r.until) ? r.until : null,
    origin,
    fromId: typeof r.fromId === 'string' ? r.fromId : null,
    by: typeof r.by === 'string' ? r.by : null,
    fromCampId: typeof r.fromCampId === 'string' ? r.fromCampId : null,
    toCampId: typeof r.toCampId === 'string' ? r.toCampId : null,
    cause,
  };
}
