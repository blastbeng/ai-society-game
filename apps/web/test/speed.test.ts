import { describe, expect, it } from 'vitest';
import { WORLD } from '@ais/world';

/**
 * The observation ladder.
 *
 * The header offers every multiplier the world accepts, and the API accepts
 * what the header offers. The ladder doubles at every step from real time to
 * 524288×, so the player can always move one rung up or down, and the world is
 * asked for time in the same units whether it is a walk being watched or a
 * million years. A ladder with a missing rung is a control that jumps.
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
});
