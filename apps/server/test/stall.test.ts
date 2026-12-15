import { describe, expect, it } from 'vitest';
import { STALL, StallWatch, stallOptions } from '../src/stall';

/**
 * A world that answers but does not move (session 154, issue #20).
 *
 * Every test here drives a clock by hand: the watch is a function of "what time
 * is it" and "when did the tick last move", so an hour of a stalled world costs
 * a number and not an hour. The three failures it exists to avoid are the three
 * that are tested by name: a false alarm on a paused world, a false alarm on a
 * slow save, and a second line about the same episode.
 */

const CADENCE = 250;
const opts = { seconds: 60, checkMs: 5_000, cadenceMs: CADENCE };

describe('the stall watch', () => {
  it('reads the age of the tick against the threshold it was given', () => {
    const watch = new StallWatch(opts, 1_000);
    watch.note(42, 1_000);
    const young = watch.view(1_000 + 59_900, { paused: false });
    expect(young.stalled).toBe(false);
    expect(young.unmovedSeconds).toBeCloseTo(59.9, 3);
    expect(young.cadenceMs).toBe(CADENCE);
    expect(young.thresholdSeconds).toBe(60);
    const old = watch.view(1_000 + 60_000, { paused: false });
    expect(old.stalled).toBe(true);
    expect(watch.lastTick).toBe(42);
  });

  it('never alarms on a paused world, and does not carry the pause into the resume', () => {
    const watch = new StallWatch(opts, 0);
    watch.note(7, 0);
    // Two hours of a paused world: no age, no episode.
    const paused = watch.view(7_200_000, { paused: true });
    expect(paused.unmovedSeconds).toBe(0);
    expect(paused.stalled).toBe(false);
    expect(watch.check(7_200_000, { paused: true })).toBeNull();
    // A resume starts the clock again: ten seconds later is ten seconds, not two
    // hours, which is the false alarm the anchor exists to prevent.
    const resumed = watch.view(7_210_000, { paused: false });
    expect(resumed.unmovedSeconds).toBeCloseTo(10, 3);
    expect(resumed.stalled).toBe(false);
  });

  it('never alarms on a slow save: a world that keeps moving says nothing', () => {
    const watch = new StallWatch(opts, 0);
    let now = 0;
    let tick = 0;
    for (let i = 0; i < 14_400; i++) {
      now += CADENCE;
      tick += 0.2;
      watch.note(tick, now);
      expect(watch.check(now, { paused: false })).toBeNull();
    }
  });

  it('says stalled once per episode and recovered once, never twice', () => {
    const watch = new StallWatch(opts, 0);
    watch.note(100, 0);
    expect(watch.check(59_000, { paused: false })).toBeNull();
    expect(watch.check(60_000, { paused: false })).toBe('stalled');
    expect(watch.check(60_250, { paused: false })).toBeNull();
    expect(watch.check(600_000, { paused: false })).toBeNull();
    watch.note(101, 600_250);
    expect(watch.check(600_500, { paused: false })).toBe('recovered');
    expect(watch.check(600_750, { paused: false })).toBeNull();
    // A second stall is a second episode, and it is reported.
    expect(watch.check(700_000, { paused: false })).toBe('stalled');
  });

  it('a stall that ends before the threshold was never an episode', () => {
    const watch = new StallWatch(opts, 0);
    watch.note(1, 0);
    expect(watch.check(40_000, { paused: false })).toBeNull();
    watch.note(2, 40_000);
    expect(watch.check(80_000, { paused: false })).toBeNull();
  });

  it('reads its threshold from the deployment, and refuses a value that cannot work', () => {
    expect(stallOptions({}, CADENCE).seconds).toBe(STALL.DEFAULT_SECONDS);
    expect(stallOptions({ WORLD_STALL_SECONDS: '30' }, CADENCE).seconds).toBe(30);
    // A typo answers with the nearest usable number instead of a watch that
    // alarms on the cadence itself, or one that never speaks at all.
    expect(stallOptions({ WORLD_STALL_SECONDS: '1' }, CADENCE).seconds).toBe(STALL.MIN_SECONDS);
    expect(stallOptions({ WORLD_STALL_SECONDS: '999999999' }, CADENCE).seconds).toBe(STALL.MAX_SECONDS);
    expect(stallOptions({ WORLD_STALL_SECONDS: 'not a number' }, CADENCE).seconds).toBe(STALL.DEFAULT_SECONDS);
    expect(stallOptions({}, CADENCE).cadenceMs).toBe(CADENCE);
    // How often it looks is bounded by the threshold: a five-second rule is not
    // checked once every five seconds' worth of silence after it fired.
    expect(stallOptions({ WORLD_STALL_SECONDS: '5' }, CADENCE).checkMs).toBeLessThanOrEqual(5_000);
  });
});
