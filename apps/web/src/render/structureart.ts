import { MATERIALS, WORLD, type MaterialId } from '@ais/world';
import { BODY_PX_PER_M } from './bodysprite';
import { TILE_H, TILE_W } from './iso';
import { mulberry32, rgba, shade } from './paint';

/**
 * A heap of earth, drawn as a 2D isometric sprite.
 *
 * The simulation raises a **heap** (`structure.ts`): matter a body lifted off
 * the ground around it and stood on its own base. It is not a building — the
 * code has no word for what it is, and what it will one day be (a windbreak, a
 * mound, the core of a wall) is the world's to invent. This module draws the
 * heap the record describes and nothing more: the base its own mass gives it
 * (`heapBaseM`), a silhouette whose height in pixels is the heap's own metres,
 * and a colour taken from the substance that gave most of its mass.
 *
 * Three things make it the same product as the rest of the map:
 *
 *  - **the scale is the world's.** A heap of 1.4 m stands 1.4 × `BODY_PX_PER_M`
 *    pixels tall at 1× — a little under an adult, exactly as the metres say —
 *    so a person never towers over their own work nor vanishes beneath it.
 *  - **the base is the heap's own.** A heap of `m` kilograms of bulk `ρ` stands
 *    in a cone at the angle of repose, `4·r` metres across for `r = ∛(3m/πρ·tan a)`
 *    (`heapBaseM`), never the ground its rule claimed: the sprite is anchored on
 *    the south vertex of *that* base, the point it meets the ground at, so
 *    y-sorting and the dug ground under it agree with every other sprite on the
 *    map and a heap is never a pancake spread over three tiles (session 143).
 *  - **the colour is the earth.** The palette is `MATERIALS[material].ground`,
 *    the same three tones the tile art and the overview map use, so a heap of
 *    sand reads as sand and a heap of peat reads as peat — the earth that was
 *    lifted, drawn standing.
 *
 * The silhouette is a **pile, not a dome**: a skirt of earth that spilled at the
 * foot, and above it a crest that leans off centre, whose flanks fall at the
 * angle loose earth stands at and whose surface is broken by clods and slides.
 * A symmetric arc on a flat base is a half-moon; it is the wrong shape for what
 * a pair of hands actually leaves on the ground, and it was what this module drew
 * until session 131.
 */

/** Transparent margin at the sides of the frame, texture px. */
const SIDE_PAD = 10;
/** Transparent margin above the crest, texture px. */
const TOP_PAD = 6;
/** Tiny margin under the south vertex: keeps the anti-aliased edge in frame. */
const BOTTOM_PAD = 3;
/** Crest samples across the width: fine enough for a lumpy edge, coarse enough to read as clods. */
const CREST_STEPS = 18;
/** How far the peak may lean off centre, as a share of the footprint's half-width. */
const CREST_LEAN = 0.5;
/**
 * How sharply a flank rises out of the ground: the crest is `tanh(k·u)/tanh(k)`,
 * a rounded cone — flanks that fall as loose earth falls, a summit rounded by
 * the last basketful, never a spire and never a half-moon.
 */
const CREST_K = 1.6;
/** How much the surface is broken by the lumps of what was tipped out. */
const CREST_LUMP = 0.07;
/** How much the body is shrunk inside the silhouette, so the outline shows as a rim. */
const RIM_SHRINK = 0.955;
/**
 * Samples around the skirt. A heap is earth *spilled*, not an ellipse: the foot
 * wobbles in and out of the footprint's diamond, and a smooth ellipse under a
 * low mound reads as a decal pasted on the grass.
 */
const RIM_STEPS = 28;
/** How far the foot wanders from the footprint's rim, as a share of its radius. */
const RIM_WOBBLE = 0.035;

