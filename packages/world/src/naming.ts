/**
 * Naming: the sounds a world puts on its people and on its ideas.
 *
 * A name is not a label the engine owns. It is a thing a mind says, and the
 * world only keeps what was said: the parts it is made of, who said them, when,
 * and by which route (a model, or the reflex that speaks when no model answers).
 * Nothing here is a name and nothing here is a language — the file knows how to
 * *ask* for a name (the observation a model is given), how to *validate* one (the
 * gates a claim passes before it becomes a record), how to *fall back* when no
 * model answers, and how a name leaves the mind that made it.
 *
 * Three rules this module exists to keep:
 *
 * - **Rule Zero**: the words are the world's. There is no list of names, no
 *   syllable table for "the Italian names" and no proper name anywhere in the
 *   engine; the phonetics below are the *reflex*, the equivalent fallback the
 *   constitution allows, and every name a model produced is marked as such.
 * - **a name is one person's**: two living people in the same band never carry
 *   the same name, because a name that names everybody names nobody. What a
 *   person is called is therefore a fact about the world that can be *refused*.
 * - **naming is a group act**: the question about an idea is asked of the people
 *   who hold it, and the word is adopted by them at the distance a voice carries.
 *   Two groups that never met may call one thing by two words; that is a
 *   divergence the Codex shows, not a defect.
 */

import { z } from 'zod';
import { NAMING, ONTOLOGY } from './params';
import { cleanWord } from './lexicon';
import { hash4, hashId } from './noise';
import { ruleSignature, type Effect, type Predicate, type Technique } from './ontology';

/** By which route a name entered the world. */
export type NamingVia = 'model' | 'reflex' | 'inherited';

/**
 * A name a body carries.
 *
 * `parts` is what was said, in the order it was said: one word is a name, two
 * are a name and something else, three are a longer name — the world does not
 * decide which of those is a "given name" or a "family name", because that
 * distinction is a custom and customs are the world's to invent.
 */
export interface PersonName {
  parts: string[];
  since: number;
  by: {
    /** The body that named this one, `'self'` for a band that named itself. */
    agent: string;
    via: NamingVia;
  };
}

/** What a name is written as: the parts, in order, one space apart. */
export function nameText(name: PersonName | null): string {
  return name ? name.parts.join(' ') : '';
}

