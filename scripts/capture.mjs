#!/usr/bin/env node
/**
 * Verification screenshot runner. Uses the system Chromium (no browser download)
 * and the dev-only `window.__ais` hook to place the camera and the clock.
 *
 *   node scripts/capture.mjs --url http://127.0.0.1:5173/?preview=1 \
 *     --out docs/verification/spawn-1600.png --w 1600 --h 1000 --time 400
 */
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};

const url = opt('url', 'http://127.0.0.1:5173/?preview=1');
const out = resolve(opt('out', 'docs/verification/capture.png'));
const width = Number(opt('w', 1600));
const height = Number(opt('h', 1000));
const time = opt('time', null);
const x = opt('x', null);
const y = opt('y', null);
const level = opt('level', null);
const zoom = opt('zoom', null);
// Ground the hand moved, for a shot of what the map does with it:
// `--shift x,y,radius,dropM,spreadTiles,material[,mode]` (a dig by default). The
// preview page draws the planet and no state, so a record is the only way to see
// laid earth without a session — and the record is the same shape the server
// writes, which is what makes the shot a verification and not a mock.
const shift = opt('shift', null);
const wait = Number(opt('wait', 2500));
const mobile = opt('mobile', 'false') === 'true';
// A band of bodies only exists behind a session: `--login email:password` signs
// in through the real API before the shot is taken, so a screenshot can show the
// inhabitants and not just the planet.
const login = opt('login', null);
const select = opt('select', null);
const follow = opt('follow', null);
// The conversation with one body is a window of its own, opened from the sheet:
// `--talk` presses the sheet's own door, so the shot is of the window a player
// gets, not of a component mounted by a harness. `--talk-say "..."` then types a
// line and sends it, which is how a transcript (and the body's answer, or the
// deterministic fallback when the chain is off) appears in the shot.
const talk = opt('talk', 'false') === 'true';
const talkSay = opt('talk-say', null);
// A window of the game rather than the map: `--panel llm-providers` opens the
// model gateway over the world and shows that tab. It needs `--login`: the
// gateway is the master admin's, and the map behind it belongs to a world.
const panel = opt('panel', null);
// A drawer of the game rather than the map: `--drawer world` opens the World
// section from the rail. It needs `--login` (a drawer belongs to a session), and
// it is how a section of the interface gets a real-session screenshot instead of
// a harness mounting the component.
const drawer = opt('drawer', null);
const DRAWER_NAMES = {
  world: /^(world|mondo)$/i,
  chronicle: /^(chronicle|cronaca)$/i,
  codex: /^(codex)$/i,
  inhabitants: /^(inhabitants|abitanti)$/i,
  admin: /^(admin)$/i,
};

mkdirSync(dirname(out), { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    // Headless Chromium on the build host has no GPU: SwiftShader is the only
    // way to get a WebGL2 context there. On a machine with a GPU, drop the two
    // swiftshader flags and the same script renders on the GPU.
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
  ],
});
// One context for the whole run: `browser.newPage()` would make a fresh one
// every time, and the session cookie set by `--login` would not survive the page
// that signed in being closed.
const context = await browser.newContext({
  viewport: { width, height },
  deviceScaleFactor: 1,
  isMobile: mobile,
  hasTouch: mobile,
});
let page = await context.newPage();
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(String(e)));

if (login) {
  const [email, password] = login.split(':');
  const base = new URL(url).origin;
  await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 120_000 });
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
  // The session cookie is in this context; the page that signed in is where the
  // engine was already building its atlas, so it is closed rather than reused —
  // a second navigation from a page that is painting a full-screen tile world on
  // a software rasteriser can take longer than the navigation timeout.
  await page.close();
  page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
}
// The first-run controls card is dismissed for a verification shot: the shot is
// of the world, and the card is a one-time overlay, not content.
await page.addInitScript(() => {
  try { localStorage.setItem('ais.tutorial', 'done'); } catch { /* private mode */ }
});
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120_000 });
await page.waitForFunction(() => !!window.__ais, null, { timeout: 180_000 });
await page.evaluate(
  ([cx, cy, cl, ct, cz]) => {
    const e = window.__ais;
    if (cz) e.setZoomLevel(cz);
    if (cx !== null && cy !== null) e.focus(cx, cy, cl === null ? undefined : cl, true);
    if (ct !== null) e.freezeTime(ct);
  },
  [x === null ? null : Number(x), y === null ? null : Number(y), level === null ? null : Number(level), time === null ? null : Number(time), zoom === null ? null : Number(zoom)],
);

