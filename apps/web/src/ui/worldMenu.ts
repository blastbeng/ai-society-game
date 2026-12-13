import { biomeLabel, dict, type Lang } from '../i18n';
import type { WorldHit } from '../render/hit';

/**
 * What the world offers when a hand points at it.
 *
 * The menu is not a form: it is the world answering a question — *what is here,
 * and what can I do about it* — so its content is derived from the hit alone,
 * never from a section of the interface the player happens to have open. An act
 * that cannot be taken in this place is **shown and explained**, not hidden: a
 * button that disappears teaches nothing, and a player who right-clicks water
 * and finds no fire has to be told why.
 *
 * Pure on purpose. The screen decides where the menu stands; this decides what
 * is in it, and a test can ask without a browser.
 */
export type MenuAct =
  | 'talk' | 'follow' | 'release' | 'giftFood' | 'giftWater' | 'sheet'
  | 'burn' | 'dig' | 'weather' | 'storm' | 'meteor' | 'quake' | 'erupt' | 'build'
  | 'unfire' | 'unground' | 'unforce' | 'unorder';

export type MenuTone = 'talk' | 'act' | 'undo';

export interface MenuEntry {
  act: MenuAct;
  label: string;
  /** Why the world would refuse it here; null when it can be done. */
  reason: string | null;
  tone: MenuTone;
}

export interface MenuSection {
  id: 'who' | 'place' | 'undo';
  title: string;
  entries: MenuEntry[];
}

/** The body under the pointer, as the menu needs it: nothing cultural. */
export interface MenuBody {
  id: string;
  sex: 'female' | 'male';
  ageYears: number;
  alive: boolean;
  /** The name the world gave it, when it has one. Never shown as the id. */
  name?: string | null;
}

export interface MenuInput {
  hit: WorldHit;
  lang: Lang;
  body: MenuBody | null;
  /** The camera is already holding that body. */
  following: boolean;
  /**
   * The records this hand may take back. The world keeps the same rule the
   * server keeps: the author of a record, or an administrator.
   */
  undo: { fire: boolean; ground: boolean; weather: boolean; order: boolean };
  /**
   * Whether the band holds any idea at all that raises matter. A hand cannot ask
   * for a thing nobody has worked out: the act is shown and explained, never
   * invented by the screen.
   */
  holdsBuild: boolean;
}

/** The sections of the menu, in the order they are read. */
export function menuSections({ hit, lang, body, following, undo, holdsBuild }: MenuInput): MenuSection[] {
  const t = dict(lang);
  const sections: MenuSection[] = [];

  if (body) {
    const dead = body.alive ? null : t.actDeadReason;
    sections.push({
      id: 'who',
      title: t.menuWho,
      entries: [
        { act: 'talk', label: body.sex === 'female' ? t.actTalkHer : t.actTalkHim, reason: dead, tone: 'talk' },
        { act: following ? 'release' : 'follow', label: following ? t.releaseFollow : t.follow, reason: null, tone: 'talk' },
        { act: 'giftFood', label: t.giveFood, reason: dead, tone: 'talk' },
        { act: 'giftWater', label: t.giveWater, reason: dead, tone: 'talk' },
        { act: 'sheet', label: t.actSheet, reason: null, tone: 'talk' },
      ],
    });
  }

  sections.push({
    id: 'place',
    title: t.menuPlace,
    entries: [
      // A spark on water is refused by the world; saying so here is the same
      // answer, one click earlier.
      { act: 'burn', label: t.actLightFire, reason: hit.water ? t.actWaterReason : null, tone: 'act' },
      { act: 'dig', label: t.actMoveGround, reason: null, tone: 'act' },
      { act: 'weather', label: t.actChangeWeather, reason: null, tone: 'act' },
      // Weather that travels: what the same air does when its centre moves.
      { act: 'storm', label: t.actRaiseStorm, reason: null, tone: 'act' },
      // Matter from outside the world: a fall that moves the ground it strikes.
      { act: 'meteor', label: t.actCallFall, reason: null, tone: 'act' },
      // The ground breaking along a line: the same matter, moved in the other
      // geometry — one side down and the other up, along the grain of the place.
      { act: 'quake', label: t.actBreakGround, reason: null, tone: 'act' },
      // Matter from below: the one geometry whose ledger is open to the planet's
      // interior — a cone that comes up, a summit that falls back in, an apron.
      { act: 'erupt', label: t.actOpenVent, reason: null, tone: 'act' },
      // The one *indirect* way to build: a request written on the ground, answered
      // by a body that already knows how to raise this shape of thing. The act is
      // shown even when the band knows nothing, with the reason it cannot be asked
      // — a button that disappears teaches nothing.
      {
        act: 'build',
        label: t.actAskWork,
        reason: hit.water ? t.actBuildWet : (holdsBuild ? null : t.actNoIdea),
        tone: 'act',
      },
    ],
  });

  const back: MenuEntry[] = [];
  if (hit.fireId && undo.fire) back.push({ act: 'unfire', label: t.actPutOutFire, reason: null, tone: 'undo' });
  if (hit.shiftId && undo.ground) back.push({ act: 'unground', label: t.actPutGroundBack, reason: null, tone: 'undo' });
  if (hit.forcingId && undo.weather) back.push({ act: 'unforce', label: t.actUndoWeather, reason: null, tone: 'undo' });
  if (hit.orderId && undo.order) back.push({ act: 'unorder', label: t.actUnorder, reason: null, tone: 'undo' });
  if (back.length > 0) sections.push({ id: 'undo', title: t.menuUndo, entries: back });

  return sections;
}

