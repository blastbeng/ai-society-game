import { WORLD } from './params';
import { groundSignature, heightWith, poolAt, type GroundShift } from './ground';
import type { WaterSample } from './biomes';

/**
 * Hydrology is computed on the elevation field, never on a neighbour heuristic
 * that ignores elevation. Water fills depressions to their spill level, rivers
 * follow the steepest descent of the *filled* surface, and every surface is a
 * real height in metres. A hydrology block is a computation window, not a
 * border: chunks on either side of a block share the same field and the same
 * flow directions, and the window margin is wider than the block so upstream
 * area is not truncated at the edge of what is drawn.
 *
 * Cost: one block is 160x160 coarse cells (8 tiles each). The block is built
 * from three linear passes plus one priority flood; the access order is a
 * topological order of the flow graph (Kahn), not a comparison sort, so the
 * cost is O(n) after the flood and the accumulation is *exact*: water that
 * enters a lake leaves it through the spill point and reaches the river below.
 */

interface RiverSegment {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  sa: number;
  sb: number;
  width: number;
  acc: number;
}

export interface HydrologyBlockView {
  key: string;
  coreOriginX: number;
  coreOriginY: number;
  coreCells: number;
  cellTiles: number;
  lakeSurface: Float32Array;
  riverAcc: Float32Array;
  cellSurface: Float32Array;
  segments: RiverSegment[];
  cellSegments: number[][];
}

interface HydroBlock extends HydrologyBlockView {}

/** Evictable caches: they bound memory, never the world. Documented in README. */
const BLOCK_CACHE_MAX = 40;
const CELL_CACHE_MAX = 160_000;

const BLOCKS = new Map<string, HydroBlock>();
const CELLS = new Map<string, Map<number, number>>();

function blockKey(seed: number, bx: number, by: number, sig: string): string {
  return `${seed}:${bx}:${by}:${sig}`;
}

/**
 * The block last answered, and the key it answered for.
 *
 * A block covers 512 tiles and a chunk asks about 1 024 of them, so the same
 * question is put thousands of times in a row. Building the cache key is a
 * string allocation and a hash per tile — measured at 21 ms per block, a fifth
 * of the block's own cost — and it bought nothing: the answer for (seed, block,
 * ground) is one object. The map is still the store; this only remembers which
 * door was used last.
 */
let lastSeed = Number.NaN;
let lastBx = Number.NaN;
let lastBy = Number.NaN;
let lastSig = '\u0000';
let lastBlock: HydroBlock | null = null;

/** The cell map of a world, resolved once per block instead of once per cell. */
let cellMapSeed = Number.NaN;
let cellMapSig = '\u0000';
let cellMap: Map<number, number> | null = null;

function cellsOf(seed: number, sig: string): Map<number, number> {
  if (cellMap && cellMapSeed === seed && cellMapSig === sig) return cellMap;
  const key = `${seed}|${sig}`;
  let map = CELLS.get(key);
  if (!map) {
    map = new Map<number, number>();
    CELLS.set(key, map);
  }
  cellMapSeed = seed;
  cellMapSig = sig;
  cellMap = map;
  return map;
}

export function hydrologyBlockCoord(tile: number): number {
  return Math.floor(tile / WORLD.HYDRO_BLOCK_TILES);
}

export function getHydrologyBlock(
  seed: number,
  bx: number,
  by: number,
  shifts?: readonly GroundShift[],
): HydrologyBlockView {
  // A block is a pure function of the seed *and of the ground this world has*:
  // moved ground is a different basin, and a cached surface from before the
  // slide would be water standing in the air over the new bed.
  const sig = groundSignature(shifts);
  if (lastBlock && lastSeed === seed && lastBx === bx && lastBy === by && lastSig === sig) return lastBlock;
  const key = blockKey(seed, bx, by, sig);
  const hit = BLOCKS.get(key);
  if (hit) {
    BLOCKS.delete(key);
    BLOCKS.set(key, hit);
    lastSeed = seed;
    lastBx = bx;
    lastBy = by;
    lastSig = sig;
    lastBlock = hit;
    return hit;
  }
  const block = computeBlock(seed, bx, by, shifts);
  BLOCKS.set(key, block);
  if (BLOCKS.size > BLOCK_CACHE_MAX) BLOCKS.delete(BLOCKS.keys().next().value as string);
  lastSeed = seed;
  lastBx = bx;
  lastBy = by;
  lastSig = sig;
  lastBlock = block;
  return block;
}

