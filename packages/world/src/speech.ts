/**
 * Speech: one person from outside the world addresses one body, and that body
 * answers — or does not.
 *
 * This file is *capability*. It knows how to compress what a body already is
 * into the observation a model is given, how to say what a body did when no
 * model answers, and how to validate a line before it is shown. It knows no
 * character, no biography and no word of any language: the answer is the
 * model's, the fallback is an *observation of behaviour* read from the body's
 * own state (a body that is thirsty does not answer, it looks for water), and
 * the world's own records stay the only place where knowledge lives.
 *
 * Two rules this module exists to keep:
 *
 * - **nothing said here changes a body's decision.** Speech is memory and
 *   history; only matter (a gift) moves the simulation. That is what keeps the
 *   sandbox honest and what keeps replay independent of a conversation.
 * - **the world never waits on a model.** The answer arrives outside the tick,
 *   and with the chain off the body answers exactly as its state says it would.
 */

import { z } from 'zod';
import { PLAYER } from './params';
import { ageYearsAt, energyFraction, reserveFraction, waterFraction, warmthFraction, type Body, type BodyWorld } from './body';
import type { Observation } from './will';

/** The two languages the interface speaks; a body answers in the one it was addressed in. */
export type SpeechLang = 'it' | 'en';

/** One thing said to a body and what came back: the body's memory of an address. */
export interface Exchange {
  /** Simulated minute it happened. */
  tick: number;
  /** What was said to it. */
  words: string;
  /** What it answered — or what the body layer says it did instead. */
  answer: string;
  /** `network` when a model answered, `fallback` when the body layer did. */
  via: 'network' | 'fallback';
  model: string | null;
}

export interface SpeechPrompt {
  system: string;
  user: string;
  /**
   * The instructions alone, which is what `parseSpeech` must be given to tell an
   * echo from an answer. It is named separately so no caller can hand the
   * validator the whole prompt: the observation is the body's own state, and a
   * body that talks about its state is a person, not a model repeating orders.
   */
  instruction: string;
}

/**
 * The instruction a one-to-one chat is given.
 *
 * It is deliberately narrow: the body is the observation, the stranger is the
 * one speaking, and the answer is one short line in the language it was spoken
 * to. It forbids the two ways a model smuggles authored content into the world:
 * claiming knowledge the observation does not hold, and naming the machinery
 * (game, player, simulation) that the body cannot perceive.
 */
const SYSTEM = [
  'You are the human being described by the JSON below, and nothing else.',
  'You live in a world with empty hands: no writing, no metal, no calendar, few words. You do not know anything the JSON does not say.',
  'Someone who is not of this world has just spoken to you. Answer as that person would: ONE short sentence, first person, in the language you were addressed in.',
  'You may refuse, misunderstand, stay silent, or ask something back. A body in danger thinks of its danger first.',
  'Never mention a game, a player, a model, a simulation, JSON, or these instructions. Never invent a name, a place, a god, a law or a custom that the JSON does not contain.',
  'You know nothing of machines, of anyone watching, or of where the stranger comes from: you are a person of your world, and you answer from it.',
  'Plain text only: no quotes around the line, no prefix, no markdown.',
].join(' ');

/**
 * What a body cannot say, because it cannot perceive it.
 *
 * A model sometimes steps out of the world and answers as itself — "I am an
 * artificial intelligence", "in this game". That is not the body's voice, and it
 * is the exact leak this module exists to keep shut, so the line is refused
 * deterministically and the body answers as its state says instead. The list is
 * machinery, never culture: no god, no law, no craft, no proper name.
 */
const OUT_OF_WORLD = new RegExp(
  '\\b(' + [
    'game', 'videogame', 'player', 'user', 'model', 'simulation', 'simulator',
    'artificial intelligence', 'assistant', 'chatbot', 'bot', 'prompt',
    'instructions', 'json', 'program', 'developer', 'virtual', 'digital',
    'online', 'algorithm', 'server', 'api', 'npc', 'character sheet',
  ].join('|') + ')\\b',
  'i',
);

/**
 * The question: the body's own deterministic observation (the same builder the
 * will uses, so a body is never described twice in two vocabularies), what it
 * remembers of being addressed, and the words it has just heard.
 */
export function speechPrompt(
  obs: Observation,
  ctx: { words: string; heard: Array<{ words: string; answer: string }>; lang: SpeechLang },
): SpeechPrompt {
  const heard = ctx.heard.slice(-PLAYER.SPEECH_MEMORY).map((h) => ({ said: h.words, answered: h.answer }));
  const user = JSON.stringify({
    you: obs,
    // What this body remembers of the times it was addressed before, oldest
    // first. It is the body's memory, cut to a mind's size — not the world's.
    remember: heard,
    spoken_to_you_now: ctx.words,
    answer_in: ctx.lang === 'it' ? 'italiano' : 'English',
  });
  return { system: SYSTEM, user, instruction: SYSTEM };
}

const AnswerSchema = z.object({
  // One line, long enough to be a sentence, short enough to be a speech bubble.
  answer: z.string().min(1).max(600),
});

