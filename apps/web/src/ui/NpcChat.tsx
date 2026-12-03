import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import { PLAYER } from '@ais/world';
import { api } from '../api';
import type { BodyView, ExchangeView, GiftView } from '../types';
import { dict, type Lang } from '../i18n';
import { actionLabel } from './BodySheet';
import { CloseIcon, ColdIcon, DropIcon, FoodIcon, HeatIcon, InfoIcon, SendIcon, TargetIcon } from './Icons';
import { refusalText } from './refusal';
import { chatRows, clockLabel, warmthAt } from './chat';
import { MOBILE_BREAKPOINT_PX } from '../render/iso';

/**
 * The conversation with one body.
 *
 * It is a chat, and it is built as one: a header that stays put and says who is
 * speaking and how they are, a thread that scrolls on its own and stamps every
 * line with the world's own hour, a tray of what a hand may offer, and a composer
 * pinned to the bottom that never moves out of reach.
 *
 * The three things that made the old panel hard on a phone are the three things
 * this window is shaped around:
 *
 * - **the composer is never below the keyboard.** The window is laid out as a
 *   column whose only scrolling part is the thread, and on a phone it covers the
 *   screen and follows the *visual* viewport (`--chat-vh`, `--chat-vtop`), which
 *   is the part of the screen the keyboard leaves visible. Tapping the box
 *   therefore raises the keyboard with the box still in sight.
 * - **closing it does not need a scroll.** The header is a handle: dragged down
 *   on a phone it pulls the window away and lets go closed (and the close button
 *   is always in the header, never scrolled out of it).
 * - **the body is not lost behind it.** The window keeps the person's state in
 *   the header, their words in the thread, and Follow one tap away.
 *
 * What it can do is what a person outside the world may do, and nothing more:
 * words, matter (food and water), and the air around that body made warmer or
 * colder — a perturbation of the very limits `PLAYER` documents, reversible
 * because it is a record with an end like every other. Nothing here decides for
 * the body; everything done here is journaled by the server.
 */

/** How full the body is, said with one dot: the same reading as the list. */
function worstOf(body: BodyView): number {
  return Math.min(body.water, body.energy, body.warmth, body.health);
}
function toneOf(value: number): 'good' | 'warn' | 'bad' {
  return value < 0.25 ? 'bad' : value < 0.55 ? 'warn' : 'good';
}

