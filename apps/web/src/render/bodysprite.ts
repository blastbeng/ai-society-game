import { WORLD } from '@ais/world';
import { HUMAN_HEIGHT_PX } from './iso';

/**
 * A human being, drawn as a 2D isometric sprite — not a mannequin.
 *
 * The art direction is the reference town: a painted isometric figure read at
 * 50–130 px, with one continuous dark outline around the whole silhouette, flat
 * but soft three-tone shading, and a body whose masses are real — a head that is
 * a seventh of the height, shoulders about two heads wide, a torso that narrows
 * at the waist, legs with a thigh, a knee and a calf, arms that hang from the
 * shoulder instead of floating beside it.
 *
 * The outline is painted as a single union: every part is emitted twice, first
 * in ink (so all the parts fuse into one silhouette) and then in colour (so the
 * ink that is left is only the outer edge). This is what stops the old
 * "assembled tubes" look, where each limb carried its own border and the figure
 * read as a doll taken apart.
 *
 * What is *not* here: a name, a role, a profession, a character. Everything the
 * figure is, is drawn from the body's own numbers (height, build, skin, hair,
 * age, injury, what it is doing) — so the same body always paints the same
 * person, and two people of the same age in the same place are visibly different.
 *
 * **At t=0 a body wears underwear and nothing else.** The world has invented no
 * cloth, so there is no robe, no hood, no boot: a hide wrap at the hips (and a
 * band at the chest for a woman), bare legs and arms, hair, skin. The garment
 * layer below is real code, but it is *driven by the body*: `BodyLook.garment`
 * is set once the world has written a clothing concept, and only then does a body
 * draw a robe, a tunic or a cloak. Nothing is authored here — the cut and the dye
 * are a seeded draw from the identity of the body, and the day the world has
 * cloth the painter will read the record instead of the draw.
 * See `project_vision.md`, 2026-11-11, "the NPC is drawn, not authored".
 *
 * The shadow is the body's own silhouette, squashed onto the ground and thrown
 * along the ephemeris: a body never casts the same dark ellipse as a stone.
 */

/** Reference adult height the pixel scale is defined on. */
export const BODY_REFERENCE_M = 1.78;
/** Texture pixels per metre of body, at 1× zoom. */
export const BODY_PX_PER_M = HUMAN_HEIGHT_PX / BODY_REFERENCE_M;

/** Skin tones: four broad natural ranges, never an authored character. */
const SKIN = ['#e8bd9c', '#cf9569', '#a06a45', '#66402d'];
/** Hair: four tones, and the grey that age brings. */
const HAIR = ['#241811', '#4a3020', '#8a6134', '#b9ad9a'];

/**
 * The cloth of the world: eight muted dyes that sit inside the palette of the
 * land — indigo and teal from the water, madder and ochre from the earth, olive
 * from the leaves, walnut, charcoal and undyed linen. A body draws from this
 * set; the set is art direction, not culture.
 */
const CLOTH = [
  '#33507c', // indigo
  '#8d3a34', // madder
  '#a9793a', // ochre
  '#4f6b3a', // olive
  '#6b4a33', // walnut
  '#3c4450', // charcoal
  '#2f5f63', // teal
  '#b9ab8e', // undyed linen
];

/** The hide of a body that has not invented cloth yet: tanned, unbleached. */
const HIDE = '#ab9473';

export type Facing = number;

/** The part of a body the art depends on: no name, no story, only the body. */
export interface BodyLook {
  id: string;
  sex: 'female' | 'male';
  skin: number;
  hair: number;
  hairStyle: number;
  build: number;
  heightM: number;
  injury: number;
  alive: boolean;
  action: string;
  /**
   * A covering the *world* has invented for this body (0/undefined = none).
   * Day 0 is `undefined`: no cloth exists, so the body is drawn in underwear.
   * When a clothing concept is written, this carries it and the figure dresses.
   */
  garment?: number;
  /**
   * A pregnancy in progress, 0..1 of its term. It is the body's own state and
   * not a badge: the figure carries its child in front, so the belly is part of
   * the silhouette. Absent or 0 is a body that is not carrying.
   */
  pregnant?: number;
}

export interface BodyPose {
  /** Sprite direction, 0..7 clockwise from east, in screen space. */
  dir: number;
  /** Walk cycle frame. */
  frame: 0 | 1;
  /** Lying down: asleep, or dead. */
  lying: boolean;
  dead: boolean;
}

/** A colour and the two tones the flat shading uses. */
interface Ramp {
  light: string;
  base: string;
  /** One step into the shade: the far side of a limb, not a black cut-out. */
  mid: string;
  dark: string;
  ink: string;
}

/** What a body wears: a cut, a head covering and three cloth colours. */
export interface Garment {
  cut: 'wrap' | 'robe' | 'tunic' | 'cloak';
  head: 'hair' | 'hood' | 'cap' | 'brim' | 'cone';
  cloth: Ramp;
  cloak: Ramp;
  trim: string;
  boots: Ramp;
  /** A satchel at the hip: a drawn object, not an inventory. */
  satchel: boolean;
}

// ---------------------------------------------------------------------------
// Colour
// ---------------------------------------------------------------------------

function hexToRgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mix(hex: string, target: [number, number, number], t: number): string {
  const [r, g, b] = hexToRgb(hex);
  const k = (a: number, c: number): number => Math.round(a + (c - a) * t);
  return `rgb(${k(r, target[0])},${k(g, target[1])},${k(b, target[2])})`;
}

const WHITE: [number, number, number] = [255, 246, 232];
const BLACK: [number, number, number] = [22, 16, 14];

function ramp(hex: string): Ramp {
  return {
    light: mix(hex, WHITE, 0.2),
    base: hex,
    mid: mix(hex, BLACK, 0.15),
    dark: mix(hex, BLACK, 0.3),
    ink: mix(hex, BLACK, 0.7),
  };
}

/** FNV-1a: the same body always draws the same garment, on every client. */
function hashOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * The garment of a body.
 *
 * A draw, seeded with the body's identity and its biology — never a lookup on a
 * profession, a culture or a name, because the world has none. A child wears a
 * short tunic and no hat; an adult draws one of three cuts and one of five
 * head coverings. The result is stable for the life of that body.
 */
