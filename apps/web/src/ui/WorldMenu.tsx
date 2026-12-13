import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { WorldHit } from '../render/hit';
import type { GroundPreview } from '../render/world';
import type { BodyView, ConceptView, FireView, ForcingView, FrameInfo, GiftView, OrderView, PublicWorld, SessionUser, ShiftView } from '../types';
import { api } from '../api';
import { dict, type Lang } from '../i18n';
import { MOBILE_BREAKPOINT_PX } from '../render/iso';
import { MENU_GAP_PX, menuSections, menuSubtitle, menuTitle, placeMenu, type MenuAct, type MenuEntry } from './worldMenu';
import { BuildForm, EruptForm, FireForm, MeteorForm, QuakeForm, StormForm, WeatherForm } from './ActPanels';
import { refusalText } from './refusal';
import { CloseIcon } from './Icons';

/**
 * The world menu: everything a hand can do, asked of the thing it points at.
 *
 * A right button on a desktop, a held finger on a phone, the menu key on a
 * keyboard — all three arrive here with a `WorldHit`, and the answer is built
 * from what the world actually has there. It is not a section of a drawer and it
 * is not a form: it opens where the hand is, names what it found, offers the
 * acts that make sense and explains the ones that do not. One act at a time:
 * the three that change the world open their own short form inside the menu, on
 * the same tile, with the preview drawn where the change will land.
 */
type Step = 'menu' | 'burn' | 'weather' | 'storm' | 'meteor' | 'quake' | 'erupt' | 'build';

interface Props {
  hit: WorldHit;
  lang: Lang;
  world: PublicWorld | null;
  user: SessionUser | null;
  frame: FrameInfo | null;
  bodies: BodyView[];
  /** Everything the world has worked out: the ideas a hand may ask to be raised. */
  codex: ConceptView[];
  /** The requests a hand has left standing: what it may take back. */
  orders: OrderView[];
  forcings: ForcingView[];
  ground: ShiftView[];
  fires: FireView[];
  /** The camera is already holding the body under the pointer. */
  following: boolean;
  onClose: () => void;
  onTalk: (bodyId: string) => void;
  onSelect: (bodyId: string | null) => void;
  onFollow: (bodyId: string | null) => void;
  onGift: (gift: GiftView) => void;
  /** An act changed the world: reload the state now, not at the next poll. */
  onChanged: () => void;
  onWeatherPreview: (preview: { x: number; y: number; radiusTiles: number | null } | null) => void;
  onGroundPreview: (preview: GroundPreview | null) => void;
  onFirePreview: (preview: { x: number; y: number } | null) => void;
  /**
   * Open the ground editor on this tile. Moving ground is a *mode*, not a form
   * inside this menu: the brush has to stay in the hand, the readout has to keep
   * answering while the hand drags, and a panel that closes after every stroke
   * cannot be a tool. The menu hands the place over and gets out of the way.
   */
  onOpenEditor: (point: { x: number; y: number }) => void;
}

