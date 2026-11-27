import { WORLD, BODY } from './params';
import { classifyBiome, BIOMES, type BiomeId } from './biomes';
import { sampleTerrain } from './terrain';
import { waterAt } from './hydrology';
import { WaterReach } from './waterreach';
import { tileAt } from './chunk';

export interface SpawnPoint {
  x: number;
  y: number;
  biome: BiomeId;
  temperature: number;
  height: number;
  score: number;
  waterKind: 'sea' | 'lake' | 'river' | null;
  waterDistance: number;
  mountainDistance: number;
}

const CACHE = new Map<number, SpawnPoint>();

/**
 * Deterministic Minecraft-style spawn search. The same seed always yields the
 * same place; the place is always the same kind of place: gentle green ground,
 * fresh water or coast within reach, mountains visible on the horizon, no
 * lethal hazard at the first step.
 *
 * It is evaluated on a coarse screening grid (64 tiles) with distance fields,
 * so a new world starts in a fraction of a second rather than scanning every
 * candidate point by point.
 */
export function findSpawn(seed: number): SpawnPoint {
  const cached = CACHE.get(seed);
  if (cached) return cached;
  const spawn = searchSpawn(seed);
  CACHE.set(seed, spawn);
  return spawn;
}

function green(biome: BiomeId): boolean {
  return biome === 'grassland' || biome === 'meadow' || biome === 'forest';
}

const STEP = WORLD.SPAWN_SEARCH_STEP_TILES;
const R = WORLD.SPAWN_SEARCH_RADIUS_TILES;
const N = Math.floor((R * 2) / STEP) + 1;

interface Grid {
  heights: Float32Array;
  temps: Float32Array;
  slopes: Float32Array;
  biome: Uint8Array;
  treeCover: Float32Array;
  greenFrac: Float32Array;
  seaDist: Int32Array;
  mountDist: Int32Array;
}

const BIOME_IDS = Object.keys(BIOMES) as BiomeId[];
const BIOME_INDEX = new Map<BiomeId, number>(BIOME_IDS.map((id, i) => [id, i] as const));

function gridCell(x: number, y: number): { i: number; j: number } | null {
  const i = Math.round((x + R) / STEP);
  const j = Math.round((y + R) / STEP);
  if (i < 0 || j < 0 || i >= N || j >= N) return null;
  return { i, j };
}

function buildGrid(seed: number): Grid {
  const total = N * N;
  const g: Grid = {
    heights: new Float32Array(total),
    temps: new Float32Array(total),
    slopes: new Float32Array(total),
    biome: new Uint8Array(total),
    treeCover: new Float32Array(total),
    greenFrac: new Float32Array(total),
    seaDist: new Int32Array(total).fill(-1),
    mountDist: new Int32Array(total).fill(-1),
  };
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const x = -R + i * STEP;
      const y = -R + j * STEP;
      const t = sampleTerrain(seed, x, y);
      const k = j * N + i;
      const b = classifyBiome(t, { kind: null, surface: t.height, depth: 0 });
      g.heights[k] = t.height;
      g.temps[k] = t.temperature;
      g.slopes[k] = t.slope;
      g.biome[k] = BIOME_INDEX.get(b) ?? 0;
      const def = BIOMES[b];
      g.treeCover[k] = def.treeChance;
    }
  }
  // Local forest / green cover over a 5x5 screening neighbourhood.
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      let greenCount = 0;
      let trees = 0;
      let n = 0;
      for (let dj = -2; dj <= 2; dj++) {
        for (let di = -2; di <= 2; di++) {
          const ii = i + di;
          const jj = j + dj;
          if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue;
          const kk = jj * N + ii;
          const b = BIOME_IDS[g.biome[kk]];
          if (green(b)) greenCount++;
          trees += g.treeCover[kk];
          n++;
        }
      }
      const k = j * N + i;
      g.greenFrac[k] = greenCount / n;
      g.treeCover[k] = trees / n;
    }
  }

  // Distance fields (in grid cells) from sea and from mountains.
  const seaQueue: number[] = [];
  const mountQueue: number[] = [];
  for (let k = 0; k < total; k++) {
    if (g.heights[k] < 0.8) {
      g.seaDist[k] = 0;
      seaQueue.push(k);
    }
    if (g.heights[k] > WORLD.SPAWN_MOUNTAIN_HEIGHT_M) {
      g.mountDist[k] = 0;
      mountQueue.push(k);
    }
  }
  bfsDistance(seaQueue, g.seaDist, N);
  bfsDistance(mountQueue, g.mountDist, N);
  return g;
}