export function clearHydrologyCache(): void {
  BLOCKS.clear();
  CELLS.clear();
  lastBlock = null;
  cellMap = null;
}

/**
 * Elevation at the centre of a hydro cell. Adjacent blocks share most of their
 * window, so the height of a cell is sampled once and reused: this is what
 * keeps a block boundary from costing a full field evaluation.
 */
function cellHeight(
  map: Map<number, number>,
  seed: number,
  cx: number,
  cy: number,
  cellTiles: number,
  shifts?: readonly GroundShift[],
): number {
  const key = cx * 67_108_864 + cy;
  const hit = map.get(key);
  if (hit !== undefined) return hit;
  const h = heightWith(seed, (cx + 0.5) * cellTiles, (cy + 0.5) * cellTiles, shifts);
  map.set(key, h);
  if (map.size > CELL_CACHE_MAX) map.clear();
  return h;
}

/** Minimal binary min-heap on typed arrays: no allocation per element. */
class MinHeap {
  private idx: Int32Array;
  private key: Float64Array;
  private n = 0;

  constructor(capacity: number) {
    this.idx = new Int32Array(Math.max(16, capacity));
    this.key = new Float64Array(Math.max(16, capacity));
  }

  get size(): number {
    return this.n;
  }

  private grow(): void {
    const idx = new Int32Array(this.idx.length * 2);
    const key = new Float64Array(this.key.length * 2);
    idx.set(this.idx);
    key.set(this.key);
    this.idx = idx;
    this.key = key;
  }

  push(i: number, k: number): void {
    if (this.n === this.idx.length) this.grow();
    let c = this.n++;
    this.idx[c] = i;
    this.key[c] = k;
    while (c > 0) {
      const p = (c - 1) >> 1;
      if (this.key[p] <= this.key[c]) break;
      this.swap(p, c);
      c = p;
    }
  }

  pop(): number {
    const top = this.idx[0];
    const last = --this.n;
    this.idx[0] = this.idx[last];
    this.key[0] = this.key[last];
    let p = 0;
    for (;;) {
      const l = p * 2 + 1;
      if (l >= this.n) break;
      const r = l + 1;
      let m = l;
      if (r < this.n && this.key[r] < this.key[l]) m = r;
      if (this.key[p] <= this.key[m]) break;
      this.swap(p, m);
      p = m;
    }
    return top;
  }

  private swap(a: number, b: number): void {
    const ti = this.idx[a];
    this.idx[a] = this.idx[b];
    this.idx[b] = ti;
    const tk = this.key[a];
    this.key[a] = this.key[b];
    this.key[b] = tk;
  }
}

const NBR_I = [1, 1, 0, -1, -1, -1, 0, 1];
const NBR_J = [0, 1, 1, 1, 0, -1, -1, -1];

function dIndex(i: number, j: number, ni: number, nj: number): number {
  const dx = ni - i;
  const dy = nj - j;
  if (dx === 1 && dy === 0) return 0;
  if (dx === 1 && dy === 1) return 1;
  if (dx === 0 && dy === 1) return 2;
  if (dx === -1 && dy === 1) return 3;
  if (dx === -1 && dy === 0) return 4;
  if (dx === -1 && dy === -1) return 5;
  if (dx === 0 && dy === -1) return 6;
  if (dx === 1 && dy === -1) return 7;
  return -1;
}

