import { clamp, smoothstep } from './noise';
import { WORLD } from './params';
import { heightAt, LAPSE_PER_M, MOISTURE_PER_M, type TerrainSample } from './terrain';

/**
 * The ground can move, and the world reads the ground it stands on.
 *
 * A `GroundShift` is one place where matter left one patch of ground and was
 * laid down on another: a bowl that goes down, and the same volume spread over
 * the ground downhill of it. It is **state** — it lives in the snapshot, in the
 * digest and in every reader of the elevation field (the tiles, the water, the
 * slope a body must climb, the air above the new height) — so a moved hill is
 * moved for the simulation and not painted on the screen.
 *
 * Three properties are deliberate and each of them is a rule:
 *
 * - **Matter is conserved.** The deposit's depth is not a second parameter: it
 *   is the removed volume divided by the deposit's own footprint, computed on
 *   the same lattice the tiles live on. A slide that invented ground would be a
 *   hand that creates a mountain, which is not a physical act.
 * - **Nothing has a border.** Both the bowl and the deposit are a smooth bell,
 *   zero at the rim: the moved ground joins the untouched ground with a
 *   continuous slope, so there is no ring, no cliff of one tile and no seam
 *   between a shifted chunk and its neighbour.
 * - **The planet decides the direction.** The material runs to the *lowest*
 *   ground it can reach on the *seed's* own field, never on ground moved by an
 *   earlier shift: two slides must not steer a third, and a replay must not
 *   depend on the order in which the hand moved them. Where there is no lower
 *   ground to reach the material stays where it fell and the result is a
 *   subsidence bowl.
 *
 * The record is small on purpose (a centre, two radii, a depth): the drawn
 * world, the tiles, the water and the walk are **derived** from it, so a
 * snapshot stores the act and not a million heights, and the same seed plus the
 * same records is the same ground.
 */
/** What the painted ground does: it goes down (`dig`) or it comes up (`raise`). */
export type GroundMode = 'dig' | 'raise';

export interface GroundShift {
  id: string;
  /** Centre of the ground that goes down, in tiles. */
  x: number;
  y: number;
  /** Tiles from the centre to the rim of the bowl. */
  radiusTiles: number;
  /** Metres the painted ground drops (dig) or rises (raise). */
  dropM: number;
  /** Tiles the removed material is laid over, downhill. */
  spreadTiles: number;
  /** Simulated minute of the act. */
  tick: number;
  /** Who moved it — provenance. The world never reads it. */
  by: string;
  /**
   * The ground the hand painted, as flat `[x0, y0, x1, y1, …]` pairs of tiles,
   * sorted by (y, x). It is the **footprint of the act**: the tiles that go down
   * (or up) at their full depth. A record without it is the circle the earlier
   * tool made, read as the circle it was — snapshots are migrated by reading,
   * never by a flag day.
   */
  cells?: number[];
  /** Which way the painted ground moves. Absent on a record means `dig`. */
  mode?: GroundMode;
}

/**
 * The painted footprint of an act and its shoulder, on the lattice.
 *
 * `wts` is a rectangle of weights: 1 on every tile the hand painted, falling to
 * nothing over `PLAYER.BRUSH_EDGE_TILES` tiles outside it, so the painted ground
 * meets the untouched ground with a slope instead of a wall of one tile. It is
 * derived from the record, never stored, and it is a cache of a pure function
 * like every other shape here.
 */
export interface PaintedField {
  x0: number;
  y0: number;
  w: number;
  h: number;
  wts: Float32Array;
  /** The lattice sum of the weights: what turns a depth into a volume. */
  sum: number;
  /** Metres (tiles) from the painted area's centre of mass to its farthest tile. */
  reach: number;
  cx: number;
  cy: number;
}

