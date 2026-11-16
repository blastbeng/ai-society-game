import { describe, expect, it } from 'vitest';
import { WORLD, worldTime } from '@ais/world';
import { DECK_SHADOW_MAX_RUN, SHADOW_MAX_LENGTH, deckShadow, skyLight, skyState, shadowGeometry } from '../src/render/sky';
import { screenToTile } from '../src/render/iso';
import { CLOUD_LAYER } from '../src/render/clouds';

const NOON = WORLD.MINUTES_PER_DAY / 2 - WORLD.EPOCH_MINUTES;
const MIDNIGHT = WORLD.MINUTES_PER_DAY - WORLD.EPOCH_MINUTES;

describe('shadows come from the ephemeris, per object', () => {
  it('points away from the light source on all eight compass directions', () => {
    for (let az = 0; az < 360; az += 45) {
      const g = shadowGeometry(35, az, 1, false);
      const rad = (az * Math.PI) / 180;
      // The shadow direction is the negative of the azimuth vector, flattened
      // into the isometric ground plane.
      expect(g.dirX).toBeCloseTo(-Math.sin(rad), 9);
      expect(g.dirY).toBeCloseTo(Math.cos(rad), 9);
      expect(g.dirX * Math.sin(rad) + g.dirY * -Math.cos(rad)).toBeLessThan(0.0001);
    }
    // Azimuth 0 = north: the shadow falls south, i.e. down-screen.
    const north = shadowGeometry(30, 0, 1, false);
    expect(north.dirY).toBeGreaterThan(0.9);
  });

  it('lengthens as the source drops and shortens at noon', () => {
    const noon = shadowGeometry(70, 180, 1, false);
    const afternoon = shadowGeometry(30, 250, 1, false);
    const sunset = shadowGeometry(6, 280, 1, false);
    expect(noon.length).toBeLessThan(afternoon.length);
    expect(afternoon.length).toBeLessThan(sunset.length);
    expect(sunset.length).toBeLessThanOrEqual(SHADOW_MAX_LENGTH);
    for (let alt = 2; alt < 80; alt += 1) {
      expect(shadowGeometry(alt + 1, 90, 1, false).length)
        .toBeLessThanOrEqual(shadowGeometry(alt, 90, 1, false).length + 1e-9);
    }
  });

  it('disappears when the source is below the horizon or the moon is new', () => {
    expect(shadowGeometry(-4, 90, 1, false).active).toBe(false);
    expect(shadowGeometry(30, 90, 0, true).active).toBe(false);
    expect(shadowGeometry(30, 90, 0.02, true).active).toBe(false);
    expect(shadowGeometry(30, 90, 1, false).active).toBe(true);
    // Lunar shadows are weaker than solar ones at the same altitude.
    expect(shadowGeometry(30, 90, 1, true).strength)
      .toBeLessThan(shadowGeometry(30, 90, 1, false).strength);
  });

  it('keeps opacity in 0..1 and never produces NaN', () => {
    for (let alt = -20; alt <= 90; alt += 1) {
      for (const lunar of [false, true]) {
        const g = shadowGeometry(alt, (alt * 7) % 360, 0.7, lunar);
        expect(Number.isFinite(g.length)).toBe(true);
        expect(Number.isFinite(g.dirX)).toBe(true);
        expect(Number.isFinite(g.angle)).toBe(true);
        expect(g.strength).toBeGreaterThanOrEqual(0);
        expect(g.strength).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('one voice for sky, compass, header and ground', () => {
  it('lights the world from the sun at noon and from the moon at night', () => {
    const noon = skyState(NOON + WORLD.MINUTES_PER_YEAR * 0.4, 100, 300);
    expect(noon.source).toBe('sun');
    expect(noon.daylight).toBeGreaterThan(0.9);
    expect(noon.shadow.active).toBe(true);
    expect(noon.phase).toBe('day');
    const midnight = skyState(MIDNIGHT + WORLD.MINUTES_PER_YEAR * 0.4, 100, 300);
    expect(midnight.source).not.toBe('sun');
    expect(midnight.daylight).toBe(0);
    expect(midnight.ambient).toBeLessThan(0.4);
  });

  it('has no shadow at midnight on a new moon and cold lunar shadows on a full one', () => {
    // `null`, not 0: the world's epoch is mid-year, so a tick near the start of
    // the year is a *negative* number of minutes and "not found" must not be
    // confused with "found at a small value".
    let newMoonNight: number | null = null;
    let fullMoonNight: number | null = null;
    for (let d = 0; d < 40; d++) {
      const base = d * WORLD.MINUTES_PER_DAY + MIDNIGHT;
      const p = skyState(base, 0, 0).moonIllumination;
      if (p < 0.03) newMoonNight = base;
      if (p > 0.97) fullMoonNight = base;
    }
    expect(newMoonNight).not.toBeNull();
    expect(fullMoonNight).not.toBeNull();
    expect(skyState(newMoonNight!, 0, 0).shadow.active).toBe(false);
    const full = skyState(fullMoonNight!, 0, 0);
    if (full.moon.altitude > 2) {
      expect(full.shadow.active).toBe(true);
      expect(full.shadow.strength).toBeLessThanOrEqual(0.45);
    }
  });

  it('moves the local clock, and therefore the light, with longitude', () => {
    const west = skyState(NOON, -2000, 0);
    const east = skyState(NOON, 2000, 0);
    expect(worldTime(east.local).hour).toBeGreaterThanOrEqual(worldTime(west.local).hour);
    expect(east.local).toBeGreaterThan(west.local);
  });

  it('keeps sun and moon mutually consistent over a whole day', () => {
    for (let m = 0; m < WORLD.MINUTES_PER_DAY; m += 15) {
      const s = skyState(m, 0, 0);
      expect(s.sun.altitude).toBeGreaterThanOrEqual(-90);
      expect(s.sun.altitude).toBeLessThanOrEqual(90);
      expect(s.moon.altitude).toBeGreaterThanOrEqual(-90);
      expect(s.moon.altitude).toBeLessThanOrEqual(90);
      expect(s.moonIllumination).toBeGreaterThanOrEqual(0);
      expect(s.moonIllumination).toBeLessThanOrEqual(1);
      expect(s.ambient).toBeGreaterThanOrEqual(0.05);
      expect(s.ambient).toBeLessThanOrEqual(1);
      if (s.sun.altitude > 0) expect(s.source).toBe('sun');
    }
  });
});

describe('the ground is lit by the moon that is actually up', () => {
  /** The first minute of the next 120 days that satisfies a predicate. */
  function minuteWhere(wants: (m: number) => boolean): number {
    for (let m = 0; m < 120 * WORLD.MINUTES_PER_DAY; m += 10) if (wants(m)) return m;
    throw new Error('no such minute');
  }

  it('a bright moon that has set lights nothing at all', () => {
    const minute = minuteWhere((m) => {
      const s = skyState(m, 0, 0);
      return s.sun.altitude < -8 && s.moon.altitude < -2 && s.moonIllumination > 0.5;
    });
    const sky = skyState(minute, 0, 0);
    expect(sky.moonlight).toBe(0);
    // The floor of the ambient, and not one photon from a moon below the ground.
    expect(sky.ambient).toBeCloseTo(0.06, 6);
    expect(sky.shadow.active).toBe(false);
  });

  it('a high full moon is the brightest night, and the interface reads the same light', () => {
    const full = minuteWhere((m) => {
      const s = skyState(m, 0, 0);
      return s.sun.altitude < -8 && s.moon.altitude > 25 && s.moonIllumination > 0.97;
    });
    const newMoon = minuteWhere((m) => {
      const s = skyState(m, 0, 0);
      return s.sun.altitude < -8 && s.moonIllumination < 0.03;
    });
    const bright = skyState(full, 0, 0);
    const dark = skyState(newMoon, 0, 0);
    expect(bright.moonlight).toBeGreaterThan(0.9);
    expect(bright.ambient).toBeGreaterThan(dark.ambient);
    expect(bright.source).toBe('moon');
    expect(bright.shadow.active).toBe(true);
    expect(dark.moonlight).toBe(0);
    expect(dark.ambient).toBeCloseTo(0.06, 6);
    // One source of truth: the ambient is the daylight plus the same moonlight,
    // and a body reads exactly this number for its eyes.
    expect(bright.ambient).toBeCloseTo(
      Math.min(1, Math.max(0.06, bright.daylight + (1 - bright.daylight) * bright.moonlight * 0.18)), 6,
    );
  });
});

/**
 * The deck's shade (session 47). A cloud hangs over a piece of ground; its shadow
 * is that ground point displaced by the source's altitude and azimuth. Before
 * this, the weather layer's shadows were screen-space sprites drifting on their
 * own paces at a fixed offset: they darkened the meadow in a place the sun had
 * not chosen, and they were invisible (measured: the layer's darkest pixel of
 * 1000 × 1600 was +1/255 — brightening only).
 */
describe('one answer to "which light is up?"', () => {
  it('names the sun whenever the sun is above the ground', () => {
    for (let m = 0; m < WORLD.MINUTES_PER_DAY; m += 5) {
      const sky = skyState(m + WORLD.MINUTES_PER_YEAR * 0.4, 0, 600);
      const light = skyLight(sky);
      if (sky.sun.altitude > 0) {
        expect(light).not.toBeNull();
        expect(light!.lunar).toBe(false);
        expect(light!.altitude).toBe(sky.sun.altitude);
        expect(light!.azimuth).toBe(sky.sun.azimuth);
      } else if (sky.source === 'moon') {
        expect(light!.lunar).toBe(true);
        expect(light!.altitude).toBe(sky.moon.altitude);
      } else {
        expect(light).toBeNull();
      }
    }
  });

  it('lays the deck\'s shade from the sun in daylight, never from a moon that is down', () => {
    // The defect this guards (session 47): the deck asked the sky for
    // `moonlight` whatever the source, so at eleven in the morning every cloud
    // passed over the meadow without a shadow, and the layer's darkest pixel of
    // a whole frame was +1/255 — a *brightening*.
    for (const hour of [8, 11, 15]) {
      const sky = skyState(WORLD.MINUTES_PER_DAY * 0.55 + hour * 60, 0, 600);
      if (sky.sun.altitude <= 8) continue;
      expect(skyLight(sky)!.lunar).toBe(false);
      const shade = deckShadow(sky.shadow, CLOUD_LAYER.DECK_PX);
      expect(shade.active).toBe(true);
      expect(shade.strength).toBeGreaterThan(0.2);
      expect(Math.hypot(shade.x, shade.y)).toBeGreaterThan(CLOUD_LAYER.DECK_PX * 0.15);
    }
  });
});

describe('the shade of the deck is where the sun puts it', () => {
  // The drawing's own deck height, not a number of the test's: the rule the
  // tests check is `height / tan(altitude)`, and the height is a parameter.
  const DECK = CLOUD_LAYER.DECK_PX;
  /** The walk across the ground, in tiles — the projection undone. */
  const ground = (s: { x: number; y: number }): { x: number; y: number } => screenToTile(s.x, s.y);

  it('is under the cloud at the zenith and longest at sunrise', () => {
    const zenith = deckShadow(shadowGeometry(90, 180, 1, false), DECK);
    expect(zenith.active).toBe(true);
    expect(Math.hypot(zenith.x, zenith.y)).toBeLessThan(1e-9);
    const high = ground(deckShadow(shadowGeometry(60, 180, 1, false), DECK));
    const low = ground(deckShadow(shadowGeometry(20, 180, 1, false), DECK));
    const dawn = ground(deckShadow(shadowGeometry(6, 180, 1, false), DECK));
    expect(Math.hypot(high.x, high.y)).toBeLessThan(Math.hypot(low.x, low.y));
    expect(Math.hypot(low.x, low.y)).toBeLessThan(Math.hypot(dawn.x, dawn.y));
    // 1/tan is the rule, the deck height is the only scale in it, and a tile is
    // 32 of the drawing's ground pixels.
    expect(Math.hypot(high.x, high.y) * 32).toBeCloseTo(DECK / Math.tan((60 * Math.PI) / 180), 6);
  });

  it('runs away from the source, on the geometer\'s own projection', () => {
    for (let az = 0; az < 360; az += 15) {
      const s = deckShadow(shadowGeometry(35, az, 1, false), DECK);
      const g = shadowGeometry(35, az, 1, false);
      // The displacement is the one `shadowGeometry` names, projected by `iso`
      // and nothing else: no second bearing, no second squash. Undoing the
      // projection must give exactly the ground walk back.
      const back = screenToTile(s.x, s.y);
      expect(back.x).toBeCloseTo((g.dirX * g.runPerHeight * DECK) / 32, 9);
      expect(back.y).toBeCloseTo((g.dirY * g.runPerHeight * DECK) / 32, 9);
      // And away from the sun: the offset points against the azimuth's own
      // ground vector (the shadow is behind the cloud, never towards the light).
      expect(back.x * Math.sin((az * Math.PI) / 180) - back.y * Math.cos((az * Math.PI) / 180)).toBeLessThan(0);
    }
  });

  it('is on one side of its cloud before noon and the other side after it', () => {
    // The same altitude, the sun mirrored across the meridian: the shade of the
    // same cloud is mirrored across it too — in the *world*, which is what a
    // mirrored sun means. (On the screen the mirror is a diagonal one: that is
    // the projection, not a second rule.)
    const morning = deckShadow(shadowGeometry(25, 100, 1, false), DECK);
    const afternoon = deckShadow(shadowGeometry(25, 260, 1, false), DECK);
    const mw = screenToTile(morning.x, morning.y);
    const aw = screenToTile(afternoon.x, afternoon.y);
    expect(mw.x).toBeCloseTo(-aw.x, 9);
    expect(mw.y).toBeCloseTo(aw.y, 9);
    // And on the screen they are two different places, both off the cloud: a
    // fixed offset could not do this, and neither could a rotated one.
    expect(Math.abs(morning.x) + Math.abs(afternoon.x)).toBeGreaterThan(DECK);
  });

  it('stops growing when the light is too weak to leave one', () => {
    const low = deckShadow(shadowGeometry(3, 90, 1, false), DECK);
    const walk = ground(low);
    expect(Math.hypot(walk.x, walk.y) * 32).toBeCloseTo(DECK_SHADOW_MAX_RUN * DECK, 6);
    // Strength follows the altitude, so a shade at three degrees is already
    // nearly nothing — the cap is the drawing's, the fading is the light's.
    expect(low.strength).toBeLessThan(deckShadow(shadowGeometry(35, 90, 1, false), DECK).strength);
  });

  it('is nothing when there is no source above the ground', () => {
    expect(deckShadow(shadowGeometry(-4, 90, 1, false), DECK)).toEqual({ active: false, x: 0, y: 0, strength: 0 });
    expect(deckShadow(shadowGeometry(30, 90, 0, true), DECK)).toEqual({ active: false, x: 0, y: 0, strength: 0 });
    // A lunar shade is weaker than a solar one at the same height.
    expect(deckShadow(shadowGeometry(30, 90, 1, true), DECK).strength)
      .toBeLessThan(deckShadow(shadowGeometry(30, 90, 1, false), DECK).strength);
  });

  it('agrees with the sky: the offset follows the hour of a real day', () => {
    // A whole day at a mid latitude: the shade must swing from one side of the
    // cloud to the other, and pass through (nearly) nothing at the sun's
    // highest point.
    let minLen = Infinity;
    let maxLeft = 0;
    let maxRight = 0;
    for (let m = 0; m < WORLD.MINUTES_PER_DAY; m += 5) {
      const sky = skyState(m + WORLD.MINUTES_PER_YEAR * 0.2, 0, 1200);
      if (sky.sun.altitude <= 0) continue;
      const s = deckShadow(sky.shadow, DECK);
      minLen = Math.min(minLen, Math.hypot(s.x, s.y));
      maxLeft = Math.min(maxLeft, s.x);
      maxRight = Math.max(maxRight, s.x);
    }
    expect(minLen).toBeLessThan(DECK * 0.6);
    expect(maxLeft).toBeLessThan(-DECK);
    expect(maxRight).toBeGreaterThan(DECK);
  });
});
