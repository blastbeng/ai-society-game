/**
 * The will: the input a deliberation is given and the intention it may deliver.
 *
 * This file is *capability*, not content. It knows the closed vocabulary of
 * primitive actions a body can already perform (the reflexes' own verbs), it
 * knows how to compress a body's situation into a small deterministic
 * observation, and it knows how to validate a claim that a model made. It does
 * not know what a person is, what a person wants, or what any word means.
 *
 * Nothing here calls a model: the server asks outside the tick, and what it
 * receives is validated here before it can reach a body.
 */

import { z } from 'zod';
import { POLICY_ACTIONS, POLICY_FEATURES, sampleId, type BatchCuration, type BatchPick, type PolicyRecord } from '@ais/policy';
import { BODY, COLLECTIVE, ONTOLOGY, POLICY, STRUCTURE, WORLD } from './params';
import type { CollectiveCluster } from './collective';
import {
  COST_UNITS, FACT_KEYS, OUTCOMES, interpretClaim, techniqueViews,
  type ClaimContext, type ClaimVerdict,
} from './ontology';
import { ageYearsAt, energyFraction, fatCapacity, reserveFraction, waterFraction, warmthFraction, type Body, type BodyAction, type BodyWorld, type LocalSense } from './body';
import { daylightFactor, localMinutesAt, sunEphemeris, worldTime } from './clock';
import { latitudeAt } from './terrain';
import { weatherCategory, windCompass } from './weather';

/**
 * The verbs of the body layer. The will chooses among these and among nothing
 * else: an invention that needs a new verb must first be expressible as one of
 * the core operations of the ontology (S2's next unit).
 *
 * `share` is the body's oldest social act — matter handed from one store to
 * another — and it was, until session 114, the one act a mind could not ask
 * for: a meal changed hands only when a reflex found somebody failing at the
 * patch somebody was picking. The verb names the *place of the person to be
 * fed*, never the amount and never the virtue: the body walks there, and what
 * leaves its store is what the body layer's own rules allow.
 *
 * `build` is the construction capability (session 124): the body raises matter
 * on the ground it names. The verb is *capability*, empty on its own — a body
 * that holds no rule whose effect is `create` cannot build anything, and the
 * validator refuses the verb with `no-rule` instead of letting a mind ask for
 * something the world has no way to make. What is raised, how heavy and over
 * what footprint is on the record, not on the verb: the verb only says *here*.
 */
export const INTENT_ACTIONS = ['idle', 'wander', 'settle', 'drink', 'forage', 'sleep', 'shelter', 'nurse', 'share', 'build'] as const;

/**
 * The verbs a *group* may be asked about: the same list minus `share`.
 *
 * A group decision is a place the whole group walks to for a need they have in
 * common; a meal handed over is one store giving to one mouth, and a group that
 * agreed to "share" would be a sentence about nothing. The collective prompt
 * says this list, and the validator refuses the missing verb with a reason
 * instead of silently accepting an order nothing acts on.
 */
export const COLLECTIVE_ACTIONS = ['idle', 'wander', 'settle', 'drink', 'forage', 'sleep', 'shelter', 'nurse'] as const;

export interface Intention {
  action: BodyAction;
  /** A place in the world, or null when the action itself finds the place. */
  x: number | null;
  y: number | null;
  /**
   * The person a `share` is for, by the id the observation gave it (S4,
   * session 115). The will used to name only a place, so a mind that saw a
   * hungry body could say *where* it stood and the body layer fed the emptiest
   * mouth there — the choice of whom belonged to a reflex. The observation now
   * reads every visible person's condition, and a mind that names one is obeyed
   * on that person: the body walks to where they actually are and hands the meal
   * to them, not to whoever else happens to be nearer. Absent for every other
   * verb, and absent for a share that names a place instead.
   */
  of?: string;
  /**
   * Whether a `share` should be *gathered* for the person it names instead of
   * handed out of the giver's own store (S4, session 117).
   *
   * A gift used to be one thing only: matter leaving the store the giver happens
   * to carry, which costs the giver its own reserve. A mind may instead ask for a
   * meal to be picked *for* that person: the body walks to a patch, keeps part of
   * the handful in its hands and takes it to them, so what reaches the mouth is
   * fresh matter and the giver's store is not opened. The verb is the same and the
   * choice of whom stays the mind's; only where the meal comes from changes. Absent
   * for every other verb, and absent when the meal is to come out of the store.
   */
  pick?: boolean;
  minutes: number;
  /** The model's own short reason, kept in the journal and in the sheet. Never read by the engine. */
  because: string;
  /** Simulated minute the intention was issued, and the minute it stops binding. */
  issuedAt: number;
  until: number;
  /**
   * How many minds took this decision together (S4), or absent when it was one
   * body's own order. The body layer lets a shared intention choose the place of
   * an action the reflex is taking anyway — that is all an agreement can change
   * in a body that is already failing — and the sheet shows it as such.
   */
  sharedBy?: number;
  /**
   * The need the group had in common, as the body layer names it (`body.water`,
   * `body.energy`, …). It is what the decision is *about*, so that a body which
   * joins it later can say what it joined, and the chronicle can name the need
   * without recomputing anybody's physiology.
   */
  need?: string;
  /**
   * How many hands this order has passed through (S4): 0 for the group that
   * took it, 1 for a body that saw them go, 2 for a body that saw *that* body
   * go. A decision is a place people are walking to, and walking to it is
   * visible; a story told by a fourth hand is not the same decision.
   */
  hops?: number;
  /**
   * The body this order was taken from, when it was not taken by this body. It
   * is provenance, never a rank: the sheet says *carried from*, and nothing in
   * the body layer reads it to decide anything.
   */
  carriedBy?: string;
  /**
   * Whether this body has already been counted as *following* the order it
   * carries (S4, `lead.ts`). A person is one follower, however many steps it
   * walks behind the same order: the flag keeps the standing a headcount of
   * people instead of a tally of steps. Runtime bookkeeping only — nothing here
   * changes what a body decides.
   */
  credited?: boolean;
}

