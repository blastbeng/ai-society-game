import { BaseTexture, Rectangle, SCALE_MODES, Texture } from 'pixi.js';
import {
  BIOMES, BIOME_LIST, MATERIALS, MATERIAL_IDS, ROCK_VARIANTS, TREE_VARIANTS,
  type BiomeDef, type BiomeId, type MaterialId, type TreeSpecies,
} from '@ais/world';
import { LEVEL_PX, SPRITE_H, SPRITE_W, TILE_H, TILE_PAD, TILE_W } from './iso';
import { TREE_FIT, TREE_SPECIMENS, treeFrame } from './flora';
import { CLOUD, cloudAlphaAt, fogAlphaAt, shadowAlphaAt } from './clouds';
import {
  BOULDER_CX, BOULDER_FRAME, BOULDER_H, BOULDER_W, PEBBLE_FRAME, PEBBLE_SCALE, ROCK_SHADOW_FRAME,
  boulderBaseShift, boulderFootprint, boulderOutline,
} from './boulder';
import {
  canvas, hardParallelogramMask, jaggedTriangle, mix, mulberry32, organicDiamondMask, rgba, shade, softBlob, speckle, stroke,
} from './paint';
import { faceOf } from './face';

/**
 * The entire visible art set is painted here, deterministically, from the same
 * palette the simulation uses. Nothing is loaded from a CDN and nothing is
 * hand-placed: it is a small asset pipeline, run once at startup, into three
 * sprite atlases that the WebGL2 batch draws in a handful of draw calls.
 */

/** Frame of a baked crown footprint. Square, centred on the trunk. */
export const SHADOW_FRAME = 64;

/**
 * The species whose crowns are baked twice, once with snow on them.
 *
 * It is a fact about the plant — the evergreens and the broadleaves keep a
 * surface that snow can lie on — not a biome table: a pine in a warm valley
 * still has its snowy frame baked, it simply never asks for it.
 */
const SNOWY_SPECIES: readonly TreeSpecies[] = ['pine', 'broadleaf', 'birch', 'juniper', 'mangrove'];
/** Radius of the baked footprint inside its frame, in texels. */
export const SHADOW_RADIUS = 27;

interface Item {
  name: string;
  w: number;
  h: number;
  c: HTMLCanvasElement;
}

class AtlasBuilder {
  items: Item[] = [];

  add(name: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): void {
    const { c, ctx } = canvas(w, h);
    draw(ctx);
    this.items.push({ name, w, h, c });
  }

  build(width: number, height: number): Map<string, Texture> {
    const positions = new Map<string, { x: number; y: number }>();
    const sorted = [...this.items].sort((a, b) => b.h - a.h || b.w - a.w || a.name.localeCompare(b.name));
    const pad = 3;
    const master = document.createElement('canvas');
    master.width = width;
    master.height = height;
    const ctx = master.getContext('2d')!;
    let x = pad;
    let y = pad;
    let shelf = 0;
    for (const item of sorted) {
      if (x + item.w + pad > width) {
        x = pad;
        y += shelf + pad;
        shelf = 0;
      }
      if (y + item.h + pad > height) {
        // Deterministic diagnostic instead of silently losing art.
        console.error(`atlas overflow: ${item.name}`);
        continue;
      }
      ctx.drawImage(item.c, x, y);
      positions.set(item.name, { x, y });
      x += item.w + pad;
      shelf = Math.max(shelf, item.h);
    }
    const base = new BaseTexture(master);
    base.scaleMode = SCALE_MODES.NEAREST;
    const byName = new Map(sorted.map((i) => [i.name, i] as const));
    const textures = new Map<string, Texture>();
    for (const [name, p] of positions) {
      const item = byName.get(name)!;
      textures.set(name, new Texture(base, new Rectangle(p.x, p.y, item.w, item.h)));
    }
    if (import.meta.env.DEV) {
      (window as unknown as Record<string, unknown>).__atlas = { master, positions };
    }
    return textures;
  }
}

// ---------------------------------------------------------------------------
// Ground
// ---------------------------------------------------------------------------