/** The geometry of one heap's texture, in pixels. */
export interface HeapFrame {
  /** Texture width and height, px. */
  w: number;
  h: number;
  /** Horizontal centre of the frame, px. */
  cx: number;
  /** Centre of the base ellipse, px. */
  baseCy: number;
  /** South vertex of the base ellipse — the point the heap meets the ground. */
  southY: number;
  /** Half the base's projected width, px (`baseM / TILE_M · TILE_W / 2`). */
  halfW: number;
  /** Half the base's projected depth, px (`baseM / TILE_M · TILE_H / 2`). */
  baseHalfH: number;
  /** The heap's height on screen at 1×, px. */
  heightPx: number;
  /**
   * The sprite's anchor y, as a fraction of the frame: the south vertex. A heap
   * anchored at 1 like a cartoon standee would float `BOTTOM_PAD` px above the
   * tile; anchoring on the vertex plants it.
   */
  anchorY: number;
}

/** How tall a heap of `heightM` metres stands on screen at 1×, in px. */
export function heapScreenHeightPx(heightM: number): number {
  return Math.max(1, heightM * BODY_PX_PER_M);
}

/** Half the projected width of a heap's own base, px. */
export function heapFootHalfWidthPx(baseM: number): number {
  const tiles = Math.max(0.02, baseM / WORLD.TILE_METRES);
  return tiles * (TILE_W / 2);
}

/** The texture frame a heap of this base (metres across) and height needs. */
export function heapFrame(baseM: number, heightM: number): HeapFrame {
  // The base is the heap's own, in metres; the projection turns it into the same
  // isometric diamond a tile of that width would be drawn as.
  const tiles = Math.max(0.02, baseM / WORLD.TILE_METRES);
  const halfW = tiles * (TILE_W / 2);
  const baseHalfH = tiles * (TILE_H / 2);
  const heightPx = heapScreenHeightPx(heightM);
  // The frame holds the **whole footprint**, not just the crest. A low, wide heap
  // (400 kg of soil spread on 16 m² is 0.06 m, and a two-tile footprint is 32 px
  // deep) has a skirt whose back rim stands above its own crest, so a frame cut to
  // the crest sliced the mound flat along the top of the texture — a clipping bug
  // found on the screenshot of a 0.15 m heap, session 131, and the reason this is
  // a `max` and not the height alone.
  const baseCy = TOP_PAD + Math.max(heightPx, baseHalfH);
  const southY = baseCy + baseHalfH;
  const w = Math.ceil(halfW * 2 + SIDE_PAD * 2);
  const h = Math.ceil(southY + BOTTOM_PAD);
  return {
    w,
    h,
    cx: w / 2,
    baseCy,
    southY,
    halfW,
    baseHalfH,
    heightPx,
    anchorY: southY / h,
  };
}

/** One sample of a heap's crest, in frame px. */
export interface HeapCrestPoint {
  x: number;
  y: number;
}

