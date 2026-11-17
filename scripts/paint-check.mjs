#!/usr/bin/env node
/**
 * The brush, driven by a real pointer on a real map.
 *
 * The stroke is not a form field: it is what the hand draws, read off the canvas
 * by the engine's own pointer bookkeeping and turned into ground by the same
 * functions the server applies. So the only honest test of "can the ground be
 * painted?" is a browser pressing, dragging and confirming it — and then asking
 * the server what the world now holds.
 *
 * This script signs in through the API, opens the world menu on the map, presses
 * its ground act — which puts the map in *editor mode*, the brush in the hand —
 * paints two strokes (a dig and a raise), reads the footprint the panel reports
 * and the water the world says the stroke will hold, applies them, and then
 * checks the **state** the server returns: the record carries the tiles the hand
 * painted, the depth it chose and its mode — or the run is a failure and the
 * process exits non-zero.
 *
 * The tool is a *mode*, not a form (session 66): there is no per-stroke
 * confirmation and no `.act-form`. What the harness drives is what a player has —
 * the menu's entry, the editor's own chips and sliders, the brush on the canvas,
 * the single Apply — and every selector is a `data-` attribute so a translation
 * cannot break the run.
 *
 *   node scripts/paint-check.mjs --url http://127.0.0.1:5173/?preview=1 \
 *     --login email:password --out docs/verification/brush-painted-1600.png
 *
 *   # a phone, where the stroke begins with a held finger instead of a press
 *   node scripts/paint-check.mjs ... --mobile --out docs/verification/brush-390.png
 */
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const flag = (name) => args.includes(`--${name}`);

// The game, not `?preview=1`: the preview draws the planet without the state a
// session loads (the moved ground, the fronts, the band), so a stroke drawn on it
// is a stroke drawn on a world the screen cannot see — the hand digs into a river
// the map has just been told is meadow. This harness paints in the world.
const url = opt('url', 'http://127.0.0.1:5173/');
const out = resolve(opt('out', 'docs/verification/brush-painted.png'));
const width = Number(opt('w', 1600));
const height = Number(opt('h', 1000));
const zoom = opt('zoom', null);
const mobile = flag('mobile');
const login = opt('login', null);
// Where the menu is asked, as a fraction of the canvas: the middle of the screen
// is the tile in front of the camera, and the stroke is drawn around it.
const atX = Number(opt('at-x', 0.5));
const atY = Number(opt('at-y', 0.55));
// The stroke, in screen pixels from the point that asked the menu.
const dx = Number(opt('dx', 260));
const dy = Number(opt('dy', 90));
const depth = Number(opt('depth', 2));
const spread = Number(opt('spread', 16));
const radius = opt('radius', null);
// Which end of the act: `dig` takes the ground away, `raise` piles it up.
/** The seven verbs, in the order the form shows them. */
const VERBS = ['dig', 'raise', 'level', 'fill', 'smooth', 'pour', 'drain'];
const modes = (opt('modes', 'dig,raise')).split(',').map((m) => m.trim()).filter(Boolean);
for (const m of modes) {
  if (!VERBS.includes(m)) throw new Error(`--modes ${m}: the tool has ${VERBS.join(', ')}`);
}

mkdirSync(dirname(out), { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--ignore-gpu-blocklist',
    // The Pi has no GPU a browser may use, so the map there is rasterised by
    // SwiftShader — slow, but the picture is the picture. The build host has
    // GPUs, and on it the run must be the run a player has: `AIS_HARNESS_GL=gpu`.
    ...(process.env.AIS_HARNESS_GL === 'gpu'
      ? ['--enable-gpu', '--use-gl=angle', '--use-angle=gl']
      : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
  ],
});
const context = await browser.newContext({
  viewport: { width, height },
  deviceScaleFactor: 1,
  isMobile: mobile,
  hasTouch: mobile,
});
const errors = [];
// Every act the form sends, with the world's own answer: a refusal is the
// sentence that has to be read, not the number.
const answers = [];
const watch = (page) => {
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('response', async (res) => {
    const req = res.request();
    if (req.method() !== 'POST' || !res.url().includes('/api/world/ground')) return;
    const body = await res.text().catch(() => '');
    answers.push({ status: res.status(), body: body.slice(0, 300) });
  });
};

