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
 * The outline is painted as ribbons and tapered shapes with the darkest value
 * reserved for the eyes and the brows: the figure reads as one fused drawing,
 * not as a set of outlined tubes, and the face survives the smallest zoom.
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
  /**
   * Years this body has lived, from the world's own clock. It is what turns a
   * boy into a man: facial hair is a secondary character of a grown male body
   * and of nothing else (see `facialHairOf`). Absent, the body is read as an
   * adult of unknown age and grows no beard — a caller that does not know the
   * age must never invent one.
   */
  ageYears?: number;
  /**
   * Flesh, lean mass, leg length and stoop, from the state. They are what makes
   * two people of the same height different silhouettes; absent values fall back
   * to an average body, so a caller without them still draws a person.
   */
  frame?: number;
  muscle?: number;
  legRatio?: number;
  posture?: number;
  heightM: number;
  injury: number;
  alive: boolean;
  action: string;
  /**
   * Whether the world says this body is on the ground — lying or dead, from
   * `postureOf` and carried in the view. It is read instead of re-deriving it
   * from the action: a body that has decided to sleep is still walking to its
   * bed, and laying it down on the strength of the decision drew a figure
   * sliding over the grass (live world, 2026-11-21).
   */
  onGround: boolean;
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
  /**
   * Frame of the cycle. A walk has four of them (contact, passing, contact,
   * passing); standing still it breathes through two, so nobody is a statue.
   */
  frame: number;
  /** Lying down: asleep, or dead. */
  lying: boolean;
  dead: boolean;
  /**
   * In the gait: the painter bends a knee only for a body that is going
   * somewhere. Without it, the two breathing frames would lift a knee of
   * every person who stands still.
   */
  moving: boolean;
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
/**
 * Which side of a body the camera is looking at, from the sprite direction.
 *
 * Eight directions, three views: east and west are profiles, the three southern
 * ones show the front and the three northern ones the back. A body walking away
 * must be drawn from behind — that is the difference between a person and a mask
 * — so the diagonals are decided by which half of the compass they fall in, and
 * the near-diagonal front view carries the shading that says which way the face
 * is turned.
 */
export function facingOf(dir: number): 'profile' | 'front' | 'back' {
  const d = ((Math.round(dir) % 8) + 8) % 8;
  if (d === 0 || d === 4) return 'profile';
  if (d === 2) return 'front';
  if (d === 6) return 'back';
  if (d === 1 || d === 3) return 'front';
  return 'back';
}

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
 * faster than the wall — a day in four hours — so the cadence is converted into
 * simulated seconds here. Without that conversion the legs moved twelve times
 * per human step and the band read as a swarm of insects.
 */
export const GAIT_SECONDS = 0.55;

/** Simulated seconds that pass per real second at 1×: the two clocks of the world. */
const SIM_SECONDS_PER_REAL = 86_400 / WORLD.REAL_SECONDS_PER_DAY;

/** The walk cycle in simulated seconds: `GAIT_SECONDS` of real time. */
export const GAIT_SIM_SECONDS = GAIT_SECONDS * SIM_SECONDS_PER_REAL;

