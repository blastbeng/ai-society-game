import { describe, expect, it } from 'vitest';
import {
  FOLLOW_DEAD_ZONE,
  FOLLOW_TAU_MS,
  followStep,
  type FollowTarget,
} from '../src/render/follow';

const BODY: FollowTarget = { x: 100, y: -40 };

/** Run the pursuit for `ms` at `fps`, the way the engine's tick would. */
function chase(fps: number, ms: number, start = { x: 90, y: -55 }): FollowTarget {
  const dt = 1000 / fps;
  let cam = { ...start };
  for (let t = 0; t < ms; t += dt) {
    const next = followStep(cam.x, cam.y, BODY, dt);
    if (next) cam = next;
  }
  return cam;
}

const gap = (p: FollowTarget): number => Math.hypot(BODY.x - p.x, BODY.y - p.y);

describe('the follow camera chases a body at the same speed on every machine', () => {
  it('lands in the dead zone within half a second at 144, 60 and 30 fps', () => {
    for (const fps of [144, 60, 30]) {
      const cam = chase(fps, 500);
      expect(gap(cam), `${fps} fps`).toBeLessThan(FOLLOW_DEAD_ZONE);
    }
  });

  it('arrives in the same wall-clock time at 120 fps and at 12 fps', () => {
    // The step is exponential in *time*: coarse frames land marginally faster,
    // but the camera must not take three times as long on a slow machine.
    const arrival = (fps: number): number => {
      const dt = 1000 / fps;
      let cam = { x: 90, y: -55 };
      for (let t = dt; t <= 5000; t += dt) {
        const next = followStep(cam.x, cam.y, BODY, dt);
        if (next) cam = next;
        if (gap(cam) < FOLLOW_DEAD_ZONE) return t;
      }
      return Infinity;
    };
    const fast = arrival(120);
    const slow = arrival(12);
    expect(fast).toBeLessThan(700);
    expect(slow).toBeLessThan(fast * 1.6);
    expect(slow).toBeGreaterThan(fast * 0.5);
  });

  it('still arrives on a device drawing two frames a second', () => {
    // A slow phone during a storm: dt is the tick's own, and the camera must
    // close a real fraction of the distance every step, not a token 16 %.
    const cam = chase(2, 2000);
    expect(gap(cam)).toBeLessThan(FOLLOW_DEAD_ZONE);
  });

  it('never overshoots the body it is holding', () => {
    let cam = { x: 130, y: -10 };
    let previous = gap(cam);
    for (let i = 0; i < 400; i += 1) {
      const next = followStep(cam.x, cam.y, BODY, 16.7);
      if (!next) break;
      cam = next;
      const now = gap(cam);
      expect(now).toBeLessThanOrEqual(previous);
      expect(now).toBeGreaterThanOrEqual(0);
      previous = now;
    }
    expect(gap(cam)).toBeLessThan(FOLLOW_DEAD_ZONE);
  });

  it('does not move at all inside the dead zone', () => {
    const near = { x: BODY.x + FOLLOW_DEAD_ZONE / 2, y: BODY.y };
    expect(followStep(near.x, near.y, BODY, 16.7)).toBeNull();
  });

  it('does nothing when no time has passed', () => {
    expect(followStep(0, 0, BODY, 0)).toBeNull();
  });

  it('closes 63 % of the distance in one time constant', () => {
    const cam = { x: BODY.x - 10, y: BODY.y };
    const next = followStep(cam.x, cam.y, BODY, FOLLOW_TAU_MS)!;
    expect(gap(next)).toBeCloseTo(3.7, 1);
  });
});
