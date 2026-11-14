import { useCallback, useEffect, useRef, useState } from 'react';
import { PLAYER } from '@ais/world';
import { api } from '../api';
import type { BodyView, ExchangeView, GiftView } from '../types';
import { dict, type Lang } from '../i18n';
import { actionLabel } from './BodySheet';
import { CloseIcon, TargetIcon } from './Icons';

/**
 * The conversation with one body, and the hand that may offer it matter.
 *
 * It is a window of its own, not a section inside the sheet: the sheet answers
 * *what this body is*, this panel is *what passes between the player and the
 * body*, and mixing the two made both harder to read. The panel keeps the body
 * in front of the player at all times — its state in the header, its words in
 * the thread — and offers the three things the constitution allows a person who
 * is not of the world: words, food, water. Nothing here decides for the body.
 *
 * The transcript is the body's memory of being addressed: it is loaded from the
 * server, so closing the panel and opening it again continues the conversation.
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

/** How full the body is, said with one dot: the same reading as the list. */
function worstOf(body: BodyView): number {
  return Math.min(body.water, body.energy, body.warmth, body.health);
}
function toneOf(value: number): 'good' | 'warn' | 'bad' {
  return value < 0.25 ? 'bad' : value < 0.55 ? 'warn' : 'good';
}

export function NpcChat({
  lang, body, following, onFollow, onClose, onDetails, onAnswer, onGift,
}: {
  lang: Lang;
  body: BodyView;
  following: boolean;
  onFollow: () => void;
  onClose: () => void;
  /** The full sheet: the body's needs, wounds, bonds and inventions. */
  onDetails: () => void;
  /** A line the body answered: the map draws it over its head. */
  onAnswer: (bodyId: string, answer: string) => void;
  /** Matter changed the body's stores: the numbers elsewhere are stale. */
  onGift: (gift: GiftView) => void;
}) {
  const t = dict(lang);
  const [exchanges, setExchanges] = useState<ExchangeView[]>([]);
  const [words, setWords] = useState('');
  const [sending, setSending] = useState(false);
  const [gifting, setGifting] = useState<'food' | 'water' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const threadRef = useRef<HTMLUListElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const aliveRef = useRef(true);
  const bodyId = body.id;

  useEffect(() => {
    aliveRef.current = true;
    setExchanges([]);
    setError(null);
    setNote(null);
    api.conversation(bodyId, 30)
      .then((r) => { if (aliveRef.current) setExchanges(r.exchanges ?? []); })
      .catch(() => { /* an empty transcript is a body it has not spoken to */ });
    return () => { aliveRef.current = false; };
  }, [bodyId]);

  // The composer is where the eye starts, and the last line is where it ends.
  useEffect(() => {
    if (body.alive) inputRef.current?.focus();
  }, [bodyId, body.alive]);

  useEffect(() => {
    const list = threadRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [exchanges.length, sending]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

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
      // something else, and the panel says so once so nobody mistakes it for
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
  const life = body.ageYears < 14 ? t.lifeChild : body.ageYears > 55 ? t.lifeElder : t.lifeAdult;
  const worst = worstOf(body);

  return (
    <section className="npc-chat" aria-label={`${t.npcChatTitle} #${body.id}`}>
      <header className="npc-chat-head">
        <span className={`body-dot ${toneOf(worst)}`} aria-hidden />
        <div className="npc-chat-id">
          <div className="npc-chat-name">
            {body.sex === 'female' ? t.female : t.male} · {life}
            <span className="mono npc-chat-number">#{body.id}</span>
          </div>
          <div className="npc-chat-state">
            {dead
              ? `${t.deadNow}`
              : `${actionLabel(lang, body.action)} · ${t.bodyWater} ${Math.round(body.water * 100)}% · ${t.energy} ${Math.round(body.energy * 100)}%`}
          </div>
        </div>
        <div className="npc-chat-tools">
          <button
            className={`icon-btn ghost ${following ? 'active' : ''}`}
            onClick={onFollow}
            title={following ? t.releaseFollow : t.follow}
            aria-label={following ? t.releaseFollow : t.follow}
            aria-pressed={following}
          >
            <TargetIcon />
          </button>
          <button className="icon-btn ghost" onClick={onClose} title={t.close} aria-label={t.close}>
            <CloseIcon />
          </button>
        </div>
      </header>

      <div className="npc-chat-subbar">
        <span className="eyebrow">{t.npcChatTitle}</span>
        <button className="chip" onClick={onDetails}>{t.npcChatDetails}</button>
      </div>

      {exchanges.length === 0 && !sending ? (
        <div className="npc-chat-empty">
          <p>{dead ? t.giftDead : t.npcChatEmpty}</p>
        </div>
      ) : (
        <ul className="npc-thread" ref={threadRef}>
          {exchanges.map((row, i) => (
            <li key={`${row.tick}-${i}`} className="npc-turn">
              <div className="npc-bubble mine">
                <span className="npc-who">{t.npcChatYou}</span>
                <p>{row.said}</p>
              </div>
              <div className={`npc-bubble theirs via-${row.via}`}>
                <span className="npc-who">{body.sex === 'female' ? t.female : t.male} #{row.tick}</span>
                <p>{row.answer}</p>
              </div>
            </li>
          ))}
          {sending ? (
            <li className="npc-turn">
              <div className="npc-bubble theirs pending">
                <p>{t.talkWaiting}</p>
              </div>
            </li>
          ) : null}
        </ul>
      )}

      <div className="npc-quick" role="group" aria-label={t.npcChatActions}>
        <button
          className="npc-action"
          onClick={() => void give('food')}
          disabled={dead || gifting !== null}
          title={t.giveFood}
        >
          <span className="npc-action-icon" aria-hidden>◍</span>
          <span className="npc-action-text">
            <strong>{t.giveFood}</strong>
            <em>{t.npcChatFoodHint}</em>
          </span>
        </button>
        <button
          className="npc-action"
          onClick={() => void give('water')}
          disabled={dead || gifting !== null}
          title={t.giveWater}
        >
          <span className="npc-action-icon" aria-hidden>◉</span>
          <span className="npc-action-text">
            <strong>{t.giveWater}</strong>
            <em>{t.npcChatWaterHint}</em>
          </span>
        </button>
      </div>

      {(note || error) ? (
        <div className="npc-chat-notes">
          {note ? <p className="talk-note" role="status">{note}</p> : null}
          {error ? <p className="talk-error" role="alert">{error}</p> : null}
        </div>
      ) : null}

      <label className="talk-input npc-composer">
        <span className="visually-hidden">{t.talkPlaceholder}</span>
        <input
          ref={inputRef}
          type="text"
          value={words}
          maxLength={PLAYER.SPEAK_MAX_CHARS}
          placeholder={dead ? t.giftDead : t.talkPlaceholder}
          disabled={dead || sending}
          onChange={(e) => setWords(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void send();
            }
          }}
        />
        <span className={`npc-count mono${words.length > PLAYER.SPEAK_MAX_CHARS - 40 ? ' near' : ''}`}>
          {words.length}/{PLAYER.SPEAK_MAX_CHARS}
        </span>
        <button
          className="wide-btn npc-send"
          onClick={() => void send()}
          disabled={dead || sending || !words.trim()}
        >
          {sentLabel(t, sending)}
        </button>
      </label>
      <p className="sheet-hint">{t.npcChatHint}</p>
    </section>
  );
}

/** The send button says what it is doing, so a slow chain is not a dead button. */
function sentLabel(t: Record<string, string>, sending: boolean): string {
  return sending ? t.talkWaiting : t.talkSend;
}
