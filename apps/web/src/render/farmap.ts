import { BIOMES, MATERIALS, WORLD, type Chunk, type Tile } from '@ais/world';

/**
 * The overview band (`isOverviewZoom`) draws the world as a **map of the same
 * tiles**, not as one sprite per tile.
 *
 * Why: a tile-rendered view is paid per tile — ~2 display objects each. At 1× a
 * 1600×1000 screen shows ~5 chunks (~10 000 sprites, 30 ms on the reference
 * software rasteriser). At 10 % the same screen covers ~300 chunks, i.e. ~300 000
 * display objects: no GPU, let alone the RPi5, renders that at a usable frame
 * rate, and the screen spent tens of seconds half empty while chunks trickled in.
 *
 * So in the overview band each chunk is painted once into a small image — the
 * biome, water, canopy and rock colours of its own tiles, shaded by the same sun
 * that shades the ground — and drawn as **one sprite**. 300 sprites instead of
 * 300 000, and the picture is the same world: same tiles, same colours, same
 * ephemeris, same seed. Nothing of the simulated state is dropped, no entity is
 * removed, and entering the play band rebuilds the per-tile renderer exactly as
 * it was (the generated chunks stay cached, so no regeneration).
 *
 * The map is flat in the projection (`level` shows as hillshade, not as a
 * vertical offset): a per-chunk vertical offset would tear the image along chunk
 * borders, and a per-tile one is what the play band already does.
 */

/**
 * World px per overview texel. One texel should be about one screen pixel of the
 * band it is painted for, or the map is either soft (bigger) or pure waste
 * (smaller): a chunk is 2 048 × 1 024 world px, so 8 px is 256 × 128 texels at
 * 10 % (205 × 102 screen px) and 4 px is 512 × 256 at 25 % (512 × 256 screen px).
 */
export const MAP_TEXEL_PX = 8;
export function mapTexelFor(zoom: number): number {
  return zoom <= 0.15 ? 8 : 4;
}
/** How much the tile colours are interpolated (see `paintChunkMap`). */
export function mapSmoothFor(zoom: number): number {
  return zoom <= 0.15 ? 1 : 0.35;
}

const CHUNK = WORLD.CHUNK_TILES;

export interface ChunkMap {
  /** Top-left of the image in world px (the space `isoX`/`isoY` produce). */
  x: number;
  y: number;
  width: number;
  height: number;
  /** World px covered by one texel; the sprite scale and the request use it. */
  texel: number;
  data: Uint8ClampedArray<ArrayBuffer>;
}

/** The world-px rectangle a chunk owns, and the texel grid painted into it. */
export function chunkMapRect(cx: number, cy: number): { x: number; y: number; width: number; height: number } {
  const ox = cx * CHUNK;
  const oy = cy * CHUNK;
  // The chunk's tiles form a diamond in (u, v). The rectangle must hold their
  // *footprints*, not their centres: a tile owns half a tile around its centre,
  // so u = x − y spans 64 tiles and so does v. Stopping at the tile centres
  // leaves half a tile of background at every corner the four chunks share —
  // the black speck at the meeting point of four maps.
  const span = 2 * CHUNK;
  return {
    x: (ox - oy - CHUNK) * 32,
    y: (ox + oy - 1) * 16,
    width: span * 32,
    height: span * 16,
  };
}

export interface MapLight {
  /** World-px direction the light comes *from*, and how hard it rakes. */
  lx: number;
  ly: number;
  strength: number;
}

/** The same sun the ground is lit by, in the terms this painter needs. */
export function mapLight(azimuthDeg: number, altitudeDeg: number, strength: number): MapLight {
  const alt = (Math.max(4, altitudeDeg) * Math.PI) / 180;
  const az = ((azimuthDeg + 180) * Math.PI) / 180;
  const run = Math.cos(alt) / Math.max(0.18, Math.sin(alt));
  return { lx: Math.sin(az) * run, ly: -Math.cos(az) * run, strength };
}

const rgbCache = new Map<string, [number, number, number]>();

function rgb(hex: string): [number, number, number] {
  const hit = rgbCache.get(hex);
  if (hit) return hit;
  const n = Number.parseInt(hex.slice(1), 16);
  const out: [number, number, number] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  rgbCache.set(hex, out);
  return out;
}

