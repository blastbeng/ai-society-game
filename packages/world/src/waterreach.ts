import { BODY } from './params';
import { canStep, tileAt, type Tile } from './chunk';
import type { GroundShift } from './ground';

export type WaterKind = 'sea' | 'lake' | 'river';

/**
 * Which water a body can actually walk to.
 *
 * The nearest water is not the same answer as reachable water. The terrain is
 * terraced, so a lake can lie twenty tiles away behind a wall of ground the
 * body cannot climb: it sees the water, walks at it and dies of thirst against
 * the slope. The answer is a flood over the ground a body can cross — but a
 * flood per body per thirst is a search the band cannot afford.
 *
 * So the flood is made once, over a disc of ground around the band, and every
 * body in it reads the same labels: the length of the shortest walk to a place
 * where water can be drunk, and which water that is. A body walking to water
 * descends the field, four lookups a step, no search at all. The disc follows
 * the band: if a body leaves it, it is re-flooded around the body.
 *
 * A disc and not a grid cell: a block boundary would cut the walk that leaves
 * one cell and comes back into it, and the body would be told there is no water
 * in a land where a river runs. The flood is a pure function of the seed, so an
 * eviction or a re-centring costs a recomputation and can never change the
 * world (see the cap audit).
 *
 * **The discs are kept, up to `WATER_COVER_DISCS` of them** (session 174). One
 * disc shared by every body was enough while the band stood on one place; the
 * ten-minute day holds two places far apart, and a body standing past the rim
 * of the disc held had every decision re-flood 9 409 tiles around itself. On
 * seed 1234 the band's twentieth day had 3 465 floods, 83 s of the 91 s it
 * ran. A disc is a pure function of seed, ground, centre and radius, so the
 * flood of a place is kept and read again by whoever asks about it; a place
 * that has never been flooded is flooded once.
 */
interface Disc {
  x0: number;
  y0: number;
  radius: number;
  size: number;
  dist: Int16Array<ArrayBuffer>;
  kind: Uint8Array<ArrayBuffer>;
  parent: Uint8Array<ArrayBuffer>;
}

export class WaterReach {
  private x0 = 0;
  private y0 = 0;
  private radius = 0;
  private size = 0;
  private dist = new Int16Array(0);
  private kind = new Uint8Array(0);
  /** The direction each tile was reached from: the walk back to the bank. */
  private parent = new Uint8Array(0);
  /** Discs already flooded, oldest first: a cache of a pure function, never state. */
  private discs: Disc[] = [];
  /** Floods actually computed (not read from `discs`). Read by the audits and the tests. */
  private computed = 0;

  constructor(
    readonly seed: number,
    private readonly shifts?: readonly GroundShift[],
    private readonly readTile?: (x: number, y: number) => Tile,
  ) {}

  /** How many floods were computed and not read from a disc already held. */
  get floods(): number {
    return this.computed;
  }

  /** The ground the flood walks: the world's own tile cache when a caller hands
   *  one in (the moved ground included — `BodyWorld` rebuilds the reach on a
   *  shift), the planet's own field otherwise. */
  private tile(x: number, y: number): Tile {
    return this.readTile ? this.readTile(x, y) : tileAt(this.seed, x, y, this.shifts);
  }

  private activate(disc: Disc): void {
    this.x0 = disc.x0;
    this.y0 = disc.y0;
    this.radius = disc.radius;
    this.size = disc.size;
    this.dist = disc.dist;
    this.kind = disc.kind;
    this.parent = disc.parent;
  }

  /**
   * Flood the ground within `radius` tiles of a point, unless a flood that
   * already covers the point is held. Returns the radius actually covered.
   */
  cover(x: number, y: number, radius: number = this.radius || BODY.WATER_COVER_RADIUS_TILES): number {
    const cx = Math.round(x);
    const cy = Math.round(y);
    if (this.radius > 0 && Math.abs(cx - this.x0) + Math.abs(cy - this.y0) <= this.radius) return this.radius;
    this.flood(cx, cy, radius);
    return this.radius;
  }

  /** The radius of the field held right now, tiles. Read by the audits and the
   *  tests; the walker only ever asks `distance`. */
  get radiusTiles(): number {
    return this.radius;
  }

  /**
   * A disc already flooded around a place near this one, if it labels it: the
   * same answer a re-centring flood would give (a label near the centre of the
   * flood is final, see `distance`), without the flood.
   */
  private nearDisc(x: number, y: number): Disc | null {
    for (const disc of this.discs) {
      if (Math.abs(x - disc.x0) + Math.abs(y - disc.y0) > disc.radius / 3) continue;
      const i = x - disc.x0 + disc.radius;
      const j = y - disc.y0 + disc.radius;
      if (i < 0 || j < 0 || i >= disc.size || j >= disc.size) continue;
      if (disc.dist[j * disc.size + i] < 0) continue;
      return disc;
    }
    return null;
  }