export function garmentOf(look: BodyLook): Garment {
  if (!look.garment) {
    // Day 0. A hide wrap and nothing else: no dye is invented yet either, so
    // the cloth is the pale undyed linen of a body that has only its hands.
    // The variation is in the body (skin, hair, height, build), as it should be.
    return {
      cut: 'wrap',
      head: 'hair',
      cloth: ramp(HIDE),
      cloak: ramp(mix(HIDE, BLACK, 0.18)),
      trim: '#7a664c',
      boots: ramp('#4a3a2c'),
      satchel: false,
    };
  }
  const child = look.heightM < 1.32;
  const h = hashOf(`${look.id}|${look.skin}|${look.hair}|${look.hairStyle}|${look.garment}`);
  const cuts: Garment['cut'][] = ['robe', 'tunic', 'cloak'];
  const heads: Garment['head'][] = ['hair', 'cap', 'brim', 'hood', 'cone'];
  const cloth = ramp(CLOTH[h % CLOTH.length]);
  const cloakPool = CLOTH[(h >>> 7) % CLOTH.length];
  return {
    cut: child ? 'tunic' : cuts[(h >>> 3) % 3],
    head: child ? 'hair' : heads[(h >>> 11) % 5],
    cloth,
    // A cloak is a second cloth, darker than the tunic under it: two dyes never
    // read as one garment.
    cloak: ramp(cloakPool === cloth.base ? CLOTH[(h >>> 17) % CLOTH.length] : cloakPool),
    trim: mix(CLOTH[(h >>> 21) % CLOTH.length], BLACK, 0.45),
    boots: ramp(mix(CLOTH[(h >>> 5) % CLOTH.length], BLACK, 0.55)),
    satchel: !child && ((h >>> 23) % 3 === 0),
  };
}

// ---------------------------------------------------------------------------
// Pose
// ---------------------------------------------------------------------------

/**
 * The direction a body faces, as the isometric projection shows it.
 *
 * The simulation's facing is an angle on the ground plane (east = +x). On
 * screen the ground is a 2:1 projection with north up, so the eight quantised
 * facings map to eight sprite directions; the west half is the east half
 * mirrored, which is honest about what the eye can tell at 64 px.
 */
export function screenDir(facing: number): number {
  // facing 0 = east (+x), 2 = south (+y, toward the camera), 4 = west, 6 = north.
  const f = ((Math.round(facing) % 8) + 8) % 8;
  return f;
}

/**
 * One footfall every this many *real* seconds at 1×: the cadence of a person
 * walking, not of an animation that plays on its own.
 *
 * The walk cycle is read off the simulated clock, and the simulated clock runs
 * faster than the wall — a day in two hours — so the cadence is converted into
 * simulated seconds here. Without that conversion the legs moved twelve times
 * per human step and the band read as a swarm of insects.
 */
export const GAIT_SECONDS = 0.55;

/** Simulated seconds that pass per real second at 1×: the two clocks of the world. */
const SIM_SECONDS_PER_REAL = 86_400 / WORLD.REAL_SECONDS_PER_DAY;

/** The walk cycle in simulated seconds: `GAIT_SECONDS` of real time. */
export const GAIT_SIM_SECONDS = GAIT_SECONDS * SIM_SECONDS_PER_REAL;

export function poseFor(look: BodyLook, facing: number, moving: boolean, minutes: number): BodyPose {
  if (!look.alive) return { dir: screenDir(facing), frame: 0, lying: true, dead: true };
  const lying = look.action === 'sleep';
  const frame = moving ? ((Math.floor((minutes * 60) / GAIT_SIM_SECONDS) % 2) as 0 | 1) : 0;
  return { dir: screenDir(facing), frame, lying, dead: false };
}


/**
 * The shape of a body lying on the ground, in fractions of its drawn height.
 *
 * A sleeper is as long as the standing body is tall — feet at one end, crown at
 * the other — and this box is the only description of that length in the code:
 * the frame, the ink pass and the shadow all grow from these numbers, so the
 * texture and the painter cannot disagree and cut the body in half.
 */
export const LYING = {
  /** The body's centreline, in drawn heights, above its ground line. */
  lift: 0.15,
  /** How far the body reaches forward and back from its middle, in heights. */
  halfLength: 0.5,
  /** How far it rises above the centreline once laid down, in heights. */
  halfDepth: 0.17,
  /**
   * The figure is squashed across its own width when it lies down: seen from
   * above, a person is a body and not a pane of glass, and the compression is
   * what tells the eye that this one is on the ground.
   */
  squash: 0.7,
} as const;

/** The extent a sleeping body occupies, in texels, around its contact point. */
export function lyingExtent(heightM: number, scale = 1): { px: number; left: number; right: number; top: number } {
  const px = Math.max(18, Math.round(heightM * BODY_PX_PER_M * scale));
  return {
    px,
    left: -px * LYING.halfLength,
    right: px * LYING.halfLength,
    top: px * (LYING.lift + LYING.halfDepth),
  };
}

/**
 * Frame size of a body of this height: feet on the bottom centre row.
 *
 * `scale` is the texel density: a body drawn at 2× zoom is painted with twice
 * the pixels instead of a small sprite blown up, because a person that is
 * enlarged looks like a person only if the enlargement has detail in it.
 */
export function bodyFrame(heightM: number, lying = false, scale = 1): { w: number; h: number } {
  const px = Math.max(18, Math.round(heightM * BODY_PX_PER_M * scale));
  if (lying) {
    // The frame is the body's own box plus a margin on every side: the ink pass
    // fattens the silhouette, and a figure drawn to the very edge of its texture
    // is a figure with its feet and its crown sliced off.
    const e = lyingExtent(heightM, scale);
    return { w: Math.ceil(e.right - e.left) + 12, h: Math.ceil(e.top) + 10 };
  }
  return { w: Math.round(px * 0.62) + 10, h: px + Math.max(4, Math.round(px * 0.08)) };
}

/** Cache key of a painted body: the body's look and its pose. */
export function bodyKey(look: BodyLook, pose: BodyPose): string {
  return [
    look.id, look.sex, look.skin, look.hair, look.hairStyle, Math.round(look.build * 20),
    Math.round(look.heightM * 100), Math.round(look.injury * 10), look.alive ? 1 : 0,
    // A belly grows by the month, so the drawing is keyed by the month: eight
    // repaints over a pregnancy instead of one per frame.
    Math.round((look.pregnant ?? 0) * 8),
    paletteKey(look), pose.dir, pose.frame, pose.lying ? 1 : 0,
  ].join('|');
}

/**
 * The garment is part of the key, because a body whose cloth changes (a world
 * rule that dyes it, a wound that tears it) is a different drawing.
 */
function paletteKey(look: BodyLook): string {
  const g = garmentOf(look);
  return `${g.cut}${g.head}${g.cloth.base}${g.cloak.base}${g.trim}${g.satchel ? 1 : 0}`;
}

// ---------------------------------------------------------------------------
// Proportions
// ---------------------------------------------------------------------------

/**
 * The measurements of one standing figure, in texture pixels.
 *
 * Every number is a fraction of the body's drawn height, so the same figure
 * holds together at 32 px and at 160 px. The fractions are the ones an adult
 * body actually has — a head of 1/7.1, shoulders of 2.3 heads, the crotch at
 * 48 % of the height, the knee at 26 % — nudged a little towards the stockier
 * proportions of the reference town, where a person reads as a mass and not as
 * a line. Head and shoulders are the two things the eye checks first.
 */
