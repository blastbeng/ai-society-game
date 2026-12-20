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
  /**
   * 0..1: how much of this light is the mean of the day rather than the instant.
   * Zero below the warp threshold, where the sky is drawn exactly where the sun is.
   */
  warp: number;
}

/** Below this altitude a body casts no usable shadow. */
export const SHADOW_MIN_ALTITUDE_DEG = 1.5;
/**
 * Within this many degrees of the zenith a light casts no *side* shadow.
 *
 * A sun overhead throws its shade straight down: there is no direction to draw,
 * and the azimuth of a point at the zenith is not a number the ephemeris can
 * give (the components it is computed from are both zero there, so the answer
 * swings through half a turn over a few minutes). Fading the shadow out over the
 * last eighteen degrees is both the true picture — the shade is a patch under
 * the feet — and the only way the map can be drawn without a shadow that spins
 * on the spot at noon.
 */
export const SHADOW_ZENITH_FADE_DEG = 18;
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
 * The ground run of a shadow, per unit of height: `1 / tan(altitude)`.
 *
 * The tangent is the whole of a shadow's geometry — how long a tree's shade is,
 * how far a cloud's shade is displaced, how much of the day a long exposure
 * accumulates — so it is written once. Below three degrees it stops growing: a
 * sun on the horizon throws an infinite shadow, which no screen can hold, and
 * the light is already too weak to leave one.
 */
export function shadeRun(altitudeDeg: number): number {
  return 1 / Math.tan((Math.max(3, altitudeDeg) * Math.PI) / 180);
}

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
  const runPerHeight = shadeRun(alt);
  if (!active) {
    return { active: false, length: 1, runPerHeight, dirX, dirY, angle: Math.atan2(dirY * 0.5, dirX), strength: 0 };
  }
  const length = Math.max(SHADOW_MIN_LENGTH, Math.min(SHADOW_MAX_LENGTH, runPerHeight));
  const overhead = Math.min(1, Math.max(0, (90 - alt) / SHADOW_ZENITH_FADE_DEG));
  const strength = Math.min(1, alt / 35) * overhead * (lunar ? 0.45 : 1);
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

const DEG = Math.PI / 180;

/**
 * The sky at warp: the light of these days, not of one instant.
 *
 * The ephemeris is exact at every instant, and at normal pace the picture is one
 * instant — that is what makes a sunrise a sunrise. But a day that lasts less
 * than a couple of minutes is no longer something the eye follows: at 32× a
 * ten-minute day is under nineteen seconds, so a point sample lands on a
 * nearly random hour every frame and the world strobes between noon and
 * midnight at the frame rate. That is not weather and not time, it is an
 * artefact of the sampler, and it hurts to look at.
 *
 * So as the pace rises the light of a frame is blended toward the **mean of the
 * day it is in** — the same single ephemeris, read as a long exposure instead of
 * a sample. The blend is `warp` in 0..1: at 0 nothing changes at all, at 1 the
 * picture is the whole day's light and cannot blink, because the mean of a day is
 * the same on every frame of that day. The sun the compass draws, the shadow the
 * map casts and the ambient the picture is graded with are the mean of the same
 * ephemeris, so the header and the ground still tell one story.
 *
 * What a long exposure does not have is a *direction*: a sun that crossed the
 * zenith all day left a ring, not an arrow. So the day's shade is a vector mean
 * (`meanLight`) whose length is what survives the exposure, and where almost
 * nothing survives the map draws no directional shadow rather than flipping one
 * about mid-season (see `minShadowRun`).
 */
