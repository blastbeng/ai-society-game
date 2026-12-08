import type { FaunaSpecies } from '@ais/world';
import { BODY_PX_PER_M } from './bodysprite';

/**
 * The animals of the world, drawn as 2D isometric sprites.
 *
 * The same scale as the people (`BODY_PX_PER_M`): a hare is twelve pixels at the
 * default zoom and a bison is as tall as a person, because those are the sizes
 * the simulation has. Nothing here is shrunk to fit a herd into a frame and
 * nothing is enlarged to be seen — a body far away is small, and panning is the
 * answer, never a bigger animal.
 *
 * The shape is **morphology**, not a character sheet: body length, belly depth,
 * leg length, neck, head, horns, hump, tail and ear are read off the species'
 * own biology (mass, stature, plan) and drawn once. The coat is a seeded tone
 * inside the land's palette — warm, desaturated, never a second art style beside
 * the people and the grass.
 *
 * Three views, eight directions: `profile` for east and west (mirrored), `front`
 * for the southern diagonals and `back` for the northern ones, exactly as
 * `facingOf` decides for a person, so an animal walking away is drawn from
 * behind.
 *
 * **How the picture is made.** The animal is first built as pure geometry — a
 * list of closed polygons in the animal's own coordinates, feet at the origin
 * (`animalGeometry`, no canvas, no randomness) — and then painted **twice**: an
 * ink pass where every shape is filled *and stroked* in the one dark value, so
 * the whole animal fuses into a single silhouette, and a colour pass that fills
 * the very same shapes on top, leaving the ink only as the ring around the
 * union. That is why a leg grows out of the shoulder instead of being a tube
 * laid beside it, and why the head is one mass with the neck. It is the same
 * device as a person's sprite (`bodysprite.ts`): one fused drawing, not a
 * collection of outlined parts.
 */

/** How an animal is built. Every number is a multiple of its shoulder height. */
export interface Morphology {
  /** Body colour, and the two values the shading is made of. */
  coat: string;
  dark: string;
  light: string;
  /** Torso length and depth, in shoulder heights. */
  len: number;
  depth: number;
  /**
   * The width of the chest across the shoulders, in shoulder heights. It is a
   * different measurement from the depth: a bear and a bison are as wide as they
   * are deep, a gazelle and a camel are narrow. It is what the front view is
   * made of, and reading it off the animal is the difference between a chest and
   * a crate.
   */
  width: number;
  /** Front leg: how much of the shoulder height is leg, and how thick it is. */
  leg: number;
  legW: number;
  /** Hind leg length relative to the front, and how thick its thigh is. */
  hind: number;
  thigh: number;
  /** Neck rise and thickness, head radius. */
  neck: number;
  neckW: number;
  head: number;
  /** Muzzle length and jaw depth, in head radii: what makes a wolf a wolf. */
  snout: number;
  jaw: number;
  /** Ear length; the shape it is cut in. */
  ear: number;
  earShape: 'long' | 'blade' | 'round';
  /** Horn length and the way it sweeps. */
  horn: number;
  sweep: 'none' | 'short' | 'antler' | 'curved' | 'tusk';
  /** How much the back rises at the shoulder (a bison's, a camel's). */
  hump: number;
  /** Tail length and how bushy it is, 0..1. */
  tail: number;
  bushy: number;
  /**
   * Where the fur stands up: a shaggy ruff over the shoulders (a bison, a boar,
   * a reindeer) or a mane around the head (a lion). Two places, because they are
   * two different animals, not one flag for "a lot of hair".
   */
  ruff: 'none' | 'shoulder' | 'head';
  /** Mottled back: the dappling of the young and of the forest deer. */
  dapple: boolean;
  /** What the leg ends in. */
  paw: 'hoof' | 'paw';
}

/**
 * One entry per species, and every number is the animal's own body: a hare is a
 * crouched ball on long hind legs, a bison is a mountain of a shoulder over
 * short legs, a camel is a hump on a long neck above high knees. It is the same
 * kind of table as `FAUNA_SPECIES` — a fact about the animal, not about a
 * culture — and the simulation never reads it: only the drawing does.
 */
export const ANIMAL_ART: Record<FaunaSpecies, Morphology> = {
  hare: {
    coat: '#9d8a68', dark: '#6e5f47', light: '#c3b191', len: 1.5, depth: 0.58, width: 0.46, leg: 0.3, legW: 0.12,
    hind: 1.35, thigh: 2.4, neck: 0.1, neckW: 0.2, head: 0.22, snout: 1, jaw: 0.4,
    ear: 0.75, earShape: 'long', horn: 0, sweep: 'none', hump: 0.05, tail: 0.18, bushy: 0.9,
    ruff: 'none', dapple: false, paw: 'paw',
  },
  gazelle: {
    coat: '#b58d5c', dark: '#7d5c38', light: '#dcc39a', len: 1.25, depth: 0.42, width: 0.36, leg: 0.6, legW: 0.055,
    hind: 1.05, thigh: 1.4, neck: 0.45, neckW: 0.09, head: 0.14, snout: 1.3, jaw: 0.45,
    ear: 0.18, earShape: 'blade', horn: 0.32, sweep: 'short', hump: 0, tail: 0.22, bushy: 0.5,
    ruff: 'none', dapple: false, paw: 'hoof',
  },
  deer: {
    coat: '#9c7549', dark: '#6b4c2c', light: '#c9a778', len: 1.35, depth: 0.48, width: 0.46, leg: 0.52, legW: 0.065,
    hind: 1, thigh: 1.35, neck: 0.42, neckW: 0.13, head: 0.14, snout: 1.5, jaw: 0.55,
    ear: 0.22, earShape: 'blade', horn: 0.5, sweep: 'antler', hump: 0, tail: 0.16, bushy: 0.35,
    ruff: 'none', dapple: true, paw: 'hoof',
  },
  reindeer: {
    coat: '#8a7a63', dark: '#5d5142', light: '#b8a992', len: 1.3, depth: 0.5, width: 0.46, leg: 0.48, legW: 0.075,
    hind: 1, thigh: 1.4, neck: 0.4, neckW: 0.14, head: 0.15, snout: 1.35, jaw: 0.5,
    ear: 0.17, earShape: 'blade', horn: 0.55, sweep: 'antler', hump: 0.05, tail: 0.12, bushy: 0.6,
    ruff: 'shoulder', dapple: false, paw: 'hoof',
  },
  ibex: {
    coat: '#a68e6b', dark: '#75604a', light: '#cbb896', len: 1.15, depth: 0.5, width: 0.44, leg: 0.45, legW: 0.07,
    hind: 1, thigh: 1.5, neck: 0.38, neckW: 0.13, head: 0.14, snout: 1.3, jaw: 0.6,
    ear: 0.15, earShape: 'blade', horn: 0.7, sweep: 'curved', hump: 0.05, tail: 0.14, bushy: 0.4,
    ruff: 'none', dapple: false, paw: 'hoof',
  },
  boar: {
    coat: '#5f5347', dark: '#3d352c', light: '#857569', len: 1.4, depth: 0.62, width: 0.56, leg: 0.33, legW: 0.09,
    hind: 0.95, thigh: 1.5, neck: 0.12, neckW: 0.28, head: 0.18, snout: 1.5, jaw: 0.7,
    ear: 0.16, earShape: 'round', horn: 0.14, sweep: 'tusk', hump: 0.1, tail: 0.14, bushy: 0.2,
    ruff: 'shoulder', dapple: false, paw: 'hoof',
  },
  bison: {
    coat: '#4b3d31', dark: '#2f261e', light: '#6f5c49', len: 1.5, depth: 0.66, width: 0.66, leg: 0.36, legW: 0.085,
    hind: 0.95, thigh: 1.5, neck: 0.14, neckW: 0.3, head: 0.17, snout: 1.2, jaw: 0.6,
    ear: 0.11, earShape: 'round', horn: 0.16, sweep: 'short', hump: 0.26, tail: 0.2, bushy: 0.5,
    ruff: 'shoulder', dapple: false, paw: 'hoof',
  },
  camel: {
    coat: '#b8a279', dark: '#8b7653', light: '#dccb9f', len: 1.45, depth: 0.5, width: 0.46, leg: 0.72, legW: 0.085,
    hind: 1, thigh: 1.25, neck: 0.5, neckW: 0.15, head: 0.16, snout: 1.3, jaw: 0.45,
    ear: 0.1, earShape: 'round', horn: 0, sweep: 'none', hump: 0.2, tail: 0.22, bushy: 0.35,
    ruff: 'none', dapple: false, paw: 'hoof',
  },
  wolf: {
    coat: '#6f6a61', dark: '#474339', light: '#8d8779', len: 1.35, depth: 0.42, width: 0.40, leg: 0.52, legW: 0.055,
    hind: 0.98, thigh: 1.35, neck: 0.28, neckW: 0.13, head: 0.15, snout: 1.6, jaw: 0.55,
    ear: 0.19, earShape: 'blade', horn: 0, sweep: 'none', hump: 0, tail: 0.45, bushy: 0.95,
    ruff: 'none', dapple: false, paw: 'paw',
  },
  lion: {
    coat: '#c09a58', dark: '#8e6c37', light: '#e2c58f', len: 1.4, depth: 0.48, width: 0.54, leg: 0.5, legW: 0.08,
    hind: 0.95, thigh: 1.45, neck: 0.22, neckW: 0.21, head: 0.2, snout: 1.1, jaw: 0.55,
    ear: 0.1, earShape: 'round', horn: 0, sweep: 'none', hump: 0.02, tail: 0.5, bushy: 0.15,
    ruff: 'head', dapple: false, paw: 'paw',
  },
  bear: {
    coat: '#4a3e33', dark: '#2c241c', light: '#6d5c4b', len: 1.25, depth: 0.62, width: 0.64, leg: 0.38, legW: 0.12,
    hind: 0.95, thigh: 1.5, neck: 0.1, neckW: 0.3, head: 0.2, snout: 1.1, jaw: 0.5,
    ear: 0.12, earShape: 'round', horn: 0, sweep: 'none', hump: 0.14, tail: 0.06, bushy: 0.3,
    ruff: 'none', dapple: false, paw: 'paw',
  },
};

