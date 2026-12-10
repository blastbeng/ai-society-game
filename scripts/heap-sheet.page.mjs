// The page half of `scripts/heap-sheet.mts`: the drawing runs in a real browser,
// loaded by URL so nothing is serialised through `page.evaluate`. Vite serves it
// through `/@fs`, and the render modules come from the app's own source.
export async function draw(cells) {
  const art = await import('/src/render/structureart.ts');
  const iso = await import('/src/render/iso.ts');
  const body = await import('/src/render/bodysprite.ts');
  const pxPerM = body.BODY_PX_PER_M;
  const humanPx = iso.HUMAN_HEIGHT_PX;

  const W = 1600;
  const H = 900;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');
  if (!ctx) throw new Error('no 2d context');

  // The sheet's own ground: the world's dark surface behind, the earth's own tone on it.
  ctx.fillStyle = '#0d1117';
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = 'alphabetic';

  const tw = iso.TILE_W;
  const th = iso.TILE_H;

  /** A 5 × 5 patch of ground with the tile edges faintly shown: the scale is the point. */
  const patch = (cx, cy) => {
    for (let gy = -2; gy <= 2; gy++) {
      for (let gx = -2; gx <= 2; gx++) {
        const x = cx + (gx - gy) * (tw / 2);
        const y = cy + (gx + gy) * (th / 2);
        ctx.beginPath();
        ctx.moveTo(x, y - th / 2);
        ctx.lineTo(x + tw / 2, y);
        ctx.lineTo(x, y + th / 2);
        ctx.lineTo(x - tw / 2, y);
        ctx.closePath();
        ctx.fillStyle = cells[0].ground;
        ctx.fill();
        ctx.strokeStyle = cells[0].line;
        ctx.lineWidth = 0.6;
        ctx.stroke();
      }
    }
  };

  /** One heap, painted into its own frame by the shipped painter, then planted on its south vertex. */
  const heap = (cx, cy, baseM, heightM, seed) => {
    const frame = art.heapFrame(baseM, heightM);
    const off = document.createElement('canvas');
    off.width = frame.w;
    off.height = frame.h;
    const octx = off.getContext('2d');
    if (!octx) throw new Error('no 2d context');
    art.paintHeap(octx, frame, {
      material: 'soil',
      baseTiles: baseM / cells[0].tileM,
      heightM,
      seed,
    });
    ctx.drawImage(off, cx - frame.cx, cy - frame.southY);
    return frame;
  };

  const label = (x, y, text, size = 13, colour = '#c8d0da', weight = '400') => {
    ctx.fillStyle = colour;
    ctx.font = `${weight} ${size}px "DejaVu Sans", Arial, sans-serif`;
    ctx.fillText(text, x, y);
  };

  const colW = 380;

  cells.forEach((cell, i) => {
    const x0 = 40 + i * colW;
    const cx = x0 + colW / 2;
    label(x0, 30, `${cell.massKg} kg of soil`, 17, '#e6edf3', '600');
    label(x0, 50, `V = ${(cell.massKg / cell.density).toFixed(2)} m³`, 12, '#8b98a8');

    // Before: the slab over the ground the rule claimed.
    label(cx, 96, 'before 4cf79de', 12, '#d29922', '600');
    patch(cx, 178);
    heap(cx, 178 + th / 2, cell.beforeBaseM, cell.beforeHeightM, 11 + i);
    label(x0, 268, `h ${cell.beforeHeightM.toFixed(2)} m · base ${cell.beforeBaseM.toFixed(2)} m`, 12, '#d29922');
    label(x0, 286, `${(cell.beforeHeightM * pxPerM).toFixed(1)} px tall at 1×`, 12, '#8b98a8');

    // Now: the cone of its own mass.
    label(cx, 322, 'now', 12, '#3fb950', '600');
    patch(cx, 415);
    heap(cx, 415 + th / 2, cell.baseM, cell.heightM, 11 + i);
    label(x0, 508, `h ${cell.heightM.toFixed(2)} m · base ${cell.baseM.toFixed(2)} m`, 12, '#3fb950');
    label(x0, 526, `${(cell.heightM * pxPerM).toFixed(1)} px tall at 1×`, 12, '#8b98a8');

    // The adult, for the eye: the map's own human height, drawn where the heap stands.
    const hx = cx + 104;
    const hy = 415 + th / 2;
    ctx.fillStyle = 'rgba(230,237,243,0.16)';
    ctx.fillRect(hx - 5, hy - humanPx, 10, humanPx);
    ctx.strokeStyle = '#e6edf3';
    ctx.lineWidth = 1;
    ctx.strokeRect(hx - 5, hy - humanPx + 0.5, 10, humanPx);
    label(hx + 12, hy - humanPx / 2, 'an adult', 11, '#c8d0da');
    label(hx + 12, hy - humanPx / 2 + 14, `${humanPx} px`, 11, '#8b98a8');
  });

  // The same cone at the follow zoom, so the shape is judged at 2× too.
  label(40, 600, 'the cone at the follow zoom (2×), same masses', 17, '#e6edf3', '600');
  cells.forEach((cell, i) => {
    const x0 = 40 + i * colW;
    const cx = x0 + colW / 2;
    patch(cx, 700);
    const frame = art.heapFrame(cell.baseM, cell.heightM);
    const off = document.createElement('canvas');
    off.width = frame.w;
    off.height = frame.h;
    const octx = off.getContext('2d');
    if (!octx) throw new Error('no 2d context');
    art.paintHeap(octx, frame, {
      material: 'soil',
      baseTiles: cell.baseM / cells[0].tileM,
      heightM: cell.heightM,
      seed: 11 + i,
    });
    // The ground is drawn at 1× above, so the zoom is applied to the sprite alone:
    // the pixel scale of the drawing is what a player sees at the follow zoom.
    ctx.imageSmoothingEnabled = false;
    const sx = cx - frame.cx * 2;
    const sy = 700 + th - frame.southY * 2;
    ctx.drawImage(off, sx, sy, frame.w * 2, frame.h * 2);
    label(x0, 800, `${cell.massKg} kg · ${(cell.heightM * pxPerM * 2).toFixed(1)} px tall at 2×`, 12, '#8b98a8');
  });

  label(
    40,
    856,
    `one tile = ${cells[0].tileM} m · TILE_PX ${tw}×${th} · an adult ${humanPx} px at 1× · ` +
      'paintHeap, heapFrame and heapBaseM all from the shipped tree',
    12,
    '#6e7b8b',
  );
  label(
    40,
    876,
    'left: the pre-4cf79de slab over the ground the rule claimed · right: ' +
      `the cone of the heap's own mass at ${cells[0].repose}° of repose`,
    12,
    '#6e7b8b',
  );

  return cv.toDataURL('image/png');
}
