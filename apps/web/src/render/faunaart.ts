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
    coat: '#9d8a68', dark: '#6e5f47', light: '#c3b191', len: 1.45, depth: 0.55, leg: 0.3, legW: 0.12,
    hind: 1.35, thigh: 2.4, neck: 0.05, neckW: 0.2, head: 0.24, snout: 1, jaw: 0.4,
    ear: 0.75, earShape: 'long', horn: 0, sweep: 'none', hump: 0.05, tail: 0.18, bushy: 0.9,
    ruff: 'none', dapple: false, paw: 'paw',
  },
  gazelle: {
    coat: '#b58d5c', dark: '#7d5c38', light: '#dcc39a', len: 1.25, depth: 0.42, leg: 0.6, legW: 0.055,
    hind: 1.05, thigh: 1.4, neck: 0.45, neckW: 0.09, head: 0.13, snout: 1.3, jaw: 0.45,
    ear: 0.18, earShape: 'blade', horn: 0.32, sweep: 'short', hump: 0, tail: 0.22, bushy: 0.5,
    ruff: 'none', dapple: false, paw: 'hoof',
  },
  deer: {
    coat: '#9c7549', dark: '#6b4c2c', light: '#c9a778', len: 1.35, depth: 0.48, leg: 0.52, legW: 0.065,
    hind: 1, thigh: 1.35, neck: 0.42, neckW: 0.13, head: 0.13, snout: 1.5, jaw: 0.55,
    ear: 0.22, earShape: 'blade', horn: 0.5, sweep: 'antler', hump: 0, tail: 0.16, bushy: 0.35,
    ruff: 'none', dapple: true, paw: 'hoof',
  },
  reindeer: {
    coat: '#8a7a63', dark: '#5d5142', light: '#b8a992', len: 1.3, depth: 0.5, leg: 0.48, legW: 0.075,
    hind: 1, thigh: 1.4, neck: 0.4, neckW: 0.14, head: 0.15, snout: 1.35, jaw: 0.5,
    ear: 0.17, earShape: 'blade', horn: 0.55, sweep: 'antler', hump: 0.05, tail: 0.12, bushy: 0.6,
    ruff: 'shoulder', dapple: false, paw: 'hoof',
  },
  ibex: {
    coat: '#a68e6b', dark: '#75604a', light: '#cbb896', len: 1.15, depth: 0.5, leg: 0.45, legW: 0.07,
    hind: 1, thigh: 1.5, neck: 0.38, neckW: 0.13, head: 0.14, snout: 1.3, jaw: 0.6,
    ear: 0.15, earShape: 'blade', horn: 0.7, sweep: 'curved', hump: 0.05, tail: 0.14, bushy: 0.4,
    ruff: 'none', dapple: false, paw: 'hoof',
  },
  boar: {
    coat: '#5f5347', dark: '#3d352c', light: '#857569', len: 1.4, depth: 0.62, leg: 0.33, legW: 0.09,
    hind: 0.95, thigh: 1.5, neck: 0.1, neckW: 0.28, head: 0.19, snout: 1.5, jaw: 0.7,
    ear: 0.16, earShape: 'round', horn: 0.14, sweep: 'tusk', hump: 0.1, tail: 0.14, bushy: 0.2,
    ruff: 'shoulder', dapple: false, paw: 'hoof',
  },
  bison: {
    coat: '#4b3d31', dark: '#2f261e', light: '#6f5c49', len: 1.5, depth: 0.66, leg: 0.36, legW: 0.085,
    hind: 0.95, thigh: 1.5, neck: 0.14, neckW: 0.34, head: 0.18, snout: 1.2, jaw: 0.6,
    ear: 0.11, earShape: 'round', horn: 0.16, sweep: 'short', hump: 0.3, tail: 0.2, bushy: 0.5,
    ruff: 'shoulder', dapple: false, paw: 'hoof',
  },
  camel: {
    coat: '#b8a279', dark: '#8b7653', light: '#dccb9f', len: 1.45, depth: 0.5, leg: 0.72, legW: 0.085,
    hind: 1, thigh: 1.25, neck: 0.5, neckW: 0.17, head: 0.17, snout: 1.3, jaw: 0.45,
    ear: 0.1, earShape: 'round', horn: 0, sweep: 'none', hump: 0.2, tail: 0.22, bushy: 0.35,
    ruff: 'none', dapple: false, paw: 'hoof',
  },
  wolf: {
    coat: '#6f6a61', dark: '#474339', light: '#9d9789', len: 1.35, depth: 0.42, leg: 0.52, legW: 0.055,
    hind: 0.98, thigh: 1.35, neck: 0.28, neckW: 0.13, head: 0.15, snout: 1.6, jaw: 0.55,
    ear: 0.19, earShape: 'blade', horn: 0, sweep: 'none', hump: 0, tail: 0.45, bushy: 0.95,
    ruff: 'none', dapple: false, paw: 'paw',
  },
  lion: {
    coat: '#c09a58', dark: '#8e6c37', light: '#e2c58f', len: 1.4, depth: 0.48, leg: 0.5, legW: 0.08,
    hind: 0.95, thigh: 1.45, neck: 0.2, neckW: 0.2, head: 0.21, snout: 1.1, jaw: 0.55,
    ear: 0.1, earShape: 'round', horn: 0, sweep: 'none', hump: 0.02, tail: 0.5, bushy: 0.15,
    ruff: 'head', dapple: false, paw: 'paw',
  },
  bear: {
    coat: '#4a3e33', dark: '#2c241c', light: '#6d5c4b', len: 1.25, depth: 0.62, leg: 0.38, legW: 0.12,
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
  /** The barrel's seen width, as a fraction of its depth. */
  barrel: 0.68,
  /** The skull's radius seen down its axis, from the profile's. */
  skull: 1.45,
  /**
   * How much narrower than tall a head is when it faces the camera. A skull is
   * a wedge seen from the side and a tall oval seen head-on, never a disc: a
   * round head with two round ears on it is a teddy bear, whichever animal it
   * was meant to be.
   */
  skullWide: 0.8,
  /** How much of the neck is drawn; the rest points at the camera. */
  neck: 0.62,
  /** Where the head hangs, in skull radii, below the end of the drawn neck. */
  drop: 0.18,
  /** How much of the chest's depth the neck leaves from, as in the profile. */
  base: 0.58,
};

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
  /** 1 by default; a shade or a highlight sits on the coat. */
  alpha?: number;
}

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

  const leg = (x: number, sw: number, top: number, topW: number, fill: string): void => {
    // Only the leg that is swinging forward leaves the ground: the ones that
    // carry the animal stay on it, which is what a stride is.
    const lift = Math.max(0, sw / Math.max(1e-3, LG * 0.34)) * LG * 0.12;
    const knee = { x: x + sw * 0.42, y: top * 0.45 };
    // The limb ends at the ankle and the foot is its own mass under it, so the
    // ribbon's end cap can never poke through the ground the animal stands on.
    const shoe = { x: x + sw, y: -lift };
    const ankle = { x: shoe.x, y: shoe.y - Math.max(hoofH, footW * 0.6) };
    ink.push({ pts: limb({ x, y: top }, knee, ankle, topW, Math.max(footW, topW * 0.6), footW), fill });
    ink.push({ pts: footShape(shoe, footW, hoofH, art.paw), fill: art.paw === 'hoof' ? HOOF : art.dark });
  };

  // The hip sits as high as the animal's own hind leg reaches: a hare's is above
  // its shoulder, a bison's below it.
  const jointF = legTop - D * 0.22;
  const jointH = -HG - D * 0.22;
  // The far side first: legs in the dark value so the near pair stands in front.
  // The top of each limb is far wider than its cannon bone: that widening is the
  // thigh and the arm, and it is what stops a leg from being a table leg.
  leg(chestX - L * 0.33, -swingA, jointF, art.legW * px * 1.25, art.dark);
  leg(rumpX + L * 0.18, swingA, jointH, art.legW * px * art.thigh * 1.35, art.dark);
  // The near pair, in the coat.
  leg(rumpX + L * 0.24, -swingA, jointH, art.legW * px * art.thigh * 1.7, art.coat);
  leg(chestX - L * 0.26, swingA, jointF, art.legW * px * 1.45, art.coat);

  // ---- the tail, from behind the body --------------------------------------
  if (art.tail > 0.02 && art.bushy > 0.45) {
    const t = art.tail * px;
    const base = { x: rumpX + L * 0.04, y: backY + D * 0.4 };
    const tip = { x: rumpX - t * 0.55, y: backY + D * 0.55 + t * 0.55 };
    const spine = quadSpine(base, { x: rumpX - t * 0.75, y: backY + D * 0.5 }, tip, 6);
    ink.push({ pts: ribbon(spine, taper(7, Math.max(1, px * 0.045), Math.max(1.4, px * (0.05 + art.bushy * 0.14)))), fill: art.dark });
  }

  // ---- the torso -----------------------------------------------------------
  // Anchors, clockwise from the rump: the croup, the back, the withers, the
  // neck base, the chest, the breast, the brisket, the belly, the flank, the
  // haunch. The tuck of the flank and the rise of the withers are what tells a
  // deer from a boar before any head is drawn.
  const bodyAnchors: Vec[] = [
    { x: rumpX + L * 0.03, y: backY + D * 0.16 },
    { x: rumpX + L * 0.24, y: backY - D * 0.02 },
    { x: rumpX + L * 0.52, y: humpY },
    { x: chestX - L * 0.14, y: humpY + D * 0.12 },
    { x: chestX - L * 0.02, y: backY + D * 0.45 },
    { x: chestX + L * 0.02, y: legTop - D * 0.04 },
    { x: chestX - L * 0.09, y: bellyY },
    { x: rumpX + L * 0.42, y: bellyY - D * 0.05 },
    { x: rumpX + L * 0.24, y: bellyY - D * 0.17 },
    { x: rumpX + L * 0.1, y: legTop + D * 0.06 },
    { x: rumpX - L * 0.02, y: backY + D * 0.6 },
  ];
  ink.push({ pts: smoothLoop(bodyAnchors, 4), fill: art.coat });

  // The haunch and the shoulder, over the top of their legs: two masses that
  // belong to the animal, so the limbs come out of it and not from under it.
  ink.push({ pts: ellipsePts(rumpX + L * 0.24, backY + D * 0.5, L * 0.17, D * 0.56, -0.22, 16), fill: art.coat });
  ink.push({ pts: ellipsePts(chestX - L * 0.26, backY + D * 0.46, L * 0.14, D * 0.5, 0.18, 16), fill: art.coat });

  // A shaggy cape over the shoulders: what makes a bison's head sit low. It is
  // the coat's own fur in its winter tone, not a hole cut in the animal.
  if (art.ruff === 'shoulder') {
    ink.push({
      pts: furPts(chestX - L * 0.2, backY + D * 0.48, L * 0.22, D * 0.54, -0.12, 0.2),
      fill: mix(art.coat, art.dark, 0.72),
    });
  }

  // ---- the neck ------------------------------------------------------------
  const neckBase = { x: chestX - L * 0.16, y: backY + D * 0.58 - art.hump * px * 0.5 };
  // A long neck carries the head forward as well as up: a camel's head is ahead
  // of its chest, not stacked on it the way a giraffe's is on a pole.
  const reach = neckReach(art, px);
  const neckEnd = { x: neckBase.x + px * art.neck * 0.34 + reach, y: neckBase.y - px * art.neck };
  const neckW = Math.max(1.6, art.neckW * px);
  ink.push({
    pts: ribbon(
      quadSpine(neckBase, { x: neckBase.x + px * art.neck * 0.45 + reach * 0.6, y: (neckBase.y + neckEnd.y) / 2 }, neckEnd, 6),
      taper(7, neckW, neckW * 0.66),
    ),
    fill: art.coat,
  });

  // ---- the head ------------------------------------------------------------
  const hx = neckEnd.x + R * 0.62;
  const hy = neckEnd.y - R * 0.18;
  const sn = art.snout;
  const headAnchors: Vec[] = [
    { x: hx - R * 0.9, y: hy - R * 0.5 },
    { x: hx - R * 0.2, y: hy - R * 0.9 },
    { x: hx + R * 0.5, y: hy - R * 0.66 },
    { x: hx + R * (0.58 + sn * 0.5), y: hy - R * 0.26 },
    { x: hx + R * (0.74 + sn * 0.7), y: hy + R * 0.02 },
    { x: hx + R * (0.7 + sn * 0.66), y: hy + R * 0.28 },
    { x: hx + R * (0.44 + sn * 0.42), y: hy + R * (0.4 + art.jaw * 0.2) },
    { x: hx + R * 0.02, y: hy + R * (0.46 + art.jaw * 0.42) },
    { x: hx - R * 0.6, y: hy + R * 0.26 },
  ];
  // A lion's mane is a ring around the head, and it goes on first.
  if (art.ruff === 'head') {
    ink.push({ pts: furPts(hx + R * 0.12, hy - R * 0.04, R * 1.55, R * 1.6, 0, 0.16), fill: art.dark });
  }
  ink.push({ pts: smoothLoop(headAnchors, 4), fill: art.coat });

  // ---- the ear -------------------------------------------------------------
  const earBase = { x: hx - R * 0.52, y: hy - R * 0.55 };
  if (art.ear > 0.02) {
    const e = art.ear * px;
    if (art.earShape === 'round') {
      ink.push({ pts: ellipsePts(earBase.x - R * 0.05, earBase.y - e * 0.35, Math.max(1.4, R * 0.4), Math.max(1.4, R * 0.38), -0.2, 12), fill: art.dark });
    } else {
      const tip = art.earShape === 'long'
        ? { x: earBase.x - e * 0.35, y: earBase.y - e }
        : { x: earBase.x - e * 0.12, y: earBase.y - e };
      const spine = quadSpine(earBase, { x: earBase.x - e * 0.1, y: earBase.y - e * 0.6 }, tip, 5);
      ink.push({ pts: ribbon(spine, taper(6, Math.max(1.6, R * 0.42), Math.max(0.8, R * 0.1))), fill: art.dark });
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
        ink.push({ pts: ribbon(spine, taper(9, Math.max(1.2, R * 0.17), Math.max(0.7, R * 0.06))), fill: tone });
        // Tines: a crown is a beam with points, and no two crowns are the same.
        for (const t of [0.34, 0.62]) {
          const at = spine[Math.round(t * (spine.length - 1))];
          const tip = { x: at.x + hn * 0.3, y: at.y - hn * 0.42 };
          ink.push({
            pts: ribbon(quadSpine(at, { x: at.x + hn * 0.16, y: at.y - hn * 0.24 }, tip, 4), taper(5, Math.max(0.9, R * 0.09), Math.max(0.5, R * 0.035))),
            fill: tone,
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
      ink.push({ pts: ribbon(spine, taper(11, Math.max(1.4, R * 0.2), Math.max(0.7, R * 0.05))), fill: bone });
    } else if (art.sweep === 'tusk') {
      const base = { x: hx + R * (0.5 + sn * 0.32), y: hy + R * (0.3 + art.jaw * 0.2) };
      const spine = quadSpine(base, { x: base.x + hn * 0.5, y: base.y - hn * 0.4 }, { x: base.x + hn * 0.55, y: base.y - hn }, 5);
      ink.push({ pts: ribbon(spine, taper(6, Math.max(1.2, R * 0.14), Math.max(0.5, R * 0.04))), fill: bone });
    } else {
      const spine = quadSpine(hornBase, { x: hornBase.x + hn * 0.05, y: hornBase.y - hn * 0.6 }, { x: hornBase.x + hn * 0.12, y: hornBase.y - hn }, 5);
      ink.push({ pts: ribbon(spine, taper(6, Math.max(1.3, R * 0.15), Math.max(0.6, R * 0.045))), fill: bone });
    }
  }

  // ---- the shading the coat is made of -------------------------------------
  const backSpine = [
    { x: rumpX + L * 0.18, y: backY - D * 0.02 },
    { x: rumpX + L * 0.5, y: humpY + D * 0.06 },
    { x: chestX - L * 0.18, y: humpY + D * 0.24 },
  ];
  detail.push({ pts: ribbon(backSpine, [px * 0.02, px * 0.03, px * 0.015]), fill: art.light, alpha: 0.45 });
  detail.push({
    pts: ribbon([
      { x: rumpX + L * 0.42, y: bellyY - D * 0.04 },
      { x: rumpX + L * 0.2, y: bellyY - D * 0.16 },
      { x: chestX - L * 0.1, y: bellyY - D * 0.01 },
    ], [px * 0.02, px * 0.045, px * 0.02]),
    fill: art.dark,
    alpha: 0.22,
  });
  // The turn of the barrel: the belly in its own shade and the shoulder in the
  // light, both nested whispers — a coat that curves, never a patch laid on it.
  softBlob(detail, chestX - L * 0.38, backY + D * 0.44, L * 0.14, D * 0.34, art.light, 0.22, 0.14);
  if (art.dapple) {
    for (let i = 0; i < 5; i++) {
      const t = (i + 1) / 6;
      detail.push({
        pts: ellipsePts(rumpX + L * (0.3 + t * 0.45), backY + D * (0.24 + (i % 2) * 0.14), Math.max(1, px * 0.045), Math.max(0.7, px * 0.028), 0, 8),
        fill: art.light,
        alpha: 0.3,
      });
    }
  }

  // ---- the face ------------------------------------------------------------
  const eye = { x: hx + R * 0.22, y: hy - R * 0.26 };
  detail.push({ pts: ellipsePts(eye.x, eye.y, Math.max(0.8, R * 0.15), Math.max(0.7, R * 0.13), 0, 8), fill: INK });
  detail.push({ pts: ellipsePts(hx + R * (0.68 + sn * 0.66), hy + R * 0.06, Math.max(0.6, R * 0.1), Math.max(0.5, R * 0.08), 0, 8), fill: art.dark });
  if (art.jaw > 0.5) {
    // A jaw line: the mouth of an animal that has one.
    detail.push({
      pts: ribbon([
        { x: hx + R * (0.6 + sn * 0.6), y: hy + R * 0.3 },
        { x: hx + R * (0.3 + sn * 0.3), y: hy + R * 0.42 },
        { x: hx + R * 0.1, y: hy + R * (0.4 + art.jaw * 0.3) },
      ], [px * 0.012, px * 0.016, px * 0.01]),
      fill: INK,
      alpha: 0.55,
    });
  }
  return { ink, detail };
}

// ---------------------------------------------------------------------------
// Front and back: the animal seen down its own axis
// ---------------------------------------------------------------------------

/**
 * The animal from the front or from behind.
 *
 * `turn` is how far it is off dead-on, -1..1: in an isometric projection a body
 * facing the camera is never square to it, so the head sits a little to one side
 * of the barrel, one ear and one eye are the ones you see, and the muzzle comes
 * round the corner. A perfectly symmetric animal is the picture of a lollipop;
 * a turned one is the picture of a deer.
 */
function endGeometry(art: Morphology, px: number, gait: number, view: AnimalView, turn = 0): AnimalGeometry {
  const ink: Shape[] = [];
  const detail: Shape[] = [];
  const D = art.depth * px;
  const R = art.head * px;
  const LG = art.leg * px;
  const W = D * END.barrel;
  const legTop = -LG;
  // The top of the back, the same line the profile puts its withers on: an
  // animal that turns does not grow taller, so the two views share it.
  const backY = legTop - D;
  const swingA = gait * LG * 0.3;
  const hoofH = Math.max(1.2, LG * 0.12);
  const footW = Math.max(1.8, art.legW * px * 1.3);
  // The skull seen down its own axis: a little larger than its radius in
  // profile, because from here the brow and the cheeks are the silhouette.
  const HR = R * END.skull;
  /** The same skull across: a face is narrower than it is tall. */
  const HW = HR * END.skullWide;
  // Only the foreshortened part of the neck is drawn; the head sits on it low,
  // because a head-on animal holds its head over its chest, not on a pole.
  const headY = backY + D * END.base - px * art.neck * END.neck - R * END.drop;
  const hcx = turn * HR * 0.8;

  const leg = (x: number, sw: number, thick: number, fill: string): void => {
    const lift = Math.max(0, sw / Math.max(1e-3, LG * 0.3)) * LG * 0.1;
    const shoe = { x: x + sw * 0.22, y: -lift };
    const ankle = { x: shoe.x, y: shoe.y - Math.max(hoofH, footW * 0.55) };
    ink.push({
      pts: limb(
        { x, y: legTop - D * 0.42 },
        { x: x + sw * 0.16, y: -LG * 0.52 },
        ankle,
        thick,
        Math.max(footW, thick * 0.62),
        footW * 0.9,
      ),
      fill,
    });
    ink.push({ pts: footShape(shoe, footW, hoofH, art.paw), fill: art.paw === 'hoof' ? HOOF : art.dark });
  };

  // The far pair first, then the barrel, then the near pair: four legs at two
  // depths, and the body covers the joint where they enter it. From behind the
  // hind legs are the near pair, from the front the fore ones.
  for (const s of [-1, 1]) leg(s * W * 0.24 - turn * W * 0.16, -swingA * s, art.legW * px * art.thigh * 0.9, art.dark);
  // The barrel: shoulders that slope, a flank that is the widest part, a belly
  // that turns under. The four corners of the old shape are what make an animal
  // look like a sack; there are none here.
  ink.push({ pts: smoothLoop([
    { x: -W * 0.5 + turn * W * 0.12, y: backY + D * 0.02 },
    { x: -W * 0.84, y: backY + D * 0.24 },
    { x: -W * 0.97, y: legTop - D * 0.44 },
    { x: -W * 0.76, y: legTop - D * 0.04 },
    { x: -W * 0.4, y: legTop + D * 0.09 },
    { x: 0, y: legTop + D * 0.12 },
    { x: W * 0.4, y: legTop + D * 0.09 },
    { x: W * 0.76, y: legTop - D * 0.04 },
    { x: W * 0.97, y: legTop - D * 0.44 },
    { x: W * 0.84, y: backY + D * 0.24 },
    { x: W * 0.5 + turn * W * 0.12, y: backY + D * 0.02 },
    { x: turn * W * 0.16, y: backY - D * 0.03 },
  ], 4), fill: art.coat });
  for (const s of [-1, 1]) leg(s * W * 0.42, swingA * s, art.legW * px * art.thigh * 1.6, art.coat);
  // The haunch (or the shoulder) over each near leg: the mass that makes a leg
  // grow out of the animal instead of hanging beside it.
  for (const s of [-1, 1]) {
    ink.push({ pts: ellipsePts(s * W * 0.5, legTop - D * 0.3, W * 0.5, D * 0.42, s * 0.08, 14), fill: art.coat });
    ink.push({ pts: ellipsePts(s * W * 0.44, legTop - D * 0.72, W * 0.4, D * 0.26, s * 0.14, 14), fill: art.coat });
  }
  // The coat turns: the near flank in the light, the belly in its own shade, so
  // a body is a body and not a patch of colour.
  softBlob(detail, -W * 0.12 + turn * W * 0.5, backY + D * 0.56, W * 0.5, D * 0.48, art.light, 0.2, 0.12);
  softBlob(detail, 0, legTop + D * 0.01, W * 0.6, D * 0.22, art.dark, 0.2);

  // The neck rises from the shoulder line to the head in both views; what
  // differs is what the head is: a face, or the back of a skull.
  const neckW0 = Math.max(3, Math.min(W * 1.15, art.neckW * px * 2.8));
  const neckW1 = Math.max(2.4, HR * 0.95);
  if (view === 'front') {
    // The chest between the forelegs: an animal is deep here, not hollow.
    ink.push({ pts: ellipsePts(0, legTop - D * 0.06, W * 0.68, D * 0.36, 0, 14), fill: art.coat });
    // The neck is a wedge off the chest, not a column: wide where it leaves the
    // shoulders, narrow where the skull takes over.
    ink.push({
      pts: ribbon(
        cubicSpine(
          { x: turn * W * 0.22, y: backY + D * 0.52 },
          { x: turn * W * 0.16, y: backY + D * 0.14 },
          { x: hcx * 0.6, y: (backY + headY) / 2 + HR * 0.1 },
          { x: hcx, y: headY + HR * 0.55 },
          8,
        ),
        taper(9, neckW0, neckW1),
      ),
      fill: art.coat,
    });
    // The sternum: the seam down the breast, between the two forelegs.
    detail.push({
      pts: ribbon(
        quadSpine({ x: turn * W * 0.05, y: legTop - D * 0.55 }, { x: turn * W * 0.03, y: legTop - D * 0.2 }, { x: turn * W * 0.06, y: legTop + D * 0.04 }, 5),
        taper(6, Math.max(0.8, px * 0.02), Math.max(1.1, px * 0.042)),
      ),
      fill: art.dark,
      alpha: 0.3,
    });
    if (art.ruff === 'head') {
      ink.push({ pts: furPts(hcx, headY + R * 0.25, R * 1.45, R * 1.55, 0, 0.16), fill: art.dark });
    }
    // The head: a wedge, wider at the brow than at the muzzle, and narrower than
    // it is tall — a face, not a porthole — turned with the animal so the near
    // cheek is the one you see.
    ink.push({ pts: smoothLoop([
      { x: hcx - HW * 0.62, y: headY - HR * 0.82 },
      { x: hcx, y: headY - HR * 1.0 },
      { x: hcx + HW * 0.62, y: headY - HR * 0.82 },
      { x: hcx + HW * 0.82, y: headY - HR * 0.08 },
      { x: hcx + HW * 0.6, y: headY + HR * 0.6 },
      { x: hcx + HW * 0.32, y: headY + HR * 0.96 },
      { x: hcx - HW * 0.32, y: headY + HR * 0.96 },
      { x: hcx - HW * 0.6, y: headY + HR * 0.6 },
      { x: hcx - HW * 0.82, y: headY - HR * 0.08 },
    ], 4), fill: art.coat });
    // The muzzle, coming at the camera and a little round the corner.
    ink.push({ pts: ellipsePts(hcx + turn * HW * 0.42, headY + HR * (0.6 + art.jaw * 0.2), HW * (0.62 + Math.abs(turn) * 0.12), HR * 0.38, 0, 14), fill: art.dark });
    for (const s of [-1, 1]) {
      if (turn >= 0.5 && s < 0) continue;
      if (turn <= -0.5 && s > 0) continue;
      detail.push({ pts: ellipsePts(hcx + s * HW * 0.42, headY - HR * 0.22, Math.max(0.9, HR * 0.16), Math.max(0.8, HR * 0.14), 0, 8), fill: INK });
      detail.push({ pts: ellipsePts(hcx + s * HW * 0.21 + turn * HW * 0.24, headY + HR * (0.58 + art.jaw * 0.2), Math.max(0.5, HR * 0.08), Math.max(0.5, HR * 0.06), 0, 6), fill: INK });
      // The cheek turns away from the light, so the face is not a flat disc.
      softBlob(detail, hcx + s * HW * 0.62, headY + HR * 0.14, HW * 0.42, HR * 0.4, art.dark, 0.22);
    }
    earsAndHorns(ink, art, px, HW, headY, true, hcx);
  } else {
    // From behind: the groove of the spine, the haunches, the tail from the top
    // of the rump, and the neck going away with the back of the skull on it.
    softBlob(detail, turn * W * 0.1, backY + D * 0.5, W * 0.16, D * 0.52, art.dark, 0.16);
    const t = art.tail * px;
    if (t > 0.02) {
      const base = { x: turn * W * 0.2, y: backY + D * 0.2 };
      const tip = { x: base.x + gait * t * 0.1, y: base.y + Math.max(t * 0.72, D * 0.6) };
      ink.push({
        pts: ribbon(
          quadSpine(base, { x: (base.x + tip.x) / 2 + turn * t * 0.06, y: (base.y + tip.y) / 2 }, tip, 6),
          taper(7, Math.max(1.3, px * 0.055), Math.max(1.5, px * (0.05 + art.bushy * 0.15))),
        ),
        fill: art.dark,
      });
      if (art.bushy < 0.25) {
        ink.push({ pts: furPts(tip.x, tip.y, Math.max(0.9, px * 0.055), Math.max(1, px * 0.075), 0, 0.2, 12), fill: art.dark });
      }
    }
    ink.push({
      pts: ribbon(
        cubicSpine(
          { x: turn * W * 0.22, y: backY + D * 0.52 },
          { x: turn * W * 0.16, y: backY + D * 0.14 },
          { x: hcx * 0.6, y: (backY + headY) / 2 + HR * 0.1 },
          { x: hcx, y: headY + HR * 0.55 },
          8,
        ),
        taper(9, neckW0 * 0.9, neckW1),
      ),
      fill: art.coat,
    });
    // The head from behind: a skull between two ears, the nape below it.
    ink.push({ pts: ellipsePts(hcx, headY + HR * 0.18, HW * 0.95, HR * 0.66, 0, 14), fill: art.coat });
    earsAndHorns(ink, art, px, HW, headY, false, hcx);
  }
  return { ink, detail };
}

/** A soft turn of a surface: nested ellipses, each a whisper, so a coat shades
 *  instead of wearing a flat patch of another colour. */
function softBlob(out: Shape[], cx: number, cy: number, rx: number, ry: number, fill: string, strength: number, rot = 0): void {
  const rings = 3;
  for (let i = rings; i >= 1; i--) {
    const k = i / rings;
    out.push({ pts: ellipsePts(cx, cy, rx * k, ry * k, rot, 12), fill, alpha: strength / rings });
  }
}

/** Ears and horns from the front (a pair) or from behind (a pair, seen from the
 *  back), on a head whose centre is `hx` — never on the axis of the barrel. */
function earsAndHorns(ink: Shape[], art: Morphology, px: number, R: number, headY: number, front: boolean, hx = 0): void {
  if (art.ear > 0.02) {
    const e = art.ear * px;
    for (const s of [-1, 1]) {
      const base = { x: hx + s * R * 0.62, y: headY - R * 0.55 };
      if (art.earShape === 'round') {
        ink.push({ pts: ellipsePts(base.x + s * R * 0.08, base.y - e * 0.4, Math.max(1.3, R * 0.34), Math.max(1.3, R * 0.32), s * 0.2, 10), fill: art.dark });
      } else {
        const tip = { x: base.x + s * e * (art.earShape === 'long' ? 0.3 : 0.45), y: base.y - e };
        ink.push({ pts: ribbon(quadSpine(base, { x: base.x + s * e * 0.12, y: base.y - e * 0.6 }, tip, 4), taper(5, Math.max(1.3, R * 0.34), Math.max(0.7, R * 0.08))), fill: art.dark });
      }
    }
  }
  if (art.horn > 0.02) {
    const hn = art.horn * px;
    const bone = art.sweep === 'antler' ? ANTLER : art.sweep === 'tusk' ? TUSK : HORN;
    for (const s of [-1, 1]) {
      const base = { x: hx + s * R * 0.42, y: headY - R * 0.8 };
      if (art.sweep === 'antler') {
        // A beam grows up and *back*: seen head-on it is foreshortened, so it
        // spreads wide and stays low. An antler drawn at its profile height is
        // a pair of antennae on a barrel, and every deer becomes a cross.
        const up = hn * 0.52;
        const out = hn * 0.8;
        ink.push({
          pts: ribbon(
            quadSpine(base, { x: base.x + s * out * 0.42, y: base.y - up * 0.62 }, { x: base.x + s * out, y: base.y - up }, 7),
            taper(8, Math.max(1.1, R * 0.16), Math.max(0.6, R * 0.05)),
          ),
          fill: bone,
        });
        for (const t of [0.42, 0.72]) {
          const at = { x: base.x + s * out * t, y: base.y - up * t * 0.92 };
          ink.push({
            pts: ribbon(
              quadSpine(at, { x: at.x + s * hn * 0.12, y: at.y - hn * 0.14 }, { x: at.x + s * hn * 0.26, y: at.y - hn * 0.3 }, 4),
              taper(5, Math.max(0.8, R * 0.08), Math.max(0.4, R * 0.03)),
            ),
            fill: bone,
          });
        }
      } else if (art.sweep === 'curved') {
        // A horn that sweeps back is seen almost end-on from here: a short,
        // thick arc that goes up and out, not a pair of antennae.
        ink.push({
          pts: ribbon(quadSpine(base, { x: base.x + s * hn * 0.18, y: base.y - hn * 0.26 }, { x: base.x + s * hn * 0.26, y: base.y - hn * 0.5 }, 7), taper(9, Math.max(1.4, R * 0.24), Math.max(0.8, R * 0.08))),
          fill: bone,
        });
      } else {
        ink.push({ pts: ribbon(quadSpine(base, { x: base.x + s * hn * 0.35, y: base.y - hn * 0.55 }, { x: base.x + s * hn * 0.7, y: base.y - hn }, 6), taper(7, Math.max(1.2, R * 0.14), Math.max(0.5, R * 0.04))), fill: bone });
      }
    }
  }
  if (!front) {
    // From behind, the head is a dark shape between the ears: the back of a skull.
    ink.push({ pts: ellipsePts(hx, headY + R * 0.1, R * 0.42, R * 0.34, 0, 12), fill: art.dark });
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
    for (const s of geom.ink) {
      trace(ctx, s.pts);
      ctx.fillStyle = s.fill;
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
  ctx.fillStyle = '#ffffff';
  ctx.filter = `blur(${Math.max(0.6, px * 0.03).toFixed(2)}px)`;
  if (view === 'profile') {
    // The barrel.
    ctx.beginPath();
    ctx.ellipse(-L * 0.04, -D * 0.3, L * 0.5, D * (0.38 + art.hump * 0.35), 0, 0, TAU);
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
    ctx.beginPath();
    ctx.ellipse(0, -D * 0.3, D * 0.62, D * 0.52, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, -D * 0.3 - px * art.neck - R * 0.3, R * 0.8, R * 0.55, 0, 0, TAU);
    ctx.fill();
  }
  ctx.filter = 'none';
}