/** The outline of every animal: one value, like the people's. */
const INK = '#241a12';
/** Horns and antlers are material, and their colour is the material's. */
const ANTLER = '#c9b692';
const HORN = '#b0a184';
const TUSK = '#e6dcc4';
const HOOF = '#2b2118';

/** A tone between two tones: the fur of a cape is neither the coat nor the shadow. */
function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (sh: number): number => {
    const ca = (pa >> sh) & 0xff;
    const cb = (pb >> sh) & 0xff;
    return Math.round(ca + (cb - ca) * t);
  };
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
}

/**
 * A mass of the animal's body: a closed polygon carrying the species' own ramp,
 * lit from the upper left. Every torso, neck, head and limb is built with this
 * and not with a flat colour, which is the difference between an animal and a
 * silhouette with a coat of paint poured into it.
 */
function mass(pts: Vec[], art: Morphology, part: AnimalPart, fill = art.coat): Shape {
  return { pts, fill, grad: { light: art.light, dark: art.dark }, part };
}

const TAU = Math.PI * 2;

/**
 * How an animal seen down its own axis is built, shared by the drawing and by
 * `animalFrame` so the texture and the geometry cannot drift apart.
 *
 * The barrel is narrower than it is deep (an animal head-on is not as wide as a
 * cow), the skull is a little larger than in profile because the brow and the
 * cheeks are the silhouette, and the neck is foreshortened: most of it points at
 * the camera, so only a short wedge of it is on the paper. A front view where
 * the whole neck is drawn is the picture of a llama, and every animal becomes a
 * llama.
 */
const END = {
  /**
   * How much of the torso's length is seen **above the withers** when the animal
   * walks at the camera. The isometric tilt foreshortens the ground plane by
   * roughly a half, so a body 1.5 shoulder-heights long adds about three
   * quarters of a shoulder height of back above the withers — and if it were
   * drawn at that length the animal would stand on screen half again as tall
   * facing the camera as it is from the side, a totem instead of a body. The
   * sprite keeps the *shape* of that back and drops most of its length: what is
   * drawn is the band of spine an eye needs to read "a back going away", not the
   * geometry of the projection.
   */
  axis: 0.14,
  /** The skull's half-width seen from above, as a fraction of its profile radius. */
  skull: 0.8,
  /**
   * A head-on head is small — a deer's is a third of its chest — and at the
   * default zoom that third is five pixels, smaller than the ink around it. The
   * head is therefore drawn a little larger in the end views only, which is the
   * oldest honest cheat in sprite art: the animal keeps its own metres, the head
   * keeps being a head.
   */
  headGrow: 1.22,
  /**
   * How much of the neck's length rises out of the withers; the rest foreshortens
   * away from the camera. A neck drawn at its profile length is the difference
   * between an animal and a llama: head-on, the neck leans *towards* the viewer,
   * so on the paper it is almost nothing and the head sits low, overlapping the
   * shoulders. `rise` is that residual, and it must stay small.
   */
  rise: 0.34,
  /** How far off the axis the animal stands when it is not dead-on. */
  turnShift: 0.16,
  /**
   * Where the near pair of legs stands, as a fraction of the chest's half-width:
   * the four columns of a quadruped seen down its axis are spread across the
   * chest, not stacked in its middle.
   */
  nearLeg: 0.6,
  /** And the far pair, which is the widest of the two because the feet splay. */
  farLeg: 0.95,
};

/**
 * The yaw a head is drawn with. An animal is almost never square to the camera,
 * and a perfectly symmetric head — a disc with two dots — is a teddy bear. The
 * dead-on heading is therefore drawn with a small turn of its own, so the muzzle
 * is always a wedge that comes at the viewer from one side.
 */
const HEAD_BIAS = 0.35;

export type AnimalView = 'profile' | 'front' | 'back';

/**
 * Which of the three views a heading shows. The same grammar as a person's
 * (`facingOf`): east and west are profiles, the southern diagonals the front and
 * the northern ones the back, so an animal walking away is drawn from behind.
 */
export function animalView(facing: number): AnimalView {
  const d = ((Math.round(facing) % 8) + 8) % 8;
  if (d === 0 || d === 4) return 'profile';
  if (d === 1 || d === 2 || d === 3) return 'front';
  return 'back';
}

/** What one animal is drawn from: its species, its size and what it is doing. */
export interface AnimalLook {
  species: FaunaSpecies;
  /** Body scale inside the species' band, 0.8..1.2: two animals are not one animal twice. */
  size: number;
  /** Shoulder height in metres, from the species' own biology. */
  shoulderM: number;
}

/**
 * The frame an animal needs, in texture pixels.
 *
 * It is measured from the drawing itself, over every frame of the stride and
 * every heading of the view, so a muzzle, an ear or an antler can never be
 * clipped by a margin somebody guessed. The sprite's bottom centre is its feet
 * on the tile: it never floats and never sinks. Measured once per kind of
 * animal, because a herd of one species is one measurement.
 */
const frameCache = new Map<string, { w: number; h: number }>();

export function animalFrame(look: AnimalLook, view: AnimalView, scale = 1): { w: number; h: number } {
  const key = `${look.species}|${look.size.toFixed(3)}|${view}|${scale.toFixed(2)}`;
  const hit = frameCache.get(key);
  if (hit) return hit;
  const px = pixelHeight(look, scale);
  // One ink stroke of air around the animal, so the outline itself is not cut,
  // and the hair of ground the painter leaves under the hooves.
  const ink = Math.max(0.7, px * 0.026);
  const b = animalBounds(look, view, scale);
  const half = Math.max(-b.minX, b.maxX) + ink + 1;
  const frame = {
    w: Math.max(14, Math.ceil(half * 2)),
    h: Math.max(14, Math.ceil(-b.minY + ink + Math.max(1, px * 0.02) + 1)),
  };
  frameCache.set(key, frame);
  return frame;
}

/** A point in the animal's own space: x forward, y up, the origin between its feet. */
export interface Vec {
  x: number;
  y: number;
}

/** One closed polygon of the drawing, in the animal's own space. */
export interface Shape {
  pts: Vec[];
  fill: string;
  /**
   * A ramp across the shape's own box: light at the upper left, the fill in the
   * middle, `dark` at the lower right. A mass painted in one flat colour is a
   * paper cut-out; every mass of an animal's body is lit, so every mass of its
   * drawing carries a ramp and the animal reads as a body instead of a sticker.
   */
  grad?: { light: string; dark: string };
  /** 1 by default; a shade or a highlight sits on the coat. */
  alpha?: number;
  /**
   * What this polygon is. The painter does not need it, but a test does: "where
   * is the head", "is the ear on the side of the skull", "is the muzzle nearer
   * the camera than the cranium" are questions with one answer, and guessing
   * which ellipse is which from its coordinates is how a drawing test becomes a
   * false witness.
   */
  part?: AnimalPart;
}

/** The parts an animal is made of, as the drawing names them. */
export type AnimalPart =
  | 'body'
  | 'leg'
  | 'hoof'
  | 'head'
  | 'neck'
  | 'ear'
  | 'horn'
  | 'tail'
  | 'mane'
  | 'shade';

/** The whole animal as pure geometry: the fused silhouette, then its details. */
export interface AnimalGeometry {
  /** The body itself: filled *and* stroked in ink, then filled in colour on top. */
  ink: Shape[];
  /** Eyes, nostrils, hooves, the shading of the back and the belly, the dapple. */
  detail: Shape[];
}

/** The walk cycle: four frames per stride, the same grammar as a person's gait. */
function stride(step: number): number {
  return ((step % 1) + 1) % 1;
}

/** Shoulder height in texture pixels: the animal's own metres, never a fit to a frame. */
function pixelHeight(look: AnimalLook, scale: number): number {
  return look.shoulderM * look.size * BODY_PX_PER_M * scale;
}

/**
 * How far a long neck carries the head forward of the chest, in texture pixels.
 * A camel's head is ahead of its shoulders; a deer's is nearly over them.
 */
