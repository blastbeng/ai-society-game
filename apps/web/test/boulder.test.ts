import { describe, expect, it } from 'vitest';
import {
  BOULDER_BASE_PAD, BOULDER_CX, BOULDER_FOOT_RADIUS, BOULDER_FRAME, BOULDER_W,
  PEBBLE_FRAME, PEBBLE_SCALE, ROCK_SHADOW_FLATTEN, ROCK_SHADOW_FRAME, ROCK_SHADOW_STRETCH,
  boulderBaseShift, boulderFootprint, boulderOutline, objectShadowPose, rockShadowPose,
} from '../src/render/boulder';
import { SHADOW_MAX_LENGTH, SHADOW_MIN_LENGTH } from '../src/render/sky';

/**
 * A stone stands on the tile centre and its sprite is anchored at its foot.
 * These tests pin the two things that made boulders read as floating: art baked
 * with a gap under it, and a shadow that slid off the feet.
 */

function inside(poly: Array<[number, number]>, px: number, py: number): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

function extent(poly: Array<[number, number]>, axis: 0 | 1): number {
  const values = poly.map((p) => p[axis]);
  return Math.max(...values) - Math.min(...values);
}

function stretchFor(length: number): number {
  return 1 + (length - SHADOW_MIN_LENGTH) * ROCK_SHADOW_STRETCH;
}

describe('a stone touches the ground it stands on', () => {
  const frames = [
    { name: 'boulder', scale: 1, w: BOULDER_FRAME.w, h: BOULDER_FRAME.h },
    { name: 'pebble', scale: PEBBLE_SCALE, w: PEBBLE_FRAME.w, h: PEBBLE_FRAME.h },
  ];

  for (const frame of frames) {
    it(`${frame.name}: the lowest pixel is the frame's floor, not a transparent margin`, () => {
      for (let variant = 0; variant < 4; variant++) {
        const shift = boulderBaseShift(variant, frame.scale, frame.h);
        const lowest = Math.max(...boulderOutline(variant, frame.scale).map(([, y]) => y)) + shift;
        // Flush within the documented one-pixel safety margin. A wider gap is a
        // stone hanging in the air above its own tile.
        expect(lowest).toBeCloseTo(frame.h - BOULDER_BASE_PAD, 6);
      }
    });

    it(`${frame.name}: nothing spills out of the frame`, () => {
      for (let variant = 0; variant < 4; variant++) {
        const shift = boulderBaseShift(variant, frame.scale, frame.h);
        for (const [x, y] of boulderOutline(variant, frame.scale)) {
          expect(x).toBeGreaterThanOrEqual(0);
          expect(x).toBeLessThanOrEqual(frame.w);
          expect(y + shift).toBeGreaterThanOrEqual(0);
          expect(y + shift).toBeLessThanOrEqual(frame.h);
        }
      }
    });
  }

  it('is the same stone every run, and a different stone per variant', () => {
    expect(boulderOutline(2)).toEqual(boulderOutline(2));
    expect(boulderOutline(0)).not.toEqual(boulderOutline(1));
  });

  it('keeps the documented breadth of a boulder', () => {
    const width = extent(boulderOutline(0), 0);
    expect(width).toBeGreaterThan(BOULDER_W * 0.7);
    expect(width).toBeLessThanOrEqual(BOULDER_W * 1.02);
    // Anchored at (0.5, 1): the stone must be centred in its own frame.
    expect(BOULDER_CX).toBe(BOULDER_FRAME.w / 2);
  });
});

describe('every shadow grows out of the foot of the thing that casts it', () => {
  it('keeps the near edge on the ground point for any radius, length and angle', () => {
    for (const radius of [8, 20, 46, 120]) {
      for (const length of [SHADOW_MIN_LENGTH, 1, 2, SHADOW_MAX_LENGTH]) {
        for (const angle of [0, 0.7, Math.PI, -2.2, 2.9]) {
          const pose = objectShadowPose(100, 200, radius, 1, length, angle, 1.15, 0.62);
          const stretch = 1 + (length - SHADOW_MIN_LENGTH) * 1.15;
          // The centre travels exactly half the growth, so the edge that touches
          // the object never leaves it: a shadow can stretch, not detach.
          const travelled = Math.hypot(pose.x - 100, pose.y - 200);
          expect(travelled).toBeCloseTo(radius * (stretch - 1), 6);
          expect(pose.rotation).toBeCloseTo(angle, 9);
          expect(pose.scaleX).toBeCloseTo(stretch, 6);
          expect(pose.scaleY).toBeCloseTo(0.62, 6);
        }
      }
    }
  });

  it('shrinks to the footprint at noon and lengthens monotonically as the sun drops', () => {
    let previous = 0;
    for (const length of [SHADOW_MIN_LENGTH, 0.9, 1.4, 2.2, 3.2, SHADOW_MAX_LENGTH]) {
      const pose = objectShadowPose(0, 0, 30, 1, length, 0.4, 1.15, 0.62);
      expect(pose.scaleX).toBeGreaterThanOrEqual(previous);
      previous = pose.scaleX;
    }
    const noon = objectShadowPose(0, 0, 30, 1, SHADOW_MIN_LENGTH, 0.4, 1.15, 0.62);
    expect(noon.x).toBe(0);
    expect(noon.y).toBe(0);
    expect(noon.scaleX).toBe(1);
  });

  it("a stone's shadow is the same formula with the stone's own numbers", () => {
    for (const length of [SHADOW_MIN_LENGTH, 1.5, SHADOW_MAX_LENGTH]) {
      const rock = rockShadowPose(10, 20, 0.8, length, 1.1);
      const object = objectShadowPose(10, 20, BOULDER_FOOT_RADIUS * 0.8, 0.8, length, 1.1, ROCK_SHADOW_STRETCH, ROCK_SHADOW_FLATTEN);
      expect(rock.x).toBeCloseTo(object.x, 9);
      expect(rock.y).toBeCloseTo(object.y, 9);
      expect(rock.scaleX).toBeCloseTo(object.scaleX, 9);
      expect(rock.scaleY).toBeCloseTo(object.scaleY, 9);
    }
  });
});

