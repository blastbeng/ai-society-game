import { BIOMES, MATERIALS, WORLD, type BiomeId, type Chunk, type Tile } from '@ais/world';
import { faceTone } from './face';
import { LEVEL_PX, TILE_H, TILE_W, isoX, isoY } from './iso';
import { ashRgb, ashTone, charWarmth } from './scar';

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
 * that shades the ground, lifted by the same elevation the play band draws — and
 * drawn as **one sprite**. 300 sprites instead of 300 000, and the picture is the
 * same world: same tiles, same colours, same relief, same ephemeris, same seed.
 * Nothing of the simulated state is dropped, no entity is removed, and entering
 * the play band rebuilds the per-tile renderer exactly as it was (the generated
 * chunks stay cached, so no regeneration).
 *
 * The map carries the **relief**, not only its hillshade: a tile's diamond is
 * painted where the play band draws it, `level · LEVEL_PX` above its own point,
 * and the riser below a terrace is painted from the same tones as the tile art.
 * A flat map was cheaper, and it was wrong: with the camera levelled on the
 * ground under it, a hill's ground sat a terrace below the hill's trees and
 * bodies, so zoomed out a body stood beside its own feet (s90, the owner's
 * report). The images are painted tile by tile in the play band's own depth
 * order, so a terrace covers the ground behind it and a riser hangs over the
 * terrace in front of it — the same rule the sprite layer follows.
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

const CHUNK = WORLD.CHUNK_TILES;

/**
 * The level the drawing lifts a tile by: the water surface for water, the ground
 * for land — the same choice the play band makes (`surfaceLevel` in `chunk.ts`).
 * A lake painted from the level of its own bed would sink below the river that
 * feeds it and grow banks on every contour of the bed.
 */
function surfaceOf(tile: Tile): number {
  return tile.water ? tile.waterLevel : tile.level;
}
const HALF_W = TILE_W / 2;
const HALF_H = TILE_H / 2;
/**
 * World px between two points one unit apart in a diamond's own metric
 * (`|dx| / HALF_W + |dy| / HALF_H`). Used to turn a texel's distance from an
 * edge into a coverage in [0,1]: the edge is antialiased over exactly one texel,
 * so two neighbouring images meet without a hairline and without a smeared band.
 */
const EDGE_PX = (HALF_W * HALF_H) / Math.hypot(HALF_W, HALF_H);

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

/**
 * The world-px rectangle a chunk owns, and the texel grid painted into it.
 *
 * `relief` is the highest terrace of the chunk in world px (`levels · LEVEL_PX`):
 * a raised diamond is drawn above the tile's own point, so the image has to
 * start that much higher or the top of a hill is cut off by its own map.
 */