/**
 * Water is the same colour family as the tile art: a deep sea is not a lake and a
 * river is not a shallow bay. Values are the minimap palette the rest of the UI
 * already uses for the same water.
 */
function waterHex(tile: Tile): string {
  const depth = tile.water ? tile.water.depth : 0;
  const kind = tile.water ? tile.water.kind : null;
  if (kind === 'sea') return depth > 70 ? '#123f5f' : depth > 18 ? '#1c6785' : '#2f9cad';
  if (kind === 'lake') return depth > 24 ? '#1b5a76' : '#2e93a6';
  return depth > 6 ? '#25808f' : '#3f9dab';
}

/**
 * Paint one chunk into `data` (RGBA, `width × height` texels).
 *
 * Per texel: the tile under it (the iso inverse of the texel centre), its colour
 * by biome / water / canopy / rock / snow, then the sun's hillshade and the slow
 * tonal field. Texels outside the chunk's diamond are left transparent, so the
 * diamond of one chunk meets the diamond of the next with no seam and no
 * overlap: the images tile the plane exactly as the tiles do.
 */
export function paintChunkMap(
  chunk: Chunk, light: MapLight, texel = MAP_TEXEL_PX, smooth = 1, data?: Uint8ClampedArray<ArrayBuffer>,
): ChunkMap {
  const rect = chunkMapRect(chunk.cx, chunk.cy);
  const width = Math.ceil(rect.width / texel);
  const height = Math.ceil(rect.height / texel);
  const out = data && data.length === width * height * 4 ? data : new Uint8ClampedArray(width * height * 4);
  out.fill(0);
  const ox = chunk.cx * CHUNK;
  const oy = chunk.cy * CHUNK;
  const { lx, ly, strength } = light;

  // One colour per tile, computed once: every texel needs four of them, and the
  // colour of a tile is a biome lookup plus a hillshade - not worth repeating
  // ~120 000 times per chunk.
  const colours = new Array<[number, number, number]>(CHUNK * CHUNK);
  const colourOf = (li: number, lj: number): [number, number, number] => {
    const k = lj * CHUNK + li;
    const hit = colours[k];
    if (hit) return hit;
    const tile = chunk.tiles[k];
    const c = tile ? shadeTile(tile, light) : ([0, 0, 0] as [number, number, number]);
    colours[k] = c;
    return c;
  };

  for (let j = 0; j < height; j++) {
    const wy = rect.y + (j + 0.5) * texel;
    for (let i = 0; i < width; i++) {
      const wx = rect.x + (i + 0.5) * texel;
      // Inverse of the isometric projection: u = x − y, v = x + y. Membership is
      // decided on the *exact* tile coordinate, never on its rounded index: with
      // rounding, a texel within half a tile of the border rounds into the
      // neighbour's tile, both chunks skip it, and the seam is a two-texel hole
      // of background colour - a black speck at every chunk corner.
      const u = wx / 32;
      const v = wy / 16;
      const ex = (u + v) / 2;
      const ey = (v - u) / 2;
      if (ex < ox - 0.5 || ex >= ox + CHUNK - 0.5) continue;
      if (ey < oy - 0.5 || ey >= oy + CHUNK - 0.5) continue;

      // Bilinear between the four tiles around the point. Nearest gives a
      // coastline drawn on the tile grid - a 45° staircase of whole tiles; a
      // texel of 8 px is eight times finer than that grid, so the extra
      // resolution is spent smoothing the edges instead of sharpening the steps.
      const px = Math.min(CHUNK - 1.001, Math.max(0, ex - ox - 0.5));
      const py = Math.min(CHUNK - 1.001, Math.max(0, ey - oy - 0.5));
      const i0 = Math.floor(px);
      const j0 = Math.floor(py);
      const fx = px - i0;
      const fy = py - j0;
      const c00 = colourOf(i0, j0);
      const c10 = colourOf(Math.min(CHUNK - 1, i0 + 1), j0);
      const c01 = colourOf(i0, Math.min(CHUNK - 1, j0 + 1));
      const c11 = colourOf(Math.min(CHUNK - 1, i0 + 1), Math.min(CHUNK - 1, j0 + 1));
      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;
      // `smooth` blends the interpolated colour with the nearest tile's: at 10 %
      // a tile is 6 px and the blend is what keeps a coastline from being a 45°
      // staircase; at 25 % a tile is 16 px and full blending would read as an
      // out-of-focus picture, so the map keeps most of its edges.
      const near = colourOf(Math.min(CHUNK - 1, Math.round(px)), Math.min(CHUNK - 1, Math.round(py)));
      const p = (j * width + i) * 4;
      const k = 1 - smooth;
      out[p] = near[0] * k + (c00[0] * w00 + c10[0] * w10 + c01[0] * w01 + c11[0] * w11) * smooth;
      out[p + 1] = near[1] * k + (c00[1] * w00 + c10[1] * w10 + c01[1] * w01 + c11[1] * w11) * smooth;
      out[p + 2] = near[2] * k + (c00[2] * w00 + c10[2] * w10 + c01[2] * w01 + c11[2] * w11) * smooth;
      out[p + 3] = 255;
    }
  }

  bleed(out, width, height);
  return { x: rect.x, y: rect.y, width, height, texel, data: out };
}

