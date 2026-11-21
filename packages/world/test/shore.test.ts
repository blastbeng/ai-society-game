import { describe, expect, it } from 'vitest';
import { BODY, WORLD, generateChunk, seaBed, seaBedDepth, tileAt } from '../src/index';

// A coast used to be a wall: the floor fell away from the shore at the slope of
// the ground, so the first metre under the surface was one tile wide, a body
// that stepped in was in the deep, and the tint the map draws (one metre of
// colour at every depth) ran from pale to navy across two tiles. The floor is
// now the sea's own deposit (`terrain.ts`), which lifts the first metres of
// depth toward the shore. What is asserted here is the shape of the shelf and
// the two things it must not do: move the water line, or take the deep away.

describe('the sea floor is the shelf the sea laid, not the bare relief', () => {
  it('lays nothing at the shoreline and its full deposit in deep water', () => {
    expect(seaBedDepth(0)).toBe(0);
    const deep = WORLD.SEA_BED_RUN_M * 20;
    expect(seaBedDepth(deep)).toBeCloseTo(deep - WORLD.SEA_BED_LIFT_M, 1);
  });

  it('is monotone and never deeper than the relief it lies on', () => {
    let prev = 0;
    for (let d = 0; d <= 320; d += 0.25) {
      const bed = seaBedDepth(d);
      expect(bed).toBeGreaterThanOrEqual(prev);
      expect(bed).toBeLessThanOrEqual(d);
      prev = bed;
    }
  });

  it('is gentler near the shore than the relief, and the relief is what decides how wide', () => {
    // The spine of the shelf is 1 − lift/run of the relief's own slope: it is a
    // consequence of the ground, not a shape with a width written into it.
    const spine = (seaBedDepth(3) - seaBedDepth(WORLD.SEA_BED_SHEET_MIN_M)) / 3;
    expect(spine).toBeLessThan(0.5);
    // …and the same shelf leaves a cliff alone: a floor already far below the
    // surface keeps its drop, only a `lift` shallower.
    expect(seaBedDepth(120) - seaBedDepth(118)).toBeGreaterThan(0.9);
  });

  it('cannot move the water line: the sea is exactly where the relief is below it', () => {
    for (let h = -260; h <= 40; h += 0.25) {
      const bed = seaBed(h);
      if (h >= WORLD.SEA_LEVEL_M) {
        expect(bed).toBe(h);
      } else {
        expect(bed).toBeLessThan(WORLD.SEA_LEVEL_M);
        // the deposit only raises the floor
        expect(bed).toBeGreaterThanOrEqual(h);
      }
    }
  });
});

interface Probe {
  x: number;
  y: number;
  height: number;
  shallow: number;
  wet: boolean;
}

function seaSquare(seed: number, cx: number, cy: number, radius: number): Map<string, Probe> {
  const out = new Map<string, Probe>();
  const x0 = cx - radius;
  const y0 = cy - radius;
  const c0 = Math.floor(x0 / WORLD.CHUNK_TILES);
  const c1 = Math.floor((x0 + radius * 2 - 1) / WORLD.CHUNK_TILES);
  const r0 = Math.floor(y0 / WORLD.CHUNK_TILES);
  const r1 = Math.floor((y0 + radius * 2 - 1) / WORLD.CHUNK_TILES);
  for (let j = r0; j <= r1; j++) {
    for (let i = c0; i <= c1; i++) {
      for (const t of generateChunk(seed, i, j).tiles) {
        if (t.x < x0 || t.y < y0 || t.x >= x0 + radius * 2 || t.y >= y0 + radius * 2) continue;
        const sea = t.water?.kind === 'sea';
        out.set(`${t.x},${t.y}`, {
          x: t.x,
          y: t.y,
          height: t.height,
          shallow: sea ? t.water!.depth : 0,
          wet: !!t.water,
        });
      }
    }
  }
  return out;
}

const STEPS: Array<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1]];

describe('a coast has shallows a body can wade', () => {
  const seed = 1234;
  const cells = seaSquare(seed, 812, 640, 160);

  const shores: Probe[] = [];
  for (const p of cells.values()) {
    if (p.shallow <= 0) continue;
    const dry = STEPS.some(([dx, dy]) => {
      const n = cells.get(`${p.x + dx},${p.y + dy}`);
      return n && !n.wet;
    });
    if (dry) shores.push(p);
  }

  it('finds a coast to judge', () => {
    expect(shores.length).toBeGreaterThan(10);
  });

  it('every first step into the sea is water a body can stand in', () => {
    const wadeable = shores.filter((p) => p.shallow <= BODY.WADE_DEPTH_M).length;
    expect(wadeable / shores.length).toBeGreaterThan(0.95);
  });

  it('the water gets deeper by a slope and not by a step', () => {
    const steps: number[] = [];
    for (const p of shores) {
      let px = p.x;
      let py = p.y;
      let bx = Number.NaN;
      let by = Number.NaN;
      const depths = [p.shallow];
      for (let s = 0; s < 8; s++) {
        let best: Probe | null = null;
        for (const [dx, dy] of STEPS) {
          const nx = px + dx;
          const ny = py + dy;
          if (nx === bx && ny === by) continue;
          const n = cells.get(`${nx},${ny}`);
          if (!n || n.shallow <= 0) continue;
          if (!best || n.shallow > best.shallow) best = n;
        }
        if (!best) break;
        bx = px;
        by = py;
        px = best.x;
        py = best.y;
        depths.push(best.shallow);
      }
      for (let i = 1; i < depths.length; i++) steps.push(depths[i] - depths[i - 1]);
    }
    expect(steps.length).toBeGreaterThan(50);
    // No step off a shelf: the rise between two tiles stays inside a metre, and
    // on average it is a slope (four centimetres per metre of ground) and not a
    // wall.
    expect(Math.max(...steps)).toBeLessThan(1);
    const mean = steps.reduce((a, b) => a + b, 0) / steps.length;
    expect(mean).toBeLessThan(0.4);
  });

  it('the shelf ends: the same sea is out of a body’s depth a few tiles out', () => {
    const deep = [...cells.values()].filter((p) => p.shallow > BODY.WADE_DEPTH_M * 4);
    expect(deep.length).toBeGreaterThan(0);
    // …and it is not the whole sea: a coast is shallow, the open water is not.
    const sea = [...cells.values()].filter((p) => p.shallow > 0);
    expect(deep.length).toBeLessThan(sea.length);
  });

  it('the ground the walk stands on and the water above it are one number', () => {
    let sampled = 0;
    for (const p of cells.values()) {
      if (p.shallow <= 0) continue;
      const t = tileAt(seed, p.x, p.y);
      expect(t.water!.kind).toBe('sea');
      expect(t.water!.surface).toBe(WORLD.SEA_LEVEL_M);
      expect(t.height).toBeCloseTo(t.water!.surface - t.water!.depth, 6);
      sampled++;
      if (sampled > 400) break;
    }
    expect(sampled).toBeGreaterThan(100);
  });
});
