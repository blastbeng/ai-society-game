import type { BodyPlan, FaunaSpecies } from '@ais/world';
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
 */

/** How an animal is built. Every number is a multiple of its shoulder height. */
interface Morphology {
  /** Body colour, and the two values the shading is made of. */
  coat: string;
  dark: string;
  light: string;
  /** Torso length and depth, in shoulder heights. */
  len: number;
  depth: number;
  /** Legs: how much of the shoulder height is leg, and how thick a leg is. */
  leg: number;
  legW: number;
  /** Neck rise and length, head radius. */
  neck: number;
  head: number;
  /** Ear length; horns: length and the shape they sweep. */
  ear: number;
  horn: number;
  sweep: 'none' | 'short' | 'antler' | 'curved';
  /** How much the back rises at the shoulder (a bison's, a camel's). */
  hump: number;
  /** Tail length and how bushy it is, 0..1. */
  tail: number;
  bushy: number;
  /** A mane or a shaggy front: the silhouette that makes the animal itself. */
  mane: boolean;
  /** Mottled back: the dappling of the young and of the forest deer. */
  dapple: boolean;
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
    coat: '#9d8a68', dark: '#6e5f47', light: '#c3b191', len: 1.0, depth: 0.52, leg: 0.26, legW: 0.1,
    neck: 0.06, head: 0.24, ear: 0.5, horn: 0, sweep: 'none', hump: 0.06, tail: 0.14, bushy: 0.7, mane: false, dapple: false,
  },
  gazelle: {
    coat: '#b58d5c', dark: '#7d5c38', light: '#dcc39a', len: 1.18, depth: 0.44, leg: 0.56, legW: 0.055,
    neck: 0.4, head: 0.16, ear: 0.16, horn: 0.3, sweep: 'short', hump: 0, tail: 0.2, bushy: 0.3, mane: false, dapple: false,
  },
  deer: {
    coat: '#9c7549', dark: '#6b4c2c', light: '#c9a778', len: 1.28, depth: 0.46, leg: 0.54, legW: 0.06,
    neck: 0.42, head: 0.15, ear: 0.2, horn: 0.5, sweep: 'antler', hump: 0, tail: 0.14, bushy: 0.4, mane: false, dapple: true,
  },
  reindeer: {
    coat: '#8a7a63', dark: '#5d5142', light: '#b8a992', len: 1.26, depth: 0.5, leg: 0.48, legW: 0.075,
    neck: 0.36, head: 0.17, ear: 0.16, horn: 0.55, sweep: 'antler', hump: 0.05, tail: 0.1, bushy: 0.5, mane: true, dapple: false,
  },
  ibex: {
    coat: '#a68e6b', dark: '#75604a', light: '#cbb896', len: 1.2, depth: 0.48, leg: 0.44, legW: 0.07,
    neck: 0.36, head: 0.17, ear: 0.14, horn: 0.7, sweep: 'curved', hump: 0.04, tail: 0.12, bushy: 0.4, mane: false, dapple: false,
  },
  boar: {
    coat: '#5f5347', dark: '#3d352c', light: '#857569', len: 1.32, depth: 0.62, leg: 0.32, legW: 0.085,
    neck: 0.1, head: 0.2, ear: 0.16, horn: 0.05, sweep: 'short', hump: 0.1, tail: 0.12, bushy: 0.2, mane: true, dapple: false,
  },
  bison: {
    coat: '#4b3d31', dark: '#2f261e', light: '#6f5c49', len: 1.42, depth: 0.62, leg: 0.38, legW: 0.09,
    neck: 0.16, head: 0.21, ear: 0.1, horn: 0.13, sweep: 'short', hump: 0.3, tail: 0.16, bushy: 0.4, mane: true, dapple: false,
  },
  camel: {
    coat: '#b8a279', dark: '#8b7653', light: '#dccb9f', len: 1.44, depth: 0.5, leg: 0.72, legW: 0.065,
    neck: 0.68, head: 0.14, ear: 0.09, horn: 0, sweep: 'none', hump: 0.26, tail: 0.2, bushy: 0.3, mane: false, dapple: false,
  },
  wolf: {
    coat: '#6f6a61', dark: '#474339', light: '#9d9789', len: 1.3, depth: 0.42, leg: 0.5, legW: 0.055,
    neck: 0.28, head: 0.15, ear: 0.18, horn: 0, sweep: 'none', hump: 0, tail: 0.42, bushy: 0.9, mane: false, dapple: false,
  },
  lion: {
    coat: '#c09a58', dark: '#8e6c37', light: '#e2c58f', len: 1.3, depth: 0.46, leg: 0.46, legW: 0.075,
    neck: 0.18, head: 0.2, ear: 0.09, horn: 0, sweep: 'none', hump: 0.02, tail: 0.48, bushy: 0.25, mane: true, dapple: false,
  },
  bear: {
    coat: '#4a3e33', dark: '#2c241c', light: '#6d5c4b', len: 1.2, depth: 0.6, leg: 0.36, legW: 0.11,
    neck: 0.08, head: 0.22, ear: 0.12, horn: 0, sweep: 'none', hump: 0.12, tail: 0.06, bushy: 0.3, mane: true, dapple: false,
  },
};

