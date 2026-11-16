/**
 * The silhouettes of the weather layer — a cloud, the shadow it lays on the
 * ground, and the fog that tiles — are **fields**, not blobs painted into a
 * frame.
 *
 * The previous painter put a dozen soft ellipses into a 320 × 160 canvas. Three
 * defects followed, and all three were measured on the running renderer before
 * this module existed (session 46):
 *
 * 1. **The frame cut the silhouette.** A blob whose radius crossed the frame
 *    edge was clipped by it: `cloud:0` was 26 % opaque on its own border and
 *    `cloud:1` 42 %, so every cloud — and every shadow, which reuses the same
 *    frame — ended on a straight line.
 * 2. **The frame is a rectangle, and the map showed a rectangle.** The
 *    difference between a frame with the cloud layers and the same frame
 *    without them was a set of rectangles of darkening, not the shadow of a
 *    cloud passing over a meadow.
 * 3. **The atlas samples NEAREST.** Right for pixel art, wrong for a gradient
 *    stretched two to three times on screen: the soft edge arrived as 3–4 px
 *    plateaus, which is what "straight, stepped edges" looked like.
 *
 * What is here is therefore a small, pure, deterministic generator:
 *
 * - an **envelope** fades the mass to zero across the frame's margin, and every
 *   lobe's support is clamped inside it as well: two independent reasons why a
 *   silhouette is exactly zero on the border, which is the point of the module;
 * - the field is C¹ (the falloff has zero derivative at the centre and at the
 *   rim), so no step can appear on screen;
 * - the **cloud and its shadow come from the same blob layout**: the shadow is
 *   the cloud's own silhouette with a wider edge and a wider spread. A shadow
 *   that is not its cloud's shape is a different object, not a shadow;
 * - the fog is a **periodic** field (integer-frequency sines), because it is
 *   drawn as a tiling sprite and a tile that does not join itself draws a grid.
 *
 * Nothing here reads the clock, the seed or the DOM: the textures are painted
 * once from these numbers. The `LINEAR` sampling they need is set in
 * `textures.ts`, where the soft atlas is built.
 */

export const CLOUD = {
  /** Frame of every cloud and of every shadow, in texels. */
  W: 320,
  H: 160,
  /**
   * The silhouette's support lives inside this margin of the frame, so the
   * field is exactly zero on the border and a sprite can never end on a line.
   * Measured: the old painter had 26–42 % alpha on the border.
   */
  MARGIN_X: 0.13,
  MARGIN_Y: 0.16,
  /** Blob count of one variant. A cumulus is a mass of a dozen lobes. */
  BLOBS: 16,
  /** Blob radius as a fraction of the frame's width (the vertical one is
   *  `FLATTEN` of it: a cloud is wider than it is tall). */
  MIN_RADIUS: 0.14,
  MAX_RADIUS: 0.34,
  /** How far a blob's centre may stray from the frame's centre, of its width. */
  CENTRE_SPREAD: 0.46,
  FLATTEN: 0.6,
  MIN_WEIGHT: 0.6,
  MAX_WEIGHT: 1,
  /**
   * Saturation of the mass into a silhouette. A cloud is a saturated mass with
   * a soft rim; a shadow is the same mass seen through more air, so it saturates
   * more slowly and fades further. Neither is ever a hard edge: the rim of a
   * blob is C¹ and outside it the mass is exactly zero.
   */
  GAIN: 1.9,
  SHADOW_GAIN: 1.15,
  /** The shadow of a cloud deck is wider than the cloud: it is scattered light. */
  SHADOW_SPREAD: 1.5,
  /** Alpha at full coverage, of 255, in the painted texture. */
  PEAK_ALPHA: 232,
  /** How much light a fully covered patch keeps of the fog brush, of 255. */
  FOG_ALPHA: 78,
  /** Base of the deterministic blob layout. One number, five variants. */
  SEED: 32416190071,
} as const;

/**
 * The deck: where the clouds *are*, as opposed to what they look like.
 *
 * `CLOUD` above is the shape of one texture (texels); these are the layer's
 * geometry (screen pixels at 1×). A cloud is an object of the world — it hangs
 * over a piece of ground and drifts with the air — so the deck lives in the
 * world's own coordinate space, not in the camera's: panning the map moves the
 * clouds with the ground underneath them, and a shadow can never be left behind
 * under a camera that moved.
 */