export const SKY_WARP = Object.freeze({
  /**
   * A world day lasting at least this many real seconds is drawn as one instant:
   * at 1×–4× of the ten-minute day a day lasts 150–600 s and the sun visibly
   * crosses the sky, which is the whole beauty of a time-lapse; 8× (75 s) and
   * 16× (37.5 s) fade toward the day's mean.
   */
  clearDaySeconds: 90,
  /**
   * Below this many real seconds a day is shorter than the eye integrates, so the
   * light is the mean of the whole day. A day/night cycle shorter than ~20 s is a
   * flicker, not a cycle: at the ten-minute day that is 32× (18.75 s), one rung
   * above the fastest live rung (16×, 37.5 s, blend 0.75).
   */
  steadyDaySeconds: 20,
  /**
   * A day is sampled half-hourly when its mean is taken.
   *
   * Fine on purpose: at a high latitude a winter day is six hours long and loses
   * half an hour of it every frame at the top of the ladder, so a coarse grid
   * would make the day's mean light step as each sample crosses the horizon. The
   * cost is paid once per day and latitude (`dayExposure` remembers its answer),
   * not once per call.
   */
  samples: 48,
  /**
   * Below this day-long shade run (ground per unit of height) the sun spent the
   * day overhead: the exposure kept no direction, so the map draws no shadow
   * rather than pointing one at a ring. The band is wide because a day can be a
   * month away from the one before at a coarse pace (the renderer reaches
   * `MAX_SPEED` at most through an old snapshot, and a frame there is months):
   * a narrow band would turn the equator's equinox — the moment the day's shade
   * cancels — into a shadow that flips in one frame.
   */
  minShadowRun: 0.08,
  /** The run at which the day's shade is drawn at full strength again. */
  fullShadowRun: 0.45,
});

/**
 * How much of the light of a frame is the mean of the day, 0..1.
 *
 * The rule is written in the unit the eye uses — how many real seconds one
 * simulated day lasts — rather than in the multiplier, because that is what
 * decides whether a point sample is legible or an artefact. Between
 * `steadyDaySeconds` and `clearDaySeconds` the blend fades in linearly, so no rung
 * of the speed ladder makes the picture jump.
 */
export function skyWarpBlend(speed: number, minutesPerRealSecond: number): number {
  if (!Number.isFinite(speed) || speed <= 0) return 0;
  const rate = Math.max(0, minutesPerRealSecond) * speed;
  if (!Number.isFinite(rate) || rate <= 0) return 0;
  const daySeconds = (24 * 60) / rate;
  if (!(daySeconds < SKY_WARP.clearDaySeconds)) return 0;
  if (daySeconds <= SKY_WARP.steadyDaySeconds) return 1;
  return (SKY_WARP.clearDaySeconds - daySeconds) / (SKY_WARP.clearDaySeconds - SKY_WARP.steadyDaySeconds);
}

interface PointSky {
  sun: Ephemeris;
  moon: Ephemeris;
  sunUp: boolean;
  daylight: number;
  moonlight: number;
}

/** The sky at one instant, before anything is averaged. */
function pointSky(local: number, latitude: number, illum: number): PointSky {
  const sun = sunEphemeris(local, latitude);
  const moon = moonEphemeris(local, latitude);
  return {
    sun,
    moon,
    sunUp: sun.altitude > 0,
    daylight: daylightFactor(sun.altitude),
    moonlight: moonlightFactor(moon.altitude, illum),
  };
}

/** A light as a unit vector, so two instants of it can be mixed. */
function directionOf(e: Ephemeris): [number, number, number] {
  const alt = e.altitude * DEG;
  const az = e.azimuth * DEG;
  const flat = Math.cos(alt);
  return [flat * Math.sin(az), flat * Math.cos(az), Math.sin(alt)];
}

/** A light averaged over a window: where it stood, how strong it was, how much it lit. */
interface MeanLight {
  e: Ephemeris;
  /**
   * 0..1 — how much of a direction the window kept. Zero when the light circled
   * overhead and the shades cancelled: there is nothing to point a shadow at.
   */
  casts: number;
  /** The mean light the window laid on the ground, 0..1. */
  light: number;
}

