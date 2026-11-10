import {
  daylightFactor, latitudeAt, localMinutesAt, moonEphemeris, moonIllumination, sunEphemeris,
  type Ephemeris,
} from '@ais/world';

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
  /** Unit direction of the shadow on the isometric ground, screen axes. */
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
  if (!active) {
    return { active: false, length: 1, dirX, dirY, angle: Math.atan2(dirY * 0.5, dirX), strength: 0 };
  }
  const length = Math.max(
    SHADOW_MIN_LENGTH,
    Math.min(SHADOW_MAX_LENGTH, 1 / Math.tan((Math.max(3, alt) * Math.PI) / 180)),
  );
  const strength = Math.min(1, alt / 35) * (lunar ? 0.45 : 1);
  return {
    active: true,
    length,
    dirX,
    dirY,
    angle: Math.atan2(dirY * 0.5, dirX),
    strength,
  };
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
  const ambient = Math.min(1, Math.max(0.06, daylight + (1 - daylight) * illum * 0.18));
  const phase: SkyPhase =
    !sunUp && sun.altitude > -9 ? 'dawn'
      : !sunUp && sun.altitude < -9 && sun.altitude > -18 && daylight === 0 && sun.azimuth < 180 ? 'dawn'
        : sunUp && sun.altitude < 12 ? (local % (24 * 60)) / 60 < 12 ? 'dawn' : 'dusk'
          : sunUp ? 'day' : 'night';
  const shadow = sunUp
    ? shadowGeometry(sun.altitude, sun.azimuth, 1, false)
    : shadowGeometry(moon.altitude, moon.azimuth, illum, source === 'moon');
  return { local, sun, moon, moonIllumination: illum, source, daylight, ambient, phase, shadow };
}
