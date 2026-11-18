/**
 * A conversation between two bodies.
 *
 * This file is **capability**, not content. Nothing here knows a word, a
 * character, a topic of conversation in the sense a writer means it, or a thing
 * two people might say: it knows only what the body layer already knows — who is
 * standing where, on which terrace, with which stores, how each of them feels
 * toward the other, and what each of them has worked out — and out of that it
 * makes the one thing a conversation physically is: **two bodies that are not
 * failing at anything stay where they are, close to each other, for a while, and
 * turn to face each other.**
 *
 * Three rules this module exists to keep:
 *
 * - **a conversation is a hold, not a verb.** `BodyAction` is the handful of
 *   things a body does to stay alive, and it does not grow a cultural verb. What
 *   a conversation adds to a body is `talk: { with, until }`, and the body layer
 *   spends it where a body does what it does when nothing is wrong (see
 *   `decide`): thirst, cold, sleep and hunger all come first, so a body leaves a
 *   conversation the moment it is needed elsewhere. That is why the mechanism
 *   cannot trap anybody.
 * - **the words are history, the encounter is state.** The transcript lives in
 *   the journal and in the chronicle (`apps/server`), never in a body: a body
 *   keeps the *bond* it made and the minute it last spoke, which is what a
 *   person actually carries.
 * - **nothing is decided here by a model.** Which two people talk, where, for how
 *   long and what it does to them is a pure function of the state; the words are
 *   asked outside the tick, journaled, and never read back by the simulation.
 */

import { TALK } from './params';
import {
  ageYearsAt, energyFraction, facingToward, waterFraction, warmthFraction, type Body,
} from './body';
import { BodyGrid } from './perception';
import { clamp } from './noise';

/** One line of an exchange: who said it and what it was. */
export interface TalkLine {
  /** `a` is the body that opened the exchange, `b` the one that answered. */
  who: 'a' | 'b';
  /** The words, as the interface hears them — or what the body did instead. */
  text: string;
}

/**
 * The fact the two bodies talk *about*, in the body layer's own vocabulary.
 *
 * It is a fact of the world, never a subject: `water` means one of them is low on
 * water, `knowledge` means one holds something the other does not, `kin` means
 * one is the other's mother. What is *said* about it is the model's, and with no
 * model it is the body's own silence.
 */
export type TalkTopic = 'water' | 'food' | 'warmth' | 'rest' | 'pain' | 'kin' | 'knowledge' | 'company';

/**
 * A conversation in force: the two bodies, where they stand, and the words if
 * they have arrived. Only the conversations still holding are in the state (see
 * `apps/server/src/sim.ts`): a finished one is history, and history is the
 * chronicle and the journal, not the snapshot.
 */
export interface Talk {
  /** Deterministic in the pair and the minute it began: no counter, no clock. */
  id: string;
  a: string;
  b: string;
  /** Where it happens: the mean of the two, in tiles. */
  x: number;
  y: number;
  /** Simulated minute it began. */
  startedAt: number;
  /** Simulated minute the hold ends. */
  until: number;
  topic: TalkTopic;
  /**
   * The exchange, in order. Empty while the world is still waiting for the words
   * (`via: 'pending'`), and then either what a mind wrote or what the bodies did
   * instead of speaking.
   */
  lines: TalkLine[];
  via: 'pending' | 'network' | 'fallback';
}

/** A pair that could talk, as the world found it. */
export interface TalkPair {
  a: Body;
  b: Body;
  /** Tiles between them. */
  distance: number;
  topic: TalkTopic;
}

/** Whether this body is speaking with somebody at this minute. */
export function talkingAt(body: Pick<Body, 'talk'>, tick: number): boolean {
  return !!body.talk && body.talk.until > tick;
}

/**
 * Whether a body is *available* for a conversation at all.
 *
 * It has to be alive, old enough to have words, awake, not being carried, and
 * comfortable: the body layer's own thresholds, widened a little, because what
 * this asks is not "can it survive another ten minutes" but "is there anything
 * wrong with it right now". And it has to have been alone with its own thoughts
 * for the cooldown, so a band of twenty is not one continuous chorus.
 */
export function talkable(body: Body, tick: number): boolean {
  if (body.cause) return false;
  if (body.carriedBy) return false;
  if (ageYearsAt(body, tick) < TALK.MIN_AGE_YEARS) return false;
  if (body.action === 'sleep') return false;
  if (talkingAt(body, tick)) return false;
  if (tick - body.talkAt < TALK.COOLDOWN_MINUTES) return false;
  if (waterFraction(body) < TALK.WATER_MIN) return false;
  if (energyFraction(body) < TALK.ENERGY_MIN) return false;
  if (body.distress > TALK.DISTRESS_MAX) return false;
  return true;
}

/**
 * The pair that talks, if there is one.
 *
 * Two bodies that can talk, that stand within `TALK.RANGE_TILES` of each other
 * *on the same terrace* — a conversation across a cliff edge is two people
 * shouting, and the world has no word for that yet — and that are not inside
 * each other. The first such pair in the band's own order is the one: the order
 * is deterministic, the cooldown spreads the turns, and no clock or die is read.
 */