export function chunkMapRect(
  cx: number,
  cy: number,
  relief = 0,
): { x: number; y: number; width: number; height: number } {
  const ox = cx * CHUNK;
  const oy = cy * CHUNK;
  // The chunk's tiles form a diamond in (u, v). The rectangle must hold their
  // *footprints*, not their centres: a tile owns half a tile around its centre,
  // so u = x − y spans 64 tiles and so does v. Stopping at the tile centres
  // leaves half a tile of background at every corner the four chunks share —
  // the black speck at the meeting point of four maps.
  //
  // The top of the rectangle is the north vertex of the first row's diamonds,
  // which the projection puts one `TILE_CENTRE_Y` above the tiles' own points:
  // the map covers exactly the ground the play band draws, and not half a tile
  // of the chunk to the north.
  const span = 2 * CHUNK;
  return {
    x: (ox - oy - CHUNK) * HALF_W,
    y: (ox + oy) * HALF_H - relief,
    width: span * HALF_W,
    height: span * HALF_H + relief,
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
  // The direction *towards* the source, as in `hillshade.ts`: the strategic map
  // and the play band must light a slope from the same side, or a hill is bright
  // from above and dark when the camera pulls back.
  const alt = (Math.max(4, altitudeDeg) * Math.PI) / 180;
  const az = (azimuthDeg * Math.PI) / 180;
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
 * Tile by tile, in the play band's own depth order (`x + y`, then the row in
 * front): each tile's diamond at its terrace, its two visible risers below the
 * lower neighbours, all of it from the tile's own biome / water / canopy / rock
 * colour, the sun's hillshade and the slow tonal field. The riser of a terrace
 * is then covered by the terrace in front of it, exactly as a wall sprite is
 * placed at the depth of the tile it faces.
 *
 * `keptOf` is the burn of the ground, in the terms the play band already uses:
 * 1 untouched, down to `1 − SCAR.charDark` at the heart of a scar (see
 * `keptFor` in `world.ts`; it carries the rim gradient and the regrowth). The
 * strategic view is a picture of the same world, so a burnt country must stay
 * burnt when the camera pulls back — a fire that vanished at 25 % while its
 * flames still moved the band would be the map lying about the state.
 */
export function paintChunkMap(
  chunk: Chunk,
  light: MapLight,
  texel = MAP_TEXEL_PX,
  data?: Uint8ClampedArray<ArrayBuffer>,
  charOf?: (tile: Tile) => { keep: number; ash: number },
): ChunkMap {
  const tiles = chunk.tiles;
  let top = 0;
  for (let k = 0; k < tiles.length; k++) {
    const level = tiles[k] ? surfaceOf(tiles[k]) : 0;
    if (level > top) top = level;
  }
  const rect = chunkMapRect(chunk.cx, chunk.cy, top * LEVEL_PX);
  const width = Math.max(1, Math.ceil(rect.width / texel));
  const height = Math.max(1, Math.ceil(rect.height / texel));
  const out = data && data.length === width * height * 4 ? data : new Uint8ClampedArray(width * height * 4);
  out.fill(0);
  const ox = chunk.cx * CHUNK;
  const oy = chunk.cy * CHUNK;

  /** Blend one colour into a texel with a coverage in [0,1]. */
  const blend = (i: number, j: number, c: readonly number[], a: number): void => {
    const p = (j * width + i) * 4;
    const was = out[p + 3] / 255;
    const na = a + was * (1 - a);
    if (na <= 0) return;
    const under = (was * (1 - a)) / na;
    const over = a / na;
    out[p] = c[0] * over + out[p] * under;
    out[p + 1] = c[1] * over + out[p + 1] * under;
    out[p + 2] = c[2] * over + out[p + 2] * under;
    out[p + 3] = na * 255;
  };

  // The colour field of the chunk: one colour per tile, and the four-tile
  // bilinear blend of it that keeps a coastline from being drawn on the tile
  // grid. It is read at the texel's **base** point — the point the raised tile
  // was lifted from — so two tiles of the same terrace agree exactly along the
  // edge they share and the map is continuous, while a terrace, which is a real
  // break in the ground, keeps its edge.
  const colours = new Array<[number, number, number] | undefined>(CHUNK * CHUNK);
  const colourOf = (li: number, lj: number): [number, number, number] => {
    const i = Math.max(0, Math.min(CHUNK - 1, li));
    const j = Math.max(0, Math.min(CHUNK - 1, lj));
    const k = j * CHUNK + i;
    const hit = colours[k];
    if (hit) return hit;
    const tile = tiles[k];
    const c = tile ? shadeTile(tile, light) : ([0, 0, 0] as [number, number, number]);
    colours[k] = c;
    return c;
  };
  // What is left of each tile after a fire, read once per tile like the colour:
  // the burn is the world's (it decays over days), so it is asked for by
  // coordinate and never guessed from the palette. Two numbers, because a scar
  // is two things at once — the ground darkened and the ash laid over it — and
  // the band draws both (`charGround`).
  const keeps = charOf ? new Float64Array(CHUNK * CHUNK).fill(-1) : null;
  const ashes = charOf ? new Float64Array(CHUNK * CHUNK) : null;
  const charTile = (li: number, lj: number): number => {
    if (!keeps || !charOf) return 1;
    const i = Math.max(0, Math.min(CHUNK - 1, li));
    const j = Math.max(0, Math.min(CHUNK - 1, lj));
    const k = j * CHUNK + i;
    let v = keeps[k];
    if (v < 0) {
      const tile = tiles[k];
      const c = tile ? charOf(tile) : { keep: 1, ash: 0 };
      v = c.keep;
      keeps[k] = v;
      (ashes as Float64Array)[k] = c.ash;
    }
    return v;
  };
  const ashTile = (li: number, lj: number): number => {
    charTile(li, lj);
    return ashes ? ashes[Math.max(0, Math.min(CHUNK - 1, lj)) * CHUNK + Math.max(0, Math.min(CHUNK - 1, li))] : 0;
  };
  // The colour of the ash, read per tile from the same field the carpet's decals
  // are tinted from and blended like the ground's own colour — a ramp between
  // neighbours, so the scar has no step the eye can follow from tile to tile.
  const ashColours = new Array<[number, number, number] | null>(CHUNK * CHUNK).fill(null);
  const ashColourOf = (li: number, lj: number): [number, number, number] => {
    const i = Math.max(0, Math.min(CHUNK - 1, li));
    const j = Math.max(0, Math.min(CHUNK - 1, lj));
    const k = j * CHUNK + i;
    const hit = ashColours[k];
    if (hit) return hit;
    const tile = tiles[k];
    const c = ashRgb(tile ? ashTone(tile.x, tile.y) : 0.5);
    ashColours[k] = c;
    return c;
  };

  /** The ground at a texel of one tile's raised diamond: the field, and the burn. */
  const groundAt = (wx: number, wy: number, level: number): [number, number, number] => {
    // Inverse of the isometric projection of the *base* point: u = x − y,
    // v = x + y, with the half tile the ground sprite hangs above its own point.
    const u = wx / HALF_W;
    const v = (wy + level * LEVEL_PX) / HALF_H;
    const px = Math.max(0, Math.min(CHUNK - 1.001, (u + v) / 2 - ox - 0.5));
    const py = Math.max(0, Math.min(CHUNK - 1.001, (v - u) / 2 - oy - 0.5));
    const i0 = Math.floor(px);
    const j0 = Math.floor(py);
    const fx = px - i0;
    const fy = py - j0;
    const w00 = (1 - fx) * (1 - fy);
    const w10 = fx * (1 - fy);
    const w01 = (1 - fx) * fy;
    const w11 = fx * fy;
    const c00 = colourOf(i0, j0);
    const c10 = colourOf(i0 + 1, j0);
    const c01 = colourOf(i0, j0 + 1);
    const c11 = colourOf(i0 + 1, j0 + 1);
    const c: [number, number, number] = [
      c00[0] * w00 + c10[0] * w10 + c01[0] * w01 + c11[0] * w11,
      c00[1] * w00 + c10[1] * w10 + c01[1] * w01 + c11[1] * w11,
      c00[2] * w00 + c10[2] * w10 + c01[2] * w01 + c11[2] * w11,
    ];
    if (!charOf) return c;
    // The burn is blended like the colour, not quantised to whole tiles: the
    // edge of a scar would otherwise draw the tile grid exactly where the eye
    // goes (the lesson of s88; the play band pays for it with its rim gradient).
    const at = (f: (i: number, j: number) => number): number =>
      f(i0, j0) * w00 + f(i0 + 1, j0) * w10 + f(i0, j0 + 1) * w01 + f(i0 + 1, j0 + 1) * w11;
    const burnt = charred(c, at(charTile));
    const ash = at(ashTile);
    if (ash <= 0.004) return burnt;
    // The ash, laid over the charred ground at the coverage the band lays it:
    // the ground alone is a hole of dark green, and a hole is not what a fire
    // leaves (s90).
    const corners = [ashColourOf(i0, j0), ashColourOf(i0 + 1, j0), ashColourOf(i0, j0 + 1), ashColourOf(i0 + 1, j0 + 1)];
    const ws = [w00, w10, w01, w11];
    const ashC = [0, 1, 2].map((ch) => corners[0][ch] * ws[0] + corners[1][ch] * ws[1] + corners[2][ch] * ws[2] + corners[3][ch] * ws[3]);
    const a = Math.min(1, ash);
    return [
      burnt[0] * (1 - a) + ashC[0] * a,
      burnt[1] * (1 - a) + ashC[1] * a,
      burnt[2] * (1 - a) + ashC[2] * a,
    ];
  };

  /**
   * One tile's raised diamond: north vertex at (ncx, ncy).
   *
   * The coverage is hard, not feathered, and that is what keeps the tile grid
   * out of the picture: the colour is already continuous across two tiles of the
   * same terrace (it is read from the field at the texel's own base point), so
   * two neighbouring diamonds meet with the same colour and a one-texel alpha
   * blend between them would only *add* a lattice of half-covered texels at
   * every tile edge. The feather is kept where it is needed — on a riser, whose
   * edge is a diagonal silhouette against other ground.
   */
  const diamond = (ncx: number, ncy: number, level: number): void => {
    const cy = ncy + HALF_H;
    const i0 = Math.max(0, Math.floor((ncx - HALF_W - rect.x) / texel) - 1);
    const i1 = Math.min(width - 1, Math.ceil((ncx + HALF_W - rect.x) / texel) + 1);
    const j0 = Math.max(0, Math.floor((cy - HALF_H - rect.y) / texel) - 1);
    const j1 = Math.min(height - 1, Math.ceil((cy + HALF_H - rect.y) / texel) + 1);
    for (let j = j0; j <= j1; j++) {
      const wy = rect.y + (j + 0.5) * texel;
      const dy = wy - cy;
      for (let i = i0; i <= i1; i++) {
        const wx = rect.x + (i + 0.5) * texel;
        const dx = wx - ncx;
        if (Math.abs(dx) / HALF_W + Math.abs(dy) / HALF_H > 1) continue;
        blend(i, j, groundAt(wx, wy, level), 1);
      }
    }
  };

  /**
   * The riser under a terrace: the quad between the tile's own south-east (or
   * south-west) edge and the same edge `drop` px lower, i.e. the visible face of
   * the ground that falls away to the neighbour in front of it.
   */
  const riser = (ncx: number, ncy: number, east: boolean, drop: number, c: readonly number[]): void => {
    const xLo = east ? ncx : ncx - HALF_W;
    const xHi = east ? ncx + HALF_W : ncx;
    const i0 = Math.max(0, Math.floor((xLo - rect.x) / texel) - 1);
    const i1 = Math.min(width - 1, Math.ceil((xHi - rect.x) / texel) + 1);
    const j0 = Math.max(0, Math.floor((ncy + HALF_H - rect.y) / texel) - 1);
    const j1 = Math.min(height - 1, Math.ceil((ncy + 2 * HALF_H + drop - rect.y) / texel) + 1);
    for (let i = i0; i <= i1; i++) {
      const wx = rect.x + (i + 0.5) * texel;
      const edge = ncy + HALF_H + (east ? ncx + HALF_W - wx : wx - (ncx - HALF_W)) / 2;
      if (wx < xLo || wx > xHi) continue;
      for (let j = j0; j <= j1; j++) {
        const wy = rect.y + (j + 0.5) * texel;
        // A face is a surface, not a fog: its top and bottom are hard edges. A
        // feathered rim put a row of half-covered texels on the band over the
        // ground in front, and against a colour that differs — grass over water,
        // grass over the lighter terrace below — every tile of the contour was a
        // dark dot: the dotted lines that quilted the map (s90).
        if (wy < edge || wy > edge + drop) continue;
        blend(i, j, c, 1);
      }
    }
  };

  const row = (d: number, x0: number, x1: number, visit: (tile: Tile) => void): void => {
    for (let x = x0; x <= x1; x++) {
      const tile = tiles[(d - x) * CHUNK + x];
      if (tile) visit(tile);
    }
  };
  const depths = 2 * (CHUNK - 1);
  for (let d = 0; d <= depths; d++) {
    const x0 = Math.max(0, d - CHUNK + 1);
    const x1 = Math.min(CHUNK - 1, d);
    row(d, x0, x1, (tile) => {
      const level = surfaceOf(tile);
      diamond(isoX(tile.x, tile.y), isoY(tile.x, tile.y, level), level);
    });
    // The risers of the row behind hang over this row's ground — the depth the
    // play band gives a wall (`(x + y + 1) · DEPTH_PER_TILE`), so a terrace is
    // never covered by the cliff it looks down at.
    const behind = d - 1;
    if (behind < 0) continue;
    row(behind, Math.max(0, behind - CHUNK + 1), Math.min(CHUNK - 1, behind), (tile) => {
      const surface = surfaceOf(tile);
      const ncx = isoX(tile.x, tile.y);
      const ncy = isoY(tile.x, tile.y, surface);
      // The face is ground too: fire chars it and the ash lies over it, or a
      // scar would be crossed by bright green cliffs that the fire somehow
      // missed (s90 — a terrace inside a burnt meadow came out as a streak of
      // fresh green through the ash).
      const ground = groundAt(ncx, ncy + HALF_H, surface);
      // The riser is measured on the *surface*, as the play band measures it: a
      // lake's sheet is level, so the ground level of its bed must not fence the
      // water with banks on every terrace of the bed under it.
      const right = surface - (tile.edgeRightLevel ?? surface);
      const left = surface - (tile.edgeLeftLevel ?? surface);
      // Every step is painted, one level included: a raised tile is lifted off
      // the ground behind it, and the band between the two is a hole in the
      // picture if nothing fills it. What a one-level step must *look* like is
      // the ground above it (`faceTone` answers the ground's own tone for one
      // level), so it fills the band and vanishes.
      if (right > 0) riser(ncx, ncy, true, right * LEVEL_PX, faceColour(ground, right, tile));
      if (left > 0) riser(ncx, ncy, false, left * LEVEL_PX, faceColour(ground, left, tile));
    });
  }

  return { x: rect.x, y: rect.y, width, height, texel, data: out };
}

/**
 * What the fire took: the same two moves the ground's own tint makes
 * (`groundTint`) — the colour is multiplied by what is left of it, then pushed
 * warm by as much as was lost. A riser keeps the tone of the ground it belongs
 * to: fire chars the surface, and a cliff is not a sheet of ash.
 */
function charred(c: readonly number[], keep: number): [number, number, number] {
  if (keep >= 1) return [c[0], c[1], c[2]];
  const warm = charWarmth(keep);
  return [
    Math.min(255, c[0] * keep * (1 + warm)),
    Math.min(255, c[1] * keep),
    Math.min(255, c[2] * keep * (1 - warm * 0.6)),
  ];
}

/** The tone of a riser, from the same rule the wall sprites use. */
function faceColour(c: readonly number[], levels: number, tile: Tile): [number, number, number] {
  const k = faceTone(255, levels, tile.paint) / 255;
  return [c[0] * k, c[1] * k, c[2] * k];
}

/**
 * The palette entry a tile is painted from in the strategic band, by the role it
 * plays there: a bed under water, the earth a hand laid, a canopy, a boulder, a
 * snowfield, or the ground's own mid tone — for a given biome. It is asked twice
 * per tile at most (its own biome and the one the ecotone mixes in), so the rule
 * that picks the role lives here and not in two copies that could drift.
 */
function overviewHex(tile: Tile, biome: BiomeId): { hex: string; boost: number } {
  if (tile.water) {
    // A bed's colour is a depth, not a biome: the same water whichever coast.
    return { hex: waterHex(tile), boost: 1 };
  }
  if (tile.earth) {
    // The earth a hand laid, in the same palette the tile art is painted from: a
    // causeway is visible from the overview, not only from the play zoom.
    return { hex: MATERIALS[tile.earth].ground[1], boost: 1 };
  }
  if (tile.tree) {
    // Canopy, not a forest-coloured tile: the darkest ground ramp of the biome is
    // what a wood looks like from above.
    return { hex: BIOMES[biome].ground[2], boost: 1.06 };
  }
  if (tile.rock) return { hex: BIOMES[biome].wall[2], boost: 1.12 };
  if (biome === 'snow' || biome === 'glacier') return { hex: BIOMES[biome].minimap, boost: 1.04 };
  return { hex: BIOMES[biome].ground[1], boost: 1 };
}

/**
 * The colour of one tile: biome, water, canopy or rock, then the sun's hillshade
 * and the slow tonal field — the same sun and the same palette as the tiles.
 */
function shadeTile(tile: Tile, light: MapLight): [number, number, number] {
  const own = overviewHex(tile, tile.biome);
  let c = rgb(own.hex);
  let boost = own.boost;
  // The ecotone, in the same rule as the play band: the neighbour's ground mixed
  // into this one's at the share of the window around it (`Tile.ecotone`). At
  // 10 % a tile is one texel and the band is two, but a strategic map that drew
  // a biome border as a ruled line while the play band drew a gradient would be
  // the same world contradicted by its own picture.
  if (tile.ecotone && !tile.water && !tile.earth) {
    const other = overviewHex(tile, tile.ecotone.biome);
    const o = rgb(other.hex);
    const w = tile.ecotone.weight;
    c = [c[0] + (o[0] - c[0]) * w, c[1] + (o[1] - c[1]) * w, c[2] + (o[2] - c[2]) * w];
    boost = own.boost + (other.boost - own.boost) * w;
  }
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

/** The colour at a texel of a painted chunk map, in screen-agnostic terms. */
export function texelAt(map: ChunkMap, i: number, j: number): [number, number, number, number] {
  const p = (j * map.width + i) * 4;
  return [map.data[p], map.data[p + 1], map.data[p + 2], map.data[p + 3]];
}