function neckReach(art: Morphology, px: number): number {
  return Math.max(0, art.neck - 0.3) * px * 0.7;
}

// ---------------------------------------------------------------------------
// Geometry: pure, deterministic, testable without a canvas
// ---------------------------------------------------------------------------

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** A quadratic spine, sampled. */
function quadSpine(p0: Vec, p1: Vec, p2: Vec, n: number): Vec[] {
  const out: Vec[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    out.push({
      x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
      y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
    });
  }
  return out;
}

/** A cubic spine, sampled. */
function cubicSpine(p0: Vec, p1: Vec, p2: Vec, p3: Vec, n: number): Vec[] {
  const out: Vec[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    out.push({
      x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
      y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
    });
  }
  return out;
}

/** A closed smooth loop through the anchors: Catmull-Rom, sampled. */
function smoothLoop(pts: Vec[], per = 4): Vec[] {
  const n = pts.length;
  const out: Vec[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[(i - 1 + n) % n];
    const b = pts[i];
    const c = pts[(i + 1) % n];
    const d = pts[(i + 2) % n];
    for (let k = 0; k < per; k++) {
      const t = k / per;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push({
        x: 0.5 * (2 * b.x + (-a.x + c.x) * t + (2 * a.x - 5 * b.x + 4 * c.x - d.x) * t2 + (-a.x + 3 * b.x - 3 * c.x + d.x) * t3),
        y: 0.5 * (2 * b.y + (-a.y + c.y) * t + (2 * a.y - 5 * b.y + 4 * c.y - d.y) * t2 + (-a.y + 3 * b.y - 3 * c.y + d.y) * t3),
      });
    }
  }
  return out;
}

/** An ellipse as a polygon. */
function ellipsePts(cx: number, cy: number, rx: number, ry: number, rot = 0, n = 16): Vec[] {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const out: Vec[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const x = Math.cos(a) * rx;
    const y = Math.sin(a) * ry;
    out.push({ x: cx + x * c - y * s, y: cy + x * s + y * c });
  }
  return out;
}

/** An ellipse whose radius breathes: a mane, a ruff, a clump of fur. */
function furPts(cx: number, cy: number, rx: number, ry: number, rot: number, wobble: number, n = 22): Vec[] {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const out: Vec[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const k = 1 + wobble * (Math.sin(a * 5) * 0.6 + Math.sin(a * 9 + 1.3) * 0.4);
    const x = Math.cos(a) * rx * k;
    const y = Math.sin(a) * ry * k;
    out.push({ x: cx + x * c - y * s, y: cy + x * s + y * c });
  }
  return out;
}

/**
 * The closed outline of a ribbon of the given widths along a spine: a limb, a
 * neck, a horn, a tail. A ribbon is not a stroke — a stroke has one width along
 * its whole length, and no leg is a pipe.
 */
function ribbon(spine: Vec[], widths: number[]): Vec[] {
  const left: Vec[] = [];
  const right: Vec[] = [];
  for (let i = 0; i < spine.length; i++) {
    const a = spine[Math.max(0, i - 1)];
    const b = spine[Math.min(spine.length - 1, i + 1)];
    let tx = b.x - a.x;
    let ty = b.y - a.y;
    const m = Math.hypot(tx, ty) || 1;
    tx /= m;
    ty /= m;
    const w = Math.max(0.3, widths[i]) / 2;
    left.push({ x: spine[i].x - ty * w, y: spine[i].y + tx * w });
    right.push({ x: spine[i].x + ty * w, y: spine[i].y - tx * w });
  }
  return [...left, ...right.reverse()];
}

/** A limb with the width profile of a real one: thick at the body, thin at the foot. */
function limb(p0: Vec, knee: Vec, end: Vec, w0: number, w1: number, w2: number, n = 7): Vec[] {
  const spine = quadSpine(p0, knee, end, n);
  const widths = spine.map((_, i) => {
    const t = i / n;
    return t < 0.56 ? lerp(w0, w1, t / 0.56) : lerp(w1, w2, (t - 0.56) / 0.44);
  });
  return ribbon(spine, widths);
}

/** A line of widths from one end to the other, for a ribbon. */
function taper(n: number, w0: number, w1: number): number[] {
  return Array.from({ length: n }, (_, i) => lerp(w0, w1, i / Math.max(1, n - 1)));
}

/**
 * The hoof or the paw a leg ends in: the animal's foot, not a cut-off stick.
 * `at` is the point where the foot meets the ground — the lowest point of the
 * shape — so a leg that is lifted is lifted by exactly that much and no animal
 * ever sinks through its own tile.
 */
function footShape(at: Vec, w: number, h: number, paw: 'hoof' | 'paw'): Vec[] {
  if (paw === 'hoof') {
    return [
      { x: at.x - w * 0.55, y: at.y - h },
      { x: at.x + w * 0.55, y: at.y - h },
      { x: at.x + w * 0.5, y: at.y },
      { x: at.x - w * 0.5, y: at.y },
    ];
  }
  return ellipsePts(at.x, at.y - h * 0.6, w * 0.62, h * 0.6, 0, 10);
}

// ---------------------------------------------------------------------------
// Profile: the animal from the side
// ---------------------------------------------------------------------------