export const IntentionSchema = z.object({
  action: z.enum(INTENT_ACTIONS),
  x: z.number().finite().min(-1e7).max(1e7).nullish(),
  y: z.number().finite().min(-1e7).max(1e7).nullish(),
  // The id of the person a `share` is for (S4, session 115). It is checked
  // against the ids the observation actually carried, so a claim about a person
  // the mind never saw is refused rather than walked at.
  of: z.string().min(1).max(64).nullish(),
  // Whether a `share` is a meal *picked* for the named person rather than matter
  // taken out of the giver's own store (S4, session 117). It means nothing for
  // another verb, so it is kept only where it can act.
  pick: z.boolean().nullish(),
  // A long duration is clamped by `parseIntention`, not refused: the model is
  // asking for "a while", and a while is the parameter's business.
  minutes: z.number().finite().min(1).max(600).optional(),
  because: z.string().max(240).optional(),
});

export interface IntentionVerdict {
  intention: Intention | null;
  /** Why a claim was refused. `null` when it was accepted. */
  reason: string | null;
}

/**
 * Validate what a model said. Structural validation is zod's; semantic
 * validation is the world's: an action the body layer does not have, or a place
 * further than a body can walk in the time an intention lives, is not an
 * intention — it is a sentence about nothing.
 */
export function parseIntention(
  raw: unknown,
  ctx: {
    tick: number;
    x: number;
    y: number;
    group?: boolean;
    visible?: readonly string[];
    /**
     * Whether this body holds a rule that raises matter (`canRaise`). A `build`
     * without one is not a valid intention but a sentence about an ability the
     * body does not have, and it is refused with `no-rule`.
     */
    canRaise?: boolean;
  },
): IntentionVerdict {
  const parsed = IntentionSchema.safeParse(raw);
  if (!parsed.success) return { intention: null, reason: 'schema' };
  const v = parsed.data;
  const x = v.x ?? null;
  const y = v.y ?? null;
  if ((x === null) !== (y === null)) return { intention: null, reason: 'half-a-place' };
  // A group is asked about a place, never about a gift: the verb exists for one
  // body handing matter to one mouth (`COLLECTIVE_ACTIONS`).
  if (ctx.group && !(COLLECTIVE_ACTIONS as readonly string[]).includes(v.action)) {
    return { intention: null, reason: 'not-a-group-act' };
  }
  // `share` names the person to be fed — by their id in the observation, or by
  // the place they stood at. A "share" with neither is a sentence about nobody,
  // and a person the mind never saw cannot be fed by name.
  if (v.action === 'share') {
    const of = v.of ?? null;
    if (of != null) {
      if (ctx.visible && !ctx.visible.includes(of)) return { intention: null, reason: 'unknown-person' };
    } else if (x === null || y === null) {
      return { intention: null, reason: 'no-place' };
    }
    // A meal gathered *for* somebody needs somebody to gather it for: `pick`
    // with only a place names no person whose meal it would be.
    if (v.pick && of == null) return { intention: null, reason: 'no-person' };
  }
  // `build` needs a place — matter is raised somewhere — and a body that holds
  // no raising record has no way to raise anything at all.
  if (v.action === 'build') {
    if (x === null || y === null) return { intention: null, reason: 'no-place' };
    if (!ctx.canRaise) return { intention: null, reason: 'no-rule' };
  }
  // `settle` names a place to live on, and the whole point of it is that the
  // place is further away than a stroll: the radius that keeps an ordinary
  // intention honest does not apply. The body's own errand limit does
  // (`CAMP.FOUNDING_LIMIT_MINUTES`), so the walk still ends.
  if (x !== null && y !== null && v.action !== 'settle') {
    if (Math.hypot(x - ctx.x, y - ctx.y) > BODY.INTENT_MAX_TILES) return { intention: null, reason: 'too-far' };
  }
  // `nurse` without a place is a verb with no object; the body refuses it at
  // pursuit time, but refusing it here saves a journal entry that means nothing.
  const minutes = Math.max(1, Math.min(BODY.INTENT_MINUTES, Math.round(v.minutes ?? BODY.INTENT_MINUTES)));
  return {
    intention: {
      action: v.action as BodyAction,
      x,
      y,
      // The named person belongs to the `share` verb: another action carrying
      // one would be a sentence the body layer ignores, so it is not kept.
      ...(v.action === 'share' && v.of != null ? { of: v.of } : {}),
      ...(v.action === 'share' && v.of != null && v.pick ? { pick: true } : {}),
      minutes,
      because: v.because || '',
      issuedAt: ctx.tick,
      until: ctx.tick + BODY.INTENT_MINUTES,
    },
    reason: null,
  };
}

