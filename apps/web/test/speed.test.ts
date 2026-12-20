import { describe, expect, it } from 'vitest';
import { WORLD, maxLiveSpeedFor } from '@ais/world';

/**
 * The observation ladder.
 *
 * The parameters hold the ladder from real time to 524288×, and the interface
 * offers the rungs this host can actually live — 1× … 16× at the 250 ms tick
 * and the ten-minute day — because the server snaps anything above the live
 * ceiling back down. The header and the API read the same function, so what the
 * player picks is what the world keeps. A ladder with a missing rung is a
 * control that jumps.
 */
describe('the speed ladder is exponential and whole', () => {
  it('starts at real time and ends at the documented maximum', () => {
    expect(WORLD.SPEED_PRESETS[0]).toBe(1);
    expect(WORLD.SPEED_PRESETS[WORLD.SPEED_PRESETS.length - 1]).toBe(WORLD.MAX_SPEED);
    expect(WORLD.MAX_SPEED).toBe(524288);
  });

  it('doubles at every step, with no rung missing', () => {
    for (let i = 1; i < WORLD.SPEED_PRESETS.length; i++) {
      expect(WORLD.SPEED_PRESETS[i]).toBe(WORLD.SPEED_PRESETS[i - 1] * 2);
    }
    expect(WORLD.SPEED_PRESETS.length).toBe(20);
  });

  it('is a ladder of whole multipliers, because a tick is counted in them', () => {
    for (const s of WORLD.SPEED_PRESETS) {
      expect(Number.isInteger(s)).toBe(true);
      expect(s).toBeGreaterThan(0);
      expect(s).toBeLessThanOrEqual(WORLD.MAX_SPEED);
    }
  });

  it('offers up to 16× and stops where the band stops being lived', () => {
    // The world's day is ten real minutes and the tick is 250 ms: one tick at
    // 1× advances 0.6 simulated minutes, and one tick may pay for at most 16.
    expect(WORLD.TICK_INTERVAL_MS).toBe(250);
    expect(WORLD.REAL_SECONDS_PER_DAY).toBe(600);
    // One simulated day is 600 real seconds: ten real minutes.
    expect(WORLD.MINUTES_PER_DAY / WORLD.SIM_MINUTES_PER_REAL_SECOND).toBeCloseTo(600, 9);
    expect(WORLD.MINUTES_PER_DAY / WORLD.SIM_MINUTES_PER_REAL_SECOND / 60).toBeCloseTo(10, 9);
    // One simulated hour is 25 real seconds.
    expect(WORLD.MINUTES_PER_HOUR / WORLD.SIM_MINUTES_PER_REAL_SECOND).toBeCloseTo(25, 9);
    const live = maxLiveSpeedFor();
    expect(live).toBe(16);
    expect(WORLD.SPEED_PRESETS).toContain(live);
    // The rungs the dropdown shows end at the live ceiling; the next one asks
    // for more than a tick can pay.
    const offered = WORLD.SPEED_PRESETS.filter((s) => s <= live);
    expect(offered[0]).toBe(1);
    expect(offered[offered.length - 1]).toBe(16);
    expect(offered).not.toContain(32);
    const perTick = (WORLD.TICK_INTERVAL_MS / 1000) * WORLD.SIM_MINUTES_PER_REAL_SECOND;
    expect(perTick).toBeCloseTo(0.6, 12);
    expect(live * perTick).toBeLessThanOrEqual(WORLD.BAND_MINUTES_PER_TICK + 1e-9);
    expect(32 * perTick).toBeGreaterThan(WORLD.BAND_MINUTES_PER_TICK);
  });
});
