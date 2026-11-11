import { HUMAN_HEIGHT_PX } from './iso';

/**
 * A human being, drawn as a 2D isometric sprite.
 *
 * The figure is not a placeholder: it has the proportions of a person — a head
 * a seventh of the body, shoulders a quarter of the height, legs half — and
 * every individual differs by the four things biology gives a body: height,
 * build, skin and hair. The walk is a two-frame gait with a stride and a bob;
 * a wound shows as a bent spine and a short step; sleep and death lay the body
 * down.
 *
 * The sprites are painted here, in the browser, from the body's own numbers.
 * Nothing is authored per character, no name is drawn, and the same body always
 * paints the same figure — the look is a function of the state. A body at t=0
 * has empty hands: it wears nothing, and what is drawn is skin, hair and the
 * silhouette of a person.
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
const SKIN_SHADE = ['#c99a78', '#ac7048', '#7f4f33', '#4a2c1f'];
/** Hair: four tones, and the grey that age brings. */
const HAIR = ['#241811', '#4a3020', '#8a6134', '#cfc4b0'];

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

/**
 * The direction a body faces, as the isometric projection shows it.
 *
 * The simulation's facing is an angle on the ground plane (east = +x). On
 * screen the ground is a 2:1 projection with north up, so four quadrants of
 * facing read as right/left/away/near, and the eight quantised facings map to
 * eight sprite directions: mirroring the profile for the west half is what
 * makes eight out of six drawn poses, and it is honest about what the eye can
 * actually tell at 72 px.
 */
export function screenDir(facing: number): number {
  // facing 0 = east (+x), 2 = south (+y, toward the camera), 4 = west, 6 = north.
  const f = ((Math.round(facing) % 8) + 8) % 8;
  return f;
}

export function poseFor(look: BodyLook, facing: number, moving: boolean, minutes: number): BodyPose {
  if (!look.alive) return { dir: screenDir(facing), frame: 0, lying: true, dead: true };
  const lying = look.action === 'sleep';
  const frame = moving ? ((Math.floor(minutes * 6) % 2) as 0 | 1) : 0;
  return { dir: screenDir(facing), frame, lying, dead: false };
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
  // A body on the ground is wider than tall, and the frame is centred on the
  // body: the selection ring stands under the sleeper's belly, not beside it.
  if (lying) return { w: Math.round(px * 0.78) + 8, h: Math.max(16, Math.round(px * 0.36)) + 6 };
  return { w: Math.round(px * 0.62) + 10, h: px + Math.max(4, Math.round(px * 0.06)) };
}

/** Cache key of a painted body: the body's look and its pose. */
export function bodyKey(look: BodyLook, pose: BodyPose): string {
  return [
    look.id, look.sex, look.skin, look.hair, look.hairStyle, Math.round(look.build * 20),
    Math.round(look.heightM * 100), Math.round(look.injury * 10), look.alive ? 1 : 0,
    pose.dir, pose.frame, pose.lying ? 1 : 0,
  ].join('|');
}

interface Palette {
  skin: string;
  skinShade: string;
  hair: string;
}

function paletteOf(look: BodyLook): Palette {
  return {
    skin: SKIN[look.skin % SKIN.length],
    skinShade: SKIN_SHADE[look.skin % SKIN_SHADE.length],
    hair: HAIR[look.hair % HAIR.length],
  };
}