export function poseFor(look: BodyLook, facing: number, moving: boolean, minutes: number): BodyPose {
  if (!look.alive) return { dir: screenDir(facing), frame: 0, lying: true, dead: true, moving: false };
  // The posture comes from the world, not from what the body intends to do next.
  const lying = look.onGround;
  // Four frames per stride: the near leg forward, passing, the far leg forward,
  // passing. Two frames read as a limp at every speed.
  const step = Math.floor((minutes * 60) / GAIT_SIM_SECONDS);
  // Standing: a slow breath, two frames over about four real seconds. The body
  // is never a still image, and a resting person is not a paused one.
  const frame = moving ? ((step % 4) + 4) % 4 : ((Math.floor((minutes * 60) / (GAIT_SIM_SECONDS * 7)) % 2) * 2);
  return { dir: screenDir(facing), frame, lying, dead: false, moving };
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

/**
 * Facial hair, from the body alone: who has a beard, and how much of one.
 *
 * A beard is a secondary sexual character and it belongs to biology, not to
 * character design: it appears on men, with the years, and never on a woman or
 * a child at any age. It also varies from one man to the next — some grow a
 * full one early, some keep a shadow of one, some are clean-shaven all their
 * lives — and that variety comes from the body's own identity, not from a
 * catalogue of faces.
 *
 * This is the single answer to "does this body have facial hair", and the
 * painter reads nothing else. Drawing hair on the lower face by any other route
 * (a lock of hair that hangs past the jaw, a shadow that happens to sit there)
 * is what put beards on women, and it is a bug with the same weight as a
 * simulation one: it makes the state on screen disagree with the body.
 *
 *   female, any age .......... 0
 *   male under 24 ............ 0   (a boy is not a small bearded man)
 *   male 24 → 36 ............. 0 → his own growth, then it holds
 */
export const BEARD_MIN_AGE_YEARS = 24;
/** Age at which a man's beard has finished coming in. */
export const BEARD_FULL_AGE_YEARS = 36;

export function facialHairOf(look: BodyLook): number {
  if (look.sex !== 'male') return 0;
  const age = look.ageYears;
  if (age == null || !Number.isFinite(age) || age < BEARD_MIN_AGE_YEARS) return 0;
  // Identity: one man in six never grows one at all, and the rest grow between
  // a shadow and a full beard. It is stable for the person, because it is drawn
  // from the same identity that decides the face.
  const roll = (hashOf(`${look.id}|beard`) % 1000) / 1000;
  if (roll < 0.17) return 0;
  const spread = 0.5 + 0.5 * roll;
  const years = (Math.min(age, BEARD_FULL_AGE_YEARS) - BEARD_MIN_AGE_YEARS) / (BEARD_FULL_AGE_YEARS - BEARD_MIN_AGE_YEARS);
  return Math.max(0, Math.min(1, years * spread));
}

/** Cache key of a painted body: the body's look and its pose. */
export function bodyKey(look: BodyLook, pose: BodyPose): string {
  return [
    look.id, look.sex, look.skin, look.hair, look.hairStyle, Math.round(look.build * 20),
    // The shape of the person is in the key: a body that has filled out or built
    // up is a different drawing, and the map must not keep the old one.
    Math.round((look.frame ?? 0.5) * 12), Math.round((look.muscle ?? 0.4) * 12),
    Math.round((look.legRatio ?? 0.487) * 40), Math.round((look.posture ?? 0) * 12),
    Math.round(look.heightM * 100), Math.round(look.injury * 10), look.alive ? 1 : 0,
    // A belly grows by the month, so the drawing is keyed by the month: eight
    // repaints over a pregnancy instead of one per frame.
    Math.round((look.pregnant ?? 0) * 8),
    // The beard comes in over years, so the drawing is keyed by a growth band:
    // the map repaints a face a handful of times in a life, never per frame.
    Math.round(facialHairOf(look) * 3),
    paletteKey(look), pose.dir, pose.frame, pose.lying ? 1 : 0, pose.moving ? 1 : 0,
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
  /** How far the body leans when it limps. */
  injury: number;
  /**
   * Which way a three-quarter view turns, -1, 0 or +1.
   *
   * Eight facings are not three: a body walking south-east must not be the
   * identical sprite of one walking south, or the figure never visibly turns.
   * The diagonals shift the face, the hair and the near shoulder by this much,
   * and the cardinals are 0.
   */
  turn: number;
}

function measure(look: BodyLook, pose: BodyPose, px: number, floor: number, hatH: number): Figure {
  const female = look.sex === 'female';
  const child = look.heightM < 1.32;
  const build = 0.86 + (look.build - 1) * 0.85;
  // A body carrying a child is wider at the waist and the hips, and the extra
  // width is carried in front (see the belly in `draw`): a pregnancy is anatomy,
  // not an accessory pinned to the figure.
  const belly = Math.max(0, Math.min(1, look.pregnant ?? 0));
  // The shape of the person: flesh (a spare frame or a heavy one), lean mass
  // (shoulders and arms that have worked), leg length and a back bent by years.
  const flesh = Math.max(0, Math.min(1, look.frame ?? 0.5));
  const lean = Math.max(0, Math.min(1, look.muscle ?? 0.45));
  const legs = Math.max(0.4, Math.min(0.58, look.legRatio ?? 0.487));
  const stoop = Math.max(0, Math.min(1, look.posture ?? 0));
  const waistLift = (legs - 0.487) * 1.6;
  // A child carries a bigger skull on a shorter body: that single ratio is what
  // makes a child read as a child at follow zoom.
  const headR = px * (child ? 0.082 : 0.070) * (1 + (flesh - 0.5) * 0.08);
  const headTop = floor - px + hatH + px * stoop * 0.03;
  const headCy = headTop + headR;
  const chinY = headCy + headR;
  const shoulderY = chinY + px * 0.038;
  const waistY = floor - px * (0.548 + waistLift);
  const chestY = shoulderY + (waistY - shoulderY) * 0.44;
  const hipY = floor - px * (0.487 + waistLift);
  const profile = pose.dir === 0 || pose.dir === 4;
  // Screen side a diagonal faces: south-east and north-east turn right, their
  // mirrors left. The cardinals do not turn.
  const turn = pose.dir === 1 || pose.dir === 7 ? 1 : pose.dir === 3 || pose.dir === 5 ? -1 : 0;
  // Seen from the side a chest is deep, not wide, and the limbs overlap into
  // one mass each: a profile drawn with the front widths reads as a plank
  // turned edge-on.
  const depth = profile ? 1 : 0;
  return {
    px,
    floor,
    female,
    build,
    headR,
    // A stooping body carries its head forward of its shoulders, which is the
    // whole difference between twenty years old and seventy at this size.
    headX: (profile ? headR * 0.26 : 0) + px * stoop * 0.052,
    headCy,
    chinY,
    shoulderY,
    chestY,
    waistY,
    hipY,
    kneeY: floor - px * 0.258,
    ankleY: floor - px * 0.052,
    shoulderHalf: px * (female ? 0.142 : 0.163) * build * (0.9 + lean * 0.26) * (1 - depth * 0.28),
    chestHalf: px * (female ? 0.132 : 0.150) * build * (0.9 + lean * 0.24 + flesh * 0.12) * (1 - depth * 0.4),
    // A heavy body is wider at the waist and the hips and a spare one is narrow:
    // that is the difference a silhouette can show at forty pixels.
    waistHalf: px * (female ? 0.088 : 0.104) * build * (0.8 + flesh * 0.55) * (1 + 0.22 * Math.pow(belly, 1.45)) * (1 - depth * 0.38),
    hipHalf: px * (female ? 0.116 : 0.102) * build * (0.86 + flesh * 0.4) * (1 + 0.1 * Math.pow(belly, 1.45)) * (1 - depth * 0.34),
    thighHalf: px * 0.054 * build * (0.78 + flesh * 0.6 + lean * 0.18) * (1 - depth * 0.15),
    kneeHalf: px * 0.04 * build * (0.9 + flesh * 0.3) * (1 - depth * 0.1),
    ankleHalf: px * 0.031 * build,
    armHalf: px * 0.033 * build * (0.85 + lean * 0.45 + flesh * 0.15) * (1 - depth * 0.08),
    // The gait itself lives in the painter, where the phase can bend a knee
    // and lift a heel — no field here can carry that.
    injury: Math.min(1, Math.max(0, look.injury)),
    turn,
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
  // 0 E, 1 SE, 2 S (toward the camera), 3 SW, 4 W, 5 NW, 6 N, 7 NE (away). A body
  // walking away is seen from behind: the north half of the compass, not one
  // direction of it. Before, only two of the eight showed a back — the rest
  // walked away with a face on the back of their head.
  const view = facingOf(pose.dir);
  const profile = view === 'profile';
  const back = view === 'back';
  const mirror = pose.dir === 3 || pose.dir === 4 || pose.dir === 5;

  /** The standing figure, drawn around the origin between its feet. */
  const figure = (): void => {
  ctx.save();
  if (mirror) ctx.scale(-1, 1);

  // ---- the person this is -----------------------------------------------
  // Jaw width, chin length, brow height, nose size, lip fullness, hairline and
  // hair volume all come out of the body's own identity, so a face is stable
  // for that person on every client — and two people of the same age in the
  // same place do not share a face. No randomness anywhere: the body is the seed.
  const vh = hashOf(`${look.id}|face`);
  const vb = (shift: number): number => ((vh >>> shift) & 15) / 15;
  const jawV = vb(0);
  const chinV = vb(4);
  const browV = vb(8);
  const noseV = vb(12);
  const lipV = vb(16);
  const lineV = vb(20);
  const volV = vb(24);
  const hairVol = 1 + (volV - 0.25) * 0.16;
  const r = f.headR;
  const hx = f.headX;
  const lipC = mix(SKIN[look.skin % SKIN.length], [141, 58, 52], f.female ? 0.5 : 0.32);

  // ---- the gait ----------------------------------------------------------
  // Four frames a stride: the near leg forward, passing, the far leg forward,
  // passing. `swing` is ±1 on the contacts and 0 on the passing frames — which
  // are also the two frames a standing body breathes through, so a person at
  // rest never holds a scissored stance. The swinging leg lifts and bends its
  // knee between the contacts, the arms counter-swing, and the body settles a
  // little onto the support leg.
  const phase = (pose.frame / 4) * Math.PI * 2;
  const swing = Math.sin(phase);
  // The lift rides on the *passing* frames: cos is 1 on the frames where the
  // leg swings forward under the body, 0 on the contacts — and the two
  // breathing frames only ever carry it for a body that is actually walking.
  const liftN = pose.moving ? Math.max(0, Math.cos(phase)) : 0;
  const liftF = pose.moving ? Math.max(0, -Math.cos(phase)) : 0;
  // The body vaults over the support leg as the free foot passes: it is highest
  // mid-stride and settles a little onto the contacts.
  const bob = -Math.max(liftN, liftF) * px * 0.004 + (pose.moving ? Math.abs(swing) * px * 0.002 : 0);
  // The gait is the body's own: long-striders and shufflers, loose arms and
  // arms held close, all drawn from the identity so a walker is recognisable
  // by how they walk before their face can be told apart.
  const gaitH = hashOf(`${look.id}|gait`);
  const gaitV = ((gaitH >>> 2) & 15) / 15;
  const armAmp = 0.7 + (((gaitH >>> 8) & 15) / 15) * 0.6;
  const strideX = (profile ? px * 0.064 : px * 0.023) * (0.8 + gaitV * 0.4);
  const liftPx = (profile ? px * 0.048 : px * 0.038) * (0.75 + gaitV * 0.5);
  const cy = f.headCy + bob;

  /** A closed path: filled in colour, or in the shadow's own ink. */
  const shape = (path: () => void, fill: string | CanvasGradient): void => {
    ctx.beginPath();
    path();
    ctx.fillStyle = silhouette ? inkColor : fill;
    ctx.fill();
  };

  /**
   * A limb as a ribbon through its joints: [x, y, half width] at the root, the
   * joints and the tip, the width tapering between them. The taper is what
   * makes an upper arm, an elbow and a forearm read instead of a tube — and a
   * thigh, a knee and a calf instead of a longer tube.
   */
  const limb = (pts: ReadonlyArray<[number, number, number]>, fill: string): void => {
    const n = pts.length;
    const left: Array<[number, number]> = [];
    const right: Array<[number, number]> = [];
    for (let i = 0; i < n; i++) {
      const [x, y, hw] = pts[i];
      const p0 = i === 0 ? pts[0] : pts[i - 1];
      const p1 = i === n - 1 ? pts[n - 1] : pts[i + 1];
      let dx = p1[0] - p0[0];
      let dy = p1[1] - p0[1];
      const len = Math.hypot(dx, dy) || 1;
      dx /= len;
      dy /= len;
      left.push([x - dy * hw, y + dx * hw]);
      right.push([x + dy * hw, y - dx * hw]);
    }
    shape(() => {
      ctx.moveTo(left[0][0], left[0][1]);
      for (let i = 1; i < n; i++) ctx.lineTo(left[i][0], left[i][1]);
      // Soft caps over the tip and the root.
      ctx.quadraticCurveTo(pts[n - 1][0], pts[n - 1][1], right[n - 1][0], right[n - 1][1]);
      for (let i = n - 2; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
      ctx.quadraticCurveTo(pts[0][0], pts[0][1], left[0][0], left[0][1]);
      ctx.closePath();
    }, fill);
  };

  const headPath = (): void => {
    if (profile) {
      // A head from the side is not the front seen thinner: the skull mass sits
      // at the back, the forehead slopes forward, and the brow, the nose, the
      // lips and the chin are part of the *outline*. That outline is what tells
      // the eye the figure has turned; one eye on a front-shaped oval reads as
      // a face missing an eye, which is exactly how it looked.
      const tipX = hx + r * (1.0 + noseV * 0.16);
      const tipY = cy + r * (0.05 + noseV * 0.06);
      const lipOut = hx + r * (0.58 + lipV * 0.12);
      ctx.moveTo(hx + r * 0.55, cy - r * 0.9);
      ctx.bezierCurveTo(
        hx - r * 0.18, cy - r * 1.16,
        hx - r * 0.98, cy - r * 0.7,
        hx - r * 1.02 * hairVol, cy + r * 0.1,
      );
      ctx.bezierCurveTo(
        hx - r * 1.06 * hairVol, cy + r * 0.62,
        hx - r * 0.6, cy + r * 1.0,
        hx - r * 0.16, cy + r * 1.02,
      );
      // Under the jaw, forward to the chin.
      ctx.bezierCurveTo(
        hx + r * 0.3, cy + r * 1.04,
        hx + r * 0.6, cy + r * 0.88,
        hx + r * 0.68, cy + r * (0.62 + chinV * 0.12),
      );
      // Chin front, lips, philtrum.
      ctx.bezierCurveTo(
        hx + r * 0.72, cy + r * (0.56 + chinV * 0.1),
        hx + r * 0.6, cy + r * 0.56,
        hx + r * 0.62, cy + r * 0.52,
      );
      ctx.bezierCurveTo(
        lipOut - r * 0.04, cy + r * 0.51,
        lipOut, cy + r * 0.47,
        hx + r * 0.62, cy + r * 0.44,
      );
      // Under the nose, out to the tip, back up the bridge to the brow.
      ctx.bezierCurveTo(
        hx + r * 0.68, cy + r * 0.38,
        hx + r * 0.7, cy + r * 0.34,
        tipX - r * 0.22, tipY + r * 0.05,
      );
      ctx.bezierCurveTo(
        tipX, tipY,
        hx + r * 0.78, cy - r * 0.08,
        hx + r * 0.74, cy - r * 0.18,
      );
      ctx.bezierCurveTo(
        hx + r * 0.77, cy - r * 0.38,
        hx + r * 0.72, cy - r * 0.7,
        hx + r * 0.55, cy - r * 0.9,
      );
      ctx.closePath();
      return;
    }
    // Front and three-quarter: a skull with a real jaw, not an egg. The jaw
    // width and the chin length are the body's own — the two most readable
    // signs of one face not being another.
    const jw = r * (f.female ? 0.5 : 0.56) * (0.88 + jawV * 0.28);
    const cd = r * (1.0 + (chinV - 0.35) * 0.14);
    ctx.moveTo(hx - r * 0.92, cy - r * 0.28);
    ctx.bezierCurveTo(
      hx - r * 1.0 * hairVol, cy - r * 1.14 * hairVol,
      hx + r * 1.0 * hairVol, cy - r * 1.14 * hairVol,
      hx + r * 0.92, cy - r * 0.28,
    );
    ctx.quadraticCurveTo(hx + r * 0.97, cy + r * 0.14, hx + jw, cy + r * 0.66);
    ctx.quadraticCurveTo(hx + jw * 0.62, cy + cd, hx, cy + cd);
    ctx.quadraticCurveTo(hx - jw * 0.62, cy + cd, hx - jw, cy + r * 0.66);
    ctx.quadraticCurveTo(hx - r * 0.97, cy + r * 0.14, hx - r * 0.92, cy - r * 0.28);
    ctx.closePath();
  };

  const torsoPath = (): void => {
    const hunch = f.injury * px * 0.012;
    const top = f.shoulderY + bob + hunch;
    const drop = f.injury * px * 0.02;
    if (profile) {
      // From the side a torso is a chest and a back, a belly and a buttock —
      // not a front view squashed thin.
      ctx.moveTo(-f.shoulderHalf * 0.9, top + drop);
      ctx.quadraticCurveTo(-f.chestHalf * 0.95, top + (f.chestY - top) * 0.5, -f.chestHalf * 0.98, f.chestY);
      ctx.quadraticCurveTo(-f.waistHalf * 1.0, (f.chestY + f.waistY) * 0.5, -f.waistHalf * 1.02, f.waistY);
      ctx.quadraticCurveTo(-f.hipHalf * 1.1, (f.waistY + f.hipY) * 0.5, -f.hipHalf * 1.18, f.hipY);
      ctx.quadraticCurveTo(0, f.hipY + px * 0.009, f.hipHalf * 1.02, f.hipY);
      ctx.quadraticCurveTo(f.hipHalf * 1.05, (f.waistY + f.hipY) * 0.5, f.waistHalf * 0.98, f.waistY);
      ctx.quadraticCurveTo(f.chestHalf * 1.02, (f.chestY + f.waistY) * 0.5, f.chestHalf * 1.04, f.chestY);
      ctx.quadraticCurveTo(f.chestHalf * 1.0, top + (f.chestY - top) * 0.5, f.shoulderHalf * 0.92, top + drop);
      // The trapezius runs to the neck root, forward of the spine.
      ctx.quadraticCurveTo(f.chestHalf * 0.2, top - px * 0.007, hx - r * 0.3, top - px * 0.002);
      ctx.quadraticCurveTo(-f.shoulderHalf * 0.7, top - px * 0.005, -f.shoulderHalf * 0.9, top + drop);
      ctx.closePath();
      return;
    }
    // A turned body is not the front view again: its far side is foreshortened
    // and its near shoulder sits a touch lower, which at this size is the whole
    // of what "turned" means.
    const farW = f.turn !== 0 ? 0.84 : 1;
    const sld = f.turn !== 0 ? px * 0.003 : 0;
    ctx.moveTo(-f.shoulderHalf * farW, top + drop - sld);
    ctx.quadraticCurveTo(-f.chestHalf * 1.02 * farW, top + (f.chestY - top) * 0.5, -f.chestHalf * farW, f.chestY);
    ctx.quadraticCurveTo(-f.waistHalf * 1.04 * farW, (f.chestY + f.waistY) * 0.5, -f.waistHalf * farW, f.waistY);
    ctx.quadraticCurveTo(-f.hipHalf * 1.04 * farW, (f.waistY + f.hipY) * 0.5, -f.hipHalf * farW, f.hipY);
    ctx.quadraticCurveTo(0, f.hipY + px * 0.009, f.hipHalf, f.hipY);
    ctx.quadraticCurveTo(f.hipHalf * 1.04, (f.waistY + f.hipY) * 0.5, f.waistHalf, f.waistY);
    ctx.quadraticCurveTo(f.waistHalf * 1.04, (f.chestY + f.waistY) * 0.5, f.chestHalf, f.chestY);
    ctx.quadraticCurveTo(f.chestHalf * 1.02, top + (f.chestY - top) * 0.5, f.shoulderHalf, top + drop + sld);
    // The trapezius: the shoulders rise into the neck instead of ending flat.
    ctx.quadraticCurveTo(f.chestHalf * 0.4, top - px * 0.006, 0, top - px * 0.004);
    ctx.quadraticCurveTo(-f.chestHalf * 0.4, top - px * 0.006, -f.shoulderHalf * farW, top + drop - sld);
    ctx.closePath();
  };

  /** A soft vertical ramp: light on the far side, base in the middle, shade near. */
  const clothFill = (r2: Ramp, half: number): CanvasGradient => {
    const grad = ctx.createLinearGradient(-half, 0, half, 0);
    grad.addColorStop(0, r2.light);
    grad.addColorStop(0.42, r2.base);
    grad.addColorStop(1, r2.dark);
    return grad;
  };

  /**
   * A foot: a heel under the ankle and an instep out to a toe box, landing on
   * the ground line under the body — never a dot, never floating. From behind
   * it is the heel and the line of the sole; a lifted foot hangs from the ankle.
   */
  const foot = (ax: number, ay: number, lift: number, fill: string, far: boolean): void => {
    const groundY = ay + px * 0.052;
    const footH = px * 0.02;
    if (!silhouette && lift < px * 0.008) {
      // The sole shadow: a body stands on the ground, it never floats above it.
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = '#241a12';
      ctx.beginPath();
      ctx.ellipse(ax + (profile ? px * 0.01 : 0), f.floor + px * 0.001, px * (back ? 0.028 : 0.042), px * 0.005, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (back) {
      limb([
        [ax, ay - px * 0.008, f.ankleHalf * 0.95],
        [ax, groundY - footH * 0.9, px * 0.014],
      ], fill);
      shape(() => {
        ctx.ellipse(ax, groundY - footH * 0.6, px * 0.019, footH * 0.65, 0, 0, Math.PI * 2);
      }, fill);
      if (!silhouette) {
        // From behind the sole is the line under the heel.
        ctx.globalAlpha = 0.3;
        ctx.strokeStyle = '#241a12';
        ctx.lineWidth = Math.max(1, px * 0.005);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ax - px * 0.017, groundY - px * 0.001);
        ctx.lineTo(ax + px * 0.017, groundY - px * 0.001);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      return;
    }
    // Feet point the way the body looks, and splay outward when they face us:
    // a flat wedge of heel and instep and toe box, never a ball under the leg.
    const dir = profile ? 1 : far ? -0.42 : 0.42;
    const len = px * (profile ? 0.098 : 0.058);
    const heelX = ax - dir * len * 0.3;
    const toeX = ax + dir * len * 0.72;
    shape(() => {
      ctx.ellipse(heelX, groundY - footH * 0.6, footH * 1.0, footH * 0.72, 0, 0, Math.PI * 2);
    }, fill);
    limb([
      [heelX, groundY - footH * 0.62, footH * 0.72],
      [(heelX + toeX) * 0.5, groundY - footH * 0.5, footH * 0.58],
      [toeX, groundY - footH * 0.42, footH * 0.42],
    ], fill);
    if (!silhouette) {
      // The sole line: a foot has a bottom and that bottom sits on the ground.
      ctx.globalAlpha = 0.3;
      ctx.strokeStyle = '#241a12';
      ctx.lineWidth = Math.max(1, px * 0.005);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(heelX - footH * 0.7, groundY - px * 0.001);
      ctx.lineTo(toeX + dir * footH * 0.4, groundY - px * 0.001);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  };

  /**
   * A hand: tapered from the wrist to the fingertips, a thumb that hangs on the
   * inside of the palm, fingers suggested by the shape of the whole — never a
   * circle at the end of a tube, and never a fist typed with lines at this size.
   */
  const handAt = (wx: number, wy: number, dx: number, dy: number, fill: string, side: number): void => {
    const len = px * 0.034;
    const tx = wx + dx * len;
    const ty = wy + dy * len;
    limb([
      [wx, wy, f.armHalf * 0.78],
      [wx + dx * len * 0.55, wy + dy * len * 0.55, f.armHalf * 0.88],
      [tx, ty, f.armHalf * 0.5],
    ], fill);
    shape(() => {
      ctx.ellipse(
        wx + dx * len * 0.42 + (profile ? f.armHalf * 0.55 : -side * f.armHalf * 0.55),
        wy + dy * len * 0.42 + f.armHalf * 0.12,
        f.armHalf * 0.52, f.armHalf * 0.44, 0, 0, Math.PI * 2,
      );
    }, fill);
    if (!silhouette && px >= 120) {
      // Two grooves at the tip, only where a pixel can carry them.
      ctx.globalAlpha = 0.22;
      ctx.strokeStyle = '#2a1d16';
      ctx.lineWidth = Math.max(1, px * 0.004);
      ctx.lineCap = 'round';
      for (const k of [0.78, 0.9]) {
        ctx.beginPath();
        ctx.moveTo(wx + dx * len * k - dy * f.armHalf * 0.28, wy + dy * len * k + dx * f.armHalf * 0.28);
        ctx.lineTo(wx + dx * len * k + dy * f.armHalf * 0.28, wy + dy * len * k - dx * f.armHalf * 0.28);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  };

  // The order of the colour pass is the order a body is looked at in: the far
  // arm, the legs, the torso over the hips, the cloth over the torso, the near
  // arm in front, then the neck and the head.
  const armFrom = (side: number, tones: { up: string; lo: string; hand: string }, far: boolean): void => {
    // Arms counter-swing the same-side leg, with the body's own looseness.
    const os = (far ? 1 : -1) * swing * armAmp;
    const jx = side * f.shoulderHalf * 0.9;
    const jy = f.shoulderY + bob + px * 0.033;
    const ex = side * (f.shoulderHalf * 0.92 + f.armHalf * 0.9) + os * strideX * 0.4 + (profile ? -px * 0.006 : 0);
    const ey = jy + px * 0.152;
    const wx = side * (f.chestHalf + f.armHalf * 1.3) + os * strideX * 0.85 + (profile ? px * 0.004 : 0);
    const wy = f.hipY + px * 0.026 + bob;
    // A shoulder that is a cap, then the upper arm, the elbow, the forearm.
    shape(() => {
      ctx.ellipse(jx, jy + px * 0.004, f.armHalf * 1.32, f.armHalf * 1.12, 0, 0, Math.PI * 2);
    }, tones.up);
    limb([[jx, jy + px * 0.002, f.armHalf * 1.14], [ex, ey, f.armHalf * 0.95]], tones.up);
    limb([[ex, ey, f.armHalf * 0.9], [wx, wy, f.armHalf * 0.62]], tones.lo);
    const dx = wx - ex;
    const dy = wy - ey;
    const dl = Math.hypot(dx, dy) || 1;
    handAt(wx, wy, dx / dl, dy / dl, tones.hand, side);
  };

  const legFrom = (side: number, tones: { thigh: string; calf: string; foot: string }, far: boolean): void => {
    const os = (far ? -1 : 1) * swing;
    const lift = (far ? liftF : liftN) * liftPx;
    const jx = side * f.hipHalf * 0.5;
    const jy = f.hipY + px * 0.008;
    const ax = jx + os * strideX;
    // The lifted foot kicks up only in a side view; facing the camera it steps
    // *toward* the viewer instead — down the screen, not up it.
    const ay = f.ankleY - lift * (profile ? 1 : -0.35) + (profile ? 0 : os * px * 0.01);
    const kx = (jx + ax) * 0.5 + (profile ? px * 0.014 + lift * 0.35 : far ? -px * 0.004 : px * 0.004);
    const ky = f.kneeY - lift * 0.55;
    // A thigh, a knee, a calf: two ribbons that meet at the joint, and the
    // swinging leg lifts its knee and its foot clear of the ground.
    limb([[jx, jy, f.thighHalf], [kx, ky, f.kneeHalf]], tones.thigh);
    limb([[kx - (profile ? px * 0.003 : 0), ky - px * 0.001, f.kneeHalf * 0.92], [ax, ay, f.ankleHalf]], tones.calf);
    foot(ax, ay, lift, tones.foot, far);
  };

  const draw = (): void => {
    const skinTone = silhouette ? inkColor : clothFill(skin, f.chestHalf);
    const bodyTone = clothed ? clothFill(g.cloth, f.chestHalf) : skinTone;

    // Far arm, behind the torso.
    armFrom(-1, { up: skin.mid, lo: skin.mid, hand: skin.mid }, true);

    // Legs.
    legFrom(-1, { thigh: clothed ? g.boots.mid : skin.mid, calf: clothed ? g.boots.mid : skin.mid, foot: clothed ? g.boots.base : skin.mid }, true);
    legFrom(1, { thigh: clothed ? g.boots.base : skin.base, calf: clothed ? g.boots.base : skin.base, foot: clothed ? g.boots.base : skin.base }, false);

    // The neck, before the torso so the torso covers its root: a column that
    // widens into the trapezius slope, forward of the spine on a profile.
    shape(() => {
      if (profile) {
        ctx.moveTo(hx - r * 0.5, f.chinY + bob - px * 0.002);
        ctx.lineTo(hx + r * 0.34, f.chinY + bob - px * 0.006);
        ctx.lineTo(hx + r * 0.52, f.shoulderY + bob + px * 0.012);
        ctx.lineTo(hx - r * 0.72, f.shoulderY + bob + px * 0.012);
      } else {
        const nw = r * 0.42;
        ctx.moveTo(hx - nw, f.chinY + bob - px * 0.004);
        ctx.lineTo(hx + nw, f.chinY + bob - px * 0.004);
        ctx.lineTo(hx + nw * 1.3, f.shoulderY + bob + px * 0.012);
        ctx.lineTo(hx - nw * 1.3, f.shoulderY + bob + px * 0.012);
      }
      ctx.closePath();
    }, silhouette ? inkColor : skin.dark);

    // The torso.
    shape(torsoPath, bodyTone);

    // A turned body shades the side away from the camera: the same torso reads
    // as a box from the front and as a volume from three-quarters.
    if (!silhouette && f.turn !== 0) {
      ctx.save();
      ctx.beginPath();
      torsoPath();
      ctx.clip();
      ctx.globalAlpha = 0.13;
      ctx.fillStyle = '#1a120c';
      ctx.fillRect(
        -f.turn * f.shoulderHalf - (f.turn > 0 ? 0 : f.chestHalf * 0.55),
        f.shoulderY,
        f.chestHalf * 0.55,
        f.hipY - f.shoulderY + px * 0.02,
      );
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    // ---- the wrap (day 0), or the skirt the world invents later -----------
    // A hide wound twice around the hips and knotted on one side: the far edge
    // rides high, the near hem hangs low, a flap overlaps the front and the
    // folds converge on the knot. A level band on a straight top edge and a
    // hem that rides up the thigh reads as a diaper; a belt line that follows
    // the hips, a drape point between the thighs and a knot on the near hip
    // read as a garment.
    const beltHalf = f.waistHalf * 1.06;
    const hemHalf = (g.cut === 'robe' || g.cut === 'cloak' ? f.hipHalf * 1.6 : g.cut === 'wrap' ? f.hipHalf * 1.18 : f.hipHalf * 1.24) * f.build;
    const beltYF = f.waistY - px * 0.002;
    const beltYN = beltYF + px * (g.cut === 'wrap' ? 0.009 : 0.002);
    const hemYF = g.cut === 'wrap' ? f.floor - px * 0.382 : g.cut === 'tunic' ? f.floor - px * 0.27 : f.floor - px * 0.05;
    const hemYN = hemYF + px * (g.cut === 'wrap' ? (profile ? -0.014 : 0.03) : 0.004);
    const sway = swing * px * 0.005;
    shape(() => {
      ctx.moveTo(-beltHalf, beltYF);
      ctx.quadraticCurveTo(-hemHalf * 1.02, (beltYF + hemYF) * 0.5, -hemHalf + sway, hemYF);
      ctx.quadraticCurveTo(-hemHalf * 0.36 + sway * 0.5, hemYF + px * 0.008, sway * 0.4, (hemYF + hemYN) * 0.5 + px * 0.016);
      ctx.quadraticCurveTo(hemHalf * 0.4 + sway * 0.6, hemYN + px * 0.008, hemHalf + sway, hemYN);
      ctx.quadraticCurveTo(hemHalf * 1.02, (beltYN + hemYN) * 0.5, beltHalf, beltYN);
      // The top edge follows the hips — and the child the body carries.
      ctx.quadraticCurveTo(0, beltYN - px * (0.014 + (belly > 0 ? 0.01 : 0)), -beltHalf, beltYF);
      ctx.closePath();
    }, silhouette ? inkColor : clothFill(g.cloth, hemHalf));

    if (g.cut === 'wrap') {
      // The flap of the second turn of the hide: a broad tongue from the knot
      // across the front, in the shade the overlap throws.
      shape(() => {
        ctx.moveTo(beltHalf * 0.95, beltYN + px * 0.002);
        ctx.quadraticCurveTo(hemHalf * 0.5, (beltYN + hemYN) * 0.55, hemHalf * 0.14 + sway * 0.5, hemYN - px * 0.002);
        ctx.quadraticCurveTo(-hemHalf * 0.05, (hemYN + beltYN) * 0.6, -beltHalf * 0.52, beltYF + px * 0.006);
        ctx.quadraticCurveTo(0, beltYN - px * 0.012, beltHalf * 0.95, beltYN + px * 0.002);
        ctx.closePath();
      }, silhouette ? inkColor : g.cloth.mid);
    }

    // Day 0: the band a woman wraps around her chest. It follows the chest and
    // slants the way the wrap does, so it reads as cloth and not as a strap
    // laid across the figure.
    if (!clothed && f.female) {
      const bandTop = f.chestY - px * 0.035;
      const bandBottom = f.chestY + px * 0.03;
      shape(() => {
        ctx.moveTo(-f.chestHalf * 1.02, bandTop - px * 0.004);
        ctx.quadraticCurveTo(0, bandTop - px * 0.012, f.chestHalf * 1.02, bandTop + px * 0.004);
        ctx.lineTo(f.chestHalf * 0.96, bandBottom + px * 0.005);
        ctx.quadraticCurveTo(0, bandBottom + px * 0.012, -f.chestHalf * 0.96, bandBottom - px * 0.005);
        ctx.closePath();
      }, silhouette ? inkColor : clothFill(g.cloth, f.chestHalf));
    }

    // The child the body carries comes *forward over the cloth*: at eight months
    // a wrap sits below the bump, not on top of it. It is painted last among the
    // masses so it is part of the same silhouette, and it is anatomy, not a
    // badge pinned to the figure.
    if (belly > 0.2 && !back) {
      // The bump is round but not a ball: it grows faster in the last months
      // than in the first (a four-month body carries a curve, not a sphere), and
      // it sits between the waist and the top of the wrap.
      const grown = Math.pow(belly, 1.45);
      const br = px * (0.05 + 0.062 * grown);
      const bcy = f.waistY + px * (0.062 + 0.008 * grown);
      const cxBelly = profile ? px * 0.012 * grown : 0;
      shape(() => {
        ctx.ellipse(cxBelly, bcy, br * (profile ? 1.05 : 0.9), br * 1.12, 0, 0, Math.PI * 2);
      }, silhouette ? inkColor : bodyTone);
      if (!silhouette) {
        // The crease under the bump and the shade of its far side: without them
        // a circle on the abdomen reads as a pouch hung from the belt.
        ctx.globalAlpha = 0.3;
        ctx.strokeStyle = skin.dark;
        ctx.lineWidth = Math.max(1, px * 0.011);
        ctx.beginPath();
        ctx.ellipse(cxBelly, bcy, br * (profile ? 1.05 : 0.9), br * 1.12, 0, Math.PI * 0.12, Math.PI * 0.88);
        ctx.stroke();
        ctx.globalAlpha = 0.18;
        ctx.strokeStyle = skin.light;
        ctx.beginPath();
        ctx.ellipse(cxBelly - br * 0.2, bcy - br * 0.15, br * 0.6, br * 0.76, 0, Math.PI * 1.05, Math.PI * 1.5);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    // Near arm, in front of the torso.
    armFrom(1, { up: skin.base, lo: skin.base, hand: skin.base }, false);

    // ---- the head --------------------------------------------------------
    // Dark under-mass first: it seals the crown into the silhouette wherever
    // hair or a hat sits.
    if (g.head === 'hair' || g.head === 'cap' || g.head === 'brim') {
      shape(() => {
        ctx.ellipse(hx - (profile ? r * 0.1 : 0), cy - r * 0.06, r * 0.98 * hairVol, r * 1.02 * hairVol, 0, 0, Math.PI * 2);
      }, silhouette ? inkColor : hair.dark);
    }
    // A fall of long hair hangs *behind* the head, beside the neck and over the
    // shoulders — never across a face.
    //
    // It used to be one curtain from temple to temple, filled in the tone of
    // the hair *behind* the skull. A skull narrows to a jaw and ends at a chin
    // a hair above the shoulders, while the curtain stayed as wide as the
    // forehead all the way down: at the map's own size the hair showed all
    // round the lower face, and every long-haired body — women and boys
    // included — wore a beard (reported 2026-11-13). Hair is behind a face, the
    // face and the neck are skin, and from behind there is no face to keep
    // clear, so there the fall is still one broad mass over the nape.
    if (g.head === 'hair' || g.head === 'cap' || g.head === 'brim') {
      if (look.hairStyle === 1) {
        const sy = f.shoulderY + bob + px * 0.02;
        if (back) {
          shape(() => {
            ctx.moveTo(hx - r * 1.02, cy - r * 0.2);
            ctx.quadraticCurveTo(hx - r * 1.18 * hairVol, cy + r * 0.8, hx - r * 0.9, sy);
            ctx.quadraticCurveTo(hx - r * 0.4, sy + px * 0.03, hx, sy + px * 0.025);
            ctx.quadraticCurveTo(hx + r * 0.4, sy + px * 0.03, hx + r * 0.9, sy);
            ctx.quadraticCurveTo(hx + r * 1.18 * hairVol, cy + r * 0.8, hx + r * 1.02, cy - r * 0.2);
            ctx.quadraticCurveTo(hx, cy - r * 0.5, hx - r * 0.9, cy - r * 0.2);
            ctx.closePath();
          }, silhouette ? inkColor : hair.dark);
        } else if (profile) {
          // From the side the fall is the back of the head and the nape, from
          // behind the ear to the shoulder: the face, the chin and the throat
          // in front of it stay bare, which is what says the head is turned.
          shape(() => {
            ctx.moveTo(hx - r * 0.88, cy - r * 0.3);
            ctx.quadraticCurveTo(hx - r * 1.34 * hairVol, cy + r * 0.6, hx - r * 1.12, sy);
            ctx.quadraticCurveTo(hx - r * 0.8, sy + px * 0.03, hx - r * 0.34, sy);
            ctx.lineTo(hx - r * 0.34, cy + r * 0.92);
            ctx.quadraticCurveTo(hx - r * 0.82, cy + r * 0.2, hx - r * 0.88, cy - r * 0.3);
            ctx.closePath();
          }, silhouette ? inkColor : hair.dark);
        } else {
          // Front and three-quarter: two falls, one down each side, whose inner
          // edge follows the jaw. The chin, the mouth and the neck are outside
          // them by construction, so no tone of hair can land on a face.
          const jaw = r * (f.female ? 0.5 : 0.56) * (0.88 + jawV * 0.28);
          for (const side of [-1, 1] as const) {
            shape(() => {
              ctx.moveTo(hx + side * r * 0.92, cy - r * 0.2);
              ctx.quadraticCurveTo(hx + side * r * 1.24 * hairVol, cy + r * 0.6, hx + side * r * 1.04, sy);
              ctx.quadraticCurveTo(hx + side * r * 0.86, sy + px * 0.03, hx + side * r * 0.56, sy);
              ctx.lineTo(hx + side * (jaw + r * 0.06), cy + r * 0.8);
              ctx.quadraticCurveTo(hx + side * r * 0.9, cy + r * 0.12, hx + side * r * 0.92, cy - r * 0.2);
              ctx.closePath();
            }, silhouette ? inkColor : hair.dark);
          }
        }
      } else if (look.hairStyle === 2) {
        shape(() => {
          ctx.ellipse(hx, cy - r * 1.0, r * 0.52 * hairVol, r * 0.42, 0, 0, Math.PI * 2);
        }, silhouette ? inkColor : hair.dark);
      }
    }
    shape(headPath, skinTone);

    // Seen from behind, a head is hair and a nape: the skull is covered, there
    // is no face to read, and the back of a person is a shape of its own. This
    // is the cue that the figure has turned, and it is drawn from the same hair
    // the front uses.
    if (back && !silhouette) {
      ctx.fillStyle = hair.base;
      ctx.beginPath();
      ctx.ellipse(
        hx - f.turn * r * 0.05, cy + r * 0.02,
        r * 1.02 * hairVol, r * 1.12 * hairVol, 0, 0, Math.PI * 2,
      );
      ctx.fill();
      // The parting, and the shadow the neck makes on the nape.
      ctx.globalAlpha = 0.26;
      ctx.fillStyle = hair.dark;
      ctx.fillRect(
        Math.round(hx), Math.round(cy - r * 0.86),
        1, Math.max(2, Math.round(r * 0.72)),
      );
      ctx.fillRect(
        Math.round(hx - r * 0.56), Math.round(cy + r * 0.72),
        Math.max(2, Math.round(r * 1.12)), Math.max(1, Math.round(r * 0.16)),
      );
      // The crown catches the light in a soft vertical band, off centre.
      ctx.globalAlpha = 0.2;
      ctx.fillStyle = hair.light;
      ctx.beginPath();
      ctx.ellipse(hx - r * 0.34, cy - r * 0.3, r * 0.28, r * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // A three-quarter back view is not the back: the near cheek and the edge of
    // the jaw show past the hair. Without it directions 5, 6 and 7 are the same
    // sprite, and the figure never visibly turns. Kept soft: a hard dot here
    // reads as an eye on the back of the head.
    if (back && !silhouette && f.turn !== 0) {
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = skin.mid;
      ctx.beginPath();
      ctx.ellipse(
        hx + f.turn * r * 0.95, cy + r * 0.22,
        r * 0.15, r * 0.28, f.turn * 0.22, 0, Math.PI * 2,
      );
      ctx.fill();
      // The line of the jaw where the face goes round the corner.
      ctx.globalAlpha = 0.18;
      ctx.strokeStyle = '#2a1d16';
      ctx.lineWidth = Math.max(1, Math.round(lineW * 0.6));
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hx + f.turn * r * 0.96, cy - r * 0.1);
      ctx.quadraticCurveTo(
        hx + f.turn * r * 1.0, cy + r * 0.6,
        hx + f.turn * r * 0.72, cy + r * 0.86,
      );
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Ears: small masses at the sides of the skull, drawn before the front hair
    // so its edge covers their tops. Never on the back of a head — two skin
    // dots on a dark skull read as a pair of eyes — and never under a long
    // fall of hair, which covers them anyway.
    if (!back && look.hairStyle !== 1) {
      if (profile) {
        shape(() => {
          ctx.ellipse(hx - r * 0.3, cy + r * 0.06, r * 0.12, r * 0.17, -0.12, 0, Math.PI * 2);
        }, silhouette ? inkColor : skin.mid);
        if (!silhouette && r >= 9) {
          ctx.globalAlpha = 0.3;
          ctx.strokeStyle = '#2a1d16';
          ctx.lineWidth = Math.max(1, r * 0.04);
          ctx.beginPath();
          ctx.arc(hx - r * 0.31, cy + r * 0.06, r * 0.07, -1.2, 1.2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      } else {
        for (const side of [-1, 1] as const) {
          shape(() => {
            ctx.ellipse(hx + side * r * 0.88, cy + r * 0.04, r * 0.11, r * 0.16, side * 0.08, 0, Math.PI * 2);
          }, silhouette ? inkColor : skin.mid);
        }
      }
    }

    if (g.head === 'hood') {
      shape(() => {
        ctx.moveTo(hx - r * 1.22, cy + r * 0.35);
        ctx.bezierCurveTo(
          hx - r * 1.25, cy - r * 1.25,
          hx + r * 1.25, cy - r * 1.25,
          hx + r * 1.22, cy + r * 0.35,
        );
        ctx.lineTo(hx + r * 1.0, cy + r * 0.95);
        ctx.lineTo(hx, cy + r * 0.72);
        ctx.lineTo(hx - r * 1.0, cy + r * 0.95);
        ctx.closePath();
      }, silhouette ? inkColor : clothFill(g.cloak, r * 1.2));
    } else if (g.head === 'cap' || g.head === 'brim' || g.head === 'cone') {
      const hh = hatHeight(g.head, r);
      shape(() => {
        if (g.head === 'cone') {
          ctx.moveTo(hx - r * 1.15, cy - r * 0.42);
          ctx.lineTo(hx + r * 1.15, cy - r * 0.42);
          ctx.lineTo(hx, cy - r - hh);
        } else {
          ctx.ellipse(hx, cy - r * 0.34, r * 1.06, r * 0.9, 0, Math.PI, Math.PI * 2);
        }
        ctx.closePath();
      }, silhouette ? inkColor : clothFill(g.cloak, r));
      if (g.head === 'brim') {
        shape(() => {
          ctx.ellipse(hx, cy - r * 0.38, r * 1.7, r * 0.36, 0, 0, Math.PI * 2);
        }, silhouette ? inkColor : clothFill(g.cloak, r * 1.7));
      }
    } else {
      // Hair that follows the skull and stops at its own hairline. The line sits
      // above the brows at the person's own height: the goggle band of the first
      // version was this edge dropped onto the eyebrows.
      const lineY = cy - r * (0.42 + lineV * 0.14);
      if (profile) {
        // From the side the hair fills the crown and the back of the skull and
        // stops at the forehead: the face is left bare, which is half of what
        // makes the head read as turned.
        shape(() => {
          ctx.moveTo(hx + r * 0.62, cy - r * 0.8);
          ctx.bezierCurveTo(
            hx - r * 0.1, cy - r * 1.14 * hairVol,
            hx - r * 0.92, cy - r * 0.74,
            hx - r * 1.0 * hairVol, cy - r * 0.02,
          );
          ctx.bezierCurveTo(
            hx - r * 1.12 * hairVol, cy + r * 0.46,
            hx - r * 1.0, cy + r * 0.84,
            hx - r * 0.68, cy + r * 0.98,
          );
          ctx.quadraticCurveTo(hx - r * 0.66, cy + r * 0.16, hx - r * 0.46, cy - r * 0.32);
          ctx.quadraticCurveTo(hx - r * 0.08, cy - r * 0.62, hx + r * 0.62, cy - r * 0.8);
          ctx.closePath();
        }, silhouette ? inkColor : hair.base);
      } else {
        shape(() => {
          ctx.moveTo(hx - r * 0.98 * hairVol, cy - r * 0.12);
          ctx.quadraticCurveTo(hx - r * 1.07 * hairVol, cy - r * 1.18 * hairVol, hx + f.turn * r * 0.06, cy - r * 1.16 * hairVol);
          ctx.quadraticCurveTo(hx + r * 1.07 * hairVol, cy - r * 1.14 * hairVol, hx + r * 0.98 * hairVol, cy - r * 0.12);
          ctx.quadraticCurveTo(hx + r * 0.9, cy - r * 0.05, hx + r * 0.68, lineY);
          ctx.quadraticCurveTo(hx + f.turn * r * 0.08, lineY - r * 0.16, hx - r * 0.68, lineY + r * 0.02);
          ctx.quadraticCurveTo(hx - r * 0.9, cy - r * 0.05, hx - r * 0.98 * hairVol, cy - r * 0.12);
          ctx.closePath();
        }, silhouette ? inkColor : hair.base);
        if (!silhouette) {
          // Two strands and a parting: enough to read hair and not a cap.
          ctx.globalAlpha = 0.45;
          ctx.strokeStyle = hair.ink;
          ctx.lineWidth = Math.max(1, lineW * 0.7);
          ctx.lineCap = 'round';
          for (const k of [-0.4, 0.14]) {
            ctx.beginPath();
            ctx.moveTo(hx + r * k, cy - r * 1.02 * hairVol);
            ctx.quadraticCurveTo(
              hx + r * (k + 0.18), cy - r * 0.68,
              hx + r * (k + 0.1), lineY - r * 0.06,
            );
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }
      }
    }

    if (silhouette) return;

    // ---- details --------------------------------------------------------
    const detail = (color: string, alpha: number, width: number, path: () => void): void => {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      path();
      ctx.stroke();
      ctx.globalAlpha = 1;
    };

    // The crease between the torso and the far arm, and between the legs: the
    // only interior lines a figure needs.
    detail('rgba(24,14,10,0.28)', 1, Math.max(1, lineW * 0.9), () => {
      ctx.moveTo(-f.shoulderHalf * 0.72, f.shoulderY + bob + px * 0.07);
      ctx.quadraticCurveTo(-f.waistHalf * 0.9, f.chestY, -f.waistHalf * 0.86, f.waistY);
    });
    detail('rgba(24,14,10,0.2)', 1, Math.max(1, lineW * 0.8), () => {
      ctx.moveTo(sway * 0.3, hemYF - px * 0.004);
      ctx.lineTo(swing * px * 0.003, f.kneeY + px * 0.012);
    });

    if (back && !clothed) {
      // The back is drawn like a back: the spine, the two shoulder blades and
      // the hollow above the wrap — never the front mirrored.
      detail('rgba(24,14,10,0.16)', 1, Math.max(1, lineW * 0.8), () => {
        ctx.moveTo(hx * 0.3, f.shoulderY + bob + px * 0.02);
        ctx.lineTo(0, f.waistY - px * 0.004);
      });
      ctx.globalAlpha = 0.09;
      ctx.fillStyle = '#2a1d16';
      for (const s of [-1, 1] as const) {
        ctx.beginPath();
        ctx.ellipse(s * f.chestHalf * 0.42, f.shoulderY + bob + px * 0.055, f.chestHalf * 0.3, px * 0.018, s * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    if (clothed) {
      if (!back) {
        // A collar: the skin at the throat, so the head sits on a body.
        ctx.fillStyle = skin.dark;
        ctx.beginPath();
        ctx.moveTo(-f.chestHalf * 0.3, f.shoulderY + bob);
        ctx.lineTo(0, f.shoulderY + bob + px * 0.045);
        ctx.lineTo(f.chestHalf * 0.3, f.shoulderY + bob);
        ctx.closePath();
        ctx.fill();
      } else {
        // The back of a tunic: a seam down the spine.
        ctx.globalAlpha = 0.3;
        ctx.fillStyle = g.cloth.dark;
        const seamX = Math.round(hx * 0.2);
        ctx.fillRect(seamX, Math.round(f.shoulderY + bob + px * 0.02), 1, Math.max(2, Math.round(f.waistY - f.shoulderY)));
        ctx.globalAlpha = 1;
      }
    } else if (!back) {
      // A bare torso is read from one shade under the chest and the line of the
      // abdomen — never from discs pasted on the skin.
      ctx.globalAlpha = 0.07;
      ctx.fillStyle = '#2a1d16';
      ctx.beginPath();
      ctx.ellipse(0, f.chestY + px * 0.03, f.chestHalf * 0.6, px * 0.022, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      detail('rgba(24,14,10,0.12)', 1, Math.max(1, lineW * 0.8), () => {
        ctx.moveTo(0, f.chestY + px * 0.055);
        ctx.lineTo(-hx * 0.2, f.waistY - px * 0.012);
      });
    }

    // Folds in the cloth, converging on the knot: a few, curved, never a pattern.
    for (const k of [-0.58, -0.14, 0.46]) {
      detail(g.cloth.ink, 0.28, Math.max(1, lineW * 0.8), () => {
        const bx = k * (beltHalf * 0.92);
        const ex = k * hemHalf + (hemHalf - beltHalf) * 0.1;
        ctx.moveTo(bx, beltYF + px * 0.008);
        ctx.quadraticCurveTo(ex * 0.9, (beltYF + hemYF) * 0.5 + px * 0.008, ex + sway * 0.6, hemYF + (hemYN - hemYF) * Math.max(0, k));
      });
    }
    // The hem: a darker edge, so the cloth has thickness.
    detail('rgba(24,14,10,0.32)', 1, Math.max(1, lineW), () => {
      ctx.moveTo(-hemHalf * 0.96 + sway, hemYF);
      ctx.quadraticCurveTo(sway * 0.4, (hemYF + hemYN) * 0.5 + px * 0.014, hemHalf * 0.95 + sway, hemYN);
    });
    if (g.cut === 'wrap') {
      // The edge where the flap overlaps the rest of the wrap.
      detail('rgba(24,14,10,0.26)', 1, Math.max(1, lineW * 0.9), () => {
        ctx.moveTo(beltHalf * 0.9, beltYN + px * 0.004);
        ctx.quadraticCurveTo(hemHalf * 0.5, (beltYN + hemYN) * 0.55, hemHalf * 0.14 + sway * 0.5, hemYN - px * 0.004);
      });
    }
    // The belt cord, and on the wrap the knot on the near hip with its two ends.
    limb(
      [
        [-beltHalf, beltYF + px * 0.005, Math.max(1, px * 0.007)],
        [0, (beltYF + beltYN) * 0.5 + px * 0.004, Math.max(1, px * 0.007)],
        [beltHalf, beltYN + px * 0.005, Math.max(1, px * 0.007)],
      ],
      g.trim,
    );
    if (g.cut === 'wrap') {
      const knotX = beltHalf * 0.97;
      const knotY = beltYN + px * 0.004;
      shape(() => {
        ctx.moveTo(knotX - px * 0.006, knotY + px * 0.006);
        ctx.lineTo(knotX - px * 0.01 + sway * 0.5, knotY + px * 0.05);
        ctx.lineTo(knotX + px * 0.002 + sway * 0.5, knotY + px * 0.05);
        ctx.closePath();
      }, g.cloth.mid);
      shape(() => {
        ctx.moveTo(knotX + px * 0.002, knotY + px * 0.006);
        ctx.lineTo(knotX + px * 0.014 + sway * 0.4, knotY + px * 0.042);
        ctx.lineTo(knotX + px * 0.022 + sway * 0.4, knotY + px * 0.036);
        ctx.closePath();
      }, g.cloth.dark);
      shape(() => {
        ctx.ellipse(knotX, knotY, px * 0.015, px * 0.011, 0.4, 0, Math.PI * 2);
      }, g.cloth.dark);
      detail('rgba(24,14,10,0.35)', 0.8, Math.max(1, lineW * 0.6), () => {
        ctx.arc(knotX + px * 0.012, knotY - px * 0.006, px * 0.009, 0.4, Math.PI * 1.4);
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

    // ---- the face ---------------------------------------------------------
    if (!back) {
      // The features sit on the face plane the skull and the hairline left
      // bare, and they move toward the turn on the diagonals. The darkest
      // values of the body are reserved for the eyes and the brows: they are
      // the last thing a face can lose when the sprite drops to the 36 px floor.
      const fx = hx + f.turn * r * 0.16;
      const eyeY = cy + r * 0.1;
      // How far apart the eyes sit. At the map's own size the head is about ten
      // pixels wide, and two marks closer than this fused into one: the faces
      // read as cyclopes. The separation is a whole number there, so the pair
      // lands on two distinct pixels instead of one spread across them.
      const eyeDX = r >= 9 ? Math.min(r * 0.52, Math.max(1.9, r * 0.44)) : Math.max(2, Math.round(r * 0.5));
      const big = r >= 9;
      const drawBrow = (ex: number, narrow = 1): void => {
        // A brow is a detail of a large face. At ten pixels of skull it sat in
        // the shadow of the hairline, one pixel above its own eye, and the pair
        // of them painted a single dark band across the face — the cyclops was
        // two brows and two eyes merging. Below the large size the eye alone
        // says where the face is looking.
        if (!big) return;
        const bw = r * 0.34 * narrow;
        const by = eyeY - r * (0.42 + browV * 0.1);
        ctx.strokeStyle = hair.ink;
        ctx.globalAlpha = 0.8;
        ctx.lineWidth = Math.max(1, r * 0.055);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ex - bw * 0.5, by + r * 0.03);
        ctx.quadraticCurveTo(ex, by - r * 0.03, ex + bw * 0.5, by + r * 0.01);
        ctx.stroke();
        ctx.globalAlpha = 1;
      };
      const drawEye = (ex: number, narrow = 1): void => {
        if (big) {
          const ew = Math.max(3, r * 0.34 * narrow);
          const eh = Math.max(1.4, r * 0.17);
          // Sclera, an iris, a pupil, one catchlight, and the upper lid that
          // closes over all of it: an eye, not a dark dash on the face.
          const irisX = ex + f.turn * r * 0.02;
          const irisY = eyeY + eh * 0.03;
          ctx.fillStyle = 'rgba(247,239,228,0.8)';
          ctx.beginPath();
          ctx.ellipse(ex, eyeY, ew * 0.52, eh * 0.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#1e130d';
          ctx.beginPath();
          ctx.arc(irisX, irisY, r * 0.115, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#0c0604';
          ctx.beginPath();
          ctx.arc(irisX, irisY, r * 0.055, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,248,236,0.95)';
          ctx.fillRect(irisX - r * 0.01, irisY - r * 0.07, Math.max(1, r * 0.038), Math.max(1, r * 0.038));
          ctx.strokeStyle = '#150d09';
          ctx.globalAlpha = 0.8;
          ctx.lineWidth = Math.max(1, r * 0.045);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(ex - ew * 0.55, eyeY - eh * 0.1);
          ctx.quadraticCurveTo(ex, eyeY - eh * 0.75, ex + ew * 0.55, eyeY - eh * 0.12);
          ctx.stroke();
          ctx.globalAlpha = 1;
        } else {
          // Small: one pixel of the darkest value the body gets, per eye. A
          // two-pixel mark — what was drawn before — covered the half-pixel of
          // face between the two and the head went back to being a cyclops as
          // soon as the sprite was scaled to the floor.
          ctx.fillStyle = '#150d09';
          ctx.fillRect(Math.round(ex), Math.round(eyeY), 1, 1);
          if (narrow < 0.7) {
            // The far eye of a turned head keeps a hint of its own width, so it
            // is a foreshortened eye and not a speck.
            ctx.fillStyle = 'rgba(21,13,9,0.55)';
            ctx.fillRect(Math.round(ex) + 1, Math.round(eyeY), 1, 1);
          }
        }
      };
      if (profile) {
        // One eye, against the nose root — never in the middle of the cheek.
        drawBrow(hx + r * 0.46, 0.85);
        drawEye(hx + r * 0.46, 0.9);
        // The forehead, the nose and the lips are the *outline* of a profile;
        // they need the soft contour pass or they vanish into the background.
        if (!silhouette) {
          const tipX = hx + r * (1.0 + noseV * 0.16);
          const tipY = cy + r * (0.05 + noseV * 0.06);
          const lipOut = hx + r * (0.58 + lipV * 0.12);
          ctx.save();
          ctx.beginPath();
          ctx.rect(hx + r * 0.28, cy - r * 1.6, r * 1.4, r * 3.2);
          ctx.clip();
          ctx.globalAlpha = 0.38;
          ctx.strokeStyle = '#241811';
          ctx.lineWidth = Math.max(1, r * 0.06);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(hx + r * 0.74, cy - r * 0.32);
          ctx.quadraticCurveTo(hx + r * 0.8, cy - r * 0.14, hx + r * 0.77, cy - r * 0.04);
          ctx.quadraticCurveTo(tipX - r * 0.06, tipY - r * 0.03, tipX, tipY);
          ctx.quadraticCurveTo(tipX - r * 0.28, tipY + r * 0.1, hx + r * 0.66, cy + r * 0.42);
          ctx.quadraticCurveTo(lipOut - r * 0.02, cy + r * 0.47, lipOut - r * 0.04, cy + r * 0.52);
          ctx.quadraticCurveTo(hx + r * 0.66, cy + r * 0.6, hx + r * 0.68, cy + r * (0.62 + chinV * 0.1));
          ctx.stroke();
          ctx.restore();
          ctx.globalAlpha = 1;
        }
        // The nostril, under the tip the outline already gives the nose.
        ctx.globalAlpha = 0.4;
        ctx.fillStyle = '#2a1d16';
        ctx.beginPath();
        ctx.ellipse(hx + r * (0.86 + noseV * 0.12), cy + r * (0.14 + noseV * 0.05), r * 0.075, r * 0.055, -0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        // The cheek and the hollow under the jaw.
        ctx.globalAlpha = 0.14;
        ctx.beginPath();
        ctx.ellipse(hx + r * 0.2, cy + r * 0.42, r * 0.4, r * 0.26, 0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        // The mouth, short, on the face plane.
        const my = cy + r * (0.5 + (1 - chinV) * 0.04);
        ctx.globalAlpha = 0.6;
        ctx.strokeStyle = lipC;
        ctx.lineWidth = Math.max(1, r * (0.05 + lipV * 0.04));
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(hx + r * 0.52, my);
        ctx.quadraticCurveTo(hx + r * 0.62, my + r * 0.03, hx + r * 0.7, my - r * 0.01);
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else {
        // A three-quarter view is a face turned, not shifted: the far eye is
        // foreshortened and pulls toward the edge, every feature leans with it.
        //
        // A face looking straight at the camera has no far side, and `turn` is
        // zero for it: both eyes used to be computed as `fx + 0`, i.e. one eye
        // drawn twice on the same pixel — the cyclops. The pair is symmetric
        // when nothing turns and foreshortened when it does.
        const farEx = f.turn === 0 ? fx - eyeDX : fx - f.turn * eyeDX * 0.78;
        const nearEx = f.turn === 0 ? fx + eyeDX : fx + f.turn * eyeDX;
        drawBrow(farEx, f.turn === 0 ? 1 : 0.7);
        drawEye(farEx, f.turn === 0 ? 1 : 0.62);
        drawBrow(nearEx, 1);
        drawEye(nearEx, 1);
        // The nose: a bridge in shade, a widening tip, two nostrils.
        const noseTipX = fx + f.turn * r * 0.12;
        const noseTipY = cy + r * (0.44 + noseV * 0.06);
        ctx.globalAlpha = 0.17;
        ctx.strokeStyle = '#2a1d16';
        ctx.lineWidth = Math.max(1, r * 0.05);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(fx + f.turn * r * 0.03, eyeY + r * 0.1);
        ctx.quadraticCurveTo(fx + f.turn * r * 0.08, (eyeY + noseTipY) * 0.5, noseTipX, noseTipY);
        ctx.stroke();
        ctx.globalAlpha = 0.3;
        ctx.fillStyle = '#2a1d16';
        ctx.beginPath();
        ctx.ellipse(noseTipX, noseTipY, r * (0.11 + noseV * 0.05), r * 0.075, 0, 0, Math.PI * 2);
        ctx.fill();
        if (big) {
          ctx.globalAlpha = 0.3;
          for (const s of [-1, 1] as const) {
            ctx.beginPath();
            ctx.ellipse(noseTipX + s * r * (0.08 + noseV * 0.03), noseTipY + r * 0.05, r * 0.034, r * 0.026, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 0.13;
          ctx.beginPath();
          ctx.ellipse(noseTipX, noseTipY + r * 0.12, r * 0.09, r * 0.035, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        // The mouth: short, curved at the corners, above the chin.
        const my = cy + r * (0.64 + (1 - chinV) * 0.06);
        const mw = r * (0.3 + lipV * 0.1);
        ctx.strokeStyle = lipC;
        ctx.globalAlpha = 0.8;
        ctx.lineWidth = Math.max(1, r * (0.05 + lipV * 0.04) * (f.female ? 1.25 : 1));
        ctx.lineCap = 'round';
        ctx.beginPath();
        const mcx = fx + f.turn * r * 0.03;
        ctx.moveTo(mcx - mw * (f.turn > 0 ? 0.62 : 1), my);
        ctx.quadraticCurveTo(mcx, my + r * 0.05, mcx + mw * (f.turn > 0 ? 1 : 0.62), my - r * 0.01);
        ctx.stroke();
        if (big) {
          // The lower lip catches the skin's own light under the line.
          ctx.globalAlpha = 0.3;
          ctx.fillStyle = skin.light;
          ctx.beginPath();
          ctx.ellipse(mcx, my + r * 0.1, mw * 0.45, r * 0.045, 0, 0, Math.PI * 2);
          ctx.fill();
          // The cheekbones give the face its planes.
          ctx.globalAlpha = 0.07;
          ctx.fillStyle = '#2a1d16';
          for (const s of [-1, 1] as const) {
            ctx.beginPath();
            ctx.ellipse(fx + s * r * 0.42, cy + r * 0.34, r * 0.2, r * 0.09, s * 0.3, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.globalAlpha = 1;
      }
      if (!profile && f.turn !== 0) {
        // The far temple on a three-quarter head is hair, not face: that side
        // of the skull is turned away, and the hair is what shows on it.
        //
        // It stops at the ear. It used to run down to `cy + 0.52 r`, below the
        // jawline, in the tone of the hair — which on any head, and above all on
        // a woman's, is a *beard*: a hair-coloured mass down the lower face.
        // That is the defect a player reported (2026-11-13). Hair belongs to the
        // skull; the jaw belongs to the skin, and to the beard rule below.
        shape(() => {
          const side = -f.turn;
          ctx.moveTo(hx + side * r * 0.3, cy - r * 0.96);
          ctx.quadraticCurveTo(
            hx + side * r * 1.02, cy - r * 0.5,
            hx + side * r * 0.86, cy + r * 0.06,
          );
          ctx.quadraticCurveTo(
            hx + side * r * 0.58, cy - r * 0.16,
            hx + side * r * 0.3, cy - r * 0.96,
          );
          ctx.closePath();
        }, silhouette ? inkColor : hair.base);
      }

      // ---- facial hair ----------------------------------------------------
      // A beard is a grown man's, and only his: `facialHairOf` answers 0 for
      // every woman and every boy, so nothing is drawn there whatever the light
      // or the tone. Everything about the shape comes from the body — the
      // growth from age and identity, the colour from the hair, the chin from
      // the same measurement the skull uses — and it is clipped to the head, so
      // it can never spill onto the neck or past the jaw.
      const beard = silhouette ? 0 : facialHairOf(look);
      if (beard > 0.02) {
        const fill = beard > 0.66 ? hair.base : hair.dark;
        const a = 0.24 + 0.44 * beard;
        ctx.save();
        ctx.beginPath();
        headPath();
        ctx.clip();
        ctx.fillStyle = fill;
        ctx.globalAlpha = a;
        if (profile) {
          // From the side: along the underside of the jaw, from the ear to the
          // point of the chin, plus a moustache on the face plane.
          ctx.beginPath();
          ctx.ellipse(hx + r * 0.42, cy + r * 0.68, r * 0.52, r * 0.26, 0.14, 0, Math.PI * 2);
          ctx.fill();
          if (beard > 0.5) {
            ctx.beginPath();
            ctx.ellipse(hx + r * 0.62, cy + r * 0.5, r * 0.2, r * 0.1, 0.45, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          // Front and three-quarter: the jaw and the chin are one mass, the
          // moustache sits under the nose, and a full beard climbs the cheeks.
          ctx.beginPath();
          ctx.ellipse(fx + f.turn * r * 0.02, cy + r * (0.82 + chinV * 0.04), r * 0.54, r * 0.3, 0, 0, Math.PI * 2);
          ctx.fill();
          if (beard > 0.45) {
            ctx.beginPath();
            ctx.ellipse(fx + f.turn * r * 0.03, cy + r * 0.56, r * 0.3, r * 0.08, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          if (beard > 0.72) {
            ctx.globalAlpha = a * 0.9;
            for (const s of [-1, 1] as const) {
              ctx.beginPath();
              ctx.ellipse(fx + s * r * 0.7, cy + r * 0.32, r * 0.1, r * 0.3, s * 0.1, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
        // A few strands, only where a strand is a pixel wide: at the map's own
        // 36 px a beard is a tint under the mouth, not a texture.
        if (big) {
          ctx.globalAlpha = a * 0.85;
          ctx.strokeStyle = hair.ink;
          ctx.lineWidth = Math.max(1, r * 0.03);
          ctx.lineCap = 'round';
          for (const k of [-0.34, -0.1, 0.16, 0.4] as const) {
            ctx.beginPath();
            ctx.moveTo(fx + r * k, cy + r * 0.66);
            ctx.lineTo(fx + r * (k * 0.9), cy + r * 0.92);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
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
 * How much a standing body's shadow lengthens per unit of shadow length. A
 * person is a thin object: their shade is a long streak at sunrise and a patch
 * under the feet at noon, never a second figure lying beside them.
 */
export const BODY_SHADOW_STRETCH = 1.1;

/**
 * The ground shadow of a standing body: the shape its plan view would draw on
 * the grass — hips, back, shoulders and head — laid along the light.
 *
 * The frame is the body's own frame and the feet stay at its bottom centre, so
 * the sprite's anchor is the point on the ground the body stands on. It is drawn
 * white and tinted by the map, because a shadow is a light, not a colour.
 */
export function paintBodyFootprint(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  look: BodyLook,
  scale = 1,
): void {
  const px = Math.max(18, Math.round(look.heightM * BODY_PX_PER_M * scale));
  const cx = w / 2;
  const floor = h - 4;
  const shoulder = px * 0.21;
  ctx.save();
  ctx.filter = 'blur(1.4px)';
  ctx.fillStyle = '#ffffff';
  // Feet and hips at the ground point.
  ctx.beginPath();
  ctx.ellipse(cx, floor - px * 0.02, shoulder * 0.62, shoulder * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();
  // The back and the shoulders, tapered towards the waist.
  ctx.beginPath();
  ctx.moveTo(cx - shoulder * 0.5, floor - px * 0.02);
  ctx.lineTo(cx - shoulder, floor - px * 0.34);
  ctx.quadraticCurveTo(cx, floor - px * 0.46, cx + shoulder, floor - px * 0.34);
  ctx.lineTo(cx + shoulder * 0.5, floor - px * 0.02);
  ctx.closePath();
  ctx.fill();
  // Shoulders, then the head: what makes the shade read as a person.
  ctx.beginPath();
  ctx.ellipse(cx, floor - px * 0.42, shoulder * 1.06, shoulder * 0.44, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx, floor - px * 0.58, px * 0.085, px * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.filter = 'none';
  ctx.restore();
}

/**
 * The one shadow transform of a standing silhouette.
 *
 * The sprite's standing axis is turned to the ground direction of the light
 * (`angle`), flattened onto the grass and stretched as the source drops
 * (`length`), and thinned as it lengthens so a dusk shade lies thin on the
 * meadow. Bodies, animals and anything else that stands on the ground read it
 * here: one light, one formula, and the shade of a hare and the shade of a
 * person are the same physics with their own silhouettes.
 *
 * `texels` is the sprite's texels per world pixel (1/scale), because the shadow
 * is painted at the same texel density as the figure it belongs to.
 */
export interface GroundShadow {
  rotation: number;
  sx: number;
  sy: number;
  alpha: number;
  dx: number;
  dy: number;
}

export function standingShadow(
  g: { angle: number; length: number; strength: number },
  texels: number,
  heightM: number,
): GroundShadow {
  const stretch = 1 + Math.max(0, g.length - 0.5) * BODY_SHADOW_STRETCH;
  const thin = 1 / (1 + Math.max(0, stretch - 1) * 0.2);
  return {
    rotation: g.angle + Math.PI / 2,
    sx: texels,
    sy: 0.3 * stretch * texels,
    alpha: bodyShadowScale(heightM, g.length, g.strength).alpha * thin,
    dx: 0,
    dy: 0,
  };
}

/**
 * The ground shadow of a body: its own shape thrown along the light. `length` is
 * the ephemeris' shadow length (1/tan altitude), so the shape stretches away
 * from the feet as the sun drops and shrinks at noon.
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
