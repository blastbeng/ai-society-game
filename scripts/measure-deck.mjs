#!/usr/bin/env node
/**
 * What the weather layer actually draws, measured on the running renderer.
 *
 *   NODE_ENV=development npx vite --host 127.0.0.1 --port 5173 --config apps/web/vite.config.ts apps/web
 *   node scripts/measure-deck.mjs --url 'http://127.0.0.1:5173/?preview=1' \
 *     --time 360 --cloud 0.7 --out /tmp/deck
 *
 * The layer is photographed twice at the same place and minute — with the deck
 * and without it — and the two frames are subtracted. What the layer adds is
 * the alpha it puts on the screen *and where*: the bounding box of the
 * difference, and the darkest and lightest pixel of it. A cloud shadow that is
 * a rectangle shows up here as a box with straight edges; a shadow under its
 * cloud shows up as one soft ellipse per cloud, and the pair moves with the sun.
 *
 * `--cloud` forces the coverage (the preview world has no simulation of its
 * own) so two frames of different hours are comparable.
 */
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const url = opt('url', 'http://127.0.0.1:5173/?preview=1');
const out = resolve(opt('out', '/tmp/deck'));
const w = Number(opt('w', 1600));
const h = Number(opt('h', 1000));
const time = opt('time', '7932');
const cloud = Number(opt('cloud', '0.7'));
const x = opt('x', null);
const y = opt('y', null);
const zoom = opt('zoom', null);
const sleep = Number(opt('wait', 3500));
// The layer's own alphas, so the gate can try a value without a rebuild:
// `--alpha 0.4 --shadow-alpha 0.25` photographs that sky.
const alpha = opt('alpha', null);
const shadowAlpha = opt('shadow-alpha', null);

mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript(() => { try { localStorage.setItem('ais.tutorial', 'done'); } catch { /* private mode */ } });
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120_000 });
await page.waitForFunction('!!window.__ais', null, { timeout: 180_000 })
  .catch(() => { throw new Error('the engine never appeared: is NODE_ENV=development set? (DEV must be true for ?preview=1)'); });
await page.waitForTimeout(1500);