/**
 * The mean of a light over a window, as a **shade vector**.
 *
 * The instants are not averaged as directions but as displacements — `1/tan(alt)`
 * across the ground, away from the azimuth — because that is the thing a shadow
 * is. Averaging unit directions breaks down exactly where the sun is highest: two
 * instants either side of the zenith are almost the same point of the sky but
 * their azimuths differ by half a turn, so the mean snaps across the map a few
 * times a season. Averaging the shade, a sun overhead contributes almost nothing
 * and the mean stays where the light actually fell, which is what a long exposure
 * of a sundial looks like.
 */
function meanLight(
  points: PointSky[],
  weight: (p: PointSky) => number,
  value: (p: PointSky) => number,
  eph: (p: PointSky) => Ephemeris,
  fallback: Ephemeris,
): MeanLight {
  let x = 0;
  let y = 0;
  let wsum = 0;
  let lsum = 0;
  for (const p of points) {
    const w = Math.max(0, weight(p));
    if (!(w > 0)) continue;
    const e = eph(p);
    const run = Math.min(SHADOW_MAX_LENGTH, shadeRun(e.altitude));
    const az = e.azimuth * DEG;
    x -= Math.sin(az) * run * w;
    y += Math.cos(az) * run * w;
    wsum += w;
    lsum += value(p) * w;
  }
  if (!(wsum > 0)) return { e: fallback, casts: 0, light: 0 };
  const light = lsum / wsum;
  const run = Math.hypot(x, y) / wsum;
  const casts = (run - SKY_WARP.minShadowRun) / (SKY_WARP.fullShadowRun - SKY_WARP.minShadowRun);
  if (!(run > 1e-4)) {
    // No direction survived: the mean sun is overhead, where an azimuth means
    // nothing, and the map will draw no shadow (see `casts`).
    return { e: { ...fallback, altitude: 90, up: 1 }, casts: 0, light };
  }
  return {
    e: {
      altitude: Math.atan2(1, run) / DEG,
      azimuth: ((Math.atan2(-x, y) / DEG) + 360) % 360,
      up: 1 / Math.hypot(1, run),
    },
    casts: Math.max(0, Math.min(1, casts)),
    light,
  };
}

/** What one day looked like, as one light. */
interface DayExposure {
  sun: MeanLight;
  moon: MeanLight;
}

/**
 * The mean of the local calendar day the clock is in.
 *
 * A day, not a sliding window: the mean of a day is the same number for every
 * frame of that day, which is exactly what makes the picture steady; a window
 * that slides would keep re-averaging and the light would breathe with it. The
 * day is sampled at twelve midpoints, so midnight is counted once and the mean
 * does not depend on which frame it is asked from. From one day to the next the
 * mean moves by a day of seasonal drift — a fraction of a degree — so the ladder
 * does not step.
 */
function dayExposure(local: number, latitude: number): DayExposure {
  const day = 24 * 60;
  const from = Math.floor(local / day) * day;
  /*
    The one light of one day over one latitude is the same answer for every frame
    of that day and every query of that frame — the map asks nine times a frame —
    so it is computed once. This is a memo of a pure function, not a record of the
    world: it holds nothing that is not derivable from the seed and the clock, and
    it is dropped, never truncated, when it grows past its size.
  */
  const key = `${from}|${latitude.toFixed(4)}`;
  const remembered = exposureMemo.get(key);
  if (remembered) return remembered;
  const points: PointSky[] = [];
  for (let i = 0; i < SKY_WARP.samples; i += 1) {
    const at = from + (day * (i + 0.5)) / SKY_WARP.samples;
    points.push(pointSky(at, latitude, moonIllumination(at)));
  }
  const middle = points[Math.floor(points.length / 2)];
  const out: DayExposure = {
    // The sun's share of a window is weighted by how much light it left
    // (`sin altitude`), so a day is its daylight and not a grey average of day and
    // night — a photograph of a day would be half black, a map is not.
    sun: meanLight(
      points,
      (p) => Math.max(0, Math.sin(p.sun.altitude * DEG)),
      (p) => p.daylight,
      (p) => p.sun,
      middle.sun,
    ),
    moon: meanLight(
      points,
      (p) => p.moonlight,
      (p) => p.moonlight,
      (p) => p.moon,
      middle.moon,
    ),
  };
  if (exposureMemo.size >= EXPOSURE_MEMO_MAX) exposureMemo.clear();
  exposureMemo.set(key, out);
  return out;
}