function profileGeometry(art: Morphology, px: number, gait: number): AnimalGeometry {
  const ink: Shape[] = [];
  const detail: Shape[] = [];
  const L = art.len * px;
  const D = art.depth * px;
  const R = art.head * px;
  const LG = art.leg * px;
  const HG = art.hind * LG;
  const legTop = -LG;
  const backY = legTop - D;
  const humpY = backY - art.hump * px;
  const bellyY = legTop + D * 0.12;
  const rumpX = -L / 2;
  const chestX = L / 2;
  const swingA = gait * LG * 0.34;
  const hoofH = Math.max(1.2, LG * 0.12);
  const footW = Math.max(1.6, art.legW * px * 0.8);

  const leg = (x: number, sw: number, top: number, topW: number, fill: string, hind: boolean): void => {
    // Only the leg that is swinging forward leaves the ground: the ones that
    // carry the animal stay on it, which is what a stride is.
    const lift = Math.max(0, sw / Math.max(1e-3, LG * 0.34)) * LG * 0.16;
    const shoe = { x: x + sw, y: -lift };
    const hoofTop = Math.max(hoofH, footW * 0.6);
    const ankle = { x: shoe.x - sw * 0.2, y: shoe.y - hoofTop };
    // A leg is not a tube: it has two turns in it and a width profile. The knee
    // comes forward on a fore leg, the hock goes back on a hind one, and between
    // them the cannon is half as thick as the thigh — a leg with no joint is a
    // table leg with a hoof glued on.
    const kneeX = x + sw * 0.28 + (hind ? -LG * 0.05 : LG * 0.05);
    const hockX = ankle.x + (hind ? -LG * 0.06 : sw * 0.04);
    const spine = cubicSpine(
      { x, y: top },
      { x: kneeX, y: lerp(top, ankle.y, 0.34) },
      { x: hockX, y: lerp(top, ankle.y, 0.74) },
      ankle,
      10,
    );
    const cannon = Math.max(footW * 0.95, topW * 0.36);
    const widths = spine.map((_, i) => {
      const t = i / (spine.length - 1);
      if (t < 0.3) return lerp(topW, topW * 0.62, t / 0.3);
      if (t < 0.72) return lerp(topW * 0.62, cannon, (t - 0.3) / 0.42);
      return lerp(cannon, footW * 1.02, (t - 0.72) / 0.28);
    });
    ink.push({ pts: ribbon(spine, widths), fill, grad: { light: art.light, dark: art.dark }, part: 'leg' });
    ink.push({ pts: footShape(shoe, footW, hoofH, art.paw), fill: art.paw === 'hoof' ? HOOF : art.dark, part: 'hoof' });
    // The coronet: the hair above the hoof catching the light. Without it the
    // hoof is a dark block at the end of a dark stick.
    if (art.paw === 'hoof' && hoofH > 1.8) {
      detail.push({
        pts: ellipsePts(shoe.x, shoe.y - hoofH * 0.92, footW * 0.5, Math.max(0.5, hoofH * 0.24), 0, 8),
        fill: mix(HOOF, art.light, 0.5),
        alpha: 0.5,
        part: 'hoof',
      });
    }
  };

  // The hip sits as high as the animal's own hind leg reaches: a hare's is above
  // its shoulder, a bison's below it.
  const jointF = legTop - D * 0.22;
  const jointH = -HG - D * 0.22;
  // The far side first: legs in the dark value so the near pair stands in front.
  // The top of each limb is far wider than its cannon bone: that widening is the
  // thigh and the arm, and it is what stops a leg from being a table leg.
  leg(chestX - L * 0.33, -swingA, jointF, art.legW * px * 1.25, art.dark, false);
  leg(rumpX + L * 0.18, swingA, jointH, art.legW * px * art.thigh * 1.35, art.dark, true);
  // The near pair, in the coat.
  leg(rumpX + L * 0.24, -swingA, jointH, art.legW * px * art.thigh * 1.7, art.coat, true);
  leg(chestX - L * 0.26, swingA, jointF, art.legW * px * 1.45, art.coat, false);

  // ---- the tail, from behind the body --------------------------------------
  // Every animal that has a tail in its biology gets one: `bushy` is how fat
  // the tail is, never whether it exists. Without this the lion and the boar
  // walked tailless, and a tailless lion reads as a lamb.
  if (art.tail > 0.02) {
    const t = art.tail * px;
    const base = { x: rumpX + L * 0.04, y: backY + D * 0.4 };
    const tip = { x: rumpX - t * 0.55, y: backY + D * 0.55 + t * 0.55 };
    const spine = quadSpine(base, { x: rumpX - t * 0.75, y: backY + D * 0.5 }, tip, 6);
    ink.push({
      pts: ribbon(
        spine,
        taper(7, Math.max(0.9, px * (0.03 + art.bushy * 0.02)), Math.max(1, px * (0.035 + art.bushy * 0.16))),
      ),
      fill: art.dark,
      part: 'tail',
    });
    // The tuft: a lion carries the end of its tail in a brush, and that brush is
    // the last thing on the silhouette that says "cat" and not "sheep".
    if (art.bushy < 0.35) {
      ink.push({
        pts: ellipsePts(tip.x - t * 0.04, tip.y + t * 0.02, Math.max(1.2, px * 0.05), Math.max(1.4, px * 0.07), 0.3, 9),
        fill: art.dark,
        part: 'tail',
      });
    }
  }

  const at = (f: number): number => rumpX + L * f;

  // ---- the neck, drawn **before** the trunk --------------------------------
  // The neck leaves the body at the withers and carries the head up and forward:
  // a deer's at sixty degrees, a camel's long and thick, a boar's so short that
  // the head seems to grow straight out of the shoulders. Its base is wide,
  // because a neck is a muscle and not a pipe, and it starts *inside* the body.
  // It goes on the paper first so that the body's fill covers its root: every
  // mass carries its own ink stroke, and a neck painted after the trunk leaves
  // that stroke lying across the shoulder — the dark line where the two shapes
  // meet, which is the seam that made these animals look assembled.
  const neckBase = { x: at(0.9), y: backY + D * 0.4 - art.hump * px * 0.2 };
  const reach = neckReach(art, px);
  const neckEnd = { x: neckBase.x + px * art.neck * 0.3 + reach, y: neckBase.y - px * art.neck * 0.95 };
  const neckW = Math.max(1.8, art.neckW * px);
  ink.push(mass(
    ribbon(
      quadSpine(
        { x: neckBase.x - L * 0.05, y: neckBase.y + D * 0.16 },
        { x: neckBase.x + px * art.neck * 0.22 + reach * 0.5, y: lerp(neckBase.y, neckEnd.y, 0.55) },
        neckEnd,
        6,
      ),
      taper(7, neckW * 1.3, neckW * 0.58),
    ),
    art,
    'neck',
  ));

  // ---- the torso -----------------------------------------------------------
  // One closed outline, clockwise from the croup: the rise of the back, the
  // withers, the point of the shoulder, the brisket, the belly, the tuck of the
  // flank, the bulge of the thigh, the buttock. The haunch and the shoulder are
  // *in* this outline — they used to be two ellipses laid over the body, and an
  // ellipse laid over a body is a seam, which is what made these animals look
  // like balloons with a circle drawn on them instead of animals with muscles.
  const bodyAnchors: Vec[] = [
    { x: at(0.04), y: backY + D * 0.08 },                          // the croup
    { x: at(0.28), y: backY + D * 0.05 - art.hump * px * 0.62 },   // the dip behind the hump
    { x: at(0.62), y: humpY },                                     // the hump
    { x: at(0.86), y: humpY + D * 0.14 + art.hump * px * 0.12 },   // the withers
    { x: at(0.94), y: backY + D * 0.38 - art.hump * px * 0.16 },   // the base of the neck
    { x: at(1), y: backY + D * 0.66 },                             // the point of the shoulder
    { x: at(0.93), y: legTop + D * 0.05 },                         // the brisket
    { x: at(0.7), y: bellyY },                                     // the belly, behind the arm
    { x: at(0.48), y: bellyY + D * 0.04 },                         // the belly
    { x: at(0.33), y: legTop + D * 0.02 },                         // the tuck of the flank
    { x: at(0.19), y: legTop + D * 0.1 },                          // the thigh
    { x: at(0.02), y: legTop - D * 0.52 },                         // the buttock
  ];
  ink.push(mass(smoothLoop(bodyAnchors, 4), art, 'body'));

  // A shaggy cape over the shoulders: what makes a bison's head sit low. It is
  // the coat's own fur in its winter tone, not a hole cut in the animal.
  if (art.ruff === 'shoulder') {
    ink.push({
      pts: furPts(chestX - L * 0.2, backY + D * 0.48, L * 0.22, D * 0.54, -0.12, 0.2),
      fill: mix(art.coat, art.dark, 0.72),
      part: 'mane',
    });
  }

  // The hair that hangs off the belly of a shaggy animal. It is part of the
  // silhouette, so it is drawn as ink: a wolf with a smooth belly is a grey
  // sausage, and the fringe is the cheapest truth about its coat.
  if (art.bushy > 0.55 && px > 16) {
    for (let i = 0; i < 5; i++) {
      const bx = lerp(rumpX + L * 0.16, chestX - L * 0.16, (i + 0.5) / 5);
      const by = bellyY - D * 0.04;
      const h = Math.max(1, px * (0.018 + art.bushy * 0.026));
      ink.push(mass([{ x: bx - px * 0.032, y: by }, { x: bx + px * 0.008, y: by + h }, { x: bx + px * 0.032, y: by }], art, 'body'));
    }
  }

  // ---- the head ------------------------------------------------------------
  // A head is a skull with a muzzle on it, and which of the two wins is the
  // species: a wolf's muzzle is longer than its skull, a bison's is a box. It is
  // one tapering mass from the back of the cranium to the nose, with the cheek
  // laid over the jaw — one mass, because two ellipses joined at the middle make
  // a snowman, and every animal of the first draft was a snowman.
  const sn = art.snout;
  const hx = neckEnd.x + R * 0.34;
  const hy = neckEnd.y - R * 0.08;
  const nose = { x: hx + R * (0.45 + sn * 0.72), y: hy + R * (0.1 + art.jaw * 0.12) };
  // A lion's mane is a ruff round the neck and the back of the skull: it goes on
  // first, so the face is drawn over it.
  if (art.ruff === 'head') {
    ink.push({
      pts: furPts(hx - R * 0.5, hy + R * 0.06, R * 1.6, R * 1.5, 0, 0.16),
      fill: mix(art.coat, art.dark, 0.4),
      part: 'mane',
    });
  }
  // The cheek is the mass under the eye that gives a head its hinge; it is laid
  // down first so the skull's fill covers its upper half, and only the jowl is
  // left hanging under the jaw. Drawn after the skull it is an outlined ellipse
  // painted on the face.
  ink.push(mass(ellipsePts(hx + R * 0.2, hy + R * 0.32, R * 0.6, R * 0.42, 0.15, 12), art, 'head'));
  ink.push(mass(
    ribbon(
      quadSpine(
        { x: hx - R * 0.9, y: hy - R * 0.16 },
        { x: lerp(hx, nose.x, 0.45), y: lerp(hy, nose.y, 0.4) - R * 0.08 },
        nose,
        6,
      ),
      [R * 1.36, R * 1.5, R * 1.32, R * 1.02, R * 0.82, R * 0.68, R * 0.58],
    ),
    art,
    'head',
  ));

  // ---- the ear -------------------------------------------------------------
  // An ear is the coat outside and the skin of its inside in the shade: one
  // dark leaf catches no light and a deer's ear is not a black petal.
  const earBase = { x: hx - R * 0.52, y: hy - R * 0.55 };
  if (art.ear > 0.02) {
    const e = art.ear * px;
    if (art.earShape === 'round') {
      ink.push({
        pts: ellipsePts(earBase.x - R * 0.05, earBase.y - e * 0.35, Math.max(1.4, R * 0.4), Math.max(1.4, R * 0.38), -0.2, 12),
        fill: mix(art.coat, art.dark, 0.5),
        part: 'ear',
      });
    } else {
      const tip = art.earShape === 'long'
        ? { x: earBase.x - e * 0.35, y: earBase.y - e }
        : { x: earBase.x - e * 0.12, y: earBase.y - e };
      const spine = quadSpine(earBase, { x: earBase.x - e * 0.1, y: earBase.y - e * 0.6 }, tip, 5);
      const widths = taper(6, Math.max(1.6, R * 0.42), Math.max(0.8, R * 0.1));
      ink.push({ pts: ribbon(spine, widths), fill: mix(art.coat, art.dark, 0.45), part: 'ear' });
      if (e > 2.5) {
        ink.push({ pts: ribbon(spine, widths.map((w) => w * 0.45)), fill: art.dark, part: 'ear' });
      }
    }
  }

  // ---- horns and antlers ---------------------------------------------------
  if (art.horn > 0.02) {
    const hn = art.horn * px;
    const hornBase = { x: hx - R * 0.1, y: hy - R * 0.8 };
    const bone = art.sweep === 'antler' ? ANTLER : art.sweep === 'tusk' ? TUSK : HORN;
    if (art.sweep === 'antler') {
      // The far beam, then the near one over it: two horns, not one.
      for (const [dx, dy, tone] of [[-R * 0.5, -R * 0.1, art.dark], [0, 0, bone]] as const) {
        const base = { x: hornBase.x + dx, y: hornBase.y + dy };
        const top = { x: base.x - hn * 0.5, y: base.y - hn };
        const spine = quadSpine(base, { x: base.x - hn * 0.06, y: base.y - hn * 0.62 }, top, 8);
        ink.push({ pts: ribbon(spine, taper(9, Math.max(1.2, R * 0.17), Math.max(0.7, R * 0.06))), fill: tone, part: 'horn' });
        // Tines: a crown is a beam with points, and no two crowns are the same.
        for (const t of [0.34, 0.62]) {
          const at = spine[Math.round(t * (spine.length - 1))];
          const tip = { x: at.x + hn * 0.3, y: at.y - hn * 0.42 };
          ink.push({
            pts: ribbon(quadSpine(at, { x: at.x + hn * 0.16, y: at.y - hn * 0.24 }, tip, 4), taper(5, Math.max(0.9, R * 0.09), Math.max(0.5, R * 0.035))),
            fill: tone,
            part: 'horn',
          });
        }
      }
    } else if (art.sweep === 'curved') {
      // The ibex's own arc: up and back, then down the neck.
      const spine = cubicSpine(
        hornBase,
        { x: hornBase.x - hn * 0.08, y: hornBase.y - hn * 0.85 },
        { x: hornBase.x - hn * 0.8, y: hornBase.y - hn * 0.5 },
        { x: hornBase.x - hn * 0.62, y: hornBase.y + hn * 0.18 },
        10,
      );
      ink.push({ pts: ribbon(spine, taper(11, Math.max(1.4, R * 0.2), Math.max(0.7, R * 0.05))), fill: bone, part: 'horn' });
    } else if (art.sweep === 'tusk') {
      const base = { x: hx + R * (0.5 + sn * 0.32), y: hy + R * (0.3 + art.jaw * 0.2) };
      const spine = quadSpine(base, { x: base.x + hn * 0.5, y: base.y - hn * 0.4 }, { x: base.x + hn * 0.55, y: base.y - hn }, 5);
      ink.push({ pts: ribbon(spine, taper(6, Math.max(1.2, R * 0.14), Math.max(0.5, R * 0.04))), fill: bone, part: 'horn' });
    } else {
      const spine = quadSpine(hornBase, { x: hornBase.x + hn * 0.05, y: hornBase.y - hn * 0.6 }, { x: hornBase.x + hn * 0.12, y: hornBase.y - hn }, 5);
      ink.push({ pts: ribbon(spine, taper(6, Math.max(1.3, R * 0.15), Math.max(0.6, R * 0.045))), fill: bone, part: 'horn' });
    }
  }

  // ---- the shading the coat is made of -------------------------------------
  // The body already turns, because it is painted with a ramp. What the ramp
  // cannot know is where the light *stops*: the rim along the spine, the shade
  // the belly turns under, the shoulder catching it. They are whispers on top
  // of the ramp, never a flat patch of a second colour.
  const backSpine = [
    { x: rumpX + L * 0.18, y: backY - D * 0.03 },
    { x: rumpX + L * 0.5, y: humpY + D * 0.03 },
    { x: chestX - L * 0.2, y: humpY + D * 0.18 },
  ];
  detail.push({ pts: ribbon(backSpine, [px * 0.018, px * 0.026, px * 0.012]), fill: art.light, alpha: 0.5, part: 'shade' });
  softBlob(detail, rumpX + L * 0.26, bellyY - D * 0.12, L * 0.3, D * 0.18, art.dark, 0.3);
  softBlob(detail, chestX - L * 0.36, backY + D * 0.36, L * 0.16, D * 0.3, art.light, 0.3, 0.14);
  // The crease where the haunch meets the flank: one soft line, and the animal
  // stops being a bag with a leg on the end of it.
  softBlob(detail, rumpX + L * 0.3, backY + D * 0.16, L * 0.02, D * 0.3, art.dark, 0.32);
  if (art.dapple) {
    for (let i = 0; i < 5; i++) {
      const t = (i + 1) / 6;
      detail.push({
        pts: ellipsePts(rumpX + L * (0.3 + t * 0.45), backY + D * (0.24 + (i % 2) * 0.14), Math.max(1, px * 0.045), Math.max(0.7, px * 0.028), 0, 8),
        fill: art.light,
        alpha: 0.34,
        part: 'shade',
      });
    }
  }

  // ---- the face ------------------------------------------------------------
  // The muzzle turns away from the light, the brow catches it, and the eye sits
  // in the shade under the brow: three marks that make a head a face, and none
  // of them a line drawn round a part.
  softBlob(detail, nose.x - R * 0.3, nose.y - R * 0.02, R * 0.32, R * 0.28, art.dark, 0.38);
  const eye = { x: hx + R * 0.04, y: hy - R * 0.18 };
  detail.push({ pts: ellipsePts(eye.x - R * 0.02, eye.y - R * 0.26, Math.max(1, R * 0.32), Math.max(0.8, R * 0.16), -0.12, 8), fill: art.light, alpha: 0.4, part: 'shade' });
  detail.push({ pts: ellipsePts(eye.x, eye.y, Math.max(0.8, R * 0.15), Math.max(0.7, R * 0.13), 0, 8), fill: INK, part: 'shade' });
  if (R > 4.5) {
    detail.push({ pts: ellipsePts(eye.x + R * 0.05, eye.y - R * 0.04, Math.max(0.4, R * 0.045), Math.max(0.4, R * 0.045), 0, 6), fill: art.light, alpha: 0.8, part: 'shade' });
  }
  detail.push({ pts: ellipsePts(nose.x - R * 0.12, nose.y - R * 0.02, Math.max(0.6, R * 0.1), Math.max(0.5, R * 0.08), 0, 8), fill: art.dark, part: 'shade' });
  if (art.jaw > 0.5) {
    // A jaw line: the mouth of an animal that has one.
    detail.push({
      pts: ribbon([
        { x: nose.x - R * 0.18, y: nose.y + R * 0.24 },
        { x: hx + R * 0.4, y: hy + R * 0.44 },
        { x: hx - R * 0.1, y: hy + R * (0.38 + art.jaw * 0.26) },
      ], [px * 0.012, px * 0.016, px * 0.01]),
      fill: INK,
      alpha: 0.5,
      part: 'shade',
    });
  }
  return { ink, detail };
}

