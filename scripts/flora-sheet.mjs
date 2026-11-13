// Flora contact sheet: every life form the world grows, drawn by the same
// painters the map uses, at the size the map draws them (64 px = 1.75 m).
//
//   npm run dev --workspace @ais/web      (a Vite dev server, default :5173)
//   node scripts/flora-sheet.mjs
//
// Writes two artefacts:
//   docs/verification/flora-sheet.png    the gallery: every species, three ages,
//                                        three specimens, plus the ground cover
//   docs/verification/flora-desert.png   the arid flora at 3× on desert ground,
//                                        where a cactus has to read as a cactus
//
// The dev server is `AIS_WEB_URL`, default http://127.0.0.1:5173/.
import { chromium } from 'playwright-core';

const url = process.env.AIS_WEB_URL || 'http://127.0.0.1:5173/';

const browser = await chromium.launch({
  executablePath: '/usr/bin/chromium',
  headless: true,
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 3000, height: 2800 } });
await page.route('**/src/main.tsx*', (route) => route.fulfill({ status: 200, contentType: 'module/javascript', body: '' }));
await page.goto(url, { waitUntil: 'domcontentloaded' });

/** Shared by both sheets: the modules and the gallery geometry. */
const gallery = await page.evaluate(async () => {
  const art = await import('/src/render/textures.ts');
  const flora = await import('/src/render/flora.ts');
  const iso = await import('/src/render/iso.ts');
  const species = ['pine', 'broadleaf', 'birch', 'palm', 'acacia', 'juniper', 'mangrove', 'cactus', 'agave', 'shrub', 'dead'];
  const bands = [0, 3, 7];
  const specimens = [0, 1, 2];
  const cellW = 320;
  const cellH = 210;
  const labelW = 120;
  const head = 64;
  const coverRows = 2;
  const cv = document.createElement('canvas');
  cv.width = labelW + cellW * bands.length * specimens.length;
  cv.height = head + cellH * species.length + coverRows * cellH;
  cv.id = 'flora';
  document.body.innerHTML = '';
  document.body.style.margin = '0';
  document.body.appendChild(cv);
  const ctx = cv.getContext('2d');
  // A neutral ground, not grass: a green silhouette on green grass is exactly
  // the judgement this sheet has to make possible (the colours are checked on
  // the map, the silhouette here).
  ctx.fillStyle = '#d9dbd0';
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.fillStyle = 'rgba(20,30,24,0.12)';
  for (let r = 0; r < species.length + coverRows; r++) ctx.fillRect(0, head + r * cellH, cv.width, 1);
  ctx.fillStyle = '#1a2430';
  ctx.font = '15px sans-serif';
  ctx.fillText('Flora of the world — every species at the size the map draws it (64 px = 1.75 m)', 12, 24);
  ctx.font = '12px sans-serif';
  ctx.fillText('columns: band 0 / 3 / 7 (youngest, middle, oldest) x specimen 0 / 1 / 2 — a stand is a population, not a stamp', 12, 44);

  // A person for scale, in the margin of the first row.
  ctx.strokeStyle = '#3b4638';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(labelW - 26, head + 6);
  ctx.lineTo(labelW - 26, head + 6 + iso.HUMAN_HEIGHT_PX);
  ctx.stroke();
  ctx.save();
  ctx.translate(labelW - 10, head + 6 + iso.HUMAN_HEIGHT_PX);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#3b4638';
  ctx.font = '10px sans-serif';
  ctx.fillText('1.75 m', 0, 0);
  ctx.restore();

  species.forEach((sp, row) => {
    const y0 = head + row * cellH;
    ctx.fillStyle = '#1a2430';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(sp, 10, y0 + cellH / 2);
    ctx.font = '10px sans-serif';
    ctx.fillStyle = '#4a554a';
    const [lo, hi] = [flora.TREE_DRAWN_PX[sp][0], flora.TREE_DRAWN_PX[sp][1]];
    ctx.fillText(`${lo}–${hi} px`, 10, y0 + cellH / 2 + 14);
    bands.forEach((band, bi) => {
      specimens.forEach((s, si) => {
        const frame = flora.treeFrame(sp, band);
        const x = labelW + (bi * specimens.length + si) * cellW + (cellW - frame.w) / 2;
        const y = y0 + (cellH - frame.h) / 2;
        // The painters draw into their own frame from (0, 0), so the sheet only
        // has to put that frame where it belongs.
        ctx.save();
        ctx.translate(x, y);
        art.drawTree(ctx, sp, band, false, frame.w, frame.h, s);
        ctx.restore();
      });
    });
  });

  // The ground cover, which no tree row can show: the same tufts in the two
  // palettes a biome can ask for, and the scrub of a meadow beside the scrub of
  // a steppe. Magnified 3× so a 16 px sprite can be judged.
  const coverY = head + species.length * cellH;
  ctx.fillStyle = '#1a2430';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('ground cover', 10, coverY + 40);
  ctx.font = '10px sans-serif';
  ctx.fillStyle = '#4a554a';
  ctx.fillText('lush / dry, 3×', 10, coverY + 56);
  for (const [ci, cover] of ['lush', 'dry'].entries()) {
    for (let v = 0; v < 8; v++) {
      const x = labelW + (ci * 8 + v) * 60;
      const y = coverY + 12 + ci * 84;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(3, 3);
      art.drawTuft(ctx, v, cover);
      ctx.restore();
    }
  }
  ctx.fillStyle = '#1a2430';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('scrub', 10, coverY + cellH - 60);
  ctx.font = '10px sans-serif';
  ctx.fillStyle = '#4a554a';
  ctx.fillText('lush / dry', 10, coverY + cellH - 44);
  ['lush', 'dry'].forEach((cover, ci) => {
    for (let k = 0; k < 6; k++) {
      const band = 1 + (k % 3) * 2;
      const frame = flora.treeFrame('shrub', band);
      const x = labelW + (ci * 6 + k) * 150 + (150 - frame.w) / 2;
      const y = coverY + cellH - 120 + (120 - frame.h);
      ctx.save();
      ctx.translate(x, y);
      art.drawTree(ctx, 'shrub', band, false, frame.w, frame.h, k % 3, cover);
      ctx.restore();
    }
  });
  return { w: cv.width, h: cv.height };
});