/** The compact, deterministic observation a deliberation is given. */
export interface Observation {
  clock: { day: number; hour: number; minute: number; season: string; daylight: number };
  air: { category: string; temperatureC: number; precipitation: number; humidity: number; windMps: number; windFrom: string };
  body: {
    id: string;
    ageYears: number;
    sex: string;
    heightM: number;
    water: number;
    energy: number;
    reserve: number;
    fat: number;
    warmth: number;
    coreC: number;
    fatigue: number;
    injury: number;
    health: number;
    distress: number;
    fear: number;
    action: string;
    pregnantDays: number | null;
    nursing: boolean;
    carrying: string | null;
    homeDistance: number;
  };
  ground: { biome: string; heightM: number; toWater: number | null; food: number; shelter: number; walkable: boolean };
  others: Array<{
    id: string;
    distance: number;
    posture: string;
    relation: string;
    trust: number;
    fear: number;
    /**
     * What the eyes can tell of that person's body (S4, session 115): the same
     * physical stores the body layer reads, 0..1, plus `failing` — the world's
     * own reading of a food store under `BODY.SHARE_RECEIVER_BELOW`. It is
     * `null` for somebody only *heard* (a cry carries, a body does not), because
     * the observation must not tell a mind more than the body perceived.
     */
    condition: {
      energy: number;
      water: number;
      warmth: number;
      health: number;
      injury: number;
      failing: boolean;
    } | null;
  }>;
}

const NONE = 0;

/**
 * Compress what a body is in the middle of into one small object. Everything in
 * it is read from the simulated state: no summary is written by hand, and the
 * same state always produces the same observation.
 */
