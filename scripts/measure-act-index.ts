// What one tile read costs a world that has moved ground — measured, not
// asserted.
//
//   npx tsx scripts/measure-act-index.ts
//
// Every heap the band raises digs a hole, and every hole is an act in the
// elevation field. Before session 126 `groundAt` walked every act of the world
// to answer one tile, so a world that lived made each question more expensive:
// this prints the cost of the same 20 000 reads against a growing number of
// holes, and the numbers are the evidence for the act index in `ground.ts`.
//
// The acts are the holes of heaps (`cutShiftOf`), spread over the site a band
// works around its camp, exactly as the band digs them. Nothing here is
// authored and nothing is written: the script only asks the body layer for
// tiles and times the answer.

import { cutShiftOf, type Structure } from '@ais/world';
import { createRuntime } from '../apps/server/src/sim';

/** Tiles read per run: the same work at every act count. */
const READS = 20_000;
/** The square of tiles around the spawn the band senses and walks. */
const SPAN = 100;
/** How many holes to measure. */
const COUNTS = [0, 10, 50, 100, 200, 400];

const rt = createRuntime({ seed: 1234 });
const world = rt.bodyWorld;
const at = { x: Math.round(rt.spawn.x), y: Math.round(rt.spawn.y) };

/** A one-tile hole of 9 600 kg, at tile i of the site a band works. */
function hole(i: number): Structure | null {
  const x = at.x + ((i * 7) % 25) - 12;
  const y = at.y + ((i * 11) % 25) - 12;
  return {
    id: `measure-h${i}`, x, y, spanTiles: 1, since: 0, builderId: 'measure',
    matterKg: 9_600, taken: [{ x, y, kg: 9_600, depthM: 0.3 }], densityKgM3: 1_400,
  } as unknown as Structure;
}

function timeReads(count: number): void {
  const holes = Array.from({ length: count }, (_, i) => hole(i));
  const shifts = holes.flatMap((h) => {
    const cut = h ? cutShiftOf(h) : null;
    return cut ? [cut] : [];
  });
  world.setShifts(shifts);
  const t0 = performance.now();
  let sum = 0;
  for (let i = 0; i < READS; i++) {
    const x = at.x + (i % SPAN) - SPAN / 2;
    const y = at.y + (Math.floor(i / SPAN) % SPAN) - SPAN / 2;
    sum += world.tile(x, y).height;
  }
  const ms = performance.now() - t0;
  console.log(JSON.stringify({
    acts: shifts.length,
    reads: READS,
    ms: Math.round(ms),
    usPerRead: Number(((ms * 1000) / READS).toFixed(3)),
    // A sum the run really used: a compiler may not skip the reads.
    checksumM: Math.round(sum),
  }));
}

for (const count of COUNTS) timeReads(count);