function bfsDistance(queue: number[], dist: Int32Array, n: number): void {
  let head = 0;
  while (head < queue.length) {
    const k = queue[head++];
    const i = k % n;
    const j = (k - i) / n;
    const d = dist[k];
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ii = i + di;
        const jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue;
        const kk = jj * n + ii;
        if (dist[kk] !== -1) continue;
        dist[kk] = d + 1;
        queue.push(kk);
      }
    }
  }
}

function searchSpawn(seed: number): SpawnPoint {
  const grid = buildGrid(seed);
  const reach = new WaterReach(seed);

  interface Candidate {
    x: number;
    y: number;
    biome: BiomeId;
    temp: number;
    height: number;
    slope: number;
    mountain: number;
    sea: number;
    score: number;
  }
  const candidates: Candidate[] = [];
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const k = j * N + i;
      const b = BIOME_IDS[grid.biome[k]];
      if (!green(b)) continue;
      const h = grid.heights[k];
      const temp = grid.temps[k];
      if (h < WORLD.SPAWN_ELEVATION_MIN_M || h > WORLD.SPAWN_ELEVATION_MAX_M) continue;
      if (grid.slopes[k] > WORLD.SPAWN_MAX_SLOPE_M) continue;
      if (temp < WORLD.SPAWN_TEMP_MIN_C || temp > WORLD.SPAWN_TEMP_MAX_C) continue;
      // Green cover and forest are preferences, not hard filters: a seed whose
      // only comfortable cells are at the edge of a wood must still wake up
      // somewhere green instead of falling through to a last resort.
      const mountain = grid.mountDist[k];
      if (mountain < 0 || mountain * STEP > WORLD.SPAWN_MOUNTAIN_RADIUS_TILES) continue;
      const sea = grid.seaDist[k] < 0 ? 8 : grid.seaDist[k];
      const x = -R + i * STEP;
      const y = -R + j * STEP;
      const score =
        100 -
        Math.min(6, sea) * STEP * 0.28 -
        Math.abs(temp - 16) * 2.4 -
        grid.slopes[k] * 9 -
        Math.max(0, h - 55) * 0.25 +
        Math.min(0.5, grid.treeCover[k]) * 34 +
        grid.greenFrac[k] * 22 -
        // A few metres above the tide line is a shore; three metres is a bog.
        Math.max(0, 14 - h) * 1.6 +
        (mountain * STEP < 240 ? 12 : mountain * STEP < 340 ? 6 : 0);
      candidates.push({ x, y, biome: b, temp, height: h, slope: grid.slopes[k], mountain: mountain * STEP, sea: sea * STEP, score });
    }
  }

  candidates.sort((a, b) => b.score - a.score || a.x - b.x || a.y - b.y);
  const shortlist = candidates.slice(0, 30);

  let coastSpawn: SpawnPoint | null = null;
  let examined = 0;
  for (const c of shortlist) {
    if (examined >= 12) break;
    const chosen = pickTile(seed, c.x, c.y);
    if (!chosen) {
      examined++;
      continue;
    }

    // Prefer a river or a lake: it is the landscape the first screen should have.
    const fresh = freshWaterDistance(seed, chosen.x, chosen.y);
    if (fresh.kind && fresh.distance <= WORLD.SPAWN_WATER_RADIUS_TILES && reachableBank(reach, chosen.x, chosen.y) && bandCanDrink(reach, chosen.x, chosen.y) && hasForest(seed, chosen.x, chosen.y)) {
      return {
        x: chosen.x, y: chosen.y, biome: chosen.b, temperature: chosen.t.temperature,
        height: chosen.t.height, score: c.score + 18, waterKind: fresh.kind,
        waterDistance: fresh.distance, mountainDistance: c.mountain,
      };
    }
    if (!coastSpawn) {
      coastSpawn = {
        x: chosen.x, y: chosen.y, biome: chosen.b, temperature: chosen.t.temperature,
        height: chosen.t.height, score: c.score, waterKind: 'sea',
        waterDistance: c.sea * STEP, mountainDistance: c.mountain,
      };
    }
    examined++;
  }

  // Second pass: the shortlist offered no place with both water in sight and a
  // wood at hand. Walk the remaining candidates in score order and take the
  // first from which every member of the band can walk to a bank. A wood is
  // preferred but no longer demanded here: a band that cannot drink is not a
  // band.
  let firstReachable: SpawnPoint | null = null;
  for (const c of candidates.slice(0, WORLD.SPAWN_REACH_EXAMINE)) {
    const chosen = pickTile(seed, c.x, c.y);
    if (!chosen) continue;
    if (!reachableBank(reach, chosen.x, chosen.y) || !bandCanDrink(reach, chosen.x, chosen.y)) continue;
    const fresh = freshWaterDistance(seed, chosen.x, chosen.y);
    const spawn: SpawnPoint = {
      x: chosen.x, y: chosen.y, biome: chosen.b, temperature: chosen.t.temperature,
      height: chosen.t.height, score: c.score, waterKind: fresh.kind ?? reach.waterKind(chosen.x, chosen.y),
      waterDistance: Math.min(fresh.distance, reach.distance(chosen.x, chosen.y)), mountainDistance: c.mountain,
    };
    if (!firstReachable) firstReachable = spawn;
    if (hasForest(seed, chosen.x, chosen.y)) return spawn;
  }
  // A wood shelters the band; water keeps it alive. Losing the wood is a
  // degradation, losing the water is not a spawn at all.
  if (firstReachable) return firstReachable;
  if (coastSpawn && bandCanDrink(reach, coastSpawn.x, coastSpawn.y)) return coastSpawn;

  // The shortlist is a dry part of the world. Widen the search before giving
  // up: the first candidate anywhere in the studied region from which the band
  // can drink is better than a beautiful meadow it cannot leave.
  for (const c of candidates.slice(0, WORLD.SPAWN_REACH_EXAMINE)) {
    const chosen = pickTile(seed, c.x, c.y);
    if (!chosen) continue;
    if (!bandCanDrink(reach, chosen.x, chosen.y)) continue;
    const fresh = freshWaterDistance(seed, chosen.x, chosen.y);
    return {
      x: chosen.x, y: chosen.y, biome: chosen.b, temperature: chosen.t.temperature,
      height: chosen.t.height, score: c.score, waterKind: fresh.kind ?? reach.waterKind(chosen.x, chosen.y),
      waterDistance: Math.min(fresh.distance, reach.distance(chosen.x, chosen.y)), mountainDistance: c.mountain,
    };
  }

  // Known degradation, declared in the README: this seed has no green, gentle
  // place within reach of water in the searched region. The spawn is still dry,
  // green and gentle, and the band is told the truth about its water.
  if (coastSpawn) return coastSpawn;
  const best = candidates[0] ? pickTile(seed, candidates[0].x, candidates[0].y) : null;
  if (best) {
    const fresh = freshWaterDistance(seed, best.x, best.y);
    return {
      x: best.x, y: best.y, biome: best.b, temperature: best.t.temperature,
      height: best.t.height, score: 0, waterKind: fresh.kind,
      waterDistance: fresh.distance, mountainDistance: candidates[0].mountain,
    };
  }

  // Last resort: the nearest dry green tile to the origin. The search is a
  // deterministic spiral, so the same seed still lands on the same place.
  const near = nearestDryGreen(seed);
  if (near) {
    const fresh = freshWaterDistance(seed, near.x, near.y);
    return {
      x: near.x, y: near.y, biome: near.b, temperature: near.t.temperature,
      height: near.t.height, score: 0, waterKind: fresh.kind,
      waterDistance: fresh.distance, mountainDistance: Infinity,
    };
  }

  const t = sampleTerrain(seed, 0, 0);
  return {
    x: 0, y: 0, biome: classifyBiome(t, { kind: null, surface: t.height, depth: 0 }),
    temperature: t.temperature, height: t.height, score: 0, waterKind: null,
    waterDistance: Infinity, mountainDistance: Infinity,
  };
}