/** The geometry of one shift, derived once from the record and the seed. */
export interface GroundShape {
  bowlX: number;
  bowlY: number;
  bowlR: number;
  depositX: number;
  depositY: number;
  depositR: number;
  /** Metres the painted ground drops (dig) or rises (raise): the hand's depth. */
  dropM: number;
  /** Metres the bowl's ground goes down, so the volume is conserved. */
  bowlDepthM: number;
  /** Metres the deposit's centre rises, so the volume is conserved. */
  depositM: number;
  /** Metres cubed that left the bowl (and lie in the deposit). */
  volumeM3: number;
  /** The lattice box within which this shift changes something, halo included. */
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  /** The ground the act was painted on, when it was painted. */
  paint?: PaintedField;
  /** Which of the two fields the painted footprint is. */
  mode: GroundMode;
}

/** How far the deposit's centre sits from the bowl, in deposit radii. */
const DEPOSIT_DISTANCE_FRACTION = 0.55;
/**
 * The directions the material is allowed to run in. The ground is terraced and
 * a two-tile gradient near a riser points at the riser, not at the slope: sixteen
 * directions at a longer reach are the honest "where is the lowest ground from
 * here", and they are a ring, not a table.
 */
const RUN_DIRECTIONS = 16;
/** Below this drop the material has nowhere lower to go and stays where it fell. */
const RUN_MIN_DROP_M = 0.5;
/** The lattice halo a shifted tile needs: its gradient is read two tiles out. */
const GRADIENT_HALO_TILES = 2;

/** A bell: full strength at the centre, exactly zero at the rim, smooth. */
function profile(distance: number, radius: number): number {
  if (radius <= 0 || distance >= radius) return 0;
  return 1 - smoothstep(0, 1, distance / radius);
}

/**
 * The lattice sum of a bell. It is what turns a depth into a volume and back,
 * and it is computed on the same integer lattice the tiles use, so the volume
 * that leaves is exactly the volume that arrives.
 */
function latticeSum(cx: number, cy: number, radius: number): number {
  let sum = 0;
  const x0 = Math.ceil(cx - radius);
  const x1 = Math.floor(cx + radius);
  const y0 = Math.ceil(cy - radius);
  const y1 = Math.floor(cy + radius);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) sum += profile(Math.hypot(x - cx, y - cy), radius);
  }
  return sum;
}

/**
 * The tiles a hand's drag crossed, one per lattice point on the line between two
 * samples. A pointer that moved faster than the frame rate would otherwise leave
 * a gap in the stroke exactly where the hand was quickest — the stroke is the
 * path of the hand, not the places a frame happened to sample.
 *
 * The input is flat `[x0, y0, x1, y1, …]` in tiles; the answer is flat pairs
 * sorted by (y, x), so two hands that drew the same stroke describe it the same
 * way and a replay is the same act.
 */
export function strokeTiles(samples: readonly number[]): number[] {
  const seen = new Set<string>();
  const add = (x: number, y: number): void => {
    seen.add(`${x},${y}`);
  };
  let px = NaN;
  let py = NaN;
  for (let i = 0; i + 1 < samples.length; i += 2) {
    const x = Math.round(samples[i]);
    const y = Math.round(samples[i + 1]);
    if (!Number.isFinite(px)) {
      add(x, y);
    } else {
      // Bresenham: every tile on the segment, ends included.
      let x0 = px;
      let y0 = py;
      const dx = Math.abs(x - x0);
      const dy = -Math.abs(y - y0);
      const sx = x0 < x ? 1 : -1;
      const sy = y0 < y ? 1 : -1;
      let err = dx + dy;
      for (let guard = 0; guard < 100_000; guard++) {
        add(x0, y0);
        if (x0 === x && y0 === y) break;
        const e2 = 2 * err;
        if (e2 >= dy) { err += dy; x0 += sx; }
        if (e2 <= dx) { err += dx; y0 += sy; }
      }
    }
    px = x;
    py = y;
  }
  return decodeCells(seen);
}

/**
 * Where a brush of `radiusTiles` touches the ground when dragged along a stroke:
 * the union of a disc of that radius around every tile of the path. Pure, and
 * the same function on the hand's side and on the world's side, so the shape the
 * map draws before the act is the shape the act really takes.
 */