export function observe(world: BodyWorld, body: Body, tick: number, band?: readonly Body[]): Observation {
  const clock = worldTime(tick);
  // The same air the body layer feels, perturbations included: a deliberation
  // that described a sky nobody is under would be a second world.
  const air = world.airAt(tick, body.x, body.y);
  const here: LocalSense = world.local(Math.round(body.x), Math.round(body.y));
  const tax = world.tile(Math.round(body.x), Math.round(body.y));
  const path = world.waterPath(body.x, body.y);
  const sun = sunEphemeris(localMinutesAt(tick, body.x), latitudeAt(body.y));
  const daylight = daylightFactor(sun.altitude);
  // What the body had in mind at its last look. Perception is state; asking the
  // eyes again here would be a second, different world for the same minute.
  //
  // The band is handed in so that the condition of each perceived person can be
  // read from the same body the world steps — a mind told that somebody is
  // failing must be told it from their actual store, never from a second
  // computation. A person only heard stays `null`: a cry carries, a body does not.
  const byId = band && band.length ? new Map(band.map((b) => [b.id, b] as const)) : null;
  const others: Observation['others'] = body.aware.map((p) => {
    const bond = body.bonds[p.id];
    const other = byId?.get(p.id);
    return {
      id: p.id,
      distance: round(p.distance, 2),
      posture: p.posture,
      relation: p.kin || 'none',
      trust: round(bond ? bond.trust : NONE, 3),
      fear: round(bond ? bond.fear : NONE, 3),
      condition: !p.heard && other && !other.cause
        ? {
            energy: round(energyFraction(other), 3),
            water: round(waterFraction(other), 3),
            warmth: round(warmthFraction(other), 3),
            health: round(other.health, 3),
            injury: round(other.injury, 3),
            // The body layer's own floor, read here as perception: a person
            // under it is failing, and the world will accept a gift for them.
            failing: energyFraction(other) < BODY.SHARE_RECEIVER_BELOW,
          }
        : null,
    };
  });
  return {
    clock: {
      day: clock.dayOfYear,
      hour: clock.hour,
      minute: clock.minute,
      season: clock.season,
      daylight: round(daylight, 3),
    },
    air: {
      category: weatherCategory(air),
      temperatureC: round(air.temperature, 1),
      precipitation: round(air.precipitation, 2),
      humidity: round(air.humidity, 3),
      windMps: round(air.windSpeed, 1),
      windFrom: windCompass(air.windDir),
    },
    body: {
      id: body.id,
      ageYears: round(ageYearsAt(body, tick), 1),
      sex: body.sex,
      heightM: round(body.heightM, 2),
      water: round(waterFraction(body), 3),
      energy: round(energyFraction(body), 3),
      reserve: round(reserveFraction(body), 3),
      fat: round(body.fatKcal / Math.max(1, fatCapacity(body)), 3),
      warmth: round(warmthFraction(body), 3),
      coreC: round(body.coreC, 2),
      fatigue: round(body.fatigue, 3),
      injury: round(body.injury, 3),
      health: round(body.health, 3),
      distress: round(body.distress, 3),
      fear: round(body.fear, 3),
      action: body.action,
      pregnantDays: body.pregnant ? Math.max(0, Math.round(body.pregnant.conceivedAt + BODY.GESTATION_DAYS * WORLD.MINUTES_PER_DAY - tick) / WORLD.MINUTES_PER_DAY) : null,
      nursing: body.nursingUntil != null && body.nursingUntil > tick,
      carrying: body.carriedBy,
      homeDistance: round(Math.hypot(body.x - body.homeX, body.y - body.homeY), 2),
    },
    ground: {
      biome: tax.biome,
      heightM: round(tax.height, 1),
      toWater: path ? path.length : null,
      food: round(here.food, 3),
      shelter: round(here.shelter, 3),
      walkable: here.walkable,
    },
    others: others.slice(0, BODY.ATTENTION_MAX),
  };
}

const SYSTEM = [
  'You are the will of one human body in a simulated world. You are not a narrator and you do not speak to anyone.',
  'The body\'s reflexes already handle thirst, cold, a crying child and sleep debt: you choose what it does with a body that is not failing.',
  // The list is the code's own: a verb added to `INTENT_ACTIONS` appears in the
  // prompt without a second place to keep in step, and a verb the validator
  // refuses is never asked for.
  `Choose exactly one action from this closed list: ${INTENT_ACTIONS.join(', ')}.`,
  'Reply with one JSON object and nothing else, with exactly these keys:',
  '{"action":"<one of the list>","x":<tile coordinate or null>,"y":<tile coordinate or null>,"of":"<a person id or null>","minutes":<1-20>,"because":"<a short physical reason>"}',
  'Rules: x and y are the place to walk to, if the action needs one; give both or neither; they are world tile coordinates, near the body you are given.',
  'wander needs a place; idle needs none; drink, forage, shelter and sleep find their own place unless you name one; nurse needs the place of the body to be nursed.',
  'build needs a place, and it works only if this body holds a record whose effect raises matter: the body walks there and lifts the earth into a heap, which takes hours of its own labour and gives it a lee from the wind. Asking to build without such a record is refused.',
  'others[] is what your eyes tell you of the people around you. `condition` is the physical state of a person you can see (0..1 stores: energy is the food in the body, water, warmth, health, injury) and `failing` is true when their food store is under the floor where the world calls a body failing. A person you only heard has no condition.',
  'share feeds one person. Name that person by their id in `of`, or name the place they stand at in x and y; a person you named is the one fed, never another nearer mouth. Set \"pick\": true to have a meal gathered for that person out of the ground instead of taken out of your own store: the body picks, keeps part of the handful in its hands and carries it to them. The world refuses a gift from a body that is itself going under, and gives nothing to a body that is not failing.',
  'Use only what the observation says. Do not invent food, water, people or places. Survival of the body is the first consideration, its comfort the last.',
].join('\n');

/** The two messages a deliberation is given: instructions and the observation. */
export function willPrompt(obs: Observation): { system: string; user: string } {
  return { system: SYSTEM, user: JSON.stringify(obs) };
}

/* -------------------------------------------------------------------------- */
/* The question asked of a group (S4)                                          */
/* -------------------------------------------------------------------------- */