// ---------------------------------------------------------------------------
// Front and back: the animal seen down its own axis
// ---------------------------------------------------------------------------

/**
 * The animal from the front or from behind — **seen from above**, because that
 * is where the camera is.
 *
 * The defect that made every animal a teddy bear was drawing a portrait: two
 * eyes, a muzzle-disc and two round ears on a skull held up to the viewer. An
 * isometric camera looks *down*, so an animal walking at it shows the top of its
 * back and the top of its skull, and its muzzle comes at the camera as a wedge.
 * The head is therefore a teardrop whose broad end is the cranium — away from
 * the camera, higher on the sprite — and whose point is the nose; the ears lie
 * either side of the cranium in the plane of the back, and antlers spread up and
 * out in that same plane.
 *
 * `turn` is how far the animal is off the axis, -1..1: the nose comes round the
 * corner, one flank shows more than the other and the whole body stands a little
 * off its anchor. A perfectly symmetric animal is a lollipop; a turned one is an
 * animal on a path.
 */
function endGeometry(art: Morphology, px: number, gait: number, view: AnimalView, turn = 0): AnimalGeometry {
  const ink: Shape[] = [];
  const detail: Shape[] = [];
  const D = art.depth * px;
  const R = art.head * px * END.headGrow;
  const LG = art.leg * px;
  const W = Math.max(2.2, art.width * px * 0.5);
  const legTop = -LG;
  const backY = legTop - D;
  // How much of the back is seen above the withers: the isometric tilt receding.
  const BL = art.len * px * END.axis;
  const croupY = backY - BL;
  const swingA = gait * LG * 0.3;
  const hoofH = Math.max(1.2, LG * 0.13);
  const footW = Math.max(1.7, art.legW * px * 0.92);
  // From behind the head is a little smaller: it is further away, and the
  // projection has to say so.
  const far = view === 'back' ? 0.82 : 1;
  const HR = R * far;
  const hw = HR * END.skull;
  // An animal is almost never square to the camera, whatever the simulation
  // says its heading is. The dead-on heading gets a small turn of its own, so the
  // muzzle always comes at the viewer as a wedge and the head is never the
  // symmetric mask with two dots on it that reads as a teddy bear.
  const yaw = Math.max(-1, Math.min(1, turn + (turn === 0 ? HEAD_BIAS : 0)));
  const hcx = yaw * hw * 0.55;
  const neckTop = backY - BL * 0.05 - art.neck * px * END.rise;
  const cranY = neckTop - HR * 0.5;
  const noseY = cranY + HR * (0.34 + art.snout * 0.24);
  const noseX = hcx + yaw * HR * 0.72;

  const leg = (x: number, sw: number, thick: number, fill: string, dy = 0): void => {
    const lift = Math.max(0, sw / Math.max(1e-3, LG * 0.3)) * LG * 0.1;
    const shoe = { x: x + sw * 0.18, y: dy - lift };
    const ankle = { x: shoe.x, y: shoe.y - Math.max(hoofH, footW * 0.62) };
    const hip = { x, y: legTop - D * 0.5 + dy };
    const spine = cubicSpine(
      hip,
      { x: hip.x + sw * 0.12, y: lerp(hip.y, ankle.y, 0.36) },
      { x: ankle.x - sw * 0.08, y: lerp(hip.y, ankle.y, 0.8) },
      ankle,
      8,
    );
    const widths = spine.map((_, i) => {
      const t = i / (spine.length - 1);
      if (t < 0.32) return lerp(thick, thick * 0.6, t / 0.32);
      if (t < 0.76) return lerp(thick * 0.6, footW * 0.82, (t - 0.32) / 0.44);
      return lerp(footW * 0.82, footW, (t - 0.76) / 0.24);
    });
    ink.push({ pts: ribbon(spine, widths), fill, grad: { light: art.light, dark: art.dark }, part: 'leg' });
    ink.push({ pts: footShape(shoe, footW, hoofH, art.paw), fill: art.paw === 'hoof' ? HOOF : art.dark, part: 'hoof' });
  };

  // Four legs at two depths, all of them **behind the chest**. The far pair
  // first, smaller and in the shade: they stand the same ground, but the ground
  // a body's length away is higher on the screen, so their hooves come *up* the
  // paper (`-BL`, never `+BL`: a foot pushed down the paper is a foot sunk into
  // the tile). Then the near pair, and then the body over both — looking a
  // quadruped in the face the front legs are behind its chest, not in front of
  // it, and a body drawn first with the legs painted over it is a table with a
  // bag on it, which is exactly what this view used to be.
  leg(-W * END.farLeg - turn * W * 0.05, -swingA, art.legW * px * art.thigh * 0.7, art.dark, -BL * 0.32);
  leg(W * END.farLeg - turn * W * 0.05, swingA, art.legW * px * art.thigh * 0.7, art.dark, -BL * 0.32);
  leg(-W * END.nearLeg + turn * W * 0.04, swingA, art.legW * px * art.thigh * 1.3, art.coat);
  leg(W * END.nearLeg + turn * W * 0.04, -swingA, art.legW * px * art.thigh * 1.3, art.coat);

  // ---- the neck, before the trunk ------------------------------------------
  // From above, the neck is a wedge that leaves the withers and disappears under
  // the skull: most of it points along the view axis, so only a short rise of it
  // is drawn. Drawing its whole length is the llama, and in the first draft every
  // animal was a llama. It is painted before the body so that the chest's fill
  // covers its root — a neck painted afterwards leaves its own ink stroke across
  // the shoulders, and that stroke is a seam.
  ink.push(mass(
    ribbon(
      cubicSpine(
        { x: yaw * W * 0.12, y: backY - BL * (view === 'back' ? 0.82 : 0.16) },
        { x: yaw * W * 0.1, y: lerp(backY, cranY, 0.55) },
        { x: hcx * 0.8, y: cranY + HR * 0.5 },
        { x: hcx, y: cranY + HR * 0.4 },
        8,
      ),
      taper(9, Math.max(2.2, W * 0.82), Math.max(1.8, hw * 1.3)),
    ),
    art,
    'neck',
  ));

  // The body from above: a chest at the near end, the ribs at their widest, and
  // the back narrowing and rising to the croup. A barrel drawn as a rectangle is
  // a crate, and the first draft of this view was a crate with four legs.
  ink.push(mass(smoothLoop([
    { x: -W * 0.82, y: legTop - D * 0.04 },
    { x: -W, y: legTop - D * 0.6 },
    { x: -W * 0.9, y: backY - BL * 0.28 },
    { x: -W * 0.58, y: croupY + BL * 0.22 },
    { x: -W * 0.2, y: croupY + BL * 0.02 },
    { x: 0, y: croupY - D * 0.03 },
    { x: W * 0.2, y: croupY + BL * 0.02 },
    { x: W * 0.58, y: croupY + BL * 0.22 },
    { x: W * 0.9, y: backY - BL * 0.28 },
    { x: W, y: legTop - D * 0.6 },
    { x: W * 0.82, y: legTop - D * 0.04 },
    { x: W * 0.3, y: legTop + D * 0.06 },
    { x: 0, y: legTop + D * 0.09 },
    { x: -W * 0.3, y: legTop + D * 0.06 },
  ], 4), art, 'body'));

  // The tail over the rump, hanging between the hind legs: from behind it is the
  // one thing that says which end of the animal you are looking at.
  if (view === 'back' && art.tail > 0.02) {
    const t = art.tail * px;
    const base = { x: yaw * W * 0.06, y: legTop - D * 0.02 };
    const tip = { x: base.x + gait * t * 0.1 + yaw * W * 0.08, y: base.y + Math.min(t * 0.5, LG * 0.5) };
    ink.push({
      pts: ribbon(
        quadSpine(base, { x: (base.x + tip.x) / 2, y: (base.y + tip.y) / 2 - D * 0.03 }, tip, 6),
        taper(7, Math.max(1.2, px * 0.04), Math.max(1.3, px * (0.035 + art.bushy * 0.1))),
      ),
      fill: art.dark,
      part: 'tail',
    });
  }

  // The back, seen from above: the crest of the spine, lit, with the groove down
  // its middle; the shoulders taking the light; the chest turning under. Without
  // them the body has no top and the animal is a badge.
  softBlob(detail, yaw * W * 0.08, croupY + BL * 0.34, W * 0.5, BL * 0.2, mix(art.coat, art.light, 0.45), 0.5);
  detail.push({
    pts: ribbon(
      quadSpine(
        { x: yaw * W * 0.04, y: backY - BL * 0.22 },
        { x: yaw * W * 0.07, y: (backY - BL * 0.22 + croupY + BL * 0.2) / 2 },
        { x: yaw * W * 0.09, y: croupY + BL * 0.2 },
        5,
      ),
      taper(6, Math.max(0.5, px * 0.01), Math.max(0.9, px * 0.024)),
    ),
    fill: art.dark,
    alpha: 0.3,
    part: 'shade',
  });
  softBlob(detail, yaw * W * 0.06, backY - D * 0.3, W * 0.7, D * 0.14, art.light, 0.28);
  softBlob(detail, yaw * W * 0.06, legTop - D * 0.06, W * 0.72, D * 0.1, art.dark, 0.36);

  // A lion's mane is the ruff round its neck, seen from above: a broad collar
  // behind the skull whose lower edge the muzzle comes out of. A disc round the
  // face turns any cat into a teddy bear, whichever cat it was meant to be.
  if (art.ruff === 'head') {
    // The mane is a collar round the skull, so it is drawn behind it and wider
    // than it: on top of the head it is a wig, and a wig is not a lion.
    ink.push({
      pts: furPts(hcx, cranY - HR * 0.02, hw * 1.86, HR * 1.22, 0, 0.13),
      fill: mix(art.coat, art.dark, 0.62),
      part: 'mane',
    });
  }

  // Ears and horns grow *out of the back of the skull*, so they are drawn before
  // it and the skull covers their roots: an ear painted over the face draws a
  // line across it, and a head with a line across it is a mask.
  earsAndHorns(ink, art, px, HR, cranY, view === 'front', hcx, noseX, noseY);

  if (view === 'front') {
    // The head from above: the muzzle comes out from **under** the brow, so the
    // muzzle is drawn first and the skull laid over its root. The other way round
    // the muzzle's own outline runs across the face — a dark V on the forehead —
    // and a head with a V on it is a mask, not an animal.
    ink.push(mass(
      ribbon(
        quadSpine(
          { x: hcx * 0.8, y: cranY + HR * 0.16 },
          { x: lerp(hcx, noseX, 0.5), y: lerp(cranY, noseY, 0.5) },
          { x: noseX, y: noseY },
          5,
        ),
        taper(6, hw * 0.86, hw * 0.4),
      ),
      art,
      'head',
    ));
    ink.push(mass(ellipsePts(hcx, cranY, hw, HR * 0.5, 0, 16), art, 'head'));
    // The brow catches the light, the muzzle turns away from it, and the eyes
    // sit on the sides of the skull where an animal's eyes are.
    softBlob(detail, hcx, cranY - HR * 0.22, hw * 0.72, HR * 0.15, art.light, 0.4);
    softBlob(detail, noseX, noseY - HR * 0.12, HR * 0.3, HR * 0.22, art.dark, 0.34);
    for (const s of [-1, 1]) {
      if (yaw > 0.35 && s < 0) continue;
      if (yaw < -0.35 && s > 0) continue;
      // An eye is a detail of a head big enough to carry one: two black dots on
      // a small skull are a face painted on a bag, and a face painted on a bag
      // is a teddy bear. Below the size where it can be an eye, it is not drawn.
      if (HR > 5) {
        detail.push({
          pts: ellipsePts(hcx + s * hw * 0.68, cranY - HR * 0.02, Math.max(0.6, HR * 0.1), Math.max(0.5, HR * 0.09), 0, 8),
          fill: INK,
          part: 'shade',
        });
        detail.push({
          pts: ellipsePts(hcx + s * hw * 0.68 + HR * 0.03, cranY - HR * 0.05, Math.max(0.3, HR * 0.032), Math.max(0.3, HR * 0.032), 0, 6),
          fill: art.light,
          alpha: 0.75,
          part: 'shade',
        });
      }
      if (HR > 4) {
        detail.push({
          pts: ellipsePts(noseX + s * HR * 0.12, noseY - HR * 0.02, Math.max(0.35, HR * 0.045), Math.max(0.3, HR * 0.04), 0, 6),
          fill: INK,
          alpha: 0.7,
          part: 'shade',
        });
      }
    }
  } else {
    // From behind the skull is a dome between the ears, the nape is in its shade:
    // there is no face on this side, and painting one is how a back view becomes
    // a portrait.
    ink.push(mass(ellipsePts(hcx, cranY + HR * 0.1, hw, HR * 0.52, 0, 14), art, 'head'));
    softBlob(detail, hcx, cranY + HR * 0.42, hw * 0.62, HR * 0.18, art.dark, 0.33);
  }

  // The animal stands where its heading puts it: a body off the axis is a body
  // seen three-quarters, and the whole drawing slides with it.
  const dx = turn * W * END.turnShift;
  if (dx !== 0) {
    for (const s of [...ink, ...detail]) for (const p of s.pts) p.x += dx;
  }
  return { ink, detail };
}

