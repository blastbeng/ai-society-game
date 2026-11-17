import { heightWith, type GroundShift, type PoolLine } from './ground';
import { waterAt } from './hydrology';
import { PLAYER, WORLD } from './params';

/**
 * The hand that carries water.
 *
 * Two verbs move no ground at all: `pour` sets a body of water down on ground
 * that did not already hold one, `drain` takes one away from ground that did.
 * They are the same act as moving a hill — a quantity of matter changed place —
 * written in the same record (`GroundShift.pool`), so the snapshot, the digest,
 * the chronicle, the take-back and every reader of the world already carry them.
 *
 * What decides where the water stands is **the ground**, and it is asked the
 * way water asks it: a basin is not the tiles the hand painted, it is every
 * tile the painted ground can reach without climbing. So the measure is a
 * *priority flood* from the stroke — the same shape of computation the
 * hydrology itself uses — and it returns three things at once:
 *
 * - **the floor**, the lowest ground the water stands on;
 * - **the rim**, the lowest ground that stops it: the first tile on the way out
 *   that is higher than the water, which is where a lake ends and a river
 *   begins;
 * - **the basin**, every tile under the rim, which is the shape the water takes
 *   and therefore the footprint the record keeps.
 *
 * Between floor and rim the level is the one at which the basin holds the
 * volume the hand brought. Pour more than it holds and the difference is
 * reported as `spilledM3` — water that left — instead of being hidden in a
 * level the ground cannot support. Pour on a hillside and the basin is the two
 * tiles before the slope, so almost everything is reported as spilled: the
 * honest answer, and the one a bucket gives.
 *
 * A drain is the same measurement backwards. What stands on the ground is read
 * from `waterAt` — the one reader of water every part of the world uses, so a
 * natural lake, a river reach and an earlier pour are all counted by the same
 * rule — and the level that remains after the hand's volume is taken is solved
 * on the same basin. Taken down to the floor, what is left is a dry bed: a
 * place, not a lake.
 *
 * The flood is bounded by `PLAYER.POUR_MAX_TILES`, a limit of the **tool** (a
 * body of water a hand may set down) and not of the world: a basin wider than
 * that is a sea, and a hand that pours into a sea is a hand pouring water into
 * water.
 */
export interface PoolBasin {
  /** The tiles the water stands on, flat `[x0, y0, x1, y1, …]`, sorted. */
  cells: number[];
  /** Square metres of that ground. */
  areaM2: number;
  /** The lowest ground the water stands on, metres. */
  bedM: number;
  /** The lowest ground just outside the basin: water above it has left. */
  rimM: number;
  /** Metres cubed the basin holds when the water is at the rim. */
  capacityM3: number;
  /** The flood reached `PLAYER.POUR_MAX_TILES`: this is a sea, not a bowl. */
  capped: boolean;
}

const TILE_AREA = WORLD.TILE_METRES * WORLD.TILE_METRES;
const KEY_OFFSET = 1_000_000;
const KEY_STRIDE = 4_194_304;

function key(x: number, y: number): number {
  return (y + KEY_OFFSET) * KEY_STRIDE + (x + KEY_OFFSET);
}

/** A binary min-heap of tiles by the level needed to reach them. */
class FloodHeap {
  private h: Array<{ x: number; y: number; h: number }> = [];

  get size(): number {
    return this.h.length;
  }

  push(x: number, y: number, h: number): void {
    this.h.push({ x, y, h });
    let i = this.h.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.h[p].h <= this.h[i].h) break;
      const t = this.h[p];
      this.h[p] = this.h[i];
      this.h[i] = t;
      i = p;
    }
  }

  pop(): { x: number; y: number; h: number } {
    const top = this.h[0];
    const last = this.h.pop()!;
    if (this.h.length > 0) {
      this.h[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < this.h.length && this.h[l].h < this.h[m].h) m = l;
        if (r < this.h.length && this.h[r].h < this.h[m].h) m = r;
        if (m === i) break;
        const t = this.h[m];
        this.h[m] = this.h[i];
        this.h[i] = t;
        i = m;
      }
    }
    return top;
  }
}