/**
 * A group of bodies with the same need failing, as one question.
 *
 * The observation is the seed member's own — the same fields, from the same
 * builder, because a group is made of bodies and not of a second vocabulary —
 * plus the group: what it has in common, how many minds are in it, how far apart
 * they stand, and what each of the first few is doing. The members past
 * `QUESTION_MEMBERS` are not described: that is the budget of one request, and
 * the observation says how many were left out, so the answer never pretends to
 * be about a group smaller than the one it binds.
 */
export interface CollectiveObservation extends Observation {
  group: {
    size: number;
    /** The need in common, in the body layer's own name for it (`body.water`, …). */
    need: string;
    depth: number;
    spreadTiles: number;
    x: number;
    y: number;
    omitted: number;
    members: Array<{
      id: string;
      ageYears: number;
      action: string;
      water: number;
      energy: number;
      warmth: number;
      coreC: number;
      fatigue: number;
      injury: number;
      distress: number;
      carrying: string | null;
      nursing: boolean;
    }>;
  };
}

export function observeCollective(world: BodyWorld, cluster: CollectiveCluster, tick: number): CollectiveObservation {
  // The band is the group itself: a group question describes its members'
  // condition already, and the seed body's `others` reads the same bodies so the
  // two views of one person cannot disagree.
  const base = observe(world, cluster.seed, tick, cluster.members);
  const members = cluster.members.slice(0, COLLECTIVE.QUESTION_MEMBERS).map((body) => ({
    id: body.id,
    ageYears: round(ageYearsAt(body, tick), 1),
    action: body.action,
    water: round(waterFraction(body), 3),
    energy: round(energyFraction(body), 3),
    warmth: round(warmthFraction(body), 3),
    coreC: round(body.coreC, 2),
    fatigue: round(body.fatigue, 3),
    injury: round(body.injury, 3),
    distress: round(body.distress, 3),
    carrying: body.carriedBy,
    nursing: body.nursingUntil != null && body.nursingUntil > tick,
  }));
  return {
    ...base,
    group: {
      size: cluster.members.length,
      need: cluster.need.fact,
      depth: round(cluster.need.depth, 2),
      spreadTiles: round(cluster.spreadTiles, 2),
      x: round(cluster.x, 2),
      y: round(cluster.y, 2),
      omitted: Math.max(0, cluster.members.length - members.length),
      members,
    },
  };
}

function collectiveSystem(): string {
  return [
    'You are the will of a group of human bodies standing together in a simulated world. You are not a narrator and you do not speak to anyone.',
    'Every member of the group has the same need failing (the group block says which one, and how far past its threshold it is). Their reflexes already handle a failing need on their own; you choose what the group does about it together.',
    // The list is the same array the validator reads (`COLLECTIVE_ACTIONS`):
    // a prompt that names a verb the validator refuses, or hides one it accepts,
    // is a second world. `share` is absent because a gift is one store to one
    // mouth, never a place a group walks to.
    `Choose exactly one action from this closed list: ${COLLECTIVE_ACTIONS.join(', ')}. The choice binds every member of the group.`,
    'Reply with one JSON object and nothing else, with exactly these keys:',
    '{"action":"<one of the list>","x":<tile coordinate or null>,"y":<tile coordinate or null>,"minutes":<1-20>,"because":"<a short physical reason>"}',
    'Rules: x and y are the place to walk to, if the action needs one; give both or neither; they are world tile coordinates, near the group. A place you name is where the whole group goes, so name a place the group can actually reach from where it stands.',
    'Use only what the observation says. Do not invent food, water, people or places. Survival is the first consideration, comfort the last.',
  ].join('\n');
}

export function collectivePrompt(obs: CollectiveObservation): { system: string; user: string } {
  return { system: collectiveSystem(), user: JSON.stringify(obs) };
}

/* -------------------------------------------------------------------------- */
/* The invention question                                                      */
/* -------------------------------------------------------------------------- */

/**
 * A deliberation may also be *about* an idea. The question is asked outside the
 * tick, like the will, and the answer is a claim — never a change to the world:
 * `interpretClaim` validates it against the closed vocabulary, and only then is
 * it a record with provenance, a trial and (later) a verdict.
 *
 * Nothing in this prompt names a culture, a tool or a custom. The model is
 * asked for a rule about one physical consequence of one of the body's own acts
 * — a way of getting more from foraging, or a mass of earth raised as a lee —
 * in the vocabulary the interpreter understands, and it may invent the words it
 * wants for what it has thought of: those words are the world's first names, and
 * they are data.
 */