/** A soft turn of a surface: nested ellipses, each a whisper, so a coat shades
 *  instead of wearing a flat patch of another colour. */
function softBlob(out: Shape[], cx: number, cy: number, rx: number, ry: number, fill: string, strength: number, rot = 0): void {
  const rings = 3;
  for (let i = rings; i >= 1; i--) {
    const k = i / rings;
    out.push({ pts: ellipsePts(cx, cy, rx * k, ry * k, rot, 12), fill, alpha: strength / rings, part: 'shade' });
  }
}

/**
 * Ears and horns **in the plane of the back**: the head is seen from above, so a
 * pair of ears lies either side of the cranium and a pair of antlers spreads up
 * and out like the branches they are. Nothing here is drawn at its profile
 * height — a crown at its profile height, seen from above, is a pair of antennae.
 */
function earsAndHorns(
  ink: Shape[],
  art: Morphology,
  px: number,
  R: number,
  cranY: number,
  front: boolean,
  hx = 0,
  noseX = 0,
  noseY = 0,
): void {
  const hw = R * END.skull;
  if (art.ear > 0.02) {
    const e = art.ear * px;
    for (const s of [-1, 1]) {
      const base = { x: hx + s * hw * 0.85, y: cranY - R * 0.15 };
      if (art.earShape === 'round') {
        // A round ear is a cup on the side of the skull, not a disc on a stalk:
        // its centre sits on the skull's own edge, and its size is a fraction of
        // the head, not of the animal. An ear the size of half the face turns a
        // camel into a cartoon mouse.
        ink.push({
          pts: ellipsePts(base.x + s * hw * 0.16, base.y - R * 0.2, Math.max(1.1, hw * 0.32), Math.max(1, R * 0.26), s * 0.3, 10),
          fill: mix(art.coat, art.dark, 0.4),
          part: 'ear',
        });
      } else {
        const out = art.earShape === 'long' ? 0.5 : 0.72;
        const up = art.earShape === 'long' ? 0.9 : 0.62;
        const tip = { x: base.x + s * (hw * 0.45 + e * out), y: base.y - e * up };
        const spine = quadSpine(base, { x: base.x + s * e * out * 0.45, y: base.y - e * up * 0.5 }, tip, 5);
        const widths = taper(6, Math.max(1.2, hw * 0.5), Math.max(0.6, hw * 0.14));
        ink.push({ pts: ribbon(spine, widths), fill: mix(art.coat, art.dark, 0.35), part: 'ear' });
        if (e > 2.5) ink.push({ pts: ribbon(spine, widths.map((w) => w * 0.42)), fill: art.dark, part: 'ear' });
      }
    }
  }
  if (art.horn > 0.02) {
    const hn = art.horn * px;
    const bone = art.sweep === 'antler' ? ANTLER : art.sweep === 'tusk' ? TUSK : HORN;
    for (const s of [-1, 1]) {
      const base = { x: hx + s * hw * 0.45, y: cranY - R * 0.4 };
      if (art.sweep === 'antler') {
        // A crown seen from above spreads in the plane of the back: wide, and
        // not as tall as its profile. Out and up, with its points outward.
        const up = hn * 0.5;
        const out = hn * 0.62;
        const tip = { x: base.x + s * out, y: base.y - up };
        ink.push({
          pts: ribbon(quadSpine(base, { x: base.x + s * out * 0.18, y: base.y - up * 0.66 }, tip, 7), taper(8, Math.max(1.1, hw * 0.26), Math.max(0.6, hw * 0.08))),
          fill: bone,
          part: 'horn',
        });
        for (const t of [0.38, 0.68]) {
          const at = { x: base.x + s * out * t, y: base.y - up * t * 0.95 };
          ink.push({
            pts: ribbon(quadSpine(at, { x: at.x + s * hn * 0.16, y: at.y - hn * 0.1 }, { x: at.x + s * hn * 0.34, y: at.y - hn * 0.26 }, 4), taper(5, Math.max(0.8, hw * 0.1), Math.max(0.4, hw * 0.04))),
            fill: bone,
            part: 'horn',
          });
        }
      } else if (art.sweep === 'curved') {
        // The ibex's arc, seen from above: it goes up and back, so it is
        // foreshortened into a short hook beside the skull, not a hoop.
        const spine = cubicSpine(
          base,
          { x: base.x + s * hn * 0.18, y: base.y - hn * 0.42 },
          { x: base.x + s * hn * 0.36, y: base.y - hn * 0.2 },
          { x: base.x + s * hn * 0.3, y: base.y + hn * 0.06 },
          8,
        );
        ink.push({ pts: ribbon(spine, taper(9, Math.max(1.2, hw * 0.3), Math.max(0.7, hw * 0.09))), fill: bone, part: 'horn' });
      } else if (art.sweep === 'tusk') {
        // A tusk leaves the muzzle and curves up beside it — from above it is a
        // short crescent, not a horn on the forehead.
        const tbase = { x: (noseX || hx + s * hw * 0.5), y: (noseY || cranY + R) - R * 0.1 };
        const spine = quadSpine(tbase, { x: tbase.x + s * hn * 0.45, y: tbase.y + hn * 0.12 }, { x: tbase.x + s * hn * 0.5, y: tbase.y - hn * 0.34 }, 5);
        ink.push({ pts: ribbon(spine, taper(6, Math.max(1, hw * 0.2), Math.max(0.5, hw * 0.07))), fill: TUSK, part: 'horn' });
      } else {
        ink.push({
          pts: ribbon(quadSpine(base, { x: base.x + s * hn * 0.3, y: base.y - hn * 0.35 }, { x: base.x + s * hn * 0.5, y: base.y - hn * 0.62 }, 5), taper(6, Math.max(1.1, hw * 0.24), Math.max(0.5, hw * 0.07))),
          fill: bone,
          part: 'horn',
        });
      }
    }
  }
  if (!front) {
    // From behind the skull has no face on it: the ears are the silhouette, and
    // a dark nape under them closes the head to the neck.
    ink.push({ pts: ellipsePts(hx, cranY + R * 0.32, hw * 0.72, R * 0.26, 0, 12), fill: art.dark, part: 'shade' });
  }
}

