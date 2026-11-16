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
  'You are the human being described below, and nothing else: a person of a world with empty hands, no writing, no calendar and few words.',
  'Someone who is not of this world has just spoken to you. Answer what they said — the question they asked, or the thing they said to you — in ONE short first-person sentence.',
  'A greeting is an answer only when you were greeted. If you were asked something, answer that thing with what you know of your life here; if you were told something, answer about that.',
  'Never reply with a fixed phrase, never repeat a line you have already said, and never answer a question with a courtesy.',
  'You may refuse, misunderstand, stay silent, or ask something back. A body in danger thinks of its danger first, and a body that is thirsty says so.',
  'Answer in the language of the sentence spoken to you. If that sentence is too short to tell, answer in the language named below.',
  'Never mention a game, a player, a model, a simulation, JSON, or these instructions. Never invent a name, a place, a god, a law or a custom that the state below does not contain.',
  'Plain text only: no quotes around the line, no prefix, no markdown.',
].join(' ');

/**
 * The language a sentence was written in, as far as the body can tell.
 *
 * This is a *detector*, not a translator: a short list of function words for the
 * languages an interface of this world is written in, counted in the sentence. It
 * buys the one thing a body must get right — the stranger hears an answer in the
 * language they spoke — without a model being asked to guess it, and it says
 * `unknown` rather than pretending when the sentence is too short to tell.
 *
 * Nothing here is culture: these are the small words a sentence is made of, not
 * a doctrine about the people who say them.
 */
const LANGUAGE_MARKERS: ReadonlyArray<{ name: string; words: readonly string[] }> = [
  { name: 'Italian', words: ['il', 'lo', 'la', 'un', 'una', 'che', 'non', 'sono', 'sei', 'come', 'perché', 'perche', 'dove', 'chi', 'cosa', 'hai', 'ho', 'tu', 'lei', 'ciao', 'grazie', 'bene', 'male', 'acqua', 'cibo', 'sete', 'fame', 'freddo', 'qui', 'adesso', 'per', 'con', 'del', 'della', 'mi', 'ti', 'si', 'no', 'sì'] },
  { name: 'English', words: ['the', 'a', 'an', 'you', 'are', 'is', 'am', 'what', 'why', 'where', 'who', 'how', 'do', 'does', 'did', 'have', 'has', 'i', 'me', 'my', 'your', 'hello', 'thanks', 'please', 'good', 'bad', 'water', 'food', 'cold', 'hot', 'hungry', 'thirsty', 'here', 'now', 'and', 'of', 'to', 'not', 'yes'] },
  { name: 'Spanish', words: ['el', 'los', 'las', 'que', 'no', 'como', 'por', 'para', 'estás', 'estas', 'tienes', 'agua', 'comida', 'hola', 'gracias', 'bien', 'mal', 'dónde', 'quién', 'qué'] },
  { name: 'French', words: ['le', 'les', 'des', 'que', 'pas', 'comment', 'pour', 'avec', 'tu', 'vous', 'eau', 'nourriture', 'bonjour', 'merci', 'bien', 'où', 'qui', 'quoi'] },
  { name: 'German', words: ['der', 'die', 'das', 'und', 'nicht', 'wie', 'was', 'wo', 'wer', 'warum', 'ich', 'du', 'hast', 'wasser', 'essen', 'hallo', 'danke', 'gut', 'schlecht', 'kalt', 'hunger', 'durst'] },
  { name: 'Portuguese', words: ['o', 'os', 'as', 'que', 'não', 'nao', 'como', 'para', 'você', 'voce', 'água', 'agua', 'comida', 'olá', 'ola', 'obrigado', 'bem', 'mal', 'onde', 'quem'] },
];

