/**
 * The lexicon: the words a world invents for the ideas it holds.
 *
 * This module is *capability*, not content. It contains no word, no syllable, no
 * alphabet and no rule about what anything may be called: a word arrives from a
 * mind (a model's claim, or a record written before names had a life of their
 * own), and what happens to it afterwards is exactly what happens to any other
 * thing a body knows — it is shown to somebody, it is copied badly, it is lost,
 * or it is held for a lifetime and dies with its holder.
 *
 * A word is a record of its own and not a field of a technique, because one idea
 * can have many names and one name can outlive the version of the idea it was
 * given to. A body keeps one word per idea (a mind does not carry two names for
 * one thing and pick at random); two bodies that worked out the same idea
 * separately keep their own words, which is what makes two groups' vocabularies
 * diverge instead of collapsing into one.
 *
 * The copy is deterministic in (learner, word, the copy's minute): the same
 * world loses the same sounds in the same places.
 */

import { ONTOLOGY } from './params';
import { clamp, hash4, hashId } from './noise';

/** Where a word came from: who said it first, when, where, and out of which mind. */
export interface WordOrigin {
  agent: string;
  tick: number;
  place: { x: number; y: number };
  via: 'model' | 'outcome' | 'teaching' | 'imitation';
}

/**
 * One word, held by one body, for one idea. A lexeme is not a document: it is
 * what this mind calls that thing, and it can drift from every other mind's word
 * for the same thing without either of them being wrong.
 */
export interface Lexeme {
  id: string;
  /** The idea this word names: `ruleSignature` of the record it was given to. */
  signature: string;
  /** The word itself. An invented string, never an engine enum. */
  word: string;
  /** The word for the kind of thing it is, or '' when only the name was said. */
  kind: string;
  origin: WordOrigin;
  since: number;
  until: number | null;
}

/** The part of a body a word lives on. Structural: this module imports no body. */
export interface LexiconHost {
  id: string;
  lexicon: Lexeme[];
}

/**
 * Keep what a mind said, minus anything that is not a word: control characters
 * out, runs of space collapsed, length bounded. Nothing is transliterated and
 * nothing is corrected — the world's words are the world's.
 */
export function cleanWord(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, ONTOLOGY.LABEL_MAX);
}

/**
 * Every word a body uses, by the idea it names, in one pass.
 *
 * `wordFor` scans the whole lexicon and is the right call when a mind asks about
 * one idea. A reader that walks *all* the ideas a body holds — the body view the
 * map draws, or the band scanning for an unnamed idea — otherwise rescans the
 * same lexicon once per technique, which on a band that has lived long enough to
 * hold a few thousand records is the difference between a look and a stall. The
 * index answers exactly what `wordFor` answers: the earliest live, non-empty
 * word for each signature.
 */
export function wordIndex(host: { lexicon: Lexeme[] }): Map<string, Lexeme> {
  const out = new Map<string, Lexeme>();
  for (const lexeme of host.lexicon) {
    if (lexeme.until != null || !lexeme.word) continue;
    const held = out.get(lexeme.signature);
    if (!held || lexeme.since < held.since) out.set(lexeme.signature, lexeme);
  }
  return out;
}

/** The word this body uses for an idea, or null when it has none. */
export function wordFor(host: { lexicon: Lexeme[] }, signature: string): Lexeme | null {
  let best: Lexeme | null = null;
  for (const lexeme of host.lexicon) {
    if (lexeme.signature !== signature) continue;
    if (lexeme.until != null) continue;
    if (!lexeme.word) continue;
    if (!best || lexeme.since < best.since) best = lexeme;
  }
  return best;
}

/**
 * A body names an idea it holds. A word that is empty is not a name, and a body
 * that already has a word for that idea keeps it: a mind does not rename a thing
 * every time it thinks about it.
 */
export function nameIdea(
  host: LexiconHost,
  input: { id: string; signature: string; word: unknown; kind: unknown; origin: WordOrigin; tick: number },
): Lexeme | null {
  const word = cleanWord(input.word);
  if (!word) return null;
  if (wordFor(host, input.signature)) return null;
  const lexeme: Lexeme = {
    id: input.id,
    signature: input.signature,
    word,
    kind: cleanWord(input.kind),
    origin: input.origin,
    since: input.tick,
    until: null,
  };
  host.lexicon.push(lexeme);
  return lexeme;
}

/**
 * Forgetting a word. A word is used for an idea; when the idea is gone from a
 * mind the word goes with it, because nothing in this world speaks yet for the
 * sake of speaking. The lexeme is returned so the chronicle can say so.
 */
export function forgetWord(host: { lexicon: Lexeme[] }, signature: string, tick: number): Lexeme | null {
  const held = wordFor(host, signature);
  if (!held) return null;
  held.until = tick;
  host.lexicon = host.lexicon.filter((lexeme) => lexeme !== held);
  return held;
}

/** A word that changed hands, and how much of the sound survived. */
export interface CopiedWord {
  lexeme: Lexeme;
  fidelity: number;
}

/**
 * Copy one word from one mind to another.
 *
 * Two things can happen to a spoken word and both are physical: it is not heard
 * at all (`WORD_KEPT`), or it is heard slightly wrong (`WORD_DRIFT_CHANCE`) and
 * one sound is dropped, swapped with its neighbour or doubled. There is no
 * phonology here and there is no repair: the drift is an edit on the string the
 * world already had, drawn from the two minds and the minute.
 *
 * A body that already calls that idea something keeps its word: the copy is
 * refused, and this is what lets two groups' vocabularies stay apart.
 */
export function copyWord(
  source: Lexeme,
  learner: LexiconHost,
  ctx: { id: string; tick: number; place: { x: number; y: number }; via: 'teaching' | 'imitation' },
  bucket: number,
): CopiedWord | null {
  if (wordFor(learner, source.signature)) return null;
  const draw = (salt: number): number => hash4(hashId(learner.id), hashId(source.id), bucket, salt);
  if (draw(31) >= ONTOLOGY.WORD_KEPT) return null;
  const original = cleanWord(source.word);
  if (!original) return null;
  const word = driftWord(original, draw);
  if (!word) return null;
  const fidelity = clamp(1 - (word === original ? 0 : 1) / original.length, 0, 1);
  const lexeme: Lexeme = {
    id: ctx.id,
    signature: source.signature,
    word,
    kind: cleanWord(source.kind),
    origin: { agent: source.origin.agent, tick: ctx.tick, place: ctx.place, via: ctx.via },
    since: ctx.tick,
    until: null,
  };
  learner.lexicon.push(lexeme);
  return { lexeme, fidelity };
}

/** One sound of a word: dropped, swapped with its neighbour, or doubled. */
function driftWord(word: string, draw: (salt: number) => number): string {
  if (word.length < 2) return word;
  if (draw(41) >= ONTOLOGY.WORD_DRIFT_CHANCE) return word;
  const pick = draw(42);
  if (pick < 0.4 && word.length > 2) {
    const at = 1 + Math.floor(draw(43) * (word.length - 1));
    return word.slice(0, at) + word.slice(at + 1);
  }
  if (pick < 0.75) {
    const at = Math.floor(draw(44) * (word.length - 1));
    return word.slice(0, at) + word[at + 1] + word[at] + word.slice(at + 2);
  }
  if (word.length < ONTOLOGY.LABEL_MAX) {
    const at = Math.floor(draw(45) * word.length);
    return word.slice(0, at + 1) + word[at] + word.slice(at + 1);
  }
  return word;
}