let page = await context.newPage();
watch(page);

if (!login) throw new Error('--login email:password is required: the brush is a hand of the world');
const [email, password] = login.split(':');
await page.goto(new URL(url).origin, { waitUntil: 'domcontentloaded', timeout: 120_000 });
const signed = await page.evaluate(
  async ([mail, pass]) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email: mail, password: pass }),
    });
    return res.ok ? res.status : `HTTP ${res.status}`;
  },
  [email, password],
);
if (signed !== 200) throw new Error(`login failed: ${signed}`);
await page.close();
page = await context.newPage();
watch(page);
await page.addInitScript(() => {
  try { localStorage.setItem('ais.tutorial', 'done'); } catch { /* private mode */ }
});
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120_000 });
await page.waitForFunction(() => !!window.__ais, null, { timeout: 240_000 });
if (zoom) await page.evaluate((z) => window.__ais.setZoomLevel(z), zoom);
// The ground is painted where the world begins, which is dry by the spawn's own
// criteria (a stroke needs ground a hand can stand on): the camera is put on the
// spawn tile, and the stroke is drawn around the middle of the screen.
if (opt('focus-spawn', 'true') === 'true') {
  await page.evaluate(() => {
    const e = window.__ais;
    if (e.spawn) e.focus(e.spawn.x, e.spawn.y, undefined, true);
  });
}
await page.waitForTimeout(2500);

await page.waitForSelector('canvas', { timeout: 180_000 });

/**
 * The map must be drawing the ground the world holds, before a stroke is drawn
 * on it.
 *
 * Two records of "what the ground is" exist — the server's and the map's — and a
 * stroke validates against the first while the hand aims with the second. When
 * they disagree the act is refused for water the player was looking at as
 * meadow, which is a dead end. So the two are compared here, and a mismatch ends
 * the run with the sentence that says which world each is looking at.
 */
const serverGround = await page.evaluate(async () => {
  const res = await fetch('/api/world/state', { credentials: 'include' });
  if (!res.ok) return { error: `HTTP ${res.status}` };
  const st = await res.json();
  return { count: Array.isArray(st.ground) ? st.ground.length : 0 };
});
if (serverGround.error) throw new Error(`the state did not answer: ${serverGround.error}`);
let mapGround = 0;
for (let i = 0; i < 120; i++) {
  mapGround = await page.evaluate(() => window.__ais.movedGround?.length ?? 0);
  if (mapGround === serverGround.count) break;
  await page.waitForTimeout(500);
}
if (mapGround !== serverGround.count) {
  throw new Error(
    `the map draws ${mapGround} moved grounds and the world holds ${serverGround.count}: `
    + 'the stroke would be painted on a world the screen cannot see',
  );
}

const canvas = await page.locator('canvas').first().boundingBox({ timeout: 60_000 });
if (!canvas) throw new Error('no canvas on the page');
const px = canvas.x + canvas.width * atX;
const py = canvas.y + canvas.height * atY;

/**
 * Press a control by pressing it in the page.
 *
 * Playwright's click waits for the element to hold still across two frames; on
 * a software rasteriser a menu that fades in never gets there, and a control can
 * be perfectly pressable while it waits. The press is the page's own.
 */
async function press(selector, index = 0) {
  const el = page.locator(selector).nth(index);
  await el.waitFor({ state: 'attached', timeout: 60_000 });
  await el.evaluate((node) => node.click());
}

/**
 * Set one of the editor's ranges by the name it carries.
 *
 * React tracks an input's value through its own property descriptor, so assigning
 * `el.value` leaves the component convinced nothing changed. Running the native
 * setter and then saying `input` is what a hand on the slider does.
 */
