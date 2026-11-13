import { mulberry32 } from './paint';

/**
 * The geometry of a stone, in one place.
 *
 * A boulder is drawn from an irregular outline, and that same outline is what
 * its shadow and its contact with the ground must be derived from: the visible
 * rock, the darkness under it and the point it stands on are one shape, not
 * three guesses. Keeping the polygon here — free of the canvas — is what lets a
 * test assert that a rock really touches its tile.
 */
export const BOULDER_W = 46;
export const BOULDER_H = 34;
/** Horizontal centre of the stone inside its own frame. */
export const BOULDER_CX = 26;
/** Vertical centre of the outline before it is normalised to the base. */
export const BOULDER_CY = BOULDER_H * 0.62;
/** Transparent margin left under a stone, in texture pixels. One pixel keeps
 * the anti-aliased edge inside the frame; anything more is a gap between the
 * rock and the ground it stands on. */
export const BOULDER_BASE_PAD = 1;
/** Half the stone's breadth: the radius its shadow reaches out from the foot
 * when it stretches away from a low light. */
export const BOULDER_FOOT_RADIUS = BOULDER_W / 2;
/** Atlas frame of a boulder, and of a pebble (drawn at 0.22). */
export const BOULDER_FRAME = { w: 52, h: 44 } as const;
export const PEBBLE_SCALE = 0.22;
export const PEBBLE_FRAME = { w: 14, h: 10 } as const;

/**
 * The stoneshape of a variant: a keystone stands, a slab lies, and a few lean
 * the way a stone half out of the ground does.
 *
 * The ratios are deterministic in the variant index — a stone is the same
 * stone on every client — and they stay inside the margins the atlas frame is
 * tested against (the widest stone never spills its frame, the tallest never
 * climbs out of its top). Modest on purpose: the irregularity of the outline
 * itself does the rest.
 */
function stoneShape(variant: number): { ax: number; ay: number; dx: number } {
  const rnd = mulberry32(511 + variant * 3487);
  return {
    ax: 0.88 + rnd() * 0.1,
    ay: 0.52 + rnd() * 0.95,
    dx: (rnd() - 0.5) * 2.4,
  };
}

/** The outline of a stone: `scale` 1 for a boulder, ~0.22 for a pebble. */
export function boulderOutline(variant: number, scale = 1): Array<[number, number]> {
  const rnd = mulberry32(67867967 + variant * 89);
  const { ax, ay, dx } = stoneShape(variant);
  const pts: Array<[number, number]> = [];
  const n = 11;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = (BOULDER_W / 2) * (0.68 + rnd() * 0.34);
    pts.push([
      (BOULDER_CX + dx + Math.cos(a) * r * ax) * scale,
      (BOULDER_CY + Math.sin(a) * r * 0.48 * ay) * scale,
    ]);
  }
  return pts;
}

/**
 * How far the outline must drop for its lowest point to sit on the floor of a
 * `height`-tall frame.
 *
 * A sprite is anchored at its foot, so art baked with a transparent margin
 * under it hangs that margin above the tile: the rock stands in the air and its
 * shadow, drawn at the tile, comes loose underneath it. This is the bug that
 * made boulders look like they were floating.
 */
export function boulderBaseShift(variant: number, scale: number, height: number): number {
  let lowest = -Infinity;
  for (const [, y] of boulderOutline(variant, scale)) if (y > lowest) lowest = y;
  return height - BOULDER_BASE_PAD - lowest;
}

/**
 * The stone's ground footprint: its outline flattened into the isometric plane
 * (2:1, then `squash`) around the line where it meets the ground. This is the
 * shape of the shadow, centred on the point the rock stands on — so the shadow
 * covers the feet instead of sliding away from them.
 */
export function boulderFootprint(variant: number, squash = 0.55): Array<[number, number]> {
  return boulderOutline(variant).map(
    ([x, y]): [number, number] => [x, (y - BOULDER_CY) * squash],
  );
}

/** How much a stone shadow stretches per unit of shadow length. */
export const ROCK_SHADOW_STRETCH = 0.55;
/** Frame of the baked stone shadow: wide enough for the widest outline plus its
 * blur, tall enough for the squashed footprint plus its blur. */
export const ROCK_SHADOW_FRAME = { w: 60, h: 28 } as const;
/** Flattening of the baked footprint when it is drawn (the bake is already
 * isometric). */
export const ROCK_SHADOW_FLATTEN = 0.9;

export interface ShadowPose {
  x: number;
  y: number;
  /** Radians, along the ground direction the shadow falls. */
  rotation: number;
  scaleX: number;
  scaleY: number;
}

/** How much a crown's shade stretches per unit of shadow length. */
export const TREE_SHADOW_STRETCH = 1.15;
/** How flat a crown footprint is drawn on the 2:1 ground plane. */
export const TREE_SHADOW_FLATTEN = 0.62;

/**
 * Where any object's shadow goes, and how big, for a given light.
 *
 * One formula for a stone, a tree and a person: the sprite is the object's
 * footprint, centred on the point it stands on, and it *grows from* that point.
 * The centre travels half the growth along the shadow, so the near edge stays on
 * the feet while the far edge reaches out as the source drops. Sliding a fixed
 * blob along the ground — what the map did before — detaches it from the object,
 * and a shadow that spins around the thing that casts it is what made stones and
 * trees look like they were floating and corpses look like they were moving.
 */
export function objectShadowPose(
  footX: number,
  footY: number,
  radius: number,
  base: number,
  length: number,
  angle: number,
  stretch = ROCK_SHADOW_STRETCH,
  flatten = ROCK_SHADOW_FLATTEN,
  minLength = 0.5,
): ShadowPose {
  const grow = 1 + Math.max(0, length - minLength) * stretch;
  const travel = radius * (grow - 1);
  return {
    x: footX + Math.cos(angle) * travel,
    y: footY + Math.sin(angle) * travel,
    rotation: angle,
    scaleX: base * grow,
    scaleY: base * flatten,
  };
}

/** Where a stone's shadow goes: its own footprint, grown from the foot. */
export function rockShadowPose(
  footX: number,
  footY: number,
  scale: number,
  length: number,
  angle: number,
  minLength = 0.5,
): ShadowPose {
  return objectShadowPose(
    // The footprint that travels is the stone's own: a pebble's shade is drawn
    // from a pebble's footprint, so it must not reach like a boulder's.
    footX, footY, BOULDER_FOOT_RADIUS * scale, scale, length, angle,
    ROCK_SHADOW_STRETCH, ROCK_SHADOW_FLATTEN, minLength,
  );
}
