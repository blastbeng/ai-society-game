import { describe, expect, it } from 'vitest';
import { WORLD, generateChunk } from '@ais/world';
import { MAP_TEXEL_PX, chunkMapRect, mapLight, paintChunkMap, texelAt } from '../src/render/farmap';

const SEED = 20_261_103;
const CHUNK = WORLD.CHUNK_TILES;
const LIGHT = mapLight(120, 30, 0.055);

describe('the overview map is the same world, painted once per chunk', () => {
  it('paints every texel of its diamond and nothing outside it', () => {
    const chunk = generateChunk(SEED, -150, -52);
    const map = paintChunkMap(chunk, LIGHT);
    expect(map.width).toBe(Math.ceil(chunkMapRect(-150, -52).width / MAP_TEXEL_PX));
    expect(map.height).toBe(Math.ceil(chunkMapRect(-150, -52).height / MAP_TEXEL_PX));
    const ox = -150 * CHUNK;
    const oy = -52 * CHUNK;
    let painted = 0;
    let holes = 0;
    for (let j = 0; j < map.height; j++) {
      for (let i = 0; i < map.width; i++) {
        const wx = map.x + (i + 0.5) * MAP_TEXEL_PX;
        const wy = map.y + (j + 0.5) * MAP_TEXEL_PX;
        const ex = (wx / 32 + wy / 16) / 2;
        const ey = (wy / 16 - wx / 32) / 2;
        const inside = ex >= ox - 0.5 && ex < ox + CHUNK - 0.5 && ey >= oy - 0.5 && ey < oy + CHUNK - 0.5;
        const [, , , a] = texelAt(map, i, j);
        if (a) painted++;
        if (inside && !a) holes++;
      }
    }
    // A hole inside the diamond is a black speck on the terrain.
    expect(holes).toBe(0);
    // ~half of the bounding rectangle is the diamond itself.
    const area = map.width * map.height;
    expect(painted).toBeGreaterThan(area * 0.4);
    expect(painted).toBeLessThan(area);
  });

  it('leaves no gap between two neighbouring chunks', () => {
    const a = paintChunkMap(generateChunk(SEED, 10, 10), LIGHT);
    const b = paintChunkMap(generateChunk(SEED, 11, 10), LIGHT);
    const covers = (map: typeof a, wx: number, wy: number): boolean => {
      const i = Math.floor((wx - map.x) / MAP_TEXEL_PX);
      const j = Math.floor((wy - map.y) / MAP_TEXEL_PX);
      if (i < 0 || j < 0 || i >= map.width || j >= map.height) return false;
      return texelAt(map, i, j)[3] > 0;
    };
    // The shared border is the line x = 351.5 between tile (351, y) of the first
    // chunk and tile (352, y) of the second. Every point of it must be covered by
    // the chunk that owns it: a gap here is the black speck at a chunk corner.
    let gaps = 0;
    for (let k = 1; k < CHUNK - 1; k++) {
      const ey = 10 * CHUNK + k + 0.5;
      const left = { wx: (351.3 - ey) * 32, wy: (351.3 + ey) * 16 };
      const right = { wx: (351.7 - ey) * 32, wy: (351.7 + ey) * 16 };
      if (!covers(a, left.wx, left.wy)) gaps++;
      if (!covers(b, right.wx, right.wy)) gaps++;
    }
    expect(gaps).toBe(0);
  });

  it('leaves no hole where four chunks meet in a corner', () => {
    const maps = [[10, 10], [11, 10], [10, 11], [11, 11]].map(([cx, cy]) => paintChunkMap(generateChunk(SEED, cx, cy), LIGHT));
    const covers = (map: ReturnType<typeof paintChunkMap>, wx: number, wy: number): boolean => {
      const i = Math.floor((wx - map.x) / map.texel);
      const j = Math.floor((wy - map.y) / map.texel);
      if (i < 0 || j < 0 || i >= map.width || j >= map.height) return false;
      return texelAt(map, i, j)[3] > 0;
    };
    // The junction is the tile-corner (351.5, 351.5); a 12×6 texel patch around
    // it must be covered by one of the four maps, not show the background.
    let holes = 0;
    for (let a = -6; a <= 6; a++) {
      for (let b = -3; b <= 3; b++) {
        const ex = 351.5 + a * 0.25;
        const ey = 351.5 + b * 0.25;
        const wx = (ex - ey) * 32;
        const wy = (ex + ey) * 16;
        if (!maps.some((m) => covers(m, wx, wy))) holes++;
      }
    }
    expect(holes).toBe(0);
  });

  it('is deterministic and reads the sun, not a fixed rig', () => {
    const chunk = generateChunk(SEED, 3, -7);
    expect(paintChunkMap(chunk, LIGHT).data).toEqual(paintChunkMap(chunk, LIGHT).data);
    const high = paintChunkMap(chunk, mapLight(120, 70, 0.055));
    const low = paintChunkMap(chunk, mapLight(300, 6, 0.055));
    expect(high.data).not.toEqual(low.data);
  });

  it('paints water blue and land green: the map is not a colour wash', () => {
    let water = 0;
    let land = 0;
    // The spawn country: meadows, forest, lakes and the sea within a few chunks.
    for (let cx = -152; cx <= -146; cx++) {
      for (let cy = -54; cy <= -47; cy += 2) {
        const map = paintChunkMap(generateChunk(SEED, cx, cy), LIGHT);
        for (let j = 0; j < map.height; j += 4) {
          for (let i = 0; i < map.width; i += 4) {
            const [r, g, b, a] = texelAt(map, i, j);
            if (!a) continue;
            if (b > r && b >= g) water++;
            else if (g > r && g > b) land++;
          }
        }
      }
    }
    expect(water).toBeGreaterThan(100);
    expect(land).toBeGreaterThan(1000);
  });

  it('never writes an opaque black texel (a NaN slope must not become a hole)', () => {
    const map = paintChunkMap(generateChunk(SEED, -150, -52), LIGHT);
    let black = 0;
    for (let p = 0; p < map.data.length; p += 4) {
      if (map.data[p + 3] && map.data[p] + map.data[p + 1] + map.data[p + 2] < 24) black++;
    }
    expect(black).toBe(0);
  });
});
