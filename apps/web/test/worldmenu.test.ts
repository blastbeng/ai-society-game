import { describe, expect, it } from 'vitest';
import { FIRE, fireReach, type BiomeId, type Fire, type GroundShift } from '@ais/world';
import { fireAt, forcingAt, shiftAt, type WorldHit } from '../src/render/hit';
import { MENU_GAP_PX, menuSections, menuSubtitle, menuTitle, placeMenu, type MenuBody } from '../src/ui/worldMenu';

/**
 * The world answers where the hand points.
 *
 * Three things are pinned here, and each of them was a real question while the
 * context menu was being written: *what* the world has under the pointer (the
 * hit tests, which must agree with the geometry the map draws), *what* is
 * offered for it (an act that cannot be taken here is shown and explained, never
 * silently missing), and *in what words* (the two languages, and not the ones
 * that were rejected: nothing is "pushed" any more).
 */
const SEED = 20_260_315;

const hit = (over: Partial<WorldHit> = {}): WorldHit => ({
  x: 10,
  y: -4,
  level: 3,
  height: 62,
  biome: 'forest' as BiomeId,
  water: false,
  bodyId: null,
  fireId: null,
  shiftId: null,
  forcingId: null,
  clientX: 100,
  clientY: 200,
  avoid: null,
  ...over,
});

const woman = (over: Partial<MenuBody> = {}): MenuBody => ({
  id: 'body-7',
  sex: 'female',
  ageYears: 34.6,
  alive: true,
  ...over,
});

const fire = (over: Partial<Fire> = {}): Fire => ({
  id: 'fire-1',
  x: 10,
  y: -4,
  tick: 100,
  dx: 1,
  dy: 0,
  windSpeed: 4,
  radii: new Array(FIRE.SECTORS).fill(5),
  until: null,
  by: 'someone',
  ...over,
});

const shift = (over: Partial<GroundShift> = {}): GroundShift => ({
  id: 'shift-1',
  x: 10,
  y: -4,
  radiusTiles: 6,
  dropM: 4,
  spreadTiles: 8,
  tick: 0,
  by: 'someone',
  ...over,
});

const none = { fire: false, ground: false, weather: false };

describe('what the world has under the pointer', () => {
  it('finds the front that is burning on the tile, and only that one', () => {
    expect(fireAt([fire()], 10, -4)).toBe('fire-1');
    // A tile just inside the scar the map paints is the same fire.
    expect(fireAt([fire()], 10 + Math.floor(fireReach(fire())), -4)).toBe('fire-1');
    expect(fireAt([fire()], 200, 200)).toBeNull();
  });

  it('does not offer to put out a fire that has already gone', () => {
    // Its scar is a fact of the world: what grows back on it is not the hand's.
    expect(fireAt([fire({ until: 400 })], 10, -4)).toBeNull();
  });

  it('finds the moved ground in its hole and in its heap', () => {
    expect(shiftAt([shift()], SEED, 10, -4)).toBe('shift-1');
    expect(shiftAt([shift()], SEED, 0, 0)).toBeNull();
    expect(shiftAt([], SEED, 10, -4)).toBeNull();
  });

  it('prefers the disc of weather to the planet, and the planet when it is all there is', () => {
    const local = { id: 'local', x: 10, y: -4, radiusTiles: 12 };
    const planet = { id: 'planet', x: 0, y: 0, radiusTiles: null };
    expect(forcingAt([planet, local], 12, -4)).toBe('local');
    expect(forcingAt([planet, local], 900, 900)).toBe('planet');
    expect(forcingAt([], 10, -4)).toBeNull();
  });
});