export function WorldMenu({
  hit, lang, world, user, frame, bodies, codex, orders, forcings, ground, fires, following,
  onClose, onTalk, onSelect, onFollow, onGift, onChanged,
  onWeatherPreview, onGroundPreview, onFirePreview, onOpenEditor,
}: Props) {
  const t = dict(lang);
  const [step, setStep] = useState<Step>('menu');
  const [busy, setBusy] = useState<MenuAct | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  // A finger is not a mouse pointer: the hand that asked is still on the screen,
  // and the menu opens above it instead of under it.
  const coarse = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;
  const hostRef = useRef<HTMLDivElement | null>(null);
  // Beside the point from the first frame: the layout effect below measures the
  // menu once it exists, but a menu that flashes over the thing it is about
  // before settling would still hide it for a moment.
  const [pos, setPos] = useState({ left: hit.clientX + MENU_GAP_PX, top: hit.clientY + MENU_GAP_PX });

  const body = bodies.find((b) => b.id === hit.bodyId) ?? null;
  // The menu says the name the world gave, never the engine's key for the body:
  // a person is who they are called, and a body nobody has named yet says so.
  const who = body
    ? { id: body.id, sex: body.sex, ageYears: body.ageYears, alive: body.alive, name: body.name }
    : null;
  const title = menuTitle({ hit, lang, body: who });
  const subtitle = menuSubtitle({ hit, lang, body: who });

  /** The author of a record, or an administrator, may take it back — as the server says. */
  const mine = useCallback((by: string): boolean => !!user && (by === user.id || user.role === 'admin'), [user]);
  const undo = {
    fire: !!hit.fireId && fires.some((f) => f.id === hit.fireId && mine(f.by)),
    ground: !!hit.shiftId && ground.some((g) => g.id === hit.shiftId && mine(g.by)),
    weather: !!hit.forcingId && forcings.some((f) => f.id === hit.forcingId && mine(f.by)),
    order: !!hit.orderId && orders.some((o) => o.id === hit.orderId && mine(o.authorId)),
  };
  // The ideas a hand may ask the band to raise: only records that actually raise
  // matter (`op: 'create'`). A hand builds only what the world already knows, so
  // this is the whole of what it may ask for.
  const raisingIdeas = codex.filter((c) => c.effects.some((e) => e.op === 'create'));
  const sections = menuSections({ hit, lang, body: who, following, undo, holdsBuild: raisingIdeas.length > 0 });

  // The menu stands *beside* the point that asked, and stays inside the window:
  // a menu that opens under the pointer covers the person it names, and one
  // half off the screen is a menu whose last entry cannot be reached. A form is
  // *docked* instead — to the right on a wide screen, to the bottom on a phone —
  // because the ground the act will change is under the pointer, and a panel
  // that covers it hides the one thing that has to be looked at.
  useLayoutEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const pad = 10;
    const r = el.getBoundingClientRect();
    const viewport = { width: window.innerWidth, height: window.innerHeight };
    let next: { left: number; top: number };
    if (step !== 'menu') {
      const narrow = viewport.width <= MOBILE_BREAKPOINT_PX;
      const wanted = {
        left: narrow ? pad : viewport.width - r.width - 16,
        top: narrow ? viewport.height - r.height - pad : 88,
      };
      next = {
        left: Math.max(pad, Math.min(wanted.left, viewport.width - r.width - pad)),
        top: Math.max(pad, Math.min(wanted.top, viewport.height - r.height - pad)),
      };
    } else {
      next = placeMenu(
        { x: hit.clientX, y: hit.clientY },
        { width: r.width, height: r.height },
        viewport,
        { avoid: hit.avoid, above: !hit.avoid && coarse },
      );
    }
    setPos((p) => (p.left === next.left && p.top === next.top ? p : next));
  }, [hit, step, sections.length]);

  // The first entry is focused, so the keyboard is already inside the menu and
  // Escape, Enter and the arrows work without a click.
  useEffect(() => {
    const first = hostRef.current?.querySelector<HTMLButtonElement>('button.menu-item:not([disabled])');
    first?.focus();
  }, [step]);

  const give = async (kind: 'food' | 'water', act: MenuAct): Promise<void> => {
    if (!hit.bodyId || busy) return;
    setBusy(act);
    setMsg(null);
    try {
      const out = await api.gift(hit.bodyId, kind);
      onGift(out);
      onClose();
    } catch (err) {
      setMsg(refusalText(lang, err));
    } finally {
      setBusy(null);
    }
  };

  const takeBack = async (act: MenuAct): Promise<void> => {
    if (busy) return;
    setBusy(act);
    setMsg(null);
    try {
      if (act === 'unfire' && hit.fireId) await api.unfire(hit.fireId);
      if (act === 'unground' && hit.shiftId) await api.unground(hit.shiftId);
      if (act === 'unforce' && hit.forcingId) await api.unforce(hit.forcingId);
      if (act === 'unorder' && hit.orderId) await api.cancelOrder(hit.orderId);
      onChanged();
      onClose();
    } catch (err) {
      setMsg(refusalText(lang, err));
    } finally {
      setBusy(null);
    }
  };

  const run = (entry: MenuEntry): void => {
    if (entry.reason || busy) return;
    switch (entry.act) {
      case 'talk':
        if (hit.bodyId) { onTalk(hit.bodyId); onClose(); }
        break;
      case 'follow':
        if (hit.bodyId) { onFollow(hit.bodyId); onClose(); }
        break;
      case 'release':
        onFollow(null);
        onClose();
        break;
      case 'sheet':
        if (hit.bodyId) { onSelect(hit.bodyId); onClose(); }
        break;
      case 'giftFood':
        void give('food', 'giftFood');
        break;
      case 'giftWater':
        void give('water', 'giftWater');
        break;
      case 'burn':
        setStep('burn');
        break;
      case 'dig':
        onOpenEditor({ x: hit.x, y: hit.y });
        break;
      case 'weather':
        setStep('weather');
        break;
      case 'storm':
        setStep('storm');
        break;
      case 'meteor':
        setStep('meteor');
        break;
      case 'quake':
        setStep('quake');
        break;
      case 'erupt':
        setStep('erupt');
        break;
      case 'build':
        setStep('build');
        break;
      case 'unfire':
      case 'unground':
      case 'unforce':
      case 'unorder':
        void takeBack(entry.act);
        break;
    }
  };

  /** Arrows walk the menu; a disabled entry is stepped over, never into. */
  const onKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const items = [...(hostRef.current?.querySelectorAll<HTMLButtonElement>('button.menu-item:not([disabled])') ?? [])];
    if (items.length === 0) return;
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    const next = e.key === 'ArrowDown'
      ? items[(at + 1) % items.length]
      : items[(at - 1 + items.length) % items.length];
    next.focus();
    e.preventDefault();
    e.stopPropagation();
  };

  const heading = step === 'weather' ? t.weatherTitle
    : step === 'storm' ? t.stormTitle
      : step === 'meteor' ? t.fallTitle
      : step === 'quake' ? t.quakeTitle
      : step === 'erupt' ? t.eruptTitle
        : step === 'build' ? t.buildTitle
          : step === 'burn' ? t.fireTitle : title;
  const seed = world?.seed ?? 0;
  const minute = frame?.simMinutes ?? 0;
  const point = { x: hit.x, y: hit.y };

  return (
    <>
      {/* A press anywhere else is the hand leaving: the menu closes and the map
          is untouched, because the backdrop never reaches it.
          Only the menu has one. A form is a tool: the ground it is about is under
          the pointer, and the hand paints on it — a scrim over the map would
          swallow the very stroke the form is asking for. The form is closed by
          its own X, by *Close* or by Escape. */}
      {step === 'menu' ? (
        <div className="menu-backdrop" onPointerDown={onClose} onContextMenu={(e) => e.preventDefault()} />
      ) : null}
      <div
        ref={hostRef}
        className={`world-menu ${step === 'menu' ? '' : 'world-menu-wide'}`}
        role={step === 'menu' ? 'menu' : 'dialog'}
        aria-label={heading}
        style={{ left: pos.left, top: pos.top }}
        onKeyDown={onKeyDown}
        onContextMenu={(e) => e.preventDefault()}
        data-ais-menu
      >
        <div className="menu-head">
          {step !== 'menu' ? (
            <button
              className="icon-btn ghost menu-goback"
              onClick={() => setStep('menu')}
              aria-label={t.actBack}
              title={t.actBack}
            >
              ‹
            </button>
          ) : null}
          <div className="menu-titles">
            <div className="menu-title">{heading}</div>
            <div className="menu-sub">{step === 'menu' ? subtitle : `${point.x}, ${point.y}`}</div>
          </div>
          <button className="icon-btn ghost" onClick={onClose} aria-label={t.close} title={t.close}>
            <CloseIcon />
          </button>
        </div>

        {step === 'menu' ? (
          <div className="menu-body">
            {sections.map((section) => (
              <div className="menu-section" key={section.id} role="group" aria-label={section.title}>
                <div className="menu-sep">{section.title}</div>
                {section.entries.map((entry) => (
                  <button
                    key={entry.act}
                    type="button"
                    role="menuitem"
                    className={`menu-item tone-${entry.tone}`}
                    data-act={entry.act}
                    disabled={!!entry.reason || busy === entry.act}
                    onClick={() => run(entry)}
                  >
                    <span className="menu-label">{entry.label}</span>
                    {entry.reason ? <span className="menu-reason">{entry.reason}</span> : null}
                  </button>
                ))}
              </div>
            ))}
            {msg ? <div className="menu-msg">{msg}</div> : null}
          </div>
        ) : null}

        {step === 'weather' ? (
          <WeatherForm
            lang={lang}
            seed={seed}
            point={point}
            minute={minute}
            forcings={forcings}
            onChanged={onChanged}
            onDone={onClose}
            onPreview={onWeatherPreview}
          />
        ) : null}
        {step === 'storm' ? (
          <StormForm
            lang={lang}
            seed={seed}
            point={point}
            minute={minute}
            forcings={forcings}
            onChanged={onChanged}
            onDone={onClose}
            onPreview={onWeatherPreview}
          />
        ) : null}
        {step === 'meteor' ? (
          <MeteorForm
            lang={lang}
            seed={seed}
            point={point}
            minute={minute}
            onChanged={onChanged}
            onDone={onClose}
            onPreview={onWeatherPreview}
          />
        ) : null}
        {step === 'quake' ? (
          <QuakeForm
            lang={lang}
            seed={seed}
            point={point}
            onChanged={onChanged}
            onDone={onClose}
          />
        ) : null}
        {step === 'erupt' ? (
          <EruptForm
            lang={lang}
            seed={seed}
            point={point}
            onChanged={onChanged}
            onDone={onClose}
            onPreview={onWeatherPreview}
          />
        ) : null}
        {step === 'burn' ? (
          <FireForm
            lang={lang}
            seed={seed}
            point={point}
            minute={minute}
            onChanged={onChanged}
            onDone={onClose}
            onPreview={onFirePreview}
          />
        ) : null}
        {step === 'build' ? (
          <BuildForm
            lang={lang}
            seed={seed}
            point={point}
            ideas={raisingIdeas}
            onChanged={onChanged}
            onDone={onClose}
          />
        ) : null}
      </div>
    </>
  );
}
