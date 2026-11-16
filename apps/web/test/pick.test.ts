import { describe, expect, it } from 'vitest';
import { FLORA, WORLD, type PickMark } from '@ais/world';
import {
  PICK_REPAINT_MS, groundWash, pickClearDue, pickPaintDue, visibleMarks, type PickPaintState,
} from '../src/render/pick';

/**
 * The eaten ground is drawn from the world's marks, and this is the only rule
 * that says when: a mark arrives or is taken again, the simulated minute turns,
 * or the camera walks off the ground the layer covers (throttled).
 *
 * It exists as a function because the layer it guards had a sibling with a
 * defect worth pinning: `burn.ts` marked an unfinished paint with `NaN`, and
 * `Math.abs(minute - NaN) >= 1` is false, so a layer that was never painted
 * stayed unpainted. A comparison that is silently false is caught by a unit test
 * and by nothing else until a screenshot.
 */
const base = (over: Partial<PickPaintState> = {}): PickPaintState => ({
  marks: 3,
  dirty: false,
  paintedMinute: 100,
  minute: 100,
  camMoved: false,
  sincePaintMs: 1_000,
  ...over,
});

describe('the eaten ground is painted when, and only when, it has changed', () => {
  it('paints the first mark of a world that had none, whatever the minute says', () => {
    expect(pickPaintDue(base({ dirty: true, paintedMinute: Number.NaN, minute: Number.NaN }))).toBe(true);
  });

  it('does not paint while nothing changed and the minute has not turned', () => {
    expect(pickPaintDue(base())).toBe(false);
    expect(pickPaintDue(base({ minute: 100.9 }))).toBe(false);
  });

  it('repaints on the simulated minute: a patch grows back as the clock runs', () => {
    expect(pickPaintDue(base({ minute: 101 }))).toBe(true);
  });

  it('repaints after a pan, but not on every frame of one', () => {
    expect(pickPaintDue(base({ camMoved: true, sincePaintMs: PICK_REPAINT_MS + 1 }))).toBe(true);
    expect(pickPaintDue(base({ camMoved: true, sincePaintMs: 10 }))).toBe(false);
  });

  it('has nothing to paint without marks, and clears a layer that still shows one', () => {
    expect(pickPaintDue(base({ marks: 0, dirty: true }))).toBe(false);
    expect(pickClearDue(0, true, Number.NaN)).toBe(true);
    expect(pickClearDue(0, false, 120)).toBe(true);
    expect(pickClearDue(0, false, Number.NaN)).toBe(false);
    expect(pickClearDue(2, true, Number.NaN)).toBe(false);
  });
});

describe('the wash is thinner than a scar, at every loss', () => {
  it('is nothing on ground nobody ate, and never a hole at the heaviest', () => {
    expect(groundWash(0)).toBe(0);
    expect(groundWash(-1)).toBe(0);
    expect(groundWash(0.5)).toBeGreaterThan(0);
    // Readable on the meadow and still a wash: measured on the two frames of
    // `docs/verification/s50-ground-{before,after}-1600.png`, a cap of 0.42 was
    // +3 R over the ground and could not be told from the tiles' own variation.
    expect(groundWash(1)).toBeLessThanOrEqual(0.55);
    // Monotone: a patch that is more eaten is never drawn lighter.
    expect(groundWash(1)).toBeGreaterThan(groundWash(0.5));
    expect(groundWash(0.5)).toBeGreaterThan(groundWash(0.1));
  });
});

describe('a repaint visits only the marks with something to show', () => {
  const mark = (over: Partial<PickMark> = {}): PickMark => ({ x: 0, y: 0, at: 0, picked: FLORA.TAKE_SHARE, ...over });

  it('skips the ground that has grown back, and keeps the rest', () => {
    const minutes = FLORA.REGROWTH_DAYS * WORLD.MINUTES_PER_DAY;
    const grown = mark({ x: 2, at: 0 });
    const fresh = mark({ x: 1, at: minutes });
    // At the minute of the regrowth the old patch has nothing left to draw while
    // a patch taken now is at its heaviest.
    expect(visibleMarks([fresh, grown], minutes).map((m) => m.x)).toEqual([1]);
    expect(visibleMarks([fresh, grown], 0)).toHaveLength(2);
    expect(visibleMarks([grown], minutes)).toEqual([]);
    expect(visibleMarks([grown], 0).map((m) => m.x)).toEqual([2]);
    expect(visibleMarks(undefined, 0)).toEqual([]);
    expect(visibleMarks([], 0)).toEqual([]);
  });
});
