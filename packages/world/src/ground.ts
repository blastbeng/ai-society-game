import { bell, bellSum } from './bell';
import { clamp } from './noise';
import { PLAYER, WORLD } from './params';
import { faultBounds, faultCoversAt, faultDeltaAt, faultFieldOf } from './fault';
import { ventBounds, ventCoversAt, ventDeltaAt, ventFieldOf } from './eruption';
import { heightAt, LAPSE_PER_M, MOISTURE_PER_M, type TerrainSample } from './terrain';
import type { FaultField, FaultLine } from './fault';
import type { VentField, VentLine } from './eruption';
// Type-only: `material.ts` reads this module, and an import that is erased at
// compile time cannot make that a cycle. The earth a record carries is a name in
// a closed set, and the set lives where the physics that decides it lives.
import type { MaterialId } from './material';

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
/**
 * What the hand does with the painted ground. Five verbs, and each is a
 * different way for matter to move — never a different drawing of the same one.
 *
 * - **`dig`** takes the painted ground down by the hand's depth and lays the
 *   same matter downhill, as a bank.
 * - **`raise`** brings matter up from a pit downhill and piles it where the hand
 *   painted.
 * - **`level`** flattens the painted ground to the plane of the ground *around*
 *   it: what stands above the plane is cut and laid in what lies below it. The
 *   act moves matter only inside the stroke, so nothing is created and the
 *   terrace it leaves continues the ground at its edges.
 * - **`fill`** lifts only what lies below that same plane — a hollow becomes
 *   solid ground up to its banks — and the matter comes from a pit downhill,
 *   like any other time matter arrives from elsewhere.
 * - **`smooth`** takes part of the stroke's own relief away (`strength`): bumps
 *   come down and dips come up, toward the stroke's own mean. It changes the
 *   roughness of a patch and not its height.
 *
 * `level`, `fill` and `smooth` read the ground **as it stands** — the planet's
 * plus every act before them — because the whole question they answer is *how
 * high is this now*. That is why the plane they used is in the record: the shape
 * of the act is then a pure function of (seed, record), and a replay is exact
 * whatever order the hand moved things in.
 */
export type GroundMode = 'dig' | 'raise' | 'level' | 'fill' | 'smooth' | 'pour' | 'drain';

/**
 * Water the hand moved: the two verbs that move no ground at all.
 *
 * A hand can carry water as it can carry soil — it can set a body of water down
 * where the ground did not already hold one (`pour`) and it can take one away
 * from where it did (`drain`). Both are the same fact as a moved hill — a
 * quantity of matter changed place — so both are `GroundShift` records and
 * every reader of the world already receives them; what they are **not** is a
 * change of the elevation field, so the record states the water and the ground
 * under it stays exactly the ground it was.
 *
 * The physics is not a permission, it is a measurement (`pool.ts`): water
 * stands where the ground can hold it, up to the rim of the ground the hand
 * painted, and what does not fit runs off and is reported as spilled. A hand
 * that pours on a hillside has poured water that ran away, which is what a
 * hand on a hillside would see.
 */
/**
 * Ground a body took away, tile by tile.
 *
 * A heap is raised out of the earth around it (`structure.ts` reads the bulk
 * density of each tile and keeps the ledger), so the ground the heap stands on
 * is not the ground of the seed any more: the tiles the ledger names are that
 * much lower. It is the same fact — matter moved — in the one geometry the
 * ground machinery did not yet carry: **a cut**, a take with no deposit, because
 * what left is standing in the heap and not lying downhill.
 *
 * The depths are in metres, per cell, and they are the ledger's own arithmetic
 * (`kg / (ρ·A)`), never a second number invented for the drawing: the volume the
 * tiles lost is exactly the volume the heap holds. It is a record like every
 * other shift, so the tiles, the water, the slope a body climbs and the air
 * above the new height are the same world for everybody who reads them.
 */
export interface CutLine {
  /** The tiles the matter was taken from, as flat `[x0, y0, x1, y1, …]` pairs. */
  cells: number[];
  /** How deep each cell was taken, in metres, in the same order as `cells`. */
  depths: number[];
  /** Metres cubed the ground lost, which is the volume the heap holds. */
  volumeM3: number;
}

export interface PoolLine {
  /** Which way the water went. */
  verb: 'pour' | 'drain';
  /** The level the water stands at afterwards, metres. */
  surfaceM: number;
  /** Metres cubed standing in the painted ground after the act. */
  heldM3: number;
  /** Metres cubed poured and not held: it ran off over the rim. */
  spilledM3: number;
  /** Metres cubed the hand took away (`drain`), never more than stood there. */
  removedM3: number;
  /** The level the water stood at before a `drain`, metres; absent for a pour. */
  tookFromM?: number;
  /** The rim the water could not pass, and the lowest bed it stands on, metres. */
  rimM: number;
  bedM: number;
}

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
   * The earth the act took, and therefore the earth it laid: the whole of a
   * causeway being different from a basin is this one word. It is read from the
   * ground as it stood where the hand worked (see `material.ts`), written when
   * the act is made, and absent on every record made before the world knew what
   * its ground was made of — such a record is read as the earth of its own
   * place, which is what it took.
   */
  material?: MaterialId;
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
  /**
   * The plane a `level` or a `fill` worked to, in metres: the mean height of the
   * ground *around* the stroke, read once, at the act, from the ground as it
   * stood. `smooth` reads the stroke's own mean into the same field. It is in
   * the record so the act is repeatable: the plane is what the hand saw, and a
   * world that later moves under it does not move the terrace it left.
   */
  planeM?: number;
  /** How much of its own relief a `smooth` took, 0..1. Absent means the default. */
  strength?: number;
  /**
   * The bias a `smooth` took out of its own rake, in metres: the weighted mean
   * of *how far each tile is from its neighbours* over the field, measured at
   * the act.
   *
   * A rake that only pulls every tile toward its neighbours quietly invents the
   * matter that flows into a hollow from nowhere — measured on a dug patch, it
   * created 1 675 m³, which is not a tool but a god. Subtracting the field's own
   * average distance is what makes the rake **move** the roughness instead: what
   * the dips gain, the edges give up, and the sum is zero to the sampling.
   */
  biasM?: number;
  /**
   * The matter the act moved, in metres cubed, measured at the act on the ground
   * as it stood. `dig` and `raise` derive theirs from the shape; the other three
   * cannot — how much there is to cut or fill is a property of the moment — so
   * they carry it, and a `fill` cuts its pit to exactly this volume.
   */
  volumeM3?: number;
  /**
   * The record is a **rupture** and not a bowl: a line of ground that broke,
   * with one side gone down and the other gone up. It is the same fact — matter
   * moved — in the other geometry, so a fault is a `GroundShift` like any other
   * and every reader of the elevation field already draws, wets and walks it.
   * `fault.ts` owns the geometry; this field is only what it needs to say.
   */
  fault?: FaultLine;
  /**
   * The record is an **eruption** and not a bowl: a vent that brought matter up
   * from below and left a cone, a summit hollow and an apron of what ran out.
   * It is the third geometry of the same fact — the ground moved — and the only
   * one whose ledger is open to the planet's interior, which the record states
   * (`liftedM3` up, `returnedM3` back down) instead of hiding. `eruption.ts`
   * owns the geometry; every reader of the elevation field already draws, wets
   * and walks it.
   */
  vent?: VentLine;
  /**
   * The record moves **water and no ground**: a body of water set down where the
   * ground holds it (`pour`) or taken away from where it stood (`drain`). The
   * elevation field ignores it; the water every reader asks for does not.
   */
  pool?: PoolLine;
  /**
   * The record is a **cut**: matter lifted off the ground and not laid anywhere,
   * because it is standing in a heap (`structure.ts`). It is the fourth geometry
   * of the same fact — the ground moved — and the only one that takes without
   * giving: the tiles lose what the heap holds, and no other tile rises.
   */
  cut?: CutLine;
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