async function setSlider(name, value) {
  const slider = page.locator(`[data-slider="${name}"]`).first();
  if (!(await slider.count())) return;
  await slider.evaluate((el, v) => {
    const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    set.call(el, String(v));
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
}

/**
 * Open the world menu on a point of the map.
 *
 * A mouse asks the question with its right button; a phone has none, so the
 * question is a finger held still. That has to be a *real* touch: the engine
 * captures the pointer and starts its own hold timer, and a synthetic
 * `PointerEvent` cannot be captured (the capture throws and the hold never
 * starts). So on a phone the press is dispatched through CDP, which Chromium
 * turns into the pointer events a finger really makes.
 */
async function openMenu(x, y) {
  if (mobile) {
    const cdp = await context.newCDPSession(page);
    // A press that arrives as the second half of a double tap is a *centre the
    // camera*, not a question, and the engine drops it on purpose. So the press
    // is retried, after a pause long enough for the tap window to close.
    for (let i = 0; i < 3; i++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart', touchPoints: [{ x, y, id: 1, radiusX: 6, radiusY: 6, force: 1 }],
      });
      await page.waitForTimeout(1000);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      const open = await page.locator('.world-menu').count();
      if (open) break;
      await page.waitForTimeout(700);
    }
  } else {
    await page.mouse.click(x, y, { button: 'right' });
  }
  // *Attached*, not *visible*: a menu that fades in never holds still across two
  // frames on a software rasteriser, and this harness has waited for pixels that
  // were already there before (session 39). The press below is the page's own.
  await page.waitForSelector('.world-menu', { state: 'attached', timeout: 30_000 });
}


const found = [];

/**
 * An editor verb, pressed by the name it carries.
 *
 * The five verbs are one keystroke each in the interface (`1`–`5`); the harness
 * presses the chip, because that is the control a player with a mouse uses.
 */
async function chooseVerb(mode) {
  const chip = page.locator(`[data-verb="${mode}"]`).first();
  if (!(await chip.count())) throw new Error(`${mode}: the editor offers no such verb`);
  await chip.evaluate((node) => node.click());
  await page.waitForTimeout(150);
}

/**
 * The footprint the panel reports, as a number of tiles.
 *
 * Read from the editor's own read row — the line that also says the height
 * before → after, the plane and the area — so the number the harness compares
 * with the record is the number the player was shown.
 */
async function paintedTiles() {
  const row = page.locator('.ground-editor .ge-read-row').first();
  if (!(await row.count())) return 0;
  const text = await row.innerText().catch(() => '');
  // "<n> tiles · <m> m²": the tiles count is the first number of the three
  // groups the row shows, and the thousands separator is the page's own.
  const m = text.replace(/[.\u00a0\u202f ]/g, '').match(/(\d+)\s*(tiles|tassell|caselle|casell)/i);
  return m ? Number(m[1]) : 0;
}

/**
 * Ground a stroke can be drawn on, asked of the engine.
 *
 * A stroke needs tiles a hand can paint, and the camera is looking at a screen
 * whose middle may be water or a cliff; so the hand asks the engine's own
 * `hitAt` — the same answer the menu is built from — instead of assuming the
 * middle of the screen is land. Water is no longer a refusal (session 66), but it
 * is still a place where a stroke should be *looked at* before it is painted.
 */