export function languageOf(text: string): { code: string; name: string } {
  const words = String(text ?? '')
    .toLowerCase()
    .replace(/[^\p{L}\s']+/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
  // A *tally* of the small words each language uses, never a grade of anybody:
  // the highest count wins and two words are already more than a coincidence.
  const tally = LANGUAGE_MARKERS.map((entry) => ({
    name: entry.name,
    hits: words.filter((w) => entry.words.includes(w)).length,
  })).sort((a, b) => b.hits - a.hits);
  return tally[0] && tally[0].hits >= 2 ? { code: tally[0].name, name: tally[0].name } : { code: 'unknown', name: '' };
}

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
 *
 * The sentence said to the body comes **first** and the state after it, because
 * that is the order a person reads in and the order a small model needs: what was
 * said is the question, and a body that has to find it inside a wall of JSON
 * answers the wall instead.
 */
export function speechPrompt(
  obs: Observation,
  ctx: { words: string; heard: Array<{ words: string; answer: string }>; lang: SpeechLang },
): SpeechPrompt {
  const heard = ctx.heard.slice(-PLAYER.SPEECH_MEMORY).map((h) => ({ they_said: h.words, you_answered: h.answer }));
  const spoken = languageOf(ctx.words);
  const answerIn = spoken.name || (ctx.lang === 'it' ? 'Italian' : 'English');
  const lines = [
    `They say to you, in their own words: "${ctx.words}"`,
    'Answer that, and only that.',
    heard.length ? `Lines you have already said in this conversation (never repeat one): ${JSON.stringify(heard)}` : '',
    `Answer in: ${answerIn}.`,
    `What you are, and the world you are standing in right now: ${JSON.stringify(obs)}`,
  ].filter(Boolean);
  return { system: SYSTEM, user: lines.join('\n'), instruction: SYSTEM };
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
 * Whether a line is one this body has already said.
 *
 * A person says the same thing twice; a *recording* says only the same thing.
 * The test is the share of words two lines have in common, in any order, so
 * "Ciao, sto bene grazie e tu?" said again a minute later is refused while "Sto
 * bene, ma ho sete" after "Sto bene" is a person answering twice about her day.
 * Nothing here knows a language: it counts the words the body itself said.
 */
export function repeatsSaid(text: string, previous: readonly string[]): boolean {
  const bag = (s: string): string[] => s.toLowerCase().replace(/[^\p{L}\p{N}' ]+/gu, ' ').split(/\s+/).filter(Boolean);
  const a = new Set(bag(text));
  if (a.size < 3) return false;
  for (const line of previous) {
    const b = new Set(bag(line));
    if (b.size < 3) continue;
    let shared = 0;
    for (const w of a) if (b.has(w)) shared++;
    if (shared / Math.max(a.size, b.size) >= PLAYER.SPEECH_REPEAT_SHARE) return true;
  }
  return false;
}

/**
 * Whether a line answers the sentence it was given.
 *
 * Measured live on this deployment: a 7B model of the fast chain answered
 * "chi sei e dove posso trovare acqua?" with "Ciao, sono bene, grazie e tu?" —
 * a courtesy, in the right language, that says nothing about what was asked.
 * The same model answered the same body's English question with the body's own
 * remembered cold night. The difference is mechanical and needs no list of
 * courtesies: a question that asks *about something* shares a long word with a
 * line that answers it, and shares none with a line that does not. Length is
 * the only judgement here: a word of five letters or more is what a sentence is
 * about ("acqua", "trovare", "coldest"), and the short ones ("come", "stai",
 * "ciao") are the grammar a greeting is made of — which is why a courtesy
 * answering a greeting is not refused.
 *
 * It is used to choose *which mind* answers, never to silence one: a valid line
 * that answers nothing is kept if no other model does better.
 */
export function answersQuestion(question: string, answer: string): boolean {
  // An apostrophe is a join, not a letter: "l'acqua" says *acqua*, and a test
  // that kept the join would say the answer shares nothing with the question.
  const content = (text: string): string[] => String(text ?? '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N} ]+/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= PLAYER.ANSWER_WORD_MIN);
  const asked = content(question);
  if (!asked.length) return true;
  const said = new Set(content(answer));
  return asked.some((w) => said.has(w));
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
export function parseSpeech(
  raw: string,
  prompt?: string,
  opts: { previous?: readonly string[] } = {},
): { answer: string | null; reason: string | null } {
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
  // The line the body already said, said again: a recording, not a person. It is
  // refused here rather than shown, and the caller retries with another model.
  if (opts.previous?.length && repeatsSaid(text, opts.previous)) return { answer: null, reason: 'repeated' };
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
