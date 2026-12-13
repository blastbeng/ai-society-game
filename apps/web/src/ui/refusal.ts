import { dict, type Lang } from '../i18n';

/** The body of a refusal, as far as the api reports it. */
interface RefusalBody {
  error?: string;
  minutes?: number;
  max?: number;
  left?: number;
  kcal?: number;
  perMinute?: number;
  volumeM3?: number;
}

/**
 * Why the world said no, in the player's own language.
 *
 * Every refusal from the server is a code with numbers attached — `TOO_SOON`,
 * `NO_FUEL`, `NOT_YOURS` — and a code is not a sentence. This is the single
 * place that turns one into something a person reads: the chat, the world menu
 * and the three acts of a hand all come through here, so the same refusal can
 * never be worded two ways in two panels.
 */
export function refusalText(lang: Lang, err: unknown, fallback?: string): string {
  const t = dict(lang);
  const body = (err as { body?: RefusalBody })?.body ?? {};
  const code = body.error ?? (err as Error)?.message ?? '';
  switch (code) {
    case 'BODY_DEAD':
      return t.giftDead;
    case 'BODY_FULL':
      return t.giftFull;
    case 'BUDGET_SPENT':
      return t.errBudget;
    case 'RATE_LIMITED':
      return t.errRate;
    case 'TOO_SOON':
      return body.minutes
        ? t.errTooSoon.replace('{minutes}', String(body.minutes))
        : `${t.talkTooSoon}.`;
    case 'NOT_YOURS':
      return t.errNotYours;
    case 'TOO_MANY_FIRES':
      return t.errTooManyFires;
    case 'NO_IDEA':
      return t.errNoIdea;
    case 'NOT_A_RAISING':
      return t.errNotRaising;
    case 'NO_GROUND':
      return t.errNoGround;
    case 'TOO_MANY_ORDERS':
      return t.errTooManyOrders;
    case 'ORDER_ANSWERED':
      return t.errOrderAnswered;
    case 'NO_FUEL':
      return t.errNoFuel;
    case 'WET_GROUND':
    case 'TOO_DAMP':
      return t.errWet;
    case 'RAINING':
      return t.errRaining;
    case 'SHIFT_UNDERWATER':
      return t.errUnderwater;
    case 'GROUND_NEEDS_STROKE':
      return t.errNeedsStroke;
    case 'FORCE_ALREADY':
    case 'FORCE_BUSY':
      return t.errBusy;
    case 'WORDS_TOO_LONG':
      return t.talkTooLong;
    case 'INVALID_INPUT':
    case 'FORCE_TOO_STRONG':
    case 'FORCE_RADIUS':
    case 'FORCE_DURATION':
    case 'SHIFT_RADIUS':
    case 'SHIFT_DEPTH':
    case 'SHIFT_SPREAD':
    case 'BRUSH_STRENGTH':
    case 'STORM_STRENGTH':
    case 'STORM_RADIUS':
    case 'STORM_DURATION':
    case 'STORM_TOO_FAR':
    case 'FALL_ENERGY':
    case 'FALL_TOO_FAR':
    case 'FAULT_THROW':
    case 'FAULT_LENGTH':
    case 'FAULT_TOO_FAR':
      return t.errInvalid;
    default:
      return fallback ?? t.errUnknown;
  }
}
