import {
  daylightFactor, latitudeAt, localMinutesAt, moonEphemeris, moonIllumination, moonlightFactor, sunEphemeris,
  type Ephemeris,
} from '@ais/world';
import { groundRunToScreen } from './iso';

/**
 * One ephemeris for the whole game. Sky, compass, header, shadows and the map
 * lighting all read this function: if the header says a thing, the ground does
 * the same thing. Nothing here knows about PixiJS, so it is testable.
 */
export interface ShadowGeometry {
  /** False when there is no source above the horizon to cast a shadow. */
  active: boolean;
  /** Shadow length in multiples of the object's footprint (1/tan(altitude)). */
  length: number;
  /**
   * The same ratio *unclamped*: ground distance per unit of height above the
   * ground. A sprite's length has to be bounded (`SHADOW_MAX_LENGTH` keeps a
   * sunset shadow inside the chunk margins), a shadow's ground *point* does not
   * — a thing at a height is displaced by exactly this. One tangent, two uses,
   * so the drawing's squash and the deck's offset can never disagree.
   */
  runPerHeight: number;
  /**
   * Unit direction of the shadow in the world's own axes (x east, y south):
   * across the ground, not across the screen. A sprite that is *rotated* needs
   * the angle below; a shadow that is *translated* must be projected by
   * `groundRunToScreen`, because the ground is squashed on the screen.
   */
  dirX: number;
  dirY: number;
  /** Rotation of a baked shadow sprite in radians. */
  angle: number;
  /** Opacity strength in 0..1. */
  strength: number;
}

export type LightSource = 'sun' | 'moon' | 'none';
export type SkyPhase = 'night' | 'dawn' | 'day' | 'dusk';

export interface SkyState {
  /** Local solar minutes at this place. */
  local: number;
  sun: Ephemeris;
  moon: Ephemeris;
  moonIllumination: number;
  /**
   * The light the moon puts on the ground, 0..1 — the same number the eyes of a
   * body read (`moonlightFactor` in `clock.ts`). Zero when the moon is down, so
   * a set moon can no longer light the map or the interface.
   */
  moonlight: number;
  source: LightSource;
  daylight: number;
  /** Ambient brightness of the ground, 0..1. */
  ambient: number;
  phase: SkyPhase;
  shadow: ShadowGeometry;
}

/** Below this altitude a body casts no usable shadow. */
export const SHADOW_MIN_ALTITUDE_DEG = 1.5;
/** Below this lunar illumination the moon casts nothing visible. */
export const MOON_SHADOW_MIN_ILLUMINATION = 0.08;
/** Shadow length is clamped so a sunset shadow stays inside the chunk margins. */
export const SHADOW_MAX_LENGTH = 4.2;
export const SHADOW_MIN_LENGTH = 0.5;
/**
 * What the moon adds to the ambient of the ground at full strength. Small on
 * purpose: a moonlit night is *readable*, not day. It is the ambient's share of
 * the same `moonlight` the eyes use, so the ground and the vision never disagree.
 */
export const AMBIENT_MOON_GAIN = 0.18;

/**
 * The shadow of an object points away from its light source: opposite the
 * azimuth, and longer the lower the source is.
 */
export function shadowGeometry(
  altitudeDeg: number,
  azimuthDeg: number,
  illumination: number,
  lunar: boolean,
): ShadowGeometry {
  const alt = altitudeDeg;
  const active = alt > SHADOW_MIN_ALTITUDE_DEG && illumination > MOON_SHADOW_MIN_ILLUMINATION;
  const dirX = -Math.sin((azimuthDeg * Math.PI) / 180);
  const dirY = Math.cos((azimuthDeg * Math.PI) / 180);
  const runPerHeight = 1 / Math.tan((Math.max(3, alt) * Math.PI) / 180);
  if (!active) {
    return { active: false, length: 1, runPerHeight, dirX, dirY, angle: Math.atan2(dirY * 0.5, dirX), strength: 0 };
  }
  const length = Math.max(SHADOW_MIN_LENGTH, Math.min(SHADOW_MAX_LENGTH, runPerHeight));
  const strength = Math.min(1, alt / 35) * (lunar ? 0.45 : 1);
  return {
    active: true,
    length,
    runPerHeight,
    dirX,
    dirY,
    angle: Math.atan2(dirY * 0.5, dirX),
    strength,
  };
}

export interface DeckShadow {
  active: boolean;
  /** Screen offset of the shadow from the point straight under its cloud, 1×. */
  x: number;
  y: number;
  strength: number;
}

/**
 * Longest run of a deck's shadow, in deck heights. A sun two degrees over the
 * horizon throws a shadow twenty-eight decks long, which is a number no screen
 * can hold and no eye can see: below about five degrees the light is already
 * too weak to leave one, so the run stops here instead of running to infinity.
 */
export const DECK_SHADOW_MAX_RUN = 12;

