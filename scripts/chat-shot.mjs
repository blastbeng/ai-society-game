#!/usr/bin/env node
/**
 * The art gate of the conversation window, measured rather than eyeballed.
 *
 * It photographs `apps/web/tools/chat-harness.html` — the window alone, with the
 * shipped stylesheet and canned transcripts — at the two sizes the constitution
 * names (1600×1000 and 390×844), and writes the numbers beside each shot: where
 * the header, the thread, the tray and the composer are, whether the composer is
 * inside the viewport, whether the page overflows horizontally, and the height of
 * every touch target. On a phone it also simulates the keyboard (the visual
 * viewport shrinks, as a keyboard makes it shrink) and measures whether the
 * composer is still in sight — the defect this window exists to prevent.
 *
 *   node scripts/chat-shot.mjs http://127.0.0.1:5173/tools/chat-harness.html \
 *     docs/verification/chat-390.png 390 844 mobile
 *
 * Options in the URL: `?lang=en`, `?empty=1` (no transcript), `?keyboard=1`
 * (installs the simulated keyboard the script moves).
 */
import { chromium } from 'playwright-core';
import { writeFileSync } from 'node:fs';
const url = process.argv[2] || 'http://127.0.0.1:5173/tools/chat-harness.html';
const out = process.argv[3] || 'docs/verification/chat-1600.png';
const width = Number(process.argv[4] || 1600);
const height = Number(process.argv[5] || 1000);
const mobile = process.argv[6] === 'mobile';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true,
  args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
const page = await context.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(url, { waitUntil: 'networkidle', timeout: 120000 });
await page.waitForSelector('.npc-chat', { timeout: 60000 });
await page.waitForTimeout(1200);
const metrics = await page.evaluate(() => {
  const q = (s) => document.querySelector(s);
  const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), bottom: Math.round(r.bottom) }; };
  const composer = q('.npc-composer');
  const section = q('.npc-chat');
  return {
    viewport: { w: window.innerWidth, h: window.innerHeight },
    sheet: box(q('.map-npc-chat')),
    chat: box(section),
    head: box(q('.npc-chat-head')),
    body: box(q('.npc-chat-body')),
    tray: box(q('.npc-tray')),
    composer: box(composer),
    textarea: box(q('.npc-composer textarea')),
    send: box(q('.npc-send')),
    chips: [...document.querySelectorAll('.npc-action')].map((el) => ({ label: el.textContent.trim(), ...box(el) })),
    bubbles: [...document.querySelectorAll('.npc-bubble')].slice(0, 3).map(box),
    overflowingX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    threadScrolls: (() => { const el = q('.npc-chat-body'); return el ? el.scrollHeight > el.clientHeight + 2 : null; })(),
    timeline: document.querySelectorAll('.npc-day').length,
    turns: document.querySelectorAll('.npc-turn').length,
    composerInView: composer ? composer.getBoundingClientRect().bottom <= window.innerHeight + 1 : null,
  };
});
await page.screenshot({ path: out, timeout: 60000 });
const report = { metrics, errors: errors.slice(0, 6) };

// The keyboard of a phone: the same window, with the part of the screen the keys
// leave visible. The composer must still be inside it.
if (await page.evaluate(() => typeof window.__setKeyboard === 'function')) {
  const withKeys = await page.evaluate(() => {
    const height = Math.round(window.innerHeight * 0.55);
    window.__setKeyboard(height);
    return height;
  });
  await page.waitForTimeout(500);
  const keyboard = await page.evaluate(() => {
    const composer = document.querySelector('.npc-composer');
    const sheet = document.querySelector('.npc-chat');
    const r = composer.getBoundingClientRect();
    const s = sheet.getBoundingClientRect();
    return {
      visualHeight: window.visualViewport ? Math.round(window.visualViewport.height) : null,
      sheetTop: Math.round(s.top), sheetBottom: Math.round(s.bottom),
      composerBottom: Math.round(r.bottom),
      inView: r.bottom <= (window.visualViewport ? window.visualViewport.height : window.innerHeight) + 1,
      threadHeight: Math.round(document.querySelector('.npc-chat-body').getBoundingClientRect().height),
    };
  });
  report.keyboard = { simulated: withKeys, ...keyboard };
  await page.screenshot({ path: out.replace(/\.png$/, '-keyboard.png'), timeout: 60000 });
}
writeFileSync(out.replace(/\.png$/, '.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ out, viewport: metrics.viewport, composer: metrics.composer, composerInView: metrics.composerInView, overflowX: metrics.overflowingX, keyboard: report.keyboard ?? null, errors: errors.slice(0, 6) }, null, 2));
await browser.close();