/**
 * Pick the exact tile inside a screening cell that is green, dry, gentle and in
 * a comfortable climate, and that has solid ground around it.
 */
function pickTile(
  seed: number,
  cx: number,
  cy: number,
): { x: number; y: number; t: ReturnType<typeof sampleTerrain>; b: BiomeId } | null {
  for (const [ox, oy] of [
    [0, 0], [STEP / 4, 0], [-STEP / 4, 0], [0, STEP / 4], [0, -STEP / 4],
    [STEP / 4, STEP / 4], [-STEP / 4, -STEP / 4], [STEP / 4, -STEP / 4], [-STEP / 4, STEP / 4],
  ] as const) {
    const x = Math.round(cx + ox);
    const y = Math.round(cy + oy);
    const t = sampleTerrain(seed, x, y);
    const b = classifyBiome(t, { kind: null, surface: t.height, depth: 0 });
    if (!green(b)) continue;
    if (t.height < WORLD.SPAWN_ELEVATION_MIN_M || t.height > WORLD.SPAWN_ELEVATION_MAX_M) continue;
    if (t.slope > WORLD.SPAWN_MAX_SLOPE_M) continue;
    if (t.temperature < WORLD.SPAWN_TEMP_MIN_C || t.temperature > WORLD.SPAWN_TEMP_MAX_C) continue;
    if (waterAt(seed, x, y, t.height).kind) continue;
    // A dry tile on a one-tile spit is not a good place to wake up: the first
    // screen needs solid ground under every member of the band.
    if (!dryGround(seed, x, y)) continue;
    // Flat-to-gentle ground around the feet, not a ledge above a cliff.
    if (steepAround(seed, x, y) >= 0.3) continue;
    return { x, y, t, b };
  }
  return null;
}