/** How a name is compared: case, spacing and the marks of a script folded out. */
export function nameKey(text: string): string {
  return String(text ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Words that are machinery and can never be a name: the things a model says when
 * it steps out of the world and answers as itself. They are engine words, never
 * culture — no god, no law, no craft, no proper name.
 */
const MACHINERY = new Set([
  'json', 'game', 'player', 'user', 'model', 'ai', 'bot', 'npc', 'name', 'names',
  'part', 'parts', 'null', 'none', 'undefined', 'assistant', 'system', 'prompt',
  'example', 'answer', 'unknown', 'unnamed', 'noname', 'test', 'todo',
]);

/** One part of a name: letters of any script, with an inner hyphen or apostrophe. */
const PART_SHAPE = /^[\p{L}][\p{L}\p{M}]*(?:['’-][\p{L}\p{M}]+)*$/u;

/**
 * Read a name out of what a model said.
 *
 * The outer shapes a model actually produces are all accepted — `{"parts":[…]}`
 * (what it was asked for), `{"name":"…"}` (what it often answers anyway) and the
 * bare line — and everything is then held to the same gate: at least one part, at
 * most `PARTS_MAX`, each part a short sound of letters, no part a machinery word,
 * no two parts the same, and the whole name not already carried by somebody the
 * caller named as `taken`.
 */
export function parseName(raw: unknown, ctx: { taken?: readonly string[] } = {}): { parts: string[] | null; reason: string | null } {
  let parts: unknown[] | null = null;
  if (Array.isArray(raw)) {
    // The reflex hands its own parts back through the same gate: a name the
    // world makes up is held to exactly the standard a model's answer is.
    parts = raw;
  } else if (typeof raw === 'string') {
    parts = raw.split(/\s+/);
  } else if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.parts)) parts = obj.parts;
    else if (typeof obj.name === 'string') parts = obj.name.split(/\s+/);
    else if (typeof obj.word === 'string') parts = obj.word.split(/\s+/);
    else if (typeof obj.label === 'string') parts = obj.label.split(/\s+/);
  }
  if (!parts) return { parts: null, reason: 'schema' };

  const clean: string[] = [];
  for (const part of parts) {
    if (typeof part !== 'string') return { parts: null, reason: 'schema' };
    const text = cleanWord(part).replace(/^[-'’]+|[-'’]+$/g, '');
    if (!text) return { parts: null, reason: 'empty' };
    if (text.length < NAMING.PART_MIN) return { parts: null, reason: 'part-short' };
    if (text.length > NAMING.PART_MAX) return { parts: null, reason: 'part-long' };
    if (!PART_SHAPE.test(text)) return { parts: null, reason: 'part-shape' };
    if (MACHINERY.has(nameKey(text))) return { parts: null, reason: 'machinery' };
    clean.push(text);
  }
  if (clean.length < NAMING.PARTS_MIN) return { parts: null, reason: 'empty' };
  if (clean.length > NAMING.PARTS_MAX) return { parts: null, reason: 'too-many-parts' };
  const key = nameKey(clean.join(' '));
  if (key.length > NAMING.NAME_MAX) return { parts: null, reason: 'name-long' };
  // Two parts that are the same sound are not a name with two words: they are a
  // stutter, and a name must be sayable.
  if (new Set(clean.map(nameKey)).size !== clean.length) return { parts: null, reason: 'repeated-part' };
  if (ctx.taken?.some((t) => nameKey(t) === key)) return { parts: null, reason: 'taken' };
  return { parts: clean, reason: null };
}

/**
 * The reflex that speaks when no model answers: a name made of the band's own
 * sounds.
 *
 * It is a fallback and it says so in its provenance (`via: 'reflex'`). Its
 * phonetics are drawn from the identity of the namer and the named, so the same
 * world falls back to the same name every time — a replay does not need a
 * network to reproduce a name that was never produced by one. Consonants and
 * vowels are *sounds*, not words: no syllable here means anything, and no list of
 * real names exists anywhere in the engine.
 */
export function reflexName(seedText: string, taken: readonly string[] = []): string[] {
  const onset = ['b', 'd', 'g', 'k', 'l', 'm', 'n', 'p', 'r', 's', 't', 'v', 'z', 'sh', 'th', 'kh', 'tr', 'br', 'gl', 'mn'];
  const vowel = ['a', 'e', 'i', 'o', 'u', 'ae', 'ia', 'ou', 'ei', 'ua'];
  const coda = ['', '', '', 'n', 'r', 'l', 's', 'm', 'th', 'k'];
  const seed = hashId(seedText);
  for (let attempt = 0; attempt < 48; attempt++) {
    const syllables = 1 + Math.floor(hash4(seed, attempt, 3, 11) * 2);
    const parts: string[] = [];
    const count = 1 + Math.floor(hash4(seed, attempt, 5, 13) * 2);
    for (let p = 0; p < count; p++) {
      let word = '';
      for (let s = 0; s < syllables; s++) {
        const o = onset[Math.floor(hash4(seed, attempt, p * 7 + s, 17) * onset.length)];
        const v = vowel[Math.floor(hash4(seed, attempt, p * 7 + s, 19) * vowel.length)];
        const c = coda[Math.floor(hash4(seed, attempt, p * 7 + s, 23) * coda.length)];
        word += o + v + c;
      }
      word = word.charAt(0).toUpperCase() + word.slice(1);
      parts.push(word);
    }
    const parsed = parseName(parts, { taken });
    if (parsed.parts) return parsed.parts;
  }
  // Every draw collided with a name in use: the namer falls back to a sound that
  // is at least a name, and the world records it as a reflex like any other.
  return [onset[seed % onset.length].toUpperCase() + vowel[(seed >>> 3) % vowel.length]];
}

/**
 * A part of a name a child may inherit: the first part of the one who names it.
 * Inheritance is a mechanism, not a rule of a culture — a name is made of sounds
 * and a sound can be handed down; whether a band does it is the model's choice.
 */
export function inheritedParts(name: PersonName | null): string[] {
  if (!name || !name.parts.length) return [];
  return [name.parts[0]];
}

/* -------------------------------------------------------------------------- */
/* The questions                                                              */
/* -------------------------------------------------------------------------- */

/** A person, as the naming question describes them: nothing but what is seen. */
export interface PersonToName {
  id: string;
  sex: string;
  ageYears: number;
  /** `child` of this one, `parent` of this one, and how the two stand. */
  kin: Array<{ id: string; relation: 'mother' | 'father' | 'child'; name: string | null }>;
}

/** The state of a band's words, as the naming question shows it. */
export interface BandHabit {
  /** The names already in use, with the age and sex of whoever carries them. */
  names: Array<{ id: string; name: string; sex: string; ageYears: number; shared: string[] }>;
}

const NAME_SYSTEM = [
  'You are the naming habit of a small band of human beings who live in a world with empty hands: no writing, no books, no calendars.',
  'You are not a narrator and you do not describe: you produce the sounds these people will call each other by.',
  'Invent the names yourself. Do NOT use any word of English, Italian or any other language you know, and never a real human name: make new sounds.',
  'A name is one to three short words. Use only letters; a hyphen or an apostrophe may join two sounds inside a word.',
  'The band has one habit: the names must sound like each other, and a person may share a sound with a parent or a child. Two people in the band must never carry the same name.',
  'Reply with one JSON object and nothing else, exactly in this form:',
  '{"names":[{"id":"<the id you were given>","parts":["<sound>","<sound>"]}],"because":"<one short sentence about the habit you chose>"}',
  'Give a name to every person in the list. Never repeat an id, and never reuse a name already in use.',
].join(' ');

/** The question asked for the names of everybody who has none yet. */
export function namingPrompt(ctx: { people: PersonToName[]; habit: BandHabit; lang: 'it' | 'en' }): { system: string; user: string } {
  return {
    system: NAME_SYSTEM,
    user: JSON.stringify({
      people_with_no_name: ctx.people.slice(0, NAMING.QUESTION_PEOPLE).map((p) => ({
        id: p.id,
        sex: p.sex,
        age_years: p.ageYears,
        kin: p.kin.map((k) => ({ id: k.id, relation: k.relation, name: k.name })),
      })),
      names_already_in_use: ctx.habit.names.slice(-NAMING.HABIT_EXAMPLES).map((n) => ({
        id: n.id,
        name: n.name,
        sex: n.sex,
        age_years: n.ageYears,
        shares_a_sound_with: n.shared,
      })),
      // The interface's language buys nothing here: a name has no translation,
      // and asking a model for names "in Italian" is how a band ends up called
      // by the words of a country it has never heard of.
      because_in: ctx.lang === 'it' ? 'italiano' : 'English',
    }),
  };
}

/** Whether a model's answer names every id it was asked about. */
export const NameBatchSchema = z.object({
  names: z.array(z.object({
    id: z.string(),
    parts: z.array(z.string()).min(NAMING.PARTS_MIN).max(NAMING.PARTS_MAX),
  })).min(1),
  because: z.string().max(240).optional(),
});

/** One name out of a batch answer, for one id. */
export function nameFor(answer: unknown, id: string): unknown {
  if (!answer || typeof answer !== 'object') return null;
  const list = (answer as Record<string, unknown>).names;
  if (!Array.isArray(list)) return null;
  const hit = list.find((entry): entry is Record<string, unknown> => !!entry
    && typeof entry === 'object'
    && String((entry as Record<string, unknown>).id) === id);
  return hit ?? null;
}

/**
 * The question asked for a word for one idea.
 *
 * The idea is described in the interpreter's own vocabulary — the facts, the
 * comparison, the effect, the cost — because that *is* what the band worked out:
 * a rule is physical, and a name is only the sound put on it. The words the band
 * already says are shown so the new one fits the band's speech, and the people
 * who hold the idea are shown because naming is a group act: a word that only
 * one hermit uses is not a name yet.
 */
export function conceptNamingPrompt(ctx: {
  idea: {
    /** `ruleSignature`: the identity of the idea, so the model never renames a different one. */
    signature: string;
    kind: string;
    conditions: Array<{ fact: string; op: string; value: number; negated: boolean }>;
    effects: Effect[];
    cost: Array<{ target: string; amount: number }>;
    /** How many bodies hold it, and who says what of the band's words. */
    holders: number;
    held_by: Array<{ id: string; name: string | null; ageYears: number; sex: string; shares_a_sound_with: string[] }>;
  };
  /** The words this band already says for other ideas, most used first. */
  words: Array<{ word: string; kind: string; holders: number }>;
  lang: 'it' | 'en';
}): { system: string; user: string } {
  const system = [
    'You are the naming habit of a small band of human beings who live in a world with empty hands: no writing, no books, no calendars.',
    'These people have worked something out about their world, and now they need the sound they will call it by. You produce that sound.',
    'Invent the word yourself. Do NOT use a real word of English, Italian or any other language you know: make a new sound.',
    'The word must fit the sounds these people already say, and it must be one to three short words. One or two is usual: a thing is named by what it does, or by what it is.',
    'Reply with one JSON object and nothing else, exactly in this form:',
    '{"word":"<the sound>","kind":"<one short sound for what sort of thing it is>","because":"<one short sentence: what in the rule made you choose this sound>"}',
    'The rule you are being asked about is described in the world\'s own physical terms (facts, comparison, effect, cost). Do not explain the rule back: name it.',
  ].join(' ');
  return {
    system,
    user: JSON.stringify({
      the_idea: {
        signature: ctx.idea.signature,
        kind_now: ctx.idea.kind || '',
        applies_when: ctx.idea.conditions.map((c) => `${c.negated ? 'not ' : ''}${c.fact} ${c.op} ${c.value}`),
        does: ctx.idea.effects.map((e) => (e.op === 'modifier'
          ? `${e.outcome} x${e.factor} for ${e.minutes} minutes`
          : `${e.op} ${'target' in e ? e.target : ''} ${'amount' in e ? e.amount : ''}`)),
        costs: ctx.idea.cost.map((c) => `${c.amount} ${c.target}`),
        held_by_how_many: ctx.idea.holders,
        held_by: ctx.idea.held_by,
      },
      words_this_band_already_says: ctx.words,
      because_in: ctx.lang === 'it' ? 'italiano' : 'English',
    }),
  };
}

/**
 * The question for a word for a people nobody in it has named yet (S6).
 *
 * The same habit as a place (`settlementNamingPrompt`): the word is invented by
 * a mind and falls back to the band's reflex sounds, and the people is described
 * only by what the world measures of it — how long it has been together, how
 * many stand in it, how many grounds it holds, whether it parted from another
 * people. No cultural noun reaches the prompt because the engine has none.
 */
export function peopleNamingPrompt(ctx: {
  people: {
    /** `peopleSignature(id)`: the identity of the people, never a label. */
    signature: string;
    x: number;
    y: number;
    togetherMinutes: number;
    holders: number;
    grounds: number;
    partedFrom: { id: string; minutesAgo: number } | null;
    standing: Array<{ id: string; name: string | null; ageYears: number; sex: string }>;
  };
  /** The words these people already say for other things, most used first. */
  words: Array<{ word: string; kind: string; holders: number }>;
  lang: 'it' | 'en';
}): { system: string; user: string } {
  const system = [
    'You are the naming habit of a small band of human beings who live in a world with empty hands: no writing, no books, no calendars.',
    'These people now need the sound they will call themselves by. You produce that sound.',
    'Invent the word yourself. Do NOT use a real word of English, Italian or any other language you know: make a new sound.',
    'The word must fit the sounds these people already say, and it must be one to three short words. One or two is usual.',
    'Reply with one JSON object and nothing else, exactly in this form:',
    '{"word":"<the sound>","kind":"<one short sound for what sort of people it is>","because":"<one short sentence: what in their life made you choose this sound>"}',
    'These people are described only by what the world measures of them (how long they have been together, how many stand in them, which grounds they hold, whether they parted from another people). Do not explain them back: name them.',
  ].join(' ');
  return {
    system,
    user: JSON.stringify({
      the_people: {
        signature: ctx.people.signature,
        at: { x: ctx.people.x, y: ctx.people.y },
        together_for_minutes: ctx.people.togetherMinutes,
        how_many_stand_in_it: ctx.people.holders,
        how_many_grounds_they_hold: ctx.people.grounds,
        parted_from_another_people: ctx.people.partedFrom,
        standing: ctx.people.standing,
      },
      words_this_band_already_says: ctx.words,
      because_in: ctx.lang === 'it' ? 'italiano' : 'English',
    }),
  };
}

/**
 * Validate the word a model invented for an idea.
 *
 * The same gates as a name, minus the uniqueness of persons: two ideas may not
 * share a word *in one mind* (that would be one word for two things), and the
 * caller passes the words this band already says.
 */
export function parseConceptWord(raw: unknown, ctx: { taken?: readonly string[] } = {}): { word: string | null; kind: string; reason: string | null } {
  let word: unknown = raw;
  let kind = '';
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    word = obj.word ?? obj.label ?? obj.name ?? '';
    if (typeof obj.kind === 'string') kind = cleanWord(obj.kind);
  }
  if (typeof word !== 'string') return { word: null, kind: '', reason: 'schema' };
  const text = cleanWord(word).replace(/^[-'’]+|[-'’]+$/g, '');
  if (!text) return { word: null, kind: '', reason: 'empty' };
  if (text.length < NAMING.WORD_MIN) return { word: null, kind: '', reason: 'word-short' };
  if (text.length > Math.min(NAMING.WORD_MAX, ONTOLOGY.LABEL_MAX)) return { word: null, kind: '', reason: 'word-long' };
  const parts = text.split(/\s+/);
  if (parts.length > NAMING.WORD_PARTS_MAX) return { word: null, kind: '', reason: 'too-many-words' };
  if (!parts.every((p) => PART_SHAPE.test(p))) return { word: null, kind: '', reason: 'word-shape' };
  if (MACHINERY.has(nameKey(text))) return { word: null, kind: '', reason: 'machinery' };
  if (ctx.taken?.some((t) => nameKey(t) === nameKey(text))) return { word: null, kind: '', reason: 'taken' };
  if (kind && (!PART_SHAPE.test(kind) || kind.length > NAMING.PART_MAX || MACHINERY.has(nameKey(kind)))) {
    // A kind that is not a sound is not a kind: the word survives, the kind is
    // left empty rather than invented wrongly.
    kind = '';
  }
  return { word: text, kind, reason: null };
}