interface Figure {
  px: number;
  floor: number;
  female: boolean;
  build: number;
  /** Half width of the skull. */
  headR: number;
  /** Screen x of the head: a profile leans forward. */
  headX: number;
  headCy: number;
  chinY: number;
  shoulderY: number;
  chestY: number;
  waistY: number;
  hipY: number;
  kneeY: number;
  ankleY: number;
  shoulderHalf: number;
  chestHalf: number;
  waistHalf: number;
  hipHalf: number;
  thighHalf: number;
  kneeHalf: number;
  ankleHalf: number;
  armHalf: number;
  bob: number;
  /** Lateral offset of the feet along the walk cycle. */
  stride: number;
  /** How far the body leans when it limps. */
  injury: number;
}

function measure(look: BodyLook, pose: BodyPose, px: number, floor: number, hatH: number): Figure {
  const female = look.sex === 'female';
  const child = look.heightM < 1.32;
  const build = 0.86 + (look.build - 1) * 0.85;
  // A body carrying a child is wider at the waist and the hips, and the extra
  // width is carried in front (see the belly in `draw`): a pregnancy is anatomy,
  // not an accessory pinned to the figure.
  const belly = Math.max(0, Math.min(1, look.pregnant ?? 0));
  // A child carries a bigger skull on a shorter body: that single ratio is what
  // makes a child read as a child at follow zoom.
  const headR = px * (child ? 0.082 : 0.070);
  const headTop = floor - px + hatH;
  const headCy = headTop + headR;
  const chinY = headCy + headR;
  const shoulderY = chinY + px * 0.038;
  const waistY = floor - px * 0.548;
  const chestY = shoulderY + (waistY - shoulderY) * 0.44;
  const hipY = floor - px * 0.487;
  const profile = pose.dir === 0 || pose.dir === 4;
  const strideMag = profile ? 0.03 : 0.014;
  return {
    px,
    floor,
    female,
    build,
    headR,
    headX: profile ? headR * 0.26 : 0,
    headCy,
    chinY,
    shoulderY,
    chestY,
    waistY,
    hipY,
    kneeY: floor - px * 0.258,
    ankleY: floor - px * 0.052,
    shoulderHalf: px * (female ? 0.142 : 0.163) * build,
    chestHalf: px * (female ? 0.132 : 0.150) * build,
    waistHalf: px * (female ? 0.088 : 0.104) * build * (1 + 0.22 * Math.pow(belly, 1.45)),
    hipHalf: px * (female ? 0.116 : 0.102) * build * (1 + 0.1 * Math.pow(belly, 1.45)),
    thighHalf: px * 0.054 * build,
    kneeHalf: px * 0.04 * build,
    ankleHalf: px * 0.031 * build,
    armHalf: px * 0.033 * build,
    bob: pose.frame === 0 ? 0 : px * 0.006,
    stride: px * strideMag * (pose.frame === 0 ? 1 : -1),
    injury: Math.min(1, Math.max(0, look.injury)),
  };
}

// ---------------------------------------------------------------------------
// Painter
// ---------------------------------------------------------------------------

/**
 * Paint one body into `ctx`, feet at the bottom centre.
 *
 * The figure is emitted twice: once as ink, where every part is filled and
 * stroked in the same dark colour so the whole body fuses into one silhouette,
 * and once in colour, where each part is filled exactly on top of its ink and
 * the only ink left is the ring around the union. Then the details — folds,
 * eyes, the shadow under the belt — are drawn last.
 */