function nearestDryGreen(seed: number): { x: number; y: number; t: ReturnType<typeof sampleTerrain>; b: BiomeId } | null {
  for (let r = 0; r <= WORLD.SPAWN_SEARCH_RADIUS_TILES * 2; r += STEP) {
    const steps = r === 0 ? 1 : 16;
    for (let a = 0; a < steps; a++) {
      const ang = (a / steps) * Math.PI * 2;
      const x = Math.round(Math.cos(ang) * r);
      const y = Math.round(Math.sin(ang) * r);
      const t = sampleTerrain(seed, x, y);
      const b = classifyBiome(t, { kind: null, surface: t.height, depth: 0 });
      if (!green(b)) continue;
      if (t.height < WORLD.SPAWN_ELEVATION_MIN_M || t.height > WORLD.SPAWN_ELEVATION_MAX_M) continue;
      if (waterAt(seed, x, y, t.height).kind) continue;
      if (!dryGround(seed, x, y)) continue;
      return { x, y, t, b };
    }
  }
  return null;
}

/**
 * Fraction of the 21x21-tile neighbourhood that is a real slope. Sampled on a
 * 3-tile lattice: the spawn must sit in gentle country, not on a ledge.
 */
function steepAround(seed: number, x: number, y: number): number {
  let steep = 0;
  let n = 0;
  for (let j = -10; j <= 10; j += 3) {
    for (let i = -10; i <= 10; i += 3) {
      if (sampleTerrain(seed, x + i, y + j).slope > 3.2) steep++;
      n++;
    }
  }
  return steep / n;
}

/**
 * Whether the ground around the feet is dry over the whole of the band's
 * scatter. A body of the band wakes within `BODY.BAND_SCATTER_TILES` of the
 * spawn, and a bank two tiles from the centre is not enough: with the shore
 * refined to the terrain's contour, six of eighteen people woke standing in a
 * lake whose edge ran through the middle of the camp. Every tile of the radius
 * must be land, and the water the spawn needs is still within reach.
 */