/**
 * The colour of one tile: biome, water, canopy or rock, then the sun's hillshade
 * and the slow tonal field — the same sun and the same palette as the tiles.
 */
function shadeTile(tile: Tile, light: MapLight): [number, number, number] {
  let hex: string;
  let boost = 1;
  if (tile.water) {
    hex = waterHex(tile);
  } else if (tile.earth) {
    // The earth a hand laid, in the same palette the tile art is painted from: a
    // causeway is visible from the overview, not only from the play zoom.
    hex = MATERIALS[tile.earth].ground[1];
  } else if (tile.tree) {
    // Canopy, not a forest-coloured tile: the darkest ground ramp of the biome is
    // what a wood looks like from above.
    hex = BIOMES[tile.biome].ground[2];
    boost = 1.06;
  } else if (tile.rock) {
    hex = BIOMES[tile.biome].wall[2];
    boost = 1.12;
  } else if (tile.biome === 'snow' || tile.biome === 'glacier') {
    hex = BIOMES[tile.biome].minimap;
    boost = 1.04;
  } else {
    hex = BIOMES[tile.biome].ground[1];
  }
  const c = rgb(hex);
  const tilt = -(tile.gradX * light.lx + tile.gradY * light.ly);
  // A tile the hydrology could not differentiate has a NaN slope; without this
  // guard its texel is written as pure black, i.e. a black square in a meadow.
  const raw = 0.97 + tilt * light.strength + tile.tone * 0.05;
  const shade = (Number.isFinite(raw) ? Math.max(0.72, Math.min(1.16, raw)) : 1) * boost;
  return [
    Math.max(0, Math.min(255, Math.round(c[0] * shade))),
    Math.max(0, Math.min(255, Math.round(c[1] * shade))),
    Math.max(0, Math.min(255, Math.round(c[2] * shade))),
  ];
}

/**
 * One texel of bleed around the diamond. Without it a linearly filtered sample
 * at the edge of the image picks up the transparent texel just outside and draws
 * a hairline seam between two chunks; with it the two diamonds overlap by one
 * texel of the same colour and the border disappears.
 */
function bleed(data: Uint8ClampedArray<ArrayBuffer>, width: number, height: number): void {
  const src = new Uint8ClampedArray(data);
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const p = (j * width + i) * 4;
      if (src[p + 3]) continue;
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          const x = i + di;
          const y = j + dj;
          if (x < 0 || x >= width || y < 0 || y >= height) continue;
          const q = (y * width + x) * 4;
          if (!src[q + 3]) continue;
          r += src[q];
          g += src[q + 1];
          b += src[q + 2];
          n++;
        }
      }
      if (!n) continue;
      data[p] = r / n;
      data[p + 1] = g / n;
      data[p + 2] = b / n;
      data[p + 3] = 255;
    }
  }
}

/** The colour at a texel of a painted chunk map, in screen-agnostic terms. */
export function texelAt(map: ChunkMap, i: number, j: number): [number, number, number, number] {
  const p = (j * map.width + i) * 4;
  return [map.data[p], map.data[p + 1], map.data[p + 2], map.data[p + 3]];
}