/** The room the menu needs, and the room the window gives it. */
export interface Box {
  width: number;
  height: number;
}

/** A box with a place on the screen: the thing the question is about. */
export interface ScreenBox extends Box {
  x: number;
  y: number;
}

/** How far from the point the menu stands, so what was asked stays visible. */
export const MENU_GAP_PX = 14;

export interface PlaceOptions {
  gap?: number;
  /** The smallest distance an edge of the menu keeps from the edge of the window. */
  pad?: number;
  /**
   * The thing under the pointer. The menu stands beside it, never on it — an
   * answer that covers the person it names cannot be checked against the world.
   */
  avoid?: ScreenBox | null;
  /**
   * Stand *above* the point, centred on it. This is for a finger: on a phone the
   * menu opens where the hand is, and a menu under the hand is a menu whose
   * first entry is behind a fingertip.
   */
  above?: boolean;
}

/**
 * Where the menu stands, having been asked at a point.
 *
 * Never on top of the thing it is about: a menu that opens under the pointer
 * covers the very person it names, and the first thing a player does is close
 * it to see again. It stands beside the point — or, when the pointer found a
 * body, beside *the body*, clear of its whole drawn height — and where that
 * side would carry it out of the window it crosses to the other side. The
 * answer stays next to the question, and always inside the frame.
 */
export function placeMenu(
  pointer: { x: number; y: number },
  size: Box,
  viewport: Box,
  opts: PlaceOptions = {},
): { left: number; top: number } {
  const gap = opts.gap ?? MENU_GAP_PX;
  const pad = opts.pad ?? 10;
  const avoid = opts.avoid ?? null;
  const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(v, Math.max(lo, hi)));

  let left: number;
  let top: number;

  if (avoid) {
    // To the right of the body, or to its left, and vertically beside the
    // middle of it: whichever side has room for the whole menu.
    const toRight = avoid.x + avoid.width + gap;
    const toLeft = avoid.x - gap - size.width;
    if (toRight + size.width + pad <= viewport.width) left = toRight;
    else if (toLeft >= pad) left = toLeft;
    else left = pointer.x + gap;
    top = avoid.y + avoid.height / 2 - size.height / 2;
  } else if (opts.above) {
    left = pointer.x - size.width / 2;
    top = pointer.y - gap - size.height;
    if (top < pad) top = pointer.y + gap;
  } else {
    left = pointer.x + gap;
    if (left + size.width + pad > viewport.width) left = pointer.x - gap - size.width;
    top = pointer.y + gap;
    if (top + size.height + pad > viewport.height) top = pointer.y - gap - size.height;
  }

  return {
    left: clamp(left, pad, viewport.width - size.width - pad),
    top: clamp(top, pad, viewport.height - size.height - pad),
  };
}

/** What the menu is about, in one line: a person, or the place itself. */
export function menuTitle({ hit, lang, body }: Pick<MenuInput, 'hit' | 'lang' | 'body'>): string {
  const t = dict(lang);
  if (body) {
    const who = `${body.sex === 'female' ? t.female : t.male} · ${Math.floor(body.ageYears)} ${t.years}`;
    // The name the world gave comes first, when there is one: sex and age are
    // what a person is, a name is who they are.
    const named = body.name ? `${body.name} · ${who}` : who;
    return body.alive ? named : `${t.deadNow} · ${named}`;
  }
  return biomeLabel(hit.biome, lang);
}

/** The second line: what the place is, in metres and tiles. */
export function menuSubtitle({ hit, lang, body }: Pick<MenuInput, 'hit' | 'lang' | 'body'>): string {
  const t = dict(lang);
  const where = `${Math.round(hit.height)} m${hit.water ? ` · ${t.actWet}` : ''} · ${hit.x}, ${hit.y}`;
  if (!body) return where;
  if (!body.name) return `${t.unnamedPerson} · ${where}`;
  return where;
}