// Freeze the clock, force the coverage, place the camera; then let the layer
// settle (the alphas are smoothed toward the target over ~20 s of wall clock).
await page.evaluate(([t, c, px, py, pz]) => {
  const e = window.__ais;
  e.freezeTime(Number(t));
  if (pz) e.setZoomLevel(Number(pz));
  if (px !== null && py !== null) e.focus(Number(px), Number(py), undefined, true);
  e.targetWeather = { ...e.targetWeather, cloud: Number(c) };
  e.smooth.cloud = Number(c);
}, [time, cloud, x === null ? null : Number(x), y === null ? null : Number(y), zoom === null ? null : Number(zoom)]);
// The layer is smoothed toward the weather every frame, and on a software
// rasteriser a frame of this map takes seconds: a wall-clock sleep can elapse
// inside one frame, leaving the deck at the state of the *previous* clock. So the
// harness waits for frames, not for the clock, and holds the forced coverage on
// each of them.
await page.evaluate(([target, a, sa]) => new Promise((res) => {
  const e = window.__ais;
  let n = 0;
  const step = () => {
    e.smooth.cloud = target;
    e.targetWeather = { ...e.targetWeather, cloud: target };
    if (a !== null) for (const d of e.deck) d.cloud.alpha = target * Number(a);
    if (sa !== null) for (const d of e.deck) d.shadow.alpha = target * Number(sa);
    if (++n >= 4) res(true);
    else requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}), [Number(cloud), alpha, shadowAlpha]);
await page.waitForTimeout(sleep);

// The layer is photographed with the frame *held*: a drifting cloud moves 250 px
// in a second on this screen, so two live frames differ by the drift and say
// nothing about the shape. The ticker stops, the layer is toggled and the stage
// is rendered by hand — the same pixels, twice, with one difference.
const geometry = await page.evaluate(() => {
  const e = window.__ais;
  const deck = (e.deck ?? []).map((d) => ({
    cloud: [Math.round(d.cloud.position.x), Math.round(d.cloud.position.y)],
    shadow: [Math.round(d.shadow.position.x), Math.round(d.shadow.position.y)],
    scale: [Number(d.cloud.scale.x.toFixed(2)), Number(d.cloud.scale.y.toFixed(2))],
    shadowScale: [Number(d.shadow.scale.x.toFixed(2)), Number(d.shadow.scale.y.toFixed(2))],
    cloudAlpha: Number(d.cloud.alpha.toFixed(3)),
    shadowAlpha: Number(d.shadow.alpha.toFixed(3)),
  }));
  const sky = e.sky ? e.sky() : null;
  return {
    count: deck.length, deck,
    minute: Math.round(e.simMinutes), camX: Math.round(e.camX), camY: Math.round(e.camY), zoom: e.zoom,
    freeze: { frozen: e.timeFrozen, paused: e.paused, speed: e.speed },
    sky: sky && {
      sun: [Number(sky.sun.altitude.toFixed(1)), Number(sky.sun.azimuth.toFixed(1))],
      moon: [Number(sky.moon.altitude.toFixed(1)), Number(sky.moon.azimuth.toFixed(1))],
      source: sky.source, moonlight: Number(sky.moonlight.toFixed(3)),
      shadow: { active: sky.shadow.active, length: Number(sky.shadow.length.toFixed(2)), strength: Number(sky.shadow.strength.toFixed(3)) },
    },
  };
});
const shots = {};
for (const mode of ['with', 'without']) {
  shots[mode] = await page.evaluate((m) => {
    const e = window.__ais;
    e.setLayers({ weather: false, clouds: m === 'with' });
    // The visibility of the layer is written by the frame loop, and the loop is
    // about to be held: the switch is applied here so the two frames differ in
    // exactly one thing.
    e.cloudLayer.visible = m === 'with';
    if (e.cloudShadowLayer) e.cloudShadowLayer.visible = m === 'with';
    if (m === 'with' && window.__deckAlpha) {
      for (const d of e.deck) {
        if (window.__deckAlpha.cloud) d.cloud.alpha = e.smooth.cloud * window.__deckAlpha.cloud;
        if (window.__deckAlpha.shadow) d.shadow.alpha = e.smooth.cloud * window.__deckAlpha.shadow;
      }
    }
    e.app.ticker.stop();
    e.app.renderer.render(e.app.stage);
    return true;
  }, mode).then(async () => page.screenshot({ path: `${out}/deck-${mode}-${w}.png`, timeout: 120_000 }));
}

// The difference, computed in the browser (no image library in the repo). The
// frames travel as data URLs: the page is on `http` and may not read a `file:`.
const dataUrl = (buf) => `data:image/png;base64,${buf.toString('base64')}`;
const frames = { with: `${out}/deck-with-${w}.png`, without: `${out}/deck-without-${w}.png` };
const stats = await page.evaluate(async ([a, b]) => {
  const load = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = src; });
  const [ia, ib] = await Promise.all([load(a), load(b)]);
  const c = document.createElement('canvas');
  c.width = ia.width; c.height = ia.height;
  const g = c.getContext('2d');
  g.drawImage(ia, 0, 0); const da = g.getImageData(0, 0, c.width, c.height).data;
  g.drawImage(ib, 0, 0); const db = g.getImageData(0, 0, c.width, c.height).data;
  let min = 255, max = -255, lit = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  const rows = new Array(c.height).fill(0);
  const diff = g.createImageData(c.width, c.height);
  for (let i = 0, p = 0; i < da.length; i += 4, p++) {
    const d = (da[i] - db[i] + da[i + 1] - db[i + 1] + da[i + 2] - db[i + 2]) / 3;
    // Darkening is red, brightening is blue: what the layer adds, and where.
    diff.data[i] = d < 0 ? Math.min(255, -d * 4) : 0;
    diff.data[i + 1] = 0;
    diff.data[i + 2] = d > 0 ? Math.min(255, d * 4) : 0;
    diff.data[i + 3] = 255;
    if (Math.abs(d) < 1) continue;
    lit++;
    if (d < min) min = d;
    if (d > max) max = d;
    const px = p % c.width, py = (p / c.width) | 0;
    if (px < x0) x0 = px; if (px > x1) x1 = px;
    if (py < y0) y0 = py; if (py > y1) y1 = py;
    rows[py]++;
  }
  g.putImageData(diff, 0, 0);
  // The share of changed pixels per row: a rectangle has whole rows at once.
  const top = rows.map((n, i) => [i, n]).filter(([, n]) => n > 0).slice(0, 6);
  return {
    width: c.width, height: c.height, lit, share: lit / (c.width * c.height), min, max,
    box: [x0, y0, x1, y1], top, diffPng: c.toDataURL('image/png'),
  };
}, [dataUrl(shots.with), dataUrl(shots.without)]).catch((e) => ({ error: String(e).slice(0, 200) }));

if (stats && stats.diffPng) {
  const diffPath = `${out}/deck-diff-${w}.png`;
  writeFileSync(diffPath, Buffer.from(stats.diffPng.split(',')[1], 'base64'));
  stats.diff = diffPath;
  delete stats.diffPng;
}
console.log(JSON.stringify({ frames, geometry, stats, errors: errors.slice(0, 3) }, null, 2));
await browser.close();