/** The outline of every animal: one value, like the people's. */
const INK = '#241a12';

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
 * The height is the whole standing animal — legs, torso, the rise of the neck,
 * the head and whatever it carries above it — so the sprite's bottom centre is
 * its feet on the tile and it never floats or sinks.
 */
export function animalFrame(look: AnimalLook, view: AnimalView, scale = 1): { w: number; h: number } {
  const art = ANIMAL_ART[look.species];
  const px = look.shoulderM * look.size * BODY_PX_PER_M * scale;
  const up = art.leg + art.depth * 0.55 + Math.max(art.neck * 0.75 + art.head, art.horn + art.head * 0.7) + 0.08;
  const along = view === 'profile'
    ? art.len + art.neck * 0.5 + art.head * 2 + art.tail * 0.6 + 0.3
    : art.depth + art.head * 2.4 + art.ear * 2 + 0.3;
  return {
    w: Math.max(12, Math.ceil(along * px)),
    h: Math.max(12, Math.ceil(up * px)),
  };
}

/** The walk cycle: four frames per stride, the same grammar as a person's gait. */
function stride(step: number): number {
  return ((step % 1) + 1) % 1;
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
  const px = look.shoulderM * look.size * BODY_PX_PER_M * scale;
  const dir = ((Math.round(facing) % 8) + 8) % 8;
  const view = animalView(facing);
  const mirrored = dir >= 4;
  const floor = h - Math.max(1, px * 0.02);
  const cx = w / 2;

  ctx.save();
  ctx.translate(cx, floor);
  if (mirrored) ctx.scale(-1, 1);
  const gait = moving ? Math.sin(stride(step) * Math.PI * 2) : 0;

  if (shadow) {
    paintPlan(ctx, art, px, view, gait);
  } else if (view === 'profile') {
    paintSide(ctx, art, px, gait, look.species);
  } else {
    paintEnd(ctx, art, px, gait, view, look.species);
  }
  ctx.restore();
}