export function brushCells(stroke: readonly number[], radiusTiles: number): number[] {
  const r = Math.max(1, Math.round(radiusTiles));
  const seen = new Set<string>();
  const span = r * r + r;
  for (let i = 0; i + 1 < stroke.length; i += 2) {
    const sx = Math.round(stroke[i]);
    const sy = Math.round(stroke[i + 1]);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > span) continue;
        seen.add(`${sx + dx},${sy + dy}`);
      }
    }
  }
  return decodeCells(seen);
}

/** Keys back to flat, sorted `[x, y, …]` pairs. */
function decodeCells(seen: Set<string>): number[] {
  const xs = new Int32Array(seen.size);
  const ys = new Int32Array(seen.size);
  let n = 0;
  for (const key of seen) {
    const comma = key.indexOf(',');
    xs[n] = Number(key.slice(0, comma));
    ys[n] = Number(key.slice(comma + 1));
    n++;
  }
  // Sort by (y, x): one description per footprint, whatever order the hand drew.
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => (ys[a] - ys[b]) || (xs[a] - xs[b]));
  const out: number[] = [];
  for (const i of order) { out.push(xs[i], ys[i]); }
  return out;
}

/** The rectangle key of one cell of a painted field. */
function fieldIndex(field: PaintedField, x: number, y: number): number {
  const xi = Math.round(x) - field.x0;
  const yi = Math.round(y) - field.y0;
  if (xi < 0 || yi < 0 || xi >= field.w || yi >= field.h) return -1;
  return yi * field.w + xi;
}

/** The weight of the painted ground at one tile: 1 on what the hand painted. */
export function paintedWeightAt(field: PaintedField, x: number, y: number): number {
  const i = fieldIndex(field, x, y);
  return i < 0 ? 0 : field.wts[i];
}

const CHAMFER_DIAGONAL = Math.SQRT2;

/**
 * The footprint of a painted act, as a field of weights.
 *
 * The tiles the hand painted weigh 1 — the hand painted them and they get the
 * depth it chose. Outside them the ground falls away over
 * `WORLD.BRUSH_EDGE_TILES` tiles, by its distance to the nearest painted tile
 * (a chamfer distance transform, so a shoulder round a corner is round and a
 * shoulder along a stroke is straight): a hole with no shoulder is a wall of one
 * tile, which is not a place a person can walk out of.
 */
function paintedFieldOf(cells: readonly number[]): PaintedField | null {
  const n = Math.floor(cells.length / 2);
  if (n === 0) return null;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < n; i++) {
    const x = Math.round(cells[i * 2]);
    const y = Math.round(cells[i * 2 + 1]);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const edge = WORLD.BRUSH_EDGE_TILES;
  const pad = Math.ceil(edge) + 1;
  const x0 = minX - pad;
  const y0 = minY - pad;
  const w = maxX - minX + 1 + pad * 2;
  const h = maxY - minY + 1 + pad * 2;
  const inside = new Uint8Array(w * h);
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < n; i++) {
    const x = Math.round(cells[i * 2]);
    const y = Math.round(cells[i * 2 + 1]);
    inside[(y - y0) * w + (x - x0)] = 1;
    sx += x;
    sy += y;
  }
  // Chamfer distance to the painted mask, so the shoulder is measured in tiles
  // in every direction and not in steps of a square.
  const INF = 1e9;
  const dist = new Float32Array(w * h);
  for (let i = 0; i < dist.length; i++) dist[i] = inside[i] ? 0 : INF;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (dist[i] === 0) continue;
      let d = dist[i];
      if (x > 0) d = Math.min(d, dist[i - 1] + 1);
      if (y > 0) d = Math.min(d, dist[i - w] + 1);
      if (x > 0 && y > 0) d = Math.min(d, dist[i - w - 1] + CHAMFER_DIAGONAL);
      if (x + 1 < w && y > 0) d = Math.min(d, dist[i - w + 1] + CHAMFER_DIAGONAL);
      dist[i] = d;
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      if (dist[i] === 0) continue;
      let d = dist[i];
      if (x + 1 < w) d = Math.min(d, dist[i + 1] + 1);
      if (y + 1 < h) d = Math.min(d, dist[i + w] + 1);
      if (x + 1 < w && y + 1 < h) d = Math.min(d, dist[i + w + 1] + CHAMFER_DIAGONAL);
      if (x > 0 && y + 1 < h) d = Math.min(d, dist[i + w - 1] + CHAMFER_DIAGONAL);
      dist[i] = d;
    }
  }
  const wts = new Float32Array(w * h);
  let sum = 0;
  for (let i = 0; i < wts.length; i++) {
    const wt = inside[i]
      ? 1
      : Math.max(0, 1 - (dist[i] - 0.5) / (edge + 0.5));
    wts[i] = wt;
    sum += wt;
  }
  const cx = sx / n;
  const cy = sy / n;
  let reach = 0;
  for (let i = 0; i < n; i++) {
    const d = Math.hypot(Math.round(cells[i * 2]) - cx, Math.round(cells[i * 2 + 1]) - cy);
    if (d > reach) reach = d;
  }
  return { x0, y0, w, h, wts, sum, reach: reach + 0.5, cx, cy };
}