function drawGround(ctx: CanvasRenderingContext2D, def: BiomeDef, seed: number): void {
  const rnd = mulberry32(seed);
  // The variant carries *pattern*, never *tone*. It used to shift the whole
  // palette by `(variant − 4.5) · 0.012` and to mix 14 % straw into variants 8
  // and 9, and the variant is a low-frequency field quantised to ten values: the
  // result was a contour map of that field painted as a 10-step tone and a hard
  // straw edge, i.e. a quilt of diamonds across every field (measured 2026-12-02,
  // session 104: it survives with the whole lighting pass switched off). Warmth
  // and dryness are a *continuous* multiplier on the sprite now (`Tile.dry`,
  // read by `world.ts`), so two neighbouring tiles can differ by a fraction of a
  // degree instead of by one of ten steps.
  const tone = 0;
  const base = shade(def.ground[0], tone);
  const light = shade(def.ground[1], tone);
  const dark = shade(def.ground[2], tone);
  ctx.save();
  // The canvas is painted edge to edge and the diamond is cut by the organic
  // mask below. Clipping to the diamond here would leave the one-pixel overlap
  // band of the mask transparent-black: a dark grid over the whole world.
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, SPRITE_W, SPRITE_H);

  // Broad, soft patches break up the flat colour without creating a checkerboard.
  for (let i = 0; i < 6; i++) {
    softBlob(ctx, rnd() * SPRITE_W, rnd() * SPRITE_H, 9 + rnd() * 17, 4 + rnd() * 9, rnd() < 0.5 ? light : dark, 0.1 + rnd() * 0.07);
  }
  speckle(ctx, rnd, 150, [light, dark], 0.32, 1, SPRITE_W, SPRITE_H);

  const grass = ['grassland', 'meadow', 'forest', 'rainforest', 'taiga', 'tundra', 'wetland', 'prairie', 'steppe', 'savanna'].includes(def.id);
  if (grass) {
    // Grass blades, slightly leaning; a painted meadow rather than a green carpet.
    for (let i = 0; i < 46; i++) {
      const x = rnd() * SPRITE_W;
      const y = rnd() * SPRITE_H;
      const len = 2 + rnd() * 3.4;
      const lean = (rnd() - 0.5) * 2.4;
      stroke(ctx, [[x, y], [x + lean, y - len]], rnd() < 0.55 ? light : dark, 1, 0.4);
    }
    if (def.flowerChance > 0.1) {
      const petals = ['#f3d766', '#f6f3e6', '#e6a3bf', '#a9c4ea'];
      for (let i = 0; i < 1 + Math.floor(rnd() * 2); i++) {
        const x = TILE_PAD + 6 + rnd() * (TILE_W - 12);
        const y = TILE_PAD + 4 + rnd() * (TILE_H - 8);
        ctx.fillStyle = petals[Math.floor(rnd() * petals.length)];
        ctx.globalAlpha = 0.9;
        ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
        ctx.fillRect(Math.round(x - 1), Math.round(y - 1), 1, 1);
        ctx.globalAlpha = 1;
      }
    }
    if (def.id === 'forest' || def.id === 'taiga') {
      for (let i = 0; i < 20; i++) {
        const x = rnd() * SPRITE_W;
        const y = rnd() * SPRITE_H;
        stroke(ctx, [[x, y], [x + 1.5 + rnd() * 2, y + (rnd() - 0.5) * 2]], '#6d5a38', 1, 0.32);
      }
    }
  }

  if (def.id === 'beach' || def.id === 'desert' || def.id === 'colddesert' || def.id === 'badlands') {
    for (let i = 0; i < 8; i++) {
      const y = TILE_PAD + rnd() * TILE_H;
      const pts: [number, number][] = [];
      for (let k = 0; k <= 6; k++) pts.push([k * 12, y + Math.sin(k * 1.4 + rnd()) * 1.8]);
      stroke(ctx, pts, light, 1, 0.28);
    }
    speckle(ctx, rnd, 90, [dark, ...def.accent], 0.3, 1);
  }

  if (def.id === 'snow' || def.id === 'glacier' || def.snow > 0.5) {
    speckle(ctx, rnd, 140, ['#ffffff', '#c4d9e4', '#eaf4f5'], 0.55, 1);
    for (let i = 0; i < 5; i++) softBlob(ctx, rnd() * SPRITE_W, rnd() * SPRITE_H, 8 + rnd() * 12, 4 + rnd() * 6, '#aac4d2', 0.18);
  }

  if (def.id === 'alpine' || def.id === 'volcanic' || def.id === 'badlands' || def.id === 'steppe') {
    for (let i = 0; i < 22; i++) {
      const x = rnd() * SPRITE_W;
      const y = rnd() * SPRITE_H;
      ctx.fillStyle = rnd() < 0.5 ? light : dark;
      ctx.globalAlpha = 0.5;
      ctx.fillRect(Math.floor(x), Math.floor(y), 1 + Math.floor(rnd() * 2), 1);
      ctx.globalAlpha = 1;
    }
    for (let i = 0; i < 4; i++) {
      const x = TILE_PAD + rnd() * (TILE_W - 6);
      const y = TILE_PAD + rnd() * (TILE_H - 6);
      stroke(ctx, [[x, y], [x + 2 + rnd() * 4, y + 1 + rnd() * 2], [x + 3 + rnd() * 5, y + 2 + rnd() * 3]], dark, 1, 0.5);
    }
  }

  if (def.id === 'wetland') {
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = 'rgba(44,84,72,0.45)';
      ctx.beginPath();
      ctx.ellipse(TILE_PAD + 6 + rnd() * (TILE_W - 20), TILE_PAD + 4 + rnd() * (TILE_H - 16), 3 + rnd() * 5, 1 + rnd() * 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
  organicDiamondMask(ctx, SPRITE_W, SPRITE_H, TILE_PAD, seed);
}

/** How many frames of each substance's ground are baked (see `Art.earth`). */
export const EARTH_VARIANTS = 8;

/**
 * The ground a hand moved, painted as the substance it is.
 *
 * It is the same diamond, the same organic mask and the same roughness as
 * `drawGround` — a patch of laid earth must sit in the world, not on it — but the
 * palette comes from `MATERIALS` and the detail comes from the material's own
 * physics: sand ripples, gravel is a scatter of stones, clay dries into cracks,
 * peat is a mat of fibres, snow is crust with a blue hollow, ice is flat and
 * cracked. Nothing here names a place: it is what the substance looks like.
 */
function drawEarth(ctx: CanvasRenderingContext2D, id: MaterialId, variant: number, seed: number): void {
  const rnd = mulberry32(seed);
  const def = MATERIALS[id];
  const toned = (variant - (EARTH_VARIANTS - 1) / 2) / (EARTH_VARIANTS - 1) * 0.05;
  const base = shade(def.ground[0], toned);
  const light = shade(def.ground[1], toned);
  const dark = shade(def.ground[2], toned);
  ctx.save();
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, SPRITE_W, SPRITE_H);

  // Broad tonal patches first: every substance has damp and dry, packed and
  // loose, and a flat fill reads as a coloured tile instead of as ground.
  for (let i = 0; i < 5; i++) {
    softBlob(ctx, rnd() * SPRITE_W, rnd() * SPRITE_H, 8 + rnd() * 16, 4 + rnd() * 8, rnd() < 0.5 ? light : dark, 0.1 + rnd() * 0.08);
  }
  speckle(ctx, rnd, 120, [light, dark], 0.3, 1, SPRITE_W, SPRITE_H);

  if (id === 'sand') {
    // Wind ripples: long, shallow, and never parallel to the tile edge.
    for (let i = 0; i < 6; i++) {
      const y = TILE_PAD + rnd() * TILE_H;
      const pts: [number, number][] = [];
      for (let k = 0; k <= 8; k++) pts.push([k * 9, y + Math.sin(k * 0.9 + rnd() * 0.6) * 1.6]);
      stroke(ctx, pts, rnd() < 0.6 ? light : dark, 1, 0.22);
    }
  } else if (id === 'gravel' || id === 'rock') {
    // Stones, not specks: a scatter of little filled shapes with a lit top edge.
    const n = id === 'gravel' ? 26 : 16;
    for (let i = 0; i < n; i++) {
      const x = TILE_PAD + rnd() * TILE_W;
      const y = TILE_PAD + rnd() * TILE_H;
      const r = 1 + rnd() * (id === 'gravel' ? 1.8 : 2.6);
      ctx.fillStyle = rnd() < 0.5 ? light : dark;
      ctx.globalAlpha = 0.55 + rnd() * 0.3;
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.6, rnd() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (id === 'rock') {
      // Cracks: a bedrock surface is fractured, not sanded.
      for (let i = 0; i < 3; i++) {
        const x = TILE_PAD + rnd() * TILE_W;
        const y = TILE_PAD + rnd() * TILE_H;
        const pts: [number, number][] = [[x, y]];
        for (let k = 1; k <= 4; k++) pts.push([x + k * (2 + rnd() * 3), y + (rnd() - 0.5) * 5]);
        stroke(ctx, pts, dark, 1, 0.45);
      }
    }
  } else if (id === 'clay' || id === 'silt') {
    // A clay flat cracks as it dries; silt keeps the fine grain of what settled.
    if (id === 'clay') {
      for (let i = 0; i < 4; i++) {
        const x = TILE_PAD + rnd() * TILE_W;
        const y = TILE_PAD + rnd() * TILE_H;
        stroke(ctx, [[x, y], [x + 3 + rnd() * 4, y + 2 + rnd() * 3], [x + 5 + rnd() * 4, y + 4 + rnd() * 4]], dark, 1, 0.4);
      }
    } else {
      speckle(ctx, rnd, 70, [light], 0.22, 1);
    }
  } else if (id === 'peat') {
    // A mat of fibres, pressed and dark.
    for (let i = 0; i < 24; i++) {
      const x = TILE_PAD + rnd() * TILE_W;
      const y = TILE_PAD + rnd() * TILE_H;
      stroke(ctx, [[x, y], [x + 2 + rnd() * 4, y - 1 + rnd() * 2]], rnd() < 0.5 ? light : dark, 1, 0.35);
    }
  } else if (id === 'snow') {
    speckle(ctx, rnd, 150, ['#ffffff', '#eaf4f5', '#c4d9e4'], 0.5, 1);
    for (let i = 0; i < 3; i++) softBlob(ctx, rnd() * SPRITE_W, rnd() * SPRITE_H, 9 + rnd() * 12, 4 + rnd() * 6, '#a9c2d1', 0.16);
  } else if (id === 'ice') {
    for (let i = 0; i < 3; i++) {
      const x = TILE_PAD + rnd() * TILE_W;
      const y = TILE_PAD + rnd() * TILE_H;
      stroke(ctx, [[x, y], [x + 4 + rnd() * 6, y + 1 + rnd() * 2], [x + 8 + rnd() * 6, y + (rnd() - 0.5) * 5]], '#f2fbfe', 1, 0.5);
    }
  } else {
    // Soil: crumbs of the top layer, the darkest and warmest of the earths.
    for (let i = 0; i < 18; i++) {
      const x = TILE_PAD + rnd() * TILE_W;
      const y = TILE_PAD + rnd() * TILE_H;
      ctx.fillStyle = rnd() < 0.5 ? light : dark;
      ctx.globalAlpha = 0.35;
      ctx.fillRect(Math.round(x), Math.round(y), 1 + Math.floor(rnd() * 2), 1);
      ctx.globalAlpha = 1;
    }
  }

  ctx.restore();
  organicDiamondMask(ctx, SPRITE_W, SPRITE_H, TILE_PAD, seed);
}

// ---------------------------------------------------------------------------
// Water
// ---------------------------------------------------------------------------

/**
 * Water tones are a ramp over the *water column*, not a ladder over the tiles.
 *
 * The sheet used to be baked in eight depth buckets and picked by the tile's
 * depth, which quantised the colour to the tile grid: every contour between two
 * buckets was drawn as the edge of a diamond, and a terraced bed laid a
 * patchwork of pale diamonds across the sea (`docs/verification/
 * water-tone-before.png`). Water colour is a property of the column of water,
 * so the tone is continuous and a tile is *tinted* towards its depth instead of
 * choosing a texture. Two tiles at the same depth are then the same water
 * whatever the grid says, and the step between two neighbours is the bed's own
 * gradient rather than an artefact of the bake.
 */
const WATER_SHALLOW: [string, string, string] = ['#2d8b9c', '#3698a4', '#54b4b1'];
const WATER_DEEP: [string, string, string] = ['#0f354a', '#143d54', '#1b475f'];

/** Depths of the tone curve, in metres. Fine in the shallows where the eye
 * reads the shore, coarse in the abyss where everything is one dark blue. The
 * curve is interpolated between them, never snapped to them. */
const WATER_DEPTH_STEPS = [0.35, 0.8, 1.6, 2.6, 4.5, 8, 16];

/**
 * Where a column of water `depth` metres deep sits on the tone curve, in [0,1].
 * The old bucket ladder read `depth <= step[i] → i / (buckets − 1)`; this is
 * the same curve with the steps interpolated instead of rounded, so a metre of
 * water is worth a metre of colour at every depth.
 */
export function waterDepthT(depth: number): number {
  if (!(depth > 0)) return 0;
  const last = WATER_DEPTH_STEPS.length - 1;
  if (depth >= WATER_DEPTH_STEPS[last]) return 1;
  let below = 0;
  for (let i = 0; i <= last; i++) {
    const step = WATER_DEPTH_STEPS[i];
    if (depth <= step) {
      const span = step - below;
      const within = span > 0 ? (depth - below) / span : 1;
      return (i + within) / (WATER_DEPTH_STEPS.length);
    }
    below = step;
  }
  return 1;
}

export function waterTones(t: number): [string, string, string] {
  const k = Math.pow(Math.max(0, Math.min(1, t)), 1.45);
  return [
    mix(WATER_SHALLOW[0], WATER_DEEP[0], k),
    mix(WATER_SHALLOW[1], WATER_DEEP[1], k),
    mix(WATER_SHALLOW[2], WATER_DEEP[2], k),
  ];
}

function hexRgb(hex: string): [number, number, number] {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

/** The body colour of water `t` along the curve, in 0..255 numbers. */
function waterBodyRgb(t: number): [number, number, number] {
  const k = Math.pow(Math.max(0, Math.min(1, t)), 1.45);
  const a = hexRgb(WATER_SHALLOW[1]);
  const b = hexRgb(WATER_DEEP[1]);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

/**
 * The tint that turns the baked sheet — painted at the shallowest tone — into
 * the water `depth` metres deep. Pixi tints multiply, so the bake is the
 * brightest end of the curve and the deep sea is that sheet darkened; one
 * texture per shore shape instead of one per depth, and a colour that moves
 * with the water instead of with the tile.
 */
export function waterTint(depth: number): number {
  const base = waterBodyRgb(0);
  const body = waterBodyRgb(waterDepthT(depth));
  const ch = (v: number, b: number): number => {
    if (!(b > 0)) return 255;
    return Math.max(0, Math.min(255, Math.round((255 * v) / b)));
  };
  return (ch(body[0], base[0]) << 16) | (ch(body[1], base[1]) << 8) | ch(body[2], base[2]);
}

function drawWater(
  ctx: CanvasRenderingContext2D,
  mask: number,
  /** How far the waterline retires inside the tile on land edges, in 3 px
   * steps (0..3). It comes from the elevation field: a tile whose bed is barely
   * below the surface is a wet flat, not a pool, and the shore has to move. */
  retreat: number,
  frame: number,
  seed: number,
): void {
  const rnd = mulberry32(seed);
  // The sheet is baked at the shallowest tone and the depth is a per-tile tint
  // (`waterTint`): the bake must not know the depth, or the depth would be
  // quantised by the number of textures in the atlas.
  const [deep, mid, light] = waterTones(0);
  const back = retreat * 3;
  ctx.save();
  // Painted full-bleed for the same reason as the ground: the organic diamond
  // mask needs colour under the pixels it keeps at the tile border, and it keeps
  // a ragged lip outside the diamond that the neighbouring tile draws over.
  // One flat body per tile plus soft patches: a per-tile diagonal gradient
  // would paint the whole sea as a grid of little gradients.
  ctx.fillStyle = mid;
  ctx.fillRect(0, 0, SPRITE_W, SPRITE_H);
  for (let i = 0; i < 5; i++) {
    softBlob(ctx, rnd() * SPRITE_W, rnd() * SPRITE_H, 12 + rnd() * 22, 5 + rnd() * 10, rnd() < 0.55 ? deep : light, 0.1 + rnd() * 0.1);
  }
  speckle(ctx, rnd, 60, [light, deep], 0.14, 1, SPRITE_W, SPRITE_H);

  // The sheet is deliberately quiet: caustic lines baked per tile would draw
  // a bright grid over the whole river. Movement comes from the global frame
  // swap and from the shore foam, not from per-tile doodles.
  const phase = frame * 1.35;
  ctx.globalAlpha = 0.12;
  for (let i = 0; i < 2; i++) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(TILE_PAD + 6 + i * 24 + Math.sin(phase + i) * 2, TILE_PAD + 14 + i * 4, 1, 1);
  }
  ctx.globalAlpha = 1;

  // Shores. A tile that touches land is not marked with a foam chevron on a
  // ruled diamond edge: the sheet itself retires from that edge by `back`
  // pixels (the shoreline the elevation field gives) and the mask below cuts it
  // on a noisy line, so two neighbouring tiles interleave instead of sharing a
  // stair. Sand is *not* painted here — the beach tile in front already spills
  // its own lip, and a sand wash inside the water turned every shallow tile into
  // a pale diamond.
  const edges: { bit: number; a: [number, number]; b: [number, number] }[] = [
    { bit: 1, a: [TILE_PAD + 32, TILE_PAD + 32], b: [TILE_PAD + 64, TILE_PAD + 16] },
    { bit: 2, a: [TILE_PAD, TILE_PAD + 16], b: [TILE_PAD + 32, TILE_PAD + 32] },
    { bit: 4, a: [TILE_PAD + 32, TILE_PAD], b: [TILE_PAD, TILE_PAD + 16] },
    { bit: 8, a: [TILE_PAD + 64, TILE_PAD + 16], b: [TILE_PAD + 32, TILE_PAD] },
  ];
  const wave = mulberry32(seed ^ 0x51a3);
  for (const e of edges) {
    if (!(mask & e.bit)) continue;
    const dx = e.b[0] - e.a[0];
    const dy = e.b[1] - e.a[1];
    const len = Math.hypot(dx, dy) || 1;
    // Outward normal: perpendicular to the edge, pointing away from the tile
    // centre (the centre is always on the land side of a shore edge).
    let nx = -dy / len;
    let ny = dx / len;
    const mx = (e.a[0] + e.b[0]) / 2 - (TILE_PAD + 32);
    const my = (e.a[1] + e.b[1]) / 2 - (TILE_PAD + 16);
    if (nx * mx + ny * my < 0) {
      nx = -nx;
      ny = -ny;
    }
    // Surf: a broken white line that follows the waterline, plus a couple of
    // flecks of foam. It is painted just inside the retreat, so it sits on the
    // water edge the mask will leave.
    for (let k = 0; k < 26; k++) {
      const t = (k + 0.5) / 26;
      const px = e.a[0] + dx * t - nx * (back + 1.5 + wave() * 1.6);
      const py = e.a[1] + dy * t - ny * (back + 1.5 + wave() * 1.6);
      if (wave() > 0.22) {
        ctx.globalAlpha = 0.3 + wave() * 0.45;
        ctx.fillStyle = '#eaf7f4';
        ctx.fillRect(Math.round(px), Math.round(py), 1, 1);
      }
      if (wave() > 0.86) {
        ctx.globalAlpha = 0.3;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(px + nx * 2), Math.round(py + ny * 2), 1, 1);
      }
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
  organicDiamondMask(ctx, SPRITE_W, SPRITE_H, TILE_PAD, seed ^ 0x2b71, back, mask);
}

// ---------------------------------------------------------------------------
// Faces: the substance below, the cover above
// ---------------------------------------------------------------------------

/**
 * The heights a body is baked at. The sprite is stretched to the exact terrace
 * difference, so a handful of tall frames keeps the single atlas small without
 * ever drawing a cliff at the wrong height.
 */
const WALL_HEIGHTS: number[] = [2, 3, 4, 6, 8, 12, 16, 24, 32, 48];
/** The width of every face frame; the sprites stand on the tile's south edge. */
const FACE_W = 32;
/** How far the cover hangs over a cut, in pixels, before its own dice. */
const BRIM_DEPTH = 8;

/**
 * A step of one terrace: the ground grading itself, drawn neutral.
 *
 * Nothing is drawn on it beyond the ramp. The lip, the tufts and the rock dashes
 * that used to sit here were the dotted sawtooth the eye picked out across a
 * whole meadow at 1x, and the ramp used to fall far enough to paint every
 * contour of a rolling field as a dark ribbon — a hedge maze with no hedges.
 * The tint is the cover's own colour (`coverTint`), so a meadow's bank is its
 * grass and a causeway's bank is the clay it was laid from.
 */
function drawBank(ctx: CanvasRenderingContext2D): void {
  const W = FACE_W;
  const H = LEVEL_PX;
  const totalH = H + 16;
  const topAt = (x: number): number => (x / W) * 16;
  for (let x = 0; x < W; x++) {
    const yTop = topAt(x);
    // A neutral ramp, white at the lip and about a tenth down at the base: the
    // tint can only darken its texture, so the lit lip is 255 and the rest is
    // relative to it.
    const g = ctx.createLinearGradient(0, yTop - 2, 0, yTop + H + 2);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.28, '#f2f2f2');
    g.addColorStop(1, '#e4e4e4');
    ctx.fillStyle = g;
    ctx.fillRect(x, yTop - 2, 1, H + 4);
  }
  hardParallelogramMask(ctx, W, totalH, 16, H);
}

/**
 * The body of a riser: the substance the cut exposes, in its own three tones
 * (`faceOf`), with the grain that substance breaks into.
 *
 * A cliff is a shadowed face — it sees half the sky — so it is painted from its
 * lit top down to a dark base, and the per-tile tint (`faceTone`) keeps it a
 * step below the ground it rises from.
 */
function drawBody(
  ctx: CanvasRenderingContext2D,
  material: MaterialId,
  levels: number,
  seed: number,
  mirror = 0,
): void {
  const { tones, grain } = faceOf(material);
  const W = FACE_W;
  const H = levels * LEVEL_PX;
  const totalH = H + 16;
  const rnd = mulberry32(seed);

  // The face is a parallelogram: its top edge is the isometric diagonal, so a
  // vertical gradient in texture space is sampled at a different phase in every
  // tile and turns each terrace joint into a dark wedge. Everything is painted
  // in face coordinates instead — `d` is the depth below the top edge, always
  // 0..H, whatever the slope.
  const topAt = (x: number): number => (x / W) * 16;
  // Two baked variants of every face: the same six stones cannot run along a
  // forty-tile terrace. The mirror only moves the *detail* along the face — the
  // silhouette stays put, or the face would be torn out of its tile.
  const flipX = (x: number): number => (mirror ? W - 1 - Math.floor(x) : Math.floor(x));
  const lit = shade(tones[1], 0.02);
  const dark = shade(tones[2], -0.06);
  const deep = shade(tones[2], -0.24);

  // The face is painted two pixels past the mask on both sides: the mask keeps a
  // two-pixel tolerance band to close the seams against the neighbouring tiles,
  // and an unpainted pixel there would come out pure black.
  const stops: [number, number][] = [[0, 0.1], [0.5, 0], [1, -0.34]];
  for (let x = 0; x < W; x++) {
    const yTop = topAt(x);
    const g = ctx.createLinearGradient(0, yTop - 2, 0, yTop + H + 2);
    for (const [t, v] of stops) g.addColorStop(t, shade(tones[0], v));
    ctx.fillStyle = g;
    ctx.fillRect(x, yTop - 2, 1, H + 4);
  }

  // A band across the whole face, following the slope: the unit every grain is
  // drawn in.
  const band = (d: number, h: number, colour: string, alpha: number): void => {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = colour;
    for (let x = 0; x < W; x++) {
      const px = flipX(x);
      ctx.fillRect(px, Math.round(topAt(px) + d), 1, Math.round(h));
    }
    ctx.globalAlpha = 1;
  };

  switch (grain) {
    case 'strata': {
      // Bedding planes: irregular shelves, each a lit top over its own shadow.
      for (let i = 0; i < 22; i++) {
        const x0 = Math.floor(rnd() * W * 0.4);
        const d = rnd() * H;
        const len = 10 + rnd() * (W - x0);
        const h = 1 + rnd() * (3 + H * 0.12);
        const pts: [number, number][] = [];
        for (let k = 0; k <= 4; k++) {
          const x = flipX(Math.min(W - 1, x0 + (len * k) / 4));
          pts.push([x, topAt(x) + d + (rnd() - 0.5) * 2]);
        }
        ctx.globalAlpha = 0.1 + rnd() * 0.16;
        ctx.fillStyle = rnd() < 0.55 ? lit : dark;
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
        for (let k = pts.length - 1; k >= 0; k--) ctx.lineTo(pts[k][0], pts[k][1] + h);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      // Fractures.
      for (let i = 0; i < 6; i++) {
        let x = 3 + rnd() * (W - 6);
        let d = rnd() * H * 0.75;
        const pts: [number, number][] = [];
        const n = 3 + Math.floor(rnd() * 4);
        for (let k = 0; k < n; k++) {
          const px = flipX(x);
          pts.push([px, topAt(px) + d]);
          x = Math.max(0, Math.min(W - 1, x + (rnd() - 0.5) * 4));
          d = Math.min(H - 1, d + 3 + rnd() * 8);
        }
        const px = flipX(x);
        pts.push([px, topAt(px) + d]);
        stroke(ctx, pts, deep, 1, 0.45);
      }
      break;
    }
    case 'pebbles': {
      // A mass of separate stones, each one a lit face over its own shadow.
      for (let i = 0; i < 34; i++) {
        const px = flipX(rnd() * W);
        const w = 1 + Math.floor(rnd() * 3);
        const h = 1 + Math.floor(rnd() * 2);
        ctx.globalAlpha = 0.14 + rnd() * 0.3;
        ctx.fillStyle = rnd() < 0.5 ? lit : dark;
        ctx.fillRect(px, Math.round(topAt(px) + rnd() * H), w, h);
        ctx.globalAlpha = 1;
      }
      // A few beds the mass settles into.
      for (let i = 0; i < 3; i++) band(rnd() * H, 1, deep, 0.12);
      break;
    }
    case 'ripples': {
      // Sand blows into ripples: shallow wave lines, loose grains between them.
      for (let i = 0; i < 16; i++) {
        const d = rnd() * H;
        const x0 = Math.floor(rnd() * W * 0.5);
        const len = 8 + rnd() * 20;
        ctx.globalAlpha = 0.1 + rnd() * 0.14;
        ctx.fillStyle = i % 2 ? lit : deep;
        for (let k = 0; k <= 8; k++) {
          const x = flipX(Math.min(W - 1, x0 + (len * k) / 8));
          const y = topAt(x) + d + Math.sin(k * 1.6 + i) * 1.2;
          ctx.fillRect(x, Math.round(y), 1, 1);
        }
        ctx.globalAlpha = 1;
      }
      for (let i = 0; i < 24; i++) {
        const px = flipX(rnd() * W);
        ctx.globalAlpha = 0.12 + rnd() * 0.16;
        ctx.fillStyle = rnd() < 0.5 ? lit : dark;
        ctx.fillRect(px, Math.round(topAt(px) + rnd() * H), 1, 1);
        ctx.globalAlpha = 1;
      }
      break;
    }
    case 'laminations': {
      // Silt settles in laminae: fine, even, almost horizontal shelves.
      let d = 0;
      let i = 0;
      while (d < H) {
        band(d, 1 + (i % 3 === 0 ? 1 : 0), i % 2 ? dark : lit, 0.1 + (i % 4) * 0.02);
        d += 2 + rnd() * 3;
        i++;
      }
      break;
    }
    case 'cracks': {
      // Clay dries and parts: broad tonal sheets, thin layers, and the desiccation
      // cracks that open down them. The layers are what keep the cracks from
      // reading as a row of planks: without them nine near-vertical lines on a
      // tall face were a fence.
      for (let i = 0; i < 4; i++) band(rnd() * H, 3 + rnd() * 6, i % 2 ? lit : dark, 0.08);
      for (let i = 0; i < 8; i++) band(rnd() * H, 1, i % 2 ? lit : dark, 0.06 + rnd() * 0.05);
      for (let i = 0; i < 5; i++) {
        let x = 2 + rnd() * (W - 4);
        let d = rnd() * H * 0.5;
        const pts: [number, number][] = [];
        const n = 2 + Math.floor(rnd() * 3);
        for (let k = 0; k < n; k++) {
          const px = flipX(x);
          pts.push([px, topAt(px) + d]);
          x = Math.max(0, Math.min(W - 1, x + (rnd() - 0.5) * 7));
          d = Math.min(H - 1, d + 3 + rnd() * 7);
        }
        const px = flipX(x);
        pts.push([px, topAt(px) + d]);
        stroke(ctx, pts, deep, 1, 0.35 + rnd() * 0.2);
      }
      break;
    }
    case 'crumb': {
      // Soil crumbles: crumbs everywhere, and the hairs of what grew in it.
      for (let i = 0; i < 46; i++) {
        const px = flipX(rnd() * W);
        ctx.globalAlpha = 0.1 + rnd() * 0.22;
        ctx.fillStyle = rnd() < 0.5 ? lit : deep;
        ctx.fillRect(
          px,
          Math.round(topAt(px) + rnd() * H),
          1 + Math.floor(rnd() * 2),
          1 + Math.floor(rnd() * 2),
        );
        ctx.globalAlpha = 1;
      }
      for (let i = 0; i < 8; i++) {
        const x = Math.floor(rnd() * W);
        const d = rnd() * H * 0.7;
        const n = 3 + Math.floor(rnd() * 8);
        ctx.globalAlpha = 0.28 + rnd() * 0.2;
        ctx.fillStyle = deep;
        for (let k = 0; k < n; k++) {
          const px = flipX(x + (rnd() - 0.5) * 2);
          ctx.fillRect(px, Math.round(topAt(px) + d + k), 1, 1);
        }
        ctx.globalAlpha = 1;
      }
      break;
    }
    case 'fibres': {
      // Peat is a mat of fibres: vertical streaks, dark and light in turn.
      for (let i = 0; i < 26; i++) {
        const px = flipX(rnd() * W);
        const h = 2 + Math.floor(rnd() * 7);
        ctx.globalAlpha = 0.14 + rnd() * 0.2;
        ctx.fillStyle = rnd() < 0.5 ? lit : deep;
        ctx.fillRect(px, Math.round(topAt(px) + rnd() * H), 1, h);
        ctx.globalAlpha = 1;
      }
      break;
    }
    case 'drifts': {
      // Snow lies in drifts: long shallow arcs, white against its own shadow.
      for (let i = 0; i < 12; i++) {
        const d = rnd() * H;
        const x0 = Math.floor(rnd() * W * 0.4);
        const len = 12 + rnd() * 20;
        ctx.globalAlpha = 0.16 + rnd() * 0.2;
        ctx.fillStyle = i % 3 === 0 ? dark : '#ffffff';
        for (let k = 0; k <= 10; k++) {
          const x = flipX(Math.min(W - 1, x0 + (len * k) / 10));
          const y = topAt(x) + d + Math.sin((k / 10) * Math.PI) * 2;
          ctx.fillRect(x, Math.round(y), 1, 1);
        }
        ctx.globalAlpha = 1;
      }
      break;
    }
    case 'sheen': {
      // Ice shows its sheen and its fractures: slanted light, pale cracks.
      for (let i = 0; i < 6; i++) {
        const x0 = Math.floor(rnd() * W);
        const d = rnd() * H * 0.6;
        const len = 10 + rnd() * 20;
        ctx.globalAlpha = 0.12 + rnd() * 0.14;
        ctx.fillStyle = shade(tones[1], 0.3);
        for (let k = 0; k < len; k++) {
          const px = flipX(x0 + k * 0.25);
          ctx.fillRect(px, Math.round(topAt(px) + d + k), 2, 1);
        }
        ctx.globalAlpha = 1;
      }
      for (let i = 0; i < 4; i++) {
        let x = 2 + rnd() * (W - 4);
        let d = rnd() * H * 0.5;
        const pts: [number, number][] = [];
        for (let k = 0; k < 4; k++) {
          const px = flipX(x);
          pts.push([px, topAt(px) + d]);
          x = Math.max(0, Math.min(W - 1, x + (rnd() - 0.5) * 5));
          d = Math.min(H - 1, d + 3 + rnd() * 6);
        }
        stroke(ctx, pts, shade(tones[2], -0.2), 1, 0.35);
      }
      break;
    }
  }

  // Contact shadow along the base of the face, in face coordinates too: a cliff
  // grounds itself with it.
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = '#101a0c';
  for (let x = 0; x < W; x++) ctx.fillRect(x, topAt(x) + H - 2, 1, 2);
  ctx.globalAlpha = 1;
  hardParallelogramMask(ctx, W, totalH, 16, H);
}

/**
 * The cover hanging over a cut, drawn neutral and tinted with the cover's own
 * colour: a meadow over its scarp, clay over a causeway of clay, white over
 * snow. Two or three pixels of it and no more — it used to be four to seven
 * pixels deep with one more every third column, which is the ladder of pale
 * dashes that followed every contour of the map and read as a rope laid on the
 * meadow at every hour.
 *
 * No mask: the frame is *only* the brim, and `hardParallelogramMask` forces the
 * rest of the frame opaque, which here would be a block of black.
 */
function drawBrim(ctx: CanvasRenderingContext2D, seed: number, mirror = 0): void {
  const W = FACE_W;
  const topAt = (x: number): number => (x / W) * 16;
  const flipX = (x: number): number => (mirror ? W - 1 - Math.floor(x) : Math.floor(x));
  const rnd = mulberry32(seed);
  const lip = 2 + Math.round(rnd() * 1);
  for (let x = 0; x < W; x++) {
    const px = flipX(x);
    // The band is white so the tint is exactly the cover's own colour; the dice
    // is in brightness, so a long brim is not a ruled line.
    ctx.fillStyle = shade('#ffffff', -rnd() * 0.06);
    ctx.fillRect(px, topAt(px), 1, lip + (x % 4 === 0 ? 1 : 0));
  }
  // Clumps hanging over the edge, darker than the band: a tuft is the shaded
  // side of whatever the cover is, grass or clay or snow.
  for (let i = 0; i < 9; i++) {
    const px = flipX(rnd() * W);
    ctx.globalAlpha = 0.45 + rnd() * 0.4;
    ctx.fillStyle = shade('#ffffff', -(0.26 + rnd() * 0.14));
    ctx.fillRect(
      px,
      Math.round(topAt(px) + lip + rnd() * 3),
      1 + Math.floor(rnd() * 2),
      2 + Math.floor(rnd() * 3),
    );
    ctx.globalAlpha = 1;
  }
}

// ---------------------------------------------------------------------------
// Trees and props
// ---------------------------------------------------------------------------

/**
 * One clump of crown, drawn as a smooth closed curve through its lobes.
 *
 * The straight chords between unevenly-spaced points it used to draw were the
 * angular "low-poly" edge of every canopy — and at dusk, when the crown falls
 * to a dark silhouette, that edge read as zig-zag ribbons. A closed
 * Catmull-Rom path keeps the lobes but rounds the joins, so the canopy is an
 * organic mass by day and a soft mass against the sky-line at dusk.
 */
function leafyBlob(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rnd: () => number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  const n = 11;
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 0.84 + rnd() * 0.24;
    pts.push([x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]);
  }
  ctx.moveTo((pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2);
  for (let i = 0; i < n; i++) {
    const p0 = pts[i];
    const p1 = pts[(i + 1) % n];
    ctx.quadraticCurveTo(p0[0], p0[1], (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2);
  }
  ctx.closePath();
  ctx.fill();
}

/**
 * The trunk of a tree, from the frame floor up to `top`, with its roots.
 *
 * Every measurement here is a fraction of the frame, so the same drawing holds
 * whether the frame is 50 px (a young pine) or 300 px (an old one): that is what
 * lets one species be a population of ages instead of a row of clones.
 */
function trunkShell(ctx: CanvasRenderingContext2D, cx: number, h: number, top: number, half: number): void {
  const floor = h - 1;
  const w = Math.max(2, half * 2);
  ctx.fillStyle = '#4a3424';
  ctx.fillRect(cx - half, top, w, floor - top);
  ctx.fillStyle = '#6b4c31';
  ctx.fillRect(cx - half, top, Math.max(1, w * 0.32), floor - top);
  ctx.fillStyle = '#332216';
  ctx.fillRect(cx + half - Math.max(1, w * 0.26), top, Math.max(1, w * 0.26), floor - top);
  // Roots: a flare where the stem meets the ground, never a crossbar. The old
  // flare was 4.6 trunk-widths wide, so a mature tree stood on a thin dark bar
  // that stuck out on both sides of its own trunk.
  const root = Math.max(1, Math.round(h * 0.012));
  ctx.fillRect(cx - half * 1.55, floor - root, half * 3.1, root);
  ctx.fillRect(cx - half * 1.1, floor - root * 2, half * 2.2, Math.max(1, Math.round(root * 0.8)));
}

/**
 * Which painter draws a species. Species are physical, not a label of content.
 *
 * Exported for the contact sheet (`scripts/flora-sheet.mjs`): the art gate has to
 * be able to see every life form at the size the map draws it, without a world.
 */
export function drawTree(
  ctx: CanvasRenderingContext2D,
  species: TreeSpecies,
  variant: number,
  snowy: boolean,
  w: number,
  h: number,
  specimen = 0,
  cover: 'lush' | 'dry' = 'lush',
): void {
  // A crown that outgrows its frame is cut by a straight edge — a rectangle
  // sliced out of a canopy, which is what a player sees as a broken sprite.
  // Each painter lays its widest feature (a forked broadleaf, a wind-bent pine)
  // somewhat past the frame it is given, so the whole drawing is squeezed
  // horizontally by its own measured margin. The squeeze is about the trunk, so
  // the tree stays rooted where its foot is.
  const fit = TREE_FIT[species];
  ctx.save();
  if (fit !== 1) {
    ctx.translate(w / 2, 0);
    ctx.scale(fit, 1);
    ctx.translate(-w / 2, 0);
  }
  switch (species) {
    case 'pine': drawPine(ctx, variant, snowy, w, h, specimen); break;
    case 'broadleaf': drawBroadleaf(ctx, variant, snowy, w, h, specimen); break;
    case 'birch': drawBirch(ctx, variant, snowy, w, h, specimen); break;
    case 'palm': drawPalm(ctx, variant, w, h, specimen); break;
    case 'acacia': drawAcacia(ctx, variant, w, h, specimen); break;
    case 'juniper': drawJuniper(ctx, variant, snowy, w, h, specimen); break;
    case 'mangrove': drawMangrove(ctx, variant, w, h, specimen); break;
    case 'cactus': drawCactus(ctx, variant, w, h, specimen); break;
    case 'agave': drawAgave(ctx, variant, w, h, specimen); break;
    case 'dead': drawDeadTree(ctx, variant, w, h, specimen); break;
    default: drawShrub(ctx, variant, w, h, specimen, cover); break;
  }
  ctx.restore();
}


/**
 * One shelf of a conifer's crown: a smooth-topped triangle whose underside is
 * a row of scallops. The saw-edged zig-zag it replaces was fine at noon and
 * read as dark ribbon squiggles over the twilight ground — a fir's edge at
 * dusk is bitten, not slashed.
 */
function pineShelf(ctx: CanvasRenderingContext2D, cx: number, top: number, halfWidth: number, height: number, rnd: () => number, lobes = 5): void {
  ctx.beginPath();
  ctx.moveTo(cx + (rnd() - 0.5) * 2, top);
  // The two smooth flanks: light falls along them unbroken.
  ctx.quadraticCurveTo(cx + halfWidth * 0.62, top + height * 0.55, cx + halfWidth, top + height);
  ctx.lineTo(cx + halfWidth * 0.9, top + height);
  for (let i = 0; i < lobes; i++) {
    const t2 = (i + 1) / lobes;
    const t1 = 1 - t2;
    const px = cx + halfWidth * 0.9 * (t1 * 2 - 1 + 2 / lobes);
    const wx = cx + halfWidth * 0.9 * ((t1 + 1 / lobes) * 2 - 1 + 0);
    ctx.quadraticCurveTo(px, top + height + height * 0.16 * (0.6 + rnd() * 0.7), wx, top + height * (0.97 + rnd() * 0.05));
  }
  ctx.quadraticCurveTo(cx - halfWidth * 0.62, top + height * 0.55, cx, top + (rnd() - 0.5) * 2);
  ctx.closePath();
}

function drawPine(ctx: CanvasRenderingContext2D, variant: number, snowy: boolean, w: number, h: number, specimen: number): void {
  const rnd = mulberry32(7919 + variant * 131 + (snowy ? 7 : 0));
  const cx = w / 2;
  // Specimen 2 is the wind-tortured one: its trunk bends, its crown starts
  // late and thin. The bend is baked, never a transform — a skewed sprite is
  // how a straight tree was pretending to lean before.
  const bend = specimen === 2 ? (rnd() - 0.35) * w * 0.14 : 0;
  const bare = specimen === 2 ? 0.16 : 0;
  // Where the bare trunk ends and the crown begins. At 0.70 the cone sat on a
  // pole a third of the frame tall — a young fir looked like a lollipop, and a
  // stand of them like a row of them. A conifer carries its lowest shelves near
  // the ground; only the wind-tortured specimen keeps a long bare stem.
  const trunkTop = h * (0.80 + (variant % 3) * 0.03) * (1 - bare * 0.35);
  if (Math.abs(bend) < 1) {
    trunkShell(ctx, cx, h, trunkTop, Math.max(1, w * 0.042));
  } else {
    // A bent trunk: drawn along its own curve, root to crown.
    stroke(ctx, [[cx, h - 1], [cx + bend * 0.4, (h + trunkTop) * 0.62], [cx + bend, trunkTop]], '#4a3424', Math.max(2, w * 0.084), 1);
    stroke(ctx, [[cx - 1, h - 2], [cx + bend * 0.4 - 1, (h + trunkTop) * 0.62], [cx + bend - 1, trunkTop]], '#6b4c31', Math.max(1, w * 0.026), 1);
    // Roots on the bend's outside hold the tree against the lean.
    ctx.fillStyle = '#4a3424';
    ctx.fillRect(cx - Math.sign(bend) * w * 0.09, h - 2 - Math.max(1, h * 0.012), w * 0.1, Math.max(1, h * 0.012));
  }

  const deep = '#1f4527';
  const dark = '#295832';
  const mid = '#356b3b';
  const lite = '#4f8a48';
  const glow = '#77af62';
  // A young pine is a narrow spire, an old one a broad dark triangle — and a
  // specimen puts its own growth on the band: the layered fir carries wide,
  // sparse shelves from low on the trunk; the spire keeps its close narrow
  // stack; the wind-tree's shelves thin out with the bare trunk.
  const spread = (0.34 + (variant % 3) * 0.055 + rnd() * 0.04) * (specimen === 1 ? 1.22 : 1);
  const layers = specimen === 1 ? Math.max(4, 5 + (variant % 2)) : specimen === 2 ? 4 + (variant % 3) : 5 + (variant % 4);
  const crownTop = h * 0.02 * (specimen === 2 ? 2.2 : 1);
  const crownBottom = trunkTop + h * 0.06;
  for (let i = 0; i < layers; i++) {
    const t = layers === 1 ? 1 : i / (layers - 1);
    const top = crownTop + t * (crownBottom - crownTop) * 0.82;
    const half = w * spread * (0.16 + 0.84 * Math.pow(t, specimen === 1 ? 1.35 : 1)) * (specimen === 2 && i < 2 ? 0.72 : 1);
    const height = h * (0.19 - t * 0.06) + h * 0.05 * (specimen === 1 ? 0.75 : 1);
    const lcx = cx + bend * (1 - t) + (rnd() - 0.5) * w * 0.03;
    pineShelf(ctx, lcx, top, half, height, rnd, 4 + ((variant + i) % 3));
    ctx.fillStyle = i < layers * 0.4 ? mid : dark;
    ctx.fill();
    ctx.save();
    ctx.clip();
    // Left lit face.
    ctx.globalAlpha = 0.62;
    ctx.fillStyle = i < layers * 0.4 ? lite : mid;
    ctx.beginPath();
    ctx.moveTo(lcx - half, top + height);
    ctx.lineTo(lcx, top);
    ctx.lineTo(lcx + half * 0.05, top + height * 0.62);
    ctx.closePath();
    ctx.fill();
    // Right shadow face.
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = deep;
    ctx.beginPath();
    ctx.moveTo(lcx + half, top + height);
    ctx.lineTo(lcx, top);
    ctx.lineTo(lcx - half * 0.05, top + height * 0.6);
    ctx.closePath();
    ctx.fill();
    // Needles: fine flecks, spaced with the frame so a big tree is not a blur.
    ctx.globalAlpha = 0.5;
    const flecks = Math.round(18 + half * 1.6);
    for (let k = 0; k < flecks; k++) {
      const sx = lcx + (rnd() - 0.5) * half * 1.8;
      const sy = top + h * 0.01 + rnd() * height;
      ctx.fillStyle = rnd() < 0.45 ? glow : deep;
      ctx.fillRect(Math.round(sx), Math.round(sy), 1, 1 + Math.floor(rnd() * 2));
    }
    if (snowy) {
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = '#eef6f7';
      const caps = Math.round(8 + half * 0.9);
      for (let k = 0; k < caps; k++) {
        const sx = lcx - half + rnd() * half * 1.8;
        const sy = top + 1 + (Math.abs(sx - lcx) / Math.max(1, half)) * height * 0.82 + rnd() * 2;
        ctx.fillRect(Math.floor(sx), Math.floor(sy), 2 + Math.floor(rnd() * 3), 1);
      }
    }
    ctx.restore();
  }
  // A few needles on the trunk for depth.
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = dark;
  for (let i = 0; i < 10; i++) ctx.fillRect(cx - w * 0.08 + rnd() * w * 0.16, trunkTop + rnd() * h * 0.2, 1, 2);
  ctx.globalAlpha = 1;
}

/**
 * One crown of a broadleaf tree: a dark back ring, a mid ring and the lit
 * upper-left, then the flecks that keep big crowns from going flat. Called
 * once for a single-crowned tree, twice or thrice for the forked and the
 * tiered specimens — the clumps a real canopy breaks into.
 */
function broadleafCrown(
  ctx: CanvasRenderingContext2D,
  rnd: () => number,
  snowy: boolean,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
): void {
  const deep = '#22452a';
  const dark = '#2c5832';
  const mid = '#3a7039';
  const light = '#4f8a43';
  const glow = '#73a95a';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + rnd() * 0.5;
    const r = rx * (0.42 + rnd() * 0.46);
    leafyBlob(ctx, cx + Math.cos(a) * rx * 0.62, cy + ry * 0.2 + Math.sin(a) * ry * 0.62, r, r * 0.78, rnd, i % 3 === 0 ? dark : deep);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + rnd() * 0.4;
    const r = rx * (0.35 + rnd() * 0.4);
    leafyBlob(ctx, cx + Math.cos(a) * rx * 0.5, cy + Math.sin(a) * ry * 0.55, r, r * 0.84, rnd, i % 3 === 0 ? light : mid);
  }
  for (let i = 0; i < 5; i++) {
    const a = Math.PI * 0.9 + rnd() * Math.PI * 0.9;
    // The lit side is a scattering of leaves catching the sun, not one pale
    // disc in the middle of the crown — that disc read as a hole.
    const r = rx * (0.16 + rnd() * 0.22);
    leafyBlob(ctx, cx - rx * 0.34 + Math.cos(a) * rx * 0.46, cy - ry * 0.34 + Math.sin(a) * ry * 0.38, r, r * 0.85, rnd, i % 3 === 0 ? glow : light);
  }
  // Leaf flecks and a dark underside: the underside is soft — under a hard
  // black underbelly the whole tree went unreadable as soon as the hour tint
  // dipped.
  ctx.globalAlpha = 0.5;
  const flecks = Math.round(22 + rx * 2.4);
  for (let i = 0; i < flecks; i++) {
    const x = cx - rx + rnd() * rx * 2;
    const y = cy - ry + rnd() * ry * 2;
    const dx = (x - cx) / rx;
    const dy = (y - cy) / ry;
    if (dx * dx + dy * dy > 1) continue;
    ctx.fillStyle = rnd() < 0.5 ? glow : deep;
    ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
  }
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = dark;
  for (let i = 0; i < 6; i++) {
    const x = cx - rx * 0.6 + rnd() * rx * 1.2;
    const y = cy + ry * 0.55 + rnd() * ry * 0.4;
    ctx.fillRect(Math.round(x), Math.round(y), 2 + Math.floor(rnd() * 3), 2);
  }
  ctx.globalAlpha = 1;
  // Ragged rim. Three solid masses with clean arcs between them is what the
  // crown used to read as at 2x — a wedding cake, because every arc is a
  // boundary between two flat tones. A rim of leaf clusters, lit on the
  // upper-left and dark on the lower-right, puts leaves on that boundary.
  const clusters = Math.round(18 + rx * 1.5);
  for (let i = 0; i < clusters; i++) {
    const a = (i / clusters) * Math.PI * 2 + rnd() * 0.4;
    const rr = 0.82 + rnd() * 0.24;
    const px = cx + Math.cos(a) * rx * rr;
    const py = cy + Math.sin(a) * ry * rr * 0.96;
    const cr = 1 + rnd() * Math.max(1.1, rx * 0.1);
    const lit = Math.cos(a) < -0.2 && Math.sin(a) < 0.4;
    ctx.fillStyle = lit ? (rnd() < 0.45 ? glow : light) : (rnd() < 0.55 ? mid : dark);
    ctx.beginPath();
    ctx.arc(px, py, cr, 0, Math.PI * 2);
    ctx.fill();
  }
  // Leaves inside the mass too: two sizes of dab, dense enough that the tone
  // breaks up at 1x instead of reading as one flat green disc.
  const dabs = Math.round(30 + rx * 3);
  for (let i = 0; i < dabs; i++) {
    const a = rnd() * Math.PI * 2;
    const rr = Math.sqrt(rnd()) * 0.92;
    const px = cx + Math.cos(a) * rx * rr;
    const py = cy + Math.sin(a) * ry * rr;
    const up = (px - cx) * -0.6 + (py - cy) * -0.8;
    ctx.fillStyle = up > 0 ? (rnd() < 0.5 ? light : mid) : (rnd() < 0.5 ? dark : deep);
    const size = rnd() < 0.3 ? 2 : 1;
    ctx.fillRect(Math.round(px), Math.round(py), size, size);
  }
  if (snowy) {
    ctx.globalAlpha = 0.9;
    for (let i = 0; i < 18 + Math.round(rx * 1.3); i++) {
      const x = cx - rx * 0.8 + rnd() * rx * 1.6;
      const y = cy - ry * 0.9 + rnd() * ry * 0.8;
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      if (dx * dx + dy * dy > 1) continue;
      ctx.fillStyle = '#eef5f6';
      ctx.fillRect(Math.floor(x), Math.floor(y), 2 + Math.floor(rnd() * 4), 1);
    }
    ctx.globalAlpha = 1;
  }
}

function drawBroadleaf(ctx: CanvasRenderingContext2D, variant: number, snowy: boolean, w: number, h: number, specimen: number): void {
  const rnd = mulberry32(104729 + variant * 271 + (snowy ? 11 : 0));
  const cx = w / 2;
  // A broadleaf's crown reaches low: a ball on a stick was the other half of
  // the lollipop the wood used to be.
  const trunkTop = h * (0.64 + (variant % 3) * 0.035);
  trunkShell(ctx, cx, h, trunkTop, Math.max(1, w * 0.045));
  const spread = 0.38 + (variant % 3) * 0.04;
  if (specimen === 2) {
    // The spreading one forks low: two limbs carry two crowns side by side,
    // which is the whole difference between one oak and the next.
    stroke(ctx, [[cx, h - 2], [cx - w * 0.1, h * 0.62], [cx - w * spread * 0.7, h * 0.4]], '#4f3826', Math.max(2, w * 0.04), 1);
    stroke(ctx, [[cx, h - 2], [cx + w * 0.08, h * 0.6], [cx + w * spread * 0.72, h * 0.36]], '#4a3424', Math.max(2, w * 0.036), 1);
    broadleafCrown(ctx, rnd, snowy, cx - w * spread * 0.78, h * 0.3, w * 0.31, h * 0.21);
    broadleafCrown(ctx, rnd, snowy, cx + w * spread * 0.8, h * 0.27, w * 0.3, h * 0.2);
    return;
  }
  // Branches reaching into the crown, scaled with the tree.
  stroke(ctx, [[cx, h * 0.62], [cx - w * spread * 0.55, h * 0.48], [cx - w * spread * 0.85, h * 0.4]], '#4f3826', Math.max(2, w * 0.035), 1);
  stroke(ctx, [[cx, h * 0.58], [cx + w * spread * 0.55, h * 0.44], [cx + w * spread * 0.9, h * 0.36]], '#4f3826', Math.max(2, w * 0.028), 1);
  stroke(ctx, [[cx, h * 0.66], [cx + w * 0.14, h * 0.56]], '#4f3826', Math.max(1, w * 0.018), 1);
  if (specimen === 1) {
    // The tiered one: a broad lower crown and a growth pushing through its
    // top, the way a maturing tree reads from above.
    broadleafCrown(ctx, rnd, snowy, cx, h * 0.4, w * 0.4, h * 0.24);
    broadleafCrown(ctx, rnd, snowy, cx + w * 0.04, h * 0.2, w * 0.25, h * 0.15);
    return;
  }
  broadleafCrown(ctx, rnd, snowy, cx, h * 0.36, w * 0.46, h * 0.3);
}

function drawPalm(ctx: CanvasRenderingContext2D, variant: number, w: number, h: number, specimen: number): void {
  const rnd = mulberry32(15485863 + variant * 97);
  const cx = w * 0.46;
  // The trunk leans: no two palms in a grove point the same way, and a
  // specimen leans its own amount, from upright to the beach-drunk slant.
  const lean = ((variant % 3 - 1) * w * 0.1 + w * 0.06) * (specimen === 2 ? 1.6 : specimen === 1 ? 0.6 : 1);
  const crownX = cx + lean;
  const crownY = h * (0.14 + (variant % 3) * 0.03) + (specimen === 2 ? h * 0.04 : 0);
  ctx.save();
  ctx.strokeStyle = '#6a4a2c';
  ctx.lineWidth = Math.max(2, w * 0.075);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, h - 2);
  ctx.quadraticCurveTo(cx + lean * 0.4, h * 0.6, crownX, crownY);
  ctx.stroke();
  ctx.strokeStyle = '#8b653d';
  ctx.lineWidth = Math.max(1, w * 0.02);
  ctx.beginPath();
  ctx.moveTo(cx + 1, h - 4);
  ctx.quadraticCurveTo(cx + lean * 0.45, h * 0.6, crownX + 1, crownY + 2);
  ctx.stroke();
  const fronds = 7 + (variant % 3) + (specimen === 1 ? 2 : 0);
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * Math.PI * 2 + 0.2;
    const len = w * (0.34 + rnd() * 0.16);
    const ex = crownX + Math.cos(a) * len;
    const ey = crownY + Math.sin(a) * len * 0.55 + h * 0.02;
    ctx.strokeStyle = i % 2 ? '#2c6b35' : '#3c8642';
    ctx.lineWidth = Math.max(1.5, w * 0.03);
    ctx.beginPath();
    ctx.moveTo(crownX, crownY);
    ctx.quadraticCurveTo(crownX + Math.cos(a) * len * 0.5, crownY + Math.sin(a) * len * 0.2 - h * 0.03, ex, ey);
    ctx.stroke();
    ctx.lineWidth = 1;
    for (let k = 2; k < 8; k++) {
      const t = k / 8;
      const px = crownX + (ex - crownX) * t;
      const py = crownY + (ey - crownY) * t - Math.sin(t * Math.PI) * h * 0.03;
      ctx.strokeStyle = '#347a3b';
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + (rnd() - 0.5) * 3, py + 3 + rnd() * 4);
      ctx.stroke();
    }
  }
  // Coconuts: the one fruit a grove can be recognised by.
  ctx.fillStyle = '#6b5030';
  for (let i = 0; i < 3; i++) ctx.fillRect(crownX - 3 + i * 3, crownY + 2 + (i % 2), 2, 2);
  ctx.restore();
}