/** The legs of a quadruped: near pair and far pair, in antiphase, four frames. */
function legs(
  ctx: CanvasRenderingContext2D,
  art: Morphology,
  px: number,
  gait: number,
  x0: number,
  x1: number,
  color: string,
): void {
  const top = -art.leg * px;
  const len = art.leg * px;
  const thick = Math.max(1, art.legW * px);
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  for (const [x, phase, shade] of [
    [x0, 1, 0.82],
    [x1, -1, 1],
    [x0 + thick * 0.9, -0.6, 0.7],
    [x1 - thick * 0.6, 0.6, 0.9],
  ] as const) {
    const swing = gait * phase * len * 0.28;
    ctx.globalAlpha = shade;
    ctx.lineWidth = thick;
    ctx.beginPath();
    ctx.moveTo(x, top);
    // A knee: the leg is not a stick, it bends where a leg bends.
    ctx.quadraticCurveTo(x + swing * 0.4, top + len * 0.55, x + swing, 0);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** The body of a quadruped from the side: torso, hump, neck, head, horns, tail. */
function paintSide(ctx: CanvasRenderingContext2D, art: Morphology, px: number, gait: number, species: FaunaSpecies): void {
  const len = art.len * px;
  const depth = art.depth * px;
  const legTop = -art.leg * px;
  const cx = -len / 2;
  const top = legTop - depth;

  legs(ctx, art, px, gait, -len * 0.32, len * 0.28, art.dark);

  // Tail first: it comes from behind the body.
  if (art.tail > 0) {
    const t = art.tail * px;
    ctx.strokeStyle = art.bushy > 0.5 ? art.dark : art.coat;
    ctx.lineWidth = Math.max(1, art.bushy * px * 0.09);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx + px * 0.02, top + depth * 0.35);
    ctx.quadraticCurveTo(cx - t * 0.4, top + depth * 0.1, cx - t * 0.15, top - t * 0.55 + gait * t * 0.1);
    ctx.stroke();
  }

  // Torso: an egg that is deeper at the shoulder for a grazer, at the haunch for
  // a leaper. The hump is the shoulder the animal really has.
  ctx.fillStyle = art.coat;
  ctx.beginPath();
  ctx.moveTo(cx, top + depth * 0.5 + art.hump * px * 0.2);
  ctx.quadraticCurveTo(cx + len * 0.1, top - art.hump * px, cx + len * 0.72, top + depth * 0.14);
  ctx.quadraticCurveTo(cx + len * 0.98, top + depth * 0.3, cx + len * 0.96, legTop - depth * 0.12);
  ctx.quadraticCurveTo(cx + len * 0.6, legTop + depth * 0.04, cx + len * 0.18, legTop + depth * 0.02);
  ctx.quadraticCurveTo(cx - len * 0.1, legTop + depth * 0.1, cx, top + depth * 0.5);
  ctx.closePath();
  ctx.fill();
  // Under-shade and a highlight along the back: three values, as on a person.
  ctx.fillStyle = art.dark;
  ctx.globalAlpha = 0.35;
  ctx.beginPath();
  ctx.ellipse(cx + len * 0.5, legTop + depth * 0.02, len * 0.42, depth * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = art.light;
  ctx.beginPath();
  ctx.ellipse(cx + len * 0.52, top + depth * 0.24 + art.hump * px * 0.1, len * 0.34, depth * 0.16, -0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  if (art.dapple) {
    ctx.fillStyle = art.light;
    ctx.globalAlpha = 0.32;
    for (let i = 0; i < 5; i++) {
      const s = (i + 1) / 6;
      ctx.beginPath();
      ctx.ellipse(cx + len * (0.2 + s * 0.55), top + depth * (0.34 + (i % 2) * 0.16), px * 0.045, px * 0.028, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Neck and head: the rise is what makes a deer a deer and a boar a boar.
  const neckBase = { x: cx + len * 0.86, y: top + depth * 0.22 };
  const headX = neckBase.x + art.neck * px * 0.62;
  const headY = neckBase.y - art.neck * px * 0.85 - art.head * px * 0.4;
  const r = art.head * px;
  ctx.strokeStyle = art.coat;
  ctx.lineWidth = Math.max(1.4, r * 1.5);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(neckBase.x, neckBase.y);
  ctx.quadraticCurveTo(neckBase.x + art.neck * px * 0.3, headY + r * 0.5, headX, headY);
  ctx.stroke();
  if (art.mane && art.neck < 0.3) {
    // A shaggy front is a mass, not a fringe: it is what makes a bison's head
    // sit low against its shoulders.
    ctx.fillStyle = art.dark;
    ctx.beginPath();
    ctx.ellipse(neckBase.x + r * 0.4, neckBase.y - r * 0.3, r * 1.5, r * 1.25, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Head: a wedge with a muzzle, the eye a single dark point.
  ctx.fillStyle = art.coat;
  ctx.beginPath();
  ctx.ellipse(headX, headY, r * 1.15, r * 0.9, 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = art.light;
  ctx.globalAlpha = 0.4;
  ctx.beginPath();
  ctx.ellipse(headX + r * 0.2, headY - r * 0.3, r * 0.7, r * 0.35, 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = art.dark;
  ctx.beginPath();
  ctx.ellipse(headX + r * 0.85, headY + r * 0.18, r * 0.42, r * 0.32, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(headX + r * 0.28, headY - r * 0.16, Math.max(0.8, r * 0.13), 0, Math.PI * 2);
  ctx.fill();

  // Ears.
  if (art.ear > 0) {
    const e = art.ear * px;
    ctx.strokeStyle = art.dark;
    ctx.lineWidth = Math.max(1, px * 0.03);
    for (const [ex, ang] of [[-r * 0.35, -0.5], [r * 0.1, -0.9]] as const) {
      ctx.beginPath();
      ctx.moveTo(headX + ex, headY - r * 0.5);
      ctx.quadraticCurveTo(headX + ex + e * 0.4, headY - r * 0.5 + ang * e * 0.6, headX + ex + e * 0.18, headY - r * 0.5 - e * 0.95);
      ctx.stroke();
    }
  }

  // Horns and antlers: what the animal carries, drawn last so it reads against
  // the sky.
  if (art.horn > 0) {
    const hn = art.horn * px;
    ctx.strokeStyle = species === 'ibex' ? '#8a7a5e' : '#cbb894';
    ctx.lineWidth = Math.max(1, px * 0.035);
    ctx.lineCap = 'round';
    for (const side of art.sweep === 'antler' ? [0, 1, 2] : [0]) {
      ctx.beginPath();
      ctx.moveTo(headX + r * 0.1 - side * r * 0.5, headY - r * 0.7);
      if (art.sweep === 'curved') {
        // A long back-swept horn, the ibex's own arc.
        ctx.quadraticCurveTo(headX - hn * 0.9, headY - r * 0.6 - hn * 1.1, headX - hn * 0.5, headY - r * 0.4 - hn * 1.5);
      } else if (art.sweep === 'antler') {
        // A beam with tines: a deer's crown, no two the same in the world.
        ctx.quadraticCurveTo(headX - hn * 0.2 + side * r * 0.5, headY - hn * 0.7, headX - hn * 0.35 + side * r * 0.9, headY - hn * 1.05);
        ctx.moveTo(headX - hn * 0.15 + side * r * 0.3, headY - hn * 0.62);
        ctx.lineTo(headX - hn * 0.5 + side * r * 0.6, headY - hn * 0.75);
      } else {
        ctx.quadraticCurveTo(headX + hn * 0.3, headY - hn * 0.8, headX + hn * 0.1 - side * hn * 0.2, headY - hn);
      }
      ctx.stroke();
    }
  }

  // One continuous outline around the whole silhouette: the figure is fused,
  // never a set of outlined tubes.
  ctx.strokeStyle = INK;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = Math.max(0.8, px * 0.018);
  ctx.beginPath();
  ctx.ellipse(cx + len * 0.5, top + depth * 0.45 - art.hump * px * 0.3, len * 0.5, depth * 0.5, -0.03, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** Front and back: the same animal seen down its own axis. */
function paintEnd(ctx: CanvasRenderingContext2D, art: Morphology, px: number, gait: number, view: AnimalView, species: FaunaSpecies): void {
  const depth = art.depth * px;
  const width = Math.max(depth * 1.1, px * 0.5);
  const legTop = -art.leg * px;
  const top = legTop - depth;
  const r = art.head * px;

  // Two legs on one side, two behind.
  legs(ctx, art, px, gait, -width * 0.32, width * 0.32, art.dark);

  ctx.fillStyle = art.coat;
  ctx.beginPath();
  ctx.ellipse(0, top + depth * 0.5, width * 0.5, depth * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = art.dark;
  ctx.globalAlpha = 0.3;
  ctx.beginPath();
  ctx.ellipse(0, legTop - depth * 0.1, width * 0.44, depth * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  if (art.hump > 0) {
    ctx.fillStyle = art.coat;
    ctx.beginPath();
    ctx.ellipse(0, top + depth * 0.1, width * 0.3, depth * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (view === 'front') {
    // The head is in front of the body and a little higher: it is the animal
    // looking at you.
    const headY = top + depth * 0.16 - art.neck * px * 0.5;
    ctx.fillStyle = art.coat;
    ctx.beginPath();
    ctx.ellipse(0, headY, r * 1.05, r * 1.15, 0, 0, Math.PI * 2);
    ctx.fill();
    if (art.mane) {
      ctx.fillStyle = art.dark;
      ctx.beginPath();
      ctx.ellipse(0, headY + r * 0.1, r * 1.7, r * 1.75, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = art.coat;
      ctx.beginPath();
      ctx.ellipse(0, headY, r * 1.05, r * 1.15, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = INK;
    for (const ex of [-r * 0.42, r * 0.42]) {
      ctx.beginPath();
      ctx.arc(ex, headY - r * 0.1, Math.max(0.7, r * 0.14), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = art.dark;
    ctx.beginPath();
    ctx.ellipse(0, headY + r * 0.6, r * 0.4, r * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    if (art.ear > 0) {
      const e = art.ear * px;
      ctx.strokeStyle = art.dark;
      ctx.lineWidth = Math.max(1, px * 0.03);
      for (const ex of [-r * 0.8, r * 0.8]) {
        ctx.beginPath();
        ctx.moveTo(ex, headY - r * 0.7);
        ctx.lineTo(ex * 1.9, headY - r * 0.7 - e * 0.9);
        ctx.stroke();
      }
    }
    if (art.horn > 0) {
      const hn = art.horn * px;
      ctx.strokeStyle = species === 'ibex' ? '#8a7a5e' : '#cbb894';
      ctx.lineWidth = Math.max(1, px * 0.035);
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(side * r * 0.5, headY - r * 0.8);
        if (art.sweep === 'antler') {
          for (let k = 0; k < 3; k++) {
            ctx.moveTo(side * r * (0.4 + k * 0.16), headY - r * (0.8 + k * 0.05));
            ctx.lineTo(side * r * (0.7 + k * 0.3), headY - r * 0.9 - hn * (0.5 + k * 0.22));
          }
        } else if (art.sweep === 'curved') {
          ctx.quadraticCurveTo(side * (r + hn * 0.9), headY - hn * 0.7, side * (r + hn * 0.4), headY - hn * 1.25);
        } else {
          ctx.lineTo(side * (r + hn * 0.6), headY - r * 0.9 - hn);
        }
        ctx.stroke();
      }
    }
  } else {
    // From behind: the rump, the tail, and the ears over the shoulders.
    ctx.fillStyle = art.dark;
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.ellipse(0, top + depth * 0.28, width * 0.3, depth * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    if (art.tail > 0) {
      const t = art.tail * px;
      ctx.strokeStyle = art.bushy > 0.5 ? art.dark : art.coat;
      ctx.lineWidth = Math.max(1, art.bushy * px * 0.09);
      ctx.beginPath();
      ctx.moveTo(0, top + depth * 0.4);
      ctx.quadraticCurveTo(t * 0.2, top + depth * 0.6, gait * t * 0.12, top + depth * 0.5 + t * 0.7);
      ctx.stroke();
    }
    const headY = top + depth * 0.06 - art.neck * px * 0.35;
    ctx.fillStyle = art.coat;
    ctx.beginPath();
    ctx.ellipse(0, headY, r * 0.95, r * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
    if (art.ear > 0) {
      const e = art.ear * px;
      ctx.strokeStyle = art.dark;
      ctx.lineWidth = Math.max(1, px * 0.03);
      for (const ex of [-r * 0.6, r * 0.6]) {
        ctx.beginPath();
        ctx.moveTo(ex, headY - r * 0.6);
        ctx.lineTo(ex * 1.5, headY - r * 0.6 - e * 0.85);
        ctx.stroke();
      }
    }
    if (art.horn > 0) {
      const hn = art.horn * px;
      ctx.strokeStyle = species === 'ibex' ? '#8a7a5e' : '#cbb894';
      ctx.lineWidth = Math.max(1, px * 0.035);
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(side * r * 0.5, headY - r * 0.6);
        ctx.quadraticCurveTo(side * r * 0.8, headY - hn * 0.7, side * r * 0.3, headY - hn);
        ctx.stroke();
      }
    }
  }
}

/**
 * The animal as a shadow sees it: flat on the ground, white, to be tinted and
 * laid along the light by the map. It is the body's own plan — the length of the
 * animal, its hump and its head — never the same ellipse for every species.
 */
function paintPlan(ctx: CanvasRenderingContext2D, art: Morphology, px: number, view: AnimalView, gait: number): void {
  const len = art.len * px;
  const depth = art.depth * px;
  const r = art.head * px;
  ctx.fillStyle = '#ffffff';
  ctx.filter = 'blur(1.2px)';
  if (view === 'profile') {
    ctx.beginPath();
    ctx.ellipse(-len / 2 + len * 0.5, -depth * 0.28, len * 0.5, depth * (0.34 + art.hump * 0.3), 0, 0, Math.PI * 2);
    ctx.fill();
    // The head, out in front of the body, and the legs that carry it.
    const hx = -len / 2 + len * 0.98 + art.neck * px * 0.3;
    ctx.beginPath();
    ctx.ellipse(hx, -depth * 0.28, r * 1.2, r * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const fx of [-len * 0.28, len * 0.24]) {
      ctx.beginPath();
      ctx.ellipse(fx, -depth * 0.2 + gait * px * 0.06, Math.max(1, px * 0.07), Math.max(1, px * 0.05), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (art.horn > 0) {
      ctx.beginPath();
      ctx.ellipse(hx + r * 0.2, -depth * 0.28 - r * 0.4, r * 0.9, r * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.beginPath();
    ctx.ellipse(0, -depth * 0.26, depth * 0.46, depth * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.filter = 'none';
}
