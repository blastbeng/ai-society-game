/** Tiny deterministic painting kit for the procedural pixel-art atlas. */

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function parseHex(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export function toHex(r: number, g: number, b: number): string {
  const c = (v: number): string => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

export function shade(hex: string, amount: number): string {
  const [r, g, b] = parseHex(hex);
  if (amount >= 0) return toHex(r + (255 - r) * amount, g + (255 - g) * amount, b + (255 - b) * amount);
  return toHex(r * (1 + amount), g * (1 + amount), b * (1 + amount));
}

export function mix(hexA: string, hexB: string, t: number): string {
  const [ar, ag, ab] = parseHex(hexA);
  const [br, bg, bb] = parseHex(hexB);
  return toHex(ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t);
}

export function rgba(hex: string, alpha: number): string {
  const [r, g, b] = parseHex(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

export function canvas(w: number, h: number): { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return { c, ctx };
}

export function diamondPath(ctx: CanvasRenderingContext2D, w = 64, h = 32): void {
  ctx.beginPath();
  ctx.moveTo(w / 2, 0);
  ctx.lineTo(w, h / 2);
  ctx.lineTo(w / 2, h);
  ctx.lineTo(0, h / 2);
  ctx.closePath();
}

/** Kill canvas anti-aliasing on the tile boundary. Two neighbouring tiles then
 * share the exact same pixel edge, which is what removes the faint grid that
 * alpha-blended diamond edges leave at every tile border. */
export function hardDiamondMask(ctx: CanvasRenderingContext2D, w = 64, h = 32): void {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const hx = w / 2;
  const hy = h / 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const inside = Math.abs(x + 0.5 - hx) / hx + Math.abs(y + 0.5 - hy) / hy <= 1.035;
      d[(y * w + x) * 4 + 3] = inside ? d[(y * w + x) * 4 + 3] : 0;
      if (inside && d[(y * w + x) * 4 + 3] === 0) d[(y * w + x) * 4 + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

/** Coherent value noise on a square lattice, sampled in [0,1)² — a cheap 2D
 * field the painters use to make edges irregular instead of ruled. */
export function latticeNoise(seed: number, cells = 9): (x: number, y: number) => number {
  const rnd = mulberry32(seed);
  const v = new Float32Array(cells * cells);
  for (let i = 0; i < v.length; i++) v[i] = rnd();
  const smooth = (t: number): number => t * t * (3 - 2 * t);
  return (x: number, y: number): number => {
    const fx = Math.max(0, Math.min(0.999, x)) * cells;
    const fy = Math.max(0, Math.min(0.999, y)) * cells;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = smooth(fx - x0);
    const ty = smooth(fy - y0);
    const x1 = (x0 + 1) % cells;
    const y1 = (y0 + 1) % cells;
    const a = v[y0 * cells + x0];
    const b = v[y0 * cells + x1];
    const c = v[y1 * cells + x0];
    const d = v[y1 * cells + x1];
    return (a + (b - a) * tx) + ((c + (d - c) * tx) - (a + (b - a) * tx)) * ty;
  };
}

/**
 * The tile silhouette. Inside the diamond the pixels are kept exactly (adjacent
 * tiles then share the same pixel edge, which is what removes the hairline
 * grid), and outside it a coherent noise fringe keeps up to `pad` pixels of the
 * tile's own paint.
 *
 * The fringe is what turns a coastline into a coast: every tile still ends on a
 * diamond, but the neighbour drawn in front spills a ragged 1–8 px lip over it,
 * so the boundary between sand and water — and between any two biomes — wanders
 * instead of stair-stepping along the tile grid.
 */
export function organicDiamondMask(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  pad: number,
  seed: number,
  /** Retire the silhouette by this many pixels from the edges selected by
   * `edgeMask` (1 = south-east, 2 = south-west, 4 = north-west, 8 = north-east
   * in tile space). Water uses it to follow the shoreline of the elevation
   * field instead of the tile border. */
  inset = 0,
  edgeMask = 0,
): void {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const hx = (w - pad * 2) / 2;
  const hy = (h - pad * 2) / 2;
  const cx = w / 2;
  const cy = h / 2;
  const noise = latticeNoise(seed, 11);
  const coarse = latticeNoise(seed ^ 0x51ec, 4);
  const cut = inset / hx;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const su = (x + 0.5 - cx) / hx;
      const sv = (y + 0.5 - cy) / hy;
      const u = Math.abs(su);
      const v = Math.abs(sv);
      let limit = 1.035;
      if (cut > 0) {
        if (su > 0 && sv > 0 && (edgeMask & 1)) limit -= cut;
        else if (su < 0 && sv > 0 && (edgeMask & 2)) limit -= cut;
        else if (su < 0 && sv < 0 && (edgeMask & 4)) limit -= cut;
        else if (su > 0 && sv < 0 && (edgeMask & 8)) limit -= cut;
      }
      const dist = u + v;
      let keep: boolean;
      if (dist <= limit) {
        keep = true;
      } else {
        const over = (dist - limit) * hx;
        // Two octaves: a broad swell plus a fine ragged edge.
        const fringe = (noise(x / w, y / h) * 0.72 + coarse(x / w, y / h) * 0.28) * pad;
        keep = over <= fringe;
        // The lip is opaque: a dither at the boundary reads as a checkered
        // fringe at 2× and quilts every meadow with dotted diagonal lines.
        // A ragged 1–8 px lip is enough to hide the tile grid.
      }
      const i = (y * w + x) * 4 + 3;
      if (!keep) d[i] = 0;
      else if (d[i] === 0) d[i] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

/** Hard-edged parallelogram used by cliff faces. Same reason as the diamond:
 * anti-aliased edges would leave dark seams along every terrace. */
export function hardParallelogramMask(ctx: CanvasRenderingContext2D, w: number, h: number, hTop: number, hBottom: number): void {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const top = (x / w) * hTop;
      const bottom = top + hBottom;
      const inside = y + 0.5 >= top - 2 && y + 0.5 <= bottom + 2;
      if (!inside) d[(y * w + x) * 4 + 3] = 0;
      else if (d[(y * w + x) * 4 + 3] === 0) d[(y * w + x) * 4 + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

/** A 1px noise speckle pass clipped by the current path. */
export function speckle(
  ctx: CanvasRenderingContext2D,
  rnd: () => number,
  count: number,
  colors: string[],
  alpha = 0.5,
  size = 1,
  w = 64,
  h = 32,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colors[Math.floor(rnd() * colors.length)];
    const x = Math.floor(rnd() * w);
    const y = Math.floor(rnd() * h);
    ctx.fillRect(x, y, size, size);
  }
  ctx.restore();
}

export function softBlob(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string,
  alpha: number,
): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry));
  g.addColorStop(0, rgba(color, alpha));
  g.addColorStop(1, rgba(color, 0));
  ctx.save();
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function stroke(
  ctx: CanvasRenderingContext2D,
  points: [number, number][],
  color: string,
  width = 1,
  alpha = 1,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.stroke();
  ctx.restore();
}

/** Jagged polygon helpers for rocks, mountains and canopies. */
export function jaggedTriangle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  top: number,
  halfWidth: number,
  height: number,
  rnd: () => number,
  points = 7,
): void {
  ctx.beginPath();
  ctx.moveTo(cx + (rnd() - 0.5) * 2, top);
  for (let i = 1; i <= points; i++) {
    const t = i / points;
    const x = cx + halfWidth * t + (rnd() - 0.5) * 3;
    const y = top + height * Math.pow(t, 0.85) + (rnd() - 0.5) * 4;
    ctx.lineTo(x, y);
  }
  for (let i = points - 1; i >= 0; i--) {
    const t = i / points;
    const x = cx - halfWidth * t + (rnd() - 0.5) * 3;
    const y = top + height * Math.pow(t, 0.85) + (rnd() - 0.5) * 4;
    ctx.lineTo(x, y);
  }
  ctx.closePath();
}
