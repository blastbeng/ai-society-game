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
import { BODY, COLLECTIVE, ONTOLOGY, WORLD } from './params';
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
 */
export const INTENT_ACTIONS = ['idle', 'wander', 'settle', 'drink', 'forage', 'sleep', 'shelter', 'nurse'] as const;

export interface Intention {
  action: BodyAction;
  /** A place in the world, or null when the action itself finds the place. */
  x: number | null;
  y: number | null;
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
}

export const IntentionSchema = z.object({
  action: z.enum(INTENT_ACTIONS),
  x: z.number().finite().min(-1e7).max(1e7).nullish(),
  y: z.number().finite().min(-1e7).max(1e7).nullish(),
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
export function parseIntention(raw: unknown, ctx: { tick: number; x: number; y: number }): IntentionVerdict {
  const parsed = IntentionSchema.safeParse(raw);
  if (!parsed.success) return { intention: null, reason: 'schema' };
  const v = parsed.data;
  const x = v.x ?? null;
  const y = v.y ?? null;
  if ((x === null) !== (y === null)) return { intention: null, reason: 'half-a-place' };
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
  others: Array<{ id: string; distance: number; posture: string; relation: string; trust: number; fear: number }>;
}

const NONE = 0;

/**
 * Compress what a body is in the middle of into one small object. Everything in
 * it is read from the simulated state: no summary is written by hand, and the
 * same state always produces the same observation.
 */
export function observe(world: BodyWorld, body: Body, tick: number): Observation {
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
  const others: Observation['others'] = body.aware.map((p) => {
    const bond = body.bonds[p.id];
    return {
      id: p.id,
      distance: round(p.distance, 2),
      posture: p.posture,
      relation: p.kin || 'none',
      trust: round(bond ? bond.trust : NONE, 3),
      fear: round(bond ? bond.fear : NONE, 3),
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
  'Choose exactly one action from this closed list: idle, wander, drink, forage, sleep, shelter, nurse.',
  'Reply with one JSON object and nothing else, with exactly these keys:',
  '{"action":"<one of the list>","x":<tile coordinate or null>,"y":<tile coordinate or null>,"minutes":<1-20>,"because":"<a short physical reason>"}',
  'Rules: x and y are the place to walk to, if the action needs one; give both or neither; they are world tile coordinates, near the body you are given.',
  'wander needs a place; idle needs none; drink, forage, shelter and sleep find their own place unless you name one; nurse needs the place of the body to be nursed.',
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
  const base = observe(world, cluster.seed, tick);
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
    'Choose exactly one action from this closed list: idle, wander, drink, forage, sleep, shelter, nurse. The choice binds every member of the group.',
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
 * asked for a rule about one physical outcome of one of the body's own actions,
 * in the vocabulary the interpreter understands, and it may invent the words it
 * wants for what it has thought of — those words are the world's first names,
 * and they are data.
 */
function inventionSystem(): string {
  return [
  'You are the mind of one human body in a simulated world with empty hands. You are trying to work something out about getting food.',
  'State exactly one rule, in a closed vocabulary, that changes what this body obtains from foraging while it holds. A machine applies it literally: it cannot follow anything you do not express.',
  `Facts (numbers) a condition may read: ${FACT_KEYS.join(', ')}.`,
  'A condition is one comparison: {"fact":"<one of the facts>","op":"lt"|"lte"|"gt"|"gte","value":<number>}, or {"all":[<conditions>]} / {"any":[<conditions>]} / {"not":<condition>}.',
  'The only outcome you may change is "forage.kcal": the kilocalories of food the body gets from one foraging trip.',
  `Effects: [{"op":"modifier","outcome":"forage.kcal","factor":<${ONTOLOGY.FACTOR_MIN}-${ONTOLOGY.FACTOR_MAX}>,"minutes":<${ONTOLOGY.MODIFIER_MIN_MINUTES}-${ONTOLOGY.MODIFIER_MAX_MINUTES}>}]. A factor of 1 changes nothing and is refused.`,
  `Cost: [{"target":"${COST_UNITS[OUTCOMES[0]]}","amount":<0-${ONTOLOGY.COST_MAX}>}] — effort the body pays out of its own store when the rule starts. A technique that costs more than it yields will be rejected by measurement.`,
  'Reply with one JSON object and nothing else, with exactly these keys:',
  '{"kind":"<one short word you invent for what kind of thing this is>","label":"<a short name you invent for it>","when":<condition>,"then":<effects>,"cost":<cost>,"because":"<a short physical reason>"}',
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

function round(v: number, digits: number): number {
  const m = 10 ** digits;
  return Math.round(v * m) / m;
}
