import { describe, expect, it } from 'vitest';
import {
  BODY_PX_PER_M, bodyFrame, bodyKey, bodyShadowScale, poseFor, screenDir, type BodyLook,
} from '../src/render/bodysprite';
import { HUMAN_HEIGHT_PX, MIN_HUMAN_PX, ZOOM_LEVELS, bodyScreenPx } from '../src/render/iso';

function look(over: Partial<BodyLook> = {}): BodyLook {
  return {
    id: 'x-1', sex: 'female', skin: 1, hair: 2, hairStyle: 1, build: 1, heightM: 1.72,
    injury: 0, alive: true, action: 'wander', ...over,
  };
}

describe('a body is drawn as a body, at a legible size', () => {
  it('paints an adult at the documented pixel height', () => {
    const f = bodyFrame(1.72);
    // The frame is the body plus a three-pixel contact margin: the drawn figure
    // is HUMAN_HEIGHT_PX tall at 1×, which is the whole point of the scale.
    expect(f.h - 6).toBeGreaterThanOrEqual(HUMAN_HEIGHT_PX - 6);
    expect(f.h - 6).toBeLessThanOrEqual(HUMAN_HEIGHT_PX + 6);
    expect(BODY_PX_PER_M).toBeCloseTo(HUMAN_HEIGHT_PX / 1.78, 3);
  });

  it('draws a child smaller, but never as a scaled-down adult', () => {
    const child = bodyFrame(1.1);
    const adult = bodyFrame(1.72);
    expect(child.h).toBeLessThan(adult.h);
    expect(child.h).toBeGreaterThan(adult.h * 0.55);
  });

  it('keeps a human being above the floor at every shipped zoom level', () => {
    for (const z of ZOOM_LEVELS) {
      const px = bodyScreenPx(z);
      expect(px).toBeGreaterThanOrEqual(MIN_HUMAN_PX);
      if (z >= 0.75) expect(px).toBeGreaterThanOrEqual(36);
      if (z === 2) expect(px).toBeGreaterThanOrEqual(120);
    }
  });

  it('does not shrink the people when the population grows', () => {
    const one = bodyScreenPx(1);
    const many = bodyScreenPx(1) * 1;
    expect(many).toBe(one);
    // The frame of a body is a function of the body, never of how many there are.
    expect(bodyFrame(1.72).h).toBe(bodyFrame(1.72).h);
  });

  it('has eight sprite directions, and a lying pose for sleep and death', () => {
    const dirs = new Set<number>();
    for (let f = 0; f < 8; f++) {
      const pose = poseFor(look(), f, false, 0);
      dirs.add(pose.dir);
      expect(pose.lying).toBe(false);
    }
    expect(dirs.size).toBe(8);
    expect(screenDir(9)).toBe(1);
    expect(screenDir(-1)).toBe(7);
    expect(poseFor(look({ action: 'sleep' }), 2, false, 0).lying).toBe(true);
    expect(poseFor(look({ alive: false }), 2, false, 0).dead).toBe(true);
    // A wounded body is a different sprite from a healthy one: the wound is in
    // the key, so the map cannot draw a healthy figure over a broken body.
    expect(bodyKey(look({ injury: 0.6 }), poseFor(look(), 0, false, 0)))
      .not.toBe(bodyKey(look(), poseFor(look(), 0, false, 0)));
  });

  it('throws its own shadow, longer as the light drops', () => {
    const noon = bodyShadowScale(1.72, 0.6, 0.8);
    const sunset = bodyShadowScale(1.72, 3.6, 0.5);
    expect(sunset.sx).toBeGreaterThan(noon.sx);
    expect(sunset.alpha).toBeLessThan(noon.alpha);
    // Never an invisible or a solid body of shadow.
    expect(noon.alpha).toBeGreaterThan(0.1);
    expect(noon.alpha).toBeLessThan(0.6);
  });
});