export const CLOUD_LAYER = {
  /** Sprite frames in the deck: two or three of them are over a 1600 × 1000 view. */
  COUNT: 11,
  /**
   * Height of the deck over the ground it shades, in screen px at 1×. This is
   * the number that decides how far a shadow is thrown: `DECK_PX / tan(alt)`.
   * A cumulus whose base is 1.2 km up would be drawn two screen-heights above
   * the map in this projection (height is compressed ~10× against the ground),
   * so the deck is set on the drawing's own scale and declared as such.
   */
  DECK_PX: 120,
  /** The ground the deck is spread over before it repeats, at 1×. */
  TORUS_W: 2800,
  TORUS_H: 1600,
  /** The drawing's horizontal scale at 1×: a 4 m tile is `TILE_W` across. */
  PX_PER_MPS_S: 16,
  /** A sky with no wind still moves; the air over the ground is never still. */
  BASE_DRIFT_MPS: 1.1,
  /** Wind at the deck is stronger than the wind a body feels in the grass. */
  WIND_GAIN: 1.6,
  /** Alpha of a cloud, and of the shade it lays, at full cloud cover. */
  ALPHA: 0.42,
  SHADOW_ALPHA: 0.26,
  /** Base of the deterministic deck layout. */
  SEED: 2246822519,
} as const;

export interface CloudSpot {
  /** Ground point under the cloud, in screen px at 1× (the isometric ground plane). */
  x: number;
  y: number;
  /** Which silhouette, and how big it is drawn. */
  variant: number;
  scaleX: number;
  scaleY: number;
  /** Own pace, so the deck is not one rigid sheet pushed by one wind. */
  pace: number;
}

const SPOTS = new Map<number, CloudSpot[]>();

/**
 * The deck's ground points. Deterministic (a fixed seed, no state), spread over
 * the torus in one even lattice and jittered inside their cells so the deck is
 * not a grid: two runs of the game paint the same sky, which is what a replay
 * and a screenshot need.
 */
export function cloudSpots(count: number = CLOUD_LAYER.COUNT): CloudSpot[] {
  const hit = SPOTS.get(count);
  if (hit) return hit;
  const rnd = mulberry32(CLOUD_LAYER.SEED + count);
  // A lattice of ceil(sqrt(n)) × ceil(n / cols) cells over the torus, one cloud
  // per cell: even coverage without a visible pattern.
  const cols = Math.max(1, Math.ceil(Math.sqrt(count)));
  const rows = Math.max(1, Math.ceil(count / cols));
  const spots: CloudSpot[] = [];
  for (let i = 0; i < count; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const cx = ((col + 0.15 + rnd() * 0.7) / cols) * CLOUD_LAYER.TORUS_W;
    const cy = ((row + 0.15 + rnd() * 0.7) / rows) * CLOUD_LAYER.TORUS_H;
    spots.push({
      x: cx,
      y: cy,
      variant: i % 5,
      scaleX: 1.5 + rnd() * 1.1,
      scaleY: 0.95 + rnd() * 0.35,
      pace: 0.85 + rnd() * 0.4,
    });
  }
  SPOTS.set(count, spots);
  return spots;
}

/**
 * The image of a point nearest to a centre, on a torus of `period`: the deck is
 * everywhere, drawn with `count` sprites. A cloud that leaves the view is the
 * same cloud that enters it on the other side — pixels, not state.
 */
export function wrapInTorus(v: number, centre: number, period: number): number {
  const half = period / 2;
  let d = (v - centre) % period;
  // A point exactly half a period away has two images and no reason to prefer
  // one: the tie always resolves to the positive side, so the same ground point
  // is drawn at the same place however the number arrived.
  if (d > half) d -= period;
  else if (d <= -half) d += period;
  return centre + d;
}

/**
 * The colour of the deck seen from above, in one place.
 *
 * A sunlit cumulus is nearly white; a deck that is raining is grey and lets
 * less light through. It reads the one `weatherAt` the header, the sky and the
 * simulation read — the coverage and the precipitation of the same minute — so
 * a bright white sky full of rain is impossible by construction, which is the
 * same rule as a sun at midnight.
 *
 * The result is a tint, not an alpha: the shape and the amount of the layer stay
 * where they were, and only the light on it moves.
 */
