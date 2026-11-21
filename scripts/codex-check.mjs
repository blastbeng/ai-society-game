/**
 * The Codex is a table of contents, not a wall.
 *
 * Every branch of the drawer folds the same way and every one starts folded:
 * a section that opens itself decides for the reader which branch matters,
 * and the one list that cannot be folded at all looks like the only working
 * part of a drawer that is merely empty (see Drawers.tsx).
 *
 * Usage, against a dev server that has the engine up (the same one
 * `scripts/paint-check.mjs` needs):
 *
 *   AIS_URL=http://127.0.0.1:5182/?preview=1 node scripts/codex-check.mjs
 *
 * Exit code 1 on a section that is open before anyone clicked it, or on a
 * summary that does not open and close its own section.
 */
import { chromium } from 'playwright-core';

const url = process.env.AIS_URL || 'http://127.0.0.1:5175/?preview=1';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  headless: true,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
await page.addInitScript(() => { try { localStorage.setItem('ais.tutorial', 'done'); } catch { /* private mode */ } });
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120_000 });
await page.waitForFunction(() => !!window.__ais, null, { timeout: 120_000 });
await page.getByRole('button', { name: /^codex$/i }).first().click({ timeout: 30_000 });
await page.waitForSelector('.drawer', { timeout: 30_000 });
await page.waitForTimeout(600);

const sections = await page.evaluate(() =>
  [...document.querySelectorAll('.codex-section')].map((d) => ({
    title: d.querySelector('summary span')?.textContent ?? '',
    open: d.hasAttribute('open'),
  })),
);
const openAtStart = sections.filter((s) => s.open);
const summary = page.locator('.codex-section summary').first();
await summary.click();
await page.waitForTimeout(200);
const opened = await page.evaluate(() => document.querySelectorAll('.codex-section[open]').length);
await summary.click();
await page.waitForTimeout(200);
const closed = await page.evaluate(() => document.querySelectorAll('.codex-section[open]').length);

await browser.close();
console.log(JSON.stringify({ url, sections: sections.map((s) => `${s.title}:${s.open ? 'open' : 'folded'}`), opened, closed }, null, 1));
if (sections.length === 0) { console.error('no codex section found'); process.exit(1); }
if (openAtStart.length) { console.error(`sections open before any click: ${openAtStart.map((s) => s.title).join(', ')}`); process.exit(1); }
if (opened !== 1 || closed !== 0) { console.error(`a summary does not open and close its section (opened ${opened}, closed ${closed})`); process.exit(1); }
console.log(`ok: ${sections.length} sections, all folded at rest, each opened and closed by its own summary`);