/** The phone: the window covers the screen and the header is a handle. */
function narrowScreen(): boolean {
  return typeof window !== 'undefined' &&
    window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT_PX}px)`).matches;
}

/** How far a header must be pulled down before letting go closes the window. */
const SWIPE_CLOSE_PX = 96;
/** How long an armed act waits for its confirmation before it is forgotten. */
const CONFIRM_MS = 6_000;

export function NpcChat({
  lang, body, following, onFollow, onClose, onDetails, onAnswer, onGift, onChanged,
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
  /** The air around the body changed: the map and the header read the same state. */
  onChanged?: () => void;
}) {
  const t = dict(lang);
  const [exchanges, setExchanges] = useState<ExchangeView[]>([]);
  const [words, setWords] = useState('');
  const [sending, setSending] = useState(false);
  /** The line said whose answer has not come back: it is in the thread already. */
  const [pending, setPending] = useState<string | null>(null);
  const [gifting, setGifting] = useState<'food' | 'water' | null>(null);
  const [airing, setAiring] = useState(false);
  /** The climate act waiting for its second tap: +1 warmer, −1 colder. */
  const [armed, setArmed] = useState<1 | -1 | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [dragY, setDragY] = useState(0);
  const [atBottom, setAtBottom] = useState(true);
  const threadRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const aliveRef = useRef(true);
  const dragRef = useRef<{ id: number; y: number; dy: number } | null>(null);
  const bodyId = body.id;

  useEffect(() => {
    aliveRef.current = true;
    setExchanges([]);
    setError(null);
    setNote(null);
    setArmed(null);
    setPending(null);
    api.conversation(bodyId, 30)
      .then((r) => { if (aliveRef.current) setExchanges(r.exchanges ?? []); })
      .catch(() => { /* an empty transcript is a body it has not spoken to */ });
    return () => { aliveRef.current = false; };
  }, [bodyId]);

  // The keyboard of a phone does not resize the layout, it resizes the *visual*
  // viewport. The window follows it, so the composer stays above the keys
  // instead of disappearing behind them.
  useEffect(() => {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    const root = document.documentElement;
    if (!vv) return;
    const apply = (): void => {
      root.style.setProperty('--chat-vh', `${Math.round(vv.height)}px`);
      root.style.setProperty('--chat-vtop', `${Math.round(vv.offsetTop)}px`);
    };
    apply();
    vv.addEventListener('resize', apply);
    vv.addEventListener('scroll', apply);
    return () => {
      vv.removeEventListener('resize', apply);
      vv.removeEventListener('scroll', apply);
      root.style.removeProperty('--chat-vh');
      root.style.removeProperty('--chat-vtop');
    };
  }, []);

  // On a desk the box is where the eye starts; on a phone focusing it would raise
  // the keyboard over a conversation the player has not read yet.
  useEffect(() => {
    if (body.alive && !narrowScreen()) inputRef.current?.focus();
  }, [bodyId, body.alive]);

  const scrollToEnd = useCallback((smooth = false): void => {
    const el = threadRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  }, []);

  // A new line (or the body thinking) is what the eye is waiting for — unless the
  // player has scrolled up to read, in which case the thread stays where it is and
  // offers to jump instead.
  useEffect(() => {
    if (atBottom) scrollToEnd();
  }, [exchanges.length, pending, sending, note, error, atBottom, scrollToEnd]);

  useEffect(() => () => setArmed(null), []);

  // An armed act is forgotten if the second tap does not come: a confirmation
  // that can sit there for a minute is a confirmation nobody reads.
  useEffect(() => {
    if (armed == null) return;
    const id = setTimeout(() => setArmed(null), CONFIRM_MS);
    return () => clearTimeout(id);
  }, [armed]);

  // The screen that mounts this window re-renders on every drawn frame, so
  // `onClose` is a new function sixty times a second: it is read through a ref
  // and the listeners are installed once.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => { if (event.key === 'Escape') closeRef.current(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // The composer grows with the line, up to four rows, then scrolls itself.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 104)}px`;
  }, [words]);

  const send = useCallback(async (): Promise<void> => {
    const line = words.trim();
    if (!line || sending) return;
    setSending(true);
    setError(null);
    setNote(null);
    // The words are said the moment they leave the hand: the box empties and
    // the line enters the thread, so the wait for an answer happens *under*
    // something already said and the composer no longer holds it hostage.
    setPending(line);
    setWords('');
    setAtBottom(true);
    try {
      const out = await api.speak(bodyId, line, lang);
      if (!aliveRef.current) return;
      setExchanges((rows) => [...rows, { tick: out.tick, said: out.said, answer: out.answer, via: out.via, model: out.model }]);
      setPending(null);
      onAnswer(bodyId, out.answer);
      // Nothing is said *about* the answer. A player is talking to a person, not
      // to a chain of providers: whether the line came from a model or from the
      // body's own state is a fact of the engine, and it belongs in the
      // administrator's diagnostics — not in the mouth of somebody who has just
      // been spoken to. When nothing composed an answer, the body's own line
      // ("they look at you and say nothing") is the answer, whole.
    } catch (err) {
      if (!aliveRef.current) return;
      // Nothing said is lost: the line leaves the thread and goes back into the
      // box, unless the hand has already begun another one.
      setPending(null);
      setWords((kept) => (kept.trim() ? kept : line));
      setError(refusalText(lang, err));
    } finally {
      if (aliveRef.current) setSending(false);
    }
  }, [bodyId, words, sending, lang, onAnswer]);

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
      const amount = out.absorbed >= 10 ? Math.round(out.absorbed) : out.absorbed.toFixed(2);
      setNote(`${amount} ${out.unit === 'kcal' ? 'kcal' : 'L'} ${t.giftTaken}`);
      onGift(out);
    } catch (err) {
      if (aliveRef.current) setError(refusalText(lang, err));
    } finally {
      if (aliveRef.current) setGifting(null);
    }
  }, [bodyId, gifting, lang, onGift, t.giftTaken]);

  /**
   * Warm or cool the air around this body. The first tap arms the act and says
   * what it will do; the second one makes it. Nothing is decided for the body:
   * the air is the world's, and the body lives in it like in any other hour.
   */
  const warm = useCallback(async (sign: 1 | -1): Promise<void> => {
    if (airing) return;
    if (armed !== sign) {
      setArmed(sign);
      setError(null);
      setNote(null);
      return;
    }
    setArmed(null);
    setAiring(true);
    try {
      const out = await api.force(warmthAt(body, sign));
      if (!aliveRef.current) return;
      const life = Math.round(out.forcing.until - out.forcing.from);
      setNote(`${t.npcChatAir} ${out.after.temperature.toFixed(1)} °C · ${life} min`);
      onChanged?.();
    } catch (err) {
      if (aliveRef.current) setError(refusalText(lang, err));
    } finally {
      if (aliveRef.current) setAiring(false);
    }
  }, [airing, armed, body, t.npcChatAir, onChanged]);

  /* The header is the handle of the window: on a phone it is pulled down and the
     window goes away with it. Buttons inside the header are not a drag. */
  const onDragStart = (e: ReactPointerEvent<HTMLElement>): void => {
    if (!narrowScreen() || (e.target as HTMLElement).closest('button')) return;
    dragRef.current = { id: e.pointerId, y: e.clientY, dy: 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onDragMove = (e: ReactPointerEvent<HTMLElement>): void => {
    const drag = dragRef.current;
    if (!drag || drag.id !== e.pointerId) return;
    drag.dy = Math.max(0, e.clientY - drag.y);
    setDragY(drag.dy);
  };
  const onDragEnd = (e: ReactPointerEvent<HTMLElement>): void => {
    const drag = dragRef.current;
    if (!drag || drag.id !== e.pointerId) return;
    dragRef.current = null;
    const closed = drag.dy > SWIPE_CLOSE_PX;
    setDragY(0);
    if (closed) closeRef.current();
  };

  const onThreadScroll = useCallback((): void => {
    const el = threadRef.current;
    if (!el) return;
    setAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 48);
  }, []);

  const rows = useMemo(() => chatRows(exchanges, pending), [exchanges, pending]);
  const dead = !body.alive;
  const worst = worstOf(body);
  // The line under the name says what the body is doing and which of its needs is
  // furthest from full: three percentages would be a dashboard, and a header is
  // not one.
  const needs: Array<[string, number]> = [
    [t.bodyWater, body.water], [t.energy, body.energy], [t.warmth, body.warmth], [t.health, body.health],
  ];
  const need = needs.reduce((low, cur) => (cur[1] < low[1] ? cur : low));
  // The header says the name the world gave. A body nobody has named yet says
  // so, in the reader's words: the engine's key is not a name, and it is not
  // shown to somebody who came here to talk to a person.
  const name = body.name ?? t.unnamedPerson;
  const initial = body.name ? body.name.trim().slice(0, 1).toUpperCase() : '·';

  return (
    <section
      className={`npc-chat${dragY > 0 ? ' dragging' : ''}`}
      style={{ '--chat-drag': `${dragY}px` } as CSSProperties}
      aria-label={`${t.npcChatTitle} ${name}`}
    >
      <div
        className="npc-chat-grip"
        aria-hidden
        onPointerDown={onDragStart}
        onPointerMove={onDragMove}
        onPointerUp={onDragEnd}
        onPointerCancel={onDragEnd}
      >
        <span />
      </div>

      <header
        className="npc-chat-head"
        onPointerDown={onDragStart}
        onPointerMove={onDragMove}
        onPointerUp={onDragEnd}
        onPointerCancel={onDragEnd}
      >
        <div className={`npc-avatar ${toneOf(worst)}`} aria-hidden>{initial}</div>
        <div className="npc-chat-id">
          <div className="npc-chat-name">
            <span className={`npc-chat-title ${body.name ? '' : 'unnamed'}`}>
              {body.name ?? t.unnamedPerson}
            </span>
            {/* The engine's key for this body is not a name: it stays the
                React key of the row and what search is asked for, never a
                thing a person is called. */}
          </div>
          <div className="npc-chat-state">
            <span className={`body-dot ${toneOf(worst)}`} aria-hidden />
            {dead
              ? t.deadNow
              : `${actionLabel(lang, body.action)} · ${need[0]} ${Math.round(need[1] * 100)}%`}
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
          <button className="icon-btn ghost" onClick={onDetails} title={t.npcChatDetails} aria-label={t.npcChatDetails}>
            <InfoIcon />
          </button>
          <button className="icon-btn ghost" onClick={onClose} title={t.close} aria-label={t.close}>
            <CloseIcon />
          </button>
        </div>
      </header>

      <div className="npc-chat-body" ref={threadRef} onScroll={onThreadScroll}>
        {rows.length === 0 && !sending && !note && !error ? (
          <div className="npc-chat-empty">
            <p>{dead ? t.giftDead : t.npcChatEmpty}</p>
          </div>
        ) : (
          <ul className="npc-thread" role="log" aria-live="polite" aria-relevant="additions">
            {rows.map((row) => {
              if (row.kind === 'day') {
                return (
                  <li key={row.key} className="npc-day" aria-label={`${t.today} ${row.dayOfYear}`}>
                    <span>{t.year} {row.year} · {t.today} {row.dayOfYear}</span>
                  </li>
                );
              }
              // The line that has just been said: it is in the thread before
              // the body has answered, with the hour left blank because the
              // world has not stamped it yet.
              if (row.kind === 'said') {
                return (
                  <li key={row.key} className="npc-turn opens">
                    <div className="npc-bubble mine waiting" aria-label={t.talkWaiting}>
                      <p>{row.said}</p>
                    </div>
                  </li>
                );
              }
              return (
                <li key={row.key} className={`npc-turn${row.startsGroup ? ' opens' : ''}`}>
                  <div className="npc-bubble mine">
                    <p>{row.exchange.said}</p>
                    <span className="npc-stamp mono">{clockLabel(row.clock)}</span>
                  </div>
                  <div className={`npc-bubble theirs via-${row.exchange.via}`}>
                    <p>{row.exchange.answer}</p>
                    <span className="npc-stamp mono">{clockLabel(row.clock)}</span>
                  </div>
                </li>
              );
            })}
            {sending ? (
              <li className="npc-turn">
                <div className="npc-bubble theirs pending" aria-label={t.talkWaiting}>
                  <span className="npc-typing" aria-hidden><i /><i /><i /></span>
                </div>
              </li>
            ) : null}
          </ul>
        )}

        {note ? <p className="npc-service" role="status">{note}</p> : null}
        {error ? <p className="npc-service bad" role="alert">{error}</p> : null}

        {!atBottom ? (
          <button className="npc-jump" onClick={() => { setAtBottom(true); scrollToEnd(true); }}>
            ↓ {t.npcChatLatest}
          </button>
        ) : null}
      </div>

      <div className="npc-tray" role="group" aria-label={t.npcChatActions}>
        <button
          className="npc-action"
          onClick={() => void give('food')}
          disabled={dead || gifting !== null}
          title={`${t.giveFood} — ${t.npcChatFoodHint}`}
        >
          <FoodIcon />
          <span>{t.npcFood}</span>
        </button>
        <button
          className="npc-action"
          onClick={() => void give('water')}
          disabled={dead || gifting !== null}
          title={`${t.giveWater} — ${t.npcChatWaterHint}`}
        >
          <DropIcon />
          <span>{t.npcWater}</span>
        </button>
        <button
          className={`npc-action${armed === 1 ? ' armed' : ''}`}
          onClick={() => void warm(1)}
          disabled={dead || airing}
          title={t.npcChatWarmHint}
          aria-pressed={armed === 1}
        >
          <HeatIcon />
          <span>{armed === 1 ? t.npcChatConfirm : t.npcChatWarm}</span>
        </button>
        <button
          className={`npc-action${armed === -1 ? ' armed' : ''}`}
          onClick={() => void warm(-1)}
          disabled={dead || airing}
          title={t.npcChatCoolHint}
          aria-pressed={armed === -1}
        >
          <ColdIcon />
          <span>{armed === -1 ? t.npcChatConfirm : t.npcChatCool}</span>
        </button>
      </div>

      {armed != null ? (
        <p className="npc-arm" role="status">
          {armed === 1
            ? t.npcChatWarmArmed.replace('{k}', String(PLAYER.FORCE_TEMP_MAX_K / 2)).replace('{min}', String(PLAYER.FORCE_MINUTES_MIN))
            : t.npcChatCoolArmed.replace('{k}', String(PLAYER.FORCE_TEMP_MAX_K / 2)).replace('{min}', String(PLAYER.FORCE_MINUTES_MIN))}
        </p>
      ) : exchanges.length === 0 ? (
        <p className="npc-chat-hint">{t.npcChatHint}</p>
      ) : null}

      <form className="npc-composer" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <textarea
          ref={inputRef}
          rows={1}
          value={words}
          maxLength={PLAYER.SPEAK_MAX_CHARS}
          placeholder={dead ? t.giftDead : t.talkPlaceholder}
          disabled={dead || sending}
          enterKeyHint="send"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          aria-label={t.talkPlaceholder}
          onChange={(e) => setWords(e.target.value)}
          onFocus={() => { setAtBottom(true); setTimeout(() => scrollToEnd(), 60); }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void send();
            }
          }}
        />
        <button
          type="submit"
          className="npc-send"
          disabled={dead || sending || !words.trim()}
          title={t.talkSend}
          aria-label={t.talkSend}
        >
          <SendIcon />
        </button>
        <span className={`npc-count mono${words.length > PLAYER.SPEAK_MAX_CHARS - 40 ? ' near' : ''}`}>
          {words.length}/{PLAYER.SPEAK_MAX_CHARS}
        </span>
      </form>
    </section>
  );
}