function computeBlock(seed: number, bx: number, by: number, shifts?: readonly GroundShift[]): HydroBlock {
  const cellTiles = WORLD.HYDRO_CELL_TILES;
  const windowTiles = WORLD.HYDRO_WINDOW_TILES;
  const windowCells = Math.floor(windowTiles / cellTiles);
  const coreCells = Math.floor(WORLD.HYDRO_BLOCK_TILES / cellTiles);
  const coreOffset = Math.floor((windowCells - coreCells) / 2);
  const coreOriginX = bx * WORLD.HYDRO_BLOCK_TILES;
  const coreOriginY = by * WORLD.HYDRO_BLOCK_TILES;
  const windowOriginX = coreOriginX - coreOffset * cellTiles;
  const windowOriginY = coreOriginY - coreOffset * cellTiles;
  const windowCellX = Math.floor(windowOriginX / cellTiles);
  const windowCellY = Math.floor(windowOriginY / cellTiles);

  const N = windowCells;
  const total = N * N;
  const H = new Float32Array(total);
  const filled = new Float32Array(total);

  const cells = cellsOf(seed, groundSignature(shifts));
  for (let j = 0; j < N; j++) {
    const cy = windowCellY + j;
    for (let i = 0; i < N; i++) {
      H[j * N + i] = cellHeight(cells, seed, windowCellX + i, cy, cellTiles, shifts);
    }
  }

  // Priority flood: the filled surface is the lowest lake level that reaches
  // each cell, so every basin has an outlet and no water climbs a slope.
  const visited = new Uint8Array(total);
  const fillLevel = new Float32Array(total).fill(Infinity);
  const heap = new MinHeap(N * 4);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      if (i === 0 || j === 0 || i === N - 1 || j === N - 1) {
        const k = j * N + i;
        fillLevel[k] = H[k];
        heap.push(k, H[k]);
      }
    }
  }
  while (heap.size) {
    const k = heap.pop();
    if (visited[k]) continue;
    visited[k] = 1;
    const i = k % N;
    const j = (k - i) / N;
    const level = filled[k] = Math.max(H[k], fillLevel[k]);
    if (i > 0) {
      const n = k - 1;
      if (!visited[n]) {
        const nl = Math.max(H[n], level);
        if (nl < fillLevel[n]) {
          fillLevel[n] = nl;
          heap.push(n, nl);
        }
      }
    }
    if (i < N - 1) {
      const n = k + 1;
      if (!visited[n]) {
        const nl = Math.max(H[n], level);
        if (nl < fillLevel[n]) {
          fillLevel[n] = nl;
          heap.push(n, nl);
        }
      }
    }
    if (j > 0) {
      const n = k - N;
      if (!visited[n]) {
        const nl = Math.max(H[n], level);
        if (nl < fillLevel[n]) {
          fillLevel[n] = nl;
          heap.push(n, nl);
        }
      }
    }
    if (j < N - 1) {
      const n = k + N;
      if (!visited[n]) {
        const nl = Math.max(H[n], level);
        if (nl < fillLevel[n]) {
          fillLevel[n] = nl;
          heap.push(n, nl);
        }
      }
    }
  }

  const sea = new Uint8Array(total);
  const lake = new Uint8Array(total);
  for (let k = 0; k < total; k++) {
    if (H[k] < WORLD.SEA_LEVEL_M - 0.15) sea[k] = 1;
    else if (filled[k] - H[k] > WORLD.LAKE_MIN_DEPTH_M) lake[k] = 1;
  }

  const flow = new Int8Array(total).fill(-1);

  // Lake components: route each lake cell to the spill point (the lowest
  // boundary neighbour) through a BFS distance field.
  const lakeDist = new Int32Array(total).fill(-1);
  const seen = new Uint8Array(total);
  const comp: number[] = [];
  for (let k = 0; k < total; k++) {
    if (!lake[k] || seen[k]) continue;
    comp.length = 0;
    comp.push(k);
    seen[k] = 1;
    for (let q = 0; q < comp.length; q++) {
      const c = comp[q];
      const ci = c % N;
      const cj = (c - ci) / N;
      for (let d = 0; d < 8; d++) {
        const ni = ci + NBR_I[d];
        const nj = cj + NBR_J[d];
        if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
        const n = nj * N + ni;
        if (lake[n] && !seen[n]) {
          seen[n] = 1;
          comp.push(n);
        }
      }
    }
    let outlet = -1;
    let outletLevel = Infinity;
    for (let q = 0; q < comp.length; q++) {
      const c = comp[q];
      const ci = c % N;
      const cj = (c - ci) / N;
      for (let d = 0; d < 8; d++) {
        const ni = ci + NBR_I[d];
        const nj = cj + NBR_J[d];
        if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
        const n = nj * N + ni;
        if (lake[n] || sea[n]) continue;
        if (filled[n] < outletLevel) {
          outletLevel = filled[n];
          outlet = n;
        }
      }
    }
    if (outlet < 0) {
      // A basin with no free outlet inside the window: it stays a closed lake
      // inside the window and the next window decides. Nothing is invented.
      for (let q = 0; q < comp.length; q++) lake[comp[q]] = 0;
      continue;
    }
    // BFS from the outlet across the component; flow points downhill in that
    // distance field, so every drop of lake water leaves through the spill.
    for (let q = 0; q < comp.length; q++) lakeDist[comp[q]] = -1;
    lakeDist[outlet] = 0;
    const queue: number[] = [];
    const oi = outlet % N;
    const oj = (outlet - oi) / N;
    for (let d = 0; d < 8; d++) {
      const ni = oi + NBR_I[d];
      const nj = oj + NBR_J[d];
      if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
      const n = nj * N + ni;
      if (lake[n] && lakeDist[n] < 0) {
        lakeDist[n] = 1;
        queue.push(n);
      }
    }
    for (let q = 0; q < queue.length; q++) {
      const c = queue[q];
      const ci = c % N;
      const cj = (c - ci) / N;
      for (let d = 0; d < 8; d++) {
        const ni = ci + NBR_I[d];
        const nj = cj + NBR_J[d];
        if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
        const n = nj * N + ni;
        if (lake[n] && lakeDist[n] < 0) {
          lakeDist[n] = lakeDist[c] + 1;
          queue.push(n);
        }
      }
    }
    for (let q = 0; q < comp.length; q++) {
      const c = comp[q];
      const ci = c % N;
      const cj = (c - ci) / N;
      let best = -1;
      let bestD = lakeDist[c] < 0 ? Infinity : lakeDist[c];
      for (let d = 0; d < 8; d++) {
        const ni = ci + NBR_I[d];
        const nj = cj + NBR_J[d];
        if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
        const n = nj * N + ni;
        if (!lake[n]) continue;
        if (lakeDist[n] >= 0 && lakeDist[n] < bestD) {
          bestD = lakeDist[n];
          best = n;
        }
      }
      if (best < 0) {
        flow[c] = dIndex(ci, cj, oi, oj);
      } else {
        const bi = best % N;
        flow[c] = dIndex(ci, cj, bi, (best - bi) / N);
      }
    }
  }

  // Non-lake flow: steepest descent on the filled surface.
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const k = j * N + i;
      if (lake[k] || sea[k]) continue;
      let bestD = 1e-6;
      let best = -1;
      for (let d = 0; d < 8; d++) {
        const ni = i + NBR_I[d];
        const nj = j + NBR_J[d];
        if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
        const n = nj * N + ni;
        const drop = filled[k] - filled[n];
        if (drop > bestD) {
          bestD = drop;
          best = n;
        }
      }
      if (best >= 0) flow[k] = dIndex(i, j, best % N, (best - (best % N)) / N);
    }
  }

  // Accumulation in topological order of the flow graph. Every cell is
  // processed only after everything that drains into it, so lake inflow is
  // carried through the spill to the river below — and no comparison sort is
  // needed to get there.
  const donors = new Uint8Array(total);
  for (let k = 0; k < total; k++) {
    const f = flow[k];
    if (f < 0) continue;
    const i = k % N;
    const j = (k - i) / N;
    const ni = i + NBR_I[f];
    const nj = j + NBR_J[f];
    if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
    donors[nj * N + ni]++;
  }
  const acc = new Float32Array(total).fill(1);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;
  for (let k = 0; k < total; k++) if (donors[k] === 0) queue[tail++] = k;
  while (head < tail) {
    const k = queue[head++];
    const f = flow[k];
    if (f < 0) continue;
    const i = k % N;
    const j = (k - i) / N;
    const ni = i + NBR_I[f];
    const nj = j + NBR_J[f];
    const n = nj * N + ni;
    if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
    acc[n] += acc[k];
    if (--donors[n] === 0) queue[tail++] = n;
  }

  const river = new Uint8Array(total);
  for (let k = 0; k < total; k++) {
    if (lake[k] || sea[k]) continue;
    if (acc[k] >= WORLD.RIVER_ACCUM_CELLS && flow[k] >= 0) river[k] = 1;
  }

  // Core arrays for this block.
  const coreTotal = coreCells * coreCells;
  const lakeSurface = new Float32Array(coreTotal).fill(NaN);
  const riverAcc = new Float32Array(coreTotal);
  const cellSurface = new Float32Array(coreTotal);
  const cellSegments: number[][] = new Array(coreTotal);
  const segments: RiverSegment[] = [];

  for (let cj = 0; cj < coreCells; cj++) {
    for (let ci = 0; ci < coreCells; ci++) {
      const k = (coreOffset + cj) * N + coreOffset + ci;
      const c = cj * coreCells + ci;
      cellSurface[c] = filled[k];
      if (lake[k]) lakeSurface[c] = filled[k];
      if (river[k]) riverAcc[c] = acc[k];
    }
  }

  // Register river segments for core cells *and one halo ring*, so a river can
  // be drawn right at the edge of a block without a missing stretch.
  for (let cj = -1; cj <= coreCells; cj++) {
    for (let ci = -1; ci <= coreCells; ci++) {
      const wi = coreOffset + ci;
      const wj = coreOffset + cj;
      if (wi < 0 || wj < 0 || wi >= N || wj >= N) continue;
      const k = wj * N + wi;
      if (!river[k]) continue;
      const f = flow[k];
      if (f < 0) continue;
      const ni = wi + NBR_I[f];
      const nj = wj + NBR_J[f];
      if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
      const ax = windowOriginX + (wi + 0.5) * cellTiles;
      const ay = windowOriginY + (wj + 0.5) * cellTiles;
      const bx2 = windowOriginX + (ni + 0.5) * cellTiles;
      const by2 = windowOriginY + (nj + 0.5) * cellTiles;
      const width = clamp(
        WORLD.RIVER_MIN_WIDTH_TILES + Math.log2(acc[k] / WORLD.RIVER_ACCUM_CELLS) * 1.55,
        WORLD.RIVER_MIN_WIDTH_TILES,
        WORLD.RIVER_MAX_WIDTH_TILES,
      );
      const idx = segments.length;
      segments.push({ ax, ay, bx: bx2, by: by2, sa: filled[k], sb: filled[nj * N + ni], width, acc: acc[k] });
      // Attach the segment to every core cell near either endpoint: a river
      // that enters the block from the halo is still found by tiles at the edge.
      for (const [ex, ey] of [[ax, ay], [bx2, by2]] as const) {
        const eci = Math.round((ex - coreOriginX) / cellTiles - 0.5);
        const ecj = Math.round((ey - coreOriginY) / cellTiles - 0.5);
        for (let dj = -1; dj <= 1; dj++) {
          for (let di = -1; di <= 1; di++) {
            const nci = eci + di;
            const ncj = ecj + dj;
            if (nci < 0 || ncj < 0 || nci >= coreCells || ncj >= coreCells) continue;
            const c = ncj * coreCells + nci;
            if (!cellSegments[c]) cellSegments[c] = [];
            if (!cellSegments[c].includes(idx)) cellSegments[c].push(idx);
          }
        }
      }
    }
  }

  for (let c = 0; c < coreTotal; c++) {
    if (!cellSegments[c]) cellSegments[c] = [];
  }

  return {
    key: blockKey(seed, bx, by, groundSignature(shifts)),
    coreOriginX,
    coreOriginY,
    coreCells,
    cellTiles,
    lakeSurface,
    riverAcc,
    cellSurface,
    segments,
    cellSegments,
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function distanceToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): { d: number; t: number } {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const len2 = vx * vx + vy * vy || 1e-9;
  let t = (wx * vx + wy * vy) / len2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const cx = ax + vx * t;
  const cy = ay + vy * t;
  return { d: Math.hypot(px - cx, py - cy), t };
}

