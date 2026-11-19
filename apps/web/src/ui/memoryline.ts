import { dict, type Lang } from '../i18n';

/**
 * How one memory reads, in the language of the person reading it.
 *
 * A memory is a **fact with a provenance** — who, of what, where, when — and the
 * store keeps it as such (`MemoryRecord.facts`: `{ name, cause, sex }` for a
 * death, `{ name, said }` for an exchange). The sentence is the reader's: an
 * Italian reading the sheet of their own person must not meet *"Aru died of
 * thirst"*, and an English one must not meet *"Aru è morta di sete"*. So the line
 * is composed here, from the facts and the dictionary, and never stored.
 *
 * Two honesty rules:
 *
 *  - a row written before the facts existed has only its sentence, and that is
 *    what is shown — the store is not rewritten, because a memory is what it was
 *    when it was lived;
 *  - a cause the dictionary does not know is shown in the engine's own word
 *    rather than in a guessed translation: `the world said "sunstroke"` is true,
 *    a paraphrase invented by the interface would not be.
 *
 * The words a person *said* are never translated: an exchange is kept in the
 * language the world speaks (`WORLD_SPEECH_LANG`), and nobody translates
 * somebody else's sentence.
 */

/** The dictionary keys of the causes the body layer can write. */
const CAUSES: Record<string, string> = {
  dehydration: 'deathCauseDehydration',
  starvation: 'deathCauseStarvation',
  hypothermia: 'deathCauseHypothermia',
  hyperthermia: 'deathCauseHyperthermia',
  injury: 'deathCauseInjury',
  age: 'deathCauseAge',
  fire: 'deathCauseFire',
  unknown: 'deathCauseUnknown',
};

/** The kinds the interface has words for; every other kind is shown as itself. */
const KINDS: Record<string, string> = {
  death: 'memoryKindDeath',
  talk: 'memoryKindTalk',
};

/** What kind of thing it was, in the reader's language. */
export function memoryKindLabel(kind: string, lang: Lang): string {
  const t = dict(lang);
  const key = KINDS[kind];
  const label = key ? t[key] : '';
  return label || kind;
}

/** A memory as one line of prose, composed from its facts. */
export function memoryLine(
  memory: { kind: string; text: string; facts?: Record<string, string> | null },
  lang: Lang,
): string {
  const t = dict(lang);
  const facts = memory.facts;
  if (!facts) return memory.text;
  const name = facts.name || t.memorySomeone;
  if (memory.kind === 'death') {
    const cause = facts.cause;
    if (!cause) return memory.text;
    return fill(t.memoryDeath, {
      name,
      cause: causeLabel(cause, lang),
      // A language that makes the participle agree is given the sex the body
      // layer measured; a language that does not simply has no `{dead}`.
      dead: facts.sex === 'female' ? t.memoryDeadF : t.memoryDeadM,
    });
  }
  if (memory.kind === 'talk') {
    const said = facts.said;
    if (!said) return memory.text;
    return fill(t.memoryTalk, { name, said });
  }
  return memory.text;
}

/** The cause, in the reader's language, or the world's own word for it. */
export function causeLabel(cause: string, lang: Lang): string {
  const t = dict(lang);
  const key = CAUSES[cause];
  const label = key ? t[key] : '';
  return label || cause;
}

/** Fill a template's `{tokens}`; a token with no value leaves nothing behind. */
function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_whole, token: string) => values[token] ?? '');
}