function inventionSystem(): string {
  return [
  'You are the mind of one human body in a simulated world with empty hands.',
  'State exactly one rule, in a closed vocabulary, that changes what this body does while it holds it. A machine applies it literally: it cannot follow anything you do not express.',
  `Facts (numbers) a condition may read: ${FACT_KEYS.join(', ')}.`,
  'A condition is one comparison: {"fact":"<one of the facts>","op":"lt"|"lte"|"gt"|"gte","value":<number>}, or {"all":[<conditions>]} / {"any":[<conditions>]} / {"not":<condition>}.',
  'Choose exactly one effect, of two kinds:',
  `  - change what foraging yields: {"op":"modifier","outcome":"forage.kcal","factor":<${ONTOLOGY.FACTOR_MIN}-${ONTOLOGY.FACTOR_MAX}>,"minutes":<${ONTOLOGY.MODIFIER_MIN_MINUTES}-${ONTOLOGY.MODIFIER_MAX_MINUTES}>}. This is the kilocalories of food the body gets from one foraging trip; a factor of 1 changes nothing and is refused.`,
  `  - raise a mass of earth on the ground where the body stands: {"op":"create","record":"structure","matterKg":<${STRUCTURE.MATTER_MIN_KG}-${STRUCTURE.MATTER_MAX_KG}>,"spanTiles":<${STRUCTURE.SPAN_MIN_TILES}-${STRUCTURE.SPAN_MAX_TILES}>}. This is a heap of earth lifted from the ground around it; it breaks the wind and shelters whoever stands in its lee. The world decides how high it stands, how wide it spreads and how far its lee reaches from its own substance — you choose only how much matter to raise and over how wide a footprint.`,
  'A fed body forages better with a better way of foraging. A body that is cold and in the wind, with no lee to stand in, may work out that raising a heap of earth is worth a day of its hands.',
  `Cost (only for a modifier): [{"target":"${COST_UNITS[OUTCOMES[0]]}","amount":<0-${ONTOLOGY.COST_MAX}>}] — effort the body pays out of its own store when the rule starts. A heap is paid for in the days of labour it takes, not out of this store, so a create rule's cost is []. A technique that costs more than it yields will be rejected by measurement.`,
  'Reply with one JSON object and nothing else, with exactly these keys:',
  '{"kind":"<one short word you invent for what kind of thing this is>","label":"<a short name you invent for it>","when":<condition>,"then":[<the one effect>],"cost":<cost>,"because":"<a short physical reason>"}',
    'Use only what the observation says: do not invent food, water, people or places. The rule must be something this body could act on today.',
  ].join('\n');
}

/** The observation plus what this body has already measured and already holds. */
export interface InventionObservation extends Observation {
  knowledge: {
    /** How many realisations of the outcome this body has measured, and their mean. */
    samples: number;
    meanKcal: number | null;
    /** What it has already worked out, so it does not propose the same thing twice. */
    holds: ReturnType<typeof techniqueViews>;
  };
}

export function observeForInvention(world: BodyWorld, body: Body, tick: number): InventionObservation {
  const baseline = body.baselines['forage.kcal'];
  return {
    ...observe(world, body, tick),
    knowledge: {
      samples: baseline?.n ?? 0,
      meanKcal: baseline ? round(baseline.mean, 1) : null,
      holds: techniqueViews(body),
    },
  };
}

export function inventionPrompt(obs: InventionObservation): { system: string; user: string } {
  return { system: inventionSystem(), user: JSON.stringify(obs) };
}

/** The outer shape of a claim. Semantics belong to the interpreter, not to zod. */
export const ConceptClaimSchema = z.object({
  kind: z.string().max(ONTOLOGY.LABEL_MAX).optional(),
  label: z.string().max(ONTOLOGY.LABEL_MAX).optional(),
  props: z.record(z.union([z.number(), z.string().max(ONTOLOGY.PROP_VALUE_MAX), z.boolean()])).optional(),
  when: z.unknown(),
  then: z.array(z.unknown()).min(1).max(ONTOLOGY.CLAIM_EFFECTS_MAX),
  cost: z.array(z.unknown()).max(ONTOLOGY.CLAIM_COSTS_MAX).optional(),
  parents: z.array(z.string().max(ONTOLOGY.CLAIM_PARENT_ID_MAX)).max(ONTOLOGY.CLAIM_PARENTS_MAX).optional(),
  because: z.string().max(240).optional(),
});

/**
 * Validate a claim a model made. Two gates, in this order: the outer shape is
 * zod's, and everything that makes the rule *executable* — a fact that exists, a
 * factor inside its bounds, a cost in the unit of its own outcome — is the
 * interpreter's, so a model answer and a hypothesis drawn from experience are
 * held to exactly the same standard.
 */
