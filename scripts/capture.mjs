#!/usr/bin/env node
/**
 * Verification screenshot runner. Uses the system Chromium (no browser download)
 * and the dev-only `window.__ais` hook to place the camera and the clock.
 *
 *   node scripts/capture.mjs --url http://127.0.0.1:5173/?preview=1 \
 *     --out docs/verification/spawn-1600.png --w 1600 --h 1000 --time 400
 *   node scripts/capture.mjs --settings --out docs/verification/settings.png
 */
import { chromium } from 'playwright-core';
import { mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
// A world the harness may enter is a world it made (`scripts/lib/harness-world.mjs`).
import { ownWorldDir, scratchEnv, assertOwnDb } from './lib/harness-world.mjs';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
// A switch is written `--fresh` or `--fresh true`, and never eats the next flag:
// `--fresh --poses` is two switches, not a value called `--poses`.
const flag = (name) => {
  const i = args.indexOf(`--${name}`);
  if (i < 0) return false;
  const next = args[i + 1];
  return next === undefined || next.startsWith('--') ? true : next !== 'false';
};

let url = opt('url', 'http://127.0.0.1:5173/?preview=1');
const out = resolve(opt('out', 'docs/verification/capture.png'));
const width = Number(opt('w', 1600));
const height = Number(opt('h', 1000));
const time = opt('time', null);
const x = opt('x', null);
const y = opt('y', null);
const level = opt('level', null);
const zoom = opt('zoom', null);
// One world, every band: `--zooms 1,0.5,0.25,0.1` re-shoots the same camera at
// each zoom without reloading — same tick, same bodies, same fires. It is the
// only way to audit *continuity between the bands* (a body must stand on the
// ground the overview map paints under it, a scar must be in the same place at
// 25 % as at 1×); two separate `--fresh` runs are two different moments, so
// their pictures can be compared only by eye and not by position.
const zooms = opt('zooms', null);
// Ground the hand moved, for a shot of what the map does with it:
// `--shift x,y,radius,dropM,spreadTiles,material[,mode]` (a dig by default). The
// preview page draws the planet and no state, so a record is the only way to see
// laid earth without a session — and the record is the same shape the server
// writes, which is what makes the shot a verification and not a mock.
const shift = opt('shift', null);
const wait = Number(opt('wait', 2500));
const mobile = flag('mobile');
// A band of bodies only exists behind a session: `--login email:password` signs
// in through the real API before the shot is taken, so a screenshot can show the
// inhabitants and not just the planet.
const login = opt('login', null);
// Which body to open: an id, `first` (the map's first key) or `alive` (the first
// body still breathing — the first key of a lived world is often a corpse).
const select = opt('select', null);
const follow = opt('follow', null);
// A world of the harness's own: `--fresh` boots a scratch server (its own
// database in a temp directory, never `./data`), signs in as the seeded admin
// with the bootstrap password, walks the forced onboarding once, and points a
// dev web at it. A band only exists behind a session, and the deployed world's
// account belongs to its owner — so the art gate needs a world the harness may
// enter. Nothing of the owner's world is read and nothing is written into the
// repository: the door is the same API a browser uses, with credentials this
// run invented.
const fresh = flag('fresh');
// `--warp <days>` drives that world forward until its people have lived that
// many days, then pauses it, so a shot can be of a moment the band *lived*
// (a sleep, a corpse, a winter) instead of t=0.
const warp = opt('warp', null);
// `--poses` stands four bodies around the camera centre — upright, walking
// towards a goal, asleep on the ground and a body decaying — through the same
// `setBodies` the state poll uses. It is a renderer shot, and the record is the
// shape the server hands over, `onGround` included.
const poses = flag('poses');
// The conversation with one body is a window of its own, opened from the sheet:
// `--talk` presses the sheet's own door, so the shot is of the window a player
// gets, not of a component mounted by a harness. `--talk-say "..."` then types a
// line and sends it, which is how a transcript (and the body's answer, or the
// deterministic fallback when the chain is off) appears in the shot.
const talk = opt('talk', 'false') === 'true';
// The sheet scrolls; `--sheet-bottom` takes the shot at its last section, and
// `--sheet-scroll <selector|text:Title>` at a section of its own.
const sheetBottom = flag('sheet-bottom');
const sheetScroll = opt('sheet-scroll', null);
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
// The settings card, opened from the header. It needs no session — the header
// offers it on the login screen too — and it is how the frame-rate control and
// the rung it is on get photographed instead of read out of the source.
const settings = flag('settings');
const DRAWER_NAMES = {
  world: /^(world|mondo)$/i,
  chronicle: /^(chronicle|cronaca)$/i,
  codex: /^(codex)$/i,
  inhabitants: /^(inhabitants|abitanti)$/i,
  admin: /^(admin)$/i,
};

mkdirSync(dirname(out), { recursive: true });

// The scratch world is booted before the browser, because the page it opens is
// the one that world serves. Everything it creates lives in a temp directory and
// is removed with the process (unless `--keep-scratch`, for a post-mortem).
let scratch = null;
let loginAs = login;
if (fresh) {
  scratch = await bootScratchWorld();
  // The session is obtained and the calendar is driven from *here*, not from the
  // page: a renderer painting a full-screen tile world in software while a
  // request loop runs inside it is how the browser used to die mid-warp.
  scratch.cookies = await enterScratchWorld(scratch, warp ? Number(warp) : null);
  url = opt('url', `http://127.0.0.1:${scratch.webPort}/?harness=1`);
}

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    // Headless Chromium on a host without a GPU: SwiftShader is the only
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
// The scratch session was signed in beside the browser, so the cookie is handed
// to the context before the first navigation: the page opens already signed in.
if (scratch?.cookies?.length) {
  const origin = new URL(url);
  await context.addCookies(scratch.cookies.map(({ name, value }) => ({
    name, value, domain: origin.hostname, path: '/',
  })));
}
let page = await context.newPage();
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(String(e)));