/** The painted tiles, deduplicated on the lattice, in painting order. */
function unique(cells: readonly number[]): number[] {
  const seen = new Set<number>();
  const out: number[] = [];
  for (let i = 0; i + 1 < cells.length; i += 2) {
    const k = key(cells[i], cells[i + 1]);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(cells[i], cells[i + 1]);
  }
  return out;
}

/**
 * The basin the painted ground belongs to, on the field as it stands.
 *
 * The level a hollow holds water to is **the lowest ground around it**: water
 * leaves over the lowest point of the shore, so the shore is what decides. The
 * shore is read by walking out from the painted ground in eight directions to
 * `PLAYER.POUR_RIM_TILES` and taking the lowest ground the walk finds — a ring,
 * not a search over the whole map, because a hand pours into a bowl and not
 * into a province.
 *
 * Two limits are declared instead of hidden:
 *
 * - a shore that lies **beyond the ring** is under-measured: the pour stands
 *   lower than it would in the world, which is the safe direction (water never
 *   appears above ground that should have stopped it);
 * - a basin wider than `PLAYER.POUR_MAX_TILES` is refused as a sea, because the
 *   record would otherwise carry hundreds of thousands of tiles into the
 *   snapshot. The refusal is a limit of the **tool**, never of the world.
 *
 * The basin itself is then the ground at or below the level the water reaches:
 * a breadth-first walk from the stroke over everything below the shore, because
 * once the shore is known there is nothing left to search for.
 */