export function talkCandidate(bodies: Body[], tick: number): TalkPair | null {
  const ready = bodies.filter((b) => talkable(b, tick));
  if (ready.length < 2) return null;
  const grid = new BodyGrid<Body>(Math.max(0.5, TALK.RANGE_TILES));
  for (const body of ready) grid.add(body);
  for (const a of ready) {
    const near = grid
      .around(a.x, a.y, TALK.RANGE_TILES)
      .filter((b) => b !== a && b.level === a.level && b.id !== a.id)
      .map((b) => ({ b, d: Math.hypot(b.x - a.x, b.y - a.y) }))
      .filter(({ b, d }) => d <= TALK.RANGE_TILES && d >= 0.1 && b.id > a.id)
      // The nearest, and among equals the band's own order: no chance anywhere.
      .sort((p, q) => (p.d - q.d) || (p.b.id < q.b.id ? -1 : 1));
    if (!near.length) continue;
    const nearest = near[0];
    return { a, b: nearest.b, distance: nearest.d, topic: talkTopic(a, nearest.b) };
  }
  return null;
}

/**
 * What two bodies have between them, read from their own state.
 *
 * The measure is a *deficit* — how far each of them is from what it needs — and
 * a *difference* — one has water and the other does not. Both are things two
 * people standing together speak about, and both are numbers the body layer
 * already keeps. The largest one names the exchange; a pair with nothing failing
 * and nothing to show each other still has one thing between them, and it is
 * that they are standing there (`company`).
 */
export function talkTopic(a: Body, b: Body): TalkTopic {
  /**
   * Each fact of the pair, and how much it is worth as a subject. The number is a
   * *salience* — how far the two are from what they need, or how far apart they
   * are — and never a quantity of anything: nothing in the body layer is being
   * measured a second time here, only compared.
   */
  const facts: Array<{ topic: TalkTopic; salience: number }> = [
    { topic: 'water', salience: shared(1 - waterFraction(a), 1 - waterFraction(b)) },
    { topic: 'food', salience: shared(1 - energyFraction(a), 1 - energyFraction(b)) },
    { topic: 'warmth', salience: shared(1 - warmthFraction(a), 1 - warmthFraction(b)) },
    { topic: 'rest', salience: shared(a.fatigue, b.fatigue) },
    { topic: 'pain', salience: shared(a.injury, b.injury) },
  ];
  let best: { topic: TalkTopic; salience: number } | null = null;
  for (const fact of facts) {
    if (!best || fact.salience > best.salience) best = fact;
  }
  // A deficit worth speaking about: half of what the body layer would call a
  // problem, and the smaller allowance is the *gap* between them, because
  // "you have water and I do not" is already a sentence under a tenth.
  if (best && best.salience >= TALK.TOPIC_SALIENCE) return best.topic;
  if (hasSomethingToShow(a, b) || hasSomethingToShow(b, a)) return 'knowledge';
  if (a.motherId === b.id || b.motherId === a.id) return 'kin';
  return 'company';
}

/** How much two numbers of the same need are worth as a subject of speech. */
function shared(mine: number, theirs: number): number {
  return Math.max(Math.min(mine, theirs), Math.abs(mine - theirs) * 0.5);
}

/**
 * Whether `teacher` holds something `learner` has not worked out.
 *
 * It is the same record `transmit.ts` would show — a rule in use, realised at
 * least once — and it is the reason a conversation is not only words: two bodies
 * standing this close for this long are exactly the pair the transmission
 * mechanism already reads, so an idea can change hands in a conversation without
 * a line of this file knowing what an idea is.
 */
export function hasSomethingToShow(teacher: Body, learner: Body): boolean {
  return teacher.techniques.some((held) => {
    if (held.rule.until != null) return false;
    if (held.rule.adoption.state === 'rejected') return false;
    return !learner.techniques.some((mine) => mine.rule.id === held.rule.id);
  });
}

/**
 * Open a conversation: the hold on both bodies, the facing, and the record.
 *
 * It mutates the two bodies because a hold *is* body state: they stop, turn to
 * each other, and the body layer will keep them there until one of them needs
 * something more than company. The action is the body's own `idle` — a person
 * standing and speaking is a person standing, and the map draws the conversation
 * from the hold, never from a verb invented for it.
 */
export function openTalk(a: Body, b: Body, tick: number, topic: TalkTopic): Talk {
  const until = tick + TALK.MINUTES;
  for (const [body, other] of [[a, b], [b, a]] as Array<[Body, Body]>) {
    body.talk = { with: other.id, until };
    body.talkAt = tick;
    body.action = 'idle';
    body.engaged = true;
    body.actionUntil = until;
    body.goalX = null;
    body.goalY = null;
    body.facing = facingToward(Math.atan2(other.y - body.y, other.x - body.x));
  }
  return {
    id: `talk:${a.id}~${b.id}~${Math.round(tick)}`,
    a: a.id,
    b: b.id,
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    startedAt: tick,
    until,
    topic,
    lines: [],
    via: 'pending',
  };
}

/** The two bodies of a talk, in the order the record names them. */
export function talkSpeakers(talk: Talk, bodies: Body[]): { a: Body | null; b: Body | null } {
  return {
    a: bodies.find((body) => body.id === talk.a) ?? null,
    b: bodies.find((body) => body.id === talk.b) ?? null,
  };
}

/** What has to be cleared on a body when a conversation is over. */
export function releaseTalk(body: Body, talk: Talk): void {
  if (body.talk && (body.talk.with === talk.a || body.talk.with === talk.b) && body.talk.until <= talk.until) {
    body.talk = null;
  }
}

/** The longest a conversation may hold, in simulated minutes: the parameter. */
export function talkMinutes(talk: Talk): number {
  return clamp(talk.until - talk.startedAt, 0, TALK.MINUTES);
}
