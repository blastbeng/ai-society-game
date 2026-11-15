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
export interface GroundShift {
  id: string;
  /** Centre of the ground that goes down, in tiles. */
  x: number;
  y: number;
  /** Tiles from the centre to the rim of the bowl. */
  radiusTiles: number;
  /** Metres the centre of the bowl drops. Positive removes ground. */
  dropM: number;
  /** Tiles the removed material is laid over, downhill. */
  spreadTiles: number;
  /** Simulated minute of the act. */
  tick: number;
  /** Who moved it — provenance. The world never reads it. */
  by: string;
}

/** The geometry of one shift, derived once from the record and the seed. */
export interface GroundShape {
  bowlX: number;
  bowlY: number;
  bowlR: number;
  depositX: number;
  depositY: number;
  depositR: number;
  /** Metres the bowl's centre drops. */
  dropM: number;
  /** Metres the deposit's centre rises, so the volume is conserved. */
  depositM: number;
  /** Metres cubed that left the bowl (and lie in the deposit). */
  volumeM3: number;
  /** The lattice box within which this shift changes something, halo included. */
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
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
 * Caches of a pure function (the shape of a record on a seed). Evicting one
 * costs a recomputation and can never change the world: this is a cache, not a
 * limit on what the world may contain.
 */
const SHAPES = new Map<string, GroundShape>();
const SHAPE_CACHE_MAX = 4_096;

function shapeKey(seed: number, s: GroundShift): string {
  return `${seed}:${s.x}:${s.y}:${s.radiusTiles}:${s.dropM}:${s.spreadTiles}`;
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

  const r = Math.max(1, shift.radiusTiles);
  const drop = Math.max(0, shift.dropM);
  const depositR = Math.max(r * 0.9, shift.spreadTiles);
  // Where the material runs: the lowest ground it can reach on the planet's own
  // field — never on ground a previous act moved, so two slides cannot steer a
  // third and a replay cannot depend on the order of the hand's acts.
  const reach = r + depositR * DEPOSIT_DISTANCE_FRACTION;
  const here = heightAt(seed, shift.x, shift.y);
  let bestAngle = 0;
  let bestHeight = here;
  for (let i = 0; i < RUN_DIRECTIONS; i++) {
    const angle = (i / RUN_DIRECTIONS) * Math.PI * 2;
    const h = heightAt(seed, shift.x + Math.cos(angle) * reach, shift.y + Math.sin(angle) * reach);
    if (h < bestHeight) {
      bestHeight = h;
      bestAngle = angle;
    }
  }
  const runs = bestHeight <= here - RUN_MIN_DROP_M;
  const distance = runs ? reach : 0;
  const depositX = shift.x + Math.cos(bestAngle) * distance;
  const depositY = shift.y + Math.sin(bestAngle) * distance;

  const bowlSum = latticeSum(shift.x, shift.y, r);
  const depositSum = latticeSum(depositX, depositY, depositR);
  const tileArea = WORLD.TILE_METRES * WORLD.TILE_METRES;
  const volumeM3 = drop * bowlSum * tileArea;
  const depositM = depositSum > 1e-9 ? (drop * bowlSum) / depositSum : 0;

  const shape: GroundShape = {
    bowlX: shift.x,
    bowlY: shift.y,
    bowlR: r,
    depositX,
    depositY,
    depositR,
    dropM: drop,
    depositM,
    volumeM3,
    minX: Math.min(shift.x - r, depositX - depositR) - GRADIENT_HALO_TILES,
    maxX: Math.max(shift.x + r, depositX + depositR) + GRADIENT_HALO_TILES,
    minY: Math.min(shift.y - r, depositY - depositR) - GRADIENT_HALO_TILES,
    maxY: Math.max(shift.y + r, depositY + depositR) + GRADIENT_HALO_TILES,
  };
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
    delta -= shape.dropM * profile(Math.hypot(x - shape.bowlX, y - shape.bowlY), shape.bowlR);
    delta += shape.depositM * profile(Math.hypot(x - shape.depositX, y - shape.depositY), shape.depositR);
  }
  return delta;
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
    // Distinct ids, distinct records: two acts of the same shape on the same
    // ground are still two acts, and a take-back returns to the earlier set.
    for (let i = 0; i < s.id.length; i++) fold(s.id.charCodeAt(i));
  }
  return (h >>> 0).toString(36);
}