/**
 * Paint one body into `ctx`, feet at the bottom centre.
 *
 * Coordinates are derived from the figure's height in texture pixels, so a
 * child is not a scaled adult — a child has a large head and short limbs, and
 * that is what makes it read as a child at follow zoom.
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
  const pal = paletteOf(look);
  const ink = silhouette ? '#0b1a26' : null;
  const skin = ink ?? pal.skin;
  const shade = ink ?? pal.skinShade;
  const hair = ink ?? pal.hair;
  ctx.clearRect(0, 0, w, h);

  const px = Math.max(18, Math.round(look.heightM * BODY_PX_PER_M * scale));
  const cx = w / 2;
  const floor = h - Math.max(1, px * 0.035);
  const child = look.heightM < 1.32;
  // A child is all head and no shin: the head is a sixth of the height instead
  // of a seventh, and the legs stop above the adult's.
  const headH = px * (child ? 0.16 : 0.13);
  const headR = headH / 2;
  const headCy = floor - px + headR;
  const shoulderY = floor - px + headH * 1.22;
  const hipY = floor - px * (child ? 0.42 : 0.47);
  const kneeY = hipY + (floor - hipY) * 0.52;
  const ankleY = floor - px * 0.03;
  const build = 0.84 + (look.build - 1) * 0.9;
  // Shoulders wider than the waist and the hips a little wider than the waist:
  // the silhouette of a person, not a post. A female body has slightly narrower
  // shoulders and wider hips, which is anatomy, not a costume.
  const shoulderW = px * (look.sex === 'female' ? 0.2 : 0.222) * build;
  const waistW = px * 0.134 * build;
  const hipW = px * (look.sex === 'female' ? 0.176 : 0.162) * build;
  const legW = px * 0.072 * build;
  const armW = px * 0.05 * build;
  const lineW = Math.max(1, px * 0.017);
  const dir = pose.dir;
  const mirror = dir === 3 || dir === 4 || dir === 5;
  const back = dir === 6 || dir === 7;
  const profile = mirror || dir === 0 || dir === 4;

  ctx.save();
  ctx.translate(cx, 0);
  if (mirror) ctx.scale(-1, 1);

  if (pose.lying) {
    drawLying(ctx, px, floor, skin, shade, hair, silhouette);
    ctx.restore();
    return;
  }

  // A limb is a thick line with round ends: two strokes, the dark one a little
  // wider, so the figure keeps an outline against grass, sand and snow — the
  // readability rule of the art direction, not decoration.
  const limb = (x0: number, y0: number, x1: number, y1: number, wd: number, color: string): void => {
    ctx.lineCap = 'round';
    if (!silhouette) {
      ctx.strokeStyle = 'rgba(26,16,10,0.55)';
      ctx.lineWidth = wd + lineW * 1.5;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = wd;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  };

  const stride = pose.frame === 0 ? 1 : -1;
  const limp = look.injury > 0.25;
  const hunch = Math.min(0.8, look.injury);
  // The stride exists on screen only along the axis the eye can see: in profile
  // it is horizontal, from the front it closes the legs and lifts the body.
  const reach = px * (profile ? 0.05 : 0.018);
  const bob = profile ? 0 : px * 0.006;
  const top = pose.frame === 0 ? 0 : bob;

  // --- back leg ------------------------------------------------------------
  const backLegX = -hipW * 0.4 - (profile ? reach * stride : 0);
  limb(backLegX, hipY + top, backLegX - reach * 0.15 * stride, kneeY + top, legW * 0.92, shade);
  limb(backLegX - reach * 0.15 * stride, kneeY + top, backLegX + reach * 0.1 * stride, ankleY + top, legW * 0.8, shade);
  foot(ctx, backLegX + reach * 0.1 * stride, ankleY + top, px, shade, profile, silhouette, lineW);

  // --- back arm ------------------------------------------------------------
  const backArmX = -(shoulderW * 0.5 + armW * 0.15);
  const handY = hipY + px * 0.03 + top;
  limb(backArmX, shoulderY + px * 0.03 + top, backArmX - reach * 0.35 * stride, handY, armW * 0.9, shade);

  // --- torso ---------------------------------------------------------------
  const torsoTop = shoulderY + px * 0.012 + top;
  ctx.beginPath();
  ctx.moveTo(-shoulderW * 0.5 + hunch * px * 0.02, torsoTop);
  ctx.quadraticCurveTo(0, torsoTop - px * 0.015, shoulderW * 0.5 + hunch * px * 0.02, torsoTop);
  ctx.quadraticCurveTo(waistW * 0.5 + px * 0.012, (torsoTop + hipY) * 0.5, hipW * 0.5, hipY + top);
  ctx.lineTo(-hipW * 0.5, hipY + top);
  ctx.quadraticCurveTo(-waistW * 0.5 - px * 0.012, (torsoTop + hipY) * 0.5, -shoulderW * 0.5 + hunch * px * 0.02, torsoTop);
  ctx.closePath();
  ctx.fillStyle = skin;
  ctx.fill();
  if (!silhouette) {
    ctx.strokeStyle = 'rgba(26,16,10,0.5)';
    ctx.lineWidth = lineW;
    ctx.stroke();
  }
  // The pelvis is a shade darker than the chest: it separates the torso from the
  // legs, which is what makes the figure read as a body and not as one column.
  ctx.fillStyle = silhouette ? skin : shade;
  ctx.globalAlpha = silhouette ? 1 : 0.75;
  ctx.beginPath();
  ctx.moveTo(-hipW * 0.5, hipY + top - px * 0.055);
  ctx.lineTo(hipW * 0.5, hipY + top - px * 0.055);
  ctx.lineTo(hipW * 0.5, hipY + top);
  ctx.lineTo(-hipW * 0.5, hipY + top);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  // --- front leg -----------------------------------------------------------
  const frontLegX = hipW * 0.4 + (profile ? reach * stride : 0);
  limb(frontLegX, hipY + top, frontLegX + reach * 0.2 * stride, kneeY + top, legW, skin);
  const shinY = limp ? ankleY - px * 0.03 + top : ankleY + top;
  limb(frontLegX + reach * 0.2 * stride, kneeY + top, frontLegX - reach * 0.1 * stride, shinY, legW * 0.86, skin);
  foot(ctx, frontLegX - reach * 0.1 * stride, shinY, px, skin, profile, silhouette, lineW);

  // --- front arm -----------------------------------------------------------
  const frontArmX = shoulderW * 0.5 + armW * 0.15;
  limb(frontArmX, shoulderY + px * 0.03 + top, frontArmX + reach * 0.4 * stride, handY, armW, skin);

  // --- neck and head -------------------------------------------------------
  // In a profile the head sits a little forward of the spine.
  const headX = profile ? headR * 0.3 : 0;
  limb(0, shoulderY + top, headX, headCy + headR + px * 0.02 + top, armW * 0.85, skin);

  // Hair behind the skull: it is drawn before the face so the face stays clean.
  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.ellipse(headX - (profile ? headR * 0.18 : 0), headCy - headR * 0.12, headR * 1.1, headR * 1.12, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.ellipse(headX, headCy, headR * (profile ? 0.94 : 1), headR, 0, 0, Math.PI * 2);
  ctx.fill();
  if (!silhouette) {
    ctx.strokeStyle = 'rgba(26,16,10,0.5)';
    ctx.lineWidth = Math.max(1, lineW * 0.9);
    ctx.stroke();
  }

  // The hair on the crown, one shape per style: cropped, long, gathered.
  ctx.fillStyle = hair;
  if (look.hairStyle === 1) {
    // Long: a cap over the skull and a fall of hair down the back of the neck.
    ctx.beginPath();
    ctx.ellipse(headX, headCy - headR * 0.34, headR * 1.06, headR * 0.9, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    if (back) {
      ctx.beginPath();
      ctx.ellipse(headX, headCy + headR * 0.2, headR * 1.05, headR * 1.05, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = skin;
      ctx.beginPath();
      ctx.ellipse(headX, headCy + headR * 0.34, headR * 0.55, headR * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = hair;
    } else {
      ctx.fillRect(Math.round(headX - headR * 1.0), Math.round(headCy), Math.round(headR * 0.42), Math.round(headR * 1.7));
    }
  } else if (look.hairStyle === 2) {
    // Gathered behind: the skull is clear and the hair sits at the nape.
    ctx.beginPath();
    ctx.ellipse(headX, headCy - headR * 0.42, headR * 1.02, headR * 0.72, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(headX - headR * (profile ? 0.75 : 0), headCy + headR * 0.45, headR * 0.42, headR * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Cropped: a cap of hair over the crown, level with the brow.
    ctx.beginPath();
    ctx.ellipse(headX, headCy - headR * 0.2, headR * 1.04, headR * 0.86, 0, Math.PI, Math.PI * 2);
    ctx.fill();
  }

  // The face only exists when the body is not turned away from the camera.
  if (!back && !silhouette) {
    ctx.fillStyle = '#241a14';
    const eyeY = headCy - headR * 0.05;
    const eyeW = Math.max(1, headR * 0.2);
    const eyeH = Math.max(1, headR * 0.26);
    if (profile) {
      ctx.fillRect(Math.round(headX + headR * 0.22), Math.round(eyeY), Math.round(eyeW), Math.round(eyeH));
      // The nose is what makes a profile read as a profile.
      ctx.fillStyle = shade;
      ctx.fillRect(
        Math.round(headX + headR * 0.86), Math.round(eyeY + eyeH * 0.4),
        Math.max(1, Math.round(headR * 0.28)), Math.max(1, Math.round(eyeH * 0.7)),
      );
    } else {
      for (const s of [-1, 1] as const) {
        ctx.fillRect(Math.round(headX + s * headR * 0.4 - eyeW / 2), Math.round(eyeY), Math.round(eyeW), Math.round(eyeH));
      }
    }
    // A shade under the jaw: the head is on a neck, not pasted on a torso.
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = '#2a1d16';
    ctx.beginPath();
    ctx.ellipse(headX, headCy + headR * 0.86, headR * 0.7, headR * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  if (!silhouette) {
    // The shadow side of the torso, so the figure has volume instead of reading
    // as a flat cut-out against bright grass.
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#2a1d16';
    ctx.beginPath();
    ctx.moveTo(-shoulderW * 0.5, torsoTop);
    ctx.lineTo(-shoulderW * 0.22, torsoTop);
    ctx.lineTo(-hipW * 0.2, hipY + top);
    ctx.lineTo(-hipW * 0.5, hipY + top);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

/** One foot, pointing along the direction the body faces. */
function foot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  px: number,
  color: string,
  profile: boolean,
  silhouette: boolean,
  lineW: number,
): void {
  const len = px * (profile ? 0.075 : 0.055);
  const thick = Math.max(1.5, px * 0.028);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x + len * 0.35, y, len, thick, 0, 0, Math.PI * 2);
  ctx.fill();
  if (!silhouette) {
    ctx.strokeStyle = 'rgba(26,16,10,0.45)';
    ctx.lineWidth = Math.max(1, lineW * 0.8);
    ctx.stroke();
  }
}

