import { dict, type Lang } from '../i18n';

/**
 * Why no model answered, in the words of a player.
 *
 * The journal keeps the whole sentence the client threw (`llm unavailable
 * (all-benched): model-a: HTTP 400; …`), which is what an operator needs and
 * what a player cannot read. This turns its **code** — the one word the client
 * classifies the silence with — into a line a person can act on: "the models
 * are resting", not "empty answer ×6".
 */
export type LlmWhyCode =
  | 'not-configured'
  | 'budget'
  | 'breaker'
  | 'no-models'
  | 'all-benched'
  | 'deadline'
  | 'no-answer';

/** The code the client put in the sentence, or null for a reason that is not one of ours. */
export function whyCode(reason: string | null | undefined): LlmWhyCode | null {
  const match = /llm unavailable \(([a-z-]+)\)/.exec(String(reason ?? ''));
  const code = match?.[1];
  switch (code) {
    case 'not-configured':
    case 'budget':
    case 'breaker':
    case 'no-models':
    case 'all-benched':
    case 'deadline':
    case 'no-answer':
      return code;
    default:
      return null;
  }
}

/** The reason as a sentence, or null when there is nothing honest to say. */
export function whyText(lang: Lang, reason: string | null | undefined): string | null {
  const t = dict(lang);
  switch (whyCode(reason)) {
    case 'not-configured': return t.llmWhyNotConfigured;
    case 'budget': return t.llmWhyBudget;
    case 'breaker': return t.llmWhyBreaker;
    case 'no-models': return t.llmWhyNoModels;
    case 'all-benched': return t.llmWhyBenched;
    case 'deadline': return t.llmWhyDeadline;
    case 'no-answer': return t.llmWhyNoAnswer;
    default: return null;
  }
}