export function cloudTint(cloud: number, precipitation: number): number {
  const wet = Math.min(1, Math.max(0, precipitation) / 3);
  const cover = Math.min(1, Math.max(0, cloud));
  const v = Math.round(255 - 64 * wet - 26 * cover * (0.35 + 0.65 * wet));
  const r = Math.min(255, v);
  const g = Math.min(255, Math.round(v * 0.985));
  const b = Math.min(255, Math.round(v * 1.03));
  return (r << 16) | (g << 8) | b;
}

export interface CloudBlob {
  cx: number;
  cy: number;
  /** Horizontal radius, in fractions of the frame's width. */
  rx: number;
  /** Vertical radius, in fractions of the frame's height. */
  ry: number;
  w: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);

/** C¹ ramp: 0 at 0, 1 at 1, zero derivative at both ends. */
function smoothstep01(x: number): number {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
}

function smoothstep(lo: number, hi: number, x: number): number {
  return smoothstep01((x - lo) / (hi - lo));
}

const CACHE = new Map<number, CloudBlob[]>();

/**
 * The lobe layout of one variant. Deterministic, cached (the cache is of a pure
 * function: evicting it costs a recomputation and cannot change a pixel).
 *
 * Every centre is clamped so that the lobe's **shadow** support — the widest of
 * the two spreads — still lies inside the margin. It is the second of the two
 * guarantees that keep a silhouette off the frame's border; the first is the
 * envelope in `cloudMass`.
 */
export function cloudBlobs(variant: number): CloudBlob[] {
  return layout(variant);
}

function layout(variant: number): CloudBlob[] {
  const key = Math.abs(Math.trunc(variant)) % 5;
  const hit = CACHE.get(key);
  if (hit) return hit;
  const rnd = mulberry32(CLOUD.SEED + key * 7919);
  const blobs: CloudBlob[] = [];
  // Two draws averaged make a triangular distribution: the lobes gather into
  // one mass instead of sprinkling the frame. A cloud is a body, not a scatter.
  const middle = (): number => (rnd() + rnd()) / 2;
  for (let i = 0; i < CLOUD.BLOBS; i++) {
    const rx = CLOUD.MIN_RADIUS + rnd() * (CLOUD.MAX_RADIUS - CLOUD.MIN_RADIUS);
    // `rx` is a fraction of the frame's width, `ry` of its height: the same
    // lobe is a circle on screen on a 2:1 frame at `FLATTEN` of its width.
    const ry = (rx * CLOUD.W * CLOUD.FLATTEN) / CLOUD.H;
    const spanX = Math.min(0.5, rx * CLOUD.SHADOW_SPREAD);
    const spanY = Math.min(0.5, ry * CLOUD.SHADOW_SPREAD);
    const rawX = 0.5 + (middle() - 0.5) * 2 * CLOUD.CENTRE_SPREAD;
    const cx = Math.min(Math.max(rawX, CLOUD.MARGIN_X + spanX), 1 - CLOUD.MARGIN_X - spanX);
    // A cumulus is a flat-based mass: the lobes sit in the middle band, not on
    // the frame's floor (the sprite is anchored on its centre, and a cloud that
    // hugs the bottom edge reads as a hole in the sky).
    const rawY = 0.45 + (middle() - 0.5) * 0.6;
    const cyLo = CLOUD.MARGIN_Y + spanY;
    const cyHi = 1 - CLOUD.MARGIN_Y - spanY;
    const cy = Math.min(Math.max(rawY, cyLo), cyHi);
    const w = CLOUD.MIN_WEIGHT + rnd() * (CLOUD.MAX_WEIGHT - CLOUD.MIN_WEIGHT);
    blobs.push({ cx, cy, rx, ry, w });
  }
  CACHE.set(key, blobs);
  return blobs;
}

/**
 * The *mass* at (u, v): the sum of the lobes, in units of one lobe's weight.
 * It is exactly zero outside every lobe's support, and every support lies
 * inside the frame's margin — which is why a silhouette painted from it can
 * never be cut by the frame.
 *
 * It is not normalised by the lobe count on purpose: a cloud is *thicker* where
 * its lobes overlap, and that thickness is what saturates into a body.
 */
