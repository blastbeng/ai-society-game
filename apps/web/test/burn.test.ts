import { describe, expect, it } from 'vitest';
import { BURN_REPAINT_MS, burnClearDue, burnPaintDue, type BurnPaintState } from '../src/render/burn';

/**
 * The scar is painted from the fire records, and this is the only rule that says
 * when: a fire arrives, the simulated minute turns, or the camera walks off the
 * ground the layer covers (throttled). The first version of that rule wrote the
 * unfinished paint as `NaN` and compared `Math.abs(minute - NaN) >= 1`, which is
 * false — a lit fire never appeared. These cases pin the behaviour that repair
 * established.
 */
const base = (over: Partial<BurnPaintState> = {}): BurnPaintState => ({
  fires: 1,
  dirty: false,
  paintedMinute: 100,
  minute: 100,
  camMoved: false,
  sincePaintMs: 1_000,
  ...over,
});

describe('the burnt ground is repainted when, and only when, it has changed', () => {
  it('paints a fire that has just arrived, whatever the minute says', () => {
    // The defect: `paintedMinute` was NaN and `Math.abs(100 - NaN) >= 1` is false.
    expect(burnPaintDue(base({ dirty: true, paintedMinute: Number.NaN }))).toBe(true);
  });

  it('paints the very first fire of a world that has never had one', () => {
    expect(burnPaintDue(base({ dirty: true, paintedMinute: Number.NaN, minute: Number.NaN }))).toBe(true);
  });

  it('does not paint while nothing has moved and the minute has not turned', () => {
    expect(burnPaintDue(base())).toBe(false);
    expect(burnPaintDue(base({ minute: 100.9 }))).toBe(false);
  });

  it('paints when the simulated minute has turned: the front moves, the scar regrows', () => {
    expect(burnPaintDue(base({ minute: 101 }))).toBe(true);
    expect(burnPaintDue(base({ minute: 140 }))).toBe(true);
  });

  it('repaints when the camera walks off the ground the layer covers', () => {
    expect(burnPaintDue(base({ camMoved: true, sincePaintMs: BURN_REPAINT_MS + 1 }))).toBe(true);
    expect(burnPaintDue(base({ camMoved: true, sincePaintMs: 10 }))).toBe(false);
  });

  it('has nothing to paint without fires', () => {
    expect(burnPaintDue(base({ fires: 0, dirty: true }))).toBe(false);
  });

  it('clears a layer that still shows a scar when the last fire is taken back', () => {
    expect(burnClearDue(0, true, Number.NaN)).toBe(true);
    expect(burnClearDue(0, false, 120)).toBe(true);
    expect(burnClearDue(0, false, Number.NaN)).toBe(false);
    expect(burnClearDue(1, true, Number.NaN)).toBe(false);
  });
});