/**
 * The depth a cut took from each tile, as a field.
 *
 * Unlike the bells of a bowl, a cut is **exactly its ledger**: a tile is lower
 * by the depth the ledger named and by nothing else, and a tile the ledger does
 * not name is untouched. So the field is a rectangle of depths at full
 * resolution (no shoulder, no falloff) and reading it is one array lookup. The
 * box is padded by the same gradient halo every shape carries, so a tile just
 * outside the cut still has its slope recomputed from the neighbours that went
 * down — the ground a heap stands on is dug at its edge, and the edge must read
 * as a slope and not as a cliff the height field never saw.
 */
interface CutField {
  minX: number;
  minY: number;
  /** Width and height of the depth rectangle, before the halo. */
  w: number;
  h: number;
  /** Metres each cell lost, indexed `(y - minY) * w + (x - minX)`; negative is down. */
  depth: Float64Array;
  /** Metres cubed the ground lost here (positive), which the heap holds. */
  volumeM3: number;
  /** The deepest cell, metres (positive): how far the heap's floor went down. */
  deepestM: number;
  cx: number;
  cy: number;
  reach: number;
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
  /** The plane a `level`/`fill`/`smooth` worked to, in metres, from the record. */
  planeM: number | null;
  /** How much of the relief a `smooth` takes, 0..1. */
  strength: number;
  /** Metres the borrowed pit goes down (`fill`); zero for every other mode. */
  pitM: number;
  /** Metres a `smooth` takes out of its rake, so the act cannot create matter. */
  biasM: number;
  /**
   * The rupture this record is, when it is one: the geometry the fault module
   * derived from the record. A shape with this field has no bowl and no heap —
   * its two ends are the two sides of a line — and the readers below say so
   * before they ask it for a bowl's volumes.
   */
  fault?: FaultField;
  /** The vent this record is, when it is one: a cone over a hollow, and an apron. */
  vent?: VentField;
  /**
   * The cut this record is, when it is one: matter lifted off the tiles the
   * ledger names and standing in a heap elsewhere. It is the only geometry with
   * a take and no give — the ground goes down where the heap was dug and
   * nowhere else rises — so a shape with this field has no bowl and no deposit,
   * and the readers below say so before they ask it for either.
   */
  cut?: CutField;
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

/**
 * Tiles per side of one bucket of the act index, a **lookup granularity of a
 * memo** and nothing else: it changes which records a tile read has to ask and
 * never what any of them answers.
 *
 * `groundAt` used to walk every act of the world to answer one tile. That is
 * the right rule and the wrong cost: measured (session 126), 20 000 tile reads
 * on flat ground cost 40 ms with no act, 709 ms with 50 heaps and 1 697 ms with
 * 200 — a band that raised a heap a day walked slower every day, and a hundred
 * days of it would never have finished a run. The acts are indexed by the box
 * they can touch, so a tile asks only the handful that can reach it and the
 * answer is the same acts, in the same order, as the full walk.
 */
const INDEX_BUCKET_TILES = 4;

/** Which acts can reach a tile, and whether any of them is a smoothing. */
interface ActIndex {
  seed: number;
  /** How many acts were filed: a list that grew in place is filed again. */
  length: number;
  buckets: Map<string, number[]>;
  /** A smoothing reads a neighbour's height, so every tile pays for it. */
  hasSmooth: boolean;
}

/**
 * The acts a ground list holds, filed by the ground each can touch.
 *
 * Keyed by the **list itself**, like the shape memo is keyed by the record: the
 * state replaces the list on every act and never mutates it in place, so a list
 * that has been indexed is indexed for as long as it stands, and the entry goes
 * away with it. The seed is part of the key because a geometry is read on the
 * planet it stands on, and the same list on another planet is another index.
 */
const ACT_INDEX = new WeakMap<readonly GroundShift[], ActIndex>();

function actIndexOf(shifts: readonly GroundShift[], seed: number): ActIndex {
  const hit = ACT_INDEX.get(shifts);
  if (hit && hit.seed === seed && hit.length === shifts.length) return hit;
  const buckets = new Map<string, number[]>();
  let hasSmooth = false;
  for (let i = 0; i < shifts.length; i++) {
    const shift = shifts[i];
    // A pool moved water, not ground: the elevation field does not know it, and
    // the walk below skips it before it looks at anything.
    if (shift.pool) continue;
    if (shift.mode === 'smooth') hasSmooth = true;
    const shape = groundShapeOf(seed, shift);
    if (shape.maxX < shape.minX || shape.maxY < shape.minY) continue;
    const bx0 = Math.floor(shape.minX / INDEX_BUCKET_TILES);
    const bx1 = Math.floor(shape.maxX / INDEX_BUCKET_TILES);
    const by0 = Math.floor(shape.minY / INDEX_BUCKET_TILES);
    const by1 = Math.floor(shape.maxY / INDEX_BUCKET_TILES);
    for (let by = by0; by <= by1; by++) {
      for (let bx = bx0; bx <= bx1; bx++) {
        const key = `${bx},${by}`;
        const list = buckets.get(key);
        // Ascending in the act's own position in the list, which is the order
        // the hand acted in: the earth of a later act lies on the earlier one.
        if (list) list.push(i);
        else buckets.set(key, [i]);
      }
    }
  }
  const index: ActIndex = { seed, length: shifts.length, buckets, hasSmooth };
  ACT_INDEX.set(shifts, index);
  return index;
}

/** Every way a hand may move the painted ground, in the order a hand meets them. */
export const GROUND_MODES: readonly GroundMode[] = ['dig', 'raise', 'level', 'fill', 'smooth', 'pour', 'drain'];

/** The modes that move water instead of ground. */
export function isWaterMode(mode: GroundMode | undefined): boolean {
  return mode === 'pour' || mode === 'drain';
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
 * The two shapes a brush has, and why there are two.
 *
 * A disc is a hand smoothing something over; a square is a hand laying a strip
 * of ground with clean edges — a bank along a field, a channel that should
 * follow a line, a foundation. On a slope of a hillside the difference is
 * visible at the corners, which is where a disc rounds and a square does not.
 * Neither creates matter: both choose *which* tiles the act takes, and the
 * lattice does the rest.
 */
export type BrushShape = 'disc' | 'square';

/** Every shape a hand may hold, in the order a hand meets them. */
export const BRUSH_SHAPES: readonly BrushShape[] = ['disc', 'square'];

/**
 * Where a brush of `radiusTiles` touches the ground when dragged along a stroke:
 * the union of a disc (or a square) of that radius around every tile of the
 * path. Pure, and the same function on the hand's side and on the world's side,
 * so the shape the map draws before the act is the shape the act really takes.
 */
export function brushCells(
  stroke: readonly number[],
  radiusTiles: number,
  shape: BrushShape = 'disc',
): number[] {
  const r = Math.max(1, Math.round(radiusTiles));
  const seen = new Set<string>();
  // The disc is `dx² + dy² ≤ r² + r`, which is the lattice's own answer to "a
  // circle of this radius" and not a table of offsets; the square is the whole
  // box, which is the same thing with the corners kept.
  const span = r * r + r;
  for (let i = 0; i + 1 < stroke.length; i += 2) {
    const sx = Math.round(stroke[i]);
    const sy = Math.round(stroke[i + 1]);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (shape !== 'square' && dx * dx + dy * dy > span) continue;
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
 * The field a cut describes, read off its ledger.
 *
 * A heap is raised from the tiles around it (`structure.ts` keeps the ledger: how
 * many kilograms left each tile, and at what bulk density), so the cut is the
 * ledger with no geometry of its own: the depth of a tile is `kg / (ρ·A)` and
 * that is the whole field. Nothing is inferred, nothing is spread: the ground
 * loses the matter the heap holds, tile for tile, which is what makes the matter
 * a body raised be the matter the ground no longer has.
 *
 * A malformed ledger — no cells, or a depth list that does not match them —
 * reads as a cut that took nothing, so a corrupt record lowers no ground and
 * breaks no reader; the tiles of the world stay where they were.
 */
function cutFieldOf(cut: CutLine | undefined): CutField | null {
  if (!cut) return null;
  const cells = cut.cells;
  const depths = cut.depths;
  const n = Math.floor(cells.length / 2);
  if (n === 0 || depths.length < n) return null;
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
  const w = maxX - minX + 1;
  const h = maxY - minY + 1;
  const depth = new Float64Array(w * h);
  let volume = 0;
  let deepest = 0;
  let sx = 0;
  let sy = 0;
  let weight = 0;
  for (let i = 0; i < n; i++) {
    const x = Math.round(cells[i * 2]);
    const y = Math.round(cells[i * 2 + 1]);
    const d = Math.max(0, Number(depths[i]) || 0);
    if (d <= 0) continue;
    // Two ledger lines for one tile are one cut: the ground lost the sum, not
    // the last line the ledger happened to write.
    depth[(y - minY) * w + (x - minX)] += d;
    if (d > deepest) deepest = d;
    sx += x * d;
    sy += y * d;
    weight += d;
    volume += d;
  }
  if (volume <= 0) return null;
  const cx = sx / weight;
  const cy = sy / weight;
  let reach = 0;
  for (let i = 0; i < n; i++) {
    const d = Math.max(0, Number(depths[i]) || 0);
    if (d <= 0) continue;
    const r = Math.hypot(Math.round(cells[i * 2]) - cx, Math.round(cells[i * 2 + 1]) - cy);
    if (r > reach) reach = r;
  }
  return {
    minX,
    minY,
    w,
    h,
    depth,
    volumeM3: volume * WORLD.TILE_METRES * WORLD.TILE_METRES,
    deepestM: deepest,
    cx,
    cy,
    reach: reach + 0.5,
  };
}

/** How far the ground went down at one tile, metres (positive); zero outside the ledger. */
function cutDepthAt(field: CutField, x: number, y: number): number {
  const ix = x - field.minX;
  const iy = y - field.minY;
  if (ix < 0 || ix >= field.w || iy < 0 || iy >= field.h) return 0;
  return field.depth[iy * field.w + ix];
}

/**
 * The ground **around** a stroke: the mean height of its shoulder, on the ground
 * as it stands.
 *
 * It is the plane a levelling works to, and it is the only honest one: the hand
 * does not type a height, it says *make this patch continue the ground at its
 * edges* — which is what terracing a slope and filling a hollow actually are.
 * A shoulder that is missing (a stroke that covers its whole field, which cannot
 * happen) falls back to the stroke's own mean.
 */
export function rimMeanM(
  seed: number,
  shifts: readonly GroundShift[] | undefined,
  cells: readonly number[],
): number | null {
  const field = paintedFieldOf(cells);
  if (!field) return null;
  let sum = 0;
  let n = 0;
  for (let y = 0; y < field.h; y++) {
    for (let x = 0; x < field.w; x++) {
      const w = field.wts[y * field.w + x];
      if (w <= 0 || w >= 1) continue;
      sum += heightWith(seed, field.x0 + x, field.y0 + y, shifts);
      n++;
    }
  }
  if (n === 0) return fieldMeanM(seed, shifts, cells);
  return sum / n;
}

/**
 * The mean height of the whole field an act touches — the painted ground *and*
 * its shoulder, every tile weighted by how much of the act reaches it.
 *
 * It is the plane a `level` works to, and it is the plane that keeps matter
 * where it was: the cuts and the fills of a levelling add up to nothing over the
 * field the act covers, because the field's own weighted mean is what every tile
 * is measured against. (A plane taken from the rim alone would look right on a
 * hillside and would quietly create the difference — a hand that levels a slope
 * with the ground below it is terracing, which is `fill`, and not a levelling.)
 *
 * Sampled on at most `PLAYER.BRUSH_VOLUME_SAMPLES` tiles: a mean of many
 * thousands of heights is still the same mean on a sample of thousands, and the
 * server and the map read the **same** sample.
 */
export function fieldMeanM(
  seed: number,
  shifts: readonly GroundShift[] | undefined,
  cells: readonly number[],
): number | null {
  const field = paintedFieldOf(cells);
  if (!field) return null;
  const stride = Math.max(1, Math.ceil(Math.sqrt((field.w * field.h) / PLAYER.BRUSH_VOLUME_SAMPLES)));
  let sum = 0;
  let total = 0;
  for (let y = 0; y < field.h; y += stride) {
    for (let x = 0; x < field.w; x += stride) {
      const w = field.wts[y * field.w + x];
      if (w <= 0) continue;
      sum += w * heightWith(seed, field.x0 + x, field.y0 + y, shifts);
      total += w;
    }
  }
  if (total <= 0) return null;
  return sum / total;
}

/**
 * The plane an act of this mode would work to, if the hand applied it now.
 *
 * One rule, called by the server when it records the act and by the map when it
 * previews it: a preview that read the plane its own way would promise a terrace
 * the act does not build, which is the class of bug this whole file exists to
 * make impossible.
 */
export function groundPlaneOf(
  mode: GroundMode | undefined,
  seed: number,
  shifts: readonly GroundShift[] | undefined,
  cells: readonly number[],
): number | null {
  // A levelling flattens the patch to its own average (so nothing is created);
  // a filling lifts the hollows to the ground around them (so a hollow becomes
  // a floor); a smoothing reads its neighbours tile by tile and has no plane.
  if (mode === 'level') return fieldMeanM(seed, shifts, cells);
  if (mode === 'fill') return rimMeanM(seed, shifts, cells);
  return null;
}

/**
 * The memo of a pure function: the shape of one record on one seed.
 *
 * It is keyed by the **record object**, and guarded by the numbers the shape is
 * made of, because the record is the identity of its shape and because a key
 * built by hashing the painted footprint cost more than computing the shape:
 * a 13 × 13 stroke hashed 169 integers *per tile*, and a chunk of twenty acts
 * took **870 ms against 19 ms** for an untouched one (measured, session 79).
 * A record is replaced, never mutated (see `POOL_INDEX`), so an entry against a
 * record object dies with it and nothing has to be evicted; the scalars are
 * compared anyway, so a record that is changed after its shape was read is read
 * afresh instead of keeping a shape it no longer has.
 */
interface ShapeMemo {
  seed: number;
  x: number;
  y: number;
  radiusTiles: number;
  dropM: number;
  spreadTiles: number;
  mode: GroundShift['mode'];
  planeM: GroundShift['planeM'];
  strength: number | undefined;
  biasM: number | undefined;
  volumeM3: number | undefined;
  cells: readonly number[] | undefined;
  fault: GroundShift['fault'];
  vent: GroundShift['vent'];
  pool: GroundShift['pool'];
  cut: GroundShift['cut'];
  shape: GroundShape;
}

const SHAPES = new WeakMap<GroundShift, ShapeMemo>();

/** Whether the memo still describes this record on this seed. */
function sameShapeAs(m: ShapeMemo, seed: number, s: GroundShift): boolean {
  return m.seed === seed
    && m.x === s.x && m.y === s.y && m.radiusTiles === s.radiusTiles
    && m.dropM === s.dropM && m.spreadTiles === s.spreadTiles && m.mode === s.mode
    && m.planeM === s.planeM && m.strength === s.strength && m.biasM === s.biasM
    && m.volumeM3 === s.volumeM3 && m.cells === s.cells
    && m.fault === s.fault && m.vent === s.vent && m.pool === s.pool
    && m.cut === s.cut;
}

/** File a shape against the record it was derived from, and return it. */
function rememberShape(seed: number, s: GroundShift, shape: GroundShape): GroundShape {
  SHAPES.set(s, {
    seed, x: s.x, y: s.y, radiusTiles: s.radiusTiles, dropM: s.dropM,
    spreadTiles: s.spreadTiles, mode: s.mode, planeM: s.planeM,
    strength: s.strength, biasM: s.biasM, volumeM3: s.volumeM3,
    cells: s.cells, fault: s.fault, vent: s.vent, pool: s.pool, cut: s.cut, shape,
  });
  return shape;
}

/**
 * The geometry of a shift: where the ground goes down, where it is laid, how
 * deep. Pure in (seed, record), so the server, the browser, a test and a replay
 * agree to the metre.
 */
export function groundShapeOf(seed: number, shift: GroundShift): GroundShape {
  const memo = SHAPES.get(shift);
  if (memo && sameShapeAs(memo, seed, shift)) return memo.shape;

  // A rupture is the other geometry of the same fact: a line, with a side that
  // goes down and a side that goes up. It has no bowl and no heap, and its two
  // volumes cancel across the line, so the bowl fields below are only the box
  // the shape occupies — `groundDeltaAt` asks `fault.ts` for the offset itself.
  // None of the brush's three verbs applies to it: there is no painted plane.
  // A pool is the fourth geometry, and the only one that moves no ground at
  // all: the water stood where the record says and the elevation field is the
  // planet's alone. Its box is the painted ground, so the readers that ask
  // "does this record touch here" still get an answer — and every one of the
  // ground deltas below contributes exactly nothing.
  const pool = shift.pool;
  if (pool) {
    const paint = shift.cells && shift.cells.length >= 2 ? paintedFieldOf(shift.cells) : null;
    const shape: GroundShape = {
      bowlX: paint ? paint.cx : shift.x,
      bowlY: paint ? paint.cy : shift.y,
      bowlR: paint ? Math.max(1, paint.reach) : Math.max(1, shift.radiusTiles),
      depositX: paint ? paint.cx : shift.x,
      depositY: paint ? paint.cy : shift.y,
      depositR: 0,
      dropM: 0,
      bowlDepthM: 0,
      depositM: 0,
      // What the act moved is water, and the budget of the hand is spent on
      // matter moved: a pour spends what it poured, a drain what it took.
      volumeM3: shift.volumeM3 ?? pool.heldM3 + pool.spilledM3,
      minX: paint ? paint.x0 : Math.floor(shift.x) - 1,
      minY: paint ? paint.y0 : Math.floor(shift.y) - 1,
      maxX: paint ? paint.x0 + paint.w - 1 : Math.ceil(shift.x) + 1,
      maxY: paint ? paint.y0 + paint.h - 1 : Math.ceil(shift.y) + 1,
      mode: pool.verb,
      planeM: null,
      strength: 0,
      pitM: 0,
      biasM: 0,
    };
    return rememberShape(seed, shift, shape);
  }

  // A cut is the fourth geometry: matter lifted off the tiles the ledger names
  // and standing in a heap, with no bowl and no deposit — the ground goes down
  // where the heap was dug and nowhere rises. Its `cells` are not a brush stroke
  // to be read with a shoulder: they are the ledger, and the depth of each tile
  // is the ledger's own arithmetic, read here and nowhere else.
  if (shift.cut) {
    const cut = cutFieldOf(shift.cut);
    if (!cut) {
      // A malformed ledger took nothing: the shape is an empty box so every
      // reader that asks "does this record touch here" answers no.
      const empty: GroundShape = {
        bowlX: shift.x, bowlY: shift.y, bowlR: 1, depositX: shift.x, depositY: shift.y,
        depositR: 0, dropM: 0, bowlDepthM: 0, depositM: 0, volumeM3: 0,
        minX: 1, minY: 1, maxX: 0, maxY: 0, mode: 'dig', planeM: null, strength: 0, pitM: 0, biasM: 0,
      };
      return rememberShape(seed, shift, empty);
    }
    const shape: GroundShape = {
      bowlX: cut.cx,
      bowlY: cut.cy,
      bowlR: cut.reach,
      depositX: cut.cx,
      depositY: cut.cy,
      depositR: 0,
      dropM: cut.deepestM,
      bowlDepthM: cut.deepestM,
      depositM: 0,
      volumeM3: cut.volumeM3,
      // The box carries the gradient halo: a tile just outside the cut still has
      // its slope recomputed from the neighbours that went down, so the dug edge
      // reads as a slope and not as a cliff the height field never saw.
      minX: cut.minX - GRADIENT_HALO_TILES,
      minY: cut.minY - GRADIENT_HALO_TILES,
      maxX: cut.minX + cut.w - 1 + GRADIENT_HALO_TILES,
      maxY: cut.minY + cut.h - 1 + GRADIENT_HALO_TILES,
      mode: 'dig',
      planeM: null,
      strength: 0,
      pitM: 0,
      biasM: 0,
      cut,
    };
    return rememberShape(seed, shift, shape);
  }

  const field = faultFieldOf(shift);
  if (field) {
    const box = faultBounds(field);
    const shape: GroundShape = {
      bowlX: field.cx,
      bowlY: field.cy,
      bowlR: field.halfTiles,
      depositX: field.cx,
      depositY: field.cy,
      depositR: 0,
      dropM: field.throwM,
      bowlDepthM: field.throwM,
      depositM: 0,
      volumeM3: 0,
      minX: box.minX,
      minY: box.minY,
      maxX: box.maxX,
      maxY: box.maxY,
      mode: 'dig',
      planeM: null,
      strength: 0,
      pitM: 0,
      biasM: 0,
      fault: field,
    };
    return rememberShape(seed, shift, shape);
  }

  // An eruption is the third geometry: a cone that came up from below, a summit
  // that fell back in, and an apron where the flow ran. It has no bowl and no
  // heap, and its readers below ask `eruption.ts` for the offset itself.
  const vent = ventFieldOf(shift);
  if (vent) {
    const box = ventBounds(vent);
    const shape: GroundShape = {
      bowlX: vent.cx,
      bowlY: vent.cy,
      bowlR: vent.coneTiles,
      depositX: vent.cx + vent.flowX,
      depositY: vent.cy + vent.flowY,
      depositR: vent.flowTiles,
      dropM: vent.coneM,
      bowlDepthM: 0,
      depositM: vent.flowM,
      volumeM3: Math.abs(shift.vent?.liftedM3 ?? 0),
      minX: box.minX,
      minY: box.minY,
      maxX: box.maxX,
      maxY: box.maxY,
      mode: 'dig',
      planeM: null,
      strength: 0,
      pitM: 0,
      biasM: 0,
      vent,
    };
    return rememberShape(seed, shift, shape);
  }

  const mode: GroundMode = GROUND_MODES.includes(shift.mode as GroundMode)
    ? (shift.mode as GroundMode)
    : 'dig';
  const drop = Math.max(0, shift.dropM);
  const paint = shift.cells && shift.cells.length ? paintedFieldOf(shift.cells) : null;
  // The three modes that read the ground as it stands cannot work without a
  // footprint: there is no plane to level, no hollow to fill, no relief to take
  // away, in a circle nobody painted. The server refuses them without a stroke;
  // a record that somehow lacks one is read as the hole it can still be.
  const reading = mode !== 'dig' && mode !== 'raise' && paint !== null;
  const planeM = reading && Number.isFinite(shift.planeM) ? Number(shift.planeM) : null;
  const strength = reading ? clamp(Number(shift.strength ?? PLAYER.BRUSH_STRENGTH), 0, 1) : 0;
  const biasM = mode === 'smooth' && Number.isFinite(shift.biasM) ? Number(shift.biasM) : 0;
  // The painted area decides how wide the act is; the circle tool's radius still
  // decides it for a record that has no footprint.
  const r = paint ? Math.max(1, paint.reach) : Math.max(1, shift.radiusTiles);
  const bowlX = paint ? paint.cx : shift.x;
  const bowlY = paint ? paint.cy : shift.y;
  // A levelling and a smoothing move matter only inside the stroke: there is no
  // second end to carry it to, and the shoulders of the footprint are where it
  // comes to rest. A fill brings its matter from a pit, like a bank does.
  const carries = mode === 'dig' || mode === 'raise' || mode === 'fill';
  const depositR = carries ? Math.max(r * 0.9, shift.spreadTiles) : 0;
  // Where the material runs: the lowest ground it can reach on the planet's own
  // field — never on ground a previous act moved, so two slides cannot steer a
  // third and a replay cannot depend on the order of the hand's acts.
  //
  // A fill's pit is dug **outside** the ground it fills: a spoil pit in the
  // middle of the hollow you are filling would take back with one hand what the
  // other has just laid down, and the fill would never reach its plane.
  // The pit's **bell** must clear the painted ground, not only its centre: at
  // `r + depositR` the nearest painted tile is exactly at the bell's rim, where
  // the profile is zero, so no tile the act is filling can be dug by the pit
  // that feeds it.
  const reach = mode === 'fill'
    ? r + depositR + 1
    : r + depositR * DEPOSIT_DISTANCE_FRACTION;
  const here = heightAt(seed, bowlX, bowlY);
  let bestAngle = 0;
  let bestHeight = here;
  if (carries) {
    for (let i = 0; i < RUN_DIRECTIONS; i++) {
      const angle = (i / RUN_DIRECTIONS) * Math.PI * 2;
      const h = heightAt(seed, bowlX + Math.cos(angle) * reach, bowlY + Math.sin(angle) * reach);
      if (h < bestHeight) {
        bestHeight = h;
        bestAngle = angle;
      }
    }
  }
  const runs = bestHeight <= here - RUN_MIN_DROP_M;
  // Where matter merely falls, it stays where it fell when there is nowhere
  // lower to go (a subsidence bowl). A fill is not fallen matter but **borrowed**
  // matter: the hand digs the pit it needs, so the pit is always a pit and never
  // the hollow it is filling — even where every direction out of the hollow is
  // higher ground.
  const distance = mode === 'fill' ? reach : runs ? reach : 0;
  const depositX = bowlX + Math.cos(bestAngle) * distance;
  const depositY = bowlY + Math.sin(bestAngle) * distance;

  const bowlSum = paint ? paint.sum : bellSum(bowlX, bowlY, r);
  const depositSum = carries ? bellSum(depositX, depositY, depositR) : 0;
  const tileArea = WORLD.TILE_METRES * WORLD.TILE_METRES;
  // The volume is what the *painted* ground gives or takes, at the depth the
  // hand chose; the other end receives exactly that volume, spread over its own
  // footprint. One number, two ends: matter is never created.
  const lifted = reading ? Math.max(0, Number(shift.volumeM3) || 0) : drop * bowlSum * tileArea;
  const volumeM3 = lifted;
  const otherM = depositSum > 1e-9 ? (drop * bowlSum) / depositSum : 0;
  const bowlDepthM = reading ? 0 : mode === 'raise' ? otherM : drop;
  const depositM = reading ? 0 : mode === 'raise' ? drop : otherM;
  // The pit a fill cut is the volume it lifted, over its own bell: matter comes
  // from somewhere, and the somewhere goes down by exactly what went up.
  const pitM = mode === 'fill' && depositSum > 1e-9 ? lifted / (depositSum * tileArea) : 0;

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
    planeM,
    strength,
    pitM,
    biasM,
  };
  // The bowl's depth is the hand's depth when the bowl is the painted ground,
  // and the one the volume gives it when the painted ground is what receives.
  return rememberShape(seed, shift, shape);
}

/**
 * What one act does at one tile, against the ground as it stands before it.
 *
 * Two ends and two shapes for the modes that carry matter (the ground the hand
 * painted, and the bell-shaped ground the matter crosses to: a heap for `dig`, a
 * borrow pit for `raise`, a hole for the spoil of a `fill`). A record older than
 * the brush has no painted ground: its bowl is the circle it always was. The
 * three reading modes answer the only question they ask — *how far is this tile
 * from the plane now* — and move it that far, or that far times the strength.
 */
function deltaOfShift(
  shape: GroundShape,
  standing: number,
  neighbourMean: number,
  x: number,
  y: number,
): number {
  const paintWeight = shape.paint ? paintedWeightAt(shape.paint, x, y) : 0;
  if (shape.mode === 'level') {
    if (paintWeight <= 0 || shape.planeM == null) return 0;
    return (shape.planeM - standing) * paintWeight;
  }
  if (shape.mode === 'smooth') {
    // A rake, not a plane: every painted tile steps `strength` of the way toward
    // the average of its four neighbours **on the planet's own ground**, so a
    // slope is left a slope (a plane is its own average) and only roughness
    // goes. The tile's own height is the ground as it stands, which is what
    // makes two rakes converge on the planet's shape instead of overshooting
    // past it.
    if (paintWeight <= 0) return 0;
    return shape.strength * (neighbourMean - standing - shape.biasM) * paintWeight;
  }
  if (shape.mode === 'fill') {
    const lift = paintWeight > 0 && shape.planeM != null
      ? Math.max(0, shape.planeM - standing) * paintWeight
      : 0;
    const pit = shape.pitM > 0
      ? -shape.pitM * bell(Math.hypot(x - shape.depositX, y - shape.depositY), shape.depositR)
      : 0;
    return lift + pit;
  }
  const bellWeight = bell(Math.hypot(x - shape.depositX, y - shape.depositY), shape.depositR);
  const circleWeight = bell(Math.hypot(x - shape.bowlX, y - shape.bowlY), shape.bowlR);
  const bowlWeight = shape.paint ? (shape.mode === 'raise' ? bellWeight : paintWeight) : circleWeight;
  const depositWeight = shape.paint ? (shape.mode === 'raise' ? paintWeight : bellWeight) : bellWeight;
  return shape.depositM * depositWeight - shape.bowlDepthM * bowlWeight;
}

/**
 * The height the moved ground adds at one tile, in metres. Pure: the acts are
 * read in the order they were made, because three of the five modes ask how high
 * the ground is **now** — a terrace follows the ground it was cut into, and a
 * later hole does not raise the plane of an earlier levelling. A `dig` and a
 * `raise` do not read the standing ground at all (their geometry is the planet's
 * own), so the order of those two can never matter, as it never did.
 */
export function groundDeltaAt(
  shifts: readonly GroundShift[] | undefined,
  seed: number,
  x: number,
  y: number,
): number {
  return groundAt(shifts, seed, x, y).delta;
}

/**
 * How high the moved ground stands and **which act moved it there**, in one walk.
 *
 * The two answers cost one loop, not two, and that is not a micro-optimisation:
 * a world that has moved ground generates its tiles through this path, and a
 * second loop per tile made a chunk of twenty acts cost **975 ms against 24 ms**
 * for an untouched one (measured, session 79). The loop is over the acts that
 * can reach the tile and not over every act of the world (session 126: 20 000
 * tile reads cost 40 ms with no act and 1 697 ms with 200, before the index).
 * The act is returned rather than
 * its material because `material.ts` reads this module and naming is its job —
 * the earth a record carries is stated once, where the physics that decides it
 * lives, and an import that would close a cycle is not made to avoid a table.
 *
 * "Which act" is the newest record whose own contribution at this tile is not
 * zero: the earth a later act laid lies on top of the earth an earlier one did,
 * which is the order the hand acted in. A record whose bounding box holds the
 * tile and whose shape does not — the corner of a bowl — moved nothing here and
 * names nothing.
 */
export function groundAt(
  shifts: readonly GroundShift[] | undefined,
  seed: number,
  x: number,
  y: number,
): { delta: number; shift: GroundShift | null } {
  if (!shifts || shifts.length === 0) return { delta: 0, shift: null };
  // The acts that can reach this tile, asked by the box they occupy instead of
  // walking the whole list (see `actIndexOf`). A tile no act can touch costs the
  // lookup and nothing else, which is what makes a long-lived world affordable.
  const index = actIndexOf(shifts, seed);
  const candidates = index.buckets.get(
    `${Math.floor(x / INDEX_BUCKET_TILES)},${Math.floor(y / INDEX_BUCKET_TILES)}`,
  );
  if (!candidates) return { delta: 0, shift: null };
  const planet = heightAt(seed, x, y);
  // A smoothing is the only mode that reads a neighbour, and it reads the
  // planet's: four heights, computed once for the whole loop (never inside it),
  // so the cost of a tile is the same whatever the hand has done.
  let neighbourMean = planet;
  if (index.hasSmooth) {
    neighbourMean = (heightAt(seed, x - 1, y) + heightAt(seed, x + 1, y)
      + heightAt(seed, x, y - 1) + heightAt(seed, x, y + 1)) / 4;
  }
  let delta = 0;
  let shift: GroundShift | null = null;
  for (const i of candidates) {
    const s = shifts[i];
    const shape = groundShapeOf(seed, s);
    if (x < shape.minX || x > shape.maxX || y < shape.minY || y > shape.maxY) continue;
    // A rupture offsets the ground across its line and nowhere else: the side
    // that goes down and the side that comes up carry the same volume in
    // opposite signs, so nothing here is taken from or laid on another place.
    if (shape.fault) {
      const own = faultDeltaAt(shape.fault, x, y);
      delta += own;
      if (own !== 0) shift = s;
      continue;
    }
    // A vent adds the cone, takes back the summit and lays the apron, all as a
    // function of the point alone: nothing here reads the standing ground.
    if (shape.vent) {
      const own = ventDeltaAt(shape.vent, x, y);
      delta += own;
      if (own !== 0) shift = s;
      continue;
    }
    // A cut lowers the tiles its ledger names by the depth each lost and moves
    // no other tile: the ground a heap was dug from is that much lower, to the
    // metre, and nothing rises anywhere to compensate — the matter stands in the
    // heap, which the elevation field does not carry and the drawn world does.
    if (shape.cut) {
      const own = -cutDepthAt(shape.cut, x, y);
      delta += own;
      if (own !== 0) shift = s;
      continue;
    }
    const own = deltaOfShift(shape, planet + delta, neighbourMean, x, y);
    delta += own;
    if (own !== 0) shift = s;
  }
  return { delta, shift };
}

/**
 * How much matter one act would move, in metres cubed, on the ground as it
 * stands.
 *
 * It is what the world spends from the hand's daily budget and what the map
 * promises before the act, so it is measured by the **same rule on both sides**:
 * every painted tile is asked how far it is from the plane and the answers are
 * added up. A `dig` and a `raise` already know their volume from their shape;
 * the three reading modes cannot — how much there is to cut or fill is a
 * property of this moment — so this measures it, on at most
 * `PLAYER.BRUSH_VOLUME_SAMPLES` tiles, which is a resolution of the *report*
 * and never a limit on the act.
 */
export function groundBiasOf(
  seed: number,
  shifts: readonly GroundShift[] | undefined,
  cells: readonly number[],
): number {
  const field = paintedFieldOf(cells);
  if (!field) return 0;
  const stride = Math.max(1, Math.ceil(Math.sqrt((field.w * field.h) / PLAYER.BRUSH_VOLUME_SAMPLES)));
  let sum = 0;
  let total = 0;
  for (let y = 0; y < field.h; y += stride) {
    for (let x = 0; x < field.w; x += stride) {
      const w = field.wts[y * field.w + x];
      if (w <= 0) continue;
      const tx = field.x0 + x;
      const ty = field.y0 + y;
      const standing = heightWith(seed, tx, ty, shifts);
      const nb = (heightAt(seed, tx - 1, ty) + heightAt(seed, tx + 1, ty)
        + heightAt(seed, tx, ty - 1) + heightAt(seed, tx, ty + 1)) / 4;
      sum += w * (nb - standing);
      total += w;
    }
  }
  return total > 0 ? sum / total : 0;
}

/**
 * The volume one act would move, on the ground as it stands.
 */
export function shiftVolumeM3(
  seed: number,
  shifts: readonly GroundShift[] | undefined,
  shift: GroundShift,
): number {
  const shape = groundShapeOf(seed, shift);
  if (shift.mode !== 'level' && shift.mode !== 'fill' && shift.mode !== 'smooth') return shape.volumeM3;
  const paint = shape.paint;
  if (!paint) return 0;
  const tileArea = WORLD.TILE_METRES * WORLD.TILE_METRES;
  const stride = Math.max(1, Math.ceil(Math.sqrt((paint.w * paint.h) / PLAYER.BRUSH_VOLUME_SAMPLES)));
  let sum = 0;
  let seen = 0;
  for (let y = 0; y < paint.h; y += stride) {
    for (let x = 0; x < paint.w; x += stride) {
      const w = paint.wts[y * paint.w + x];
      if (w <= 0) continue;
      const tx = paint.x0 + x;
      const ty = paint.y0 + y;
      // The ground before this act: the planet plus everything earlier.
      const standing = heightWith(seed, tx, ty, shifts);
      const plane = shape.planeM;
      if (shape.mode === 'smooth') {
        const nb = (heightAt(seed, tx - 1, ty) + heightAt(seed, tx + 1, ty)
          + heightAt(seed, tx, ty - 1) + heightAt(seed, tx, ty + 1)) / 4;
        sum += Math.abs(shape.strength * (nb - standing) * w) / 2;
      } else if (plane == null) {
        continue;
      } else if (shape.mode === 'fill') {
        sum += Math.max(0, plane - standing) * w;
      } else {
        sum += Math.abs(plane - standing) * w / 2;
      }
      seen++;
    }
  }
  if (seen === 0) return 0;
  return sum * stride * stride * tileArea;
}

/**
 * Whether a tile is part of an act — the ground it took or the ground it laid —
 * so the map can offer *put this ground back* over the whole of it and not only
 * over the point where the hand began.
 */
export function shiftCoversAt(seed: number, shift: GroundShift, x: number, y: number): boolean {
  // A rupture covers its belt: the ground it took and the ground it broke, in
  // both directions along the line and nowhere off it.
  const field = faultFieldOf(shift);
  if (field) return faultCoversAt(field, x, y);
  const vent = ventFieldOf(shift);
  if (vent) return ventCoversAt(vent, x, y);
  const cut = cutFieldOf(shift.cut);
  // A cut covers exactly the tiles its ledger names: the map offers *put this
  // ground back* — and the player layer refuses it — over the dug cells alone,
  // never over the heap, which is a different thing in a different place.
  if (cut) return cutDepthAt(cut, x, y) > 0;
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
  // Asked of the acts that can reach this tile and not of every act of the
  // world: a pool changed the water and left the ground alone, and the index
  // already leaves it out (see `actIndexOf`).
  const candidates = actIndexOf(shifts, seed).buckets.get(
    `${Math.floor(x / INDEX_BUCKET_TILES)},${Math.floor(y / INDEX_BUCKET_TILES)}`,
  );
  if (!candidates) return false;
  for (const i of candidates) {
    const shape = groundShapeOf(seed, shifts[i]);
    if (x >= shape.minX && x <= shape.maxX && y >= shape.minY && y <= shape.maxY) return true;
  }
  return false;
}

/** What the hand did to the water over a tile, if it did anything at all. */
export interface PoolAt {
  verb: 'pour' | 'drain';
  /** The level the water stands at, metres. */
  surfaceM: number;
}

/**
 * The pools over the tiles they were painted on, as one lookup.
 *
 * The water of a world is read per tile by everything that draws, drinks,
 * walks or floats, so it cannot be a scan of every record per tile. The records
 * are never mutated (the world replaces the list when the hand acts), which
 * makes the array itself the identity of a set of pools: the index is built
 * once per list and thrown away with it. A later record wins over an earlier
 * one on the same ground, because that is the order the hand acted in.
 */
const POOL_INDEX = new WeakMap<readonly GroundShift[], Map<number, PoolAt>>();
const POOL_OFFSET = 1_000_000;
const POOL_STRIDE = 4_194_304;

function poolKey(x: number, y: number): number {
  return (y + POOL_OFFSET) * POOL_STRIDE + (x + POOL_OFFSET);
}

export function poolAt(shifts: readonly GroundShift[] | undefined, x: number, y: number): PoolAt | null {
  if (!shifts || shifts.length === 0) return null;
  let index = POOL_INDEX.get(shifts);
  if (!index) {
    index = new Map<number, PoolAt>();
    for (const s of shifts) {
      if (!s.pool || !s.cells || s.cells.length < 2) continue;
      const at: PoolAt = { verb: s.pool.verb, surfaceM: s.pool.surfaceM };
      for (let i = 0; i + 1 < s.cells.length; i += 2) index.set(poolKey(s.cells[i], s.cells[i + 1]), at);
    }
    POOL_INDEX.set(shifts, index);
  }
  if (index.size === 0) return null;
  return index.get(poolKey(x, y)) ?? null;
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
): TerrainSample & { shift?: GroundShift | null } {
  if (!groundMovesAt(shifts, seed, x, y)) return t;
  // One walk for the height and for the act that made it: the material of this
  // tile is read from `shift` by `material.ts` without a second loop (session 79
  // measured 975 ms against 24 ms per chunk when it was asked twice).
  const { delta, shift } = groundAt(shifts, seed, x, y);
  const height = t.height + delta;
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
    // The act whose own ground this tile is: `material.ts` names its earth, so a
    // tile knows what it is made of without asking the world's history again.
    shift,
  };
}

/**
 * The signature of a ground list, filed against the list itself: see the body
 * of `groundSignature` for why it may be, and `poolAt` for the rule that makes
 * it safe (a list is replaced, never mutated).
 */
const SIGNATURES = new WeakMap<readonly GroundShift[], { sig: string; length: number }>();

/**
 * A short, deterministic signature of the moved ground, for the caches that are
 * keyed by "the ground this world has". Two different sets of records never
 * share a signature (it is a hash of the geometry), and an untouched world has
 * the empty signature — so the caches of a world nobody touched are the ones
 * they always were.
 */
export function groundSignature(shifts: readonly GroundShift[] | undefined): string {
  if (!shifts || shifts.length === 0) return '';
  // The signature is asked on **every tile** (the hydrology block cache is keyed
  // by it), and it folds every act and every ledger cell: folding it again per
  // tile made a world with a hundred heaps read its whole history for each
  // question. It is a pure function of the list, and the list is replaced, never
  // mutated (see `poolAt`), so the answer is filed against the list itself. The
  // length is kept beside it: a list that grew in place is not the list that was
  // folded, and it is folded again.
  const filed = SIGNATURES.get(shifts);
  if (filed && filed.length === shifts.length) return filed.sig;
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
    const modeIndex = s.mode ? GROUND_MODES.indexOf(s.mode) : 0;
    fold(modeIndex + 1);
    // The earth the act laid is part of the shape of the world: two acts of the
    // same geometry on the same ground, one carrying sand and one clay, leave
    // two different grounds and every cache keyed by this signature must see it.
    // The name is folded as it is, so this module needs no table of materials.
    if (s.material) for (let i = 0; i < s.material.length; i++) fold(s.material.charCodeAt(i) + 1);
    // A levelling, a filling and a smoothing are what they worked to and how
    // hard: two acts on the same stroke that used a different plane leave
    // different ground, and every cache keyed by this signature must see that.
    for (const v of [s.planeM ?? 0, s.strength ?? 0, s.biasM ?? 0, s.volumeM3 ?? 0]) {
      const n = Math.round(v * 1_000);
      fold(n);
      fold(n >> 8);
      fold(n >> 16);
      fold(n >> 24);
    }
    // A pool changes no height and does change what the world holds, so the
    // caches keyed by "the ground this world has" hear about it here: the level
    // the water stands at is what the drawn water and the wet ground are made
    // of, and a pour that did not move this signature would be a lake nobody saw.
    if (s.pool) {
      for (const v of [s.pool.surfaceM, s.pool.heldM3, s.pool.spilledM3, s.pool.removedM3, s.pool.verb === 'drain' ? 1 : 0]) {
        const n = Math.round(v * 1_000);
        fold(n);
        fold(n >> 8);
        fold(n >> 16);
        fold(n >> 24);
      }
      const cells = s.cells ?? [];
      fold(cells.length & 0xff);
      for (let i = 0; i < cells.length; i += 2) {
        fold(cells[i] & 0xff);
        fold(cells[i] >> 8);
        fold(cells[i + 1] & 0xff);
        fold(cells[i + 1] >> 8);
      }
    }
    // A rupture's line is part of the shape of the world too: two faults with
    // the same middle and the same throw but different strikes are different
    // grounds for every cache keyed by this signature.
    if (s.fault) {
      for (const v of [s.fault.dxTiles, s.fault.dyTiles, s.fault.widthTiles, s.fault.fadeTiles]) {
        const n = Math.round(v * 100);
        fold(n);
        fold(n >> 8);
        fold(n >> 16);
        fold(n >> 24);
      }
    }
    // A painted footprint is part of the shape of the world: two strokes that
    // took different ground are two different grounds for every cache that is
    // keyed by this signature.
    // An eruption's cone, hollow and apron are part of the shape of the world.
    if (s.vent) {
      for (const v of [
        s.vent.coneM, s.vent.coneTiles, s.vent.craterM, s.vent.craterTiles,
        s.vent.flowM, s.vent.flowTiles, s.vent.flowDX, s.vent.flowDY, s.vent.liftedM3,
      ]) {
        const n = Math.round(v * 100);
        fold(n);
        fold(n >> 8);
        fold(n >> 16);
        fold(n >> 24);
      }
    }
    // A cut is part of the shape of the world through the ledger it carries: the
    // tiles that went down and how far. Two heaps of the same ground taken to
    // different depths leave different grounds, and every cache keyed by this
    // signature must see it.
    if (s.cut) {
      const cells = s.cut.cells;
      const depths = s.cut.depths;
      fold(cells.length & 0xff);
      fold((cells.length >> 8) & 0xff);
      for (let i = 0; i < cells.length; i += 2) {
        const x = Math.round(cells[i]);
        const y = Math.round(cells[i + 1]);
        fold(x & 0xff); fold((x >> 8) & 0xff);
        fold(y & 0xff); fold((y >> 8) & 0xff);
      }
      for (let i = 0; i < depths.length; i++) {
        const n = Math.round((Number(depths[i]) || 0) * 1_000);
        fold(n & 0xff); fold((n >> 8) & 0xff); fold((n >> 16) & 0xff); fold((n >> 24) & 0xff);
      }
    }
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
  const sig = (h >>> 0).toString(36);
  SIGNATURES.set(shifts, { sig, length: shifts.length });
  return sig;
}
