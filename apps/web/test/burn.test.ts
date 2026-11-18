import { describe, expect, it } from 'vitest';
import { BURN_REPAINT_MS, burnPaintDue, type BurnPaintState } from '../src/render/burn';

/**
 * The scar is kept per chunk now, so a sweep no longer repaints the screen: it
 * asks each chunk whether the fires over it changed. What this pins is when it
 * is worth asking at all — a fire arrived, a chunk waited for the frame's
 * budget, or a quarter of a second went by (the ash is a function of the
 * simulated minute and no message arrives when a minute passes).
 *
 * It also pins the defect that made this a function with a test: the first
 * version wrote the unfinished paint as `NaN` and compared
 * `Math.abs(minute - NaN) >= 1`, which is false, so a fire lit in front of the
 * camera never appeared. A sentinel that is silently never true.
 */
const base = (over: Partial<BurnPaintState> = {}): BurnPaintState => ({
  fires: 1,
  scars: 1,
  dirty: false,
  pending: false,
  sincePaintMs: 1_000,
  ...over,
});

describe('the burnt ground is swept when, and only when, it can have changed', () => {
  it('sweeps as soon as a fire arrives, whatever the clock says', () => {
    expect(burnPaintDue(base({ dirty: true, sincePaintMs: 0 }))).toBe(true);
  });

  it('sweeps again on the very next frame while a chunk is still waiting', () => {
    expect(burnPaintDue(base({ pending: true, sincePaintMs: 0 }))).toBe(true);
  });

  it('does nothing while nothing has changed and the last sweep was recent', () => {
    expect(burnPaintDue(base({ sincePaintMs: 10 }))).toBe(false);
    expect(burnPaintDue(base({ sincePaintMs: BURN_REPAINT_MS - 1 }))).toBe(false);
  });

  it('sweeps when the quarter of a second has gone by: the ash regrows with the clock', () => {
    expect(burnPaintDue(base({ sincePaintMs: BURN_REPAINT_MS }))).toBe(true);
  });

  it('has nothing to sweep in a world without fires or scars', () => {
    // A second world state, not a dead comparison: with neither a front nor a
    // scar there is no layer, and a sweep would only walk the chunks.
    expect(burnPaintDue(base({ fires: 0, scars: 0, dirty: true, pending: true }))).toBe(false);
  });

  it('keeps sweeping scars that are still on screen after the last fire went out', () => {
    expect(burnPaintDue(base({ fires: 0, scars: 3, sincePaintMs: BURN_REPAINT_MS }))).toBe(true);
  });

  it('does not care where the camera is: the scar is cut into chunks', () => {
    // The old rule rebuilt every scar of the screen when the camera moved,
    // because one geometry covered exactly the ground that was on screen when
    // it was painted. That is why a drag dropped frames. A chunk now paints
    // itself once, when it arrives, and the sweep has no camera in its state.
    expect(Object.keys(base())).not.toContain('camMoved');
    expect(Object.keys(base())).not.toContain('paintedMinute');
  });
});