  private flood(cx: number, cy: number, radius: number): void {
    const known = this.discs.find((disc) => disc.x0 === cx && disc.y0 === cy && disc.radius === radius);
    if (known) {
      this.activate(known);
      return;
    }
    const size = radius * 2 + 1;
    const dist = new Int16Array(size * size).fill(-1);
    const kind = new Uint8Array(size * size);
    const parent = new Uint8Array(size * size).fill(255);
    const tiles: Array<Tile | null> = new Array(size * size).fill(null);
    const at = (i: number, j: number): Tile => {
      const idx = j * size + i;
      const hit = tiles[idx];
      if (hit) return hit;
      const tile = this.tile(cx - radius + i, cy - radius + j);
      tiles[idx] = tile;
      return tile;
    };

    const queue = new Int32Array(size * size);
    let tail = 0;
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const code = drinkHere(at, i, j, at(i, j), radius);
        if (!code) continue;
        dist[j * size + i] = 0;
        kind[j * size + i] = code;
        queue[tail++] = j * size + i;
      }
    }

    let head = 0;
    while (head < tail) {
      const idx = queue[head++];
      const i = idx % size;
      const j = (idx - i) / size;
      const here = at(i, j);
      const d = dist[idx];
      for (let dir = 0; dir < NEIGHBOURS.length; dir++) {
        const [dx, dy] = NEIGHBOURS[dir];
        const ni = i + dx;
        const nj = j + dy;
        if (ni < 0 || nj < 0 || ni >= size || nj >= size) continue;
        const nIdx = nj * size + ni;
        if (dist[nIdx] >= 0) continue;
        const next = at(ni, nj);
        // The rule of a step is the rule of the walking: dry ground, or water a
        // body can stand in, and no cliff face between the two tiles. A
        // diagonal step is a step like any other — the ground is continuous and
        // the grid is only how it is sampled, so a body on the fall line of a
        // slope must be able to walk it. Refusing the diagonal between two steep
        // tiles is what once told a band standing on a 45° hillside that no
        // water was reachable, and it died of thirst beside a river it could see.
        if (!canStep(here, next)) continue;
        dist[nIdx] = d + 1;
        kind[nIdx] = kind[idx];
        parent[nIdx] = dir;
        queue[tail++] = nIdx;
      }
    }

    this.computed += 1;
    const disc: Disc = { x0: cx, y0: cy, radius, size, dist, kind, parent };
    this.discs.push(disc);
    if (this.discs.length > BODY.WATER_COVER_DISCS) this.discs.shift();
    this.activate(disc);
  }

  private read(x: number, y: number): number {
    const i = Math.round(x) - this.x0 + this.radius;
    const j = Math.round(y) - this.y0 + this.radius;
    if (i < 0 || j < 0 || i >= this.size || j >= this.size) return -1;
    return this.dist[j * this.size + i];
  }

  /**
   * Walk distance to the nearest bank, or -1 when no bank can be walked to.
   *
   * Two things can make the first answer a lie, and both are repaired here:
   *
   * 1. **The place is near the edge of the disc.** A walk that leaves the disc
   *    and comes back is cut, so "no bank" is only believed when the flood is
   *    centred on the place. Near the centre the answer is final.
   * 2. **The bank is beyond the horizon.** The radius is the flood's own budget
   *    (`WATER_COVER_RADIUS_TILES`), not a property of the ground: a body twenty
   *    steps past it was told there was no water while a river ran one bend
   *    away. When the centred flood still has no label the disc is re-made once
   *    at `WATER_COVER_GROW_TILES`, and the answer is read again.
   *
   * Only after both is a body told it stands in a place with no water, and only
   * then does the reflex layer fall back on what the eye can see.
   *
   * `grow = false` is for a caller that asked about a disc of its own (the spawn
   * search floods the whole home range of a band and needs the walk *inside*
   * it): growing the disc there answers a question nobody asked and, measured,
   * doubled the cost of choosing a spawn.
   */
  distance(x: number, y: number, grow = true): number {
    this.cover(x, y);
    // A label read inside the disc is final and costs nothing: this is the call
    // every thirsty body makes on every step, and a flood here would be a flood
    // per step.
    const d0 = this.read(x, y);
    if (d0 >= 0) return d0;
    const cx = Math.round(x);
    const cy = Math.round(y);
    // No label from the disc held. A disc already flooded around a place near
    // this one answers with a final label — the same answer a re-centring
    // flood would give, without the flood.
    const near = this.nearDisc(cx, cy);
    if (near) {
      this.activate(near);
      return this.read(x, y);
    }
    // No label. Either the flood was cut at the rim (the walk leaves the disc
    // and comes back), or the bank is beyond the horizon. Re-centre first.
    let d = d0;
    if (Math.abs(cx - this.x0) + Math.abs(cy - this.y0) > this.radius / 3) {
      this.flood(cx, cy, this.radius);
      d = this.read(x, y);
      if (d >= 0) return d;
    }
    // The horizon was the answer, not the ground: grow once and ask again.
    if (grow && this.radius < BODY.WATER_COVER_GROW_TILES) {
      this.flood(cx, cy, BODY.WATER_COVER_GROW_TILES);
      return this.read(x, y);
    }
    return d;
  }

  /** Which water the shortest walk from here ends at, if any. */
  waterKind(x: number, y: number): WaterKind | null {
    this.distance(x, y);
    const i = Math.round(x) - this.x0 + this.radius;
    const j = Math.round(y) - this.y0 + this.radius;
    if (i < 0 || j < 0 || i >= this.size || j >= this.size) return null;
    if (this.dist[j * this.size + i] < 0) return null;
    return CODE_KIND[this.kind[j * this.size + i]] ?? null;
  }

  /**
   * The next tile of the walk to water: the neighbour the flood reached in one
   * fewer step. Following the field cannot walk in a circle, because every step
   * strictly lowers the number of steps left. Following a *path* can, and did:
   * a body that lost its way round a terrace spent the next fifty simulated
   * days sliding back and forth along the face until it died of thirst, in
   * production, with a river eight tiles away.
   */
  stepTowards(x: number, y: number): { x: number; y: number } | null {
    const x0 = Math.round(x);
    const y0 = Math.round(y);
    if (this.distance(x0, y0) <= 0) return null;
    const i = x0 - this.x0 + this.radius;
    const j = y0 - this.y0 + this.radius;
    if (i < 0 || j < 0 || i >= this.size || j >= this.size) return null;
    const own = this.dist[j * this.size + i];
    if (own <= 0) return null;
    // The feet are on the ground the world stands on: the same records the
    // flood walked, never the planet's own field. Reading the planet here is
    // not a detail — with a bowl or a deposit in force the two heights differ,
    // `canStep` refuses the step the field just offered, and a thirsty body is
    // left standing against a slope with a bank it can reach (measured: 12 of
    // 219 labelled places on a 30 m bowl, and 5 of 40 sampled bodies stranded
    // a few steps from water — `scripts/measure-water-shift.ts`).
    const here = this.tile(x0, y0);
    let best: { x: number; y: number; d: number } | null = null;
    for (const [dx, dy] of NEIGHBOURS) {
      const ni = i + dx;
      const nj = j + dy;
      if (ni < 0 || nj < 0 || ni >= this.size || nj >= this.size) continue;
      const d = this.dist[nj * this.size + ni];
      if (d < 0 || d >= own) continue;
      // A step the legs can take, or it is not a step: the same rule as the
      // walking, read from the same place.
      if (!canStep(here, this.tile(x0 + dx, y0 + dy))) continue;
      if (!best || d < best.d) best = { x: x0 + dx, y: y0 + dy, d };
    }
    return best ? { x: best.x, y: best.y } : null;
  }

  /**
   * The walk to the nearest bank, a tile at a time, following the edges the
   * flood actually crossed — not the gradient of the field, which can point
   * down a cliff the flood went around. One step when the body already stands
   * where it can drink. Null when this place has no reachable water at all.
   */
  path(fromX: number, fromY: number, maxSteps = BODY.WATER_PATH_STEPS): Array<{ x: number; y: number }> | null {
    const x0 = Math.round(fromX);
    const y0 = Math.round(fromY);
    if (this.distance(x0, y0) < 0) return null;
    const path: Array<{ x: number; y: number }> = [];
    let x = x0;
    let y = y0;
    while (path.length < maxSteps) {
      const i = x - this.x0 + this.radius;
      const j = y - this.y0 + this.radius;
      if (i < 0 || j < 0 || i >= this.size || j >= this.size) return null;
      const idx = j * this.size + i;
      if (this.dist[idx] <= 0) break;
      const dir = this.parent[idx];
      if (dir === 255) return null;
      // The flood crossed from the parent to this tile in `dir`; the walk home
      // goes the other way.
      x -= NEIGHBOURS[dir][0];
      y -= NEIGHBOURS[dir][1];
      path.push({ x, y });
    }
    return path.length ? path : [{ x: x0, y: y0 }];
  }
}