function drawDeadTree(ctx: CanvasRenderingContext2D, variant: number, w: number, h: number, specimen: number): void {
  const rnd = mulberry32(32452843 + variant * 71);
  const cx = w / 2;
  // The snag has three fates: stands straight, leans as it rots, or snapped
  // and forked. All three are one dead tree to the simulation and three
  // different silhouettes to the eye.
  const lean = specimen === 1 ? w * (0.16 + rnd() * 0.12) * (rnd() < 0.5 ? -1 : 1) : 0;
  const topX = cx + lean + w * 0.02;
  const topY = specimen === 2 ? h * 0.2 : h * 0.12;
  ctx.strokeStyle = '#5b5041';
  ctx.lineWidth = Math.max(2, w * 0.11);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, h - 2);
  if (lean) ctx.quadraticCurveTo(cx + lean * 0.3, h * 0.55, topX + w * 0.02, topY);
  else ctx.lineTo(topX + w * 0.02, topY);
  ctx.stroke();
  ctx.strokeStyle = '#6f6453';
  ctx.lineWidth = Math.max(1, w * 0.04);
  if (specimen === 2) {
    // The fork of the broken crown: two jagged limbs where the top gave way.
    for (const dir of [-1, 1]) {
      for (let i = 0; i < 2 + (variant % 2); i++) {
        const y = topY + rnd() * h * 0.2;
        const len = w * (0.18 + rnd() * 0.24);
        ctx.beginPath();
        ctx.moveTo(topX + w * 0.02, y);
        ctx.quadraticCurveTo(topX + dir * len * 0.5, y - h * 0.06, topX + dir * len, y - h * 0.1 - rnd() * h * 0.08);
        ctx.stroke();
      }
    }
  }
  const branches = 5 + (variant % 4) + (specimen === 1 ? -1 : 0);
  for (let i = 0; i < branches; i++) {
    const y = h * (0.14 + rnd() * 0.5);
    const dir = rnd() < 0.5 ? -1 : 1;
    const len = w * (0.16 + rnd() * 0.3);
    ctx.beginPath();
    ctx.moveTo(cx + lean * (1 - y / h) + w * 0.02, y);
    ctx.quadraticCurveTo(cx + lean * (1 - y / h) + dir * len * 0.5, y - h * 0.04, cx + lean * (1 - y / h) + dir * len, y - h * 0.07 - rnd() * h * 0.05);
    ctx.stroke();
  }
}