if (loginAs) {
  const [email, password] = loginAs.split(':');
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
try {
  await page.waitForFunction(() => !!window.__ais, null, { timeout: 180_000 });
} catch (err) {
  // A shot that never got a map must say why: the page's own words and the
  // console's errors are the only evidence a headless run leaves.
  const said = await page.evaluate(() => document.body?.innerText?.slice(0, 400)).catch(() => '(page gone)');
  process.stderr.write(`[capture] no map: ${err.message}\n[capture] page says: ${said}\n[capture] errors: ${errors.slice(0, 5).join(' | ')}\n`);
  throw err;
}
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
  // Wait for the band to reach the map, then act on a real body. A world whose
  // band did not survive to the moment asked for is still a world worth a shot —
  // a wildfire can take all eighteen in a minute — so the wait ends with a
  // sentence instead of a crash, and the shot goes on without a body to follow.
  let band = 0;
  try {
    await page.waitForFunction(
      () => window.__ais && window.__ais.setBodies !== undefined && window.__ais.bodies && window.__ais.bodies.size > 0,
      null,
      { timeout: 120_000 },
    );
    band = 1;
  } catch {
    // Not an error: the world is here, the people are not (yet, or any more).
    process.stderr.write('[capture] no body on the map — the shot goes on without one\n');
  }
  if (band) await page.evaluate(
    ([sel, fol]) => {
      const e = window.__ais;
      // `first` is the band's first body: a scratch world the harness just made
      // has no ids to type on a command line. `alive` is the first body still
      // breathing — the map's first key is often a corpse, and a sheet shot taken
      // on one is a shot of a body that no longer does anything.
      const first = [...e.bodies.keys()][0] || null;
      const alive = [...e.bodies.entries()].find(([, s]) => s?.view?.alive)?.[0] || null;
      const pick = (v) => (v === 'first' ? first : v === 'alive' ? alive : v);
      const id = pick(fol) || pick(sel) || first;
      if (id) e.selectBody(id);
      if (pick(fol)) e.followBody(pick(fol));
    },
    [select, follow],
  );
  await page.waitForTimeout(600);
}
// A sheet is taller than the frame it is given: `--sheet-bottom` scrolls the panel
// to its last section, so the shot can be of what a reader reaches by scrolling
// (a practice, a memory, the dead) and not only of the head. `--sheet-scroll
// text:Learning` scrolls to the section that begins with that title instead, for
// a section that sits in the middle of a long sheet.
if (sheetBottom || sheetScroll) {
  await page.evaluate((sel) => {
    const wrap = document.querySelector('.map-body-sheet');
    if (!wrap) return;
    if (!sel) {
      wrap.scrollTop = wrap.scrollHeight;
      return;
    }
    const target = sel.startsWith('text:')
      ? [...wrap.querySelectorAll('.section-title')].find((e) => (e.textContent || '').trim().startsWith(sel.slice(5)))
      : wrap.querySelector(sel);
    if (target) target.scrollIntoView({ block: 'center' });
  }, sheetScroll);
  await page.waitForTimeout(400);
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
if (settings) {
  // The header's gear is the only way in, and the card is the only place the
  // frame rate is chosen: the shot photographs the control a player actually
  // uses, and the run reports the rung it is resting on.
  await page.getByRole('button', { name: /^(settings|impostazioni)$/i }).first().click({ timeout: 30_000 });
  await page.waitForSelector('.settings-card', { timeout: 30_000 });
  await page.waitForTimeout(Math.max(wait, 700));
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
// A burn on the map: `--fires dx,dy,radius[,dx,dy[,outMinutes]]` lights one
// front that many tiles from the camera centre, with a heading, through the same
// `setFires` the state poll uses. The preview world has no simulation of its
// own, so the record is handed in exactly as the server would hand it over — the
// scar that appears is painted by the shipped renderer from those numbers.
// A sixth number is the minutes since the front went out: with it the flames are
// gone and what is left is the ash, which is what the art gate has to look at
// (a live front covers its own rim with fire).
const fires = opt('fires', null);
/**
 * Light the shot's fire in the running renderer.
 *
 * The state loop keeps handing the renderer the *server's* fire list, and a
 * scratch world has no fire in it, so an injected record survives only until the
 * next payload — long enough for the first shot, never for a zoom sweep. A fire
 * that vanished from the overview while its ash stayed in the play band would be
 * the harness lying about the renderer, so the record is re-injected before every
 * shot: same fire, same age, every band.
 */
let shotClockStopped = false;
async function applyShotFires() {
  if (!fires) return;
  if (!shotClockStopped) {
    shotClockStopped = true;
    // Stop the world before planting the spark. The renderer is fed the
    // *server's* fire list on every payload, and a scratch world has no fire in
    // it: a spark planted on a running clock is wiped within a second, so the
    // ash would survive only in the tile sprites that happened to be built
    // before the wipe — a scar that exists in one band and not the other, and a
    // lie about the renderer. With the clock stopped the injection is stable and
    // the fire is the same fire in every band.
    if (!scratch) throw new Error('--fires needs a scratch world (--fresh) to stop the clock');
    const stopped = await fetch(`http://127.0.0.1:${scratch.apiPort}/api/world/speed`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        cookie: scratch.cookies.map(({ name, value }) => `${name}=${value}`).join('; '),
      },
      body: JSON.stringify({ speed: 1, paused: true }),
    });
    if (!stopped.ok) throw new Error(`could not stop the clock for --fires: HTTP ${stopped.status}`);
    // The pause itself is a payload; let it arrive and be applied before the
    // spark, or the spark is the thing it wipes.
    await page.waitForTimeout(500);
  }
  // A payload may land *after* the spark and wipe it (the band re-requests its
  // state when it rebuilds), so the spark is planted on a loop instead of once: a
  // shot taken while `fires` is empty would show a scar only the sprites
  // remember, and that is precisely the bug being audited. The loop is the
  // harness's, not the renderer's — nothing in the product knows about it.
  const held = await page.evaluate(
    ([spec]) => {
      const e = window.__ais;
      const [ox, oy, r, hx, hy, out] = String(spec).split(',');
      const x = Math.round(e.camX + Number(ox || 0));
      const y = Math.round(e.camY + Number(oy || 0));
      const tick = Number.isFinite(e.simMinutes) ? e.simMinutes : 0;
      const gone = out === undefined ? null : tick - Number(out);
      const fire = {
        id: 'shot-1',
        x, y,
        tick,
        dx: hx === undefined ? 1 : Number(hx),
        dy: hy === undefined ? 0 : Number(hy),
        windSpeed: 9,
        radiusTiles: Number(r || 10),
        until: gone,
        spent: gone == null ? 0 : 0xffffff,
        by: 'screenshot',
      };
      if (window.__shotFires) clearInterval(window.__shotFires);
      e.setFires([fire]);
      window.__shotFires = setInterval(() => e.setFires([fire]), 150);
      return e.fires ? e.fires.length : 0;
    },
    [fires],
  );
  if (!held) throw new Error(`--fires: the renderer did not take the spark (${fires})`);
  // Enough frames for the band to re-paint its scar chunk and the map its image.
  await page.waitForTimeout(900);
  const still = await page.evaluate(() => (window.__ais.fires ? window.__ais.fires.length : 0));
  if (!still) throw new Error(`--fires: the renderer keeps dropping the spark (${fires})`);
}
await applyShotFires();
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
      facing: 3, action: 'idle', alive: true, cause: null, onGround: false,
      energy: 0.6, reserve: 0.4, water: 0.7, warmth: 0.7, fatigue: 0.2,
      health: 1, injury: 0, coreC: 37, livedMinutes: 17_880_000,
      pregnancyDays: null, gestationDays: 273, motherId: null, fertile: true,
      aware: [], distress: 0.3, fear: 0.1, bonds: [], knows: 0,
      intent: null, techniqueCount: 0,
    }]);
  });
  await page.waitForTimeout(700);
}
// Four bodies in the four postures the body layer can hand the renderer, on the
// tiles that are actually there: upright, walking towards a goal, asleep and so
// lying on the ground, and a body decaying where it fell. `onGround` is what the
// renderer reads; a walking body is `walking` even though its day was sleep.
if (poses) {
  await page.evaluate(() => {
    const e = window.__ais;
    const at = (dx, dy) => {
      const x = Math.round(e.camX + dx);
      const y = Math.round(e.camY + dy);
      const tile = e.loadedTile ? e.loadedTile(x, y) : null;
      return { x: x + 0.3, y: y + 0.3, level: tile ? tile.level : e.camLevel };
    };
    const one = (id, dx, dy, extra) => ({
      id, ...at(dx, dy),
      sex: 'female', ageYears: 34.6, heightM: 1.66, massKg: 61,
      skin: 3, hair: 2, hairStyle: 1, build: 0.5,
      frame: 0.45, muscle: 0.4, legRatio: 0.48, posture: 0.1,
      facing: 3, action: 'idle', alive: true, cause: null, onGround: false,
      energy: 0.6, reserve: 0.4, water: 0.7, warmth: 0.7, fatigue: 0.2,
      health: 1, injury: 0, coreC: 37, livedMinutes: 17_880_000,
      pregnancyDays: null, gestationDays: 273, motherId: null, fertile: true,
      aware: [], distress: 0.3, fear: 0.1, bonds: [], knows: 0,
      intent: null, techniqueCount: 0,
      ...extra,
    });
    e.setBodies([
      one('pose-standing', -1, -1, {}),
      // A sleeper still on its way: the posture is `walking`, the day's action is
      // `sleep` — the defect this harness exists to photograph.
      one('pose-in-transit', 1.2, -0.6, { action: 'sleep', onGround: false, facing: 1 }),
      one('pose-lying', 3, 0.4, { action: 'sleep', onGround: true, facing: 4 }),
      one('pose-dead', 4.6, 1.6, {
        alive: false, cause: 'exposure', onGround: true, facing: 5,
        health: 0, decay: 0.45, coreC: 12,
      }),
    ]);
  });
  await page.waitForTimeout(900);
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
const readInfo = () => page.evaluate(() => {
  const e = window.__ais;
  return {
    // The frames actually drawn over the last second. `Ticker.FPS` counts the
    // frames the cap skipped, so it can read 60 on a map capped at 30.
    fps: e.measuredFPS ?? Math.round(e.app.ticker.FPS),
    // The cap in force, so a screenshot run can prove the frame rate the player
    // asked for is the one the map is drawing at (0 is Pixi's "no limit").
    cap: e.app.ticker.maxFPS,
    // The rung the settings card is on, when the card is open: the control and
    // the engine must agree, and a fresh card must rest on the default.
    fpsChoice: (document.querySelector('.settings-select')?.value) ?? null,
    fpsStored: (() => { try { return localStorage.getItem('ais.fps'); } catch { return null; } })(),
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
    // The faunal scale gate: the animals actually on screen, in the same unit as
    // `bodyPx`, so a capture proves the fauna is drawn at its own shoulder height
    // (an animal is never shrunk to fit) and each one casts its own shadow.
    fauna: e.faunaAudit ? e.faunaAudit() : null,
    herds: e.herdNear ? e.herdNear.length : null,
    // What the renderer believes the ground under the camera looks like: the
    // fire count it holds and the burn it would apply to the tiles around the
    // camera. The art gate reads it to tell "the ash is missing" from "the ash
    // is there and invisible" — two very different bugs (s90).
    burn: e.keptFor
      ? {
        fires: e.fires ? e.fires.length : null,
        at: [-4, 0, 4].map((dy) =>
          [-4, 0, 4].map((dx) =>
            Number(e.keptFor(e.camX + dx, e.camY + dy, e.simMinutes, undefined, dx * 31 + dy * 17 + 7).toFixed(2))),
        ),
      }
      : null,
  };
});
/**
 * Shrink a shot before it is committed, because a screenshot is evidence the
 * repository *keeps*, and 1.6 MB per shot is how a repository grows without
 * bound: every session adds three of them and none ever leaves.
 *
 * `pngquant` (when installed) maps the PNG to its own palette and gives back
 * roughly a third of the bytes — what we measured on `s96-rain-1x-1600.png`,
 * 1 590 281 → 581 665 B at `--quality=70-90`, with the rain streaks, the splash
 * rings and the faces unchanged at the sizes we review. If the tool is missing
 * or refuses (exit 98: the result would be bigger), the shot stays as it is:
 * evidence matters more than its size.
 */
function shrink(path) {
  const r = spawnSync(
    'pngquant',
    ['--quality=70-90', '--force', '--skip-if-larger', '--strip', '--ext', '.png', path],
    { stdio: 'ignore' },
  );
  return r.error ? 0 : r.status === 0 ? 1 : 0;
}

/**
 * Take one shot and describe it.
 *
 * A window over the map sits behind a blurred veil, and a software rasteriser
 * never gives Playwright the "stable frame" it waits for. The fallback captures
 * through CDP, which takes what is on the screen — what a player sees.
 */
async function shoot(path) {
  const info = await readInfo();
  let captured = false;
  try {
    await page.screenshot({ path, timeout: panel ? 20_000 : 120_000 });
    captured = true;
  } catch {
    captured = false;
  }
  if (!captured) {
    const cdp = await context.newCDPSession(page);
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    writeFileSync(path, Buffer.from(shot.data, 'base64'));
  }
  // `--no-shrink` for the rare shot whose whole point is a subtle gradient.
  const shrunk = flag('no-shrink') ? 0 : shrink(path);
  return { out: path, via: captured ? 'playwright' : 'cdp', sqz: shrunk ? 'pngquant' : null, ...info };
}

/** `shot.png` + zoom 0.25 → `shot-z0.25.png`, so a sweep never overwrites. */
function zoomSuffixed(path, z) {
  const m = /^(.*)\.png$/i.exec(path);
  const tag = `-z${z}`;
  return m ? `${m[1]}${tag}.png` : `${path}${tag}.png`;
}

if (zooms) {
  const shots = [];
  for (const z of zooms.split(',').map(Number)) {
    if (!Number.isFinite(z) || z <= 0) throw new Error(`bad --zooms entry: ${z}`);
    await page.evaluate((level) => window.__ais.setZoomLevel(level), z);
    // The map is repainted from the same chunk images when the band changes;
    // one animation frame of grace, then the shot.
    await page.waitForTimeout(600);
    // The new band rebuilds its chunks, so the ash has to be in `fires` at the
    // moment of the rebuild: re-inject, let the band settle, shoot.
    await applyShotFires();
    shots.push(await shoot(zoomSuffixed(out, z)));
  }
  console.log(JSON.stringify({ zoomSweep: shots.map((s) => s.out), shots, errors: errors.slice(0, 8) }, null, 2));
} else {
  console.log(JSON.stringify({ ...(await shoot(out)), errors: errors.slice(0, 8) }, null, 2));
}
await browser.close();
if (scratch) stopScratchWorld(scratch);

/**
 * A world the harness may enter.
 *
 * The art gate has to photograph a *band*, and a band only exists behind a
 * session. The deployed world's account belongs to its owner, and the harness
 * cannot invent the owner's password (it must not even know it). So a fresh
 * database is opened in a temp directory, the seeded admin is signed in with the
 * bootstrap password the engine documents, the forced onboarding is walked once
 * with a password this run invented, and a dev web is pointed at that server.
 *
 * What this is not: a preview mode in the product, a fake band painted on the
 * client, or a door into anyone's world. The server runs the real engine on a
 * real (empty) database; the screenshots are of the shipped renderer; the
 * session is an ordinary admin session with an ordinary login.
 */
async function bootScratchWorld() {
  const root = resolve(dirname(new URL(import.meta.url).pathname), '..');
  const dir = ownWorldDir('ais-capture-');
  const apiPort = await freePort();
  const webPort = await freePort();
  // Everything the server writes lands in that directory: never `./data`, never
  // the database the owner's world lives in. `scratchEnv` also *deletes* any
  // `DB_FILE`/`DATA_DIR`/`USERS_SEED_FILE` inherited from the shell, so a
  // deployment's paths cannot arrive here through `process.env`.
  const env = scratchEnv(dir, {
    APP_SECRET: 'scratch-world-for-verification-shots',
    PORT: String(apiPort),
    LOG_LEVEL: 'warn',
  });
  const serverLog = openSync(join(dir, 'server.log'), 'w');
  // Both children lead their own process group and are stopped by group: a shot
  // that throws must not leave a server and a dev web behind holding memory on
  // the host (the reason the harness used to be followed by a `pkill vite`).
  const server = spawn(process.execPath, ['apps/server/dist/server.cjs'], {
    cwd: root,
    env,
    detached: true,
    stdio: ['ignore', serverLog, serverLog],
  });
  server.on('exit', (code) => {
    if (code !== null && code !== 0) process.stderr.write(`[capture] scratch server exited ${code}\n`);
  });
  await waitHttp(`http://127.0.0.1:${apiPort}/api/health`, 90_000, () => {
    const tail = readFileSync(join(dir, 'server.log'), 'utf8').slice(-1500);
    return `scratch server did not answer:\n${tail}`;
  });
  const email = await adminEmail(join(dir, 'world.db'));
  const webLog = openSync(join(dir, 'web.log'), 'w');
  // Vite directly, not `npm run dev`: npm would be the process killed while the
  // real dev server it started lived on.
  const web = spawn(join(root, 'node_modules/.bin/vite'), ['--port', String(webPort), '--strictPort', '--host', '127.0.0.1'], {
    cwd: join(root, 'apps/web'),
    env: { ...process.env, AIS_API: `http://127.0.0.1:${apiPort}` },
    detached: true,
    stdio: ['ignore', webLog, webLog],
  });
  await waitHttp(`http://127.0.0.1:${webPort}/`, 120_000, () => {
    const tail = readFileSync(join(dir, 'web.log'), 'utf8').slice(-1500);
    return `dev web did not answer:\n${tail}`;
  });
  process.stderr.write(`[capture] scratch world in ${dir} (api ${apiPort}, web ${webPort})\n`);
  // `bootstrap` is what the engine seeds; `password` is what this run replaces it
  // with during the forced onboarding, and what the game is then entered with.
  return {
    dir, apiPort, webPort, server, web, email,
    bootstrap: 'default',
    password: `capture-${webPort}-only`,
  };
}

function stopScratchWorld(scratch) {
  for (const child of [scratch.web, scratch.server]) {
    if (!child || child.exitCode !== null) continue;
    try {
      // The group, not the process: vite is a child of its own shell, and a shot
      // that dies must leave the host exactly as it found it.
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      try { child.kill('SIGTERM'); } catch { /* already gone */ }
    }
  }
}
// A thrown shot (a crashed page, a closed socket) still takes its world with it.
for (const signal of ['exit', 'SIGINT', 'SIGTERM', 'uncaughtException']) {
  process.on(signal, (err) => {
    if (signal === 'uncaughtException') process.stderr.write(`${err?.stack || err}\n`);
    if (scratch) stopScratchWorld(scratch);
    if (signal !== 'exit') process.exit(signal === 'uncaughtException' ? 1 : 0);
  });
}

/** A port nothing is listening on, asked of the kernel. */
function freePort() {
  return new Promise((ok, no) => {
    const srv = createServer();
    srv.once('error', no);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => ok(port));
    });
  });
}

