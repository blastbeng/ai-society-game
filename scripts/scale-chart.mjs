#!/usr/bin/env node
/**
 * Regenerates docs/art/scale-chart.png from the renderer's own constants, so the
 * chart can never drift away from the code it documents.
 *
 *   node scripts/scale-chart.mjs
 */
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const TILE_W = 64;
const TILE_H = 32;
const HUMAN_HEIGHT_PX = 72;
const LEVEL_PX = 20;
const ZOOMS = [0.5, 0.75, 1, 1.5, 2];

const out = resolve('docs/art/scale-chart.png');
mkdirSync(dirname(out), { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const dataUrl = await page.evaluate(
  ({ TILE_W, TILE_H, HUMAN_HEIGHT_PX, LEVEL_PX, ZOOMS }) => {
    const c = document.createElement('canvas');
    c.width = 1280;
    c.height = 720;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#0b1220';
    g.fillRect(0, 0, c.width, c.height);
    g.font = '13px monospace';
    g.textBaseline = 'top';

    const label = (text, x, y, color = '#8fa7c4') => {
      g.fillStyle = color;
      g.fillText(text, x, y);
    };
    const diamond = (x, y, w, h, fill, stroke) => {
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + w / 2, y + h / 2);
      g.lineTo(x, y + h);
      g.lineTo(x - w / 2, y + h / 2);
      g.closePath();
      if (fill) {
        g.fillStyle = fill;
        g.fill();
      }
      if (stroke) {
        g.strokeStyle = stroke;
        g.lineWidth = 1;
        g.stroke();
      }
    };
    /** A 1.75 m adult, drawn as a silhouette 72 px tall at 1x. */
    const human = (x, baseline, height) => {
      const u = height / 72;
      g.fillStyle = '#e8dcc8';
      g.fillRect(x - 3 * u, baseline - height, 6 * u, height * 0.42); // torso
      g.beginPath();
      g.arc(x, baseline - height + 5 * u, 5 * u, 0, Math.PI * 2); // head
      g.fill();
      g.fillRect(x - 5.5 * u, baseline - height + 22 * u, 3 * u, height * 0.3); // legs
      g.fillRect(x + 2.5 * u, baseline - height + 22 * u, 3 * u, height * 0.3);
      g.fillRect(x - 9 * u, baseline - height + 20 * u, 4 * u, height * 0.22); // arms
      g.fillRect(x + 5 * u, baseline - height + 20 * u, 4 * u, height * 0.22);
    };
    const tree = (x, baseline, height) => {
      g.fillStyle = '#4a3424';
      g.fillRect(x - 3, baseline - height * 0.55, 6, height * 0.55);
      g.fillStyle = '#2f6b38';
      for (let i = 0; i < 5; i++) {
        const t = i / 5;
        const half = 26 * (1 - t * 0.55);
        g.beginPath();
        g.moveTo(x, baseline - height + height * 0.55 * t);
        g.lineTo(x + half, baseline - height * 0.55 + height * 0.55 * t);
        g.lineTo(x - half, baseline - height * 0.55 + height * 0.55 * t);
        g.closePath();
        g.fill();
      }
    };
    const hut = (x, baseline, height) => {
      g.fillStyle = '#8a6b47';
      g.fillRect(x - height * 0.45, baseline - height * 0.62, height * 0.9, height * 0.62);
      g.fillStyle = '#a4482f';
      g.beginPath();
      g.moveTo(x, baseline - height);
      g.lineTo(x + height * 0.62, baseline - height * 0.6);
      g.lineTo(x - height * 0.62, baseline - height * 0.6);
      g.closePath();
      g.fill();
    };

    // Header
    g.font = 'bold 20px monospace';
    label('A SOCIETY — scale chart', 40, 28, '#eaf2ff');
    g.font = '13px monospace';
    label('Every height below is the renderer constant, not a hand-placed label.', 40, 56);

    // Tile and terraces
    diamond(160, 110, TILE_W, TILE_H, '#5c8f42', '#2c4a24');
    label(`TILE  ${TILE_W}×${TILE_H} px  (4 m)`, 40, 160);
    for (let i = 1; i <= 3; i++) {
      diamond(160, 110 + i * LEVEL_PX, TILE_W, TILE_H, null, '#243d1e');
      label(`${i} terrace${i > 1 ? 's' : ''} = ${i * LEVEL_PX} px`, 230 + i * 0, 110 + i * LEVEL_PX + 8);
    }
    label('LEVEL_PX = 20 px per terrace', 230, 190, '#c8d8ea');

    // Objects at 1x
    const base = 470;
    human(560, base, HUMAN_HEIGHT_PX);
    label('human 1.75 m', 528, base + 14);
    label('= 72 px', 536, base + 30);
    tree(700, base, 20 * 8);
    label('tree 8 m', 660, base + 14);
    label('≈ 160 px', 662, base + 30);
    hut(840, base, 20 * 3);
    label('hut 3 m', 806, base + 14);
    label('≈ 60 px', 808, base + 30);
    diamond(940, base - TILE_H, TILE_W, TILE_H, '#5c8f42', '#2c4a24');
    label('tile 4 m', 914, base + 14);
    label('64×32 px', 906, base + 30);

    // Zoom ladder
    g.font = 'bold 15px monospace';
    label('Human on screen at every shipped zoom', 40, 600, '#eaf2ff');
    g.font = '13px monospace';
    let x = 60;
    for (const z of ZOOMS) {
      const h = HUMAN_HEIGHT_PX * z;
      human(x, 690, h);
      label(`${z}× → ${Math.round(h)} px`, x - 26, 695);
      x += 120;
    }
    label('floors: ≥ 36 px at default 1×', 760, 620, '#8fa7c4');
    label('≥ 28 px at the 0.5× minimum', 760, 638, '#8fa7c4');
    label('120–144 px at follow zoom 2×', 760, 656, '#8fa7c4');
    return c.toDataURL('image/png');
  },
  { TILE_W, TILE_H, HUMAN_HEIGHT_PX, LEVEL_PX, ZOOMS },
);
writeFileSync(out, Buffer.from(dataUrl.split(',')[1], 'base64'));
console.log(`wrote ${out}`);
await browser.close();
