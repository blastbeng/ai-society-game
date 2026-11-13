// Body sprite contact sheet: draws the body module straight out of the dev
// server, so faces and figures can be judged at 3x and at the real 36 px floor
// before anything reaches the map.
//
//   node scripts/body-preview.mjs            (needs a Vite dev server, see URL)
//
// The sheet is written to docs/verification/bodies-sheet.png.
import { chromium } from 'playwright-core';

const browser = await chromium.launch({
  executablePath: '/usr/bin/chromium',
  headless: true,
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
await page.route('**/src/main.tsx*', (route) => route.fulfill({ status: 200, contentType: 'module/javascript', body: '' }));
await page.goto('http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded' });

const res = await page.evaluate(async () => {
  const mod = await import('/src/render/bodysprite.ts');
  const W = 1600;
  document.body.innerHTML = '';
  document.body.style.margin = '0';
  const cv = document.createElement('canvas');
  cv.id = 'sheet';
  document.body.appendChild(cv);
  const ctx = cv.getContext('2d');

  const looks = [
    { sex: 'male', skin: 0, hair: 0, hairStyle: 0, build: 1.0, muscle: 0.6 },
    { sex: 'female', skin: 2, hair: 1, hairStyle: 1, build: 0.95, muscle: 0.4 },
    { sex: 'male', skin: 3, hair: 3, hairStyle: 2, build: 1.1, muscle: 0.85 },
    { sex: 'female', skin: 1, hair: 2, hairStyle: 0, build: 1.15, muscle: 0.25 },
  ];
  const mk = (f, extra) => ({
    id: 'x', heightM: 1.75, injury: 0, alive: true, action: 'idle', frame: 0.5,
    legRatio: 0.48, posture: 0, ...f, ...extra,
  });
  const dirs = [2, 1, 0, 7, 6, 5, 4, 3];

  // Pass 1: measure, so nothing overlaps whatever the art does to the box.
  const layout = [];
  let cursorY = 26;
  const rowPad = 22;
  const draw = (look, dir, scale, moving, minutes, label, x, baseY) => {
    const pose = mod.poseFor(look, dir, moving, minutes);
    const frame = mod.bodyFrame(look.heightM, false, scale);
    ctx.save();
    ctx.translate(x, baseY - frame.h);
    mod.paintBody(ctx, frame.w, frame.h, look, pose, false, scale);
    ctx.restore();
    ctx.fillStyle = '#dfe7e2';
    ctx.font = '12px sans-serif';
    ctx.fillText(label, x - 4, baseY - frame.h - 6);
    return frame;
  };

  // Canvas height is fixed by content; measure with a throwaway pass.
  const scale = 3;
  const rowsOf = (list, drawRow) => {
    list.forEach((row) => {
      const heights = row.items.map((it) => mod.bodyFrame(it.look.heightM, false, scale).h);
      const rowH = Math.max(...heights) + 34;
      let x = 12;
      row.items.forEach((it, i) => {
        const frame = mod.bodyFrame(it.look.heightM, false, scale);
        layout.push({ ...it, x, baseY: cursorY + rowH - 8, scale });
        x += frame.w + rowPad;
      });
      layout.push({ header: row.title, x: 12, y: cursorY + 14 });
      cursorY += rowH;
    });
  };

  const items = (look, dirsList, extra) =>
    dirsList.map((d) => ({ look: mk(look, extra), dir: d, moving: extra && extra.action === 'move', minutes: 600, label: `dir ${d}` }));

  rowsOf(
    looks.map((l, i) => ({ title: `look ${i} — eight directions`, items: items(l, dirs) })),
    null,
  );
  rowsOf(
    [
      { title: 'stride dir 2 (front, walking away)', items: [0, 1, 2, 3].map((k) => ({ look: mk(looks[0], { action: 'move' }), dir: 2, moving: true, minutes: 600 + k * 0.35, label: `f${k}` })) },
      { title: 'stride dir 0 (profile)', items: [0, 1, 2, 3].map((k) => ({ look: mk(looks[0], { action: 'move' }), dir: 0, moving: true, minutes: 600 + k * 0.35, label: `f${k}` })) },
      { title: 'stride dir 6 (back)', items: [0, 1, 2, 3].map((k) => ({ look: mk(looks[0], { action: 'move' }), dir: 6, moving: true, minutes: 600 + k * 0.35, label: `f${k}` })) },
    ],
    null,
  );
  // Real sizes: zoom 1 and the 0.5 floor, same figures as in the game.
  const realY = cursorY + 96;
  const realLooks = [
    mk(looks[0], {}), mk(looks[1], {}), mk(looks[2], { build: 1.35 }),
    mk(looks[3], { build: 0.82, muscle: 0.9 }), mk(looks[0], { heightM: 1.12 }),
    mk(looks[1], { posture: 0.9 }), mk(looks[0], { injury: 0.8 }),
  ];
  realLooks.forEach((look, i) => {
    const frame = mod.bodyFrame(look.heightM, false, 1);
    ctx.save();
    ctx.translate(24 + i * 46, realY + 80 - frame.h);
    mod.paintBody(ctx, frame.w, frame.h, look, mod.poseFor(look, 2, false, 600), false, 1);
    ctx.restore();
  });
  realLooks.forEach((look, i) => {
    const frame = mod.bodyFrame(look.heightM, false, 0.5);
    ctx.save();
    ctx.translate(420 + i * 30, realY + 80 - frame.h);
    mod.paintBody(ctx, frame.w, frame.h, look, mod.poseFor(look, 2, false, 600), false, 0.5);
    ctx.restore();
  });

  const H = realY + 120;
  cv.width = W;
  cv.height = H;
  // The canvas was resized: replay everything at the final size.
  ctx.fillStyle = '#33443b';
  ctx.fillRect(0, 0, W, H);
  layout.forEach((it) => {
    if (it.header) {
      ctx.fillStyle = '#9fb3a6';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(it.header, it.x, it.y);
      return;
    }
    draw(it.look, it.dir, it.scale, it.moving, it.minutes, it.label, it.x, it.baseY);
  });
  ctx.fillStyle = '#9fb3a6';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('zoom 1x (real size)', 12, realY - 10);
  ctx.fillText('zoom 0.5x (36 px floor)', 410, realY - 10);
  realLooks.forEach((look, i) => {
    const frame = mod.bodyFrame(look.heightM, false, 1);
    ctx.save();
    ctx.translate(24 + i * 46, realY + 80 - frame.h);
    mod.paintBody(ctx, frame.w, frame.h, look, mod.poseFor(look, 2, false, 600), false, 1);
    ctx.restore();
  });
  realLooks.forEach((look, i) => {
    const frame = mod.bodyFrame(look.heightM, false, 0.5);
    ctx.save();
    ctx.translate(420 + i * 30, realY + 80 - frame.h);
    mod.paintBody(ctx, frame.w, frame.h, look, mod.poseFor(look, 2, false, 600), false, 0.5);
    ctx.restore();
  });
  return { w: W, h: H };
});
console.log(res);
await page.locator('#sheet').screenshot({ path: 'docs/verification/bodies-sheet.png' });
await browser.close();
