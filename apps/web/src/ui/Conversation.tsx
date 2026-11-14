import { useCallback, useEffect, useRef, useState } from 'react';
import { PLAYER } from '@ais/world';
import { api } from '../api';
import type { BodyView, ExchangeView, GiftView } from '../types';
import { dict, type Lang } from '../i18n';

/**
 * The conversation with one body, and the hand that may offer it matter.
 *
 * The sheet shows what the body *is*; this block is the one place where the
 * player acts, and it acts in the two ways the constitution allows a person who
 * is not of the world: words, and matter. Neither of them decides anything for
 * the body — the answer is the body's, and the food is metabolised by the body's
 * own stores — which is why every control here says *what it does*, never what
 * the player should do.
 *
 * The transcript is the body's memory of being addressed: it is loaded from the
 * server, so closing the sheet and opening it again continues the conversation
 * instead of starting a new one.
 */

const errorText = (lang: Lang, err: unknown): string => {
  const t = dict(lang);
  const body = (err as { body?: { error?: string; minutes?: number; max?: number; left?: number } })?.body;
  const code = body?.error ?? (err as Error)?.message ?? '';
  switch (code) {
    case 'BODY_DEAD':
      return t.giftDead;
    case 'BODY_FULL':
      return t.giftFull;
    case 'BUDGET_SPENT':
      return t.giftBudget;
    case 'RATE_LIMITED':
      return t.rateLimited;
    case 'TOO_SOON':
      return `${t.talkTooSoon}${body?.minutes ? ` ${body.minutes}′` : ''}.`;
    case 'WORDS_TOO_LONG':
      return t.talkTooLong;
    case 'BODY_NOT_FOUND':
    case 'INVALID_INPUT':
    case 'INTERNAL_ERROR':
    default:
      // A code is not a sentence: what the player reads is what happened, in
      // their language, and never a token from the wire.
      return t.talkFailed;
  }
};

export function Conversation({
  lang, body, onAnswer, onGift,
}: {
  lang: Lang;
  body: BodyView;
  /** A line the body answered: the map draws it over its head. */
  onAnswer: (bodyId: string, answer: string) => void;
  /** Matter changed a body's stores: the sheet may show the new numbers. */
  onGift: (gift: GiftView) => void;
}) {
  const t = dict(lang);
  const [exchanges, setExchanges] = useState<ExchangeView[]>([]);
  const [words, setWords] = useState('');
  const [sending, setSending] = useState(false);
  const [gifting, setGifting] = useState<'food' | 'water' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);
  const aliveRef = useRef(true);
  const bodyId = body.id;

  useEffect(() => {
    aliveRef.current = true;
    setExchanges([]);
    setError(null);
    setNote(null);
    api.conversation(bodyId, 20)
      .then((r) => { if (aliveRef.current) setExchanges(r.exchanges ?? []); })
      .catch(() => { /* an empty transcript is a body it has not spoken to */ });
    return () => { aliveRef.current = false; };
  }, [bodyId]);

  // The last line is the one being read: the list follows it like a chat does.
  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [exchanges.length, sending]);

  const send = useCallback(async (): Promise<void> => {
    const line = words.trim();
    if (!line || sending) return;
    setSending(true);
    setError(null);
    setNote(null);
    try {
      const out = await api.speak(bodyId, line, lang);
      if (!aliveRef.current) return;
      setExchanges((rows) => [...rows, { tick: out.tick, said: out.said, answer: out.answer, via: out.via, model: out.model }]);
      setWords('');
      onAnswer(bodyId, out.answer);
      // A line from the body layer is not a refusal: it is the body doing
      // something else, and the sheet says so once so nobody mistakes it for
      // silence from the model.
      if (out.via === 'fallback') setNote(t.talkOffline);
    } catch (err) {
      if (aliveRef.current) setError(errorText(lang, err));
    } finally {
      if (aliveRef.current) setSending(false);
    }
  }, [bodyId, words, sending, lang, onAnswer, t.talkOffline]);

  const give = useCallback(async (kind: 'food' | 'water'): Promise<void> => {
    if (gifting) return;
    setGifting(kind);
    setError(null);
    setNote(null);
    try {
      const out = await api.gift(bodyId, kind);
      if (!aliveRef.current) return;
      // The unit is what the stores took: kcal into energy and fat, litres into
      // water. The amount offered is a maximum, not a promise.
      setNote(`${out.absorbed >= 10 ? Math.round(out.absorbed) : out.absorbed.toFixed(2)} ${out.unit === 'kcal' ? 'kcal' : 'L'} ${t.giftTaken}`);
      onGift(out);
    } catch (err) {
      if (aliveRef.current) setError(errorText(lang, err));
    } finally {
      if (aliveRef.current) setGifting(null);
    }
  }, [bodyId, gifting, lang, onGift, t.giftTaken]);

  const dead = !body.alive;

  return (
    <section className="talk" aria-label={t.talk}>
      <div className="section-title">
        {t.talk}
        {exchanges.length > 0 ? <span className="section-count">{exchanges.length}</span> : null}
      </div>
      {exchanges.length === 0 ? (
        <p className="sheet-empty">{dead ? t.giftDead : t.talkEmpty}</p>
      ) : (
        <ul className="talk-lines" ref={listRef}>
          {exchanges.map((row, i) => (
            <li key={`${row.tick}-${i}`} className="talk-line">
              <p className="talk-said">{row.said}</p>
              <p className={`talk-answer via-${row.via}`}>{row.answer}</p>
            </li>
          ))}
        </ul>
      )}
      {sending ? <p className="talk-note">{t.talkWaiting}</p> : null}
      <label className="talk-input">
        <span className="visually-hidden">{t.talkPlaceholder}</span>
        <input
          type="text"
          value={words}
          maxLength={PLAYER.SPEAK_MAX_CHARS}
          placeholder={t.talkPlaceholder}
          disabled={dead || sending}
          onChange={(e) => setWords(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void send();
            }
          }}
        />
        <button
          className="wide-btn"
          onClick={() => void send()}
          disabled={dead || sending || !words.trim()}
        >
          {t.talkSend}
        </button>
      </label>
      <div className="gift-row">
        <button className="wide-btn" onClick={() => void give('food')} disabled={dead || gifting !== null}>
          {t.giveFood}
        </button>
        <button className="wide-btn" onClick={() => void give('water')} disabled={dead || gifting !== null}>
          {t.giveWater}
        </button>
      </div>
      {note ? <p className="talk-note" role="status">{note}</p> : null}
      {error ? <p className="talk-error" role="alert">{error}</p> : null}
      <p className="sheet-hint">{t.talkHint}</p>
      <p className="sheet-hint">{t.playerHint}</p>
    </section>
  );
}
