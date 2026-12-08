import { MATERIALS, type MaterialId } from '@ais/world';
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
 * heap the record describes and nothing more: a footprint of `spanTiles²` tiles,
 * a silhouette whose height in pixels is the heap's own metres, and a colour
 * taken from the substance that gave most of its mass.
 *
 * Three things make it the same product as the rest of the map:
 *
 *  - **the scale is the world's.** A heap of 1.4 m stands 1.4 × `BODY_PX_PER_M`
 *    pixels tall at 1× — a little under an adult, exactly as the metres say —
 *    so a person never towers over their own work nor vanishes beneath it.
 *  - **the base is the footprint.** An `s`-tile block projects to an isometric
 *    diamond `64·s` wide and `32·s` deep; the sprite is anchored on its south
 *    vertex, the point it meets the ground at, so y-sorting and the dug ground
 *    under it agree with every other sprite on the map.
 *  - **the colour is the earth.** The palette is `MATERIALS[material].ground`,
 *    the same three tones the tile art and the overview map use, so a heap of
 *    sand reads as sand and a heap of peat reads as peat — the earth that was
 *    lifted, drawn standing.
 *
 * The silhouette is the union of the base ellipse (the skirt the heap spills
 * onto) and a dome rising from its centre: a mound, not a cylinder, because
 * loose earth stands in a cone and its draw must not promise a wall.
 */

/** Transparent margin at the sides of the frame, texture px. */
const SIDE_PAD = 10;
/** Transparent margin above the dome, texture px. */
const TOP_PAD = 6;
/** Tiny margin under the south vertex: keeps the anti-aliased edge in frame. */
const BOTTOM_PAD = 3;
/** How much narrower the dome is than the base skirt (a mound, not a drum). */
const DOME_SQUASH = 0.92;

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
  /** Half the footprint's projected width, px (`spanTiles · TILE_W / 2`). */
  halfW: number;
  /** Half the footprint's projected depth, px (`spanTiles · TILE_H / 2`). */
  baseHalfH: number;
  /** Half-width of the dome, px. */
  domeHalfW: number;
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

/** Half the projected width of a heap's footprint, px. */
export function heapFootHalfWidthPx(spanTiles: number): number {
  return Math.max(1, Math.round(spanTiles)) * (TILE_W / 2);
}

/** The texture frame a heap of this footprint and height needs. */
export function heapFrame(spanTiles: number, heightM: number): HeapFrame {
  const s = Math.max(1, Math.round(spanTiles));
  const halfW = s * (TILE_W / 2);
  const baseHalfH = s * (TILE_H / 2);
  const heightPx = heapScreenHeightPx(heightM);
  const domeHalfW = halfW * DOME_SQUASH;
  const baseCy = TOP_PAD + heightPx;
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
    domeHalfW,
    heightPx,
    anchorY: southY / h,
  };
}

/** The union silhouette of the base skirt and the dome, as one path. */
function traceHeap(ctx: CanvasRenderingContext2D, frame: HeapFrame): void {
  ctx.beginPath();
  // The dome's upper half, a real arc so the top is round.
  ctx.moveTo(frame.cx - frame.domeHalfW, frame.baseCy);
  ctx.ellipse(frame.cx, frame.baseCy, frame.domeHalfW, frame.heightPx, 0, Math.PI, Math.PI * 2);
  // The base skirt, an ellipse in the 2:1 ground plane.
  ctx.moveTo(frame.cx + frame.halfW, frame.baseCy);
  ctx.ellipse(frame.cx, frame.baseCy, frame.halfW, frame.baseHalfH, 0, 0, Math.PI * 2);
}

/** What a heap is made of and how big it is — everything the painter reads. */
export interface HeapPaint {
  material: MaterialId;
  spanTiles: number;
  heightM: number;
  /** A stable number for the speckles, so a heap is the same heap every time. */
  seed: number;
}

/**
 * Paint a heap into its canvas.
 *
 * The outline is drawn by filling the silhouette dark and then filling a
 * slightly shrunk copy of it in the material — a stroke by erosion, which keeps
 * the rim of the outline cleanly on the silhouette instead of drawing the dome's
 * and the skirt's ellipses across each other. The shading is one warm gradient
 * across the dome (light up-left, shade down-right, as every sprite on the map),
 * and the speckles are clods of the same earth, deterministic in `seed`.
 */
export function paintHeap(ctx: CanvasRenderingContext2D, frame: HeapFrame, paint: HeapPaint): void {
  const tones = MATERIALS[paint.material]?.ground ?? MATERIALS.soil.ground;
  const [base, light, dark] = tones;
  const outline = shade(base, -0.62);

  ctx.clearRect(0, 0, frame.w, frame.h);

  // The rim: the whole silhouette, filled with the outline tone.
  traceHeap(ctx, frame);
  ctx.fillStyle = outline;
  ctx.fill();

  // The body: the silhouette shrunk about its base centre, so the outline shows
  // as an even band all the way round.
  const k = 0.955;
  ctx.save();
  ctx.translate(frame.cx, frame.baseCy);
  ctx.scale(k, k);
  ctx.translate(-frame.cx, -frame.baseCy);
  traceHeap(ctx, frame);
  ctx.clip();

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, frame.w, frame.h);

  // One gradient across the mound: the sun is up-left in the projection, so the
  // up-left of the dome is lit and the down-right is in its own shade.
  const g = ctx.createLinearGradient(
    frame.cx - frame.domeHalfW,
    frame.baseCy - frame.heightPx,
    frame.cx + frame.halfW,
    frame.baseCy + frame.baseHalfH,
  );
  g.addColorStop(0, light);
  g.addColorStop(0.52, base);
  g.addColorStop(1, dark);
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, frame.w, frame.h);
  ctx.globalAlpha = 1;

  // Clods and pebbles of the same earth: small, low-contrast, denser near the
  // foot where the heap was tipped out.
  const rnd = mulberry32(971 + Math.round(paint.heightM * 137) + paint.spanTiles * 7919 + (paint.seed & 0xffff));
  const n = 12 + paint.spanTiles * 7;
  for (let i = 0; i < n; i++) {
    const t = rnd();
    const px = frame.cx + (rnd() - 0.5) * frame.domeHalfW * 1.8;
    const py = frame.baseCy - frame.heightPx * (0.15 + rnd() * 0.85) + frame.baseHalfH * (rnd() * 0.9);
    const r = 1 + rnd() * (1.6 + paint.spanTiles * 0.5);
    ctx.fillStyle = rgba(t < 0.5 ? dark : light, 0.28 + rnd() * 0.18);
    ctx.beginPath();
    ctx.ellipse(px, py, r, r * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
  }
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