console.log('gallery', gallery.w, 'x', gallery.h);
await page.locator('#flora').screenshot({ path: 'docs/verification/flora-sheet.png' });
console.log('-> docs/verification/flora-sheet.png');

/**
 * The arid flora at 3×, on the ground it actually stands on. This is the sheet
 * that answers "is there a cactus in the desert": the gallery can only say the
 * silhouette is drawn, not that it reads as the plant.
 */
const detail = await page.evaluate(async () => {
  const art = await import('/src/render/textures.ts');
  const flora = await import('/src/render/flora.ts');
  const rows = [
    { label: 'cactus (hot desert)', species: 'cactus', bands: [1, 4, 7], specimens: [0, 1, 2] },
    { label: 'agave (hot / cold desert)', species: 'agave', bands: [1, 4, 7], specimens: [0, 1, 2] },
    { label: 'juniper (steppe / alpine)', species: 'juniper', bands: [2, 5, 7], specimens: [0, 1, 2] },
    { label: 'acacia (savanna)', species: 'acacia', bands: [1, 4, 7], specimens: [0, 1, 2] },
    { label: 'dead snag (badlands)', species: 'dead', bands: [1, 4, 7], specimens: [0, 1, 2] },
  ];
  const zoom = 3;
  const cellW = 260;
  const labelW = 190;
  const rowH = 330;
  const head = 40;
  const cv = document.createElement('canvas');
  cv.width = labelW + cellW * 3;
  cv.height = head + rowH * rows.length + 60;
  cv.id = 'flora-detail';
  document.body.innerHTML = '';
  document.body.style.margin = '0';
  document.body.appendChild(cv);
  const ctx = cv.getContext('2d');
  // The hot-desert ground of the model, and the straw of the steppe for the
  // scrub row: the plants are judged on the colour they are seen against.
  ctx.fillStyle = '#dbbd83';
  ctx.fillRect(0, 0, cv.width, cv.height - 60);
  ctx.fillStyle = '#a09f68';
  ctx.fillRect(0, cv.height - 60, cv.width, 60);
  ctx.fillStyle = '#2a2318';
  ctx.font = '15px sans-serif';
  ctx.fillText('Arid flora at 3× on desert ground (the last strip is steppe straw)', 10, 24);
  rows.forEach((row, r) => {
    const y0 = head + r * rowH;
    ctx.fillStyle = '#2a2318';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(row.label, 10, y0 + rowH / 2);
    row.bands.forEach((band, bi) => {
      row.specimens.forEach((s, si) => {
        const frame = flora.treeFrame(row.species, band);
        const x = labelW + (bi * 3 + si) * cellW + (cellW - frame.w * zoom) / 2;
        const y = y0 + (rowH - frame.h * zoom);
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(zoom, zoom);
        art.drawTree(ctx, row.species, band, false, frame.w, frame.h, s);
        ctx.restore();
        // The contact point, so a floating sprite is visible.
        ctx.fillStyle = 'rgba(60,40,20,0.25)';
        ctx.fillRect(x, y + frame.h * zoom, frame.w * zoom, 1);
      });
    });
  });
  // The scrub and the straw that grow between them.
  for (let k = 0; k < 6; k++) {
    const frame = flora.treeFrame('shrub', 1 + (k % 3) * 2);
    const x = labelW + k * 150 + (150 - frame.w * 2) / 2;
    const y = cv.height - 20 - frame.h * 2;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(2, 2);
    art.drawTree(ctx, 'shrub', 1 + (k % 3) * 2, false, frame.w, frame.h, k % 3, 'dry');
    ctx.restore();
  }
  return { w: cv.width, h: cv.height };
});

console.log('detail', detail.w, 'x', detail.h);
await page.locator('#flora-detail').screenshot({ path: 'docs/verification/flora-desert.png' });
console.log('-> docs/verification/flora-desert.png');
await browser.close();
