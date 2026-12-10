// Heap contact sheet: the heaps a band raises, drawn at the map's own scale by
// the real painter and measured by the real geometry, beside the pancake the
// same mass used to be drawn as.
//
//   NODE_ENV=development npx vite --host 127.0.0.1 --port 5173 \
//     --config apps/web/vite.config.ts apps/web
//   npx tsx scripts/heap-sheet.mts
//
// Writes docs/verification/heap-shape-145.png. The masses are the ones the
// invented rules actually carry (`STRUCTURE.MATTER_MIN_KG` to `MATTER_MAX_KG`),
// the numbers come from `@ais/world` itself (`heapBaseM`, `structureHeightM`,
// `MATERIALS`), and the sprite is the shipped `paintHeap` at 1× and at the
// follow zoom — so the sheet cannot say something the game does not do.
//
// The left half of the sheet is the **defect**, kept on purpose: before session
// 143 a heap's height came from the ground its rule *claimed* (a slab over the
// claimed footprint) instead of from its own mass, so 9.6 t of earth was drawn
// as a grey disc three tiles wide and 0.15 m high. `pancakeHeightM` below is that
// formula, quoted from `4cf79de^:packages/world/src/structure.ts` and used only
// to draw the "before" for the record: nothing in the product imports it.
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { MATERIALS, STRUCTURE, WORLD, heapBaseM, structureHeightM } from '@ais/world';

const url = process.env.AIS_WEB_URL || 'http://127.0.0.1:5173/';
const out = 'docs/verification/heap-shape-145.png';

const density = MATERIALS.soil.massKgPerM3;

/** The pre-session-143 height: a slab spreading over the footprint the rule claimed. */
function pancakeHeightM(matterKg: number, spanTiles: number): number {
  const side = spanTiles * WORLD.TILE_METRES;
  const heap = (3 * (matterKg / density)) / (side * side);
  const repose = (side / 2) * Math.tan((STRUCTURE.ANGLE_OF_REPOSE_DEG * Math.PI) / 180);
  return Math.min(heap, repose);
}

const masses = [STRUCTURE.MATTER_MIN_KG, 1600, 4800, STRUCTURE.MATTER_MAX_KG];
const plan = masses.map((massKg) => ({
  massKg,
  baseM: heapBaseM(massKg, density),
  heightM: structureHeightM(massKg, density),
  beforeBaseM: 3 * WORLD.TILE_METRES, // the widest ground a rule may claim
  beforeHeightM: pancakeHeightM(massKg, 3),
}));

const browser = await chromium.launch({
  executablePath: '/usr/bin/chromium',
  headless: true,
  args: ['--no-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
// The app itself is not needed: the sheet imports the render modules directly.
await page.route('**/src/main.tsx*', (route) => route.fulfill({ status: 200, contentType: 'module/javascript', body: '' }));
await page.goto(url, { waitUntil: 'domcontentloaded' });

const payload = plan.map((p) => ({
  ...p,
  density,
  tileM: WORLD.TILE_METRES,
  repose: STRUCTURE.ANGLE_OF_REPOSE_DEG,
  ground: MATERIALS.soil.ground[0],
  line: 'rgba(0,0,0,0.3)',
}));
// The drawing lives in a module the page fetches by URL (see the file): a
// function serialised through `page.evaluate` is rewritten by the runner's own
// bundler and arrives in the browser with helpers that do not exist there.
const pageUrl = new URL('./heap-sheet.page.mjs', import.meta.url).pathname;
const dataUrl = await page.evaluate(
  async (args) => (await import(args.mod)).draw(args.payload),
  { mod: `/@fs${pageUrl}`, payload },
);

const base64 = dataUrl.replace(/^data:image\/png;base64,/, '');
writeFileSync(out, Buffer.from(base64, 'base64'));
await browser.close();
console.log(`wrote ${out}`);