/**
 * Low scrub: a dome of leaves, a grassy clump, or a twiggy rest shape.
 *
 * The same three shapes grow in a meadow and in a steppe, so the painter is told
 * which palette it is painting: green leaves under a water surplus, sage and
 * straw under a deficit. That is the whole difference between the scrub of a
 * grassland and the scrub of a desert — not a different plant.
 */
function drawShrub(
  ctx: CanvasRenderingContext2D,
  variant: number,
  w: number,
  h: number,
  specimen: number,
  cover: 'lush' | 'dry' = 'lush',
): void {
  const rnd = mulberry32(49979687 + variant * 53);
  const cx = w / 2;
  const ground = h - 1;
  const dry = cover === 'dry';
  const dome = dry ? ['#5f6b3e', '#727c48', '#889060'] : ['#3d7a3b', '#4d8f45', '#5ba24f'];
  const blades = dry ? ['#a89a5e', '#bcae72', '#cbbd85'] : ['#4d7a35', '#639347', '#7da85a'];
  const pad = dry ? ['#77815a', '#657049'] : ['#4d8f45', '#3d7a3b'];
  if (specimen === 1) {
    // The grassy clump: blades fanning out of one root, no bush at all. A
    // heath is not only domes.
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = dry ? '#7b7148' : '#3a5f2c';
    ctx.beginPath();
    ctx.ellipse(cx, ground, w * 0.4, h * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    const clumpBlades = 11 + (variant % 4);
    for (let i = 0; i < clumpBlades; i++) {
      const x = cx + (rnd() - 0.5) * w * 0.62;
      const len = h * (0.4 + rnd() * 0.52);
      const leanX = (rnd() - 0.5) * w * 0.3;
      ctx.strokeStyle = blades[i % 3];
      ctx.lineWidth = Math.max(1, w * 0.035);
      ctx.beginPath();
      ctx.moveTo(x, ground);
      ctx.quadraticCurveTo(x + leanX * 0.3, ground - len * 0.6, x + leanX, ground - len);
      ctx.stroke();
    }
    return;
  }
  if (specimen === 2) {
    // The twiggy one: bare stems with the leaves carried in sparse pads, so a
    // stand of shrubs has rest shapes among the domes.
    const stems = 5 + (variant % 3);
    for (let i = 0; i < stems; i++) {
      const x = cx + (rnd() - 0.5) * w * 0.5;
      const tipX = x + (rnd() - 0.5) * w * 0.4;
      const tipY = ground - h * (0.5 + rnd() * 0.45);
      ctx.strokeStyle = '#59452e';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, ground);
      ctx.quadraticCurveTo((x + tipX) / 2, (ground + tipY) / 2, tipX, tipY);
      ctx.stroke();
      leafyBlob(ctx, tipX, tipY, w * (0.1 + rnd() * 0.08), h * (0.1 + rnd() * 0.1), rnd, pad[i % 2]);
    }
    return;
  }
  const blobs = 6 + (variant % 3) * 2;
  for (let i = 0; i < blobs; i++) {
    const x = cx + (rnd() - 0.5) * w * 0.7;
    const y = ground - h * (0.15 + rnd() * 0.5);
    leafyBlob(ctx, x, y, h * (0.16 + rnd() * 0.2), h * (0.13 + rnd() * 0.16), rnd, dome[i % 3]);
  }
  ctx.globalAlpha = 0.5;
  for (let i = 0; i < Math.round(10 + w * 0.3); i++) {
    ctx.fillStyle = dry ? (rnd() < 0.5 ? '#a8a678' : '#4a5134') : (rnd() < 0.5 ? '#82b86a' : '#28572c');
    ctx.fillRect(w * 0.1 + rnd() * w * 0.8, h * (0.2 + rnd() * 0.5), 1, 1);
  }
  ctx.globalAlpha = 1;
}

/**
 * A columnar cactus: a ribbed stem with arms, or a clump of low barrels.
 *
 * The desert's tree has no leaves at all, so it is drawn as what it is: a
 * column with vertical ribs, a lit flank and a shaded one, spines along both
 * silhouettes, and — on the tallest — the pale crown of flowers a saguaro keeps
 * for a few weeks of the year. Specimen 0 is a single stem, 1 an adult with two
 * arms, 2 a clump of young barrels: a desert floor is a population of ages, not
 * ten copies of one plant.
 */