/**
 * Caches of a pure function (the shape of a record on a seed). Evicting one
 * costs a recomputation and can never change the world: this is a cache, not a
 * limit on what the world may contain.
 */
const SHAPES = new Map<string, GroundShape>();
const SHAPE_CACHE_MAX = 1_024;

/**
 * A key that names the shape and nothing else. The painted footprint is folded
 * whole (count and every tile): two different strokes must never share a shape,
 * because the shape is what the ground reads.
 */
function shapeKey(seed: number, s: GroundShift): string {
  let paint = '-';
  if (s.cells && s.cells.length) {
    let h = 0x811c9dc5;
    for (const v of s.cells) {
      const n = Math.round(v);
      h = Math.imul(h ^ (n & 0xff), 0x01000193);
      h = Math.imul(h ^ ((n >> 8) & 0xff), 0x01000193);
      h = Math.imul(h ^ ((n >> 16) & 0xff), 0x01000193);
    }
    paint = `${s.cells.length}:${(h >>> 0).toString(36)}`;
  }
  return `${seed}:${s.x}:${s.y}:${s.radiusTiles}:${s.dropM}:${s.spreadTiles}:${s.mode ?? 'dig'}:${paint}`;
}

/**
 * The geometry of a shift: where the ground goes down, where it is laid, how
 * deep. Pure in (seed, record), so the server, the browser, a test and a replay
 * agree to the metre.
 */
