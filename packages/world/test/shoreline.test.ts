import { describe, expect, it } from 'vitest';
import { WORLD, findSpawn, getHydrologyBlock, hashSeed, waterAt } from '../src/index';

// The shore is where the ground meets the water's level, and the ground is a
// per-tile field while the hydrology decides the level on an eight-tile cell.
// Reading the level per cell made the first water a player sees at the spawn a
// box: one straight side per cell edge, eight tiles long, because the water
// could not be drawn in a cell the coarse flood called dry. The level is now read
// at the tile, so the edge is the ground's own contour — and these tests hold the
// two halves of that: the refinement must happen, and it must never put water
// where the ground cannot hold it.

// The seed the preview and the first world start from, so the pond tested is the
// pond a player sees first.
const SEED = hashSeed('society');

interface Sample {
  x: number;
  y: number;
  wet: boolean;
  depth: number;
  level: number;
  lakeCell: boolean;
  block: ReturnType<typeof getHydrologyBlock>;
  ci: number;
  cj: number;
}

function sample(x0: number, y0: number, r: number): Sample[] {
  const out: Sample[] = [];
  const blocks = new Map<string, ReturnType<typeof getHydrologyBlock>>();
  for (let y = y0 - r; y <= y0 + r; y++) {
    for (let x = x0 - r; x <= x0 + r; x++) {
      const w = waterAt(SEED, x, y);
      const key = `${Math.floor(x / WORLD.HYDRO_BLOCK_TILES)},${Math.floor(y / WORLD.HYDRO_BLOCK_TILES)}`;
      let block = blocks.get(key);
      if (!block) {
        block = getHydrologyBlock(SEED, Math.floor(x / WORLD.HYDRO_BLOCK_TILES), Math.floor(y / WORLD.HYDRO_BLOCK_TILES));
        blocks.set(key, block);
      }
      const ci = Math.floor((x - block.coreOriginX) / block.cellTiles);
      const cj = Math.floor((y - block.coreOriginY) / block.cellTiles);
      out.push({
        x,
        y,
        wet: w.kind === 'lake',
        depth: w.depth,
        level: w.surface,
        lakeCell: !Number.isNaN(block.lakeSurface[cj * block.coreCells + ci]),
        block,
        ci,
        cj,
      });
    }
  }
  return out;
}

describe("a lake's edge is the ground's contour, not the cell's edge", () => {
  it('draws the rim in the cell next to the lake, as deep as a shore and no deeper', () => {
    const spawn = findSpawn(SEED);
    let refined = 0;
    let lakeTiles = 0;
    for (const t of sample(spawn.x, spawn.y, 40)) {
      if (!t.wet) continue;
      lakeTiles += 1;
      if (t.lakeCell) continue;
      refined += 1;
      // A tile the coarse flood calls dry is water only at the edge of it: the
      // shore. The foot of the cliff behind the lake is never reached.
      expect(t.depth).toBeLessThanOrEqual(WORLD.LAKE_SHORE_REFINE_M + 1e-9);
    }
    expect(lakeTiles).toBeGreaterThan(30);
    // Before this unit the count was exactly zero: water stopped at the cell.
    expect(refined).toBeGreaterThan(0);
  }, 120_000);

  it('stands water at one level per basin, and nowhere in another basin', () => {
    const spawn = findSpawn(SEED);
    const tiles = sample(spawn.x, spawn.y, 40);
    const wet = tiles.filter((t) => t.wet);
    expect(wet.length).toBeGreaterThan(30);

    // The refinement is an edge, not a re-flood of the world: measured on this
    // seed, 62 % of the spawn water sits in a cell the coarse field calls dry,
    // because a cell is a lake only when its *centre* is deep enough and the
    // ground around that centre is usually lower. The band is bounded by the
    // depth guard above; a share near 1 would mean the guard had stopped
    // meaning anything.
    const refined = wet.filter((t) => !t.lakeCell).length;
    expect(refined / wet.length).toBeLessThan(0.8);

    // A tile is water only in the basin the water is drawn from: its own cell is
    // a lake, or its cell's flood table is the level the water stands at. This is
    // what keeps a lake out of a hollow next door that drains somewhere lower —
    // the interpolation that put a 16 m lake at BEYOND_NINETY_SIX failed here.
    for (const t of wet) {
      const c = t.cj * t.block.coreCells + t.ci;
      const table = t.block.cellSurface[c];
      if (!t.lakeCell) expect(Math.abs(table - t.level)).toBeLessThanOrEqual(WORLD.LAKE_BASIN_EPS_M + 1e-6);
      let near = false;
      for (let dj = -1; dj <= 1 && !near; dj++) {
        for (let di = -1; di <= 1 && !near; di++) {
          const k = (t.cj + dj) * t.block.coreCells + (t.ci + di);
          if (!Number.isNaN(t.block.lakeSurface[k])) near = true;
        }
      }
      expect(near).toBe(true);
    }

    // The water is a body, not a spray of puddles: within one level, one piece
    // holds most of it. Beaches, bars and islands split the rim into pieces and
    // that is the terrain poking through the water, not a leak.
    const byLevel = new Map<number, Sample[]>();
    for (const t of wet) {
      const k = Math.round(t.level * 100) / 100;
      const list = byLevel.get(k);
      if (list) list.push(t);
      else byLevel.set(k, [t]);
    }
    expect(byLevel.size).toBeGreaterThan(0);
    for (const [, group] of byLevel) {
      const key = (x: number, y: number) => `${x},${y}`;
      const at = new Map(group.map((t) => [key(t.x, t.y), t]));
      const seen = new Set<string>();
      let largest = 0;
      for (const start of group) {
        if (seen.has(key(start.x, start.y))) continue;
        let size = 0;
        const stack = [start];
        seen.add(key(start.x, start.y));
        while (stack.length) {
          const t = stack.pop()!;
          size += 1;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
            const k = key(t.x + dx, t.y + dy);
            const n = at.get(k);
            if (!n || seen.has(k)) continue;
            seen.add(k);
            stack.push(n);
          }
        }
        if (size > largest) largest = size;
      }
      expect(largest / group.length).toBeGreaterThan(0.6);
      expect(largest).toBeGreaterThan(3);
    }
  }, 120_000);
});