function drawCactus(ctx: CanvasRenderingContext2D, variant: number, w: number, h: number, specimen: number): void {
  const rnd = mulberry32(15485863 + variant * 137);
  const cx = w * 0.5;
  const ground = h - 1;
  const skin = '#4a7440';
  const lite = '#7ea263';
  const dark = '#2c4a2c';
  const spine = '#d9d6a4';

  const column = (x: number, top: number, half: number): void => {
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.moveTo(x - half, ground);
    ctx.lineTo(x - half, top + half);
    ctx.quadraticCurveTo(x - half, top - half * 0.6, x, top - half * 0.6);
    ctx.quadraticCurveTo(x + half, top - half * 0.6, x + half, top + half);
    ctx.lineTo(x + half, ground);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = lite;
    ctx.fillRect(Math.round(x - half), Math.round(top + half), Math.max(1, Math.round(half * 0.45)), Math.round(ground - top - half));
    const dw = Math.max(1, Math.round(half * 0.4));
    ctx.fillStyle = dark;
    ctx.fillRect(Math.round(x + half - dw), Math.round(top + half), dw, Math.round(ground - top - half));
    // Ribs: the vertical folds a cactus reads by — faint enough to stay skin.
    ctx.strokeStyle = dark;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 1;
    for (let i = -1; i <= 1; i++) {
      const rx = Math.round(x + i * half * 0.5) + 0.5;
      ctx.beginPath();
      ctx.moveTo(rx, top + half * 1.1);
      ctx.lineTo(rx, ground);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Spines: one pale texel every few pixels down both edges.
    const step = Math.max(2, Math.round(h * 0.035));
    for (let y = top + half; y < ground - 2; y += step) {
      ctx.fillStyle = spine;
      ctx.fillRect(Math.round(x - half) - 1, Math.round(y), 1, 1);
      ctx.fillRect(Math.round(x + half), Math.round(y + 1), 1, 1);
    }
  };

  if (specimen === 2) {
    // A clump of barrels: three ribbed pads of different ages, each carrying its
    // own ring of flowers — how a young stand begins.
    const pads: Array<[number, number, number, number]> = [
      [cx - w * 0.17, ground - h * 0.16, w * 0.19, h * 0.17],
      [cx + w * 0.15, ground - h * 0.13, w * 0.16, h * 0.14],
      [cx - w * 0.01, ground - h * 0.24, w * 0.13, h * 0.2],
    ];
    for (const [px, py, rx, ry] of pads) {
      ctx.fillStyle = skin;
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, 0, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, 0, Math.PI, 0);
      ctx.clip();
      ctx.strokeStyle = dark;
      ctx.globalAlpha = 0.4;
      ctx.lineWidth = 1;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(px + i * rx * 0.32, py);
        ctx.lineTo(px + i * rx * 0.32, py - ry);
        ctx.stroke();
      }
      ctx.restore();
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = lite;
      ctx.beginPath();
      ctx.ellipse(px - rx * 0.35, py - ry * 0.5, rx * 0.3, ry * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#e8d477';
      ctx.fillRect(Math.round(px - 1), Math.round(py - ry - 1), 2, 2);
    }
    return;
  }

  const half = Math.max(2, w * 0.13);
  const top = h * (specimen === 1 ? 0.05 : 0.1);
  if (specimen === 1) {
    // Two arms: out, then up — the elbows of an adult saguaro.
    const arm = (dir: 1 | -1, y: number, length: number, rise: number): void => {
      const ax = cx + dir * (half + length);
      ctx.strokeStyle = skin;
      ctx.lineWidth = half * 1.45;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx + dir * half * 0.5, y);
      ctx.quadraticCurveTo(cx + dir * (half + length * 0.75), y + half * 0.3, ax, y - rise * 0.4);
      ctx.lineTo(ax, y - rise);
      ctx.stroke();
      ctx.strokeStyle = lite;
      ctx.lineWidth = Math.max(1, half * 0.45);
      ctx.beginPath();
      ctx.moveTo(ax - dir * half * 0.32, y - rise + half * 0.9);
      ctx.lineTo(ax - dir * half * 0.32, y - rise * 0.55);
      ctx.stroke();
      ctx.fillStyle = spine;
      for (let k = 0; k < 3; k++) {
        ctx.fillRect(Math.round(ax - dir * half * 0.75), Math.round(y - rise + half * 0.7 + k * half * 0.8), 1, 1);
      }
    };
    arm(-1, h * 0.62, w * 0.17, h * 0.26);
    arm(1, h * 0.52, w * 0.14, h * 0.2);
  }
  column(cx, top, half);
  // The crown of flowers, at the tip of the tallest stem.
  ctx.fillStyle = '#efe19a';
  for (let i = 0; i < 3; i++) {
    ctx.fillRect(Math.round(cx - half * 0.5 + i * half * 0.5), Math.round(top - half * 0.78), 1, 2);
  }
  // A young offset at the foot: the new stem a cactus sends up beside itself.
  if (variant % 3 === 0) column(cx + w * 0.2, ground - h * 0.22 - rnd() * h * 0.08, Math.max(1, half * 0.6));
}

/**
 * A rosette succulent: thick leaves fanning from one point on the ground, a pale
 * horny edge and a dark spine at every tip, and — in one specimen — the tall
 * stalk of its flowering year, which is the tallest a rosette ever gets.
 */
function drawAgave(ctx: CanvasRenderingContext2D, variant: number, w: number, h: number, specimen: number): void {
  const rnd = mulberry32(49979687 + variant * 211);
  const cx = w / 2;
  const ground = h - 1;
  const leaves = 6 + (variant % 3);
  const tall = h * (specimen === 1 ? 0.62 : 0.82);
  const spread = w * 0.4;
  const skin = ['#6f8a63', '#829c73', '#5b7552'];
  // A rosette is read as a *mass* of thick blades fanning out of one root, not as
  // a wheel of spokes: each blade is a broad wedge, widest at the root, and the
  // blades overlap so the plant has a solid heart.
  for (let i = 0; i < leaves; i++) {
    const t = (i / Math.max(1, leaves - 1)) * 2 - 1;
    const ang = t * 1.15;
    const centre = 1 - Math.abs(t);
    const len = tall * (0.6 + 0.4 * centre);
    const tipX = cx + Math.sin(ang) * spread * (0.6 + 0.4 * Math.abs(t));
    const tipY = ground - len * Math.cos(ang * 0.42);
    const base = Math.max(2, w * 0.13);
    ctx.fillStyle = i % 2 ? skin[0] : skin[1];
    ctx.beginPath();
    ctx.moveTo(cx - base, ground);
    ctx.quadraticCurveTo(cx + (tipX - cx) * 0.25, ground - len * 0.72, tipX, tipY);
    ctx.quadraticCurveTo(cx + (tipX - cx) * 0.25 + base * 0.5, ground - len * 0.45, cx + base, ground);
    ctx.closePath();
    ctx.fill();
    // The horny edge along the upper side of the blade, and the pale spine that
    // ends it: a rosette's leaves are edged, not outlined.
    ctx.strokeStyle = '#c2cfa8';
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.moveTo(cx, ground - 1);
    ctx.quadraticCurveTo(cx + (tipX - cx) * 0.28, ground - len * 0.74, tipX, tipY);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#e6ead2';
    ctx.fillRect(Math.round(tipX), Math.round(tipY), 1, 1);
  }
  // The heart of the rosette: the youngest leaves, standing up out of the mass.
  ctx.fillStyle = skin[2];
  ctx.beginPath();
  ctx.ellipse(cx, ground - tall * 0.3, Math.max(1.5, w * 0.1), Math.max(1.5, h * 0.16), 0, 0, Math.PI * 2);
  ctx.fill();
  if (specimen === 2) {
    // The bloom: one stalk out of the middle of the rosette, with the candelabra
    // of flowers that ends the plant's life.
    const stalkTop = h * 0.06 + rnd() * h * 0.06;
    stroke(ctx, [[cx, ground - tall * 0.5], [cx + w * 0.02, stalkTop]], '#7d7d4a', Math.max(1, w * 0.028), 1);
    for (let i = 0; i < 6; i++) {
      const y = stalkTop + h * 0.035 + i * h * 0.03;
      const dir = i % 2 ? 1 : -1;
      const len = w * 0.1;
      stroke(ctx, [[cx + w * 0.02, y], [cx + w * 0.02 + dir * len, y - h * 0.025]], '#93935a', 1, 0.9);
      ctx.fillStyle = '#e3d47a';
      ctx.fillRect(Math.round(cx + w * 0.02 + dir * len) - 1, Math.round(y - h * 0.025) - 1, 2, 2);
    }
  }
}

/**
 * The umbrella thorn: a low forking trunk carrying one flat crown of fine
 * leaves — the silhouette that makes a savanna a savanna.
 */