export function groundShapeOf(seed: number, shift: GroundShift): GroundShape {
  const key = shapeKey(seed, shift);
  const hit = SHAPES.get(key);
  if (hit) return hit;

  const mode: GroundMode = shift.mode === 'raise' ? 'raise' : 'dig';
  const drop = Math.max(0, shift.dropM);
  const paint = shift.cells && shift.cells.length ? paintedFieldOf(shift.cells) : null;
  // The painted area decides how wide the act is; the circle tool's radius still
  // decides it for a record that has no footprint.
  const r = paint ? Math.max(1, paint.reach) : Math.max(1, shift.radiusTiles);
  const bowlX = paint ? paint.cx : shift.x;
  const bowlY = paint ? paint.cy : shift.y;
  const depositR = Math.max(r * 0.9, shift.spreadTiles);
  // Where the material runs: the lowest ground it can reach on the planet's own
  // field — never on ground a previous act moved, so two slides cannot steer a
  // third and a replay cannot depend on the order of the hand's acts.
  const reach = r + depositR * DEPOSIT_DISTANCE_FRACTION;
  const here = heightAt(seed, bowlX, bowlY);
  let bestAngle = 0;
  let bestHeight = here;
  for (let i = 0; i < RUN_DIRECTIONS; i++) {
    const angle = (i / RUN_DIRECTIONS) * Math.PI * 2;
    const h = heightAt(seed, bowlX + Math.cos(angle) * reach, bowlY + Math.sin(angle) * reach);
    if (h < bestHeight) {
      bestHeight = h;
      bestAngle = angle;
    }
  }
  const runs = bestHeight <= here - RUN_MIN_DROP_M;
  const distance = runs ? reach : 0;
  const depositX = bowlX + Math.cos(bestAngle) * distance;
  const depositY = bowlY + Math.sin(bestAngle) * distance;

  const bowlSum = paint ? paint.sum : latticeSum(bowlX, bowlY, r);
  const depositSum = latticeSum(depositX, depositY, depositR);
  const tileArea = WORLD.TILE_METRES * WORLD.TILE_METRES;
  // The volume is what the *painted* ground gives or takes, at the depth the
  // hand chose; the other end receives exactly that volume, spread over its own
  // footprint. One number, two ends: matter is never created.
  const volumeM3 = drop * bowlSum * tileArea;
  const otherM = depositSum > 1e-9 ? (drop * bowlSum) / depositSum : 0;
  const bowlDepthM = mode === 'raise' ? otherM : drop;
  const depositM = mode === 'raise' ? drop : otherM;

  const shape: GroundShape = {
    bowlX,
    bowlY,
    bowlR: r,
    depositX,
    depositY,
    depositR,
    dropM: drop,
    bowlDepthM,
    depositM,
    volumeM3,
    minX: Math.min(paint ? paint.x0 : bowlX - r, depositX - depositR) - GRADIENT_HALO_TILES,
    maxX: Math.max(paint ? paint.x0 + paint.w - 1 : bowlX + r, depositX + depositR) + GRADIENT_HALO_TILES,
    minY: Math.min(paint ? paint.y0 : bowlY - r, depositY - depositR) - GRADIENT_HALO_TILES,
    maxY: Math.max(paint ? paint.y0 + paint.h - 1 : bowlY + r, depositY + depositR) + GRADIENT_HALO_TILES,
    mode,
    paint: paint ?? undefined,
  };
  // The bowl's depth is the hand's depth when the bowl is the painted ground,
  // and the one the volume gives it when the painted ground is what receives.
  SHAPES.set(key, shape);
  if (SHAPES.size > SHAPE_CACHE_MAX) SHAPES.delete(SHAPES.keys().next().value as string);
  return shape;
}

/**
 * The height the moved ground adds at one tile, in metres. Pure: the sum of
 * every shift that reaches that tile. Zero everywhere when nothing has moved.
 */
export function groundDeltaAt(
  shifts: readonly GroundShift[] | undefined,
  seed: number,
  x: number,
  y: number,
): number {
  if (!shifts || shifts.length === 0) return 0;
  let delta = 0;
  for (const s of shifts) {
    const shape = groundShapeOf(seed, s);
    if (x < shape.minX || x > shape.maxX || y < shape.minY || y > shape.maxY) continue;
    // Two ends and two shapes: the ground the hand painted, and the bell-shaped
    // ground the matter crosses to (a heap for `dig`, a borrow pit for `raise`).
    // A record older than the brush has no painted ground: its bowl is the
    // circle it always was.
    const bellWeight = profile(Math.hypot(x - shape.depositX, y - shape.depositY), shape.depositR);
    const circleWeight = profile(Math.hypot(x - shape.bowlX, y - shape.bowlY), shape.bowlR);
    const paintWeight = shape.paint ? paintedWeightAt(shape.paint, x, y) : 0;
    const bowlWeight = shape.paint ? (shape.mode === 'raise' ? bellWeight : paintWeight) : circleWeight;
    const depositWeight = shape.paint ? (shape.mode === 'raise' ? paintWeight : bellWeight) : bellWeight;
    delta -= shape.bowlDepthM * bowlWeight;
    delta += shape.depositM * depositWeight;
  }
  return delta;
}

/**
 * Whether a tile is part of an act — the ground it took or the ground it laid —
 * so the map can offer *put this ground back* over the whole of it and not only
 * over the point where the hand began.
 */
