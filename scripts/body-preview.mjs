// Body sprite contact sheet: draws the body module straight out of the dev
// server, so faces and figures can be judged at 3x and at the real 36 px floor
// before anything reaches the map.
//
//   node scripts/body-preview.mjs            (needs a Vite dev server, see URL)
//   node scripts/body-preview.mjs --faces    (the face sheet: 8 directions x 5 looks)
//
// The sheet is written to docs/verification/bodies-sheet.png, the face sheet to
// docs/verification/faces-8dir.png. The dev server is `AIS_WEB_URL`, default
// http://127.0.0.1:5173/.
import { chromium } from 'playwright-core';

const url = process.env.AIS_WEB_URL || 'http://127.0.0.1:5173/';
const facesOnly = process.argv.includes('--faces');

const browser = await chromium.launch({
  executablePath: '/usr/bin/chromium',
  headless: true,
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
await page.route('**/src/main.tsx*', (route) => route.fulfill({ status: 200, contentType: 'module/javascript', body: '' }));
await page.goto(url, { waitUntil: 'domcontentloaded' });

/**
 * The face sheet. A face is the smallest thing the painter draws and the easiest
 * place for a defect to hide: two eyes that fuse into one are a cyclops at the
 * map's own size and nobody sees it at 3x. This draws the eight directions of
 * five people at exactly the size the map uses (72 px at 1x) and magnifies the
 * PNG by four so a human can judge it.
 */
if (facesOnly) {
  const shot = await page.evaluate(async () => {
    const mod = await import('/src/render/bodysprite.ts');
    // The cast is chosen to prove the two rules a player can see: a woman of
    // any age has no facial hair, a man grows one with the years, a boy has
    // none. Ages are in the look because the painter reads them (see
    // `facialHairOf` in bodysprite.ts), and the two men are found by asking the
    // rule itself for a full beard and for a bare face — the sheet shows the
    // range of what a body can be, not one lucky identity.
    const withId = (base, like) => {
      for (let i = 0; i < 80; i++) {
        const id = `${base}-${i}`;
        const look = { ...like, id };
        const g = mod.facialHairOf(look);
        if (base.startsWith('beard') ? g >= 0.8 : g === 0) return look;
      }
      return { ...like, id: base };
    };
    const looks = [
      withId('beard-man', { sex: 'male', skin: 0, hair: 0, hairStyle: 0, build: 1, heightM: 1.82, muscle: 0.7, ageYears: 50 }),
      withId('bare-man', { sex: 'male', skin: 2, hair: 2, hairStyle: 0, build: 1.14, heightM: 1.9, muscle: 0.85, ageYears: 50 }),
      { id: 'woman-28', sex: 'female', skin: 1, hair: 1, hairStyle: 1, build: 0.92, heightM: 1.64, muscle: 0.4, ageYears: 28 },
      { id: 'woman-70', sex: 'female', skin: 3, hair: 0, hairStyle: 2, build: 1, heightM: 1.7, muscle: 0.5, ageYears: 70 },
      { id: 'boy-12', sex: 'male', skin: 1, hair: 3, hairStyle: 1, build: 0.85, heightM: 1.45, muscle: 0.3, ageYears: 12 },
    ];
    const dirs = [2, 1, 0, 7, 6, 5, 4, 3];
    const cellW = 90, cellH = 96;
    const cv = document.createElement('canvas');
    cv.width = cellW * dirs.length;
    cv.height = cellH * looks.length;
    cv.id = 'faces';
    document.body.innerHTML = '';
    document.body.style.margin = '0';
    document.body.appendChild(cv);
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#cfd8cf';
    ctx.fillRect(0, 0, cv.width, cv.height);
    looks.forEach((look, row) => {
      dirs.forEach((dir, col) => {
        const frame = mod.bodyFrame(1.75, false, 1);
        const pose = { dir, frame: 0, lying: false, dead: false, moving: false };
        ctx.save();
        ctx.translate(col * cellW + (cellW - frame.w) / 2, row * cellH + 8);
        mod.paintBody(ctx, frame.w, frame.h, { ...look, id: 'face', alive: true }, pose, false, 1);
        ctx.restore();
        ctx.fillStyle = '#223';
        ctx.font = '11px monospace';
        ctx.fillText('d' + dir, col * cellW + 4, row * cellH + 14);
      });
    });
    // The age sheet is the proof a player can also make by eye: the same body
    // at twenty and at sixty. On a woman the two drawings must be *identical
    // pixel for pixel* (a beard is a man's, and age draws nothing else on a
    // face); on a bearded man they must differ, or the rule is not in the
    // drawing at all.
    const differs = (look) => {
      const paint = (ageYears) => {
        const frame = mod.bodyFrame(look.heightM, false, 1);
        const c = document.createElement('canvas');
        c.width = frame.w;
        c.height = frame.h;
        const g = c.getContext('2d');
        mod.paintBody(g, frame.w, frame.h, { ...look, ageYears, alive: true },
          { dir: 2, frame: 0, lying: false, dead: false, moving: false }, false, 1);
        return g.getImageData(0, 0, frame.w, frame.h).data;
      };
      const young = paint(20);
      const old = paint(60);
      let n = 0;
      for (let i = 0; i < young.length; i += 4) {
        if (young[i] !== old[i] || young[i + 1] !== old[i + 1] || young[i + 2] !== old[i + 2] || young[i + 3] !== old[i + 3]) n++;
      }
      return n;
    };
    /**
     * The jaw test: hair that hangs long must not land on a face.
     *
     * The defect a player reported (2026-11-13) was a curtain of long hair
     * painted behind the skull but as wide as the forehead, so at the map's own
     * size it showed all round the chin: every long-haired body wore a beard.
     * The proof that it is gone is exact and cheap — paint the same body with a
     * long fall and with short hair, and compare the box where the mouth and
     * the chin are. A hair style may change the head; it may not change the jaw.
     */
    const jawDiff = (look) => {
      const paint = (hairStyle) => {
        const frame = mod.bodyFrame(look.heightM, false, 1);
        const c = document.createElement('canvas');
        c.width = frame.w;
        c.height = frame.h;
        const g = c.getContext('2d');
        mod.paintBody(g, frame.w, frame.h, { ...look, hairStyle, alive: true },
          { dir: 2, frame: 0, lying: false, dead: false, moving: false }, false, 1);
        return { data: g.getImageData(0, 0, frame.w, frame.h).data, w: frame.w, h: frame.h };
      };
      const long = paint(1);
      const short = paint(0);
      const px = Math.max(18, Math.round(look.heightM * mod.BODY_PX_PER_M));
      const r = px * 0.07;
      const cx = Math.round(long.w / 2);
      // The crown is the topmost opaque row; a front head is 1.14 radii tall
      // above its centre, so the jaw sits a little under it.
      let top = 0;
      for (let y = 0; y < long.h; y++) {
        const i = (y * long.w + cx) * 4;
        if (long.data[i + 3] > 40) { top = y; break; }
      }
      const cy = top + r * 1.14;
      let n = 0;
      // The centre of the lower face, not its corners: hair legitimately hangs
      // beside a jaw, and only the mouth and the chin are the face's own.
      for (let y = Math.round(cy + r * 0.55); y <= Math.round(cy + r * 0.9); y++) {
        for (let x = Math.round(cx - r * 0.26); x <= Math.round(cx + r * 0.26); x++) {
          const i = (y * long.w + x) * 4;
          // Only opaque pixels count: the fringe of a 4-px chin is antialiasing,
          // and a beard painted on a face would be opaque over a whole patch.
          if (Math.min(long.data[i + 3], short.data[i + 3]) < 200) continue;
          if (long.data[i] !== short.data[i] || long.data[i + 1] !== short.data[i + 1]
            || long.data[i + 2] !== short.data[i + 2] || long.data[i + 3] !== short.data[i + 3]) n++;
        }
      }
      return n;
    };
    const measured = looks.map((l) => ({
      id: l.id,
      sex: l.sex,
      beard: mod.facialHairOf(l),
      differingPixels: differs(l),
      jawFromHair: jawDiff(l),
    }));
    return { w: cv.width, h: cv.height, measured };
  });
  await page.locator('#faces').screenshot({ path: 'docs/verification/faces-8dir.png' });
  console.log('faces', shot.w, 'x', shot.h, '-> docs/verification/faces-8dir.png');
  let failed = false;
  for (const row of shot.measured) {
    console.log(`  ${row.id.padEnd(12)} ${row.sex.padEnd(6)} beard ${row.beard.toFixed(2)}  20y vs 60y: ${row.differingPixels} px differ  jaw from hair: ${row.jawFromHair} px`);
    if (row.jawFromHair !== 0) failed = true;
  }
  if (failed) console.log('  FAIL: a long fall of hair changes the jaw — hair is on a face again.');
  await browser.close();
  process.exit(failed ? 1 : 0);
}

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