export function parseConceptClaim(raw: unknown, ctx: ClaimContext): ClaimVerdict {
  const parsed = ConceptClaimSchema.safeParse(raw);
  if (!parsed.success) return { technique: null, lexeme: null, reason: 'schema' };
  const verdict = interpretClaim(parsed.data, ctx);
  return verdict;
}

/* -------------------------------------------------------------------------- */
/* The question about what the mind learns from (S5)                           */
/* -------------------------------------------------------------------------- */

/**
 * The experiences one question shows a chooser, and the world's own choice beside
 * them.
 *
 * Every field is a measured quantity of the closed core: what an act gave, how far
 * that is from what the mind's acts give on average, how many times the experience
 * has already been read, and the situation it happened in as the named numbers the
 * network itself reads (`POLICY_FEATURES`). Nothing here is a story about a life,
 * and nothing is a goal: the gain a chooser is shown is the gain the body's own
 * stores measured, and a chooser can only decide which of these lives the next step
 * reads and how much weight it carries.
 *
 * The reflex choice is included as the yardstick, in the same shape the answer must
 * have: a model that agrees with it costs a step nothing, and a model that disagrees
 * says why. That is also what makes the measurement honest — an answer is compared
 * against what the world would have chosen with no model at all.
 */
export interface CurationObservation {
  /** The simulated minute the choice is being made for. */
  minute: number;
  mind: {
    /** Training steps this mind has taken. */
    steps: number;
    /** What its acts give on average — the reference every gain is measured against. */
    baseline: number;
    /** Mean advantage of the last batch it read. */
    advantage: number;
    /** Experiences it holds. */
    pool: number;
    /** The minute of the last step. */
    trainedAt: number;
    /** Share of the pool it has read at least once. */
    coverage: number;
  };
  /** How many experiences the next step reads. */
  batch: number;
  bounds: { creditMin: number; creditMax: number };
  candidates: Array<{
    id: string;
    /** The minute it happened, to the minute: a life's date, not its physics. */
    minute: number;
    act: string;
    gain: number;
    advantage: number;
    /** Times a step has already read it. */
    read: number;
    /**
     * The body's situation at that act, in the network's own features and in their
     * own order (`POLICY_FEATURES`), each as an integer 0..99.
     *
     * It is a string of numbers and not an object of names because the question is
     * paid for in tokens and read by small models: with the names written out, a
     * question about 96 lives was 54 000 characters, and every model of the chain
     * either timed out on it or refused it (measured against the live gateway,
     * 2026-11-26: openrouter timeout at 18 s, groq HTTP 400, gemini 429, synthetic
     * timeout at 26 s — no answer in 91 s). The legend is stated once, in the
     * system prompt.
     */
    situation: string;
  }>;
  /** How many experiences were left out of the question, and why: a context budget. */
  omitted: number;
  reflex: Array<{ id: string; credit: number }>;
}

/** The outer shape of an answer about a batch. Semantics — which ids exist — are the caller's. */
export const CurationSchema = z.object({
  picks: z.array(z.object({
    id: z.string().max(96),
    credit: z.number().finite(),
    why: z.string().max(160).optional(),
  })).min(1).max(2 * POLICY.BATCH),
  because: z.string().max(240).optional(),
});

export interface CurationVerdict {
  curation: BatchCuration | null;
  /** Why an answer was refused. `null` when it was accepted. */
  reason: string | null;
}

/**
 * Validate what a chooser said about a batch. The shape is zod's; the semantics are
 * the world's: an id that is not in the pool names a life nobody lived, an emphasis
 * outside the bounds is a step the weights cannot survive, and more picks than a
 * step reads are cut, not queued.
 *
 * An answer that survives is a `BatchCuration` with the chooser's name in it and
 * `readAt: null`: one step will read it and mark it read, so the same choice is
 * never the batch of two hours.
 */
export function parseCuration(
  raw: unknown,
  ctx: { tick: number; by: string; ids: Set<string>; batch: number; creditMin: number; creditMax: number },
): CurationVerdict {
  const parsed = CurationSchema.safeParse(raw);
  if (!parsed.success) return { curation: null, reason: 'schema' };
  const seen = new Set<string>();
  const picks: BatchPick[] = [];
  for (const pick of parsed.data.picks) {
    if (!ctx.ids.has(pick.id) || seen.has(pick.id)) continue;
    seen.add(pick.id);
    picks.push({
      id: pick.id,
      credit: Math.min(ctx.creditMax, Math.max(ctx.creditMin, pick.credit)),
      ...(pick.why ? { why: pick.why } : {}),
    });
    if (picks.length >= ctx.batch) break;
  }
  if (!picks.length) return { curation: null, reason: 'no-known-experience' };
  return {
    curation: {
      tick: ctx.tick,
      by: ctx.by,
      picks,
      because: parsed.data.because ?? '',
      readAt: null,
    },
    reason: null,
  };
}