/**
 * The level a lake stands at, read at the tile instead of at the cell.
 *
 * The hydrology decides the *level* on a coarse cell (`HYDRO_CELL_TILES`) and the
 * flood already says, for every cell, the height its water stands at before it
 * spills (`cellSurface`): the same number for every cell of a basin, and the
 * lake's own level for the cells the flood calls a lake. A water surface is flat,
 * so the level at a tile is the level of the basin its cell belongs to — never a
 * value interpolated between two basins, which would tilt a lake.
 *
 * The shore is then the ground's own contour below that flat level, which is why
 * a pond is a shape instead of the eight-tile square of a cell. Only a cell of
 * the lake's own basin may be refined into water: a cell whose table stands
 * higher (the cliff wall behind the lake) or lower (a hollow that drains
 * somewhere else) is not a bank the water can stand against, and it stays land
 * whatever the tile under it does.
 *
 * `NaN` where no lake of this cell's basin stands within a cell of it.
 */
function lakeLevelAt(block: HydrologyBlockView, x: number, y: number): number {
  const n = block.coreCells;
  const ci = clamp(Math.floor((x - block.coreOriginX) / block.cellTiles), 0, n - 1);
  const cj = clamp(Math.floor((y - block.coreOriginY) / block.cellTiles), 0, n - 1);
  const own = cj * n + ci;
  const ownLake = block.lakeSurface[own];
  if (!Number.isNaN(ownLake)) return ownLake;
  const table = block.cellSurface[own];
  if (!Number.isFinite(table)) return NaN;
  for (let dj = -1; dj <= 1; dj++) {
    const j = cj + dj;
    if (j < 0 || j >= n) continue;
    for (let di = -1; di <= 1; di++) {
      const i = ci + di;
      if (i < 0 || i >= n) continue;
      const lake = block.lakeSurface[j * n + i];
      // One basin holds one water table: a lake a cell away standing at this
      // cell's own table is the water this cell's ground would hold.
      if (!Number.isNaN(lake) && Math.abs(lake - table) <= WORLD.LAKE_BASIN_EPS_M) return lake;
    }
  }
  return NaN;
}

