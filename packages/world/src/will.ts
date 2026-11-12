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
import { BODY, WORLD } from './params';
import { ageYearsAt, energyFraction, fatCapacity, reserveFraction, waterFraction, warmthFraction, type Body, type BodyAction, type BodyWorld, type LocalSense } from './body';
import { daylightFactor, localMinutesAt, sunEphemeris, worldTime } from './clock';
import { latitudeAt } from './terrain';
import { weatherAt, weatherCategory, windCompass } from './weather';

/**
 * The verbs of the body layer. The will chooses among these and among nothing
 * else: an invention that needs a new verb must first be expressible as one of
 * the core operations of the ontology (S2's next unit).
 */
export const INTENT_ACTIONS = ['idle', 'wander', 'drink', 'forage', 'sleep', 'shelter', 'nurse'] as const;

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
  if (x !== null && y !== null) {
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
  const air = weatherAt(world.seed, tick, body.x, body.y, world.tile(Math.round(body.x), Math.round(body.y)).height);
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

function round(v: number, digits: number): number {
  const m = 10 ** digits;
  return Math.round(v * m) / m;
}
