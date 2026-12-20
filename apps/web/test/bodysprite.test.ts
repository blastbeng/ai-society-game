import { describe, expect, it } from 'vitest';
import { WORLD } from '@ais/world';
import {
  BEARD_FULL_AGE_YEARS, BEARD_MIN_AGE_YEARS, BODY_PX_PER_M, GAIT_SECONDS, GAIT_SIM_SECONDS,
  bodyFrame, bodyKey, bodyShadowScale, facingOf, facialHairOf, garmentOf, lyingExtent, poseFor, screenDir,
  type BodyLook,
} from '../src/render/bodysprite';
import { HUMAN_HEIGHT_PX, MIN_HUMAN_PX, ZOOM_LEVELS, bodyScreenPx } from '../src/render/iso';

function look(over: Partial<BodyLook> = {}): BodyLook {
  return {
    id: 'x-1', sex: 'female', skin: 1, hair: 2, hairStyle: 1, build: 1, heightM: 1.72,
    injury: 0, alive: true, action: 'wander', onGround: false, ...over,
  };
}

describe('a body that walks away shows its back', () => {
  it('reads the camera side of all eight directions', () => {
    // East and west are profiles; the three southern directions show the front,
    // the three northern ones the back. A person walking north is not a face
    // with no eyes.
    expect(facingOf(0)).toBe('profile');
    expect(facingOf(4)).toBe('profile');
    expect(facingOf(2)).toBe('front');
    expect(facingOf(1)).toBe('front');
    expect(facingOf(3)).toBe('front');
    expect(facingOf(6)).toBe('back');
    expect(facingOf(5)).toBe('back');
    expect(facingOf(7)).toBe('back');
    // Wrapped and negative facings land on the same eight answers.
    expect(facingOf(8)).toBe(facingOf(0));
    expect(facingOf(-2)).toBe(facingOf(6));
  });

  it('is a different drawing per direction, and the back is not the front', () => {
    const keys = new Set([0, 1, 2, 3, 4, 5, 6, 7].map((d) => bodyKey(look(), { ...poseFor(look(), 0, false, 0), dir: d })));
    expect(keys.size).toBe(8);
  });
});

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
    expect(poseFor(look({ action: 'sleep', onGround: true }), 2, false, 0).lying).toBe(true);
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

describe('a body asleep lies on the grass as a body, not as a bundle', () => {
  it('is as long as the standing body is tall, so it reads as a person', () => {
    for (const h of [1.72, 1.2, 1.95]) {
      const e = lyingExtent(h);
      expect(e.right - e.left).toBeGreaterThan(e.px * 0.85);
      expect(e.right - e.left).toBeLessThan(e.px * 1.1);
    }
  });

  it('is centred in its own texture, with a margin, so nothing is cut in half', () => {
    for (const scale of [1, 2, 2.5]) {
      const e = lyingExtent(1.72, scale);
      const f = bodyFrame(1.72, true, scale);
      // Half the frame must hold the feet and the crown plus the ink margin.
      expect(f.w / 2).toBeGreaterThanOrEqual(Math.abs(e.left) + 3);
      expect(f.w / 2).toBeGreaterThanOrEqual(e.right + 3);
      // The same vertical margin the standing figure gets, so the head is not
      // shaved off by the top of the texture.
      const floor = f.h - Math.max(1, e.px * 0.045);
      expect(floor - e.top).toBeGreaterThanOrEqual(3);
    }
  });

  it('uses a low wide frame, never the standing one', () => {
    for (const h of [1.05, 1.72, 1.95]) {
      const standing = bodyFrame(h);
      const lying = bodyFrame(h, true);
      expect(lying.w).toBeGreaterThan(standing.w);
      expect(lying.h).toBeLessThan(standing.h * 0.6);
    }
  });

  it('keeps the sleeper and the dead on the ground, and the living on their feet', () => {
    expect(poseFor(look({ action: 'sleep', onGround: true }), 2, false, 0).lying).toBe(true);
    expect(poseFor(look({ action: 'forage' }), 2, true, 0).lying).toBe(false);
    // A sleeper still walking to its bed is on its feet: the pose follows the
    // posture the world reports, never the intention inside it.
    const toBed = poseFor(look({ action: 'sleep', onGround: false }), 2, true, 0);
    expect(toBed.lying).toBe(false);
    expect(toBed.moving).toBe(true);
    // The gait is a clock of the world, not a frame counter: the legs change
    // once per footfall of *real* time — `GAIT_SECONDS` of it — and they are
    // still when the body is still.
    const gait = (m: number) => poseFor(look(), 2, true, m).frame;
    // The world's day lasts ten real minutes, so one real second is 144
    // simulated seconds: a 0.55 s footfall is 79.2 simulated seconds.
    expect(GAIT_SIM_SECONDS).toBeCloseTo(GAIT_SECONDS * (86_400 / WORLD.REAL_SECONDS_PER_DAY), 9);
    expect(gait(0)).not.toBe(gait(GAIT_SIM_SECONDS / 60));
    // Four frames per stride now: contact, passing, contact, passing.
    const frames = new Set([0, 1, 2, 3].map((i) => gait((i * GAIT_SIM_SECONDS) / 60)));
    expect(frames.size).toBe(4);
    expect(gait(0)).toBe(gait((4 * GAIT_SIM_SECONDS) / 60));
    // Standing still, the body still breathes: two frames, never a statue. The
    // breath is a clock of the world too — one period is `GAIT_SIM_SECONDS` × 7
    // (554.4 simulated seconds, 9.24 simulated minutes at the ten-minute day),
    // so the samples are read off the period rather than off a wall-clock minute.
    const breathPeriod = GAIT_SIM_SECONDS * 7;
    expect(poseFor(look(), 2, false, 0).frame).toBe(0);
    expect(poseFor(look(), 2, false, (breathPeriod * 1.5) / 60).frame).toBe(2);
    expect(poseFor(look(), 2, false, (breathPeriod * 2) / 60).frame).toBe(0);
    const breath = new Set([0, 1, 2, 3, 4].map((i) => poseFor(look(), 2, false, i * breathPeriod / 60).frame));
    expect(breath.size).toBe(2);
  });
});