/** Water at a tile, in the authoritative elevation field. */
export function waterAt(
  seed: number,
  x: number,
  y: number,
  height?: number,
  shifts?: readonly GroundShift[],
): WaterSample {
  const h = height ?? heightWith(seed, x, y, shifts);
  if (h < WORLD.SEA_LEVEL_M - 0.2) {
    // The sea's surface is the sea level; the depth is the ground under it, and
    // the ground already carries the sea's own shelf (`terrain.ts`, `seaBed`),
    // so a coast is a slope a body can wade and not a wall at the first tile.
    return { kind: 'sea', surface: WORLD.SEA_LEVEL_M, depth: -h };
  }

  // The hand may have carried water here or carried it away, and that act is
  // later than any flood: a body of water the hand set down stands at the level
  // it was given, and a body it emptied stands empty — the ground under it is
  // dry land, a lake bed, not a lake. Everything else about the tile (its
  // height, its slope, the air above it) is untouched, because a pool moved
  // water and no ground.
  const pool = poolAt(shifts, x, y);
  if (pool) {
    if (h < pool.surfaceM - WORLD.LAKE_MIN_DEPTH_M) {
      return { kind: 'lake', surface: pool.surfaceM, depth: pool.surfaceM - h };
    }
    return { kind: null, surface: h, depth: 0 };
  }

  const bx = hydrologyBlockCoord(x);
  const by = hydrologyBlockCoord(y);
  const block = getHydrologyBlock(seed, bx, by, shifts);
  const ci = Math.floor((x - block.coreOriginX) / block.cellTiles);
  const cj = Math.floor((y - block.coreOriginY) / block.cellTiles);
  const coreCells = block.coreCells;
  if (ci < 0 || cj < 0 || ci >= coreCells || cj >= coreCells) {
    return { kind: null, surface: h, depth: 0 };
  }

  // The level is read at the tile and the shore is the ground's own contour. In
  // the cell the flood calls a lake the water may be as deep as the basin; in a
  // cell of the same basin that the flood calls dry it is the rim of the water
  // and no deeper than a shore (`LAKE_SHORE_REFINE_M`), which is what keeps a
  // lake out of the foot of a cliff it happens to stand beside.
  const lakeLevel = lakeLevelAt(block, x, y);
  if (!Number.isNaN(lakeLevel) && h < lakeLevel - WORLD.LAKE_MIN_DEPTH_M) {
    const deep = !Number.isNaN(block.lakeSurface[cj * coreCells + ci]);
    if (deep || h > lakeLevel - WORLD.LAKE_SHORE_REFINE_M) {
      return { kind: 'lake', surface: lakeLevel, depth: lakeLevel - h };
    }
  }

  let best: RiverSegment | null = null;
  let bestD = Infinity;
  for (let dj = -1; dj <= 1; dj++) {
    for (let di = -1; di <= 1; di++) {
      const nci = ci + di;
      const ncj = cj + dj;
      if (nci < 0 || ncj < 0 || nci >= coreCells || ncj >= coreCells) continue;
      const list = block.cellSegments[ncj * coreCells + nci];
      if (!list) continue;
      for (let q = 0; q < list.length; q++) {
        const seg = block.segments[list[q]];
        const r = distanceToSegment(x + 0.5, y + 0.5, seg.ax, seg.ay, seg.bx, seg.by);
        if (r.d <= seg.width * 0.5 + 0.35 && r.d < bestD) {
          bestD = r.d;
          best = seg;
        }
      }
    }
  }

  if (best) {
    // The water of a stream stands at the ground it crosses and its bed is
    // carved below that, so the surface is the terrain itself: single-valued,
    // continuous, and never above the local bank. Interpolating along a
    // coarse segment instead made neighbouring tiles of two branches disagree
    // by metres, which is a stepped, floating river.
    return { kind: 'river', surface: h, depth: 0.35 };
  }

  return { kind: null, surface: h, depth: 0 };
}