function dryGround(seed: number, x: number, y: number): boolean {
  const r = WORLD.SPAWN_DRY_RADIUS_TILES;
  for (let j = -r; j <= r; j++) {
    for (let i = -r; i <= r; i++) {
      if (i * i + j * j > r * r) continue;
      if (waterAt(seed, x + i, y + j).kind) return false;
    }
  }
  return true;
}

function freshWaterDistance(seed: number, x: number, y: number): { distance: number; kind: 'sea' | 'lake' | 'river' | null } {
  let best = Infinity;
  let kind: 'sea' | 'lake' | 'river' | null = null;
  for (let a = 0; a < 16; a++) {
    const ang = (a / 16) * Math.PI * 2;
    for (let r = 20; r <= WORLD.SPAWN_WATER_RADIUS_TILES; r += 16) {
      const w = waterAt(seed, Math.round(x + Math.cos(ang) * r), Math.round(y + Math.sin(ang) * r));
      if (w.kind) {
        if (r < best) {
          best = r;
          kind = w.kind;
        }
        break;
      }
    }
  }
  return { distance: best, kind };
}

/**
 * Can a pair of feet get from here to a bank, and how far is the walk?
 *
 * Distance to water as the crow flies is the wrong answer: the terrain is
 * terraced, so a place can see a river twenty tiles away and lie thirty metres
 * above it behind a cliff, and a band that spawns in that meadow dies of thirst
 * in a day. `WaterReach` floods the passable ground once per block — the same
 * rule the bodies use (`|Δh| ≤ BODY.CLIFF_STEP_M`, no water deeper than the
 * wading depth) — and answers for every tile in it.
 */
/**
 * Is there a stand of trees within reach of this place?
 *
 * The spawn is a green, hospitable place, and a wood is part of that: a canopy
 * is the only roof a band with empty hands has, and the only shelter a naked
 * body has from rain and from the midday sun. A meadow with no tree in sight is
 * a beautiful place to die of exposure in.
 */
function hasForest(seed: number, x: number, y: number): boolean {
  let trees = 0;
  let samples = 0;
  for (let ring = 4; ring <= 12; ring += 4) {
    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * Math.PI * 2 + ring * 0.31;
      const tile = tileAt(seed, Math.round(x + Math.cos(ang) * ring), Math.round(y + Math.sin(ang) * ring));
      samples++;
      if (tile.tree || tile.shrub) trees++;
    }
  }
  return trees >= WORLD.SPAWN_FOREST_SAMPLES * samples;
}

/**
 * The band does not stand on one tile: it scatters over its home range, and a
 * place where half the band is cut off from the water is not hospitable. Every
 * direction of the scatter ring must be able to walk to a bank.
 */
function bandCanDrink(reach: WaterReach, x: number, y: number): boolean {
  const r = BODY.BAND_SCATTER_TILES;
  const limit = WORLD.SPAWN_WATER_REACH_TILES + r;
  // The flood must be exact for the whole home range of the band, not for one
  // tile: the ground is flooded over the disc the band will live in.
  reach.cover(x, y, 2 * r + WORLD.SPAWN_WATER_REACH_TILES + 4);
  const centre = reach.distance(x, y, false);
  if (centre < 0 || centre > limit) return false;
  for (let a = 0; a < 8; a++) {
    const ang = (a / 8) * Math.PI * 2;
    const d = reach.distance(Math.round(x + Math.cos(ang) * r), Math.round(y + Math.sin(ang) * r), false);
    if (d < 0 || d > limit) return false;
  }
  return true;
}

function reachableBank(reach: WaterReach, x0: number, y0: number, maxTiles = WORLD.SPAWN_WATER_REACH_TILES): { distance: number; kind: 'sea' | 'lake' | 'river' } | null {
  const x = Math.round(x0);
  const y = Math.round(y0);
  const distance = reach.distance(x, y, false);
  if (distance < 0 || distance > maxTiles) return null;
  const kind = reach.waterKind(x, y);
  return kind ? { distance, kind } : null;
}