/* -------------------------------------------------------------------------- */
/* The idea, as the question shows it                                         */
/* -------------------------------------------------------------------------- */

/** The identity of an idea: what two minds must hold to be said to hold one thing. */
export function ideaSignature(technique: Technique): string {
  return ruleSignature(technique.rule);
}

/** The conditions of a rule, flattened for the question. */
export function conditionsOfRule(when: Predicate): Array<{ fact: string; op: string; value: number; negated: boolean }> {
  const out: Array<{ fact: string; op: string; value: number; negated: boolean }> = [];
  const walk = (node: Predicate, negated: boolean): void => {
    if ('all' in node) { for (const p of node.all) walk(p, negated); return; }
    if ('any' in node) { for (const p of node.any) walk(p, negated); return; }
    if ('not' in node) { walk(node.not, !negated); return; }
    out.push({ fact: node.fact, op: node.op, value: node.value, negated });
  };
  walk(when, false);
  return out;
}

/**
 * The question asked for a word for a place the band has taken (S6).
 *
 * A settlement has no name in the engine: the word is the sound some mind says
 * for the ground it lives on, and the world only keeps what was said. The place
 * is shown in physical readings of the ground and of the people standing on it —
 * what grows, what can be walked, fuel, shelter, water, a crossing, the wind —
 * never in a cultural label, so a model cannot name a custom the band has not
 * invented.
 */
