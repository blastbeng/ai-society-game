#!/usr/bin/env node
/**
 * Verification screenshot runner. Uses the system Chromium (no browser download)
 * and the dev-only `window.__ais` hook to place the camera and the clock.
 *
 *   node scripts/capture.mjs --url http://127.0.0.1:5173/?preview=1 \
 *     --out docs/verification/spawn-1600.png --w 1600 --h 1000 --time 400
 */
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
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
const wait = Number(opt('wait', 2500));
const mobile = opt('mobile', 'false') === 'true';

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
const page = await browser.newPage({
  viewport: { width, height },
  deviceScaleFactor: 1,
  isMobile: mobile,
  hasTouch: mobile,
});
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(String(e)));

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
await page.waitForTimeout(wait);
const info = await page.evaluate(() => {
  const e = window.__ais;
  return {
    fps: Math.round(e.app.ticker.FPS),
    views: e.views ? e.views.size : null,
    tiles: e.worldLayer ? e.worldLayer.children.length : null,
    camera: e.camX !== undefined ? { x: e.camX, y: e.camY, level: e.camLevel } : null,
  };
});
await page.screenshot({ path: out, timeout: 120_000 });
console.log(JSON.stringify({ out, ...info, errors: errors.slice(0, 8) }, null, 2));
await browser.close();
