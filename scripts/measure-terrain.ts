// What the ground costs the world that generates it — measured, not asserted.
//
//   npx tsx scripts/measure-terrain.ts
//   npx tsx scripts/measure-terrain.ts --chunks 40
//
// The three prices an infinite map pays for ever (session 51 named them, this
// harness is how the next session reads them):
//
// - a tile in ground the water has already flooded (the map's streamer, a
//   camera panning back over what it has seen);
// - a tile in ground nobody has flooded yet (a band that travels, a camera that
//   crosses a region boundary): the block's flood, shared over the 1 024 tiles
//   of a chunk;
// - one hydrology block, paid once by whoever first asks about that 512-tile
//   square — the stall a travelling band feels.
//
// The digest is printed so a change of *values* cannot hide behind a change of
// speed: the same seed must print the same 12 hex digits before and after any
// work on the generator (session 53: 0.0344 → 0.0172 ms a tile, digest equal).

import { createHash } from 'node:crypto';
import {
  WORLD, generateChunk, getHydrologyBlock, terrainCacheCells,
} from '@ais/world';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const SEED = Number(arg('seed', '424242'));
const CHUNKS = Math.max(4, Number(arg('chunks', '24')));
const TILES = WORLD.CHUNK_TILES * WORLD.CHUNK_TILES;

function digestOf(seed: number, cx: number, cy: number): string {
  const chunk = generateChunk(seed, cx, cy);
  const h = createHash('sha256');
  for (const t of chunk.tiles) {
    h.update(`${t.x},${t.y},${t.height.toFixed(4)},${t.level},${t.biome},${t.water?.kind ?? '-'},${t.tree?.species ?? '-'};`);
  }
  return h.digest('hex').slice(0, 12);
}

function timed(n: number, f: (i: number) => void): number {
  const t0 = performance.now();
  for (let i = 0; i < n; i++) f(i);
  return performance.now() - t0;
}

// A first block and a first chunk pay the compiler, not the planet: warm the JIT
// outside every measurement.
for (let k = 0; k < 6; k++) getHydrologyBlock(SEED, 900 + k * 600, 700);
for (let k = 0; k < 4; k++) generateChunk(SEED, 9000 + k, 9000);

// One square of ground, generated twice: the first pass pays its block, the
// second is the price of a tile whose water is already known.
const areaOf = (i: number): [number, number] => [10_000 + (i % 6), 20_000 + Math.floor(i / 6)];
for (let i = 0; i < CHUNKS; i++) generateChunk(SEED, ...areaOf(i));
const flooded = timed(CHUNKS, (i) => { generateChunk(SEED, ...areaOf(i)); });

// Chunks a whole block apart, so each one meets water nobody has flooded.
const freshOf = (i: number): [number, number] => [400 + i * 16, 600 + i * 16];
const fresh = timed(CHUNKS, (i) => { generateChunk(SEED, ...freshOf(i)); });

// The block itself, averaged over squares far from anything above.
const BLOCKS = 4;
let blockMs = 0;
for (let k = 0; k < BLOCKS; k++) {
  const t0 = performance.now();
  getHydrologyBlock(SEED, 2000 + k * 97, -3000 - k * 89);
  blockMs += performance.now() - t0;
}

console.log(JSON.stringify({
  seed: SEED,
  chunks: CHUNKS,
  chunkMsFlooded: Number((flooded / CHUNKS).toFixed(2)),
  tileMsFlooded: Number((flooded / CHUNKS / TILES).toFixed(4)),
  chunkMsFresh: Number((fresh / CHUNKS).toFixed(2)),
  tileMsFresh: Number((fresh / CHUNKS / TILES).toFixed(4)),
  hydroBlockMs: Number((blockMs / BLOCKS).toFixed(1)),
  memoCells: terrainCacheCells(),
  digest: digestOf(SEED, 3, -2),
}));