export function settlementNamingPrompt(ctx: {
  place: {
    /** `settlementSignature(campId)`: the identity of the place, never a label. */
    signature: string;
    x: number;
    y: number;
    heldMinutes: number;
    holders: number;
    site: {
      fed: number;
      workable: number;
      fuel: number;
      shelter: number;
      picked: number;
      water: boolean;
      ford: boolean;
      windDir: number;
      windSpeed: number;
      samples: number;
    };
    held_by: Array<{ id: string; name: string | null; ageYears: number; sex: string }>;
  };
  /** The words this band already says for other things, most used first. */
  words: Array<{ word: string; kind: string; holders: number }>;
  lang: 'it' | 'en';
}): { system: string; user: string } {
  const system = [
    'You are the naming habit of a small band of human beings who live in a world with empty hands: no writing, no books, no calendars.',
    'These people have taken a place to live on, and now they need the sound they will call it by. You produce that sound.',
    'Invent the word yourself. Do NOT use a real word of English, Italian or any other language you know: make a new sound.',
    'The word must fit the sounds these people already say, and it must be one to three short words. One or two is usual.',
    'Reply with one JSON object and nothing else, exactly in this form:',
    '{"word":"<the sound>","kind":"<one short sound for what sort of place it is>","because":"<one short sentence: what in the ground or the people made you choose this sound>"}',
    'The place is described only in physical readings of the ground and of the people standing on it (what grows, what can be walked, fuel, shelter, water, a crossing, the wind). Do not explain the place back: name it.',
  ].join(' ');
  return {
    system,
    user: JSON.stringify({
      the_place: {
        signature: ctx.place.signature,
        x: ctx.place.x,
        y: ctx.place.y,
        held_for_minutes: ctx.place.heldMinutes,
        held_by_how_many: ctx.place.holders,
        held_by: ctx.place.held_by,
        the_ground_reads: {
          food_standing_share: ctx.place.site.fed,
          walkable_ground_share: ctx.place.site.workable,
          fuel_share: ctx.place.site.fuel,
          shelter_share: ctx.place.site.shelter,
          picked_out_share: ctx.place.site.picked,
          fresh_water_within_reach: ctx.place.site.water,
          shallow_crossing: ctx.place.site.ford,
          wind_from_radians: ctx.place.site.windDir,
          wind_speed: ctx.place.site.windSpeed,
        },
      },
      words_this_band_already_says: ctx.words,
      because_in: ctx.lang === 'it' ? 'italiano' : 'English',
    }),
  };
}