async function drySpots() {
  // A spot is dry when the ground the whole act would cover is: the brush is a
  // disc of `radius` tiles dragged along the stroke, and the act is refused if any
  // painted tile is water. The hand therefore asks the engine's own `hitAt` about
  // the disc, at five points along the stroke, with the projection the map uses.
  const reach = Math.max(1, Number(radius ?? 2)) + 1;
  return page.evaluate(([want, sx, sy, phone]) => {
    const e = window.__ais;
    const rect = e.canvas().getBoundingClientRect();
    const z = e.zoom || 1;
    const dry = (cx, cy) => {
      for (let a = -want; a <= want; a++) {
        for (let b = -want; b <= want; b++) {
          if (a * a + b * b > want * want + want) continue;
          const h = e.hitAt(cx + (a - b) * 32 * z, cy + (a + b) * 16 * z);
          if (!h || h.water) return false;
        }
      }
      return true;
    };
    const out = [];
    const any = [];
    // A phone's act sheet is anchored to the bottom edge (54 vh), so the ground a
    // finger can paint is the part of the map above it: the stroke is looked for
    // there, never under the sheet, where no press can begin.
    for (let gy = phone ? 0.20 : 0.28; gy <= (phone ? 0.42 : 0.76); gy += 0.04) {
      for (let gx = 0.24; gx <= 0.76; gx += 0.04) {
        const cx = rect.left + rect.width * gx;
        const cy = rect.top + rect.height * gy;
        // The point must be the *map*: a phone's header, its rail and its act
        // sheet are DOM over the canvas, and a press that lands on one of them
        // never reaches the engine. `hitAt` answers about the world, not about
        // what the browser put on top of it.
        const top = document.elementFromPoint(cx, cy);
        if (top && top.tagName !== 'CANVAS') continue;
        let ok = true;
        for (let t = 0; t <= 1.0001; t += 0.25) {
          if (!dry(cx + sx * t, cy + sy * t)) { ok = false; break; }
        }
        const hit = e.hitAt(cx, cy);
        if (!hit) continue;
        const spot = { x: cx, y: cy, tile: [hit.x, hit.y] };
        // Dry ground is tried first because it is the ordinary case, but it is no
        // longer the *only* case: a hand may work a bed (session 66), and a
        // phone's smaller window can hold nothing but shore. What must never
        // happen is a stroke drawn where the engine has no tile at all.
        if (!ok) { any.push(spot); continue; }
        out.push(spot);
      }
    }
    return out.length ? out : any;
  }, [reach, dx, dy, mobile]);
}

/**
 * One stroke, one act.
 *
 * There is no `wet` outcome any more: a stroke that reaches water is taken and
 * the editor says what the water did with it (session 66). What can still send
 * the hand elsewhere is the world's own cooldown on a place.
 */
