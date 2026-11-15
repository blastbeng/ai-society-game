#!/usr/bin/env node
/**
 * The gestures of the map, driven by a real browser.
 *
 * The scene is drawn by the engine and the pointer bookkeeping lives inside it,
 * so the only honest test of "can the map be moved?" is a browser pressing,
 * dragging, pinching and holding the canvas. This script does exactly that
 * against a running app and **exits non-zero** when a gesture is dead.
 *
 * It exists because of a measured bug: a held finger opened the world menu, the
 * canvas released the capture and never heard the lift, and the pointer stayed
 * on the map for ever — after which every press (mouse included) became a pinch
 * with a finger that was not there and panning died until a reload.
 *
 *   # against the vite dev server (the `window.__ais` hook is dev-only)
 *   node scripts/gesture-check.mjs --url http://127.0.0.1:5173/?preview=1
 *
 *   # on this host the Pi's chromium has no WebGL2: use the x86 host's Chrome
 *   CHROMIUM_PATH=/usr/bin/google-chrome node scripts/gesture-check.mjs ...
 */
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};

const url = opt('url', 'http://127.0.0.1:5173/?preview=1');
const shot = opt('out', null);
const width = Number(opt('w', 1200));
const height = Number(opt('h', 800));

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
  ],
});
const context = await browser.newContext({ viewport: { width, height }, hasTouch: true });
const page = await context.newPage();
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(`console: ${m.text()}`);
});
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));

await page.goto(url, { waitUntil: 'load' });
await page.waitForFunction(() => !!window.__ais, null, { timeout: 45_000 });
await page.waitForTimeout(Number(opt('wait', 2500)));

const cam = () =>
  page.evaluate(() => {
    const e = window.__ais;
    return {
      x: Math.round(e.worldLayer.x),
      y: Math.round(e.worldLayer.y),
      zoom: e.zoom,
      pointers: e.pointers ? e.pointers.size : -1,
      drag: e.drag ? e.drag.id : null,
      menu: !!document.querySelector('[data-ais-menu]'),
    };
  });

let ok = true;
const check = (name, cond, detail) => {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail === undefined ? '' : ` ${JSON.stringify(detail)}`}`);
  if (!cond) ok = false;
};

const cdp = await context.newCDPSession(page);
const touch = (type, points) =>
  cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: points.map((p, i) => ({ x: p[0], y: p[1], radiusX: 4, radiusY: 4, force: 1, id: p[2] ?? i + 1 })),
  });
const drag = async (from, to, steps = 8) => {
  await touch('touchStart', [from]);
  for (let i = 1; i <= steps; i++) {
    await touch('touchMove', [[from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps]]);
  }
  await touch('touchEnd', []);
  await page.waitForTimeout(120);
};

// 1. a finger pans
let a = await cam();
await drag([600, 400], [500, 340]);
let b = await cam();
check('a single finger drag pans the map', a.x !== b.x || a.y !== b.y, { from: [a.x, a.y], to: [b.x, b.y] });

// 2. a hold opens the menu and leaves no finger behind
await touch('touchStart', [[500, 450]]);
await page.waitForTimeout(800);
const during = await cam();
await touch('touchEnd', []);
await page.waitForTimeout(150);
const afterHold = await cam();
check('a held finger opens the world menu', during.menu, during);
check('and leaves no pointer behind', afterHold.pointers === 0 && afterHold.drag === null, afterHold);

// 3. the menu closes on a press of the map, and the next drag pans
await drag([700, 300], [640, 260]);
check('a drag on the map closes the menu', !(await cam()).menu);
a = await cam();
await drag([600, 400], [480, 330]);
b = await cam();
check('and the next drag pans again', a.x !== b.x || a.y !== b.y, { from: [a.x, a.y], to: [b.x, b.y] });

// 4. repeated holds never freeze the map
for (let i = 0; i < 3; i++) {
  await touch('touchStart', [[400 + i * 60, 500]]);
  await page.waitForTimeout(800);
  await touch('touchEnd', []);
  await page.waitForTimeout(80);
  await drag([900, 300], [880, 290]);
  await page.waitForTimeout(80);
}
a = await cam();
await drag([600, 400], [500, 340]);
b = await cam();
check('three holds later the map still pans', a.x !== b.x || a.y !== b.y, { from: [a.x, a.y], to: [b.x, b.y], pointers: b.pointers });

// 5. pinch zooms, and the finger still pans after it
const z0 = (await cam()).zoom;
await touch('touchStart', [[520, 400, 1], [680, 400, 2]]);
for (let i = 1; i <= 8; i++) await touch('touchMove', [[520 - i * 10, 400, 1], [680 + i * 10, 400, 2]]);
await touch('touchEnd', []);
await page.waitForTimeout(150);
check('two fingers pinch to a zoom level', (await cam()).zoom !== z0, { from: z0, to: (await cam()).zoom });
a = await cam();
await drag([600, 400], [520, 350]);
b = await cam();
check('and after a pinch the map pans again', a.x !== b.x || a.y !== b.y, { from: [a.x, a.y], to: [b.x, b.y], pointers: b.pointers });

// 6. the mouse, after all of that
const m0 = await cam();
await page.mouse.move(600, 400);
await page.mouse.down();
await page.mouse.move(700, 460, { steps: 8 });
await page.mouse.up();
await page.waitForTimeout(120);
const m1 = await cam();
check('the mouse still drags the map', m0.x !== m1.x || m0.y !== m1.y, { from: [m0.x, m0.y], to: [m1.x, m1.y] });

// 7. the keyboard and the wheel
const k0 = await cam();
await page.keyboard.press('w');
await page.waitForTimeout(120);
const k1 = await cam();
check('the keyboard still pans, and W is north', k1.y !== k0.y, { from: [k0.x, k0.y], to: [k1.x, k1.y] });
const w0 = (await cam()).zoom;
await page.mouse.move(600, 400);
await page.mouse.wheel(0, 240);
await page.waitForTimeout(150);
check('the wheel still zooms', (await cam()).zoom !== w0);

console.log('errors:', errors.length ? errors.slice(0, 5) : 'none');
if (shot) {
  await page.screenshot({ path: shot });
  console.log(`screenshot ${shot}`);
}
console.log(ok ? 'ALL GESTURES OK' : 'SOME GESTURES BROKEN');
await browser.close();
process.exit(ok ? 0 : 1);