/** Where a heap's surface meets the air, left to right, as the painter sees it. */
export interface HeapCrest {
  /** The crest itself: `CREST_STEPS + 1` points, `x` strictly increasing. */
  pts: HeapCrestPoint[];
  /**
   * The foot of the heap: `RIM_STEPS` points round the skirt, in one closed loop
   * of the footprint's plane, its radius wandering a few per cent in and out.
   */
  rim: HeapCrestPoint[];
  /** How far the peak leans right of centre, px (negative: left). */
  lean: number;
  /** Index in `pts` of the peak — the sample that stands at the heap's own height. */
  apex: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * The crest of a heap, from its geometry and a seed.
 *
 * Loose earth is tipped out of something, never poured from a mould: the peak
 * leans, one flank is shorter than the other, the surface sags and rises in
 * lumps where basketfuls came to rest, and the whole falls at the angle of
 * repose. The peak sample is placed exactly at `heightPx` above the base, so a
 * heap is drawn at the height its own metres give it and never taller; both
 * ends reach the ground line, so the crest joins the skirt without a step.
 *
 * Pure and deterministic in `(frame, seed)`: the same heap is the same heap on
 * every reload, and the shape can be tested without a canvas.
 */
export function heapCrest(frame: HeapFrame, seed: number): HeapCrest {
  const rnd = mulberry32(seed | 0);
  const { cx, baseCy, halfW, baseHalfH, heightPx } = frame;
  const lean = (rnd() - 0.5) * halfW * CREST_LEAN;
  // Where the peak sits across the width, 0 at the left end and 1 at the right.
  const peak = clamp(0.5 + lean / (2 * halfW), 0.3, 0.7);
  const phase1 = rnd() * Math.PI * 2;
  const phase2 = rnd() * Math.PI * 2;
  const phase3 = rnd() * Math.PI * 2;
  const apex = clamp(Math.round(peak * CREST_STEPS), 1, CREST_STEPS - 1);
  const norm = Math.tanh(CREST_K);
  const pts: HeapCrestPoint[] = [];
  for (let i = 0; i <= CREST_STEPS; i++) {
    // The peak sample sits on the peak, so the drawn height is exact.
    const t = i === apex ? peak : i / CREST_STEPS;
    const u = t <= peak ? t / peak : (1 - t) / Math.max(1e-6, 1 - peak);
    // A rounded cone: flanks that fall as loose earth falls, a summit where the
    // last basketful came to rest.
    const cone = Math.tanh(CREST_K * clamp(u, 0, 1)) / norm;
    // Lumps that fade out at the two ends and at the peak, so neither the ground
    // line nor the height moves.
    const lump = i === 0 || i === CREST_STEPS || i === apex
      ? 0
      : (Math.sin(t * 7.3 + phase1) * 0.55 + Math.sin(t * 17.9 + phase2) * 0.3 + Math.sin(t * 29.3 + phase3) * 0.15)
        * CREST_LUMP * Math.sin(Math.PI * t);
    pts.push({ x: cx - halfW + 2 * halfW * t, y: baseCy - heightPx * clamp(cone + lump, 0, 1) });
  }

  // The foot: the footprint's rim, wandering, so the spilled earth has an edge
  // that was dropped rather than drawn with a pair of compasses. Same seed as the
  // crest, so a heap's foot and its summit belong to one another.
  const rim: HeapCrestPoint[] = [];
  for (let i = 0; i < RIM_STEPS; i++) {
    const a = (i / RIM_STEPS) * Math.PI * 2;
    const wob =
      1 +
      RIM_WOBBLE * Math.sin(3 * a + phase1) +
      RIM_WOBBLE * 0.6 * Math.sin(5 * a + phase2) -
      RIM_WOBBLE * 0.45 * Math.cos(2 * a + phase3);
    rim.push({ x: cx + Math.cos(a) * halfW * wob, y: baseCy + Math.sin(a) * baseHalfH * wob });
  }
  return { pts, rim, lean, apex };
}

/**
 * The silhouette: the skirt of earth in the footprint, and the crest above it as
 * a second subpath of the same winding, so the two fill as one shape and no seam
 * is left along the base line.
 */
function tracePile(ctx: CanvasRenderingContext2D, crest: HeapCrest): void {
  ctx.beginPath();
  const rim = crest.rim;
  ctx.moveTo(rim[0].x, rim[0].y);
  for (let i = 1; i < rim.length; i++) ctx.lineTo(rim[i].x, rim[i].y);
  ctx.closePath();
  const pts = crest.pts;
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

/** What a heap is made of and how big it is — everything the painter reads. */
export interface HeapPaint {
  material: MaterialId;
  /** The heap's own base, in tiles across (its metres over `WORLD.TILE_METRES`). */
  baseTiles: number;
  heightM: number;
  /** A stable number for the speckles, so a heap is the same heap every time. */
  seed: number;
}

/**
 * Paint a heap into its canvas.
 *
 * The rim is drawn by filling the silhouette dark and then filling a slightly
 * shrunk copy of it in the earth's own tones — a stroke by erosion, which keeps
 * the outline cleanly on the silhouette instead of drawing its pieces across
 * each other. Inside it: the sun up-left and its shade down-right (as every
 * sprite on the map), a contact shade that seats the pile on the dug ground, the
 * clods and the small slides of earth it is made of, and a lit ridge along the
 * flank the light reaches. Every speckle is deterministic in `seed`.
 */
export function paintHeap(ctx: CanvasRenderingContext2D, frame: HeapFrame, paint: HeapPaint): void {
  const tones = MATERIALS[paint.material]?.ground ?? MATERIALS.soil.ground;
  const [base, light, dark] = tones;
  const outline = shade(base, -0.62);
  // How big the heap is, in whole tiles: the base is a fraction of a tile now
  // (a 9.6 t mound is 1.08 of one), so the number of clods it can carry is
  // rounded rather than given as a fraction of a loop.
  const size = Math.max(0.5, paint.baseTiles);
  const seed = 971 + Math.round(paint.heightM * 137) + Math.round(size * 7919) + (paint.seed & 0xffff);
  const crest = heapCrest(frame, seed);

  ctx.clearRect(0, 0, frame.w, frame.h);

  // The rim: the whole silhouette, filled with the outline tone.
  tracePile(ctx, crest);
  ctx.fillStyle = outline;
  ctx.fill();

  // The body: the silhouette shrunk about its base centre, so the outline shows
  // as an even band all the way round.
  ctx.save();
  ctx.translate(frame.cx, frame.baseCy);
  ctx.scale(RIM_SHRINK, RIM_SHRINK);
  ctx.translate(-frame.cx, -frame.baseCy);
  tracePile(ctx, crest);
  ctx.clip();

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, frame.w, frame.h);

  // One gradient across the pile: the sun is up-left in the projection, so the
  // up-left flank is lit and the down-right one is in its own shade.
  const g = ctx.createLinearGradient(
    frame.cx - frame.halfW * 0.55,
    frame.baseCy - frame.heightPx,
    frame.cx + frame.halfW,
    frame.baseCy + frame.baseHalfH,
  );
  g.addColorStop(0, shade(light, 0.24));
  g.addColorStop(0.34, light);
  g.addColorStop(0.66, base);
  g.addColorStop(1, dark);
  ctx.globalAlpha = 0.92;
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, frame.w, frame.h);
  ctx.globalAlpha = 1;