describe("a stone's shadow is its own footprint", () => {
  it('covers the point the stone stands on', () => {
    for (let variant = 0; variant < 4; variant++) {
      expect(inside(boulderFootprint(variant), BOULDER_CX, 0)).toBe(true);
    }
  });

  it('has the breadth of the stone and a squashed, isometric depth', () => {
    for (let variant = 0; variant < 4; variant++) {
      const outline = boulderOutline(variant);
      const foot = boulderFootprint(variant);
      expect(extent(foot, 0)).toBeCloseTo(extent(outline, 0), 6);
      const ratio = extent(foot, 1) / extent(outline, 1);
      expect(ratio).toBeGreaterThan(0.5);
      expect(ratio).toBeLessThan(0.6);
    }
  });

  it('grows from the foot instead of sliding off it', () => {
    for (const length of [SHADOW_MIN_LENGTH, 1, 2, SHADOW_MAX_LENGTH]) {
      for (const angle of [0, 0.7, Math.PI, -2.2]) {
        const pose = rockShadowPose(100, 200, 1, length, angle);
        const travelled = Math.hypot(pose.x - 100, pose.y - 200);
        expect(pose.scaleX).toBeCloseTo(stretchFor(length), 6);
        // The centre travels exactly half the growth along the shadow, so the
        // near edge stays anchored where the stone meets the ground.
        expect(travelled).toBeCloseTo(BOULDER_FOOT_RADIUS * (stretchFor(length) - 1), 6);
        if (travelled > 1e-6) {
          expect((pose.x - 100) / travelled).toBeCloseTo(Math.cos(angle), 6);
          expect((pose.y - 200) / travelled).toBeCloseTo(Math.sin(angle), 6);
        }
      }
    }
  });

  it('does not move at all under the highest sun', () => {
    const pose = rockShadowPose(50, 60, 1, SHADOW_MIN_LENGTH, 1.1);
    expect(pose.x).toBe(50);
    expect(pose.y).toBe(60);
    expect(pose.scaleX).toBe(1);
    expect(pose.scaleY).toBeCloseTo(ROCK_SHADOW_FLATTEN, 6);
  });

  it('reaches further the lower the light, and its near edge never passes the foot', () => {
    const half = ROCK_SHADOW_FRAME.w / 2;
    let previousFar = -Infinity;
    for (const length of [SHADOW_MIN_LENGTH, 1, 2, 3, SHADOW_MAX_LENGTH]) {
      const pose = rockShadowPose(0, 0, 1, length, 0);
      const nearEdge = pose.x - half * pose.scaleX;
      const farEdge = pose.x + half * pose.scaleX;
      expect(farEdge).toBeGreaterThan(previousFar);
      // The shadow always starts at (or before) the contact point: it can never
      // detach and leave a lit gap under the stone.
      expect(nearEdge).toBeLessThanOrEqual(0);
      previousFar = farEdge;
    }
  });

  it('scales with the stone', () => {
    const small = rockShadowPose(0, 0, 0.7, 2, 0.4);
    const large = rockShadowPose(0, 0, 1.4, 2, 0.4);
    expect(large.scaleX).toBeCloseTo(small.scaleX * 2, 6);
    expect(large.scaleY).toBeCloseTo(small.scaleY * 2, 6);
    // The centre travels half the *growth of its own footprint*, so a stone
    // twice the size has a shade that reaches twice as far from the foot: the
    // near edge stays on the ground in both cases, which is the point.
    expect(large.x).toBeCloseTo(small.x * 2, 6);
  });
});


describe('a slope of stones is not one stone repeated', () => {
  it('bakes visibly different silhouettes per variant: keystones stand, slabs lie', () => {
    const ratios: number[] = [];
    for (let variant = 0; variant < 8; variant++) {
      const outline = boulderOutline(variant);
      const w = extent(outline, 0);
      const h = extent(outline, 1);
      ratios.push(h / w);
    }
    // Every variant keeps its own shape every run...
    for (let variant = 0; variant < 8; variant++) {
      expect(boulderOutline(variant)).toEqual(boulderOutline(variant));
    }
    // ...and the set is a real spread: at least one tall stone and at least
    // one flat one, not the row of near-circular pebbles it used to be.
    expect(Math.min(...ratios)).toBeLessThan(0.34);
    expect(Math.max(...ratios)).toBeGreaterThan(0.5);
  });

  it('every baked variant still touches its tile and never leaves its frame', () => {
    for (let variant = 0; variant < 8; variant++) {
      const shift = boulderBaseShift(variant, 1, BOULDER_FRAME.h);
      const outline = boulderOutline(variant);
      for (const [x, y] of outline) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(BOULDER_FRAME.w);
        expect(y + shift).toBeGreaterThanOrEqual(0);
        expect(y + shift).toBeLessThanOrEqual(BOULDER_FRAME.h);
      }
      const lowest = Math.max(...outline.map(([, y]) => y)) + shift;
      expect(lowest).toBeCloseTo(BOULDER_FRAME.h - BOULDER_BASE_PAD, 4);
      expect(inside(boulderFootprint(variant), BOULDER_CX, 0)).toBe(true);
    }
  });
});
