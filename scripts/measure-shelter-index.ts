// What one body's sense costs a band that has built — measured, not asserted.
//
//   npx tsx scripts/measure-shelter-index.ts
//
// `BodyWorld.local()` asks, on every sense of every step, what the heaps around
// the point break of the wind. Before session 127 that question walked every
// heap the world had ever raised, so a band that builds made each sense more
// expensive: the 1000-day demography run on seed 1234 with 1000+ heaps was still
// going after 80 minutes, against 10 for the same seed and the same ground with
// nothing raised. This prints the cost of the same reads against a growing
// number of heaps, for the full walk and for the cell index in `structure.ts`,
// and it proves the two answers are the same tile for tile.
//
// The heaps are scattered over the site a band works around its camp, exactly as
// a long-lived band leaves them. Nothing here is authored and nothing is
// written: the script only asks both readers the same questions and times them.

import { STRUCTURE, shelterIn, shelterIndexOf, structureShelterAt, type Structure } from '@ais/world';
import { createRuntime } from '../apps/server/src/sim';

/** Tiles read per run: the same work at every heap count. */
const READS = 20_000;
/** The square of tiles around the spawn the band senses and walks. */
const SPAN = 100;
/** How many heaps to measure. */
const COUNTS = [0, 10, 100, 400, 1_000, 2_000];

const rt = createRuntime({ seed: 1234 });
const at = { x: Math.round(rt.spawn.x), y: Math.round(rt.spawn.y) };

/** A heap at position i of the site, deterministic and spread over the patch. */
function heapAt(i: number): Structure {
  let state = (i + 1) * 2_654_435_761;
  const next = (): number => {
    state = (state * 1_664_525 + 1_013_904_223) >>> 0;
    return state / 0x1_0000_0000;
  };
  return {
    id: `measure-h${i}`, kindId: 'k', ruleId: 'r', builderId: 'measure',
    x: at.x + Math.round((next() - 0.5) * SPAN),
    y: at.y + Math.round((next() - 0.5) * SPAN),
    spanTiles: 1 + Math.floor(next() * STRUCTURE.SPAN_MAX_TILES),
    heightM: 0.3 + next() * (STRUCTURE.MAX_HEIGHT_M - 0.3),
    matterKg: STRUCTURE.MATTER_MIN_KG + Math.round(next() * (STRUCTURE.MATTER_MAX_KG - STRUCTURE.MATTER_MIN_KG)),
    densityKgM3: 1_400, material: 'soil', taken: [], since: 0,
  };
}

function reads(): Array<{ x: number; y: number }> {
  const out: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < READS; i++) {
    out.push({
      x: at.x + (i % SPAN) - SPAN / 2,
      y: at.y + (Math.floor(i / SPAN) % SPAN) - SPAN / 2,
    });
  }
  return out;
}

const PATCH = reads();

function time(count: number): void {
  const heaps = Array.from({ length: count }, (_, i) => heapAt(i));
  const index = shelterIndexOf(heaps);

  const t0 = performance.now();
  let walked = 0;
  for (const p of PATCH) walked += structureShelterAt(heaps, p.x, p.y);
  const walkMs = performance.now() - t0;

  const t1 = performance.now();
  let indexed = 0;
  for (const p of PATCH) indexed += shelterIn(index, p.x, p.y);
  const indexMs = performance.now() - t1;

  // The answers must be the same questions answered the same way, or the timing
  // means nothing: a tolerance is not needed, the two are the same arithmetic.
  let mismatches = 0;
  for (const p of PATCH) {
    if (structureShelterAt(heaps, p.x, p.y) !== shelterIn(index, p.x, p.y)) mismatches++;
  }

  console.log(JSON.stringify({
    heaps: count,
    reads: READS,
    walkMs: Math.round(walkMs),
    indexMs: Math.round(indexMs),
    walkUsPerRead: Number(((walkMs * 1000) / READS).toFixed(3)),
    indexUsPerRead: Number(((indexMs * 1000) / READS).toFixed(3)),
    speedup: Number((walkMs / Math.max(indexMs, 0.001)).toFixed(1)),
    mismatches,
    // Sums the run really used: a compiler may not skip the reads.
    checksums: [Number(walked.toFixed(3)), Number(indexed.toFixed(3))],
  }));
}

for (const count of COUNTS) time(count);