// The first-run card is a dismissal, not content: a verification shot shows the
// world, so it is closed when it is up.
const gotIt = page.getByRole('button', { name: /got it|ho capito/i });
if (await gotIt.count()) {
  await gotIt.first().click({ timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(600);
}
if (select || follow || talk) {
  // Wait for the band to reach the map, then act on a real body.
  await page.waitForFunction(
    () => window.__ais && window.__ais.setBodies !== undefined && window.__ais.bodies && window.__ais.bodies.size > 0,
    null,
    { timeout: 120_000 },
  );
  await page.evaluate(
    ([sel, fol]) => {
      const e = window.__ais;
      const id = fol || sel || [...e.bodies.keys()][0];
      if (id) e.selectBody(id);
      if (fol) e.followBody(fol);
    },
    [select, follow],
  );
  await page.waitForTimeout(600);
}
if (talk) {
  // The sheet's own door: words and matter live in a window of their own.
  await page.getByRole('button', { name: /^(talk|parla)$/i }).first().click({ timeout: 30_000 });
  await page.waitForSelector('.npc-chat', { timeout: 30_000 });
  await page.waitForTimeout(700);
  if (talkSay) {
    await page.locator('.npc-composer textarea').fill(talkSay);
    await page.locator('.npc-send').click({ timeout: 10_000 });
    // The answer is a model's or the body layer's: either way it lands in the
    // window, and the shot waits for the thread to grow by one turn.
    await page.waitForFunction(
      () => document.querySelectorAll('.npc-turn').length >= 1
        && !document.querySelector('.npc-bubble.pending'),
      null,
      { timeout: 90_000 },
    ).catch(() => {});
    await page.waitForTimeout(900);
  }
}

if (drawer) {
  // The rail is the only way in: a section is what a player opens, not a route.
  const wanted = DRAWER_NAMES[drawer];
  if (!wanted) throw new Error(`unknown drawer: ${drawer}`);
  await page.getByRole('button', { name: wanted }).first().click({ timeout: 30_000 });
  await page.waitForSelector('.drawer', { timeout: 30_000 });
  await page.waitForTimeout(Math.max(wait, 1200));
}
if (panel) {
  // The rail is the only way in: a panel is what a player opens, not a route.
  await page.getByRole('button', { name: /^admin$/i }).click({ timeout: 30_000 });
  if (panel.startsWith('llm')) {
    await page.getByRole('button', { name: /model gateway|gateway dei modelli/i }).first().click({ timeout: 30_000 });
    await page.waitForSelector('.llm-modal', { timeout: 30_000 });
    const tabs = ['endpoint', 'providers', 'chains', 'health'];
    const wanted = tabs.findIndex((name) => panel.endsWith(name));
    if (wanted >= 0) await page.locator('.llm-modal nav button').nth(wanted).click({ timeout: 30_000 });
  }
  await page.waitForTimeout(Math.max(wait, 1200));
}
// The camera asked for on the command line is the camera of the shot. The client
// centres itself on the spawn when the first state arrives, which lands *after*
// the hook exists, so the placement above is repeated once the world has settled;
// otherwise a `--x/--y` run silently photographs a different place.
if (x !== null && y !== null) {
  await page.waitForTimeout(1200);
  await page.evaluate(
    ([cx, cy, cl, cz]) => {
      const e = window.__ais;
      if (cz) e.setZoomLevel(cz);
      e.focus(cx, cy, cl === null ? undefined : cl, true);
    },
    [Number(x), Number(y), level === null ? null : Number(level), zoom === null ? null : Number(zoom)],
  );
  await page.waitForTimeout(Number(opt('settle', 2500)));
}
// A burn on the map: `--fires dx,dy,radius[,dx,dy]` lights one front that many
// tiles from the camera centre, with a heading, through the same `setFires` the
// state poll uses. The preview world has no simulation of its own, so the
// record is handed in exactly as the server would hand it over — the scar that
// appears is painted by the shipped renderer from those numbers.
const fires = opt('fires', null);
if (fires) {
  await page.evaluate(
    ([spec]) => {
      const e = window.__ais;
      const [ox, oy, r, hx, hy] = String(spec).split(',');
      const x = Math.round(e.camX + Number(ox || 0));
      const y = Math.round(e.camY + Number(oy || 0));
      e.setFires([{
        id: 'shot-1',
        x, y,
        tick: Number.isFinite(e.simMinutes) ? e.simMinutes : 0,
        dx: hx === undefined ? 1 : Number(hx),
        dy: hy === undefined ? 0 : Number(hy),
        windSpeed: 9,
        radiusTiles: Number(r || 10),
        until: null,
        by: 'screenshot',
      }]);
    },
    [fires],
  );
  await page.waitForTimeout(900);
}
// Ground a hand moved, as one record of the same shape the server writes:
// `--shift dx,dy,radius,dropM,spreadTiles,material[,mode]`, placed that many
// tiles from the camera centre. It is how laid earth gets a shot without a
// session — and because the record carries the *material*, the screenshot shows
// the substance the map paints, not a recoloured tile.
if (shift) {
  await page.evaluate(
    ([spec]) => {
      const e = window.__ais;
      const [ox, oy, radius, drop, spread, material, mode] = String(spec).split(',');
      const r = Math.max(1, Number(radius));
      const x = Math.round(e.camX + Number(ox || 0));
      const y = Math.round(e.camY + Number(oy || 0));
      const cells = [];
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (dx * dx + dy * dy <= r * r) cells.push(x + dx, y + dy);
        }
      }
      e.setShifts([{
        id: 'capture-shift', x, y, radiusTiles: r,
        dropM: Number(drop), spreadTiles: Number(spread),
        tick: Number.isFinite(e.simMinutes) ? e.simMinutes : 0, by: 'capture',
        cells, mode: mode || 'dig', material,
      }]);
    },
    [shift],
  );
  await page.waitForTimeout(1400);
}
// The world menu is opened the way a player opens it: a right button on a
// desktop, a finger held still on a phone. `--menu point` asks about the middle
// of the view, `--menu body` about the body placed by `--body`. `--menu-act`
// then opens one of the three forms inside the menu, so a shot can photograph
// the form a hand actually fills in.
const menu = opt('menu', null);
const menuAct = opt('menu-act', null);
// One body placed at the camera centre, through the same `setBodies` the state
// poll uses. The preview world has no simulation behind it, so a screenshot of
// a menu that names a person needs a person; every number below is body state,
// nothing cultural.
if (opt('body', 'false') === 'true') {
  await page.evaluate(() => {
    const e = window.__ais;
    const x = Math.round(e.camX);
    const y = Math.round(e.camY);
    const tile = e.loadedTile ? e.loadedTile(x, y) : null;
    e.setBodies([{
      id: 'shot-body', x: x + 0.2, y: y - 0.2, level: tile ? tile.level : e.camLevel,
      sex: 'female', ageYears: 34.6, heightM: 1.66, massKg: 61,
      skin: 3, hair: 2, hairStyle: 1, build: 0.5,
      frame: 0.45, muscle: 0.4, legRatio: 0.48, posture: 0.1,
      facing: 3, action: 'idle', alive: true, cause: null,
      energy: 0.6, reserve: 0.4, water: 0.7, warmth: 0.7, fatigue: 0.2,
      health: 1, injury: 0, coreC: 37, livedMinutes: 17_880_000,
      pregnancyDays: null, gestationDays: 273, motherId: null, fertile: true,
      aware: [], distress: 0.3, fear: 0.1, bonds: [], knows: 0,
      intent: null, techniques: [], techniqueCount: 0,
    }]);
  });
  await page.waitForTimeout(700);
}
if (menu === 'body') {
  // The camera is locked on the body first, so the person is where the middle
  // of the screen is: a right click there asks about them, whatever the frame
  // clock of a software rasteriser is doing.
  // Behind a session the band arrives with the first state: wait for it, since
  // the camera is about to be held by one of its bodies.
  await page.waitForFunction(
    () => window.__ais.bodies && window.__ais.bodies.size > 0,
    null,
    { timeout: 120_000 },
  ).catch(() => {});
  await page.evaluate(() => {
    const e = window.__ais;
    // The body placed by `--body`, or the first body of a real band.
    const id = e.bodies.has('shot-body') ? 'shot-body' : [...e.bodies.keys()][0];
    if (!id) return;
    // The camera is held on the body with nothing selected: a right click opens
    // the menu and nothing else, which is exactly what this shot has to show.
    e.followBody(id);
    window.__aisShotBody = id;
  });
  await page.waitForTimeout(1800);
}
if (menu) {
  const aboutBody = menu === 'body';
  const at = await page.evaluate((isBody) => {
    const e = window.__ais;
    const rect = e.app.view.getBoundingClientRect();
    // A question about a body is asked where the body is drawn — the chest of
    // the person, which is where a hand would put the pointer — so the shot
    // cannot photograph a menu that is about somebody else by accident.
    const point = isBody && window.__aisShotBody ? e.bodyScreenPoint(window.__aisShotBody) : null;
    if (point && point.visible) {
      return { x: rect.left + point.x, y: rect.top + point.y - point.headPx * 0.55 };
    }
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }, aboutBody);
  if (mobile) {
    // A held finger, through the browser's own touch pipeline: the same
    // `pointerdown` with `pointerType: 'touch'` the long press waits on.
    const cdp = await context.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at.x, y: at.y }] });
    await page.waitForTimeout(850);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.mouse.click(at.x, at.y, { button: 'right' });
  }
  await page.waitForSelector('[data-ais-menu]', { timeout: 30_000 });
  await page.waitForTimeout(500);
}
if (menuAct) {
  await page.click(`[data-ais-menu] [data-act="${menuAct}"]`, { timeout: 30_000 });
  await page.waitForTimeout(Math.max(wait, 1200));
}
// A section of a drawer can be below the fold — the World drawer is longer than
// any screen. --scroll 700 scrolls the drawer's own scrolling element by that
// many pixels, so a shot can photograph the control it is about.
const scrollTo = opt('scroll', null);
if (scrollTo) {
  await page.evaluate((px) => {
    const drawer = document.querySelector('.drawer');
    if (!drawer) return;
    const all = [drawer, ...drawer.querySelectorAll('*')];
    for (const el of all) {
      if (el.scrollHeight > el.clientHeight + 8) {
        el.scrollTop = px;
        return;
      }
    }
  }, Number(scrollTo));
  await page.waitForTimeout(700);
}
const info = await page.evaluate(() => {
  const e = window.__ais;
  return {
    fps: Math.round(e.app.ticker.FPS),
    views: e.views ? e.views.size : null,
    tiles: e.worldLayer ? e.worldLayer.children.length : null,
    camera: e.camX !== undefined ? { x: e.camX, y: e.camY, level: e.camLevel } : null,
    bodies: e.bodies ? e.bodies.size : null,
    following: e.followId ?? null,
    bodyList: e.bodies ? [...e.bodies.values()].map((b) => ({ id: b.view.id, x: Math.round(b.view.x), y: Math.round(b.view.y) })) : [],
    // The scale audit reads this: the height in screen pixels of each body at
    // the current zoom, so a screenshot run can be checked against the floors
    // (≥ 28 px always, ≥ 36 px at the default zoom, ~120–144 px at 2×).
    bodyPx: e.bodies ? [...e.bodies.values()].map((b) => Math.round(b.sprite.height * e.zoom)) : [],
  };
});
// A window over the map sits behind a blurred veil, and a software rasteriser
// never gives Playwright the "stable frame" it waits for. The fallback captures
// through CDP, which takes what is on the screen — what a player sees.
let captured = false;
try {
  await page.screenshot({ path: out, timeout: panel ? 20_000 : 120_000 });
  captured = true;
} catch {
  captured = false;
}
if (!captured) {
  const cdp = await context.newCDPSession(page);
  const shot = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  writeFileSync(out, Buffer.from(shot.data, 'base64'));
}
console.log(JSON.stringify({ out, via: captured ? 'playwright' : 'cdp', ...info, errors: errors.slice(0, 8) }, null, 2));
await browser.close();