export function basinAt(
  seed: number,
  shifts: readonly GroundShift[] | undefined,
  cells: readonly number[],
  cap = PLAYER.POUR_MAX_TILES,
): PoolBasin {
  const start = unique(cells);
  if (start.length === 0) {
    return { cells: [], areaM2: 0, bedM: 0, rimM: 0, capacityM3: 0, capped: false };
  }

  const heights = new Map<number, number>();
  const heightOf = (x: number, y: number): number => {
    const k = key(x, y);
    const hit = heights.get(k);
    if (hit !== undefined) return hit;
    const h = heightWith(seed, x, y, shifts);
    heights.set(k, h);
    return h;
  };

  // The shore: **the lowest pass** out of the ground the hand painted.
  //
  // Water does not leave over the lowest tile around the bowl; it leaves over
  // the lowest *pass*, and a wall between the bowl and a distant sea is not a
  // shore. So the level needed to reach a tile is the highest ground on the
  // cheapest way there (`F(n) = max(h(n), F(from))`), the flood is taken lowest
  // first, and the first tile at the edge of the window is the pass: every
  // other way out costs at least as much. A bowl whose wall stands six metres
  // above it finds a pass six metres up even with the sea twelve tiles away.
  const ring = PLAYER.POUR_RIM_TILES;
  let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
  for (let i = 0; i < start.length; i += 2) {
    if (start[i] < minX) minX = start[i];
    if (start[i] > maxX) maxX = start[i];
    if (start[i + 1] < minY) minY = start[i + 1];
    if (start[i + 1] > maxY) maxY = start[i + 1];
  }
  const boxMinX = minX - ring;
  const boxMaxX = maxX + ring;
  const boxMinY = minY - ring;
  const boxMaxY = maxY + ring;

  const level = new Map<number, number>();
  const heap = new FloodHeap();
  let rimM = Infinity;
  const pushCell = (x: number, y: number, from: number): void => {
    const k = key(x, y);
    const f = Math.max(heightOf(x, y), from);
    const had = level.get(k);
    if (had !== undefined && had <= f) return;
    level.set(k, f);
    heap.push(x, y, f);
  };
  for (let i = 0; i < start.length; i += 2) pushCell(start[i], start[i + 1], -Infinity);
  while (heap.size > 0) {
    const c = heap.pop();
    if (c.h >= rimM) break;
    if (c.x <= boxMinX || c.x >= boxMaxX || c.y <= boxMinY || c.y >= boxMaxY) {
      // The edge of the window: this is where the water leaves.
      rimM = c.h;
      continue;
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      pushCell(c.x + dx, c.y + dy, c.h);
    }
  }

  let bedM = Infinity;
  for (let i = 0; i < start.length; i += 2) {
    const h = heightOf(start[i], start[i + 1]);
    if (h < bedM) bedM = h;
  }
  if (!Number.isFinite(bedM)) {
    return { cells: [], areaM2: 0, bedM: 0, rimM: 0, capacityM3: 0, capped: true };
  }
  if (!Number.isFinite(rimM)) rimM = bedM;

  // The body of water: the stroke and everything around it below the shore.
  const seen = new Set<number>();
  const queue: number[] = [];
  for (let i = 0; i < start.length; i += 2) {
    const k = key(start[i], start[i + 1]);
    if (seen.has(k)) continue;
    seen.add(k);
    queue.push(start[i], start[i + 1]);
  }
  const basin: number[] = [];
  let capped = false;
  for (let q = 0; q < queue.length; q += 2) {
    const x = queue[q];
    const y = queue[q + 1];
    if (basin.length / 2 >= cap) {
      capped = true;
      break;
    }
    basin.push(x, y);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      const nk = key(nx, ny);
      if (seen.has(nk)) continue;
      // Ground at or above the shore is where the water ends.
      if (heightOf(nx, ny) >= rimM - 1e-9) continue;
      seen.add(nk);
      queue.push(nx, ny);
    }
  }

  // The floor is the lowest ground the **body** stands on, which is not always
  // the ground the hand painted: a basin's deepest tile can lie outside the
  // brush, and a floor read on the brush alone would report a depth nobody sees.
  for (let i = 0; i < basin.length; i += 2) {
    const h = heightOf(basin[i], basin[i + 1]);
    if (h < bedM) bedM = h;
  }

  // Deterministic order, on the pair and never on the flat list: the record is
  // part of the state and of the digest, so two runs must write it identically.
  const pairs: Array<[number, number]> = [];
  for (let i = 0; i < basin.length; i += 2) pairs.push([basin[i], basin[i + 1]]);
  pairs.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const sorted: number[] = [];
  for (const [x, y] of pairs) sorted.push(x, y);
  return {
    cells: sorted,
    areaM2: (sorted.length / 2) * TILE_AREA,
    bedM,
    rimM,
    capacityM3: heldAt(seed, shifts, sorted, rimM),
    capped,
  };
}

/** Metres cubed the basin holds when the water stands at `surfaceM`. */
export function heldAt(
  seed: number,
  shifts: readonly GroundShift[] | undefined,
  cells: readonly number[],
  surfaceM: number,
): number {
  let total = 0;
  for (let i = 0; i + 1 < cells.length; i += 2) {
    const h = heightWith(seed, cells[i], cells[i + 1], shifts);
    if (h < surfaceM) total += surfaceM - h;
  }
  return total * TILE_AREA;
}

/**
 * The level at which the basin holds `volumeM3`, between the floor and the rim.
 *
 * Bisection on a monotone function is the whole algorithm: the level rises, the
 * held volume rises, never the other way. When the volume is more than the rim
 * holds the answer is the rim, and the caller reports the rest as spilled — the
 * water did not stay, and a level above the rim would be a lake over its shore.
 */