/**
 * The level a hollow at this tile fills to before it spills — the water table of
 * the ground, read from the same filled field the lakes stand on.
 *
 * It is what a hand needs to know before it pours: water set down in a hollow
 * stands up to the level at which the ground lets it go, and no higher. The
 * answer is the hydrology's own fill surface, not a second computation, so the
 * level a poured body stands at and the level a natural lake stands at cannot
 * disagree. `null` where the block does not reach the tile.
 */
export function fillLevelAt(
  seed: number,
  x: number,
  y: number,
  shifts?: readonly GroundShift[],
): number | null {
  const bx = hydrologyBlockCoord(x);
  const by = hydrologyBlockCoord(y);
  const block = getHydrologyBlock(seed, bx, by, shifts);
  const ci = Math.floor((x - block.coreOriginX) / block.cellTiles);
  const cj = Math.floor((y - block.coreOriginY) / block.cellTiles);
  if (ci < 0 || cj < 0 || ci >= block.coreCells || cj >= block.coreCells) return null;
  const level = block.cellSurface[cj * block.coreCells + ci];
  return Number.isFinite(level) ? level : null;
}

export interface HydrologyStats {
  cells: number;
  riverCells: number;
  lakeCells: number;
  seaCells: number;
  minSurface: number;
  maxSurface: number;
}