  // Contact shade where the pile meets the ground, squashed into the ground
  // plane so it reads as the footprint darkening and not as a painted circle.
  const aoY = frame.baseCy + frame.baseHalfH * 0.3;
  ctx.save();
  ctx.translate(frame.cx, aoY);
  ctx.scale(1, frame.baseHalfH / Math.max(1, frame.halfW));
  ctx.translate(-frame.cx, -aoY);
  const ao = ctx.createRadialGradient(frame.cx, aoY, frame.halfW * 0.2, frame.cx, aoY, frame.halfW * 1.05);
  ao.addColorStop(0, rgba(dark, 0.26));
  ao.addColorStop(0.7, rgba(dark, 0.1));
  ao.addColorStop(1, rgba(dark, 0));
  ctx.fillStyle = ao;
  ctx.fillRect(-frame.w, -frame.h, frame.w * 3, frame.h * 3);
  ctx.restore();

  const rnd = mulberry32((seed ^ 0x9e3779b9) | 0);

  // Clods and pebbles of the same earth, on the surface of the pile and spilled
  // at its foot: small, low-contrast, of every size and not equal dots, lit on
  // the side the sun reaches.
  const n = Math.round(16 + size * 8);
  for (let i = 0; i < n; i++) {
    const p = crest.pts[Math.min(crest.pts.length - 1, Math.floor(rnd() * crest.pts.length))];
    let px: number;
    let py: number;
    if (rnd() < 0.24) {
      // Spilled at the foot: inside the footprint's south half.
      const a = rnd() * Math.PI;
      const r = Math.sqrt(rnd());
      px = frame.cx + Math.cos(a) * frame.halfW * r;
      py = frame.baseCy + Math.sin(a) * frame.baseHalfH * r;
    } else {
      // On the crest: between the surface and the ground line at that place.
      px = p.x + (rnd() - 0.5) * 4;
      py = frame.baseCy - (frame.baseCy - p.y) * (0.08 + 0.92 * rnd());
    }
    const big = rnd() < 0.22;
    const r = (big ? 1.8 : 0.8) + rnd() * (big ? 1.6 + size * 0.4 : 1.1 + size * 0.3);
    const lit = px < frame.cx + crest.lean;
    ctx.fillStyle = rgba(lit ? light : dark, 0.14 + rnd() * 0.18);
    ctx.beginPath();
    ctx.ellipse(px, py, r, r * (0.34 + rnd() * 0.42), (rnd() - 0.5) * 1.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Slides: a few thin streaks of earth running down the flank, where a basketful
  // gave way — the surface of a pile is never smooth.
  const slides = Math.round(2 + size);
  for (let i = 0; i < slides; i++) {
    const j = clamp(2 + Math.floor(rnd() * (crest.pts.length - 3)), 1, crest.pts.length - 2);
    const p = crest.pts[j];
    const len = 3 + rnd() * (5 + size * 2.5);
    ctx.strokeStyle = rgba(rnd() < 0.55 ? dark : light, 0.12 + rnd() * 0.12);
    ctx.lineWidth = 0.8 + rnd() * 1.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + 1.2);
    ctx.lineTo(p.x + (rnd() - 0.5) * 3, p.y + 1.2 + len);
    ctx.stroke();
  }

  // A few larger clumps: a dark body with the lit half on top, so the eye reads
  // separate lumps of earth and not a single smooth mass.
  const clumps = Math.round(3 + size);
  for (let i = 0; i < clumps; i++) {
    const j = clamp(2 + Math.floor(rnd() * (crest.pts.length - 4)), 1, crest.pts.length - 2);
    const p = crest.pts[j];
    const px = p.x + (rnd() - 0.5) * 5;
    const py = frame.baseCy - (frame.baseCy - p.y) * (0.12 + rnd() * 0.6);
    const r = 2 + rnd() * (1.5 + size * 0.6);
    ctx.fillStyle = rgba(shade(dark, -0.12), 0.4);
    ctx.beginPath();
    ctx.ellipse(px, py, r, r * 0.7, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = rgba(shade(light, 0.26), 0.42);
    ctx.beginPath();
    ctx.ellipse(px - r * 0.22, py - r * 0.32, r * 0.58, r * 0.38, -0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // The lit ridge: the flank the sun reaches catches a thin bright edge from just
  // above the foot to the summit, which is what makes a pile of earth read as
  // standing rather than as a flat stain.
  ctx.beginPath();
  for (let i = 2; i <= crest.apex; i++) {
    const p = crest.pts[i];
    if (i === 2) ctx.moveTo(p.x + 0.7, p.y + 1.1);
    else ctx.lineTo(p.x + 0.7, p.y + 1.0);
  }
  ctx.strokeStyle = rgba(shade(light, 0.5), 0.22);
  ctx.lineWidth = 1.1;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.restore();
}

/** The size of the baked near-shadow texture for a heap frame. */
export function heapShadowFrame(frame: HeapFrame): { w: number; h: number } {
  return { w: frame.w, h: Math.ceil(frame.baseHalfH * 2 + 6) };
}

/**
 * Paint the heap's near shadow, a soft dark ellipse baked into the footprint.
 *
 * It is the *near* shade under the mound — the contact with the dug ground — and
 * it is tinted and stretched away from the light by the renderer, like a stone's.
 * It is deliberately elliptical (2:1 in the ground plane) so the stretch reads
 * as the heap's own footprint growing away from the sun, never a fixed blob.
 */
export function paintHeapShadow(ctx: CanvasRenderingContext2D, frame: HeapFrame): void {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.clearRect(0, 0, w, h);
  const cx = w / 2;
  const cy = h / 2;
  const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, frame.halfW * 0.98);
  grad.addColorStop(0, 'rgba(0,0,0,0.9)');
  grad.addColorStop(0.72, 'rgba(0,0,0,0.55)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  // Squash the circle into the ground plane of a footprint `halfW` wide.
  ctx.translate(cx, cy);
  ctx.scale(1, frame.baseHalfH / frame.halfW);
  ctx.translate(-cx, -cy);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, frame.halfW * 0.98, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
