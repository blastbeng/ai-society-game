import { useEffect, useRef } from 'react';
import { BIOMES, classifyBiome, sampleTerrain, waterAt, type SpawnPoint } from '@ais/world';
import { parseHex } from '../render/paint';
import type { PeopleAnchor } from '../render/people';

interface Props {
  seed: number;
  center: { x: number; y: number };
  zoom: number;
  spawn: SpawnPoint;
  /**
   * Where the living are, most populated first. The gold diamond used to mark
   * the spawn; it marks the people now, because that is where Home goes and a
   * spawn marker over an empty meadow is a marker of a place nobody lives in.
   * Every other group gets a softer mark, so a split band is visible before the
   * secondary control is pressed.
   */
  people?: PeopleAnchor[];
  size?: number;
}

const N = 80;

/**
 * North-up minimap. The tile grid is isometric; the minimap is sampled in
 * screen-space u = x - y, v = x + y, so its top edge is north just like the
 * compass and the shadows.
 */
export function Minimap({ seed, center, zoom, spawn, people, size = 178 }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const last = useRef({ x: 1e9, y: 1e9, zoom: 0, time: 0, people: '' });
  // A group that moves or merges must repaint the map even while the camera is
  // still: the marks are read from this string, not from the camera.
  const peopleKey = (people ?? []).map((a) => `${Math.round(a.x)},${Math.round(a.y)},${a.count}`).join('|');

  useEffect(() => {
    const now = performance.now();
    const moved = Math.abs(center.x - last.current.x) + Math.abs(center.y - last.current.y) > 10 || last.current.zoom !== zoom || last.current.people !== peopleKey;
    if (!moved) return;
    if (now - last.current.time < 900) return;
    last.current = { x: center.x, y: center.y, zoom, time: now, people: peopleKey };
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const step = Math.max(4, Math.round(7 / Math.max(0.5, zoom)) + 2);
    const uc = center.x - center.y;
    const vc = center.x + center.y;
    const heights = new Float32Array(N * N);
    const img = ctx.createImageData(N, N);
    const cache = new Map<string, [number, number, number]>();

    for (let j = 0; j < N; j++) {
      const v = vc + (j - N / 2) * step;
      for (let i = 0; i < N; i++) {
        const u = uc + (i - N / 2) * step;
        const wx = (u + v) / 2;
        const wy = (v - u) / 2;
        const t = sampleTerrain(seed, wx, wy);
        heights[j * N + i] = t.height;
        let colorHex: string;
        if (t.height < 0) {
          colorHex = t.height < -70 ? '#123f5f' : t.height < -18 ? '#1c6785' : '#2f9cad';
        } else {
          const water = waterAt(seed, wx, wy, t.height);
          if (water.kind === 'lake' || water.kind === 'river') colorHex = '#2e93a6';
          else colorHex = BIOMES[classifyBiome(t, water)].minimap;
          if (t.height > 1500) colorHex = '#e9f0f1';
          else if (t.height > 900) colorHex = '#9a9283';
        }
        let rgb = cache.get(colorHex);
        if (!rgb) {
          rgb = parseHex(colorHex);
          cache.set(colorHex, rgb);
        }
        const p = (j * N + i) * 4;
        img.data[p] = rgb[0];
        img.data[p + 1] = rgb[1];
        img.data[p + 2] = rgb[2];
        img.data[p + 3] = 255;
      }
    }

    // Relief shading from the height field, light from the north-west.
    for (let j = 1; j < N - 1; j++) {
      for (let i = 1; i < N - 1; i++) {
        const k = j * N + i;
        const dx = heights[k + 1] - heights[k - 1];
        const dy = heights[k + N] - heights[k - N];
        const light = 1 + Math.max(-0.28, Math.min(0.24, (-dx - dy) * 0.004));
        const p = k * 4;
        img.data[p] = Math.max(0, Math.min(255, img.data[p] * light));
        img.data[p + 1] = Math.max(0, Math.min(255, img.data[p + 1] * light));
        img.data[p + 2] = Math.max(0, Math.min(255, img.data[p + 2] * light));
      }
    }
    ctx.clearRect(0, 0, N, N);
    ctx.putImageData(img, 0, 0);

    const mark = (x: number, y: number, color: string, diamond: boolean): void => {
      const u = x - y;
      const v = x + y;
      const px = N / 2 + (u - uc) / step;
      const py = N / 2 + (v - vc) / step;
      if (px < 3 || px > N - 3 || py < 3 || py > N - 3) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.4;
      if (diamond) {
        ctx.beginPath();
        ctx.moveTo(px, py - 3.2);
        ctx.lineTo(px + 3.2, py);
        ctx.lineTo(px, py + 3.2);
        ctx.lineTo(px - 3.2, py);
        ctx.closePath();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(px, py, 2.4, 0, Math.PI * 2);
        ctx.stroke();
      }
    };
    const groups = people ?? [];
    // The crowd last, so the mark of the group Home goes to is on top.
    for (let i = groups.length - 1; i >= 1; i--) {
      mark(groups[i].x, groups[i].y, 'rgba(240,196,112,.55)', false);
    }
    if (groups.length) mark(groups[0].x, groups[0].y, 'rgba(240,196,112,.95)', true);
    // Nobody alive (a fresh planet, a preview): the spawn is still the one place
    // the screen can honestly point at.
    else mark(spawn.x, spawn.y, 'rgba(240,196,112,.95)', true);
    mark(center.x, center.y, 'rgba(233,244,248,.92)', false);
    // `peopleKey` is the identity of the group list; the array itself is a new
    // object every tick and would run the effect for nothing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed, center.x, center.y, zoom, spawn.x, spawn.y, peopleKey]);

  return (
    <div className="minimap" style={{ width: size, height: size }}>
      <canvas ref={canvasRef} width={N} height={N} className="minimap-canvas" />
      <div className="minimap-ring" />
      <span className="minimap-n">N</span>
      <div className="minimap-label">
        {Math.round(center.x)}, {Math.round(center.y)}
      </div>
    </div>
  );
}