export function shiftCoversAt(seed: number, shift: GroundShift, x: number, y: number): boolean {
  const shape = groundShapeOf(seed, shift);
  if (x < shape.minX || x > shape.maxX || y < shape.minY || y > shape.maxY) return false;
  if (shape.paint && paintedWeightAt(shape.paint, x, y) > 0) return true;
  if (Math.hypot(x - shape.bowlX, y - shape.bowlY) < shape.bowlR) return true;
  return Math.hypot(x - shape.depositX, y - shape.depositY) < shape.depositR;
}

/**
 * Whether a tile's own read of the ground is changed by a shift — its height by
 * the bells, or its gradient by a neighbour inside the halo. It is the cheap
 * test that keeps an untouched planet as fast as it was.
 */
export function groundMovesAt(
  shifts: readonly GroundShift[] | undefined,
  seed: number,
  x: number,
  y: number,
): boolean {
  if (!shifts || shifts.length === 0) return false;
  for (const s of shifts) {
    const shape = groundShapeOf(seed, s);
    if (x >= shape.minX && x <= shape.maxX && y >= shape.minY && y <= shape.maxY) return true;
  }
  return false;
}

/** The elevation field of this world: the planet's, plus everything that moved. */
export function heightWith(
  seed: number,
  x: number,
  y: number,
  shifts?: readonly GroundShift[],
): number {
  if (!shifts || shifts.length === 0) return heightAt(seed, x, y);
  return heightAt(seed, x, y) + groundDeltaAt(shifts, seed, x, y);
}

/**
 * Apply the moved ground to a terrain sample: the height, the air above it (the
 * same lapse rate), its moisture and the gradient the walk, the water and the
 * drawing read. Returns the sample untouched where nothing has moved.
 */
export function applyGround(
  t: TerrainSample,
  seed: number,
  x: number,
  y: number,
  shifts?: readonly GroundShift[],
): TerrainSample {
  if (!groundMovesAt(shifts, seed, x, y)) return t;
  const height = t.height + groundDeltaAt(shifts, seed, x, y);
  const d = Math.max(0, height) - Math.max(0, t.height);
  const e = 2;
  const hx = heightWith(seed, x + e, y, shifts) - heightWith(seed, x - e, y, shifts);
  const hy = heightWith(seed, x, y + e, shifts) - heightWith(seed, x, y - e, shifts);
  return {
    ...t,
    height,
    temperature: t.temperature - d * LAPSE_PER_M,
    moisture: clamp(t.moisture - d * MOISTURE_PER_M, 0, 1),
    slope: Math.hypot(hx, hy) / (2 * e),
    gradX: hx / (2 * e),
    gradY: hy / (2 * e),
  };
}

/**
 * A short, deterministic signature of the moved ground, for the caches that are
 * keyed by "the ground this world has". Two different sets of records never
 * share a signature (it is a hash of the geometry), and an untouched world has
 * the empty signature — so the caches of a world nobody touched are the ones
 * they always were.
 */
export function groundSignature(shifts: readonly GroundShift[] | undefined): string {
  if (!shifts || shifts.length === 0) return '';
  let h = 0x811c9dc5;
  const fold = (v: number): void => {
    h ^= v & 0xff;
    h = Math.imul(h, 0x01000193);
  };
  for (const s of shifts) {
    for (const v of [s.x, s.y, s.radiusTiles, s.dropM, s.spreadTiles]) {
      const n = Math.round(v * 1_000);
      fold(n);
      fold(n >> 8);
      fold(n >> 16);
      fold(n >> 24);
    }
    fold(s.mode === 'raise' ? 2 : 1);
    // A painted footprint is part of the shape of the world: two strokes that
    // took different ground are two different grounds for every cache that is
    // keyed by this signature.
    if (s.cells) {
      fold(s.cells.length);
      fold(s.cells.length >> 8);
      for (const v of s.cells) {
        const n = Math.round(v);
        fold(n);
        fold(n >> 8);
        fold(n >> 16);
      }
    }
    // Distinct ids, distinct records: two acts of the same shape on the same
    // ground are still two acts, and a take-back returns to the earlier set.
    for (let i = 0; i < s.id.length; i++) fold(s.id.charCodeAt(i));
  }
  return (h >>> 0).toString(36);
}