// ---------------------------------------------------------------------------
// The public geometry: what a test reads and what the painter paints
// ---------------------------------------------------------------------------

/**
 * The animal as geometry, in its own space: the origin is between its feet, +x is
 * forward and y is up (so every point of the body is at a negative y).
 *
 * Nothing here touches a canvas and nothing here is random: the same look, view
 * and gait give the same polygons, which is what lets the frame be tested
 * against the drawing instead of hoped about.
 */
export function animalGeometry(look: AnimalLook, view: AnimalView, gait = 0, scale = 1, turn = 0): AnimalGeometry {
  const art = ANIMAL_ART[look.species];
  const px = pixelHeight(look, scale);
  return view === 'profile' ? profileGeometry(art, px, gait) : endGeometry(art, px, gait, view, Math.max(-1, Math.min(1, turn)));
}

/**
 * The box the drawing occupies at the four frames of the stride, in the same
 * space. A frame that does not contain it clips the animal; a frame that is much
 * larger wastes texture on every herd.
 */
export function animalBounds(look: AnimalLook, view: AnimalView, scale = 1): {
  minX: number; maxX: number; minY: number; maxY: number;
} {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const step of [0, 0.25, 0.5, 0.75]) {
    for (const turn of [-1, 0, 1]) {
      const g = animalGeometry(look, view, Math.sin(step * TAU), scale, turn);
      for (const s of [...g.ink, ...g.detail]) {
        for (const p of s.pts) {
          if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
          if (p.x < minX) minX = p.x;
          if (p.x > maxX) maxX = p.x;
          if (p.y < minY) minY = p.y;
          if (p.y > maxY) maxY = p.y;
        }
      }
    }
  }
  return { minX, maxX, minY, maxY };
}