/** How many days' lights are remembered. A cache of a pure function, not state. */
const EXPOSURE_MEMO_MAX = 512;
const exposureMemo = new Map<string, DayExposure>();

/** Two lights blended by `k`, as directions: the shortest path between them, always a unit vector. */
function mixEphemeris(a: Ephemeris, b: Ephemeris, k: number): Ephemeris {
  if (!(k > 0)) return a;
  const [ax, ay, az] = directionOf(a);
  const [bx, by, bz] = directionOf(b);
  const x = ax + (bx - ax) * k;
  const y = ay + (by - ay) * k;
  const z = az + (bz - az) * k;
  const len = Math.hypot(x, y, z);
  if (!(len > 1e-6)) return b;
  const up = z / len;
  return {
    altitude: Math.asin(Math.max(-1, Math.min(1, up))) / DEG,
    azimuth: ((Math.atan2(x / len, y / len) / DEG) + 360) % 360,
    up,
  };
}

/** The phase of one instant, from the ephemeris alone. */
function instantPhase(local: number, sunUp: boolean, sun: Ephemeris, daylight: number): SkyPhase {
  if (!sunUp && sun.altitude > -9) return 'dawn';
  if (!sunUp && sun.altitude < -9 && sun.altitude > -18 && daylight === 0 && sun.azimuth < 180) return 'dawn';
  if (sunUp && sun.altitude < 12) return (local % (24 * 60)) / 60 < 12 ? 'dawn' : 'dusk';
  return sunUp ? 'day' : 'night';
}

/** The whole sky above one point of the map, at one simulated minute. */
export function skyState(totalMinutes: number, x: number, y: number, warp = 0): SkyState {
  const local = localMinutesAt(totalMinutes, x);
  const latitude = latitudeAt(y);
  const illum = moonIllumination(totalMinutes);
  const blend = Number.isFinite(warp) ? Math.max(0, Math.min(1, warp)) : 0;

  const point = pointSky(local, latitude, illum);
  const exposure = blend > 0 ? dayExposure(local, latitude) : null;
  const sun = exposure ? mixEphemeris(point.sun, exposure.sun.e, blend) : point.sun;
  const moon = exposure ? mixEphemeris(point.moon, exposure.moon.e, blend) : point.moon;
  const daylight = exposure ? point.daylight + (exposure.sun.light - point.daylight) * blend : point.daylight;
  const moonlight = exposure ? point.moonlight + (exposure.moon.light - point.moonlight) * blend : point.moonlight;
  const sunUp = sun.altitude > 0;
  const source: LightSource = sunUp ? 'sun' : moon.altitude > 0 && illum > MOON_SHADOW_MIN_ILLUMINATION ? 'moon' : 'none';
  const ambient = Math.min(1, Math.max(0.06, daylight + (1 - daylight) * moonlight * AMBIENT_MOON_GAIN));
  const instant = instantPhase(local, sunUp, sun, daylight);
  // A long exposure has no hour, it has the day it was taken in: once the day is
  // the light, the picture is day — and the header reads this same phase.
  const phase: SkyPhase = exposure && daylight >= 0.5 ? 'day' : instant;
  const geometry = sunUp
    ? shadowGeometry(sun.altitude, sun.azimuth, 1, false)
    : shadowGeometry(moon.altitude, moon.azimuth, moonlight, source === 'moon');
  const kept = exposure ? (1 - blend) + blend * (sunUp ? exposure.sun.casts : exposure.moon.casts) : 1;
  const strength = geometry.strength * kept;
  const shadow: ShadowGeometry = strength > 0.02
    ? { ...geometry, strength }
    : { ...geometry, strength: 0, active: false };
  return { local, sun, moon, moonIllumination: illum, moonlight, source, daylight, ambient, phase, shadow, warp: blend };
}
