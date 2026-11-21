// What the water's edge is shaped like — measured, not asserted.
//
//   npx tsx scripts/measure-shore.ts --seed 1234
//   npx tsx scripts/measure-shore.ts --seed 1234 --radius 320 --steps 12
//
// A shore is a wet tile with a dry four-neighbour. For every shore of the
// sampled square this harness walks *offshore* — always to the deepest wet
// neighbour — and reads the water's depth tile by tile. What comes out is the
// number behind the sentence "a body entering the water steps off a shelf that
// does not exist" (session 81):
//
// - **first** : the share of shores whose first wet tile a body can stand in
//   (`depth <= BODY.WADE_DEPTH_M`) — wading, not swimming;
// - **drop**  : the share of shores with a step of more than `--drop` metres
//   between two adjacent tiles of the profile — a bed that is a wall;
// - **slope** : the median rise of depth per tile over the first five tiles;
// - the profile itself, per offset, sea and lake apart.
//
// The seed and the digest are printed so a change of *numbers* cannot hide
// behind a change of shape: the same seed must print the same digest before
// and after any work on the ground.

import { createHash } from 'node:crypto';
import { BODY, WORLD, generateChunk } from '@ais/world';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const SEED = Number(arg('seed', '1234'));
const CX = Number(arg('x', '812'));
const CY = Number(arg('y', '640'));
const RADIUS = Math.max(24, Number(arg('radius', '240')));
const STEPS = Math.max(2, Number(arg('steps', '12')));
const DROP = Math.max(0, Number(arg('drop', '1')));

interface Cell {
  h: number;
  level: number;
  kind: 'sea' | 'lake' | 'river' | null;
  depth: number;
}

const x0 = CX - RADIUS;
const y0 = CY - RADIUS;
const side = RADIUS * 2;
const cells = new Map<string, Cell>();
const c0 = Math.floor(x0 / WORLD.CHUNK_TILES);
const c1 = Math.floor((x0 + side - 1) / WORLD.CHUNK_TILES);
const r0 = Math.floor(y0 / WORLD.CHUNK_TILES);
const r1 = Math.floor((y0 + side - 1) / WORLD.CHUNK_TILES);

const t0 = performance.now();
for (let cy = r0; cy <= r1; cy++) {
  for (let cx = c0; cx <= c1; cx++) {
    const chunk = generateChunk(SEED, cx, cy);
    for (const t of chunk.tiles) {
      if (t.x < x0 || t.y < y0 || t.x >= x0 + side || t.y >= y0 + side) continue;
      cells.set(`${t.x},${t.y}`, {
        h: t.height,
        level: t.level,
        kind: t.water?.kind ?? null,
        depth: t.water?.depth ?? 0,
      });
    }
  }
}
const ms = performance.now() - t0;

const at = (x: number, y: number): Cell | undefined => cells.get(`${x},${y}`);

const digest = (() => {
  const h = createHash('sha256');
  const keys = [...cells.keys()].sort();
  for (const k of keys) {
    const c = cells.get(k)!;
    h.update(`${k},${c.h.toFixed(4)},${c.level},${c.kind ?? '-'},${c.depth.toFixed(3)};`);
  }
  return h.digest('hex').slice(0, 12);
})();

const median = (v: number[]): number => {
  if (!v.length) return Number.NaN;
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

const round = (v: number, n = 2): string => (Number.isFinite(v) ? v.toFixed(n) : '—');

const NEIGHBOURS: Array<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1]];

interface Walk {
  kind: 'sea' | 'lake' | 'river';
  depth: number[];
  slope: number;
  drop: number;
}

const walks: Walk[] = [];

for (const [key, cell] of cells) {
  if (!cell.kind || cell.depth <= 0) continue;
  const [sx, sy] = key.split(',').map(Number);
  const dry = NEIGHBOURS.filter(([dx, dy]) => {
    const n = at(sx + dx, sy + dy);
    return n && !n.kind;
  });
  if (!dry.length) continue;

  // Offshore is the direction the ground falls into: the deepest wet neighbour
  // of the shore tile, and then the deepest of the tile we just reached.
  const depth: number[] = [cell.depth];
  let px = sx;
  let py = sy;
  let bx = Number.NaN;
  let by = Number.NaN;
  for (let s = 0; s < STEPS; s++) {
    let best: { x: number; y: number; d: number } | null = null;
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = px + dx;
      const ny = py + dy;
      if (nx === bx && ny === by) continue;
      const n = at(nx, ny);
      if (!n || !n.kind || n.depth <= 0) continue;
      if (!best || n.depth > best.d) best = { x: nx, y: ny, d: n.depth };
    }
    if (!best) break;
    bx = px;
    by = py;
    px = best.x;
    py = best.y;
    depth.push(best.d);
  }

  let slope = 0;
  const firstN = Math.min(depth.length - 1, 5);
  if (firstN > 0) slope = (depth[firstN] - depth[0]) / firstN;
  let drop = 0;
  for (let i = 1; i < depth.length; i++) drop = Math.max(drop, depth[i] - depth[i - 1]);
  walks.push({ kind: cell.kind, depth, slope, drop });
}

const report = (name: string, list: Walk[]): void => {
  if (!list.length) {
    console.log(`${name}: no shore`);
    return;
  }
  const firsts = list.map((w) => w.depth[0]);
  const wadeable = firsts.filter((d) => d <= BODY.WADE_DEPTH_M).length;
  const steep = list.filter((w) => w.drop > DROP).length;
  const cols: string[] = [];
  for (let i = 0; i < STEPS; i++) {
    const v = list.map((w) => w.depth[i]).filter((d): d is number => d !== undefined);
    cols.push(`${i}:${round(median(v))}`);
  }
  console.log(
    `${name}: ${list.length} shores · first median ${round(median(firsts))} m · ` +
      `wadeable ${((100 * wadeable) / list.length).toFixed(1)} % · ` +
      `a drop > ${DROP} m on ${((100 * steep) / list.length).toFixed(1)} % · ` +
      `slope median ${round(median(list.map((w) => w.slope)))} m/tile`,
  );
  console.log(`  median depth by tile offshore — ${cols.join(' ')}`);
};

console.log(
  `seed ${SEED} · square ${x0},${y0} ${side}×${side} · ${cells.size} tiles in ` +
    `${(ms / 1000).toFixed(1)} s · digest ${digest}`,
);
report('sea', walks.filter((w) => w.kind === 'sea'));
report('lake', walks.filter((w) => w.kind === 'lake'));
report('river', walks.filter((w) => w.kind === 'river'));
console.log(`wade depth ${BODY.WADE_DEPTH_M} m · the water's edge at ${WORLD.SEA_LEVEL_M} m`);