/** Statistics used by tests: a lake is flat, a river descends, a sea is 0 m. */
export function hydrologyStats(
  seed: number,
  bx: number,
  by: number,
  shifts?: readonly GroundShift[],
): HydrologyStats {
  const b = getHydrologyBlock(seed, bx, by, shifts);
  let riverCells = 0;
  let lakeCells = 0;
  let seaCells = 0;
  let min = Infinity;
  let max = -Infinity;
  for (let j = 0; j < b.coreCells; j++) {
    for (let i = 0; i < b.coreCells; i++) {
      const c = j * b.coreCells + i;
      const s = b.cellSurface[c];
      if (s < min) min = s;
      if (s > max) max = s;
      if (b.riverAcc[c] > 0) riverCells++;
      if (!Number.isNaN(b.lakeSurface[c])) lakeCells++;
      const x = b.coreOriginX + (i + 0.5) * b.cellTiles;
      const y = b.coreOriginY + (j + 0.5) * b.cellTiles;
      if (heightWith(seed, x, y, shifts) < WORLD.SEA_LEVEL_M) seaCells++;
    }
  }
  return { cells: b.coreCells * b.coreCells, riverCells, lakeCells, seaCells, minSurface: min, maxSurface: max };
}

/** A deterministic sample of river segments in a block, for tests and debug. */
export function riverSegments(
  seed: number,
  bx: number,
  by: number,
  shifts?: readonly GroundShift[],
): readonly RiverSegment[] {
  return getHydrologyBlock(seed, bx, by, shifts).segments;
}