export function cloudMass(variant: number, u: number, v: number, spread = 1): number {
  const blobs = layout(variant);
  let s = 0;
  for (const b of blobs) {
    const dx = (u - b.cx) / (b.rx * spread);
    if (dx <= -1 || dx >= 1) continue;
    const dy = (v - b.cy) / (b.ry * spread);
    if (dy <= -1 || dy >= 1) continue;
    const r = Math.sqrt(dx * dx + dy * dy);
    if (r >= 1) continue;
    s += b.w * (1 - smoothstep01(r));
  }
  return s * envelope(u, v);
}

/**
 * The frame's edge is a wall the silhouette may not touch: the mass is faded to
 * zero across the margin, so a lobe that reaches too far is *tapered*, never
 * cut. This is the structural half of the defect's fix — the clamp in `layout`
 * is the other half, and neither is trusted alone.
 */
export function envelope(u: number, v: number): number {
  return (
    smoothstep(0, CLOUD.MARGIN_X, u) *
    smoothstep(0, CLOUD.MARGIN_X, 1 - u) *
    smoothstep(0, CLOUD.MARGIN_Y, v) *
    smoothstep(0, CLOUD.MARGIN_Y, 1 - v)
  );
}

/** How much of the sky a cloud covers at (u, v): 0 on the frame's border. */
export function cloudCoverage(variant: number, u: number, v: number): number {
  return 1 - Math.exp(-CLOUD.GAIN * cloudMass(variant, u, v));
}

/** The shadow the same cloud lays on the ground: same shape, softer edge. */
export function cloudShadowCoverage(variant: number, u: number, v: number): number {
  return 1 - Math.exp(-CLOUD.SHADOW_GAIN * cloudMass(variant, u, v, CLOUD.SHADOW_SPREAD));
}

/**
 * A level of alpha out of 255 is not a cloud — it is the tail of a smoothstep.
 * Writing it into a texture would put a one-level line along the frame's edge,
 * which is the defect this module exists to remove, only fainter. So the alpha
 * of every soft frame is quantised here, in one place, and both the painter and
 * the test read this rule instead of re-deriving it.
 */
export const MIN_ALPHA = 2;

/** The alpha (0..255) the cloud painter writes at (u, v). */
export function cloudAlphaAt(variant: number, u: number, v: number): number {
  const a = Math.round(cloudCoverage(variant, u, v) * CLOUD.PEAK_ALPHA);
  return a >= MIN_ALPHA ? a : 0;
}

/** The alpha (0..255) the shadow painter writes at (u, v). */
export function shadowAlphaAt(variant: number, u: number, v: number): number {
  const a = Math.round(cloudShadowCoverage(variant, u, v) * 255);
  return a >= MIN_ALPHA ? a : 0;
}

/** The alpha (0..255) of the fog brush at (u, v). */
export function fogAlphaAt(u: number, v: number): number {
  const a = Math.round(fogField(u, v) * CLOUD.FOG_ALPHA);
  return a >= MIN_ALPHA ? a : 0;
}

/**
 * The fog, as a field that joins itself: every term has an integer number of
 * periods across the frame, so `fogField(0, v) === fogField(1, v)` and the same
 * for `v`, and a tiling sprite draws no seam. The old painter used
 * `Math.sin(x * 0.03)`, which is not periodic over 256 texels — its own border
 * was 28 % opaque and the tile edge was a line.
 */
export function fogField(u: number, v: number): number {
  const TAU = Math.PI * 2;
  const n =
    0.5 * Math.sin(TAU * (2 * u + v) + 0.7) +
    0.35 * Math.sin(TAU * (3 * u - 2 * v) + 2.1) +
    0.3 * Math.sin(TAU * (u + 3 * v) + 4.4) +
    0.22 * Math.sin(TAU * (5 * u + 2 * v) + 1.3) +
    0.18 * Math.sin(TAU * (2 * u - 4 * v) + 5.6);
  // The amplitudes sum to 1.55, so n is in [-1.55, 1.55]; the normalisation
  // keeps the whole range usable instead of clipping a third of it.
  const t = (n + 1.55) / 3.1;
  const c = clamp01(t);
  return c * c * (0.4 + 0.6 * c);
}
