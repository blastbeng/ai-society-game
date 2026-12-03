import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ZOOM, DEPTH_LAYERS, DEPTH_PER_TILE, HUMAN_HEIGHT_PX, LEVEL_PX, MAX_ZOOM_OUT,
  MIN_HUMAN_PX, MOBILE_BREAKPOINT_PX, MOBILE_DEFAULT_ZOOM, PLAY_ZOOM_MIN, TILE_CENTRE_Y,
  TILE_H, TILE_W, ZOOM_LEVELS, bodyScreenPx, clampZoom, defaultZoomFor, depthOf,
  isOverviewZoom, isoX, isoY, screenToTile, screenToTileCentre, screenToTileLevelled,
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

  it('opens at the default the screen calls for: 0.75x on a phone, 1x on the desk', () => {
    // The documented pair (README §4, §"Scale, legibility and following an NPC"):
    // a 390 x 844 phone opens at 0.75x, a desktop at 1x. The engine reads this
    // function for its first frame and for Home; it is pure, so the pair is a test
    // and not a screenshot somebody has to remember.
    expect(MOBILE_BREAKPOINT_PX).toBe(620);
    expect(MOBILE_DEFAULT_ZOOM).toBe(0.75);
    expect(defaultZoomFor(390)).toBe(MOBILE_DEFAULT_ZOOM);
    expect(defaultZoomFor(360)).toBe(MOBILE_DEFAULT_ZOOM);
    expect(defaultZoomFor(620)).toBe(MOBILE_DEFAULT_ZOOM);
    expect(defaultZoomFor(621)).toBe(DEFAULT_ZOOM);
    expect(defaultZoomFor(1600)).toBe(DEFAULT_ZOOM);
    // A width that is not a number is a desk, never a crash.
    expect(defaultZoomFor(Number.NaN)).toBe(DEFAULT_ZOOM);
    expect(defaultZoomFor(Number.POSITIVE_INFINITY)).toBe(DEFAULT_ZOOM);
    // Both are shipped steps, and the phone's default keeps its own floor: a
    // person is 48 px at 0.75x, above the 36 px default-zoom floor.
    expect(ZOOM_LEVELS).toContain(MOBILE_DEFAULT_ZOOM);
    expect(bodyScreenPx(MOBILE_DEFAULT_ZOOM)).toBe(48);
    expect(bodyScreenPx(MOBILE_DEFAULT_ZOOM)).toBeGreaterThanOrEqual(36);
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

  it('round-trips a screen point back to the tile whose diamond holds it', () => {
    // The point of a tile in the drawing is the *centre* of its diamond: the
    // ground sprite hangs its diamond half a tile below the projection's own
    // value (`isoY`), which is the north vertex. A hand that clicks the middle
    // of a tile must be answered with that tile, not with the one south-east of
    // it — and the overview map must paint the tile there too.
    for (const [x, y] of [[0, 0], [17, -4], [-31, 92], [512, 1024]]) {
      const p = screenToTileCentre(isoX(x, y), isoY(x, y, 0) + TILE_CENTRE_Y);
      expect(p.x).toBeCloseTo(x, 9);
      expect(p.y).toBeCloseTo(y, 9);
      // The projection's own inverse is unchanged: it is what a displacement in
      // the drawing uses, and it names the tile by its north vertex.
      const a = screenToTile(isoX(x, y), isoY(x, y, 0));
      expect(a.x).toBeCloseTo(x, 9);
      expect(a.y).toBeCloseTo(y, 9);
      // Half a tile down is the centre: the one offset between the two.
      expect(TILE_CENTRE_Y).toBe(TILE_H / 2);
      const c = screenToTile(isoX(x, y), isoY(x, y, 0) + TILE_CENTRE_Y);
      expect(c.x).toBeCloseTo(x + 0.5, 9);
      expect(c.y).toBeCloseTo(y + 0.5, 9);
    }
  });

  it('picks the tile a hand points at, on the ground a level lifts', () => {
    // Level 0: the middle of the diamond is the tile.
    for (const [x, y] of [[0, 0], [3, 7], [-12, 40]]) {
      const t = screenToTileLevelled(isoX(x, y), isoY(x, y, 0) + TILE_CENTRE_Y, () => 0);
      expect(Math.round(t.x)).toBe(x);
      expect(Math.round(t.y)).toBe(y);
    }
    // Six levels up: the point the world draws the tile at is lifted by the
    // tile's own level, and the levelled inverse must find the same tile there —
    // not the one eight rows north.
    const up = (): number => 6;
    const sx = isoX(5, 9);
    const sy = isoY(5, 9, 6) + TILE_CENTRE_Y;
    const t = screenToTileLevelled(sx, sy, up);
    expect(Math.round(t.x)).toBe(5);
    expect(Math.round(t.y)).toBe(9);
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
        // The point the world draws the tile at: the diamond's centre, lifted
        // by the tile's own level.
        const sy = isoY(x, y, level) + TILE_CENTRE_Y;
        const t = screenToTileLevelled(sx, sy, plateau(level));
        expect(Math.round(t.x), `x at level ${level}`).toBe(x + 0);
        expect(Math.round(t.y), `y at level ${level}`).toBe(y + 0);
      }
    }
  });

  it('is the plain inverse on ground at sea level', () => {
    const flat = screenToTile(isoX(40, -12), isoY(40, -12, 0) + TILE_CENTRE_Y);
    expect(Math.round(flat.x)).toBe(41);
    expect(Math.round(flat.y)).toBe(-11);
    // The drawn centre is the tile: the projection's own inverse is half a tile
    // north of it, which is why a pick uses the centre and a displacement does
    // not (see `screenToTileCentre`).
    expect(screenToTileCentre(isoX(40, -12), isoY(40, -12, 0) + TILE_CENTRE_Y).x).toBeCloseTo(40, 9);
  });

  it('settles on a slope where the level changes under the pointer', () => {
    // A step in the ground: everything north of a line is ten levels higher.
    const stepped = (x: number, y: number) => (y < 0 ? 10 : 0);
    const sx = isoX(10, 4);
    const sy = isoY(10, 4, 0) + TILE_CENTRE_Y;
    const t = screenToTileLevelled(sx, sy, stepped);
    // Level ground on the low side of the step: the answer is the tile the
    // ground is drawn at, not the one the flat projection guessed.
    expect(Math.round(t.y)).toBeGreaterThanOrEqual(0);
    expect(Math.abs(screenToTileLevelled(sx, sy, stepped).y - 4)).toBeLessThan(12);
  });
});
