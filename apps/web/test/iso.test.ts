import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ZOOM, DEPTH_LAYERS, DEPTH_PER_TILE, HUMAN_HEIGHT_PX, LEVEL_PX, MAX_ZOOM_OUT,
  MIN_HUMAN_PX, PLAY_ZOOM_MIN, TILE_H, TILE_W, ZOOM_LEVELS, bodyScreenPx, clampZoom,
  depthOf, isOverviewZoom, isoX, isoY, screenToTile, screenToTileLevelled,
} from '../src/render/iso';

describe('a person is a person at every zoom level', () => {
  it('cannot be a dot: the floors of the scale table hold', () => {
    expect(TILE_W).toBe(64);
    expect(TILE_H).toBe(32);
    expect(TILE_W / TILE_H).toBe(2);
    // The play band satisfies the floor by projection alone; the overview band
    // satisfies it because the body is drawn clamped, never shrunk.
    for (const zoom of ZOOM_LEVELS) {
      if (!isOverviewZoom(zoom)) {
        expect(HUMAN_HEIGHT_PX * zoom, `human at ${zoom}x`).toBeGreaterThanOrEqual(MIN_HUMAN_PX);
      }
      expect(bodyScreenPx(zoom), `body at ${zoom}x`).toBeGreaterThanOrEqual(MIN_HUMAN_PX);
    }
    // Zooming out to 10 % must not make the people 7 px dots.
    expect(bodyScreenPx(MAX_ZOOM_OUT)).toBe(MIN_HUMAN_PX);
    expect(HUMAN_HEIGHT_PX * MAX_ZOOM_OUT).toBeLessThan(MIN_HUMAN_PX);
    expect(HUMAN_HEIGHT_PX * DEFAULT_ZOOM).toBeGreaterThanOrEqual(36);
    expect(HUMAN_HEIGHT_PX * 2).toBeGreaterThanOrEqual(120);
    expect(HUMAN_HEIGHT_PX * 2).toBeLessThanOrEqual(144);
  });

  it('goes out to 10 % and back in to 200 %, in one ordered table', () => {
    expect(MAX_ZOOM_OUT).toBe(0.1);
    expect(ZOOM_LEVELS[0]).toBe(0.1);
    expect(ZOOM_LEVELS[ZOOM_LEVELS.length - 1]).toBe(2);
    for (let i = 1; i < ZOOM_LEVELS.length; i++) expect(ZOOM_LEVELS[i]).toBeGreaterThan(ZOOM_LEVELS[i - 1]);
    expect(ZOOM_LEVELS).toContain(DEFAULT_ZOOM);
    expect(ZOOM_LEVELS).toContain(PLAY_ZOOM_MIN);
    expect(isOverviewZoom(0.1)).toBe(true);
    expect(isOverviewZoom(0.25)).toBe(true);
    expect(isOverviewZoom(PLAY_ZOOM_MIN)).toBe(false);
    expect(clampZoom(0.02)).toBe(0.1);
    expect(clampZoom(9)).toBe(2);
  });

  it('keeps integer and half-integer pixel scaling in the play band', () => {
    // The overview band is deliberately excluded: 10 % is a filtered strategic
    // view, and 0.1 × a 64 px tile is not an integer multiple of a texel.
    for (const zoom of ZOOM_LEVELS) {
      if (isOverviewZoom(zoom)) continue;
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

describe('the tile under the pointer is the tile that is drawn there', () => {
  // What was wrong, measured on the spawn's plateau: the draw lifts a tile by its
  // own level, so the flat inverse named a place twenty-four rows north of the
  // pointer — a menu about ground nobody had clicked, and a stroke painted where
  // the hand was not.
  const plateau = (level: number) => () => level;

  it('finds the tile a lifted ground was drawn at', () => {
    for (const level of [0, 1, 12, 24, 40]) {
      for (const [x, y] of [[-3576, 1056], [0, 0], [120, -340], [-9000, 7000]] as const) {
        const sx = isoX(x, y);
        const sy = isoY(x, y, level);
        const t = screenToTileLevelled(sx, sy, plateau(level));
        expect(Math.round(t.x), `x at level ${level}`).toBe(x);
        expect(Math.round(t.y), `y at level ${level}`).toBe(y);
      }
    }
  });

  it('is the plain inverse on ground at sea level', () => {
    const flat = screenToTile(isoX(40, -12), isoY(40, -12, 0));
    expect(Math.round(flat.x)).toBe(40);
    expect(Math.round(flat.y)).toBe(-12);
  });

  it('settles on a slope where the level changes under the pointer', () => {
    // A step in the ground: everything north of a line is ten levels higher.
    const stepped = (x: number, y: number) => (y < 0 ? 10 : 0);
    const sx = isoX(10, 4);
    const sy = isoY(10, 4, 0);
    const t = screenToTileLevelled(sx, sy, stepped);
    // A level of ground on the low side of the step: the answer is the tile the
    // ground is drawn at, not the one the flat projection guessed.
    expect(Math.round(t.y)).toBeGreaterThanOrEqual(0);
    expect(Math.abs(screenToTileLevelled(sx, sy, stepped).y - 4)).toBeLessThan(12);
  });
});
