import { seedAt } from './flora';

/**
 * What a burn scar is drawn from, in tile space, as values.
 *
 * The scar has been wrong twice, and both times for the same reason. First it
 * was **one diamond per tile** whose alpha came from the tile's own dice — at
 * 2× a quilt of quads. Then it was a diamond per tile with the alpha read from
 * a field — seamless, but still a *slab*, and a slab of one flat colour over a
 * meadow reads as the shadow of a cloud, not as ground that burnt (the frames
 * of this session's first attempt show it). The lesson is the one this world
 * keeps teaching: a tile is the simulation's unit, never the picture's.
 *
 * So the scar is now a **carpet of ash decals**: the same soft, mottled, holed
 * patch of texture (baked once, `drawAsh`), scattered over the burnt ground at
 * sub-tile positions, overlapping across tiles. Three properties do the work:
 *
 * - **The ash is a field, not a dice.** Which tint a decal takes is read where
 *   the tile stands (`ashDepth`), from a value noise of the *coordinates*: the
 *   patches of deeper ash are lobes of the ground, not tiles.
 * - **A front ends in grains, not in whole tiles.** The last stretch of `q` —
 *   `SCAR.grainFrom` to 1 — carries a handful of small decals instead of the
 *   full patch, thinning and shrinking towards the rim. A fire does not stop on
 *   a tile grid.
 * - **The tile's own dice is read for the grain only.** Where a decal falls, how
 *   it is turned and how much of it is soot *should* be irregular — that is what
 *   ash looks like — so the seed is read here and nowhere else. That is also
 *   what makes "the carpet does not read the dice" a test instead of a hope.
 *
 * This module decides geometry, tint and alpha; painting the texture is
 * `textures.ts` and putting the sprites on the screen is `world.ts`.
 */

export const SCAR = {
  /** Width of an interior decal, in tiles: more than one, so neighbours overlap. */
  cover: 1.35,
  /** From this `q` outwards the ground is grains instead of a carpet. */
  grainFrom: 0.86,
  /**
   * From this `q` outwards the *ground* is charred less and less. Wider than the
   * band of grains on purpose: the colour of the ground is one tint per tile, so
   * a burn that stopped on a tile boundary would draw the tile grid where the
   * scar ends (s88, mobile frame). A gradient over two or three tiles cannot;
   * a wide one would, and it makes the rim read as a fog of grey-green, so the
   * band is as narrow as it can be and still be a gradient.
   */
  rimFrom: 0.7,
  /** Grains on a tile at the inner edge of that band, at full burn. */
  grains: 9,
  /**
   * The tints the ash is drawn in, lightest first. The steps are small on
   * purpose: a lobe boundary is a *patch* of ground, and a step the eye can see
   * across a contour of tiles would be the lattice again.
   */
  tints: [0x3b342a, 0x332d24, 0x2b261e, 0x231f18] as const,
  /**
   * How much colour burnt ground loses, 0..1 of it. The ash decals have holes
   * in them — that is what makes a carpet read as ground instead of a stain —
   * and through those holes the *ground* shows. Left unburnt it showed a green
   * lawn with bright tufts speckled in it, so the whole scar read as moss on a
   * meadow: the frames of s88 are the evidence. A fire changes the tile under
   * the ash as well as what lies on it.
   */
  charDark: 0.7,
  /** How far the tint of burnt ground is pushed warm (ash is not lawn). */
  charWarm: 0.18,
  /** Soot, scattered through the carpet: what makes a flat coat read as ground. */
  soot: { chance: 0.4, alpha: 0.55, tint: 0x14100c, size: 0.34 },
  /** Light ash, the grey a burn goes when the weather has been at it. */
  light: { chance: 0.3, alpha: 0.28, tint: 0x9a8f80, size: 0.22 },
  /** Tiles across one lobe of the depth field. */
  cell: 4.5,
} as const;

/** The salts of the two octaves of the depth field. Nothing reads them. */
const OCTAVE_A = 11;
const OCTAVE_B = 12;