/**
 * The flood walks the way the bodies walk: eight directions, because a body
 * slides diagonally along a face and crosses on the diagonal a gap that a
 * four-neighbour flood would call a wall. A diagonal step costs one, so the
 * field counts steps and not metres.
 */
const NEIGHBOURS = [
  [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1],
] as const;

const KIND_CODE: Record<WaterKind, number> = { sea: 1, lake: 2, river: 3 };
const CODE_KIND: Array<WaterKind | null> = [null, 'sea', 'lake', 'river'];

/**
 * Can a body drink from this tile's place? Drinking happens at the edge of the
 * water, so a dry tile beside drinkable water counts, and so does shallow water
 * deep enough to stand in but not deep enough to be out of one's depth.
 *
 * One formula for both the disc flood and the bounded walk (`waterWithin`):
 * `neighbour` answers for the eight tiles around the place, or null beyond the
 * ground the caller reads.
 */
function drinkCode(tile: Tile, neighbour: (dx: number, dy: number) => Tile | null): number {
  if (tile.water) {
    if (tile.water.depth > BODY.DRINK_DEPTH_M) return 0;
    return KIND_CODE[tile.water.kind as WaterKind] ?? 0;
  }
  for (const [di, dj] of NEIGHBOURS) {
    const n = neighbour(di, dj);
    if (!n || !n.water) continue;
    if (n.water.depth >= BODY.DRINK_DEPTH_M) continue;
    const code = KIND_CODE[n.water.kind as WaterKind];
    if (code) return code;
  }
  return 0;
}