function levelFor(
  seed: number,
  shifts: readonly GroundShift[] | undefined,
  cells: readonly number[],
  volumeM3: number,
  bedM: number,
  rimM: number,
): number {
  if (!(volumeM3 > 0)) return bedM;
  const top = Math.max(bedM, rimM);
  if (heldAt(seed, shifts, cells, top) <= volumeM3) return top;
  let lo = bedM;
  let hi = top;
  for (let i = 0; i < 48; i++) {
    const mid = (lo + hi) / 2;
    if (heldAt(seed, shifts, cells, mid) < volumeM3) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export interface Poured {
  surfaceM: number;
  heldM3: number;
  spilledM3: number;
  rimM: number;
  bedM: number;
  /** The tiles the water stands on — the basin, not the brush. */
  cells: number[];
  /** The basin is wider than a hand may set down; the act does not exist. */
  capped: boolean;
}

/**
 * Set water down on the painted ground. The volume is the hand's; where it goes
 * and how far it stands are the ground's.
 */
export function pourInto(
  seed: number,
  shifts: readonly GroundShift[] | undefined,
  cells: readonly number[],
  volumeM3: number,
): Poured {
  const basin = basinAt(seed, shifts, cells);
  const held = Math.min(volumeM3, basin.capacityM3);
  const surfaceM = levelFor(seed, shifts, basin.cells, held, basin.bedM, basin.rimM);
  return {
    surfaceM,
    heldM3: Math.round(heldAt(seed, shifts, basin.cells, surfaceM)),
    spilledM3: Math.round(Math.max(0, volumeM3 - held)),
    rimM: basin.rimM,
    bedM: basin.bedM,
    cells: basin.cells,
    capped: basin.capped,
  };
}

export interface Drained {
  surfaceM: number;
  /** Metres cubed still standing after the act. */
  heldM3: number;
  removedM3: number;
  /** The level the water stood at before the hand took its part. */
  tookFromM: number;
  rimM: number;
  bedM: number;
  /** The tiles the body of water covered — the basin it was drained from. */
  cells: number[];
}

/**
 * Take water away from the painted ground.
 *
 * What stands there is read from `waterAt` on the field as it stands, so the
 * hand takes lake water, river water and water it poured itself by the same
 * rule. A drain with nothing to drain has no answer and returns `null`: the
 * caller says so, and the act does not exist.
 */
export function drainFrom(
  seed: number,
  shifts: readonly GroundShift[] | undefined,
  cells: readonly number[],
  volumeM3: number,
): Drained | null {
  const basin = basinAt(seed, shifts, cells);
  if (basin.cells.length === 0) return null;
  let present = 0;
  let surfaceSeen = -Infinity;
  for (let i = 0; i < basin.cells.length; i += 2) {
    const x = basin.cells[i];
    const y = basin.cells[i + 1];
    const h = heightWith(seed, x, y, shifts);
    const seen = waterAt(seed, x, y, h, shifts);
    if (!seen.kind || seen.depth <= 0) continue;
    present += seen.depth;
    if (seen.surface > surfaceSeen) surfaceSeen = seen.surface;
  }
  present *= TILE_AREA;
  if (present <= 0) return null;

  const removed = Math.min(volumeM3, present);
  const left = present - removed;
  const dry = left <= WORLD.LAKE_MIN_DEPTH_M * basin.areaM2;
  const surfaceM = dry ? basin.bedM : levelFor(seed, shifts, basin.cells, left, basin.bedM, basin.rimM);
  return {
    surfaceM,
    heldM3: dry ? 0 : Math.round(left),
    removedM3: Math.round(removed),
    tookFromM: Number.isFinite(surfaceSeen) ? surfaceSeen : basin.bedM,
    rimM: basin.rimM,
    bedM: basin.bedM,
    cells: basin.cells,
  };
}

/** The record a pour writes, from the measurement. */
export function poolLine(verb: PoolLine['verb'], measured: Poured | Drained): PoolLine {
  if (verb === 'drain') {
    const d = measured as Drained;
    return {
      verb,
      surfaceM: d.surfaceM,
      heldM3: d.heldM3,
      spilledM3: 0,
      removedM3: d.removedM3,
      tookFromM: d.tookFromM,
      rimM: d.rimM,
      bedM: d.bedM,
    };
  }
  const p = measured as Poured;
  return {
    verb: 'pour',
    surfaceM: p.surfaceM,
    heldM3: p.heldM3,
    spilledM3: p.spilledM3,
    removedM3: 0,
    rimM: p.rimM,
    bedM: p.bedM,
  };
}