async function attempt(mode, spot) {
  await openMenu(spot.x, spot.y);
  // The entry the menu offers for the ground, pressed by the act it names — not
  // by a label, which changes with the language. It puts the map in editor mode:
  // from here every press on the map is a stroke until the mode is left.
  await press('[data-act="dig"]');
  await page.waitForSelector('.ground-editor', { state: 'attached', timeout: 60_000 });
  // The verb chosen the way a player chooses it — the chip that names the act,
  // and the sliders by their own names. The rows below the brush are the ones the
  // verb actually reads: a levelling has no depth and no distance, a rake has a
  // strength instead.
  if (!VERBS.includes(mode)) throw new Error(`${mode}: not a verb of the tool`);
  await chooseVerb(mode);
  await setSlider('brush', radius ?? 2);
  if (mode === 'dig' || mode === 'raise') {
    await setSlider('depth', depth);
    await setSlider('spread', spread);
  } else if (mode === 'fill') {
    await setSlider('spread', spread);
  } else if (mode === 'smooth') {
    await setSlider('strength', 0.6);
  }
  await page.waitForTimeout(300);

  // The stroke: a press on the map, a drag, a lift. On a phone the press is a
  // held finger, because a drag that was meant to look around still pans.
  if (mobile) {
    // A phone's stroke begins with a held finger: the press is held still before
    // it travels, which is what tells a stroke apart from a pan. The pointer is
    // the harness's own (the engine treats a press in the hand as a stroke
    // whatever asked for it), so the hold is what is reproduced here.
    await page.mouse.move(spot.x, spot.y);
    await page.mouse.down();
    await page.waitForTimeout(900);
  } else {
    await page.mouse.move(spot.x, spot.y);
    await page.mouse.down();
  }
  const steps = 12;
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(spot.x + (dx * i) / steps, spot.y + (dy * i) / steps);
    await page.waitForTimeout(25);
  }
  await page.mouse.up();
  await page.waitForTimeout(800);

  const tiles = await paintedTiles();
  if (tiles <= 0) throw new Error(`${mode}: the stroke painted nothing (the editor still says there is no stroke)`);

  // The footprint must be on the map when the shot is taken: a preview nobody
  // can see is not a preview, and the harness refuses to photograph nothing.
  await page.waitForFunction(() => {
    const p = window.__ais && window.__ais.groundPreview;
    return !!p && Array.isArray(p.cells) && p.cells.length >= 2;
  }, null, { timeout: 30_000 }).catch(() => {});
  const onMap = await page.evaluate(() => {
    const p = window.__ais && window.__ais.groundPreview;
    return p && Array.isArray(p.cells) ? p.cells.length / 2 : 0;
  });
  if (onMap <= 0) throw new Error(`${mode}: the editor says ${tiles} tiles but the map is not showing the footprint`);

  // The water the world says this stroke will hold, read off the editor's own
  // line. It is the second thing the mode adds: the hand learns what the ground
  // will do before it presses, and the harness records the sentence it read.
  const water = await page.locator('.ground-editor .ge-water').first().innerText().catch(() => '');

  // The shot is of the footprint before the act: the hole the hand painted, the
  // ground the same matter will be laid on, the water the world says it will
  // hold, and the numbers the editor promises.
  const shotFile = out.replace(/\.png$/, `-${mode}.png`);
  await page.screenshot({ path: shotFile, timeout: 180_000 }).catch(async () => {
    const cdp = await context.newCDPSession(page);
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(shotFile, Buffer.from(shot.data, 'base64'));
  });

  // Apply: one press. Entering the mode was the confirmation, so the button acts.
  await press('[data-apply]');
  await page.waitForTimeout(4000);
  const msg = await page.locator('.ground-editor .act-msg').first().innerText().catch(() => '');
  const answer = answers[answers.length - 1];
  const ok = (!answer || answer.status === 200 || answer.status === 201) && !!msg;
  if (ok) {
    // The record the act made, read back from the world: the verb, the footprint
    // the map drew, and the numbers that verb works with. A levelling carries
    // the plane it read, a rake its strength and the bias that keeps it from
    // creating matter — a record without them is a different act.
    const after = await page.evaluate(async () => {
      const res = await fetch('/api/world/state', { credentials: 'include' });
      return res.ok ? res.json() : { ground: [] };
    });
    const rec = (after.ground ?? []).at(-1);
    if (!rec) throw new Error(`${mode}: the world took the act but kept no record of it`);
    if ((rec.mode ?? 'dig') !== mode) throw new Error(`${mode}: the world recorded "${rec.mode}" instead`);
    if (!Array.isArray(rec.cells) || rec.cells.length / 2 !== tiles) {
      throw new Error(`${mode}: the record keeps ${(rec.cells ?? []).length / 2} tiles, the editor painted ${tiles}`);
    }
    if ((mode === 'level' || mode === 'fill') && typeof rec.planeM !== 'number') {
      throw new Error(`${mode}: the record does not say which plane it read`);
    }
    if (mode === 'smooth' && (typeof rec.strength !== 'number' || typeof rec.biasM !== 'number')) {
      throw new Error('smooth: the record does not say how hard it raked, nor the bias that conserves it');
    }
    return { ok: true, tiles, spot, msg, onMap, water, rec };
  }
  // The ground of one place settles before the next act there: a minute of the
  // world, not a refusal — the hand waits it out and paints. (Water is no longer
  // a refusal: session 66 replaced `409 SHIFT_UNDERWATER` with a measurement, so
  // a stroke that reaches a shore is taken and says what the water did.)
  const soon = !!answer && answer.status === 429 && /TOO_SOON/.test(answer.body);
  await leaveEditor();
  if (soon) {
    const minutes = Number((answer.body.match(/"minutes":\s*(\d+)/) || [])[1] || 30);
    console.log(`  ${mode}: the material of this place is settling, ${minutes} simulated minutes to wait`);
    return { ok: false, soon: minutes, tiles };
  }
  throw new Error(`${mode}: the world did not take the act — ${answer ? `${answer.status} ${answer.body}` : 'no request'} — the editor says "${msg}"`);
}