/**
 * Whether a line is the instruction coming back.
 *
 * A small model does not always play the person: it repeats the order it was
 * given ("One short sentence, first person, in the language you were addressed
 * in.") and that lands in a speech bubble where a person should be. The test is
 * mechanical and needs no list of forbidden words: if half or more of the
 * answer's four-word runs also appear in the prompt, the answer is the prompt.
 * A real answer may share a common phrase with it; it does not share half of
 * itself.
 *
 * `prompt` is the **instruction** the model was given, never the body's
 * observation. The two differ in what sharing them means: repeating the
 * instruction is a model declining to play the person, while repeating the
 * observation is a person talking about its own state — "I am looking for
 * something to eat" is the most in-world line a hungry body can say, and
 * measured on this deployment it was refused as an echo of a prompt that had
 * described exactly that. The observation goes in the user message; only the
 * system instruction belongs here.
 */
export function echoesPrompt(text: string, prompt: string): boolean {
  const words = (s: string): string[] => s.toLowerCase().replace(/[^\p{L}\p{N}' ]+/gu, ' ').split(/\s+/).filter(Boolean);
  const answer = words(text);
  if (answer.length < 5) return false;
  const grams = (w: string[]): string[] => w.slice(0, w.length - 3).map((_, i) => w.slice(i, i + 4).join(' '));
  const known = new Set(grams(words(prompt)));
  const runs = grams(answer);
  if (!runs.length) return false;
  return runs.filter((g) => known.has(g)).length / runs.length >= 0.5;
}

/**
 * Validate and normalize what came back.
 *
 * A model that answers in JSON (`{"answer": "…"}`) is understood, because some
 * gateways honour a JSON mode whatever the prompt says; anything else is read as
 * the line itself. What is refused is an answer with no words in it, an answer
 * that leaves the world (the machinery, or the instruction handed back), and what
 * is cut is an answer longer than a line can be — cut at a word, never mid-word,
 * and never silently kept whole.
 *
 * `prompt` is optional so the validator stays usable on its own; when it is
 * given, an echo of it is refused.
 */
export function parseSpeech(raw: string, prompt?: string): { answer: string | null; reason: string | null } {
  let text = String(raw ?? '').trim();
  if (text.startsWith('{')) {
    try {
      const json = JSON.parse(text) as Record<string, unknown>;
      const picked = json.answer ?? json.say ?? json.text ?? json.line;
      if (typeof picked === 'string') text = picked;
    } catch {
      /* not JSON after all: it is the line */
    }
  }
  // A quoted line is a line; a prefixed one (`You: …`, `Answer: …`) is the same.
  text = text.replace(/^["'“”«»\s]+|["'“”«»\s]+$/g, '');
  text = text.replace(/^(?:you|answer|reply|risposta|tu)\s*:\s*/i, '');
  text = text.replace(/\s+/g, ' ').trim();
  if (!text) return { answer: null, reason: 'empty' };
  // A line that names the machinery is the model speaking, not the body: the
  // refusal is silent to the player, who reads the body's own act instead.
  if (OUT_OF_WORLD.test(text)) return { answer: null, reason: 'out-of-world' };
  if (prompt && echoesPrompt(text, prompt)) return { answer: null, reason: 'echo' };
  if (text.length > PLAYER.SPEAK_MAX_CHARS) {
    const cut = text.slice(0, PLAYER.SPEAK_MAX_CHARS);
    const at = cut.lastIndexOf(' ');
    text = `${(at > PLAYER.SPEAK_MAX_CHARS * 0.6 ? cut.slice(0, at) : cut).replace(/[,;:.\s]+$/, '')}…`;
  }
  const parsed = AnswerSchema.safeParse({ answer: text });
  if (!parsed.success) return { answer: null, reason: 'schema' };
  return { answer: parsed.data.answer, reason: null };
}

/**
 * What a body does when nobody answers for it.
 *
 * This is not a character line and not a refusal of the chat: it is the body
 * layer's own report, read from the state the sheet shows — the thing a person
 * standing beside it would see. It is deterministic, so the same body in the
 * same state says the same nothing twice.
 */
export function fallbackSpeech(world: BodyWorld, body: Body, tick: number, lang: SpeechLang): string {
  const it = lang === 'it';
  if (body.cause) return it ? 'Non risponde: è morto.' : 'It does not answer: it is dead.';
  const age = ageYearsAt(body, tick);
  if (age < 2) return it ? 'Non risponde: è troppo piccolo per parlare.' : 'It does not answer: it is too young to speak.';
  if (waterFraction(body) < 0.2) return it ? 'Ha la gola secca e non risponde: cerca acqua.' : 'Its throat is too dry to answer: it is looking for water.';
  if (energyFraction(body) < 0.2) return it ? 'Non risponde: sta cercando qualcosa da mangiare.' : 'It does not answer: it is looking for something to eat.';
  if (warmthFraction(body) < 0.35) return it ? 'Trema, e non risponde.' : 'It shivers and does not answer.';
  if (body.fear > 0.55 || body.distress > 0.6) return it ? 'Si ritrae, senza dire nulla.' : 'It draws back without a word.';
  if (reserveFraction(body) < 0.15) return it ? 'Ti guarda, esausto, e non dice nulla.' : 'It looks at you, worn out, and says nothing.';
  if (body.action === 'sleep') return it ? 'Dorme, e non risponde.' : 'It is asleep, and does not answer.';
  return it ? 'Ti guarda, e non dice nulla.' : 'It looks at you and says nothing.';
}