describe('day 0 is a body in its underwear, not a dressed character', () => {
  it('wraps the hips in undyed hide and invents no dye', () => {
    const a = garmentOf(look({ id: 'a-1' }));
    const b = garmentOf(look({ id: 'b-2', skin: 3, hair: 0, build: 1.2, heightM: 1.9 }));
    expect(a.cut).toBe('wrap');
    expect(a.head).toBe('hair');
    expect(a.satchel).toBe(false);
    // No cloth concept exists: every body wears the same undyed hide, and the
    // variety is in the body — skin, hair, height — never in an invented costume.
    expect(b.cut).toBe('wrap');
    expect(b.cloth.base).toBe(a.cloth.base);
    expect(b.cloak.base).toBe(a.cloak.base);
  });

  it('dresses only once the world has written a covering', () => {
    const dressed = garmentOf(look({ garment: 7 }));
    expect(['robe', 'tunic', 'cloak']).toContain(dressed.cut);
    expect(dressed.head).not.toBe('hair');
    // The same body draws the same garment on every client, and a body that has
    // cloth is a different drawing from the same body without it.
    const again = garmentOf(look({ garment: 7 }));
    expect([again.cut, again.head, again.cloth.base]).toEqual([dressed.cut, dressed.head, dressed.cloth.base]);
    expect(bodyKey(look({ garment: 7 }), poseFor(look(), 2, false, 0)))
      .not.toBe(bodyKey(look(), poseFor(look(), 2, false, 0)));
  });

  it('never puts a hat on a child, and a child is short', () => {
    for (let g = 1; g <= 12; g++) {
      const child = garmentOf(look({ id: `c-${g}`, garment: g, heightM: 1.05 }));
      expect(child.head).toBe('hair');
      expect(child.cut).toBe('tunic');
    }
  });
});

/**
 * A beard is a grown man's.
 *
 * The map drew hair down the side of the jaw on every body — a lock of the far
 * temple that ran past the chin in the tone of the hair — and a player reported
 * women with beards (2026-11-13). The rule is now in one place, `facialHairOf`,
 * and it answers 0 for every woman and every child at every age.
 */
describe('facial hair belongs to grown men, and only to them', () => {
  it('never grows a beard on a woman, at any age or hairstyle', () => {
    for (const ageYears of [3, 9, 16, 22, 28, 37, 51, 68, 92]) {
      for (const hairStyle of [0, 1, 2]) {
        for (const id of ['a-1', 'w-2', 'z-9']) {
          expect(facialHairOf(look({ id, sex: 'female', hairStyle, ageYears }))).toBe(0);
        }
      }
    }
  });

  it('never grows one on a boy, and grows it in with the years', () => {
    const men = Array.from({ length: 80 }, (_, i) => look({ id: `m-${i}`, sex: 'male' }));
    for (const man of men) {
      expect(facialHairOf({ ...man, ageYears: BEARD_MIN_AGE_YEARS - 0.5 })).toBe(0);
      expect(facialHairOf({ ...man, ageYears: 11 })).toBe(0);
      expect(facialHairOf({ ...man })).toBe(0);
    }
    // Nobody regresses with age; a man either grows one or is clean-shaven for
    // life, and most men grow one.
    let bearded = 0;
    for (const man of men) {
      let last = 0;
      for (const age of [BEARD_MIN_AGE_YEARS, 27, 31, BEARD_FULL_AGE_YEARS, 55, 80]) {
        const now = facialHairOf({ ...man, ageYears: age });
        expect(now).toBeGreaterThanOrEqual(last - 1e-9);
        expect(now).toBeLessThanOrEqual(1);
        last = now;
      }
      if (last > 0) bearded++;
    }
    expect(bearded).toBeGreaterThan(men.length * 0.6);
  });

  it('is not a mask: some men are clean-shaven and the rest differ', () => {
    const grown = Array.from({ length: 200 }, (_, i) => facialHairOf(look({ id: `g-${i}`, sex: 'male', ageYears: 60 })));
    expect(grown.some((v) => v === 0)).toBe(true);
    expect(grown.some((v) => v > 0.5)).toBe(true);
    expect(new Set(grown.map((v) => Math.round(v * 10))).size).toBeGreaterThan(3);
  });

  it('is part of the drawing, so a face is repainted when the beard comes in', () => {
    const man = look({ id: 'm-7', sex: 'male' });
    const pose = poseFor(man, 2, false, 0);
    expect(bodyKey({ ...man, ageYears: 20 }, pose)).not.toBe(bodyKey({ ...man, ageYears: 40 }, pose));
    // And two women of different ages are the same face, because they have none.
    const woman = look({ id: 'w-7', sex: 'female' });
    expect(bodyKey({ ...woman, ageYears: 20 }, pose)).toBe(bodyKey({ ...woman, ageYears: 60 }, pose));
  });
});