/**
 * Leave the editor mode.
 *
 * The mode stays open after an act (that is the point of a mode), so the harness
 * leaves it the way a player does — the ✕ — before asking the menu again.
 */
async function leaveEditor() {
  const close = page.locator('.ground-editor [data-close]').first();
  if (await close.count()) await close.evaluate((node) => node.click()).catch(() => {});
  await page.waitForTimeout(400);
}

// The water verbs act on ground a previous act of the same run prepared: a pour
// into a bowl the run has just dug, a drain of the water that pour stood there.
// So the spot of a water act is the spot of the last act, never a fresh one.
let lastSpot = null;
for (const mode of modes) {
  const water = mode === 'pour' || mode === 'drain';
  const spots = water && lastSpot ? [lastSpot] : await drySpots();
  if (spots.length === 0) throw new Error('no dry ground on the screen: there is nothing here to paint');
  console.log(`${mode}: dry ground in ${spots.length} of the sampled places`);
  let taken = null;
  for (const spot of spots.slice(0, 12)) {
    const r = await attempt(mode, spot);
    if (r.ok) { taken = r; break; }
    if (r.soon) {
      // A simulated minute is a real second at speed 1: the wait is what the
      // world asks for, and the act is the same act afterwards.
      await page.waitForTimeout(r.soon * 1000 + 4000);
      const again = await attempt(mode, spot);
      if (again.ok) { taken = again; break; }
    }
  }
  if (!taken) throw new Error(`${mode}: no ground found around the camera for a stroke`);
  lastSpot = taken.spot;
  found.push({
    mode, tiles: taken.tiles, spot: taken.spot.tile, onMap: taken.onMap,
    planeM: taken.rec?.planeM ?? null, strength: taken.rec?.strength ?? null,
    biasM: taken.rec?.biasM ?? null, volumeM3: taken.rec?.volumeM3 ?? null,
    before: taken.rec ? null : null,
  });
  // Leave the mode, so the next act starts from the menu again.
  await leaveEditor();
}

// The state the world now holds: the record must carry the painted tiles.
const state = await page.evaluate(async () => {
  const res = await fetch('/api/world/state', { credentials: 'include' });
  return res.ok ? res.json() : { error: `HTTP ${res.status}` };
});
const shifts = (state.ground ?? state.shifts ?? []);
const painted = shifts.filter((s) => Array.isArray(s.cells) && s.cells.length >= 2);
const report = {
  out,
  viewport: { width, height, mobile },
  strokes: found,
  records: shifts.map((s) => ({
    id: s.id,
    mode: s.mode ?? 'dig',
    tiles: Array.isArray(s.cells) ? s.cells.length / 2 : 0,
    x: s.x,
    y: s.y,
    dropM: s.dropM,
  })),
  paintedRecords: painted.length,
  errors: errors.slice(0, 8),
};
console.log(JSON.stringify(report, null, 2));
await browser.close();

if (painted.length < found.length) {
  console.error(`FAILED: ${found.length} strokes drawn, ${painted.length} records carry a footprint`);
  process.exit(1);
}
const wrongMode = found.some((f) => !shifts.some((s) => (s.mode ?? 'dig') === f.mode && Array.isArray(s.cells)));
if (wrongMode) {
  console.error('FAILED: a stroke was drawn in a mode the world did not record');
  process.exit(1);
}