/**
 * Where the shadow of something hanging `deckPx` over the ground lands, in
 * screen pixels at 1×, relative to the point straight below it.
 *
 * A shadow cast from a height is a **translation** on the ground plane: the
 * thing is displaced by its height over the tangent of the source's altitude,
 * away from the source's azimuth. Both numbers come from the one ephemeris
 * (`shadowGeometry`, whose `runPerHeight` is this very tangent) and the one
 * projection (`groundRunToScreen`), so a cloud's shadow, a tree's shadow and
 * the compass cannot tell three stories: at the zenith the offset is zero, at
 * sunrise it is longest, and it walks round with the source through the day.
 *
 * It takes the geometry the sky has *already* chosen (`SkyState.shadow`), not
 * an altitude and an azimuth of its own. That is deliberate: once this function
 * was handed `sky.moonlight` for every source, so a deck in broad daylight
 * computed its shade from a moon that was not up and laid none at all — a
 * second reading of the same numbers, which is how two readings disagree. There
 * is exactly one source of light per instant, the sky says which (`source`,
 * `shadow`), and the shade is that answer.
 *
 * The height is the *drawing's* deck height in screen pixels, not a physical
 * altitude: this projection compresses height (a 12 m terrace is 20 px while a
 * 4 m tile is 32 px across), so a metre means one thing on the ground and
 * another in the air. The deck and its shadow share the drawn height, and the
 * rule `height / tan(altitude)` is the same one `shadowGeometry.length` applies
 * to a drawn footprint.
 */
export function deckShadow(g: ShadowGeometry, deckPx: number): DeckShadow {
  if (!g.active) return { active: false, x: 0, y: 0, strength: 0 };
  const run = Math.min(DECK_SHADOW_MAX_RUN, g.runPerHeight) * deckPx;
  // A walk on the ground, projected by the one projection: the shade of a cloud
  // in the north is drawn shorter than the same shade in the east, exactly as a
  // road running north is.
  const p = groundRunToScreen(g.dirX, g.dirY, run);
  return { active: true, x: p.x, y: p.y, strength: g.strength };
}

/**
 * The one light that is actually above the ground, in world terms — or nothing.
 *
 * The sky already answers "which light is up?" once (`SkyState.source`). Any
 * caller that wants a direction must ask this function instead of writing
 * `sun.altitude > 0 ? sun : moon` again: that expression was written three
 * times in the renderer, and one of the three was wrong (it shaded the cloud
 * deck with the moon at noon). A source below the horizon is not a dimmer sun,
 * it is no source at all.
 */
export interface SkyLight {
  azimuth: number;
  altitude: number;
  lunar: boolean;
}

export function skyLight(sky: SkyState): SkyLight | null {
  if (sky.source === 'sun') return { azimuth: sky.sun.azimuth, altitude: sky.sun.altitude, lunar: false };
  if (sky.source === 'moon') return { azimuth: sky.moon.azimuth, altitude: sky.moon.altitude, lunar: true };
  return null;
}

/** The whole sky above one point of the map, at one simulated minute. */
export function skyState(totalMinutes: number, x: number, y: number): SkyState {
  const local = localMinutesAt(totalMinutes, x);
  const latitude = latitudeAt(y);
  const sun = sunEphemeris(local, latitude);
  const moon = moonEphemeris(local, latitude);
  const illum = moonIllumination(totalMinutes);
  const sunUp = sun.altitude > 0;
  const source: LightSource = sunUp ? 'sun' : moon.altitude > 0 && illum > MOON_SHADOW_MIN_ILLUMINATION ? 'moon' : 'none';
  const daylight = daylightFactor(sun.altitude);
  // The moon lights the ground only while it is above it, and by the same
  // function the eyes read: what the sky says is bright is what a body can see.
  const moonlight = moonlightFactor(moon.altitude, illum);
  const ambient = Math.min(1, Math.max(0.06, daylight + (1 - daylight) * moonlight * AMBIENT_MOON_GAIN));
  const phase: SkyPhase =
    !sunUp && sun.altitude > -9 ? 'dawn'
      : !sunUp && sun.altitude < -9 && sun.altitude > -18 && daylight === 0 && sun.azimuth < 180 ? 'dawn'
        : sunUp && sun.altitude < 12 ? (local % (24 * 60)) / 60 < 12 ? 'dawn' : 'dusk'
          : sunUp ? 'day' : 'night';
  const shadow = sunUp
    ? shadowGeometry(sun.altitude, sun.azimuth, 1, false)
    // A lunar shadow is cast by the light that reaches the ground, so a moon
    // still under the horizon casts nothing and a rising one fades in.
    : shadowGeometry(moon.altitude, moon.azimuth, moonlight, source === 'moon');
  return { local, sun, moon, moonIllumination: illum, moonlight, source, daylight, ambient, phase, shadow };
}