/**
 * A whole number pair to [0,1). The lattice of the field is the world's
 * coordinates, so a lobe is a lobe in every run without a seed threaded
 * through the renderer.
 */
function hash2(i: number, j: number, salt: number): number {
  let h = Math.imul(i | 0, 0x27d4eb2f) ^ Math.imul(j | 0, 0x165667b1) ^ Math.imul(salt | 0, 0x9e3779b9);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h ^= h >>> 13;
  h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 16;
  return (h >>> 0) / 0x1_0000_0000;
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

/** Value noise in [0,1) at any point, on a lattice of unit cells. */
function lobe(x: number, y: number, salt: number): number {
  const px = Math.floor(x);
  const py = Math.floor(y);
  const fx = smooth(x - px);
  const fy = smooth(y - py);
  const a = hash2(px, py, salt);
  const b = hash2(px + 1, py, salt);
  const c = hash2(px, py + 1, salt);
  const d = hash2(px + 1, py + 1, salt);
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}

/**
 * How deep the ash lies at a point, as an index into `SCAR.tints`.
 *
 * Two octaves, because one lobe size reads as a pattern of blobs; the coarse
 * one carries the patch and the fine one breaks its edge. It is continuous in
 * `x, y`: a tile and the tile beside it are on the same contour far more often
 * than not, which is exactly what a per-tile dice cannot be.
 */
export function ashDepth(x: number, y: number): number {
  const coarse = lobe(x / SCAR.cell, y / SCAR.cell, OCTAVE_A);
  const fine = lobe(x / (SCAR.cell * 2.7), y / (SCAR.cell * 2.7), OCTAVE_B);
  const n = coarse * 0.8 + fine * 0.2;
  return Math.min(SCAR.tints.length - 1, Math.floor(n * SCAR.tints.length));
}

/**
 * What is left of a ground tile's colour after a fire: 1 untouched, down to
 * `1 − SCAR.charDark` at full burn.
 *
 * It is the ground's half of the scar and it is a *multiplier*, because the
 * ground of this world is a biome texture tinted by one grey (see
 * `applyTerrainLighting`): darkening the tint darkens the grass, the speckles
 * and the flowers baked into the texture at once, which is what a fire does.
 * The ash decals then lie on top of it, and the holes in them show charred
 * earth instead of lawn.
 */
export function groundChar(burnt: number): number {
  return 1 - SCAR.charDark * Math.max(0, Math.min(1, burnt));
}

/**
 * The tint a ground tile is drawn with: one grey `value` (the tile's tone, the
 * slope and the sun) turned into a colour, warm in the light, cooler in shade,
 * and warmer still where the ground burnt.
 */
export function groundTint(value: number, wet: boolean, kept: number): number {
  const warm = SCAR.charWarm * (1 - kept);
  const r = Math.min(255, Math.round(value * (wet ? 1 : 1.02) * (1 + warm)));
  const b = Math.max(0, Math.round(value * (wet ? 1.05 : 0.97) * (1 - warm * 0.6)));
  return (r << 16) | (value << 8) | b;
}

/** One tile the scar has to paint. */
export interface ScarTileInput {
  x: number;
  y: number;
  /** Screen position of the tile's top corner. */
  sx: number;
  sy: number;
  /** The tile's own dice: read for where a decal falls, never for the tint. */
  seed: number;
  /** Where the tile stands in the nearest front's own coordinate: 0 centre, 1 rim. */
  q: number;
  /** How much of this tile burnt, 0..1 — the world's regrowth curve. */
  burnt: number;
}

/** One ash patch on the screen. */
export interface ScarDecal {
  /** Centre, in the same pixels the tile's `sx, sy` are given in. */
  x: number;
  y: number;
  w: number;
  h: number;
  alpha: number;
  /** The colour the texture is multiplied by: the ash is one texture, N tints. */
  tint: number;
  /** Which way the texture is mirrored, so one texture does not visibly repeat. */
  flipX: boolean;
  flipY: boolean;
}

/** A decal scattered inside a tile, pulled in by its own half-size. */
function scatter(
  t: ScarTileInput,
  i: number,
  tileW: number,
  tileH: number,
  w: number,
  h: number,
): { x: number; y: number } {
  const a = seedAt(t.seed, 170 + i * 2);
  const b = seedAt(t.seed, 171 + i * 2);
  const u = a - b;
  const v = a + b - 1;
  const insetX = Math.max(0, 1 - w / tileW);
  const insetY = Math.max(0, 1 - h / tileH);
  return {
    x: t.sx + (u * insetX * tileW) / 2,
    y: t.sy + tileH / 2 + (v * insetY * tileH) / 2,
  };
}

/**
 * The decals of one chunk's scar.
 *
 * `tiles` are the tiles the world says burnt (`burntAt > 0`), each with its
 * distance to the front in the front's own unit. The function decides nothing
 * about *whether* the ground burnt — that is the simulation's — only how a burn
 * that exists is drawn.
 */
export function scarDecals(tiles: readonly ScarTileInput[], tileW: number, tileH: number): ScarDecal[] {
  const out: ScarDecal[] = [];
  for (const t of tiles) {
    if (t.burnt <= 0.02) continue;
    const flipX = seedAt(t.seed, 181) < 0.5;
    const flipY = seedAt(t.seed, 182) < 0.5;
    if (t.q <= SCAR.grainFrom) {
      const depth = ashDepth(t.x, t.y);
      const w = tileW * SCAR.cover * (0.94 + 0.12 * seedAt(t.seed, 183));
      const h = w * 0.78;
      const p = scatter(t, 0, tileW, tileH, w * 0.4, h * 0.4);
      out.push({ x: p.x, y: p.y, w, h, alpha: 0.94 * t.burnt, tint: SCAR.tints[depth], flipX, flipY });
      if (seedAt(t.seed, 91) < SCAR.soot.chance) {
        const sw = tileW * SCAR.soot.size * (0.7 + 0.6 * seedAt(t.seed, 184));
        const s = scatter(t, 3, tileW, tileH, sw, sw * 0.78);
        out.push({ x: s.x, y: s.y, w: sw, h: sw * 0.78, alpha: SCAR.soot.alpha * t.burnt, tint: SCAR.soot.tint, flipX: !flipX, flipY });
      }
      if (seedAt(t.seed, 92) < SCAR.light.chance) {
        const lw = tileW * SCAR.light.size * (0.7 + 0.6 * seedAt(t.seed, 185));
        const l = scatter(t, 5, tileW, tileH, lw, lw * 0.78);
        out.push({ x: l.x, y: l.y, w: lw, h: lw * 0.78, alpha: SCAR.light.alpha * t.burnt, tint: SCAR.light.tint, flipX, flipY: !flipY });
      }
      continue;
    }
    // The last stretch: the same ash, but what is left of it is patches. The
    // hold never reaches zero on a burnt tile — the ground really did burn, and
    // a tile of the world's scar that drew nothing would be the picture lying
    // about the state.
    const thin = Math.min(1, (t.q - SCAR.grainFrom) / (1 - SCAR.grainFrom));
    const hold = (1 - 0.7 * thin) * t.burnt;
    if (hold <= 0.02) continue;
    const n = 2 + Math.floor(hold * SCAR.grains);
    const tint = SCAR.tints[Math.min(SCAR.tints.length - 1, ashDepth(t.x, t.y) + 1)];
    for (let i = 0; i < n; i++) {
      const w = tileW * (0.16 + 0.22 * hold) * (0.7 + 0.6 * seedAt(t.seed, 190 + i));
      const h = w * 0.78;
      const p = scatter(t, 7 + i, tileW, tileH, w, h);
      out.push({
        x: p.x,
        y: p.y,
        w,
        h,
        alpha: Math.min(1, 0.9 * (0.4 + 0.6 * hold)),
        tint,
        flipX: seedAt(t.seed, 200 + i) < 0.5,
        flipY: seedAt(t.seed, 210 + i) < 0.5,
      });
    }
  }
  return out;
}