export function paintBody(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  look: BodyLook,
  pose: BodyPose,
  silhouette = false,
  scale = 1,
): void {
  ctx.clearRect(0, 0, w, h);
  const px = Math.max(18, Math.round(look.heightM * BODY_PX_PER_M * scale));
  // A shadow has no outline: the silhouette is painted through a small blur so
  // it reads as shade on the grass and not as a second body lying beside the
  // first. The blur is in texels, so it holds at every texel density.
  if (silhouette) ctx.filter = `blur(${Math.max(0.6, px * 0.02).toFixed(2)}px)`;
  const cx = w / 2;
  const floor = h - Math.max(1, px * 0.045);
  const g = garmentOf(look);

  const f = measure(look, pose, px, floor, hatHeight(g.head, px * 0.07));
  const skin = ramp(SKIN[look.skin % SKIN.length]);
  const child = look.heightM < 1.32;
  /** How far along a pregnancy is, 0..1: a body carries its child in front. */
  const belly = look.sex === 'female' ? Math.max(0, Math.min(1, look.pregnant ?? 0)) : 0;
  const hairIndex = child && look.hair % HAIR.length === 3 ? 1 : look.hair % HAIR.length;
  const hair = ramp(HAIR[hairIndex]);
  const clothed = g.cut !== 'wrap';
  const inkColor = silhouette ? '#0b1a26' : 'rgba(26,15,10,0.82)';
  const lineW = Math.max(1, px * 0.019);
  const edge = lineW * 1.05;
  const profile = pose.dir === 0 || pose.dir === 4;
  const back = pose.dir === 6 || pose.dir === 7;
  const mirror = pose.dir === 3 || pose.dir === 4 || pose.dir === 5;

  /** The standing figure, drawn around the origin between its feet. */
  const figure = (): void => {
  ctx.save();
  if (mirror) ctx.scale(-1, 1);

  const farFootX = -f.hipHalf * 0.5 - f.stride;
  const nearFootX = f.hipHalf * 0.5 + f.stride;

  /** A closed path: filled and outlined in ink, filled in colour. */
  const shape = (path: () => void, fill: string | CanvasGradient): void => {
    ctx.beginPath();
    path();
    if (silhouette) {
      ctx.fillStyle = inkColor;
      ctx.fill();
      return;
    }
    ctx.fillStyle = fill;
    ctx.fill();
  };

  /** A limb: a round-capped segment, thick in ink so the union stays closed. */
  const limb = (x0: number, y0: number, x1: number, y1: number, wd: number, fill: string): void => {
    ctx.lineCap = 'round';
    ctx.strokeStyle = silhouette ? inkColor : fill;
    ctx.lineWidth = silhouette ? wd + edge * 2 : wd;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  };

  const headPath = (): void => {
    const r = f.headR;
    ctx.moveTo(f.headX - r * 0.88, f.headCy - r * 0.2);
    ctx.bezierCurveTo(
      f.headX - r * 0.98, f.headCy - r * 1.12,
      f.headX + r * 0.98, f.headCy - r * 1.12,
      f.headX + r * 0.88, f.headCy - r * 0.2,
    );
    ctx.bezierCurveTo(
      f.headX + r * 0.92, f.headCy + r * 0.72,
      f.headX + r * 0.46, f.headCy + r * 1.02,
      f.headX, f.headCy + r * 1.02,
    );
    ctx.bezierCurveTo(
      f.headX - r * 0.46, f.headCy + r * 1.02,
      f.headX - r * 0.92, f.headCy + r * 0.72,
      f.headX - r * 0.88, f.headCy - r * 0.2,
    );
    ctx.closePath();
  };

  const torsoPath = (): void => {
    const hunch = f.injury * px * 0.012;
    const top = f.shoulderY + f.bob + hunch;
    const drop = f.injury * px * 0.02;
    ctx.moveTo(-f.shoulderHalf, top + drop);
    ctx.quadraticCurveTo(-f.chestHalf * 1.02, top + (f.chestY - top) * 0.5, -f.chestHalf, f.chestY);
    ctx.quadraticCurveTo(-f.waistHalf * 1.04, (f.chestY + f.waistY) * 0.5, -f.waistHalf, f.waistY);
    ctx.quadraticCurveTo(-f.hipHalf * 1.04, (f.waistY + f.hipY) * 0.5, -f.hipHalf, f.hipY);
    ctx.quadraticCurveTo(0, f.hipY + px * 0.008, f.hipHalf, f.hipY);
    ctx.quadraticCurveTo(f.hipHalf * 1.04, (f.waistY + f.hipY) * 0.5, f.waistHalf, f.waistY);
    ctx.quadraticCurveTo(f.waistHalf * 1.04, (f.chestY + f.waistY) * 0.5, f.chestHalf, f.chestY);
    ctx.quadraticCurveTo(f.chestHalf * 1.02, top + (f.chestY - top) * 0.5, f.shoulderHalf, top + drop);
    // The trapezius: the shoulders rise into the neck instead of ending flat.
    ctx.quadraticCurveTo(f.chestHalf * 0.4, top - px * 0.006, 0, top - px * 0.004);
    ctx.quadraticCurveTo(-f.chestHalf * 0.4, top - px * 0.006, -f.shoulderHalf, top + drop);
    ctx.closePath();
  };

  /** A soft vertical ramp: light on the far side, base in the middle, shade near. */
  const clothFill = (r: Ramp, half: number): CanvasGradient => {
    const grad = ctx.createLinearGradient(-half, 0, half, 0);
    grad.addColorStop(0, r.light);
    grad.addColorStop(0.42, r.base);
    grad.addColorStop(1, r.dark);
    return grad;
  };

  // The order of the colour pass is the order in which a body is looked at: the
  // far arm, the legs, the torso over them, the cloth over the torso, the near
  // arm in front, then the neck and the head.
  const armFrom = (side: number, shade: string, light: string, hand: string): void => {
    const sx = side * f.shoulderHalf * 0.88;
    const sy = f.shoulderY + f.bob + px * 0.035;
    const ex = side * (f.shoulderHalf + f.armHalf * 0.5) + f.stride * 0.6;
    const ey = (f.shoulderY + f.hipY) * 0.5 + px * 0.02;
    const wx = side * (f.chestHalf + f.armHalf * 0.7) + f.stride;
    const wy = f.hipY + px * 0.03;
    limb(sx, sy, ex, ey, f.armHalf * 2.1, shade);
    limb(ex, ey, wx, wy, f.armHalf * 1.75, light);
    // The hand: a loose fist, not a dot on the end of a stick.
    if (!silhouette) {
      ctx.fillStyle = hand;
      ctx.beginPath();
      ctx.ellipse(wx, wy + f.armHalf * 0.4, f.armHalf * 0.95, f.armHalf * 1.05, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  const legFrom = (x: number, shade: string, light: string, foot: string, far: boolean): void => {
    const hipX = x * 0.55;
    const kneeX = x + f.stride * 0.35;
    const ankleX = x + f.stride * 0.6;
    const footY = f.ankleY + (far ? -px * 0.006 : 0);
    // A leg is a thigh and a calf that meet at a knee, not one straight tube.
    limb(hipX, f.hipY - px * 0.01, kneeX, f.kneeY, f.thighHalf * 2, shade);
    limb(kneeX, f.kneeY, ankleX, footY, f.kneeHalf * 1.9, light);
    // The foot points the way the body looks.
    const footDir = profile ? 1 : 0.2;
    if (!silhouette) {
      ctx.fillStyle = foot;
      ctx.beginPath();
      ctx.ellipse(
        ankleX + px * 0.022 * footDir, footY + px * 0.012,
        px * (far ? 0.038 : 0.042), px * 0.019, 0, 0, Math.PI * 2,
      );
      ctx.fill();
    }
  };

  const draw = (): void => {
    const skinTone = silhouette ? inkColor : clothFill(skin, f.chestHalf);
    const bodyTone = clothed ? clothFill(g.cloth, f.chestHalf) : skinTone;

    // Far arm, behind the torso.
    armFrom(-1, skin.mid, skin.mid, skin.mid);

    // Legs.
    legFrom(farFootX, clothed ? g.boots.mid : skin.mid, clothed ? g.boots.mid : skin.mid, clothed ? g.boots.base : skin.mid, true);
    legFrom(nearFootX, clothed ? g.boots.dark : skin.dark, clothed ? g.boots.base : skin.base, clothed ? g.boots.base : skin.base, false);

    // The neck, before the torso so the torso covers its root.
    shape(() => {
      const nw = f.headR * 0.42;
      ctx.moveTo(f.headX - nw, f.chinY - px * 0.005);
      ctx.lineTo(f.headX + nw, f.chinY - px * 0.005);
      ctx.lineTo(f.headX + nw * 1.25, f.shoulderY + px * 0.01);
      ctx.lineTo(f.headX - nw * 1.25, f.shoulderY + px * 0.01);
      ctx.closePath();
    }, silhouette ? inkColor : skin.dark);

    // The torso.
    shape(torsoPath, bodyTone);

    // The cloth at the hips: a wrap at day 0, a skirt once cloth exists.
    //
    // The wrap is not a cylinder: it is a hide wound twice around the hips and
    // knotted on one side, so the far edge rides high, the near hem hangs low,
    // and the front is a flap that overlaps the rest. A straight top edge and a
    // level hem is what made the first version read as a diaper.
    const skirtTop = f.waistY - px * 0.006;
    const skirtBottom = g.cut === 'wrap'
      ? f.floor - px * 0.405
      : g.cut === 'tunic'
        ? f.floor - px * 0.27
        : f.floor - px * 0.05;
    const skirtTopHalf = f.waistHalf * 1.03;
    const skirtBottomHalf = (g.cut === 'robe' || g.cut === 'cloak' ? f.hipHalf * 1.55 : g.cut === 'wrap' ? f.hipHalf * 1.1 : f.hipHalf * 1.2) * f.build;
    const farTop = skirtTop - px * (g.cut === 'wrap' ? 0.012 : 0);
    const nearTop = skirtTop + px * (g.cut === 'wrap' ? 0.008 : 0);
    const farHem = skirtBottom + (g.cut === 'wrap' ? px * 0.028 : 0);
    const nearHem = skirtBottom - (g.cut === 'wrap' ? px * 0.018 : px * 0.004);
    shape(() => {
      ctx.moveTo(-skirtTopHalf, farTop);
      ctx.quadraticCurveTo(-skirtBottomHalf * 1.0, (farTop + farHem) * 0.54, -skirtBottomHalf, farHem + f.stride * 0.25);
      ctx.quadraticCurveTo(0, (farHem + nearHem) * 0.5 + px * 0.012, skirtBottomHalf, nearHem + f.stride * 0.25);
      ctx.quadraticCurveTo(skirtBottomHalf * 1.02, (nearTop + nearHem) * 0.54, skirtTopHalf, nearTop);
      // The belly: the top edge follows the body instead of cutting it.
      ctx.quadraticCurveTo(0, nearTop - px * 0.012, -skirtTopHalf, farTop);
      ctx.closePath();
    }, silhouette ? inkColor : clothFill(g.cloth, skirtBottomHalf));

    // Day 0: the band a woman wraps around her chest. It follows the chest, so
    // it reads as cloth and not as a strap laid across the figure.
    if (!clothed && f.female) {
      const bandTop = f.chestY - px * 0.035;
      const bandBottom = f.chestY + px * 0.03;
      shape(() => {
        ctx.moveTo(-f.chestHalf * 1.02, bandTop);
        ctx.quadraticCurveTo(0, bandTop - px * 0.012, f.chestHalf * 1.02, bandTop);
        ctx.lineTo(f.chestHalf * 0.96, bandBottom);
        ctx.quadraticCurveTo(0, bandBottom + px * 0.012, -f.chestHalf * 0.96, bandBottom);
        ctx.closePath();
      }, silhouette ? inkColor : clothFill(g.cloth, f.chestHalf));
    }

    // The child the body carries comes *forward over the cloth*: at eight months
    // a wrap sits below the bump, not on top of it. It is painted last among the
    // masses so it is part of the same silhouette (ink first, then colour), and
    // it is anatomy, not a badge pinned to the figure.
    if (belly > 0.2) {
      // The bump is round but not a ball: it grows faster in the last months
      // than in the first (a four-month body carries a curve, not a sphere), and
      // it sits between the waist and the top of the wrap.
      const grown = Math.pow(belly, 1.45);
      const r = px * (0.05 + 0.062 * grown);
      const cy = f.waistY + px * (0.062 + 0.008 * grown);
      const cxBelly = profile ? px * 0.012 * grown : 0;
      shape(() => {
        ctx.ellipse(cxBelly, cy, r * (profile ? 1.05 : 0.9), r * 1.12, 0, 0, Math.PI * 2);
      }, silhouette ? inkColor : bodyTone);
      if (!silhouette) {
        // The crease under the bump and the shade of its far side: without them
        // a circle on the abdomen reads as a pouch hung from the belt.
        ctx.globalAlpha = 0.3;
        ctx.strokeStyle = skin.dark;
        ctx.lineWidth = Math.max(1, px * 0.011);
        ctx.beginPath();
        ctx.ellipse(cxBelly, cy, r * (profile ? 1.05 : 0.9), r * 1.12, 0, Math.PI * 0.12, Math.PI * 0.88);
        ctx.stroke();
        ctx.globalAlpha = 0.18;
        ctx.strokeStyle = skin.light;
        ctx.beginPath();
        ctx.ellipse(cxBelly - r * 0.2, cy - r * 0.15, r * 0.6, r * 0.76, 0, Math.PI * 1.05, Math.PI * 1.5);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    // Near arm, in front of the torso.
    armFrom(1, skin.base, skin.light, skin.base);

    // The head, hair and whatever covers it.
    if (g.head === 'hair' || g.head === 'cap' || g.head === 'brim') {
      shape(() => {
        ctx.ellipse(f.headX - (profile ? f.headR * 0.1 : 0), f.headCy - f.headR * 0.06, f.headR * 0.98, f.headR * 1.02, 0, 0, Math.PI * 2);
      }, silhouette ? inkColor : hair.dark);
    }
    // A fall of long hair hangs *behind* the head and the shoulders: drawn
    // before the skull it frames the face, drawn after it bandaged it.
    if (g.head === 'hair' || g.head === 'cap' || g.head === 'brim') {
      if (look.hairStyle === 1) {
        shape(() => {
          const r = f.headR;
          ctx.moveTo(f.headX - r * 1.02, f.headCy - r * 0.2);
          ctx.quadraticCurveTo(f.headX - r * 1.18, f.headCy + r * 0.8, f.headX - r * 0.9, f.shoulderY + px * 0.02);
          ctx.quadraticCurveTo(f.headX - r * 0.4, f.shoulderY + px * 0.05, f.headX, f.shoulderY + px * 0.045);
          ctx.quadraticCurveTo(f.headX + r * 0.4, f.shoulderY + px * 0.05, f.headX + r * 0.9, f.shoulderY + px * 0.02);
          ctx.quadraticCurveTo(f.headX + r * 1.18, f.headCy + r * 0.8, f.headX + r * 1.02, f.headCy - r * 0.2);
          ctx.quadraticCurveTo(f.headX, f.headCy - r * 0.5, f.headX - r * 0.9, f.headCy - r * 0.2);
          ctx.closePath();
        }, silhouette ? inkColor : hair.dark);
      } else if (look.hairStyle === 2) {
        shape(() => {
          ctx.ellipse(f.headX, f.headCy - f.headR * 1.0, f.headR * 0.52, f.headR * 0.42, 0, 0, Math.PI * 2);
        }, silhouette ? inkColor : hair.dark);
      }
    }
    shape(headPath, skinTone);

    // Ears: two small masses at the sides of the skull, half hidden by the hair.
    if (!silhouette) {
      for (const side of [-1, 1] as const) {
        ctx.fillStyle = skin.mid;
        ctx.beginPath();
        ctx.ellipse(
          f.headX + side * f.headR * 0.86, f.headCy + f.headR * 0.1,
          f.headR * 0.15, f.headR * 0.2, 0, 0, Math.PI * 2,
        );
        ctx.fill();
      }
    }

    if (g.head === 'hood') {
      shape(() => {
        ctx.moveTo(f.headX - f.headR * 1.22, f.headCy + f.headR * 0.35);
        ctx.bezierCurveTo(
          f.headX - f.headR * 1.25, f.headCy - f.headR * 1.25,
          f.headX + f.headR * 1.25, f.headCy - f.headR * 1.25,
          f.headX + f.headR * 1.22, f.headCy + f.headR * 0.35,
        );
        ctx.lineTo(f.headX + f.headR * 1.0, f.headCy + f.headR * 0.95);
        ctx.lineTo(f.headX, f.headCy + f.headR * 0.72);
        ctx.lineTo(f.headX - f.headR * 1.0, f.headCy + f.headR * 0.95);
        ctx.closePath();
      }, silhouette ? inkColor : clothFill(g.cloak, f.headR * 1.2));
    } else if (g.head === 'cap' || g.head === 'brim' || g.head === 'cone') {
      const hh = hatHeight(g.head, f.headR);
      shape(() => {
        if (g.head === 'cone') {
          ctx.moveTo(f.headX - f.headR * 1.15, f.headCy - f.headR * 0.42);
          ctx.lineTo(f.headX + f.headR * 1.15, f.headCy - f.headR * 0.42);
          ctx.lineTo(f.headX, f.headCy - f.headR - hh);
        } else {
          ctx.ellipse(f.headX, f.headCy - f.headR * 0.34, f.headR * 1.06, f.headR * 0.9, 0, Math.PI, Math.PI * 2);
        }
        ctx.closePath();
      }, silhouette ? inkColor : clothFill(g.cloak, f.headR));
      if (g.head === 'brim') {
        shape(() => {
          ctx.ellipse(f.headX, f.headCy - f.headR * 0.38, f.headR * 1.7, f.headR * 0.36, 0, 0, Math.PI * 2);
        }, silhouette ? inkColor : clothFill(g.cloak, f.headR * 1.7));
      }
    } else {
      // Hair that follows the skull and leaves the forehead: a cap, never a
      // helmet over the face.
      const capY = f.headCy - f.headR * 0.24;
      shape(() => {
        ctx.moveTo(f.headX - f.headR * 0.9, capY + f.headR * 0.1);
        ctx.quadraticCurveTo(f.headX - f.headR * 1.02, capY - f.headR * 0.95, f.headX, capY - f.headR * 0.95);
        ctx.quadraticCurveTo(f.headX + f.headR * 1.02, capY - f.headR * 0.95, f.headX + f.headR * 0.9, capY + f.headR * 0.1);
        ctx.quadraticCurveTo(f.headX + f.headR * 0.5, capY - f.headR * 0.22, f.headX - f.headR * 0.2, capY - f.headR * 0.16);
        ctx.closePath();
      }, silhouette ? inkColor : hair.base);
      if (!silhouette) {
        // Two strands and a hairline: enough to read hair and not a cap.
        ctx.globalAlpha = 0.5;
        ctx.strokeStyle = hair.ink;
        ctx.lineWidth = Math.max(1, lineW * 0.7);
        for (const k of [-0.42, 0.1]) {
          ctx.beginPath();
          ctx.moveTo(f.headX + f.headR * k, capY - f.headR * 0.86);
          ctx.quadraticCurveTo(
            f.headX + f.headR * (k + 0.22), capY - f.headR * 0.5,
            f.headX + f.headR * (k + 0.12), capY - f.headR * 0.14,
          );
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
    }

    if (silhouette) return;

    // ---- details --------------------------------------------------------
    const detail = (color: string, alpha: number, width: number, path: () => void): void => {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      path();
      ctx.stroke();
      ctx.globalAlpha = 1;
    };

    // The crease between the torso and the far arm, and between the legs: the
    // only interior lines a figure needs.
    detail('rgba(24,14,10,0.28)', 1, Math.max(1, lineW * 0.9), () => {
      ctx.moveTo(-f.shoulderHalf * 0.72, f.shoulderY + px * 0.07);
      ctx.quadraticCurveTo(-f.waistHalf * 0.9, f.chestY, -f.waistHalf * 0.86, f.waistY);
    });

    if (clothed) {
      // A collar: the skin at the throat, so the head sits on a body.
      ctx.fillStyle = skin.dark;
      ctx.beginPath();
      ctx.moveTo(-f.chestHalf * 0.3, f.shoulderY + f.bob);
      ctx.lineTo(0, f.shoulderY + f.bob + px * 0.045);
      ctx.lineTo(f.chestHalf * 0.3, f.shoulderY + f.bob);
      ctx.closePath();
      ctx.fill();
    } else {
      // A bare torso is read from one shade under the chest and the line of the
      // abdomen — never from discs pasted on the skin.
      ctx.globalAlpha = 0.07;
      ctx.fillStyle = '#2a1d16';
      ctx.beginPath();
      ctx.ellipse(0, f.chestY + px * 0.03, f.chestHalf * 0.6, px * 0.022, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      detail('rgba(24,14,10,0.2)', 1, Math.max(1, lineW * 0.8), () => {
        ctx.moveTo(0, f.chestY + px * 0.05);
        ctx.lineTo(0, f.waistY - px * 0.005);
      });
    }

    // Folds in the cloth: a few, curved, never a pattern.
    const foldColor = g.cloth.ink;
    const foldTop = skirtTop + px * 0.012;
    for (const k of [-0.46, 0.12]) {
      detail(foldColor, 0.3, Math.max(1, lineW * 0.8), () => {
        ctx.moveTo(skirtTopHalf * k, foldTop);
        ctx.quadraticCurveTo(skirtBottomHalf * k * 1.15, (foldTop + skirtBottom) * 0.55, skirtBottomHalf * k * 1.22 + f.stride * 0.2, skirtBottom);
      });
    }
    // The hem: a darker edge, so the cloth has thickness.
    detail('rgba(24,14,10,0.35)', 1, Math.max(1, lineW), () => {
      ctx.moveTo(-skirtBottomHalf * 0.96, farHem + f.stride * 0.25);
      ctx.quadraticCurveTo(0, (farHem + nearHem) * 0.5 + px * 0.01, skirtBottomHalf * 0.96, nearHem + f.stride * 0.25);
    });
    if (g.cut === 'wrap') {
      // The edge where the second turn of the hide overlaps the first: one line,
      // slanting across the hip, never a symmetrical sash on both sides.
      detail('rgba(24,14,10,0.26)', 1, Math.max(1, lineW * 0.9), () => {
        ctx.moveTo(skirtTopHalf * 0.36, nearTop + px * 0.006);
        ctx.quadraticCurveTo(skirtBottomHalf * 0.5, (nearTop + nearHem) * 0.5, skirtBottomHalf * 0.72, nearHem - px * 0.008);
      });
    }

    // The cord that holds the wrap, and the knot on the near hip.
    ctx.fillStyle = g.trim;
    ctx.fillRect(-skirtTopHalf * 0.99, skirtTop - px * 0.004, skirtTopHalf * 1.98, Math.max(1.5, px * 0.016));
    if (!clothed) {
      ctx.fillStyle = g.cloth.dark;
      ctx.beginPath();
      ctx.ellipse(f.hipHalf * 0.62, skirtTop + px * 0.012, px * 0.026, px * 0.02, 0, 0, Math.PI * 2);
      ctx.fill();
      detail('rgba(24,14,10,0.4)', 0.9, Math.max(1, lineW * 0.7), () => {
        ctx.moveTo(f.hipHalf * 0.62, skirtTop + px * 0.02);
        ctx.lineTo(f.hipHalf * 0.64, skirtTop + px * 0.075);
      });
    } else if (g.satchel) {
      ctx.fillStyle = g.trim;
      ctx.strokeStyle = 'rgba(24,14,10,0.55)';
      ctx.lineWidth = Math.max(1, lineW * 0.8);
      ctx.beginPath();
      ctx.ellipse(f.hipHalf * 0.92, f.waistY + px * 0.03, px * 0.038, px * 0.045, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // ---- the face -------------------------------------------------------
    if (!back) {
      const r = f.headR;
      const eyeY = f.headCy - r * 0.08;
      const eyeW = Math.max(1, r * 0.17);
      const eyeH = Math.max(1, r * 0.2);
      ctx.fillStyle = '#20160f';
      if (profile) {
        ctx.fillRect(f.headX + r * 0.24, eyeY, eyeW, eyeH);
        // The nose is what makes a profile read as a profile.
        ctx.fillStyle = skin.dark;
        ctx.beginPath();
        ctx.moveTo(f.headX + r * 0.84, eyeY + eyeH * 0.2);
        ctx.lineTo(f.headX + r * 1.04, eyeY + eyeH * 1.5);
        ctx.lineTo(f.headX + r * 0.8, eyeY + eyeH * 1.7);
        ctx.closePath();
        ctx.fill();
      } else {
        for (const s of [-1, 1] as const) {
          ctx.fillRect(f.headX + s * r * 0.36 - eyeW / 2, eyeY, eyeW, eyeH);
        }
        // A shadow under the brow: the eyes sit in the skull, not on it.
        ctx.globalAlpha = 0.13;
        ctx.fillStyle = '#2a1d16';
        ctx.fillRect(f.headX - r * 0.62, eyeY - r * 0.16, r * 1.24, r * 0.1);
        ctx.globalAlpha = 1;
        // The nose: a short vertical shade under the middle of the face.
        ctx.globalAlpha = 0.18;
        ctx.fillStyle = '#2a1d16';
        ctx.fillRect(f.headX - r * 0.06, eyeY + eyeH * 1.2, r * 0.12, r * 0.34);
        ctx.globalAlpha = 1;
      }
      // The mouth: one short line, low on the jaw.
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = '#3a2118';
      ctx.fillRect(f.headX - r * 0.16, f.headCy + r * 0.58, Math.max(1, r * 0.32), Math.max(1, r * 0.09));
      ctx.globalAlpha = 1;
    }
    // A wound shows on the body, not in a label.
    if (f.injury > 0.25) {
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = '#8d3a34';
      ctx.beginPath();
      ctx.ellipse(f.shoulderHalf * 0.45, f.chestY - px * 0.02, px * 0.022, px * 0.03, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  };

  draw();
  ctx.restore();
  };

  if (pose.lying) {
    // A body asleep is not the standing figure turned on its side: turning it
    // ninety degrees in the picture puts its width where its height should be
    // and the sleeper reads as a plank. A body on the ground is laid out *on the
    // ground plane*: the long axis runs along an isometric axis of the world, the
    // shoulders run along the other one, and the heights of chest, knees and head
    // are a few texels of relief above it. Same skin, same hair, same cloth as
    // the person who walked in.
    paintLying(ctx, w, h, look, px, floor, silhouette);
  } else {
    ctx.save();
    ctx.translate(cx, 0);
    figure();
    ctx.restore();
  }
  if (silhouette) ctx.filter = 'none';
}

/**
 * A body on the ground, laid out on the ground plane.
 *
 * The two isometric ground axes are `(TILE_W/2, TILE_H/2)` and
 * `(-TILE_W/2, TILE_H/2)`: the first runs along the body from the feet to the
 * head, the second across it from shoulder to shoulder. Everything is placed in
 * those two coordinates — a along the body in fractions of its height, b across
 * it — so the body lies *in* the world instead of standing in front of it.
 *
 * What makes the shape read as a person and not as a bundle is the anatomy:
 * the knees are bent and rise off the ground, one arm is folded over the belly,
 * the head has a crown and a cheek, the cloth sits on the hips or the torso the
 * way it does when its owner stands up. Nothing here is a new character: the
 * materials come from the same body, so the sleeper is the walker laid down.
 */
function paintLying(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  look: BodyLook,
  px: number,
  floor: number,
  silhouette: boolean,
): void {
  const L = px;
  const cx = w / 2;
  const g = garmentOf(look);
  const skin = ramp(SKIN[look.skin % SKIN.length]);
  const child = look.heightM < 1.32;
  const hairIndex = child && look.hair % HAIR.length === 3 ? 1 : look.hair % HAIR.length;
  const hair = ramp(HAIR[hairIndex]);
  const clothed = g.cut !== 'wrap';
  const inkColor = silhouette ? '#0b1a26' : 'rgba(26,15,10,0.82)';
  const paint = (color: string): string => (silhouette ? inkColor : color);

  // The body's centreline: a little above the ground line, because a body on the
  // grass is not a decal on it.
  const baseY = floor - L * LYING.lift;
  // The two ground axes of the projection, and the four ways a body can lie on
  // them: head down-right, down-left, up-right, up-left — the two directions of
  // each axis. A camp where every sleeper points the same way reads as a row of
  // fish; the choice is drawn from the body's identity, so it is stable for that
  // person and costs no state.
  const U: [number, number] = [0.894, 0.447]; // along +x of the world
  const V: [number, number] = [-0.894, 0.447]; // along +y of the world
  const lying = hashOf(look.id) % 4;
  const [LX, LY] = lying < 2 ? U : V;
  const [AX, AY] = lying % 2 === 0 ? (lying < 2 ? V : U) : (lying < 2 ? [-V[0], -V[1]] : [-U[0], -U[1]]);
  /** A point of the body: along, across, and the relief above the ground. */
  const at = (a: number, b: number, z = 0): { x: number; y: number } => ({
    x: cx + (a * LX + b * AX) * L,
    y: baseY + (a * LY + b * AY) * L - z * L,
  });

  /** A mass of the body: an ellipse squashed the way the ground plane is. */
  const mass = (a: number, b: number, rx: number, ry: number, z: number, fill: string): void => {
    const p = at(a, b, z);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rx * L, ry * L, 0, 0, Math.PI * 2);
    ctx.fillStyle = paint(fill);
    ctx.fill();
  };

  /** A limb between two points of the body, round-capped: a limb, not a tube. */
  const limb = (a0: number, b0: number, z0: number, a1: number, b1: number, z1: number, width: number, fill: string): void => {
    const p0 = at(a0, b0, z0);
    const p1 = at(a1, b1, z1);
    ctx.strokeStyle = paint(fill);
    ctx.lineWidth = Math.max(1.4, width * L);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
  };

  const legCloth = clothed && g.cut !== 'tunic' ? g.cloth.base : null;
  const limbSkin = skin.base;
  const limbShade = skin.mid;

  // ---- the far side first: what lies on the grass, behind the near arm ----
  limb(-0.30, -0.075, 0, -0.44, -0.085, 0, 0.055, legCloth ?? limbShade); // far calf
  limb(-0.02, -0.055, 0, -0.30, -0.075, 0.005, 0.072, legCloth ?? limbSkin); // far thigh
  mass(-0.45, -0.075, 0.045, 0.028, 0, legCloth ?? limbShade); // far foot

  // ---- the torso: chest, waist, shoulders ----
  mass(-0.02, 0, 0.105, 0.085, 0.02, clothed ? g.cloth.mid : skin.mid); // hips
  mass(0.09, 0, 0.075, 0.07, 0.03, clothed ? g.cloth.base : skin.base); // waist
  mass(0.20, 0, 0.14, 0.10, 0.045, clothed ? g.cloth.base : skin.base); // chest
  mass(0.27, 0, 0.10, 0.088, 0.05, clothed ? g.cloth.light : skin.light); // shoulders
  if (clothed && !silhouette) {
    // A seam down the middle of the tunic, and the hem over the hips.
    const hem = at(-0.08, 0, 0.02);
    ctx.fillStyle = g.cloth.dark;
    ctx.fillRect(hem.x - L * 0.1, hem.y - L * 0.005, L * 0.06, Math.max(1, L * 0.012));
  }

  // ---- the far arm, down the side of the body ----
  limb(0.24, -0.085, 0.03, 0.10, -0.09, 0.015, 0.042, limbSkin);
  limb(0.10, -0.09, 0.015, -0.005, -0.075, 0.01, 0.036, limbShade);
  mass(-0.015, -0.075, 0.026, 0.017, 0.01, limbSkin); // far hand

  // ---- the near leg, bent at the knee: the cue that says "person" ----
  limb(-0.02, 0.055, 0.01, -0.30, 0.075, 0.05, 0.078, legCloth ?? limbSkin); // thigh up to the knee
  limb(-0.30, 0.08, 0.05, -0.45, 0.10, 0.01, 0.055, legCloth ?? limbShade); // calf back down
  mass(-0.46, 0.10, 0.045, 0.028, 0.01, legCloth ? g.boots.dark : limbSkin); // near foot
  mass(-0.30, 0.08, 0.045, 0.032, 0.055, limbSkin); // the knee itself

  // ---- the near arm, folded over the belly ----
  limb(0.24, 0.10, 0.05, 0.13, 0.085, 0.06, 0.042, limbSkin);
  limb(0.13, 0.085, 0.06, 0.04, 0.02, 0.065, 0.034, skin.light);
  mass(0.03, 0.01, 0.03, 0.019, 0.065, skin.light); // near hand

  // ---- the neck and the head ----
  limb(0.30, 0, 0.045, 0.35, 0, 0.04, 0.05, skin.mid);
  const headR = L * 0.082;
  const head = at(0.40, 0, 0.035);
  // From above, a head is a ring of hair around a face: the crown is the rim of
  // it, the face the middle, and the eye is a closed line because this one is
  // asleep. Drawn any other way — one dark disc — the head reads as a helmet.
  const hairRx = headR;
  const hairRy = headR * 0.78;
  const faceShift = headR * 0.26;
  if (!silhouette) {
    ctx.beginPath();
    ctx.ellipse(head.x + faceShift * LX, head.y + faceShift * LY, hairRx * 1.02, hairRy * 1.02, 0.42, 0, Math.PI * 2);
    ctx.fillStyle = hair.base;
    ctx.fill();
  }
  mass(0.40, 0, 0.062, 0.05, 0.037, skin.base); // the face, inside the crown
  if (!silhouette) {
    // A closed eye and the shadow of the nose: two marks and the head is a head.
    ctx.fillStyle = 'rgba(42,29,22,0.55)';
    ctx.fillRect(head.x - headR * 0.30, head.y - headR * 0.02, Math.max(1, headR * 0.22), Math.max(1, headR * 0.09));
    ctx.fillStyle = skin.mid;
    ctx.fillRect(head.x - headR * 0.06, head.y + headR * 0.06, Math.max(1, headR * 0.14), Math.max(1, headR * 0.12));
    // An arm's width of hair spilling on the grass behind the crown.
    ctx.beginPath();
    ctx.ellipse(head.x + hairRx * 1.05, head.y + hairRy * 0.55, hairRx * 0.5, hairRy * 0.4, 0.42, 0, Math.PI * 2);
    ctx.fillStyle = hair.mid;
    ctx.fill();
  }
  // A wound shows on a sleeping body too.
  if (look.injury > 0.25) {
    const wound = at(0.18, 0.06, 0.06);
    ctx.beginPath();
    ctx.ellipse(wound.x, wound.y, L * 0.025, L * 0.016, 0.3, 0, Math.PI * 2);
    ctx.fillStyle = paint('rgba(141,58,52,0.55)');
    ctx.fill();
  }
}

/** How tall a head covering stands above the skull, in head radii. */
function hatHeight(head: Garment['head'], r: number): number {
  switch (head) {
    case 'hood': return r * 0.2;
    case 'cap': return r * 0.4;
    case 'brim': return r * 0.26;
    case 'cone': return r * 1.2;
    default: return 0;
  }
}


/**
 * The ground shadow of a body: its own silhouette, laid down and thrown along
 * the light. `length` is the ephemeris' shadow length (1/tan altitude), so the
 * shape stretches away from the feet as the sun drops and shrinks at noon.
 */
export function bodyShadowScale(heightM: number, length: number, strength: number): { sx: number; sy: number; alpha: number } {
  const px = Math.max(18, Math.round(heightM * BODY_PX_PER_M));
  // A person's shadow is a long thin shape: half the body's height across when
  // the light is low, a patch at the feet when it is overhead.
  const stretch = 0.55 + Math.max(0, length - 0.5) * 0.75;
  return {
    sx: (px * 0.42 * stretch) / px,
    sy: 0.34,
    alpha: 0.05 + strength * 0.26,
  };
}
