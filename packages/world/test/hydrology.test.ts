import { describe, expect, it } from 'vitest';
import {
  WORLD, clearHydrologyCache, getHydrologyBlock, heightAt, hydrologyStats, riverSegments,
  tileAt, waterAt,
} from '../src/index';

describe('hydrology lives on the elevation field', () => {
  it('is deterministic and independent of what was built before', () => {
    clearHydrologyCache();
    const a = hydrologyStats(31, 0, 0);
    getHydrologyBlock(31, 5, -4);
    const b = hydrologyStats(31, 0, 0);
    clearHydrologyCache();
    const c = hydrologyStats(31, 0, 0);
    expect(b).toEqual(a);
    expect(c).toEqual(a);
  });

  it('has a sea at exactly sea level and basins that hold water', () => {
    for (const [bx, by] of [[0, 0], [3, 1], [-2, 4], [10, -6]]) {
      const block = getHydrologyBlock(77, bx, by);
      for (let j = 0; j < block.coreCells; j++) {
        for (let i = 0; i < block.coreCells; i++) {
          const c = j * block.coreCells + i;
          const x = block.coreOriginX + (i + 0.5) * block.cellTiles;
          const y = block.coreOriginY + (j + 0.5) * block.cellTiles;
          const h = heightAt(77, x, y);
          const lake = block.lakeSurface[c];
          if (h < WORLD.SEA_LEVEL_M - 0.2) {
            expect(waterAt(77, x, y, h).surface).toBe(WORLD.SEA_LEVEL_M);
          }
          if (!Number.isNaN(lake)) {
            // A lake surface can never be below the ground it sits on, and it
            // can never be a free-floating sheet: the cell is genuinely flooded.
            expect(lake).toBeGreaterThan(h);
            expect(lake - h).toBeGreaterThan(WORLD.LAKE_MIN_DEPTH_M);
          }
        }
      }
    }
  });

  it('keeps every lake flat: one basin, one water surface', () => {
    const block = getHydrologyBlock(4242, 0, 0);
    const n = block.coreCells;
    let checked = 0;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const c = j * n + i;
        const s = block.lakeSurface[c];
        if (Number.isNaN(s)) continue;
        for (const [di, dj] of [[1, 0], [0, 1]] as const) {
          const ni = i + di;
          const nj = j + dj;
          if (ni >= n || nj >= n) continue;
          const other = block.lakeSurface[nj * n + ni];
          if (Number.isNaN(other)) continue;
          expect(Math.abs(other - s)).toBeLessThan(0.05);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('never makes a river flow uphill', () => {
    for (const [bx, by] of [[0, 0], [1, 0], [-1, 2]]) {
      const segments = riverSegments(11, bx, by);
      expect(segments.length).toBeGreaterThan(0);
      for (const s of segments) {
        expect(Number.isFinite(s.sa)).toBe(true);
        expect(Number.isFinite(s.sb)).toBe(true);
        expect(s.sb).toBeLessThanOrEqual(s.sa + 1e-4);
        expect(s.width).toBeGreaterThanOrEqual(WORLD.RIVER_MIN_WIDTH_TILES - 1e-6);
        expect(s.width).toBeLessThanOrEqual(WORLD.RIVER_MAX_WIDTH_TILES + 1e-6);
      }
    }
  });

  it('keeps the river surface on the ground it crosses: no water in the sky, none underground', () => {
    clearHydrologyCache();
    let sampled = 0;
    for (let y = 0; y < 512; y += 5) {
      for (let x = 0; x < 512; x += 5) {
        const w = waterAt(9001, x, y);
        if (w.kind !== 'river' && w.kind !== 'lake') continue;
        // The bed is carved under the water: the drawn tile is never above the
        // surface it is flooded by, and never hundreds of metres below it.
        const tile = tileAt(9001, x, y);
        expect(w.surface).toBeGreaterThanOrEqual(tile.height - 0.01);
        expect(w.surface - tile.height).toBeLessThan(80);
        sampled++;
      }
    }
    expect(sampled).toBeGreaterThan(20);
  });

  it('does not tear the water network at a hydrology block boundary', () => {
    // Walk along a block border: a river crossing it must keep descending and
    // keep its surface continuous, because both blocks sample the same field.
    const seed = 31337;
    const border = WORLD.HYDRO_BLOCK_TILES;
    const y = 220;
    let previous: { surface: number; height: number } | null = null;
    let crossings = 0;
    for (let x = border - 40; x <= border + 40; x += 1) {
      const w = waterAt(seed, x, y);
      if (w.kind !== 'river') {
        previous = null;
        continue;
      }
      if (previous !== null) {
        // Water only descends when the ground under it descends: a straight
        // scan east can climb the same river, so monotonicity is asserted
        // along the elevation gradient, never along an arbitrary line.
        const h = heightAt(seed, x, y);
        if (h < previous.height) {
          expect(w.surface).toBeLessThanOrEqual(previous.surface + 0.25);
          crossings++;
        }
        previous = { surface: w.surface, height: h };
        continue;
      }
      previous = { surface: w.surface, height: heightAt(seed, x, y) };
    }
    expect(crossings).toBeGreaterThan(0);
  });

  it('reports statistics that describe a real water network', () => {
    const stats = hydrologyStats(2024, 0, 0);
    expect(stats.cells).toBe(64 * 64);
    expect(stats.minSurface).toBeLessThanOrEqual(stats.maxSurface);
    expect(stats.riverCells + stats.lakeCells + stats.seaCells).toBeGreaterThan(0);
    expect(stats.riverCells).toBeLessThan(stats.cells);
  });

  it('carves a river bed below the water surface, not above it', () => {
    let checked = 0;
    for (const seg of riverSegments(11, 0, 0)) {
      for (const t of [0, 0.5, 1]) {
        const x = Math.round(seg.ax + (seg.bx - seg.ax) * t);
        const y = Math.round(seg.ay + (seg.by - seg.ay) * t);
        const w = waterAt(11, x, y);
        if (w.kind !== 'river') continue;
        const bed = tileAt(11, x, y).height;
        // Water sits on the carved bed; the raw hillside around it may of
        // course stand higher, that is the valley the river has cut.
        expect(w.surface - bed).toBeGreaterThanOrEqual(-0.01);
        expect(bed).toBeLessThanOrEqual(heightAt(11, x, y) + 1e-6);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });
});