function drinkHere(at: (i: number, j: number) => Tile, i: number, j: number, tile: Tile, radius: number): number {
  const size = radius * 2 + 1;
  return drinkCode(tile, (di, dj) => {
    const ni = i + di;
    const nj = j + dj;
    if (ni < 0 || nj < 0 || ni >= size || nj >= size) return null;
    return at(ni, nj);
  });
}

/**
 * Can a body drink within `steps` walking steps of a point?
 *
 * The bounded form of the flood's question, for a caller that only cares about
 * water *within reach* of a place (the band looking for a ground to live on,
 * `CAMP.WATER_REACH_TILES`). Same eight directions, same `canStep` rule, same
 * drink rule as the flood — a breadth-first walk that stops at `steps` and
 * never touches the shared disc the walkers read. A place asking about up to
 * `CAMP.SEARCH_BEARINGS × CAMP.SEARCH_RINGS_TILES` candidate sites used to
 * flood a 48-tile disc (and grow to 96) per site; under the ten-minute day that
 * flood per candidate was the whole of a long run (session 174).
 */
export function waterWithin(
  seed: number,
  shifts: readonly GroundShift[] | undefined,
  fromX: number,
  fromY: number,
  steps: number,
  readTile?: (x: number, y: number) => Tile,
): boolean {
  const x0 = Math.round(fromX);
  const y0 = Math.round(fromY);
  const tiles = new Map<string, Tile>();
  const at = (x: number, y: number): Tile => {
    const key = `${x},${y}`;
    let tile = tiles.get(key);
    if (!tile) {
      // The tiles a scan walks over are the ground the bodies walk on: when a
      // reader hands over the world's own tile cache, a candidate site and its
      // neighbours are sampled once and shared with the next site, the next
      // scan and the bodies. Without it every bounded walk re-made the terrain
      // of its own diamond from the seed — measured on the ten-minute day, a
      // place looking for a ground was the whole cost of a long run (session 174).
      tile = readTile ? readTile(x, y) : tileAt(seed, x, y, shifts);
      tiles.set(key, tile);
    }
    return tile;
  };
  const drinkable = (x: number, y: number): boolean => drinkCode(at(x, y), (dx, dy) => at(x + dx, y + dy)) !== 0;
  if (drinkable(x0, y0)) return true;
  const seen = new Set<string>([`${x0},${y0}`]);
  let frontier: Array<{ x: number; y: number }> = [{ x: x0, y: y0 }];
  for (let d = 0; d < steps && frontier.length; d += 1) {
    const next: Array<{ x: number; y: number }> = [];
    for (const p of frontier) {
      const here = at(p.x, p.y);
      for (const [dx, dy] of NEIGHBOURS) {
        const nx = p.x + dx;
        const ny = p.y + dy;
        const key = `${nx},${ny}`;
        if (seen.has(key)) continue;
        if (!canStep(here, at(nx, ny))) continue;
        if (drinkable(nx, ny)) return true;
        seen.add(key);
        next.push({ x: nx, y: ny });
      }
    }
    frontier = next;
  }
  return false;
}
