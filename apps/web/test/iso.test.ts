import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ZOOM, DEPTH_LAYERS, DEPTH_PER_TILE, HUMAN_HEIGHT_PX, LEVEL_PX, MIN_HUMAN_PX,
  TILE_H, TILE_W, ZOOM_LEVELS, clampZoom, depthOf, isoX, isoY, screenToTile,
} from '../src/render/iso';

describe('a person is a person at every zoom level', () => {
  it('cannot be a dot: the floors of the scale table hold', () => {
    expect(TILE_W).toBe(64);
    expect(TILE_H).toBe(32);
    expect(TILE_W / TILE_H).toBe(2);
    for (const zoom of ZOOM_LEVELS) {
      const px = HUMAN_HEIGHT_PX * zoom;
      expect(px, `human at ${zoom}x`).toBeGreaterThanOrEqual(MIN_HUMAN_PX);
    }
    expect(HUMAN_HEIGHT_PX * DEFAULT_ZOOM).toBeGreaterThanOrEqual(36);
    expect(HUMAN_HEIGHT_PX * 2).toBeGreaterThanOrEqual(120);
    expect(HUMAN_HEIGHT_PX * 2).toBeLessThanOrEqual(144);
  });

  it('keeps half-integer, crisp pixel scaling only', () => {
    for (const zoom of ZOOM_LEVELS) {
      expect(Number.isInteger(zoom * 4)).toBe(true);
      expect(Number.isInteger(zoom * TILE_W / 4)).toBe(true);
    }
    expect(clampZoom(0.6)).toBe(0.5);
    expect(clampZoom(0.8)).toBe(0.75);
    expect(clampZoom(2.4)).toBe(2);
  });

  it('has a real elevation level in the projection, not a painted offset', () => {
    expect(LEVEL_PX).toBeGreaterThan(0);
    expect(isoY(4, 4, 0) - isoY(4, 4, 3)).toBe(3 * LEVEL_PX);
    expect(isoY(0, 0, 5)).toBe(-5 * LEVEL_PX);
  });
});

describe('north is up, always', () => {
  it('goes down-screen with +y and +x, and up-screen with -y', () => {
    expect(isoY(0, 1, 0)).toBeGreaterThan(isoY(0, 0, 0));
    expect(isoY(1, 0, 0)).toBeGreaterThan(isoY(0, 0, 0));
    expect(isoY(0, -1, 0)).toBeLessThan(isoY(0, 0, 0));
    expect(isoX(1, 0)).toBeGreaterThan(isoX(0, 0));
    expect(isoX(0, 1)).toBeLessThan(isoX(0, 0));
    expect(isoX(1, 1)).toBe(isoX(0, 0));
  });

  it('round-trips a screen pick back to the tile it came from', () => {
    for (const [x, y] of [[0, 0], [17, -4], [-31, 92], [512, 1024]]) {
      const p = screenToTile(isoX(x, y), isoY(x, y, 0));
      expect(p.x).toBeCloseTo(x, 9);
      expect(p.y).toBeCloseTo(y, 9);
    }
  });
});

describe('depth is computed, never accidental', () => {
  it('sorts by the isometric axis', () => {
    expect(depthOf(1, 0)).toBe(DEPTH_PER_TILE);
    expect(depthOf(0, 1)).toBe(DEPTH_PER_TILE);
    expect(depthOf(4, 4)).toBeGreaterThan(depthOf(4, 3));
    expect(depthOf(4, 4)).toBe(depthOf(3, 5));
  });

  it('gives every layer a distinct offset, so nothing z-fights', () => {
    const values = Object.values(DEPTH_LAYERS);
    expect(new Set(values).size).toBe(values.length);
    const ground = depthOf(10, 20, DEPTH_LAYERS.ground);
    expect(depthOf(10, 20, DEPTH_LAYERS.tree)).toBeGreaterThan(ground);
    // A body standing on a tile is in front of that tile's water, and behind
    // the tree that stands on the same tile: deterministic both ways.
    expect(depthOf(10, 20, DEPTH_LAYERS.water)).toBeGreaterThan(ground);
    expect(depthOf(10, 20, DEPTH_LAYERS.tree)).toBeGreaterThan(depthOf(10, 20, DEPTH_LAYERS.water));
  });
});

describe('a waterfall sheet fills exactly the step it falls over', () => {
  it('spans the same pixels the elevation field drops between the two tiles', () => {
    // The renderer stretches the sheet to `dropLevels * LEVEL_PX + 16`. If the
    // projection disagreed with that arithmetic the sheet would float above the
    // pool or sink into it — the same class of bug as a sprite off its tile.
    for (const dir of ['se', 'sw'] as const) {
      for (const [x, y, level] of [[10, 20, 5], [-146, 44, 30], [0, 0, 1], [900, -300, 12]]) {
        for (const drop of [1, 2, 3]) {
          const to = dir === 'se' ? [x + 1, y] : [x, y + 1];
          const top = isoY(x, y, level);
          const bottom = isoY(to[0], to[1], level - drop);
          expect(bottom - top).toBe(drop * LEVEL_PX + 16);
          expect(bottom - top).toBeGreaterThan(0);
        }
      }
    }
    // The face's own vertical extent is the drop plus the shear of one tile.
    expect(LEVEL_PX).toBe(20);
  });
});
