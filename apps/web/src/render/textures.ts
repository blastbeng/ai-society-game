import { BaseTexture, Rectangle, SCALE_MODES, Texture } from 'pixi.js';
import { BIOMES, BIOME_LIST, type BiomeDef, type BiomeId, type TreeSpecies } from '@ais/world';
import { LEVEL_PX, SPRITE_H, SPRITE_W, TILE_H, TILE_PAD, TILE_W } from './iso';
import {
  BOULDER_CX, BOULDER_FRAME, BOULDER_H, BOULDER_W, PEBBLE_FRAME, PEBBLE_SCALE, ROCK_SHADOW_FRAME,
  boulderBaseShift, boulderFootprint, boulderOutline,
} from './boulder';
import {
  canvas, hardParallelogramMask, jaggedTriangle, mix, mulberry32, organicDiamondMask, rgba, shade, softBlob, speckle, stroke,
} from './paint';

/**
 * The entire visible art set is painted here, deterministically, from the same
 * palette the simulation uses. Nothing is loaded from a CDN and nothing is
 * hand-placed: it is a small asset pipeline, run once at startup, into three
 * sprite atlases that the WebGL2 batch draws in a handful of draw calls.
 */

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

function drawGround(ctx: CanvasRenderingContext2D, def: BiomeDef, variant: number, seed: number): void {
  const rnd = mulberry32(seed);
  const tone = (variant - 4.5) * 0.012;
  // Two of the ten variants are sun-dried: mixing a straw tone into a stand of
  // grass is what stops a meadow from reading as one flat hue. The variant comes
  // from a low-frequency field, so this makes patches, never a checkerboard.
  const dry = variant >= 8 ? 0.14 : 0;
  const straw = '#b9a86e';
  const base = mix(shade(def.ground[0], tone), straw, dry);
  const light = mix(shade(def.ground[1], tone), straw, dry * 0.6);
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

// ---------------------------------------------------------------------------
// Water
// ---------------------------------------------------------------------------

/**
 * Water tones are a ramp, not three buckets: the colour of the sheet has to
 * change so gently with depth that the contour where one bucket ends does not
 * draw a stair-step band across the middle of a lake.
 */
const WATER_SHALLOW: [string, string, string] = ['#2d8b9c', '#3698a4', '#54b4b1'];
const WATER_DEEP: [string, string, string] = ['#0f354a', '#143d54', '#1b475f'];
export const WATER_BUCKETS = 8;

export function waterTones(bucket: number): [string, string, string] {
  const t = Math.max(0, Math.min(1, bucket / (WATER_BUCKETS - 1)));
  // Heavy curve: the shallow buckets sit within a few RGB units of each other,
  // so the contour between two of them cannot draw a diamond-shaped step across
  // a lake. The bright turquoise of the shallows comes from the shore band.
  const k = Math.pow(t, 1.45);
  return [
    mix(WATER_SHALLOW[0], WATER_DEEP[0], k),
    mix(WATER_SHALLOW[1], WATER_DEEP[1], k),
    mix(WATER_SHALLOW[2], WATER_DEEP[2], k),
  ];
}

/** Depth of each bucket, in metres. Fine in the shallows where the eye reads the
 * shore, coarse in the abyss where everything is one dark blue. */
const WATER_DEPTH_STEPS = [0.35, 0.8, 1.6, 2.6, 4.5, 8, 16];

export function waterBucket(depth: number): number {
  for (let i = 0; i < WATER_DEPTH_STEPS.length; i++) {
    if (depth <= WATER_DEPTH_STEPS[i]) return i;
  }
  return WATER_BUCKETS - 1;
}

function drawWater(
  ctx: CanvasRenderingContext2D,
  depth: number,
  mask: number,
  /** How far the waterline retires inside the tile on land edges, in 3 px
   * steps (0..3). It comes from the elevation field: a tile whose bed is barely
   * below the surface is a wet flat, not a pool, and the shore has to move. */
  retreat: number,
  frame: number,
  seed: number,
): void {
  const rnd = mulberry32(seed);
  const [deep, mid, light] = waterTones(depth);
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
// Cliffs
// ---------------------------------------------------------------------------

type WallGroup = 'green' | 'dry' | 'snow' | 'rock';

const WALL_GROUPS: Record<WallGroup, { rock: [string, string, string]; top: string; moss: string; snow?: boolean }> = {
  green: { rock: ['#6f5a40', '#55432d', '#897050'], top: '#6f9f49', moss: '#557a3e' },
  dry: { rock: ['#b08a63', '#8a6746', '#c8a379'], top: '#a89c63', moss: '#7f7749' },
  snow: { rock: ['#88949d', '#66737d', '#a8b6bf'], top: '#e7f0f1', moss: '#c7d7dd', snow: true },
  rock: { rock: ['#726c62', '#534e47', '#8b8477'], top: '#777265', moss: '#5e6a50' },
};

export function wallGroupFor(biome: BiomeId): WallGroup {
  if (biome === 'snow' || biome === 'glacier') return 'snow';
  if (biome === 'beach' || biome === 'desert' || biome === 'colddesert' || biome === 'badlands'
    || biome === 'steppe' || biome === 'prairie' || biome === 'savanna') return 'dry';
  if (biome === 'alpine' || biome === 'volcanic' || biome === 'ocean' || biome === 'shallow') return 'rock';
  return 'green';
}

/**
 * Wall art is baked at four cliff heights and the sprite is stretched to the
 * exact terrace difference. A handful of tall frames keeps the single atlas
 * small without ever drawing a cliff at the wrong height.
 */
const WALL_HEIGHTS: number[] = [1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48];

function drawWall(
  ctx: CanvasRenderingContext2D,
  group: WallGroup,
  levels: number,
  seed: number,
  mirror = 0,
): void {
  const def = WALL_GROUPS[group];
  const W = 32;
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
  // A one-terrace step is a bank, not a wall. The gradient used to fall to
  // -0.44 of the ground tone, which painted every meadow terrace as a dark green
  // ribbon and turned rolling grassland into a hedge maze at 1x and 0.75x. A bank
  // is read by a lit lip and a contact shadow, not by a dark body.
  const stops: [number, number][] = levels <= 1
    ? [[0, 0.16], [0.18, 0.05], [0.6, -0.06], [0.86, -0.15], [1, -0.24]]
    : [[0, 0.1], [0.5, 0], [1, -0.34]];

  // The face is painted two pixels past the mask on both sides: the mask keeps a
  // two-pixel tolerance band to close the seams against the neighbouring tiles,
  // and an unpainted pixel there would come out pure black.
  for (let x = 0; x < W; x++) {
    const yTop = topAt(x);
    const g = ctx.createLinearGradient(0, yTop - 2, 0, yTop + H + 2);
    for (const [t, v] of stops) g.addColorStop(t, shade(levels <= 1 ? def.top : def.rock[0], v));
    ctx.fillStyle = g;
    ctx.fillRect(x, yTop - 2, 1, H + 4);
  }

  if (levels > 1) {
    // Rock strata: irregular bands in face coordinates, following the slope.
    for (let i = 0; i < 22; i++) {
      const x0 = Math.floor(rnd() * W * 0.4);
      const d = rnd() * H;
      const len = 10 + rnd() * (W - x0);
      const h = 1 + rnd() * (3 + H * 0.12);
      ctx.globalAlpha = 0.1 + rnd() * 0.16;
      ctx.fillStyle = rnd() < 0.55 ? shade(def.rock[2], -0.05) : shade(def.rock[1], 0.04);
      ctx.beginPath();
      for (let k = 0; k <= 4; k++) {
        const x = flipX(Math.min(W - 1, x0 + (len * k) / 4));
        ctx.lineTo(x, topAt(x) + d + (rnd() - 0.5) * 2);
      }
      for (let k = 4; k >= 0; k--) {
        const x = flipX(Math.min(W - 1, x0 + (len * k) / 4));
        ctx.lineTo(x, topAt(x) + d + h);
      }
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    // Cracks.
    for (let i = 0; i < 6; i++) {
      let x = 3 + rnd() * (W - 6);
      let d = rnd() * H * 0.75;
      const pts: [number, number][] = [];
      const n = 3 + Math.floor(rnd() * 4);
      for (let k = 0; k < n; k++) {
        const px = flipX(x);
        pts.push([px, topAt(px) + d]);
        x = Math.max(0, Math.min(W - 1, x + (rnd() - 0.5) * 4));
        d = Math.min(H, d + 3 + rnd() * 8);
      }
      const px = flipX(x);
      pts.push([px, topAt(px) + d]);
      stroke(ctx, pts, '#332c26', 1, 0.45);
    }
    // Grass or snow lip along the top edge.
    const lip = 4 + Math.round(rnd() * 3);
    for (let x = 0; x < W; x++) {
      const px = flipX(x);
      ctx.fillStyle = shade(def.top, (rnd() - 0.5) * 0.1);
      ctx.fillRect(px, topAt(px), 1, lip + (x % 3 === 0 ? 1 : 0));
    }
    // Moss and hangovers.
    for (let i = 0; i < 9; i++) {
      const px = flipX(rnd() * W);
      ctx.globalAlpha = 0.25 + rnd() * 0.3;
      ctx.fillStyle = def.moss;
      ctx.fillRect(px, topAt(px) + lip + rnd() * 7, 1 + Math.floor(rnd() * 2), 2 + Math.floor(rnd() * 4));
      ctx.globalAlpha = 1;
    }
    if (def.snow) {
      ctx.globalAlpha = 0.75;
      for (let i = 0; i < 14; i++) {
        const px = flipX(rnd() * W);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(px, topAt(px) + 2 + rnd() * 5, 2, 1);
      }
      ctx.globalAlpha = 1;
    }
  } else {
    // A single terrace step is a grassy bank, not a rock face and not a hedge.
    // It is read by its shading, not by drawn texture: a lit lip at the top, a
    // mid body, and a shadow that dissolves into the tile in front of it.
    for (let i = 0; i < 8; i++) {
      const px = flipX(2 + rnd() * (W - 4));
      ctx.fillStyle = shade(def.top, 0.2 + rnd() * 0.1);
      ctx.fillRect(px, topAt(px) + 1, 1, 2 + Math.floor(rnd() * 2));
    }
    for (let i = 0; i < 4; i++) {
      const px = flipX(3 + rnd() * (W - 7));
      const d = 4 + Math.floor(rnd() * Math.max(1, H - 6));
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = shade(def.rock[0], -0.05);
      ctx.fillRect(px, topAt(px) + d, 2 + Math.floor(rnd() * 2), 1);
      ctx.globalAlpha = 1;
    }
    // Tufts hanging over the lip.
    for (let i = 0; i < 5; i++) {
      const px = flipX(2 + rnd() * (W - 4));
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = shade(def.top, -0.24);
      ctx.fillRect(px, topAt(px) + 2, 1, 1 + Math.floor(rnd() * 3));
      ctx.globalAlpha = 1;
    }
  }

  // Contact shadow along the base of the face, in face coordinates too.
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = '#101a0c';
  for (let x = 0; x < W; x++) ctx.fillRect(x, topAt(x) + H - 2, 1, 2);
  ctx.globalAlpha = 1;
  hardParallelogramMask(ctx, W, totalH, 16, H);
}

// ---------------------------------------------------------------------------
// Trees and props
// ---------------------------------------------------------------------------

function leafyBlob(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rnd: () => number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  const n = 13;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 0.72 + rnd() * 0.42;
    const px = x + Math.cos(a) * rx * k;
    const py = y + Math.sin(a) * ry * k;
    i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

function drawPine(ctx: CanvasRenderingContext2D, variant: number, snowy: boolean): void {
  const rnd = mulberry32(7919 + variant * 131 + (snowy ? 7 : 0));
  const cx = 48;
  // Trunk and roots.
  ctx.fillStyle = '#4a3424';
  ctx.fillRect(cx - 4, 96, 9, 46);
  ctx.fillStyle = '#6b4c31';
  ctx.fillRect(cx - 3, 98, 3, 42);
  ctx.fillStyle = '#332216';
  ctx.fillRect(cx + 3, 98, 2, 42);
  ctx.fillRect(cx - 8, 138, 16, 4);
  ctx.fillRect(cx - 12, 140, 5, 2);
  ctx.fillRect(cx + 7, 140, 5, 2);

  const deep = '#1f4527';
  const dark = '#295832';
  const mid = '#356b3b';
  const lite = '#4f8a48';
  const glow = '#77af62';
  const layers = 7;
  for (let i = 0; i < layers; i++) {
    const t = i / (layers - 1);
    const top = 4 + t * 78;
    const half = 10 + t * 29;
    const height = 26 + t * 14;
    // Dark silhouette.
    jaggedTriangle(ctx, cx + (rnd() - 0.5) * 2, top, half, height, rnd, 11);
    ctx.fillStyle = i < 3 ? mid : dark;
    ctx.fill();
    ctx.save();
    ctx.clip();
    // Left lit face.
    ctx.globalAlpha = 0.62;
    ctx.fillStyle = i < 3 ? lite : mid;
    ctx.beginPath();
    ctx.moveTo(cx - half, top + height);
    ctx.lineTo(cx, top);
    ctx.lineTo(cx + half * 0.05, top + height * 0.62);
    ctx.closePath();
    ctx.fill();
    // Right shadow face.
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = deep;
    ctx.beginPath();
    ctx.moveTo(cx + half, top + height);
    ctx.lineTo(cx, top);
    ctx.lineTo(cx - half * 0.05, top + height * 0.6);
    ctx.closePath();
    ctx.fill();
    // Needles: fine flecks, not confetti.
    ctx.globalAlpha = 0.5;
    for (let k = 0; k < 26; k++) {
      const sx = cx + (rnd() - 0.5) * half * 1.75;
      const sy = top + 3 + rnd() * height;
      ctx.fillStyle = rnd() < 0.45 ? glow : deep;
      ctx.fillRect(Math.round(sx), Math.round(sy), 1, 1 + Math.floor(rnd() * 2));
    }
    if (snowy) {
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = '#eef6f7';
      for (let k = 0; k < 13; k++) {
        const sx = cx - half + rnd() * half * 1.75;
        const sy = top + 1 + (Math.abs(sx - cx) / half) * height * 0.82 + rnd() * 2;
        ctx.fillRect(Math.floor(sx), Math.floor(sy), 2 + Math.floor(rnd() * 3), 1);
      }
    }
    ctx.restore();
  }
  // A few needles on the trunk for depth.
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = dark;
  for (let i = 0; i < 10; i++) ctx.fillRect(cx - 8 + rnd() * 16, 96 + rnd() * 36, 1, 2);
  ctx.globalAlpha = 1;
}

function drawBroadleaf(ctx: CanvasRenderingContext2D, variant: number, snowy: boolean): void {
  const rnd = mulberry32(104729 + variant * 271 + (snowy ? 11 : 0));
  const cx = 56;
  const scale = 0.92 + (variant % 3) * 0.05;
  // Trunk and roots.
  ctx.fillStyle = '#4f3826';
  ctx.fillRect(cx - 5, 78, 10, 58);
  ctx.fillStyle = '#6d4f33';
  ctx.fillRect(cx - 4, 80, 3, 56);
  ctx.fillStyle = '#352418';
  ctx.fillRect(cx + 4, 80, 2, 56);
  ctx.fillRect(cx - 11, 132, 22, 5);
  ctx.fillRect(cx - 15, 136, 7, 3);
  ctx.fillRect(cx + 8, 136, 7, 3);
  // Branches reaching into the crown.
  stroke(ctx, [[cx, 92], [cx - 22, 70], [cx - 30, 58]], '#4f3826', 4, 1);
  stroke(ctx, [[cx, 86], [cx + 22, 64], [cx + 31, 52]], '#4f3826', 3, 1);
  stroke(ctx, [[cx, 96], [cx + 12, 82]], '#4f3826', 2, 1);

  const deep = '#22452a';
  const dark = '#2c5832';
  const mid = '#3a7039';
  const light = '#4f8a43';
  const glow = '#73a95a';

  // Three overlapping crowns: back (dark), body, lit top-left.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + rnd() * 0.5;
    const r = 12 + rnd() * 13;
    leafyBlob(ctx, cx + Math.cos(a) * (18 + rnd() * 14) * scale, 62 + Math.sin(a) * (13 + rnd() * 10) * scale, r * 1.15, r * 0.9, rnd, i % 3 === 0 ? dark : deep);
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rnd() * 0.4;
    const r = 10 + rnd() * 11;
    leafyBlob(ctx, cx + Math.cos(a) * (14 + rnd() * 17) * scale, 54 + Math.sin(a) * (12 + rnd() * 12) * scale, r, r * 0.86, rnd, i % 3 === 0 ? light : mid);
  }
  for (let i = 0; i < 6; i++) {
    const a = Math.PI * 0.9 + rnd() * Math.PI * 0.9;
    const r = 7 + rnd() * 9;
    leafyBlob(ctx, cx - 12 + Math.cos(a) * 20 * scale, 42 + Math.sin(a) * 17 * scale, r, r * 0.85, rnd, i % 2 === 0 ? glow : light);
  }
  // Leaf flecks and a dark underside.
  ctx.globalAlpha = 0.5;
  for (let i = 0; i < 60; i++) {
    const x = cx - 42 + rnd() * 84;
    const y = 18 + rnd() * 64;
    const dx = (x - cx) / 44;
    const dy = (y - 54) / 40;
    if (dx * dx + dy * dy > 1) continue;
    ctx.fillStyle = rnd() < 0.5 ? glow : deep;
    ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
  }
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = deep;
  for (let i = 0; i < 7; i++) {
    const x = cx - 26 + rnd() * 52;
    const y = 74 + rnd() * 12;
    ctx.fillRect(Math.round(x), Math.round(y), 2 + Math.floor(rnd() * 3), 2);
  }
  ctx.globalAlpha = 1;
  if (snowy) {
    ctx.globalAlpha = 0.9;
    for (let i = 0; i < 24; i++) {
      const x = cx - 36 + rnd() * 72;
      const y = 16 + rnd() * 36;
      const dx = (x - cx) / 42;
      const dy = (y - 50) / 38;
      if (dx * dx + dy * dy > 1) continue;
      ctx.fillStyle = '#eef5f6';
      ctx.fillRect(Math.floor(x), Math.floor(y), 2 + Math.floor(rnd() * 4), 1);
    }
    ctx.globalAlpha = 1;
  }
}

function drawPalm(ctx: CanvasRenderingContext2D, variant: number): void {
  const rnd = mulberry32(15485863 + variant * 97);
  const cx = 50;
  ctx.save();
  ctx.strokeStyle = '#6a4a2c';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, 150);
  ctx.quadraticCurveTo(cx + 8, 108, cx + 16, 62);
  ctx.stroke();
  ctx.strokeStyle = '#8b653d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx + 1, 148);
  ctx.quadraticCurveTo(cx + 10, 106, cx + 17, 64);
  ctx.stroke();
  const fx = cx + 16;
  const fy = 60;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.2;
    const len = 32 + rnd() * 16;
    const ex = fx + Math.cos(a) * len;
    const ey = fy + Math.sin(a) * len * 0.55 + 4;
    ctx.strokeStyle = i % 2 ? '#2c6b35' : '#3c8642';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.quadraticCurveTo(fx + Math.cos(a) * len * 0.5, fy + Math.sin(a) * len * 0.2 - 8, ex, ey);
    ctx.stroke();
    ctx.lineWidth = 1;
    for (let k = 2; k < 8; k++) {
      const t = k / 8;
      const px = fx + (ex - fx) * t;
      const py = fy + (ey - fy) * t - Math.sin(t * Math.PI) * 7;
      ctx.strokeStyle = '#347a3b';
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + (rnd() - 0.5) * 3, py + 4 + rnd() * 4);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawDeadTree(ctx: CanvasRenderingContext2D, variant: number): void {
  const rnd = mulberry32(32452843 + variant * 71);
  const cx = 42;
  ctx.strokeStyle = '#5b5041';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, 124);
  ctx.lineTo(cx + 2, 36);
  ctx.stroke();
  ctx.strokeStyle = '#6f6453';
  ctx.lineWidth = 3;
  for (let i = 0; i < 7; i++) {
    const y = 40 + rnd() * 70;
    const dir = rnd() < 0.5 ? -1 : 1;
    const len = 12 + rnd() * 22;
    ctx.beginPath();
    ctx.moveTo(cx + 2, y);
    ctx.quadraticCurveTo(cx + dir * len * 0.5, y - 6, cx + dir * len, y - 10 - rnd() * 8);
    ctx.stroke();
  }
}

function drawShrub(ctx: CanvasRenderingContext2D, variant: number): void {
  const rnd = mulberry32(49979687 + variant * 53);
  const cx = 26;
  for (let i = 0; i < 8; i++) {
    const x = cx + (rnd() - 0.5) * 24;
    const y = 34 + (rnd() - 0.5) * 10;
    ctx.fillStyle = ['#3d7a3b', '#4d8f45', '#5ba24f'][i % 3];
    ctx.beginPath();
    ctx.arc(x, y, 7 + rnd() * 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 0.5;
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = rnd() < 0.5 ? '#82b86a' : '#28572c';
    ctx.fillRect(8 + rnd() * 36, 20 + rnd() * 22, 1, 1);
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
  ctx.filter = 'blur(2.5px)';
  ctx.fillStyle = 'rgba(8,18,28,0.62)';
  ctx.beginPath();
  boulderFootprint(variant).forEach(([x, y], i) => {
    const px = cx + (x - BOULDER_CX);
    const py = cy + y;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.fill();
  ctx.filter = 'none';
}

function drawTuft(ctx: CanvasRenderingContext2D, variant: number): void {
  const rnd = mulberry32(86028121 + variant * 31);
  const colors = ['#5c8a3c', '#6f9d46', '#82af55'];
  // Base clump.
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = '#3f6a30';
  ctx.beginPath();
  ctx.ellipse(8, 12, 6, 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  for (let i = 0; i < 9; i++) {
    const x = 3 + rnd() * 10;
    const len = 4 + rnd() * 6;
    const lean = (rnd() - 0.5) * 3;
    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath();
    ctx.moveTo(x - 0.8, 12);
    ctx.lineTo(x + lean, 12 - len);
    ctx.lineTo(x + 0.8, 12);
    ctx.closePath();
    ctx.fill();
  }
}

function drawFlower(ctx: CanvasRenderingContext2D, variant: number): void {
  const rnd = mulberry32(982451653 + variant * 41);
  const colors = ['#f4d35e', '#f7f1dc', '#e79ab5', '#b7a7e8'];
  const color = colors[variant % colors.length];
  stroke(ctx, [[6, 12], [6 + (rnd() - 0.5) * 2, 5]], '#4c7d3a', 1, 1);
  ctx.fillStyle = color;
  ctx.fillRect(5, 3, 3, 2);
  ctx.fillRect(4, 4, 5, 1);
  ctx.fillStyle = '#f0c14b';
  ctx.fillRect(6, 4, 1, 1);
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

function drawShadow(ctx: CanvasRenderingContext2D, species: TreeSpecies): void {
  const rnd = mulberry32(3571 + species.length * 17);
  ctx.filter = 'blur(3px)';
  ctx.fillStyle = 'rgba(8,18,28,0.55)';
  if (species === 'pine') {
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.ellipse(56 + (rnd() - 0.5) * 10, 56 + i * 7, 34 - i * 4, 9 - i, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (species === 'palm') {
    ctx.beginPath();
    ctx.ellipse(56, 58, 18, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.ellipse(56 + Math.cos(i) * 30, 58 + Math.sin(i) * 9, 12, 4, i, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (species === 'dead') {
    ctx.beginPath();
    ctx.ellipse(56, 60, 12, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.ellipse(56 + (rnd() - 0.5) * 46, 52 + (rnd() - 0.5) * 22, 16 + rnd() * 12, 13 + rnd() * 8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.filter = 'none';
}

// ---------------------------------------------------------------------------
// Weather and ambience
// ---------------------------------------------------------------------------

function drawCloud(ctx: CanvasRenderingContext2D, variant: number): void {
  const rnd = mulberry32(32416190071 + variant * 29);
  for (let i = 0; i < 12; i++) {
    const x = 70 + rnd() * 220;
    const y = 60 + rnd() * 60;
    softBlob(ctx, x, y, 36 + rnd() * 48, 22 + rnd() * 28, '#eef5f8', 0.5 + rnd() * 0.3);
  }
}

function drawRain(ctx: CanvasRenderingContext2D): void {
  const g = ctx.createLinearGradient(0, 0, 0, 18);
  g.addColorStop(0, 'rgba(190,230,255,0)');
  g.addColorStop(0.4, 'rgba(190,230,255,0.7)');
  g.addColorStop(1, 'rgba(220,245,255,0.15)');
  ctx.fillStyle = g;
  ctx.fillRect(1, 0, 1, 18);
}

function drawSnow(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.arc(3, 3, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(220,240,255,0.6)';
  ctx.fillRect(2, 1, 1, 1);
}

function drawSplash(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = 'rgba(230,250,255,0.8)';
  ctx.fillRect(0, 0, 1, 1);
  ctx.fillRect(2, 1, 1, 1);
  ctx.fillRect(4, 0, 1, 1);
  ctx.fillRect(1, 3, 1, 1);
  ctx.fillRect(3, 3, 1, 1);
}

function drawFog(ctx: CanvasRenderingContext2D): void {
  const rnd = mulberry32(1046527);
  const img = ctx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const n = (Math.sin(x * 0.03 + Math.sin(y * 0.04) * 2) + Math.sin(y * 0.026 - x * 0.01) + 2) / 4;
      const a = Math.max(0, n - 0.2) * 80;
      const i = (y * 256 + x) * 4;
      img.data[i] = 220;
      img.data[i + 1] = 235;
      img.data[i + 2] = 245;
      img.data[i + 3] = a + rnd() * 10;
    }
  }
  ctx.putImageData(img, 0, 0);
}

/**
 * The water that spills over ONE terrace face.
 *
 * Two rules decide the shape of this painter, and both come from bugs that are
 * visible on screen:
 *
 * 1. **Face coordinates.** Every measurement is `d` = depth below the isometric
 *    top edge, exactly as `drawWall` does it. A gradient in texture space is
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
  dispose(): void;
}

export function buildTextures(): TextureAsset {
  // A single atlas keeps the whole sorted world in one WebGL2 sprite batch.
  const atlas = new AtlasBuilder();

  const groundVariants = 10;
  for (const def of BIOME_LIST) {
    for (let v = 0; v < groundVariants; v++) {
      atlas.add(`g:${def.id}:${v}`, SPRITE_W, SPRITE_H, (ctx) =>
        drawGround(ctx, def, v, 0x51a7 + def.id.length * 977 + v * 2971));
    }
  }

  const waterRetreats = 2;
  const waterFrames = 3;
  // Open water only needs the depth ramp; a tile that touches land is shallow
  // wherever it is, so the shore frames carry three buckets and both retreats.
  for (let mask = 0; mask < 16; mask++) {
    const depths = mask === 0
      ? Array.from({ length: WATER_BUCKETS }, (_, i) => i)
      : [0, 1, 2];
    for (const depth of depths) {
      for (let retreat = 0; retreat < waterRetreats; retreat++) {
        for (let frame = 0; frame < waterFrames; frame++) {
          atlas.add(`w:${depth}:${mask}:${retreat}:${frame}`, SPRITE_W, SPRITE_H, (ctx) =>
            drawWater(ctx, depth, mask, retreat, frame, 0x2277 + depth * 31 + mask * 7 + retreat * 13 + frame * 3));
        }
      }
    }
  }

  for (const group of Object.keys(WALL_GROUPS) as WallGroup[]) {
    for (const levels of WALL_HEIGHTS) {
      for (let v = 0; v < 2; v++) {
        atlas.add(`wall:${group}:${levels}:${v}`, 32, levels * LEVEL_PX + 16, (ctx) =>
          drawWall(ctx, group, levels, 0x7a11 + group.length * 101 + levels * 17 + v * 977, v));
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

  const treeSpecies: TreeSpecies[] = ['pine', 'broadleaf', 'palm', 'dead', 'shrub'];
  for (const species of treeSpecies) {
    for (let v = 0; v < 5; v++) {
      if (species === 'pine') {
        atlas.add(`tree:pine:${v}:0`, 96, 144, (ctx) => drawPine(ctx, v, false));
        atlas.add(`tree:pine:${v}:1`, 96, 144, (ctx) => drawPine(ctx, v, true));
      } else if (species === 'broadleaf') {
        atlas.add(`tree:broadleaf:${v}:0`, 112, 144, (ctx) => drawBroadleaf(ctx, v, false));
        atlas.add(`tree:broadleaf:${v}:1`, 112, 144, (ctx) => drawBroadleaf(ctx, v, true));
      } else if (species === 'palm') {
        atlas.add(`tree:palm:${v}:0`, 100, 160, (ctx) => drawPalm(ctx, v));
      } else if (species === 'dead') {
        atlas.add(`tree:dead:${v}:0`, 84, 128, (ctx) => drawDeadTree(ctx, v));
      } else {
        atlas.add(`tree:shrub:${v}:0`, 52, 44, (ctx) => drawShrub(ctx, v));
      }
    }
  }
  for (const species of ['pine', 'broadleaf', 'palm', 'dead'] as TreeSpecies[]) {
    atlas.add(`shadow:${species}`, 112, 112, (ctx) => drawShadow(ctx, species));
  }
  // A stone's shadow is its own footprint (see boulder.ts): the outline the rock
  // stands on, flattened into the isometric plane and centred on the contact
  // point, so the shadow always covers the feet. The blurred ellipse it used to
  // be sat between the rock and the ground and read as a floating stone.
  for (let v = 0; v < 4; v++) {
    atlas.add(`shadow:rock:${v}`, ROCK_SHADOW_FRAME.w, ROCK_SHADOW_FRAME.h, (ctx) => drawRockShadow(ctx, v));
  }

  for (let v = 0; v < 4; v++) {
    atlas.add(`rock:${v}`, BOULDER_FRAME.w, BOULDER_FRAME.h, (ctx) => drawBoulder(ctx, v, 1));
    atlas.add(`pebble:${v}`, PEBBLE_FRAME.w, PEBBLE_FRAME.h, (ctx) => drawBoulder(ctx, v, PEBBLE_SCALE));
    atlas.add(`tuft:${v}`, 16, 14, (ctx) => drawTuft(ctx, v));
    atlas.add(`flower:${v}`, 12, 12, (ctx) => drawFlower(ctx, v));
    atlas.add(`reed:${v}`, 20, 30, (ctx) => drawReed(ctx, v));
  }

  for (let v = 0; v < 5; v++) atlas.add(`cloud:${v}`, 320, 160, (ctx) => drawCloud(ctx, v));
  atlas.add('rain', 3, 18, drawRain);
  atlas.add('snow', 6, 6, drawSnow);
  atlas.add('splash', 6, 6, drawSplash);
  atlas.add('fog', 256, 256, drawFog);

  const textures = atlas.build(4096, 4096);
  console.info(`[art] ${textures.size} sprite frames painted into one atlas`);
  return {
    textures,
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
  private sampling: 'nearest' | 'linear' | null = null;

  constructor(asset: TextureAsset) {
    this.textures = asset.textures;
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

  water(depth: number, mask: number, retreat: number, frame: number): Texture {
    const m = mask & 15;
    const d = m === 0 ? Math.max(0, Math.min(WATER_BUCKETS - 1, depth)) : Math.min(2, depth);
    return this.tex(`w:${d}:${m}:${retreat % 2}:${frame % 3}`);
  }

  wall(biome: BiomeId, levels: number, variant = 0): { texture: Texture; height: number } {
    const group = wallGroupFor(biome);
    let chosen = WALL_HEIGHTS[WALL_HEIGHTS.length - 1];
    for (const h of WALL_HEIGHTS) {
      if (h >= levels) {
        chosen = h;
        break;
      }
    }
    return {
      texture: this.tex(`wall:${group}:${chosen}:${variant & 1}`),
      height: chosen * LEVEL_PX + 16,
    };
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

  tree(species: TreeSpecies, variant: number, snowy: boolean): Texture {
    if (species === 'shrub') return this.tex(`tree:shrub:${variant % 5}:0`);
    if (species === 'palm' || species === 'dead') return this.tex(`tree:${species}:${variant % 5}:0`);
    return this.tex(`tree:${species}:${variant % 5}:${snowy ? 1 : 0}`);
  }

  shadow(species: TreeSpecies): Texture {
    return this.tex(`shadow:${species === 'shrub' ? 'broadleaf' : species}`);
  }

  rock(variant: number): Texture {
    return this.tex(`rock:${variant % 4}`);
  }

  /** The stone's own footprint, centred on the point where it stands. */
  rockShadow(variant: number): Texture {
    return this.tex(`shadow:rock:${variant % 4}`);
  }

  pebble(variant: number): Texture {
    return this.tex(`pebble:${variant % 4}`);
  }

  tuft(variant: number): Texture {
    return this.tex(`tuft:${variant % 4}`);
  }

  flower(variant: number): Texture {
    return this.tex(`flower:${variant % 4}`);
  }

  reed(variant: number): Texture {
    return this.tex(`reed:${variant % 4}`);
  }

  cloud(variant: number): Texture {
    return this.tex(`cloud:${variant % 5}`);
  }
}

export function isSnowyBiome(id: BiomeId): boolean {
  const def = BIOMES[id];
  return def.snow > 0.45 || id === 'taiga';
}

export { mix, rgba, shade };