/**
 * A body on the ground: asleep, or dead.
 *
 * Few shapes, thick and continuous: a sleeper is read by the eye as one warm
 * silhouette with a head, an arm and folded legs — never as a row of sausages.
 */
function drawLying(
  ctx: CanvasRenderingContext2D,
  px: number,
  floor: number,
  skin: string,
  shade: string,
  hair: string,
  silhouette: boolean,
): void {
  const thick = Math.max(4, px * 0.12);
  const axis = floor - thick * 0.6;
  const hip = -px * 0.03;
  const shoulder = px * 0.19;
  const headR = Math.max(2.5, px * 0.06);
  ctx.lineCap = 'round';
  const limb = (x0: number, y0: number, x1: number, y1: number, wd: number, color: string): void => {
    if (!silhouette) {
      ctx.strokeStyle = 'rgba(24,14,9,0.5)';
      ctx.lineWidth = wd + 1.5;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = wd;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  };
  // The far leg, then the near one folded over it: two capsules, one silhouette.
  limb(hip, axis + thick * 0.22, hip - px * 0.2, axis + thick * 0.3, thick * 0.95, shade);
  limb(hip, axis, hip - px * 0.21, axis - thick * 0.02, thick * 1.05, skin);
  // Torso from the hip to the shoulder, the thickest part of a body.
  limb(hip, axis, shoulder, axis - thick * 0.06, thick * 1.3, skin);
  // The near arm resting across the chest.
  limb(shoulder - px * 0.02, axis - thick * 0.42, shoulder - px * 0.17, axis + thick * 0.3, thick * 0.55, shade);
  // Head on the ground, hair under it.
  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.ellipse(shoulder + headR * 0.9, axis - thick * 0.16, headR * 1.1, headR * 1.02, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.ellipse(shoulder + headR * 1.2, axis - thick * 0.12, headR * 0.88, headR * 0.84, 0, 0, Math.PI * 2);
  ctx.fill();
  if (!silhouette) {
    ctx.strokeStyle = 'rgba(24,14,9,0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#241a14';
    ctx.fillRect(
      Math.round(shoulder + headR * 1.45), Math.round(axis - thick * 0.2),
      Math.max(1, Math.round(headR * 0.22)), Math.max(1, Math.round(headR * 0.16)),
    );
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
    alpha: 0.1 + strength * 0.4,
  };
}