/**
 * The question asked of the chain: what should this mind learn from next.
 *
 * It is asked outside the tick, on a cadence, and it never computes anything: what
 * comes back is a list of ids and numbers, validated above, and the gradient is
 * still the world's own. With the chain off this question is not asked at all and
 * the world's own label is the batch (see `labelWorldBatch`).
 */
export function curationSystem(): string {
  return [
    'You choose what one shared mind learns from next. You are not a narrator, you do not speak to anyone, and you do not compute anything: a machine takes the gradient, and your whole answer is which experiences it reads and how much each of them counts.',
    'The candidates are lives already lived: each one is a body, a minute, an act it took, and the gain its own body measured (positive for what its stores gained, negative for what they spent). The gain is not yours to invent, change or weigh against anything else — you may only decide whether a step should read it.',
    'The situation of a candidate is the body\'s physical state at that act, in the same numbers the mind reads, written as two digits per feature in this order (00 = none of it, 99 = all of it):',
    POLICY_FEATURES.join(' '),
    'Read it to judge whether an experience is like the ones already read or unlike them.',
    'Read means twice: `read` says how many steps have already learned from an experience. Reading the same life again teaches nothing new.',
    'Reply with one JSON object and nothing else, with exactly these keys:',
    `{"picks":[{"id":"<candidate id>","credit":<${POLICY.CREDIT_MIN}-${POLICY.CREDIT_MAX}>,"why":"<one short physical reason>"}],"because":"<one short reason for the batch as a whole>"}`,
    `Rules: at most ${POLICY.BATCH} picks; only ids from the candidates, each at most once; credit is how much that experience counts in the step, between ${POLICY.CREDIT_MIN} and ${POLICY.CREDIT_MAX}.`,
    'The reflex block is the world\'s own preference among the candidates you see: the lives it would read first with no one asking. You may agree with it, change part of it, or choose others entirely. Prefer what differs from what has been read, what the mind has measured least, and what its acts gave furthest from what they usually give.',
  ].join('\n');
}

export function curationPrompt(obs: CurationObservation): { system: string; user: string } {
  return { system: curationSystem(), user: JSON.stringify(obs) };
}

/**
 * The observation a chooser is given: the newest `POLICY.CURATE_CANDIDATES`
 * experiences of the pool, the mind's own statistics, and the reflex labeling of the
 * same pool beside them. Deterministic — the same pool at the same minute always
 * asks the same question, which is what lets a journal be replayed.
 */
export function curationObservation(rec: PolicyRecord, tick: number, reflex: BatchCuration): CurationObservation {
  const newest = rec.pool.slice(-POLICY.CURATE_CANDIDATES);
  /**
   * The world's own choice, cut to what the question is about.
   *
   * `reflex` labels the whole pool, so most of its picks name lives the chooser
   * cannot pick — not candidates — and the prompt had to tell it not to answer
   * with them. Measured against the live gateway (2026-11-26) the block was a
   * thousand characters of ids outside the question, on a question that must fit
   * in one attempt. Among the candidates shown, the reflex preference is a real
   * yardstick and costs nothing.
   */
  const shown = new Set(newest.map(sampleId));
  return {
    minute: tick,
    mind: {
      steps: rec.steps,
      baseline: round(rec.baseline, 4),
      advantage: round(rec.advantage, 4),
      pool: rec.pool.length,
      trainedAt: rec.trainedAt,
      coverage: round(rec.pool.length ? rec.pool.filter((s) => (s.used ?? 0) > 0).length / rec.pool.length : 0, 3),
    },
    batch: POLICY.BATCH,
    bounds: { creditMin: POLICY.CREDIT_MIN, creditMax: POLICY.CREDIT_MAX },
    candidates: newest.map((s) => ({
      id: sampleId(s),
      minute: Math.round(s.tick),
      act: POLICY_ACTIONS[s.action],
      gain: round(s.gain, 3),
      advantage: round(s.gain - rec.baseline, 3),
      read: s.used ?? 0,
      // Each feature as two digits, in the network's own order: the string is the
      // situation the mind reads, compressed to what a small model can pay for.
      situation: s.features.map((v) => String(Math.max(0, Math.min(99, Math.round(v * 99)))).padStart(2, '0')).join(''),
    })),
    omitted: Math.max(0, rec.pool.length - newest.length),
    reflex: reflex.picks.filter((p) => shown.has(p.id)).map((p) => ({ id: p.id, credit: round(p.credit, 3) })),
  };
}

function round(v: number, digits: number): number {
  const m = 10 ** digits;
  return Math.round(v * m) / m;
}
