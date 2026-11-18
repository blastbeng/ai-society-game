import { describe, expect, it } from 'vitest';
import { decayAlpha, decaySinkPx, decayTint } from '../src/render/decay';

/**
 * How a corpse the air is taking back is drawn.
 *
 * The state says how much of the body has gone back to the ground (0..1). These
 * are the only three readings of that number the map makes, and the properties
 * that matter are the ones a player sees: nothing changes while it is 0, it gets
 * steadily greyer and lower, and it never disappears while anything is left.
 */

describe('a corpse goes greyer and lower, and only as much as the state says', () => {
  it('draws a body that has not decayed exactly as it was', () => {
    expect(decayTint(0)).toBe(0xffffff);
    expect(decaySinkPx(0)).toBe(0);
    expect(decayAlpha(0)).toBe(1);
  });

  it('greys the sprite monotonically, and never to black', () => {
    let last = decayTint(0);
    for (let d = 0.05; d <= 1.0001; d += 0.05) {
      const tint = decayTint(d);
      const r = (tint >> 16) & 0xff;
      const g = (tint >> 8) & 0xff;
      expect(r).toBeLessThanOrEqual((last >> 16) & 0xff);
      expect(g).toBeLessThanOrEqual((last >> 8) & 0xff);
      expect(r).toBeGreaterThan(100);
      last = tint;
    }
  });

  it('sinks and fades with the same number, a little', () => {
    expect(decaySinkPx(0.5)).toBeCloseTo(1.5, 6);
    expect(decaySinkPx(1)).toBe(3);
    // A fold of a pixel at the start, three at the end: a settling, not a fall.
    expect(decayAlpha(0.5)).toBeCloseTo(0.85, 6);
    expect(decayAlpha(1)).toBeCloseTo(0.7, 6);
  });

  it('clamps a number outside the state it is meant to describe', () => {
    expect(decayTint(-1)).toBe(0xffffff);
    expect(decaySinkPx(5)).toBe(3);
    expect(decayAlpha(9)).toBeCloseTo(0.7, 6);
    expect(decaySinkPx(Number.NaN)).toBe(0);
  });
});