/**
 * Paint one animal.
 *
 * `shadow` paints the same animal as its **plan view** — the shape it would throw
 * flat on the grass — in white, for the map to tint and lay along the light. It
 * is the animal's own silhouette, never a generic ellipse: a bison's shade has
 * its hump, a deer's has its neck.
 */
export function paintAnimal(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  look: AnimalLook,
  facing: number,
  step: number,
  moving: boolean,
  shadow = false,
  scale = 1,
): void {
  // The canvas is reused between frames (a herd repaints its animals on one
  // canvas each), so the picture starts from nothing every time: a body that
  // walked out of its old pose must not leave the old pose behind.
  ctx.clearRect(0, 0, w, h);
  const art = ANIMAL_ART[look.species];
  const px = pixelHeight(look, scale);
  const dir = ((Math.round(facing) % 8) + 8) % 8;
  const view = animalView(facing);
  const mirrored = dir >= 4;
  // Which of the three headings of that view this is: 1, 2 and 3 look at the
  // animal from the front, and only one of them is dead-on.
  const turn = dir === 1 || dir === 5 ? 1 : dir === 3 || dir === 7 ? -1 : 0;
  const floor = h - Math.max(1, px * 0.02);
  const cx = w / 2;
  const gait = moving ? Math.sin(stride(step) * TAU) : 0;

  ctx.save();
  ctx.translate(cx, floor);
  if (mirrored) ctx.scale(-1, 1);

  if (shadow) {
    paintPlan(ctx, art, px, view, gait);
  } else {
    const geom = animalGeometry(look, view, gait, scale, turn);
    // The trunk — body, neck, head, mane — is one volume and is lit as one: the
    // masses that make it share a single gradient over the animal's own box, so
    // where the neck lies over the shoulders there is no second ramp and no seam.
    const trunk = shapesBox(geom.ink.filter((s) => s.part === 'body' || s.part === 'neck' || s.part === 'head' || s.part === 'mane'));
    const line = Math.max(0.7, px * 0.026);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // ---- the ink pass: every part filled *and* stroked in the one dark value,
    // so the union is one silhouette with an outline around the whole animal ---
    for (const s of geom.ink) {
      trace(ctx, s.pts);
      ctx.fillStyle = INK;
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = line * 2;
      ctx.stroke();
    }
    // ---- the colour pass: the very same shapes, filled on top --------------
    // A mass is filled with its own ramp, not with a flat colour: the animal is
    // lit from the upper left by the same convention as a person's cloth, so a
    // body turns and a leg is round. The ink stroke stays only on the union,
    // because every stroke here is painted in the shape's own mid tone.
    for (const s of geom.ink) {
      trace(ctx, s.pts);
      const shared = s.part === 'body' || s.part === 'neck' || s.part === 'head' || s.part === 'mane';
      ctx.fillStyle = s.grad ? rampOf(ctx, s, shared ? trunk : undefined) : s.fill;
      ctx.fill();
      ctx.strokeStyle = s.fill;
      ctx.lineWidth = Math.max(0.6, line * 0.8);
      ctx.stroke();
    }
    // ---- the details: the eye, the nostril, the hoof, the light on the back --
    for (const s of geom.detail) {
      ctx.globalAlpha = s.alpha ?? 1;
      trace(ctx, s.pts);
      ctx.fillStyle = s.fill;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

/** The box a group of shapes occupies. */
function shapesBox(shapes: Shape[]): { minX: number; minY: number; maxX: number; maxY: number } | undefined {
  if (shapes.length === 0) return undefined;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of shapes) {
    for (const p of s.pts) {
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
  }
  return Number.isFinite(minX) ? { minX, minY, maxX, maxY } : undefined;
}

/**
 * The ramp of one mass: light at its upper left, the coat in the middle, the
 * shade at its lower right — the same convention as a person's cloth.
 *
 * The gradient runs across the shape's **narrow** side. A barrel is lit from
 * above, so its ramp is vertical; a leg is a cylinder, so its ramp goes across
 * it and the leg is round instead of a stick striped light on top and dark at
 * the bottom. With a `shared` box (the whole trunk) every mass of the trunk uses
 * that one gradient, which is what lets the neck lie on the shoulders without a
 * seam.
 */
function rampOf(
  ctx: CanvasRenderingContext2D,
  s: Shape,
  shared?: { minX: number; minY: number; maxX: number; maxY: number },
): CanvasGradient | string {
  const g = s.grad;
  if (!g) return s.fill;
  const b = shared ?? shapesBox([s]);
  if (!b) return s.fill;
  const w = b.maxX - b.minX;
  const h = b.maxY - b.minY;
  if (w < 0.5 && h < 0.5) return s.fill;
  const grad = w >= h
    // Wide: lit from above.
    ? ctx.createLinearGradient(b.minX + w * 0.15, b.minY, b.maxX - w * 0.05, b.maxY)
    // Tall: lit from the left, like a cylinder.
    : ctx.createLinearGradient(b.minX, b.minY + h * 0.12, b.maxX, b.maxY - h * 0.06);
  // The light lives on the rim and the coat owns the body: a ramp that is a
  // third of the way to white over the whole flank bleaches the animal, and a
  // bleached animal on saturated grass looks like a paper cut-out.
  grad.addColorStop(0, g.light);
  grad.addColorStop(0.26, s.fill);
  grad.addColorStop(0.68, mix(s.fill, g.dark, 0.6));
  grad.addColorStop(1, g.dark);
  return grad;
}

/** A polygon as a path. */
function trace(ctx: CanvasRenderingContext2D, pts: Vec[]): void {
  if (pts.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

/**
 * The animal as a shadow sees it: flat on the ground, white, to be tinted and
 * laid along the light by the map. It is the body's own plan — the length of the
 * animal, its hump, its neck, its head and the four feet it stands on — never
 * the same ellipse for every species.
 */
function paintPlan(ctx: CanvasRenderingContext2D, art: Morphology, px: number, view: AnimalView, gait: number): void {
  const L = art.len * px;
  const D = art.depth * px;
  const R = art.head * px;
  const W = art.width * px * 0.5;
  ctx.fillStyle = '#ffffff';
  ctx.filter = `blur(${Math.max(0.6, px * 0.03).toFixed(2)}px)`;
  if (view === 'profile') {
    // The barrel, as narrow as the animal is: a shadow as wide as the beast is
    // deep is the shadow of a barrel lying on its side.
    ctx.beginPath();
    ctx.ellipse(-L * 0.04, -D * 0.32, L * 0.5, W * 1.02 + art.hump * D * 0.3, 0, 0, TAU);
    ctx.fill();
    // The neck and the head, out in front of the shoulders.
    const hx = L * 0.38 + px * art.neck * 0.34 + R * 0.62;
    const hy = -D * 0.3 - px * art.neck - R * 0.4;
    ctx.beginPath();
    ctx.ellipse(hx, hy, R * 1.2, R * 0.9, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(hx - R * 0.8, (hy - D * 0.3) / 2 - D * 0.12, R * 0.7, Math.abs(hy + D * 0.3) * 0.4 + 1, 0, 0, TAU);
    ctx.fill();
    // The four feet, on the ground where they are this frame.
    const sw = gait * L * 0.06;
    for (const [fx, dir] of [[L * 0.24, sw], [L * 0.24 - L * 0.02, -sw], [-L * 0.24, -sw], [-L * 0.24, sw]] as const) {
      ctx.beginPath();
      ctx.ellipse(fx + dir, -D * 0.1, Math.max(1, px * 0.07), Math.max(1, px * 0.045), 0, 0, TAU);
      ctx.fill();
    }
    if (art.horn > 0.05) {
      ctx.beginPath();
      ctx.ellipse(hx - R * 0.2, hy - art.horn * px * 0.3, R * 0.7, Math.max(1, art.horn * px * 0.4), 0, 0, TAU);
      ctx.fill();
    }
  } else {
    // Seen down its own axis the footprint is the body from above — narrow, and
    // as long as the torso, foreshortened by the tilt — with the head in front of
    // the chest and the four feet at their spread.
    const Lp = L * 0.5;
    ctx.beginPath();
    ctx.ellipse(0, -Lp * 0.52, W, Lp * 0.56, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, -Lp * 0.02, R * 0.66, R * 0.6, 0, 0, TAU);
    ctx.fill();
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(s * W * 0.72, -Lp * 0.12, Math.max(1, px * 0.055), Math.max(1, px * 0.04), 0, 0, TAU);
      ctx.fill();
    }
  }
  ctx.filter = 'none';
}