async function waitHttp(target, ms, fail) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    try {
      const res = await fetch(target, { signal: AbortSignal.timeout(2000) });
      if (res.ok) return;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(fail ? fail() : `${target} did not answer`);
}

/**
 * Walk into the scratch world the way a browser does: login with the bootstrap
 * password, replace it with one this run invented (the forced onboarding), and
 * — if asked — drive the calendar forward before the page ever opens.
 *
 * The calendar is driven from here because the engine honours one clock: asking
 * for a big speed is a request, and the world only lives what it lives. So the
 * harness measures how fast this server actually runs and then chooses speeds
 * that land on the moment asked for, instead of assuming a constant.
 */
async function enterScratchWorld(scratch, days) {
  const jar = new Map();
  const call = async (path, body) => {
    const cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
    const res = await fetch(`http://127.0.0.1:${scratch.apiPort}${path}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(cookie ? { cookie } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    for (const raw of res.headers.getSetCookie()) {
      const [pair] = raw.split(';');
      const at = pair.indexOf('=');
      if (at > 0) jar.set(pair.slice(0, at), pair.slice(at + 1));
    }
    return res;
  };
  const login = await call('/api/auth/login', { email: scratch.email, password: scratch.bootstrap });
  if (!login.ok) throw new Error(`scratch login: HTTP ${login.status}`);
  const changed = await call('/api/auth/password', {
    currentPassword: scratch.bootstrap,
    newPassword: scratch.password,
  });
  if (!changed.ok) throw new Error(`scratch onboarding: HTTP ${changed.status} ${await changed.text()}`);
  if (days) await driveClock(days, call);
  process.stderr.write(`[capture] session cookies: ${[...jar.keys()].join(', ')}\n`);
  return [...jar].map(([name, value]) => ({ name, value }));
}

/** Let the band live `days` days, then stop the clock on that moment. */
async function driveClock(days, call) {
  const want = days * 1440;
  const clock = async () => (await call('/api/public/world').then((r) => r.json())).tick || 0;
  const speed = (value, paused) => call('/api/world/speed', { speed: value, paused });

  const t0 = await clock();
  const w0 = Date.now();
  await speed(256, false);
  await new Promise((r) => setTimeout(r, 800));
  const t1 = await clock();
  // Minutes of the world per second of the harness, for one unit of speed.
  const perSpeed = (t1 - t0) / Math.max(0.2, (Date.now() - w0) / 1000) / 256;

  // The engine caps how much a tick may live, so a world runs at most ~50 minutes
  // per real second on this host: thirty days of the band is a quarter of an
  // hour. The budget is therefore explicit and generous, and the wait is printed
  // so a long shot is not mistaken for a hang.
  const budget = Number(opt('warp-budget', 900)) * 1000;
  const until = Date.now() + budget;
  let tick = t1;
  let said = 0;
  while (Date.now() < until) {
    const remaining = want - tick;
    if (remaining <= 0) break;
    // Arrive in about a sixth of a second: close enough that the frozen frame is
    // the moment asked for, slow enough not to fly past it.
    const rung = Math.min(256, Math.max(1, Math.round(remaining / Math.max(1e-6, perSpeed * 0.16))));
    await speed(rung, false);
    await new Promise((r) => setTimeout(r, 150));
    tick = await clock();
    const done = (tick - t1) / Math.max(1, want - t1);
    if (done - said > 0.1) {
      said = done;
      process.stderr.write(`[capture] warp ${(done * 100).toFixed(0)}% — day ${(tick / 1440).toFixed(1)} of ${days}\n`);
    }
  }
  // Back to a walk, not to a stop: a paused world streams no band to the page,
  // and the page is where the shot is taken.
  await speed(1, false);
  if (!(tick > 0)) throw new Error('the calendar did not move');
  const short = tick < want ? ' — the budget ran out first' : '';
  process.stderr.write(`[capture] warped to ${(tick / 1440).toFixed(2)} days (asked ${days})${short}\n`);
}

/** The admin of the scratch database, read from the file this run invented. */
async function adminEmail(dbFile) {
  // `node:sqlite` is in the runtime the server needs anyway, so the harness does
  // not depend on a package that a verification host may not have installed. The
  // database is the one this run just created, so reading it is reading its own
  // work — never the owner's world: the guard refuses any other file, and the
  // handle is read-only besides.
  assertOwnDb(dbFile, 'capture.mjs');
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(dbFile, { readOnly: true });
  try {
    const row = db.prepare("select email from users where is_master = 1 order by id limit 1").get()
      || db.prepare("select email from users where role = 'admin' order by id limit 1").get();
    if (!row) throw new Error('the scratch world seeded no admin');
    return row.email;
  } finally {
    db.close();
  }
}