function drawAcacia(ctx: CanvasRenderingContext2D, variant: number, w: number, h: number, specimen: number): void {
  const rnd = mulberry32(32452843 + variant * 191);
  const cx = w / 2;
  const ground = h - 1;
  const bark = '#59452f';
  const barkLite = '#7b6242';
  const canopyY = h * (specimen === 1 ? 0.32 : 0.28);
  const forkY = h * (0.58 + (variant % 3) * 0.03);
  const reach = specimen === 2 ? 1.35 : 1;
  // A thorn tree forks at knee height into a candelabra of limbs, not a pole:
  // the limb is thick at the fork and thins as it reaches the crown.
  const limbs = 3 + (variant % 2);
  for (let i = 0; i < limbs; i++) {
    const t = limbs === 1 ? 0 : i / (limbs - 1);
    const dir = t * 2 - 1;
    const ex = cx + dir * w * (0.14 + rnd() * 0.09) * reach;
    const ey = canopyY + h * (0.1 + rnd() * 0.05);
    ctx.strokeStyle = i % 2 ? bark : barkLite;
    ctx.lineWidth = Math.max(1.6, w * (0.045 - Math.abs(dir) * 0.01));
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx + (rnd() - 0.5) * w * 0.06, ground);
    ctx.quadraticCurveTo(cx + dir * w * 0.07 * reach, forkY, ex, ey);
    ctx.stroke();
    // A second, thinner branch off each limb: the crown is carried by a bundle.
    if (i % 2 === 0) {
      ctx.lineWidth = Math.max(1, w * 0.022);
      ctx.beginPath();
      ctx.moveTo(cx + dir * w * 0.06, forkY - h * 0.06);
      ctx.quadraticCurveTo(cx + dir * w * 0.18, canopyY + h * 0.14, cx + dir * w * 0.24 * reach, canopyY + h * 0.08);
      ctx.stroke();
    }
  }
  // The crown: a domed disc, thickest in the middle, its underside in shade —
  // the umbrella a savanna is read by. Two masses, because one flat slab reads
  // as a table and a canopy does not.
  const tiers = specimen === 1 ? 2 : 1;
  for (let tier = 0; tier < tiers; tier++) {
    const ty = canopyY + tier * h * 0.06;
    const rx = w * (0.36 - tier * 0.07) * (specimen === 2 ? 1.08 : 1);
    const ry = h * (0.115 - tier * 0.025);
    const ox = (specimen === 2 ? w * 0.05 : 0) + (rnd() - 0.5) * w * 0.03;
    // Underside: the shadow the crown lays on its own limbs.
    ctx.fillStyle = '#3f5029';
    ctx.beginPath();
    ctx.ellipse(cx + ox, ty + ry * 0.55, rx * 0.96, ry * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5d7038';
    ctx.beginPath();
    ctx.ellipse(cx + ox, ty + ry * 0.12, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    // The lit dome on top, a little off-centre to the light (west).
    ctx.fillStyle = '#71843f';
    ctx.beginPath();
    ctx.ellipse(cx + ox - rx * 0.14, ty - ry * 0.28, rx * 0.8, ry * 0.68, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8b9a52';
    ctx.beginPath();
    ctx.ellipse(cx + ox - rx * 0.26, ty - ry * 0.5, rx * 0.46, ry * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    // The crown is ten thousand pinnate leaves, not a green cloud: speckle, and
    // a broken rim where the twigs end.
    const dots = 24 + (variant % 10);
    for (let i = 0; i < dots; i++) {
      const a = rnd() * Math.PI * 2;
      const rr = 0.75 + Math.sqrt(rnd()) * 0.35;
      ctx.fillStyle = rnd() < 0.5 ? '#9aa85f' : '#3d4d26';
      ctx.fillRect(Math.round(cx + ox + Math.cos(a) * rr * rx), Math.round(ty + Math.sin(a) * rr * ry), 1, 1);
    }
  }
}

/**
 * A birch: a pale slender stem with dark lenticels and an airy crown of small
 * leaf clusters. It is the light tree of the cold and the disturbed ground, and
 * it stands in twos more often than alone.
 */
function drawBirch(ctx: CanvasRenderingContext2D, variant: number, snowy: boolean, w: number, h: number, specimen: number): void {
  const rnd = mulberry32(86028121 + variant * 173);
  const cx = w / 2;
  const ground = h - 1;
  const bark = '#d9d7c9';
  const barkDark = '#8e8c7c';
  const crownTop = h * (0.08 + (variant % 3) * 0.03);
  const stems = specimen === 1 ? 2 : 1;
  for (let s = 0; s < stems; s++) {
    const lean = s === 0 ? 0 : (rnd() < 0.5 ? -1 : 1) * w * (0.1 + rnd() * 0.08);
    const top = crownTop + (s === 1 ? h * 0.14 : 0);
    const half = Math.max(1, w * (s === 1 ? 0.02 : 0.028));
    ctx.fillStyle = bark;
    ctx.beginPath();
    ctx.moveTo(cx - half + lean * 0.12, ground);
    ctx.quadraticCurveTo(cx - half + lean * 0.5, h * 0.55, cx - half + lean, top);
    ctx.lineTo(cx + half + lean, top);
    ctx.quadraticCurveTo(cx + half + lean * 0.5, h * 0.55, cx + half + lean * 0.12, ground);
    ctx.closePath();
    ctx.fill();
    // The shaded east flank, then the lenticels that make a birch a birch.
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = barkDark;
    ctx.fillRect(Math.round(cx - half * 0.1 + lean * 0.7), Math.round(top + h * 0.06), Math.max(1, Math.round(half * 1.1)), Math.round(h * 0.38));
    ctx.globalAlpha = 1;
    for (let i = 0; i < 6 + (variant % 4); i++) {
      const y = top + h * 0.07 + rnd() * h * 0.38;
      const x = cx - half + lean * ((y - top) / h) + rnd() * half * 1.4;
      ctx.fillStyle = '#413f36';
      ctx.fillRect(Math.round(x), Math.round(y), 1 + Math.round(rnd()), 1);
    }
  }
  // Small light clusters with air between them: a birch is never a solid mass.
  const leaf = snowy ? ['#93a06e', '#a7b183', '#7d8a5c'] : ['#8fb85e', '#a3c877', '#6f9a4a'];
  const clusters = 14 + (variant % 4);
  for (let i = 0; i < clusters; i++) {
    const a = (i / clusters) * Math.PI * 2 + rnd() * 0.7;
    const rr = 0.25 + rnd() * 0.75;
    const px = cx + Math.cos(a) * w * 0.34 * rr;
    const py = crownTop + h * 0.14 + Math.sin(a) * h * 0.34 * rr;
    leafyBlob(ctx, px, py, w * (0.1 + rnd() * 0.07), h * (0.06 + rnd() * 0.04), rnd, leaf[i % 3]);
  }
  // A few leaf clusters hang below the crown on their own twigs: a birch's
  // crown is airy and ragged at the bottom, not a ball on a stick.
  for (let i = 0; i < 3; i++) {
    const dir = i % 2 ? 1 : -1;
    const bx = cx + dir * w * (0.12 + rnd() * 0.12);
    const by = crownTop + h * (0.42 + rnd() * 0.1);
    stroke(ctx, [[cx + dir * w * 0.04, crownTop + h * 0.32], [bx, by]], '#b9b7a6', 1, 0.8);
    leafyBlob(ctx, bx, by, w * 0.08, h * 0.05, rnd, leaf[i % 3]);
  }
  if (snowy) {
    ctx.fillStyle = '#eef4f6';
    ctx.globalAlpha = 0.75;
    for (let i = 0; i < 12; i++) {
      ctx.fillRect(Math.round(cx + (rnd() - 0.5) * w * 0.6), Math.round(crownTop + rnd() * h * 0.28), 1, 1);
    }
    ctx.globalAlpha = 1;
  }
}

/**
 * A juniper: a flame of overlapping dark lobes, blue-green and dense, with the
 * berries that colour it in autumn. The prostrate specimen is the mat a juniper
 * becomes where the wind is stronger than its trunk.
 */
function drawJuniper(ctx: CanvasRenderingContext2D, variant: number, snowy: boolean, w: number, h: number, specimen: number): void {
  const rnd = mulberry32(32416190071 + variant * 149);
  const cx = w / 2;
  const ground = h - 1;
  const lobes = snowy ? ['#3b5540', '#4c6a4c', '#5f7f59'] : ['#2c4736', '#3f5f43', '#547a4f'];
  const prostrate = specimen === 2;
  const topY = prostrate ? h * 0.48 : h * 0.05 + (variant % 3) * h * 0.03;
  const spreadW = prostrate ? w * 0.46 : w * (0.38 + (variant % 3) * 0.04);
  const count = 9 + (variant % 4);
  // A cone, layer by layer: narrow at the tip, wide at the foot. A juniper is
  // read by that taper, so the lobes grow with the height of the layer and never
  // the other way round.
  for (let i = 0; i < count; i++) {
    const t = i / Math.max(1, count - 1);
    const y = topY + Math.pow(t, 0.85) * (h * 0.94 - topY);
    const rx = spreadW * (prostrate ? 0.5 + t * 0.5 : 0.16 + t * 0.84) * (0.75 + rnd() * 0.35);
    const ry = (h - topY) * (0.11 + rnd() * 0.06);
    leafyBlob(ctx, cx + (rnd() - 0.5) * rx * 0.5, y, rx, ry, rnd, lobes[(i + variant) % 3]);
  }
  // The lit western flank: the light comes from the west in this projection, so
  // the left of a crown is the side that is lighter.
  ctx.fillStyle = snowy ? '#e4ecec' : '#7d9a6a';
  ctx.globalAlpha = 0.45;
  for (let i = 0; i < 14 + (variant % 6); i++) {
    const t = rnd();
    ctx.fillRect(Math.round(cx - spreadW * (0.2 + t * 0.7) + (rnd() - 0.5) * 2), Math.round(topY + t * (h * 0.9 - topY)), 1, 1);
  }
  ctx.globalAlpha = 1;
  // Berries: the frosted dots a juniper can be told by.
  ctx.fillStyle = snowy ? '#c4d0d8' : '#8fa2b4';
  for (let i = 0; i < 6 + (variant % 4); i++) {
    ctx.fillRect(Math.round(cx + (rnd() - 0.5) * spreadW * 1.1), Math.round(topY + rnd() * (h * 0.85 - topY)), 1, 1);
  }
}

/**
 * A mangrove: a crown of small glossy leaves carried on a trunk that stands on
 * the arching stilts of its own roots, out of the water it grows in.
 */
function drawMangrove(ctx: CanvasRenderingContext2D, variant: number, w: number, h: number, specimen: number): void {
  const rnd = mulberry32(2038074743 + variant * 97);
  const cx = w / 2;
  const ground = h - 1;
  const trunkBase = h * (specimen === 1 ? 0.54 : 0.62);
  // The stilts: props arching from the trunk out and down into the mud. The gap
  // between the root and the trunk is what a mangrove reads as.
  const roots = 4 + (variant % 3);
  for (let i = 0; i < roots; i++) {
    const dir = i % 2 ? 1 : -1;
    const spread = w * (0.1 + rnd() * 0.24);
    const footX = cx + dir * spread;
    stroke(ctx, [
      [cx + (rnd() - 0.5) * w * 0.08, trunkBase],
      [cx + dir * spread * 0.55, trunkBase + (ground - trunkBase) * 0.4],
      [footX, ground],
    ], i % 2 ? '#5c4a36' : '#6f5a42', Math.max(1.2, w * 0.026), 0.95);
  }
  // The trunk above the water line, then the crown.
  stroke(ctx, [[cx, trunkBase + 2], [cx + (specimen === 2 ? w * 0.06 : 0), h * 0.3]], '#5c4a36', Math.max(1.5, w * 0.045), 1);
  const crownY = h * 0.22;
  const leaf = ['#2f5e3a', '#3f7448', '#264c31', '#4d8a55'];
  const clusters = 12 + (variant % 5);
  for (let i = 0; i < clusters; i++) {
    const a = (i / clusters) * Math.PI * 2 + rnd() * 0.5;
    const rr = 0.3 + rnd() * 0.75;
    const px = cx + Math.cos(a) * w * 0.32 * rr;
    const py = crownY + Math.sin(a) * h * 0.16 * rr;
    leafyBlob(ctx, px, py, w * (0.07 + rnd() * 0.06), h * (0.05 + rnd() * 0.045), rnd, leaf[i % 4]);
  }
  // The wet sheen: a few pale texels along the top of the crown.
  ctx.fillStyle = '#9dc48f';
  ctx.globalAlpha = 0.6;
  for (let i = 0; i < 10; i++) {
    ctx.fillRect(Math.round(cx + (rnd() - 0.5) * w * 0.5), Math.round(crownY - h * 0.12 + rnd() * h * 0.1), 1, 1);
  }
  ctx.globalAlpha = 1;
}

function drawBoulder(ctx: CanvasRenderingContext2D, variant: number, scale = 1): void {
  const rnd = mulberry32(67867967 + variant * 89);
  const w = BOULDER_W * scale;
  const h = BOULDER_H * scale;
  const cx = BOULDER_CX * scale;
  const base = ['#8a8276', '#756f66', '#978e80'][variant % 3];
  const dark = shade(base, -0.32);
  const lite = shade(base, 0.24);
  ctx.save();
  // The sprite is anchored at its foot, so the stone's lowest pixel must be the
  // frame's floor: baked with a margin under it, the rock stands in the air and
  // its shadow comes loose underneath (see boulder.ts).
  ctx.translate(0, boulderBaseShift(variant, scale, ctx.canvas.height));
  ctx.beginPath();
  const pts = boulderOutline(variant, scale);
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = dark;
  ctx.fill();
  // Lit top and left facets.
  ctx.save();
  ctx.clip();
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.55, h * 0.62);
  ctx.lineTo(cx - w * 0.12, h * 0.12);
  ctx.lineTo(cx + w * 0.42, h * 0.3);
  ctx.lineTo(cx + w * 0.5, h * 0.68);
  ctx.lineTo(cx - w * 0.4, h * 0.9);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = lite;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.38, h * 0.42);
  ctx.lineTo(cx - w * 0.1, h * 0.18);
  ctx.lineTo(cx + w * 0.2, h * 0.26);
  ctx.lineTo(cx - w * 0.04, h * 0.48);
  ctx.closePath();
  ctx.fill();
  // Crevices and mineral speckles.
  for (let i = 0; i < 16; i++) {
    const x = cx - w * 0.4 + rnd() * w * 0.8;
    const y = h * 0.24 + rnd() * h * 0.55;
    ctx.fillStyle = rnd() < 0.6 ? dark : lite;
    ctx.globalAlpha = 0.35 + rnd() * 0.3;
    ctx.fillRect(Math.round(x), Math.round(y), 1 + Math.floor(rnd() * 2), 1);
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 2; i++) {
    const x = cx - w * 0.2 + rnd() * w * 0.4;
    const y = h * 0.34 + rnd() * h * 0.34;
    ctx.strokeStyle = dark;
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 2 + rnd() * 4, y + 3 + rnd() * 5);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // Moss at the foot.
  ctx.globalAlpha = 0.55;
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = i % 2 ? '#5d7c45' : '#4b6938';
    ctx.fillRect(Math.floor(cx - w * 0.35 + rnd() * w * 0.6), Math.floor(h * 0.72 + rnd() * h * 0.16), 2 + Math.floor(rnd() * 4), 1 + Math.floor(rnd() * 2));
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  // Outline only where the light would not: bottom/right.
  ctx.strokeStyle = 'rgba(44,40,34,0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    const [nx] = pts[(i + 1) % pts.length];
    if (x > cx - w * 0.1 || y > h * 0.7) {
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
  }
  ctx.stroke();
  ctx.restore();
}

function drawRockShadow(ctx: CanvasRenderingContext2D, variant: number): void {
  const cx = ROCK_SHADOW_FRAME.w / 2;
  const cy = ROCK_SHADOW_FRAME.h / 2;
  // The stone's outline, filled twice: penumbra then core. The bath of blur it
  // used to take turned a granite edge into a soft oval, so a boulder looked
  // like it stood in a puddle of grey instead of casting its own shape.
  ctx.beginPath();
  boulderFootprint(variant).forEach(([x, y], i) => {
    const px = cx + (x - BOULDER_CX);
    const py = cy + y;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.filter = 'blur(3px)';
  ctx.fillStyle = 'rgba(8,18,28,0.26)';
  ctx.fill();
  ctx.filter = 'blur(0.7px)';
  ctx.fillStyle = 'rgba(8,18,28,0.46)';
  ctx.fill();
  ctx.filter = 'none';
}

/**
 * Silhouettes baked per kind of ground cover: tufts and flowers.
 *
 * Four was a pattern — the eye pairs up identical sprites two tiles apart and
 * the meadow becomes wallpaper. Eight drawn shapes, times the per-instance
 * mirror and scale the map applies, put the repeat far enough apart that the
 * ground reads as grown.
 */
export const GROUND_VARIANTS = 8;

export function drawTuft(ctx: CanvasRenderingContext2D, variant: number, cover: 'lush' | 'dry' = 'lush'): void {
  const v = variant % 8;
  const rnd = mulberry32(86028121 + v * 31);
  const dry = cover === 'dry';
  const colors = dry ? ['#a89a5e', '#bcae72', '#cbbd85'] : ['#5c8a3c', '#6f9d46', '#82af55'];
  const floor = 12;
  // Base clump — the shade its own blades throw on the ground.
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = dry ? '#7b7148' : '#3f6a30';
  ctx.beginPath();
  ctx.ellipse(8, floor + 0.5, 5 + (v % 3), 1.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  if (v === 2) {
    // Dry straw: bleached blades, thinner and more upright than green grass.
    for (let i = 0; i < 8; i++) {
      const x = 4 + rnd() * 8;
      stroke(ctx, [[x, floor], [x + (rnd() - 0.5) * 3, floor - 4 - rnd() * 5]], i % 3 ? '#b9a45e' : '#cbb87a', 1, 0.95);
    }
    return;
  }
  if (v === 3) {
    // A broad-leafed weed: a few rounded leaves on one short stem.
    stroke(ctx, [[8, floor], [8 + (rnd() - 0.5) * 2, 6]], dry ? '#7d7442' : '#4a7a34', 1, 1);
    for (let i = 0; i < 4; i++) {
      const y = 5.5 + i * 1.6;
      const side = i % 2 ? 1 : -1;
      ctx.fillStyle = dry ? (i % 2 ? '#9c9360' : '#877f4e') : (i % 2 ? '#6f9d46' : '#5c8a3c');
      ctx.beginPath();
      ctx.ellipse(8 + side * (2 + rnd()), y, 2.4, 1.3, side * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  if (v === 4) {
    // A fern frond: one curved rachis with paired pinnae. In a dry biome it is
    // the bleached frond of a xerophytic fern, not a rainforest one.
    stroke(ctx, [[8, floor], [8 + (rnd() - 0.5) * 2, 6], [8 + (rnd() - 0.5) * 3, 3]], dry ? '#7a7444' : '#3f6a30', 1, 1);
    for (let i = 0; i < 5; i++) {
      const y = 4 + i * 1.7;
      const spread = 1.5 + i * 0.55;
      stroke(ctx, [[8, y], [8 - spread, y - 1.2]], dry ? '#8f8852' : '#52843a', 1, 0.9);
      stroke(ctx, [[8, y], [8 + spread, y - 1.2]], dry ? '#a29a5e' : '#679a45', 1, 0.9);
    }
    return;
  }
  if (v === 5) {
    // Dark moss: a flat low cushion, no blades at all. In the dry palette it is
    // the grey lichen crust of open rock.
    ctx.fillStyle = dry ? '#8b8763' : '#3c6130';
    ctx.beginPath();
    ctx.ellipse(8, floor - 1, 5.5, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = dry ? '#a3a07a' : '#4e7a3a';
    for (let i = 0; i < 7; i++) ctx.fillRect(4 + rnd() * 8, floor - 2 - rnd() * 1.6, 1, 1);
    return;
  }
  if (v === 6) {
    // Seed heads: tall bare stems with a dark tip, the way late-summer grass
    // stands above the sward.
    for (let i = 0; i < 6; i++) {
      const x = 3.5 + rnd() * 9;
      const top = floor - 6 - rnd() * 6;
      stroke(ctx, [[x, floor], [x + (rnd() - 0.5) * 2, top]], dry ? '#b0a468' : '#7c9b4e', 1, 0.9);
      ctx.fillStyle = '#8f7d45';
      ctx.fillRect(Math.round(x + (rnd() - 0.5) * 2) - 1, Math.round(top) - 1, 1, 2);
    }
    return;
  }
  if (v === 7) {
    // A sprig of tiny flowers inside the clump: green with a scatter of white.
    for (let i = 0; i < 7; i++) {
      const x = 3 + rnd() * 10;
      stroke(ctx, [[x, floor], [x + (rnd() - 0.5) * 3, floor - 3 - rnd() * 4]], colors[i % colors.length], 1, 0.95);
    }
    ctx.fillStyle = dry ? '#f2ecd2' : '#f7f1dc';
    for (let i = 0; i < 3; i++) ctx.fillRect(Math.round(4 + rnd() * 8), Math.round(floor - 4 - rnd() * 3), 1, 1);
    return;
  }
  // 0 and 1: the common meadow clump; 1 stands taller and sparser.
  const blades = v === 1 ? 7 : 9;
  for (let i = 0; i < blades; i++) {
    const x = 3 + rnd() * 10;
    const len = (v === 1 ? 6 : 4) + rnd() * 6;
    const lean = (rnd() - 0.5) * 3;
    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath();
    ctx.moveTo(x - 0.8, floor);
    ctx.lineTo(x + lean, floor - len);
    ctx.lineTo(x + 0.8, floor);
    ctx.closePath();
    ctx.fill();
  }
}

function drawFlower(ctx: CanvasRenderingContext2D, variant: number): void {
  const v = variant % 8;
  const rnd = mulberry32(982451653 + v * 41);
  const x = 6;
  const stemTop = 4 + (v % 3);
  stroke(ctx, [[x, 12], [x + (rnd() - 0.5) * 2, stemTop + 1]], '#4c7d3a', 1, 1);
  const head = (color: string, core: string, w: number): void => {
    ctx.fillStyle = color;
    ctx.fillRect(x - w, stemTop, w * 2 + 1, 2);
    ctx.fillRect(x - w + 1, stemTop - 1, w * 2 - 1, 1);
    ctx.fillStyle = core;
    ctx.fillRect(x, stemTop, 1, 1);
  };
  switch (v) {
    case 1: head('#f7f1dc', '#f0c14b', 2); break; // daisy
    case 2: head('#e79ab5', '#f2d7e0', 2); break; // pink
    case 3: // campanula: one hanging bell
      ctx.fillStyle = '#8f9ae8';
      ctx.fillRect(x - 1, stemTop, 3, 2);
      ctx.fillStyle = '#6f7bd6';
      ctx.fillRect(x - 1, stemTop + 2, 3, 1);
      break;
    case 4: head('#d8493f', '#3a2b22', 2); break; // poppy
    case 5: head('#f0952e', '#8a5a15', 2); break; // marigold
    case 6: // cornflower: a star of separate petals
      ctx.fillStyle = '#7f9be0';
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.fillRect(Math.round(x + Math.cos(a) * 2), Math.round(stemTop + Math.sin(a) * 1.4), 1, 1);
      }
      ctx.fillStyle = '#5d76b8';
      ctx.fillRect(x, stemTop, 1, 1);
      break;
    case 7: // pale umbel: a row of tiny heads on their own pedicels
      ctx.fillStyle = '#eef0dc';
      for (let i = -1; i <= 1; i++) ctx.fillRect(x + i * 2, stemTop + Math.abs(i) - 1, 1, 2);
      break;
    default: head('#f4d35e', '#f0c14b', 2); break; // buttercup
  }
}

function drawReed(ctx: CanvasRenderingContext2D, variant: number): void {
  const rnd = mulberry32(2038074743 + variant * 61);
  for (let i = 0; i < 5; i++) {
    const x = 5 + rnd() * 10;
    const y = 4 + rnd() * 6;
    stroke(ctx, [[x, 26], [x + (rnd() - 0.5) * 3, y]], i % 2 ? '#6d8f4c' : '#4e7138', 1, 0.95);
    if (i === 0) {
      ctx.fillStyle = '#7a5b34';
      ctx.fillRect(Math.round(x), Math.round(y), 2, 4);
    }
  }
}

/**
 * The crown's footprint: the shape a tree closes over the ground when the light
 * is straight above it.
 *
 * It is baked in a square frame centred on the trunk, so the map can place it at
 * the foot and grow it away from the light by scaling instead of by sliding a
 * picture (`objectShadowPose`, see boulder.ts). A shadow that slides is a shadow
 * that leaves the tree.
 */
function drawShadow(ctx: CanvasRenderingContext2D, species: TreeSpecies): void {
  const rnd = mulberry32(3571 + species.length * 17);
  const c = SHADOW_FRAME / 2;
  // One footprint, all its lobes sharing the trunk as their centre. The old
  // bake scattered its lobes a few texels in different directions per tree,
  // which is exactly what a doubled, shifted silhouette is made of: two blobs
  // each in the other's place, neither on the tree.
  //
  // The shape is built once and filled twice: a blurred penumbra under a crisp
  // core. A single 2.4 px blur was a soft stain with no shape of its own — a
  // crown threw a grey-green smear, not a crown — and at 1x the smear read as a
  // glitch sliding under the tree. The core carries the silhouette, the halo
  // only softens its rim, which is what light does on grass.
  ctx.beginPath();
  if (species === 'pine') {
    // Concentric skirts: a pine's shade is a dark ring of needles.
    for (let i = 0; i < 4; i++) {
      ctx.ellipse(c + (rnd() - 0.5) * 2, c + (rnd() - 0.5) * 2, SHADOW_RADIUS * (0.95 - i * 0.18), SHADOW_RADIUS * (0.5 - i * 0.09), 0, 0, Math.PI * 2);
    }
  } else if (species === 'palm') {
    ctx.ellipse(c, c, SHADOW_RADIUS * 0.42, SHADOW_RADIUS * 0.24, 0, 0, Math.PI * 2);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      ctx.ellipse(c + Math.cos(a) * SHADOW_RADIUS * 0.55, c + Math.sin(a) * SHADOW_RADIUS * 0.3,
        SHADOW_RADIUS * 0.26, SHADOW_RADIUS * 0.11, a * 0.5, 0, Math.PI * 2);
    }
  } else if (species === 'dead') {
    ctx.ellipse(c, c, SHADOW_RADIUS * 0.34, SHADOW_RADIUS * 0.2, 0, 0, Math.PI * 2);
  } else if (species === 'acacia') {
    // An umbrella throws an umbrella: one wide, very flat disc, a shade darker
    // at its middle where the crown is thickest.
    ctx.ellipse(c, c, SHADOW_RADIUS * 0.9, SHADOW_RADIUS * 0.38, 0, 0, Math.PI * 2);
    ctx.ellipse(c, c, SHADOW_RADIUS * 0.52, SHADOW_RADIUS * 0.22, 0, 0, Math.PI * 2);
  } else if (species === 'cactus') {
    // A column casts a line: two narrow lobes, one for the stem and one for the
    // arms, never a crown the plant does not have.
    ctx.ellipse(c, c, SHADOW_RADIUS * 0.14, SHADOW_RADIUS * 0.3, 0, 0, Math.PI * 2);
    ctx.ellipse(c - SHADOW_RADIUS * 0.2, c - SHADOW_RADIUS * 0.06, SHADOW_RADIUS * 0.1, SHADOW_RADIUS * 0.1, 0, 0, Math.PI * 2);
    ctx.ellipse(c + SHADOW_RADIUS * 0.18, c + SHADOW_RADIUS * 0.04, SHADOW_RADIUS * 0.09, SHADOW_RADIUS * 0.09, 0, 0, Math.PI * 2);
  } else if (species === 'agave') {
    // A rosette presses its leaves on the ground: a small star of thin lobes.
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.ellipse(c + Math.cos(a) * SHADOW_RADIUS * 0.3, c + Math.sin(a) * SHADOW_RADIUS * 0.16,
        SHADOW_RADIUS * 0.3, SHADOW_RADIUS * 0.08, a * 0.6, 0, Math.PI * 2);
    }
  } else if (species === 'juniper') {
    // A flame's shade is a narrow tongue.
    ctx.ellipse(c, c, SHADOW_RADIUS * 0.3, SHADOW_RADIUS * 0.22, 0, 0, Math.PI * 2);
  } else if (species === 'mangrove') {
    // Crown plus the stilts: a lobed disc with four thin spokes reaching out.
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.ellipse(c + Math.cos(a) * SHADOW_RADIUS * 0.16, c + Math.sin(a) * SHADOW_RADIUS * 0.1,
        SHADOW_RADIUS * (0.4 + rnd() * 0.12), SHADOW_RADIUS * (0.26 + rnd() * 0.08), 0, 0, Math.PI * 2);
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      ctx.ellipse(c + Math.cos(a) * SHADOW_RADIUS * 0.5, c + Math.sin(a) * SHADOW_RADIUS * 0.28,
        SHADOW_RADIUS * 0.16, SHADOW_RADIUS * 0.05, a, 0, Math.PI * 2);
    }
  } else {
    // A broadleaf crown sheds one mass of shade, lobed around the trunk: the
    // lobes stay inside the crown's own circle instead of wandering off it.
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.ellipse(c + Math.cos(a) * SHADOW_RADIUS * 0.22, c + Math.sin(a) * SHADOW_RADIUS * 0.12,
        SHADOW_RADIUS * (0.52 + rnd() * 0.16), SHADOW_RADIUS * (0.34 + rnd() * 0.1), 0, 0, Math.PI * 2);
    }
  }
  ctx.filter = 'blur(3.2px)';
  ctx.fillStyle = 'rgba(8,18,28,0.24)';
  ctx.fill();
  ctx.filter = 'blur(0.8px)';
  ctx.fillStyle = 'rgba(8,18,28,0.42)';
  ctx.fill();
  ctx.filter = 'none';
}

// ---------------------------------------------------------------------------
// Weather and ambience
// ---------------------------------------------------------------------------

/**
 * A cloud, painted from the field in `clouds.ts`.
 *
 * The silhouette is the field's coverage, which is exactly zero on the frame's
 * border: a cloud can no longer end on a straight line. The body's tone runs
 * from a pale blue underside to white at the top, which is what gives a flat
 * white mass the look of something lit from above.
 */
function drawCloud(ctx: CanvasRenderingContext2D, variant: number): void {
  const { W, H } = CLOUD;
  const img = ctx.createImageData(W, H);
  const d = img.data;
  for (let y = 0; y < H; y++) {
    const t = 1 - (y + 0.5) / H;
    const r = 207 + (251 - 207) * t;
    const g = 224 + (253 - 224) * t;
    const b = 234 + (255 - 234) * t;
    for (let x = 0; x < W; x++) {
      const a = cloudAlphaAt(variant, (x + 0.5) / W, (y + 0.5) / H);
      if (a === 0) continue;
      const i = (y * W + x) * 4;
      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
      d[i + 3] = a;
    }
  }
  ctx.putImageData(img, 0, 0);
}

/**
 * The shadow a cloud lays on the ground: the cloud's own silhouette, wider and
 * softer. Painted as a dark alpha mask (the sprite blends normally at a low
 * alpha) instead of a tinted cloud with `MULTIPLY`, which forced Pixi through an
 * advanced-blend pass — one render-texture copy per cloud — for a 6 % darkening.
 */
function drawCloudShadow(ctx: CanvasRenderingContext2D, variant: number): void {
  const { W, H } = CLOUD;
  const img = ctx.createImageData(W, H);
  const d = img.data;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const a = shadowAlphaAt(variant, (x + 0.5) / W, (y + 0.5) / H);
      if (a === 0) continue;
      const i = (y * W + x) * 4;
      d[i] = 12;
      d[i + 1] = 22;
      d[i + 2] = 32;
      d[i + 3] = a;
    }
  }
  ctx.putImageData(img, 0, 0);
}

/**
 * A streak of rain, 4 × 22 px.
 *
 * It used to be a single opaque column 1 px wide, drawn at 0.7 and shown at 0.7
 * of that: on a real screen a shower came out as sub-pixel specks the eye
 * discarded while the header said "Rain" (s96, the art gate). Two things make it
 * read now — a second column of core so the streak survives a downscale to the
 * mobile band, and a head that is brightest at the top of its travel and fades
 * towards the ground, because a drop is a smear and not an even line.
 */
function drawRain(ctx: CanvasRenderingContext2D): void {
  const g = ctx.createLinearGradient(0, 0, 0, 22);
  g.addColorStop(0, 'rgba(210,240,255,0.95)');
  g.addColorStop(0.55, 'rgba(196,232,255,0.75)');
  g.addColorStop(1, 'rgba(226,246,255,0.05)');
  ctx.fillStyle = g;
  ctx.fillRect(1, 0, 2, 22);
  // A one-texel halo either side: it is what keeps a streak visible at half a
  // pixel of width without turning it into a ribbon.
  const halo = ctx.createLinearGradient(0, 0, 0, 22);
  halo.addColorStop(0, 'rgba(210,240,255,0.35)');
  halo.addColorStop(1, 'rgba(210,240,255,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 1, 22);
  ctx.fillRect(3, 0, 1, 22);
}

function drawSnow(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.arc(3, 3, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(220,240,255,0.6)';
  ctx.fillRect(2, 1, 1, 1);
}

/**
 * Where a drop lands: a flattened ring of water on the ground, 8 × 6 px.
 *
 * Not a sparkle: a splash is a *contact mark*, and what the eye reads is a small
 * ellipse opening away from the point of impact, plus the two droplets thrown
 * back up. It is drawn once and scaled up as it lives (`precip.ts`).
 */
function drawSplash(ctx: CanvasRenderingContext2D): void {
  // The ring opening away from the impact point.
  ctx.strokeStyle = 'rgba(240,252,255,0.95)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(5, 4, 4, 1.9, 0, 0, Math.PI * 2);
  ctx.stroke();
  // The crown thrown back up: three droplets, the middle one highest.
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.fillRect(1, 1, 1, 2);
  ctx.fillRect(8, 1, 1, 2);
  ctx.fillRect(5, 0, 1, 1);
  // The heart of the impact.
  ctx.fillStyle = 'rgba(215,240,255,0.65)';
  ctx.fillRect(4, 3, 2, 1);
}

/**
 * The fog brush, painted from the periodic field in `clouds.ts`.
 *
 * The old painter used `Math.sin(x * 0.03)` on a 256-texel frame, which does
 * not complete a whole number of periods: the brush was 28 % opaque on its own
 * border, and a tiling sprite drew that border as a line every 256 px. The
 * field here repeats exactly, so the tile joins itself.
 */
function drawFog(ctx: CanvasRenderingContext2D): void {
  const n = 256;
  const img = ctx.createImageData(n, n);
  const d = img.data;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const a = fogAlphaAt((x + 0.5) / n, (y + 0.5) / n);
      const i = (y * n + x) * 4;
      d[i] = 220;
      d[i + 1] = 235;
      d[i + 2] = 245;
      d[i + 3] = a;
    }
  }
  ctx.putImageData(img, 0, 0);
}

/** Frame of the ash decal, in texels. One texture serves every scar in the world. */
export const ASH_FRAME = 96;

/**
 * Ash, as one decal: a soft, mottled, holed patch of burnt ground.
 *
 * Baked once, then drawn a few hundred times per fire with a tint per decal —
 * which is what turns a single texture into ground. Three things carry it:
 *
 * - **the body** is a handful of overlapping soft blobs, so a decal has no
 *   edge to see. An ash patch that ended on a line would be a diamond again;
 * - **the holes** are ground the fire skipped: they are what makes the inner
 *   part of a scar look like burnt *ground* and not like a stain laid over it;
 * - **the grain** is the depth of the ash in greys, and the tint multiplies it,
 *   so one texture is deep char and pale ash at once.
 *
 * It is painted in white on purpose: the colour belongs to the caller's tint.
 */
function drawAsh(ctx: CanvasRenderingContext2D): void {
  const rnd = mulberry32(0xa51e);
  const n = ASH_FRAME;
  const c = n / 2;
  for (let i = 0; i < 18; i++) {
    const a = rnd() * Math.PI * 2;
    const r = n * 0.2 * Math.sqrt(rnd());
    softBlob(
      ctx,
      c + Math.cos(a) * r,
      c + Math.sin(a) * r,
      n * (0.2 + 0.16 * rnd()),
      n * (0.14 + 0.12 * rnd()),
      '#ffffff',
      0.42,
    );
  }
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 26; i++) {
    const a = rnd() * Math.PI * 2;
    const r = n * 0.36 * Math.sqrt(rnd());
    ctx.beginPath();
    ctx.arc(c + Math.cos(a) * r, c + Math.sin(a) * r, 1.5 + rnd() * 4.5, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(0,0,0,${0.45 + 0.55 * rnd()})`;
    ctx.fill();
  }
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 220; i++) {
    const v = 120 + Math.floor(rnd() * 135);
    ctx.fillStyle = `rgba(${v},${v},${v},${0.12 + rnd() * 0.35})`;
    ctx.fillRect(rnd() * n, rnd() * n, 1 + Math.floor(rnd() * 2), 1 + Math.floor(rnd() * 2));
  }
  ctx.restore();
}

/**
 * The water that spills over ONE terrace face.
 *
 * Two rules decide the shape of this painter, and both come from bugs that are
 * visible on screen:
 *
 * 1. **Face coordinates.** Every measurement is `d` = depth below the isometric
 *    top edge, exactly as a face body does it. A gradient in texture space is
 *    sampled at a different phase by each tile of a cascade, so the lip and the
 *    base of two neighbouring faces would sit at different heights and the fall
 *    line would come out as a row of ragged flags.
 * 2. **Full bleed across the face.** A torrent is several tiles wide, so the
 *    crest and the aerated base must reach both edges of the face: two faces of
 *    the same fall line then join into one continuous curtain. The previous
 *    painter drew five thin white filaments over a nearly transparent sheet, so
 *    the vertical gaps between them read as a picket fence and each tile of the
 *    line started its own foam.
 *
 * The streak pattern is periodic in `d / H` and scrolls downward by one period
 * per five frames, so consecutive frames read as falling water instead of water
 * shivering in place.
 */
function drawWaterfall(
  ctx: CanvasRenderingContext2D,
  levels: number,
  frame: number,
  seed: number,
  mirror = 0,
): void {
  const W = 32;
  const H = levels * LEVEL_PX;
  const rnd = mulberry32(seed);
  const frameCount = 5;
  // One period of the pattern height, in face depth.
  const period = H + 16;
  const scroll = (frame % frameCount) / frameCount;
  const topAt = (x: number): number => x / 2;

  ctx.save();
  // The two faces of a terrace are mirror images of each other. Mirroring the
  // *canvas* bakes shape and detail together; mirroring only the detail (which
  // is what a `scale.x = -1` sprite transform does at draw time) leaves the
  // silhouette pointing the other way, and the sheet lands half a tile off its
  // face — water hanging in the air beside the cliff, which is what this
  // painter did before.
  if (mirror) {
    ctx.translate(W, 0);
    ctx.scale(-1, 1);
  }
  // No polygon clip: every column is painted on integer rows, computed from the
  // face edge, which is what gives the face its crisp 1 px stepped silhouette.
  // Clipping a 0.5-slope polygon antialiases the top row of every odd column, so
  // the crest came out as alternating white and dark teeth against the water.
  // Body: one flat sheet per face, painted column by column along the face so
  // the lip follows the isometric diagonal. It is a *waterfall*, so it is
  // lighter than the water it lands in (the sheet is aerated) but never white —
  // white is reserved for the crest and the foam.
  for (let x = 0; x < W; x++) {
    const yTop = Math.round(topAt(x));
    const g = ctx.createLinearGradient(0, yTop, 0, yTop + H);
    // The column tone is a slow horizontal field: a cascade painted with one
    // gradient per column, identical in every column, reads as a hanging veil.
    const tone = 0.5 + 0.5 * Math.sin(x * 0.42 + seed * 0.7) * Math.cos(x * 0.17);
    g.addColorStop(0, `rgba(${Math.round(96 + tone * 20)},${Math.round(186 + tone * 16)},${Math.round(204 + tone * 12)},0.92)`);
    g.addColorStop(0.16, `rgba(${Math.round(84 + tone * 26)},${Math.round(180 + tone * 18)},${Math.round(200 + tone * 12)},0.9)`);
    g.addColorStop(0.52, `rgba(${Math.round(62 + tone * 26)},${Math.round(152 + tone * 22)},${Math.round(176 + tone * 16)},0.9)`);
    g.addColorStop(0.86, `rgba(${Math.round(108 + tone * 26)},${Math.round(192 + tone * 18)},${Math.round(206 + tone * 14)},0.9)`);
    g.addColorStop(1, `rgba(${Math.round(166 + tone * 24)},${Math.round(222 + tone * 14)},${Math.round(230 + tone * 10)},0.94)`);
    ctx.fillStyle = g;
    // Three rows above the face edge: the lip has to overhang the terrace riser,
    // or the riser peeks above the crest as a dark hairline.
    ctx.fillRect(x, yTop - 3, 1, H + 5);
  }

  // Falling streams: they widen as they accelerate and their brightness pulses
  // downward, which is what makes a still sheet read as moving water.
  const streams = 13;
  for (let i = 0; i < streams; i++) {
    const base = rnd() * W;
    const w0 = 0.9 + rnd() * 2;
    const speed = 0.7 + rnd() * 0.8;
    const bright = rnd() < 0.68;
    const strength = 0.14 + rnd() * 0.3;
    // A stream is one column of rows, not a pixel loop over the whole face: the
    // face is only 32 px wide, so the shear of a 3 px run is under 2 px and the
    // eye cannot tell. Baking stays inside the startup paint budget.
    for (let d = 0; d < H; d++) {
      const grow = 0.5 + 0.95 * (d / Math.max(1, H));
      const w = Math.max(1, Math.round(w0 * grow));
      if (w > 6) continue;
      const pulse = 0.5 + 0.5 * Math.sin((d / period + scroll * speed) * Math.PI * 4 + i);
      const px = base - w / 2;
      ctx.fillStyle = bright
        ? `rgba(248,255,255,${(strength * (0.35 + 0.65 * pulse)).toFixed(3)})`
        : `rgba(38,124,146,${(strength * 0.7 * (0.3 + 0.7 * pulse)).toFixed(3)})`;
      ctx.fillRect(Math.round(px), Math.round(topAt(px + w / 2)) + d, w, 1);
    }
  }

  // Crest: the lip curls over and breaks. It runs the whole width of the face,
  // so it continues into the face beside it: a fall line is one line.
  for (let x = 0; x < W; x++) {
    const yTop = Math.round(topAt(x));
    const curl = 1.6 + Math.sin(x * 0.55 + seed) * 0.9;
    // The lip catches the light: a thin white crest, then the shadow the water
    // throws on itself as it goes over.
    // One row below the face edge: the white crest sits *in* the sheet, so the
    // stepped silhouette of the face stays a mid tone and cannot read as teeth.
    ctx.fillStyle = 'rgba(246,254,255,0.9)';
    ctx.fillRect(x, yTop - 1, 1, Math.max(1, Math.round(curl)));
    // A soft shadow under the lip instead of a hard line: a 1 px dark row on
    // every column read as a dashed seam across the whole cascade.
    if (x % 2 === 0) {
      ctx.fillStyle = 'rgba(34,104,124,0.14)';
      ctx.fillRect(x, yTop + Math.round(curl), 1, 1);
    }
  }

  // Aerated base: the sheet breaks up where it hits the pool. The plunge pool
  // itself is a separate sprite on the receiving tile (see drawPlungeFoam),
  // because this face is covered by the lower water sheet from here down.
  const baseFrom = H - Math.min(H * 0.4, 12);
  for (let i = 0; i < 46; i++) {
    const x = rnd() * W;
    const d = baseFrom + rnd() * Math.max(1, H - baseFrom);
    ctx.globalAlpha = 0.3 + rnd() * 0.6;
    ctx.fillStyle = rnd() < 0.7 ? '#ffffff' : '#cdf3f6';
    ctx.fillRect(Math.round(x), Math.round(topAt(x)) + Math.round(d), 1 + Math.floor(rnd() * 3), 1);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

/**
 * The whitewash where a fall lands: a band that hugs the receiving tile's
 * upstream edge, painted in effect coordinates like the sheet itself.
 *
 * A round foam blob per receiving tile (the first attempt) drew a string of
 * pale ponds along the torrent, one per tile, because a fall line is as wide as
 * the river. The impact zone of a fall is not a circle either: it is the strip
 * of water the sheet plunges into, so the band follows the edge and fades
 * inward over a few pixels.
 */
function drawPlungeFoam(
  ctx: CanvasRenderingContext2D,
  frame: number,
  seed: number,
  mirror = 0,
): void {
  // Wider than a tile on purpose: the bands of two neighbouring receiving tiles
  // overlap, so the whitewash is one line along the fall instead of a row of
  // pale rectangles. The ends fade out for the same reason.
  const W = 40;
  const DEPTH = 12;
  const rnd = mulberry32(seed);
  const topAt = (x: number): number => x / 2;
  const endFade = (x: number): number => Math.min(1, Math.min(x, W - 1 - x) / 7);
  ctx.save();
  if (mirror) {
    ctx.translate(W, 0);
    ctx.scale(-1, 1);
  }
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(W, W / 2);
  ctx.lineTo(W, W / 2 + DEPTH);
  ctx.lineTo(0, DEPTH);
  ctx.closePath();
  ctx.clip();

  // The wash: brightest on the impact line, fading into the pool.
  for (let x = 0; x < W; x++) {
    const yTop = topAt(x);
    const g = ctx.createLinearGradient(0, yTop, 0, yTop + DEPTH);
    g.addColorStop(0, `rgba(255,255,255,${(0.72 * endFade(x)).toFixed(3)})`);
    g.addColorStop(0.35, `rgba(232,250,252,${(0.42 * endFade(x)).toFixed(3)})`);
    g.addColorStop(0.75, `rgba(200,238,242,${(0.14 * endFade(x)).toFixed(3)})`);
    g.addColorStop(1, 'rgba(190,232,238,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, yTop - 1, 1, DEPTH + 3);
  }
  // Churn: short streaks running away from the edge, and the spray that the
  // sheet throws up along it. Four frames keep it turning.
  const spin = (frame % 4) / 4;
  for (let i = 0; i < 26; i++) {
    const x = rnd() * W;
    const d = rnd() * DEPTH;
    const len = 1 + Math.round(rnd() * 3);
    ctx.globalAlpha = (0.22 + rnd() * 0.5) * (1 - d / (DEPTH + 2));
    ctx.fillStyle = rnd() < 0.65 ? '#ffffff' : '#ddf6f8';
    const wob = Math.round(Math.sin((x * 0.4 + spin * Math.PI * 2) + i) * 1.2);
    ctx.fillRect(Math.round(x + wob * 0.3), Math.round(topAt(x) + d), len, 1);
  }
  for (let i = 0; i < 9; i++) {
    const x = rnd() * W;
    ctx.globalAlpha = 0.25 + rnd() * 0.45;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.round(x), Math.round(topAt(x) - 2 - rnd() * 3), 1, 1);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Library
// ---------------------------------------------------------------------------

export interface TextureAsset {
  textures: Map<string, Texture>;
  /**
   * The frames that are fields rather than pixel art — clouds, their shadows,
   * the fog brush. Their base texture is sampled LINEAR and stays LINEAR at
   * every zoom: a gradient stretched three times on screen through NEAREST is
   * 3–4 px plateaus, which is exactly what the weather layer used to look like.
   */
  softBases: Set<BaseTexture>;
  dispose(): void;
}

export function buildTextures(): TextureAsset {
  // A single atlas keeps the whole sorted world in one WebGL2 sprite batch.
  const atlas = new AtlasBuilder();

  const groundVariants = 10;
  for (const def of BIOME_LIST) {
    for (let v = 0; v < groundVariants; v++) {
      atlas.add(`g:${def.id}:${v}`, SPRITE_W, SPRITE_H, (ctx) =>
        drawGround(ctx, def, 0x51a7 + def.id.length * 977 + v * 2971));
    }
  }
  // The earth a hand moved. A biome's ground is painted from its climate; the
  // earth a hand lays is painted from what it *is* (`MATERIALS`), so a causeway
  // of sand across a marsh and a pit cut into clay read as the substances they
  // are instead of as a slightly different meadow.
  for (const id of MATERIAL_IDS) {
    for (let v = 0; v < EARTH_VARIANTS; v++) {
      atlas.add(`e:${id}:${v}`, SPRITE_W, SPRITE_H, (ctx) =>
        drawEarth(ctx, id, v, 0x2b71 + id.length * 733 + v * 1613));
    }
  }

  const waterRetreats = 2;
  const waterFrames = 3;
  // One sheet per shore shape, and *no* depth in the key: the depth is a tint
  // (`waterTint`), so the eight depth buckets that used to be baked here are
  // gone and the sea cannot be quantised to the tile grid by the atlas layout.
  for (let mask = 0; mask < 16; mask++) {
    for (let retreat = 0; retreat < waterRetreats; retreat++) {
      for (let frame = 0; frame < waterFrames; frame++) {
        atlas.add(`w:${mask}:${retreat}:${frame}`, SPRITE_W, SPRITE_H, (ctx) =>
          drawWater(ctx, mask, retreat, frame, 0x2277 + mask * 7 + retreat * 13 + frame * 3));
      }
    }
  }

  // A face is two textures, not one per combination of the two: the *body* is
  // the substance the cut exposes (one bake per material), the *brim* is the
  // cover hanging over it (one neutral bake, tinted with the cover's colour),
  // and a step of one level is a neutral bank tinted the same way. Nine
  // substances and three textures instead of thirty-six pairs.
  atlas.add('bank', FACE_W, LEVEL_PX + 16, (ctx) => drawBank(ctx));
  for (let v = 0; v < 2; v++) {
    atlas.add(`brim:${v}`, FACE_W, BRIM_DEPTH + 16, (ctx) => drawBrim(ctx, 0x1f4b + v * 733, v));
  }
  for (const id of MATERIAL_IDS) {
    for (const levels of WALL_HEIGHTS) {
      for (let v = 0; v < 2; v++) {
        atlas.add(`face:${id}:${levels}:${v}`, FACE_W, levels * LEVEL_PX + 16, (ctx) =>
          drawBody(ctx, id, levels, 0x7a11 + id.length * 101 + levels * 17 + v * 977, v));
      }
    }
  }

  // Both faces of a fall are baked, never mirrored at draw time: a mirrored
  // sprite transform moves the sheet half a tile — the exact bug the cliff faces
  // had before they were split into two baked variants.
  const fallHeights = [1, 2, 3, 4, 6, 8, 12, 16, 24];
  const fallFrames = 5;
  for (const levels of fallHeights) {
    for (const dir of ['se', 'sw'] as const) {
      for (let frame = 0; frame < fallFrames; frame++) {
        atlas.add(`fall:${dir}:${levels}:${frame}`, 32, levels * LEVEL_PX + 16, (ctx) =>
          drawWaterfall(ctx, levels, frame, 0x9e3d + levels * 7, dir === 'se' ? 1 : 0));
      }
    }
  }
  // Two baked edges: `ne` is the face shared with (x, y-1) and `nw` with
  // (x-1, y), which are mirror images — baked, never a flipped transform.
  for (const edge of ['ne', 'nw'] as const) {
    for (let frame = 0; frame < 4; frame++) {
      atlas.add(`foam:${edge}:${frame}`, 40, 32, (ctx) =>
        drawPlungeFoam(ctx, frame, 0x4c17 + frame * 131, edge === 'nw' ? 1 : 0));
    }
  }

  const treeSpecies: TreeSpecies[] = [
    'pine', 'broadleaf', 'birch', 'palm', 'acacia', 'juniper', 'mangrove', 'cactus', 'agave', 'dead', 'shrub',
  ];
  for (const species of treeSpecies) {
    for (let v = 0; v < TREE_VARIANTS; v++) {
      const frame = treeFrame(species, v);
      // Every size band is baked in its shape specimens too (see flora.ts): a
      // wood is a population of individuals, not eight stamps of one tree.
      for (let s = 0; s < TREE_SPECIMENS; s++) {
        // Low scrub grows in both palettes, and the biome says which one is on
        // the ground: the same three shapes, green under a water surplus and
        // sage under a deficit (see `drawShrub`). Its frames are keyed by the
        // palette, so it has no palette-free bake.
        if (species === 'shrub') {
          for (const cover of ['lush', 'dry'] as const) {
            atlas.add(`tree:shrub:${cover}:${v}:${s}`, frame.w, frame.h, (ctx) =>
              drawTree(ctx, species, v, false, frame.w, frame.h, s, cover));
          }
          continue;
        }
        atlas.add(`tree:${species}:${v}:${s}:0`, frame.w, frame.h, (ctx) => drawTree(ctx, species, v, false, frame.w, frame.h, s));
        if (SNOWY_SPECIES.includes(species)) {
          atlas.add(`tree:${species}:${v}:${s}:1`, frame.w, frame.h, (ctx) => drawTree(ctx, species, v, true, frame.w, frame.h, s));
        }
      }
    }
    atlas.add(`shadow:${species}`, SHADOW_FRAME, SHADOW_FRAME, (ctx) => drawShadow(ctx, species));
  }
  // A stone's shadow is its own footprint (see boulder.ts): the outline the rock
  // stands on, flattened into the isometric plane and centred on the contact
  // point, so the shadow always covers the feet. The blurred ellipse it used to
  // be sat between the rock and the ground and read as a floating stone.
  for (let v = 0; v < ROCK_VARIANTS; v++) {
    atlas.add(`shadow:rock:${v}`, ROCK_SHADOW_FRAME.w, ROCK_SHADOW_FRAME.h, (ctx) => drawRockShadow(ctx, v));
  }

  for (let v = 0; v < ROCK_VARIANTS; v++) {
    atlas.add(`rock:${v}`, BOULDER_FRAME.w, BOULDER_FRAME.h, (ctx) => drawBoulder(ctx, v, 1));
    atlas.add(`pebble:${v}`, PEBBLE_FRAME.w, PEBBLE_FRAME.h, (ctx) => drawBoulder(ctx, v, PEBBLE_SCALE));
  }
  // Eight ground-cover silhouettes per kind, not four: with a 30 % chance of a
  // tuft per tile, four shapes put the identical sprite two tiles apart and the
  // meadow reads as wallpaper (see `drawTuft`).
  for (let v = 0; v < GROUND_VARIANTS; v++) {
    // The sward of a meadow and the straw of a steppe are the same tufts under a
    // different water balance: two palettes, one set of shapes.
    for (const cover of ['lush', 'dry'] as const) {
      atlas.add(`tuft:${cover}:${v}`, 16, 14, (ctx) => drawTuft(ctx, v, cover));
    }
    atlas.add(`flower:${v}`, 12, 12, (ctx) => drawFlower(ctx, v));
  }
  for (let v = 0; v < 4; v++) atlas.add(`reed:${v}`, 20, 30, (ctx) => drawReed(ctx, v));

  atlas.add('rain', 4, 22, drawRain);
  atlas.add('snow', 6, 6, drawSnow);
  atlas.add('splash', 10, 7, drawSplash);

  const textures = atlas.build(4096, 4096);

  // The weather layer is its own atlas, because it is the only art that is a
  // *gradient* rather than pixel art: clouds, the shadow a cloud lays down and
  // the fog brush. It is small (a dozen 320 × 160 frames), it is sampled LINEAR
  // and it is never switched to NEAREST with the rest of the world.
  const soft = new AtlasBuilder();
  for (let v = 0; v < 5; v++) {
    soft.add(`cloud:${v}`, CLOUD.W, CLOUD.H, (ctx) => drawCloud(ctx, v));
    soft.add(`cloudshadow:${v}`, CLOUD.W, CLOUD.H, (ctx) => drawCloudShadow(ctx, v));
  }
  soft.add('fog', 256, 256, drawFog);
  soft.add('ash', ASH_FRAME, ASH_FRAME, drawAsh);
  const softFrames = soft.build(1024, 1024);
  const softBases = new Set<BaseTexture>();
  softFrames.forEach((t, name) => {
    softBases.add(t.baseTexture);
    textures.set(name, t);
  });
  softBases.forEach((b) => {
    b.scaleMode = SCALE_MODES.LINEAR;
  });

  console.info(`[art] ${textures.size} sprite frames painted into two atlases`);
  return {
    textures,
    softBases,
    dispose: (): void => {
      const bases = new Set<BaseTexture>();
      textures.forEach((t) => bases.add(t.baseTexture));
      textures.clear();
      bases.forEach((b) => b.destroy());
    },
  };
}

// ---------------------------------------------------------------------------
// Lookup helpers
// ---------------------------------------------------------------------------

export class Art {
  readonly textures: Map<string, Texture>;
  private softBases: Set<BaseTexture>;
  private sampling: 'nearest' | 'linear' | null = null;

  constructor(asset: TextureAsset) {
    this.textures = asset.textures;
    this.softBases = asset.softBases;
  }

  /**
   * Sampling for the whole atlas. NEAREST keeps pixel art crisp at the play
   * zooms; LINEAR is used only by the overview band, where the atlas is
   * downscaled up to 10× and nearest-neighbour aliases into shimmer while the
   * camera pans. It is one property write per base texture, and only when the
   * band changes.
   */
  setSampling(mode: 'nearest' | 'linear'): void {
    if (this.sampling === mode) return;
    this.sampling = mode;
    const bases = new Set<BaseTexture>();
    this.textures.forEach((t) => bases.add(t.baseTexture));
    const scale = mode === 'linear' ? SCALE_MODES.LINEAR : SCALE_MODES.NEAREST;
    bases.forEach((b) => {
      // The weather atlas is a field, not pixel art: LINEAR is its own sampling
      // and the overview band is the only place the rest wants it too.
      if (this.softBases.has(b)) return;
      b.scaleMode = scale;
    });
  }

  tex(key: string): Texture {
    const t = this.textures.get(key);
    if (!t) throw new Error(`missing texture ${key}`);
    return t;
  }

  ground(biome: BiomeId, variant: number): Texture {
    return this.tex(`g:${biome}:${variant % 10}`);
  }

  /**
   * The ground an act laid: painted from the substance, not from the biome.
   * `variant` is the same slow per-tile field the biome ground uses, so a laid
   * patch varies across itself instead of repeating one tile.
   */
  earth(material: MaterialId, variant: number): Texture {
    return this.tex(`e:${material}:${variant % EARTH_VARIANTS}`);
  }

  /** The water sheet of a shore shape. The depth is not in the texture: it is
   * the sprite's tint (`waterTint`), which is what keeps the sea continuous
   * across tiles. */
  water(mask: number, retreat: number, frame: number): Texture {
    return this.tex(`w:${mask & 15}:${retreat % 2}:${frame % 3}`);
  }

  /**
   * The body of a riser: the substance it exposes. `levels` picks the smallest
   * baked height that covers the drop; the sprite is stretched from there.
   */
  body(material: MaterialId, levels: number, variant = 0): { texture: Texture; height: number } {
    let chosen = WALL_HEIGHTS[WALL_HEIGHTS.length - 1];
    for (const h of WALL_HEIGHTS) {
      if (h >= levels) {
        chosen = h;
        break;
      }
    }
    return {
      texture: this.tex(`face:${material}:${chosen}:${variant & 1}`),
      height: chosen * LEVEL_PX + 16,
    };
  }

  /**
   * A step of one level: the ground itself, baked neutral and tinted with its
   * own cover (`coverTint`), so it reads as the grass — or the clay, or the
   * snow — that rills into it.
   */
  bank(): Texture {
    return this.tex('bank');
  }

  /**
   * The cover hanging over a cut, baked neutral and tinted with the cover's own
   * colour: the lip of the ground the face was cut from.
   */
  brim(variant = 0): { texture: Texture; height: number } {
    return { texture: this.tex(`brim:${variant & 1}`), height: BRIM_DEPTH + 16 };
  }

  waterfall(levels: number, frame: number, dir: 'se' | 'sw'): Texture {
    let chosen = 24;
    for (const h of [1, 2, 3, 4, 6, 8, 12, 16, 24]) {
      if (h >= levels) {
        chosen = h;
        break;
      }
      chosen = h;
    }
    return this.tex(`fall:${dir}:${chosen}:${frame % 5}`);
  }

  foam(edge: 'ne' | 'nw', frame: number): Texture {
    return this.tex(`foam:${edge}:${frame % 4}`);
  }

  tree(
    species: TreeSpecies,
    variant: number,
    snowy: boolean,
    specimen = 0,
    cover: 'lush' | 'dry' = 'lush',
  ): Texture {
    const s = specimen % TREE_SPECIMENS;
    if (species === 'shrub') return this.tex(`tree:shrub:${cover}:${variant % TREE_VARIANTS}:${s}`);
    const snow = snowy && SNOWY_SPECIES.includes(species) ? 1 : 0;
    return this.tex(`tree:${species}:${variant % TREE_VARIANTS}:${s}:${snow}`);
  }

  shadow(species: TreeSpecies): Texture {
    return this.tex(`shadow:${species === 'shrub' ? 'broadleaf' : species}`);
  }

  rock(variant: number): Texture {
    return this.tex(`rock:${variant % ROCK_VARIANTS}`);
  }

  /** The stone's own footprint, centred on the point where it stands. */
  rockShadow(variant: number): Texture {
    return this.tex(`shadow:rock:${variant % ROCK_VARIANTS}`);
  }

  pebble(variant: number): Texture {
    return this.tex(`pebble:${variant % ROCK_VARIANTS}`);
  }

  tuft(variant: number, cover: 'lush' | 'dry' = 'lush'): Texture {
    return this.tex(`tuft:${cover}:${variant % GROUND_VARIANTS}`);
  }

  flower(variant: number): Texture {
    return this.tex(`flower:${variant % GROUND_VARIANTS}`);
  }

  reed(variant: number): Texture {
    return this.tex(`reed:${variant % 4}`);
  }

  cloud(variant: number): Texture {
    return this.tex(`cloud:${variant % 5}`);
  }

  /** The shadow of the same cloud: one silhouette, two textures. */
  cloudShadow(variant: number): Texture {
    return this.tex(`cloudshadow:${variant % 5}`);
  }
}

export function isSnowyBiome(id: BiomeId): boolean {
  const def = BIOMES[id];
  return def.snow > 0.45 || id === 'taiga';
}

export { mix, rgba, shade };