describe('what the menu offers for it', () => {
  it('names the person and offers the hand a person can be offered', () => {
    const sections = menuSections({ hit: hit({ bodyId: 'body-7' }), lang: 'en', body: woman(), following: false, undo: none });
    expect(sections.map((s) => s.id)).toEqual(['who', 'place']);
    expect(sections[0].entries.map((e) => e.act)).toEqual(['talk', 'follow', 'giftFood', 'giftWater', 'sheet']);
    expect(sections[0].entries.every((e) => e.reason === null)).toBe(true);
    // The acts on the place are always there, so a menu never looks empty: a
    // spark, the ground, the air of a place, the weather that travels, the
    // matter that arrives from outside the world, the ground that breaks along a
    // line, and the matter that arrives from **below**.
    expect(sections[1].entries.map((e) => e.act))
      .toEqual(['burn', 'dig', 'weather', 'storm', 'meteor', 'quake', 'erupt']);
  });

  it('says why the dead cannot be spoken to instead of hiding the entry', () => {
    const sections = menuSections({
      hit: hit({ bodyId: 'body-7' }), lang: 'en', body: woman({ alive: false }), following: false, undo: none,
    });
    const who = sections[0].entries;
    expect(who.find((e) => e.act === 'talk')?.reason).toBe('the person is dead');
    expect(who.find((e) => e.act === 'giftFood')?.reason).toBe('the person is dead');
    // The sheet of a corpse is still worth opening, and the camera still follows.
    expect(who.find((e) => e.act === 'sheet')?.reason).toBeNull();
    expect(who.find((e) => e.act === 'follow')?.reason).toBeNull();
  });

  it('turns follow into release when the camera already holds that body', () => {
    const sections = menuSections({ hit: hit({ bodyId: 'body-7' }), lang: 'en', body: woman(), following: true, undo: none });
    expect(sections[0].entries.map((e) => e.act)).toEqual(['talk', 'release', 'giftFood', 'giftWater', 'sheet']);
  });

  it('explains that water does not burn rather than offering a spark that is refused', () => {
    const sections = menuSections({ hit: hit({ water: true }), lang: 'en', body: null, following: false, undo: none });
    const burn = sections[0].entries.find((e) => e.act === 'burn');
    expect(burn?.reason).toBe('water does not burn');
    expect(sections[0].entries.find((e) => e.act === 'dig')?.reason).toBeNull();
  });

  it('offers to take back only what is there and only what this hand may take back', () => {
    const withRecords = hit({ fireId: 'fire-1', shiftId: 'shift-1', forcingId: 'local' });
    const mine = menuSections({ hit: withRecords, lang: 'en', body: null, following: false, undo: { fire: true, ground: true, weather: true } });
    expect(mine.at(-1)?.id).toBe('undo');
    expect(mine.at(-1)?.entries.map((e) => e.act)).toEqual(['unfire', 'unground', 'unforce']);

    const notMine = menuSections({ hit: withRecords, lang: 'en', body: null, following: false, undo: none });
    expect(notMine.map((s) => s.id)).toEqual(['place']);
  });

  it('has no undo section when the place has nothing to take back', () => {
    const sections = menuSections({ hit: hit(), lang: 'en', body: null, following: false, undo: { fire: true, ground: true, weather: true } });
    expect(sections.map((s) => s.id)).toEqual(['place']);
  });
});

describe('where the menu stands', () => {
  const viewport = { width: 1600, height: 1000 };
  const size = { width: 260, height: 320 };

  it('stands beside the point, never on the thing it is about', () => {
    const at = placeMenu({ x: 400, y: 300 }, size, viewport);
    // Clear of the pointer on both axes: the person or the tile stays visible
    // while the answer about it is open.
    expect(at.left).toBeGreaterThanOrEqual(400 + MENU_GAP_PX);
    expect(at.top).toBeGreaterThanOrEqual(300 + MENU_GAP_PX);
  });

  it('stands clear of the whole body it was asked about', () => {
    // A body is ~140 px tall at follow zoom and the pointer lands on its chest:
    // an offset from the pointer alone would still cover the head and the feet.
    const body = { x: 760, y: 380, width: 34, height: 145 };
    const at = placeMenu({ x: 777, y: 452 }, size, viewport, { avoid: body });
    expect(at.left).toBeGreaterThanOrEqual(body.x + body.width);
    // And it is centred on the body, not pinned to the point of the click.
    expect(Math.abs(at.top + size.height / 2 - (body.y + body.height / 2))).toBeLessThan(1);
  });

  it('crosses to the left of the body when the right side has no room', () => {
    const body = { x: 1330, y: 380, width: 34, height: 145 };
    const at = placeMenu({ x: 1347, y: 452 }, size, viewport, { avoid: body });
    expect(at.left + size.width).toBeLessThanOrEqual(body.x);
  });

  it('opens above the finger on a phone, centred on it', () => {
    const phone = { width: 390, height: 844 };
    const at = placeMenu({ x: 195, y: 600 }, { width: 370, height: 300 }, phone, { above: true });
    expect(at.top + 300).toBeLessThanOrEqual(600);
    expect(at.left + 185).toBeGreaterThanOrEqual(194);
    expect(at.left + 185).toBeLessThanOrEqual(196);
    // Near the top there is no room above: it falls back below the point.
    const high = placeMenu({ x: 195, y: 120 }, { width: 370, height: 300 }, phone, { above: true });
    expect(high.top).toBeGreaterThanOrEqual(120);
  });

  it('crosses to the other side of the point when that side has no room', () => {
    const nearRight = placeMenu({ x: 1590, y: 300 }, size, viewport);
    expect(nearRight.left + size.width).toBeLessThanOrEqual(1590);
    expect(nearRight.left).toBeGreaterThanOrEqual(10);
    const nearBottom = placeMenu({ x: 400, y: 990 }, size, viewport);
    expect(nearBottom.top + size.height).toBeLessThanOrEqual(990);
    expect(nearBottom.top).toBeGreaterThanOrEqual(10);
  });

  it('never leaves the window, even on a phone at the very corner', () => {
    const phone = { width: 390, height: 844 };
    for (const pointer of [{ x: 0, y: 0 }, { x: 390, y: 844 }, { x: 5, y: 840 }]) {
      const at = placeMenu(pointer, { width: 370, height: 300 }, phone);
      expect(at.left).toBeGreaterThanOrEqual(10);
      expect(at.top).toBeGreaterThanOrEqual(10);
      expect(at.left + 370).toBeLessThanOrEqual(phone.width);
      expect(at.top + 300).toBeLessThanOrEqual(phone.height);
    }
  });
});

describe('the words of the menu', () => {
  it('names the body physically: the world\'s name when it gave one, a sex and an age always', () => {
    expect(menuTitle({ hit: hit(), lang: 'en', body: woman() })).toBe('Female · 34 years');
    expect(menuTitle({ hit: hit(), lang: 'it', body: woman() })).toBe('Femmina · 34 anni');
    expect(menuTitle({ hit: hit(), lang: 'en', body: woman({ alive: false }) })).toBe('Dead · Female · 34 years');
  });

  it('names a place by its biome and puts the metres and the tile in the second line', () => {
    expect(menuTitle({ hit: hit(), lang: 'en', body: null })).toBe('Temperate forest');
    expect(menuSubtitle({ hit: hit(), lang: 'en', body: null })).toBe('62 m · 10, -4');
    expect(menuSubtitle({ hit: hit({ water: true }), lang: 'en', body: null })).toContain('under water');
    // A body is named, or is honestly said to have no name: the engine's key is
    // never what the menu reads out.
    expect(menuSubtitle({ hit: hit({ bodyId: 'body-7' }), lang: 'en', body: woman() }))
      .toBe('not named yet · 62 m · 10, -4');
    expect(menuSubtitle({ hit: hit({ bodyId: 'body-7' }), lang: 'it', body: woman({ name: 'Aru' }) }))
      .toBe('62 m · 10, -4');
    expect(menuTitle({ hit: hit(), lang: 'en', body: woman({ name: 'Aru' }) })).toBe('Aru · Female · 34 years');
    expect(menuTitle({ hit: hit(), lang: 'it', body: woman({ name: 'Aru' }) })).toBe('Aru · Femmina · 34 anni');
  });

  it('does not speak of pushing the air any more, in either language', () => {
    const labels = (lang: 'en' | 'it'): string[] => {
      const sections = menuSections({
        hit: hit({ bodyId: 'body-7', fireId: 'f', shiftId: 's', forcingId: 'w' }),
        lang,
        body: woman(),
        following: false,
        undo: { fire: true, ground: true, weather: true },
      });
      return sections.flatMap((s) => [s.title, ...s.entries.map((e) => e.label)]);
    };
    for (const lang of ['en', 'it'] as const) {
      const all = labels(lang);
      expect(all.length).toBeGreaterThan(0);
      expect(all.every((line) => line.trim().length > 0)).toBe(true);
      // The wording the player rejected: a hand does not "push the air".
      expect(all.join(' ')).not.toMatch(/\bpush|sping/i);
    }
    // And the three acts say what they do, each in its own words.
    expect(labels('en')).toContain('Light a fire here');
    expect(labels('en')).toContain('Change the weather here');
    expect(labels('it')).toContain('Accendi un fuoco qui');
  });
});
