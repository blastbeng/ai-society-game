import { describe, expect, it } from 'vitest';
import { WORLD, generateChunk, hashSeed, type Chunk, type Tile } from '@ais/world';
import { MAP_TEXEL_PX, chunkMapRect, mapLight, paintChunkMap, texelAt } from '../src/render/farmap';
import { LEVEL_PX, TILE_CENTRE_Y, TILE_H, TILE_W } from '../src/render/iso';

const SEED = 20_261_103;
const CHUNK = WORLD.CHUNK_TILES;
const LIGHT = mapLight(120, 30, 0.055);

/**
 * The world px a point of the tile space stands at, in the drawing.
 *
 * A tile's *point* is the centre of its diamond, which the projection puts
 * `TILE_CENTRE_Y` below its north vertex. This is the one conversion the map
 * painter must agree with, so the tests write it down once and read it back.
 */
const at = (ex: number, ey: number): { wx: number; wy: number } => ({
  wx: (ex - ey) * (TILE_W / 2),
  wy: (ex + ey) * (TILE_H / 2) + TILE_CENTRE_Y,
});

/** A chunk of tiles the test has invented: the painter reads tiles, not a plan. */
function fakeChunk(cx: number, cy: number, tileAt: (x: number, y: number) => Tile): Chunk {
  const tiles: Tile[] = [];
  for (let j = 0; j < CHUNK; j++) {
    for (let i = 0; i < CHUNK; i++) tiles.push(tileAt(cx * CHUNK + i, cy * CHUNK + j));
  }
  return { cx, cy, tiles } as unknown as Chunk;
}

function tile(x: number, y: number, water: boolean, level = 0, edge = level): Tile {
  return {
    x,
    y,
    seed: (x * 31 + y * 17) >>> 0,
    biome: 'meadow',
    level,
    terrainHeight: level * 18,
    slope: 0,
    gradX: 0,
    gradY: 0,
    tone: 0,
    water: water ? { kind: 'sea', depth: 90, surface: 0 } : null,
    waterLevel: water ? level : 0,
    waterNb: 0,
    tree: null,
    rock: null,
    earth: null,
    paint: 0,
    edgeRightLevel: edge,
    edgeLeftLevel: edge,
  } as unknown as Tile;
}

/** The luminance of a texel, which is what a burn and a riser change. */
function lum(map: ReturnType<typeof paintChunkMap>, i: number, j: number): number {
  const [r, g, b] = texelAt(map, i, j);
  return r + g + b;
}

const read = (map: ReturnType<typeof paintChunkMap>, wx: number, wy: number): [number, number, number, number] =>
  texelAt(map, Math.floor((wx - map.x) / map.texel), Math.floor((wy - map.y) / map.texel));

describe('the overview map is the same world, painted once per chunk', () => {
  it('draws every tile of the chunk at its own terrace', () => {
    const chunk = generateChunk(SEED, -150, -52);
    const map = paintChunkMap(chunk, LIGHT);
    const base = chunkMapRect(-150, -52);
    // The width is the diamond's footprint; the height grows by the relief, and
    // by nothing else, so the image is not silently padded.
    expect(map.width).toBe(Math.ceil(base.width / MAP_TEXEL_PX));
    let top = 0;
    for (const t of chunk.tiles) top = Math.max(top, t.water ? t.waterLevel : t.level);
    expect(map.height).toBe(Math.ceil((base.height + top * LEVEL_PX) / MAP_TEXEL_PX));
    expect(top).toBeGreaterThan(0);

    // Every tile is painted where the play band draws it — `level · LEVEL_PX`
    // above its own point. That is the one thing a flat map got wrong, and the
    // one thing a body zoomed out is measured against.
    let missing = 0;
    for (const t of chunk.tiles) {
      const level = t.water ? t.waterLevel : t.level;
      const wx = (t.x - t.y) * (TILE_W / 2);
      const wy = (t.x + t.y) * (TILE_H / 2) - level * LEVEL_PX + TILE_CENTRE_Y;
      if (!read(map, wx, wy)[3]) missing++;
    }
    expect(missing).toBe(0);

    // The image covers exactly the diamonds of its own tiles — no more, no
    // less. `1.006` on the sprite scale (a 0.6 % stretch about the corner) put
    // the painted ground a few pixels off the tiles drawn in the play band,
    // which is why a body seemed to stand beside its own patch of grass as you
    // zoomed out. The footprint is the invariant that forbids it.
    for (const relief of [0, 3 * LEVEL_PX]) {
      const box = chunkMapRect(-150, -52, relief);
      let left = Infinity;
      let right = -Infinity;
      let top = Infinity;
      let bottom = -Infinity;
      for (const t of chunk.tiles) {
        const { wx: cx, wy: cy } = at(t.x, t.y);
        left = Math.min(left, cx - TILE_W / 2);
        right = Math.max(right, cx + TILE_W / 2);
        top = Math.min(top, cy - TILE_H / 2);
        bottom = Math.max(bottom, cy + TILE_H / 2);
      }
      expect(box.x).toBe(left);
      expect(box.width).toBe(right - left);
      expect(box.y).toBe(top - relief);
      expect(box.height).toBe(bottom - top + relief);
    }

    // The corners of the rectangle are the neighbours' ground, not ours.
    let painted = 0;
    for (let j = 0; j < map.height; j++) {
      for (let i = 0; i < map.width; i++) if (texelAt(map, i, j)[3]) painted++;
    }
    // ~half of the base rectangle is the diamond itself: the map covers the
    // chunk it owns, and the rest of the bounding box is the neighbours' ground
    // and the air above the relief.
    const surface = (base.width * base.height) / (MAP_TEXEL_PX * MAP_TEXEL_PX) / 2;
    expect(painted).toBeGreaterThan(surface * 0.65);
    expect(painted).toBeLessThan(surface * 1.25);
  });

  it('paints a tile on that tile\'s own point, not half a tile away', () => {
    // One tile of sea in a meadow, read back by the colour of the texels: the
    // centre of the water must be the centre of the tile's diamond — the point
    // the play band draws the tile at and the hand picks it with. The old
    // inverse put it half a tile north, and a body zoomed out stood on its
    // neighbour's ground (s89, the owner's report).
    const chunk = fakeChunk(0, 0, (x, y) => tile(x, y, x === 5 && y === 9));
    const map = paintChunkMap(chunk, LIGHT, 4);
    // The bluest texel of the image is the heart of that one tile of sea: the
    // blend spreads it over the tiles around it, but its centre stays the point.
    let best = -Infinity;
    let bx = 0;
    let by = 0;
    for (let j = 0; j < map.height; j++) {
      for (let i = 0; i < map.width; i++) {
        const [r, , b, a] = texelAt(map, i, j);
        if (!a || b - r <= best) continue;
        best = b - r;
        bx = map.x + (i + 0.5) * map.texel;
        by = map.y + (j + 0.5) * map.texel;
      }
    }
    const want = at(5, 9);
    expect(best).toBeGreaterThan(30);
    expect(Math.abs(bx - want.wx)).toBeLessThanOrEqual(map.texel);
    expect(Math.abs(by - want.wy)).toBeLessThanOrEqual(map.texel);
    // And the sea is the colour the palette gives it, not a washed-out tint.
    const c = read(map, want.wx, want.wy);
    expect(c[3]).toBe(255);
    expect(c[2]).toBeGreaterThan(c[0]);
  });

  it('lifts a tile by its terrace, and hangs a riser below it', () => {
    // The play band draws a tile `level · LEVEL_PX` above its own point; the map
    // must put it in the same place, or zoomed out the ground of a hill sits a
    // terrace below the trees and bodies that stand on it (s90, the owner's
    // report). One sea tile two levels up in a meadow, with the meadow in front
    // of it two terraces lower.
    const chunk = fakeChunk(0, 0, (x, y) => tile(x, y, x === 5 && y === 9, x === 5 && y === 9 ? 2 : 0, 0));
    const map = paintChunkMap(chunk, LIGHT, 4);
    const point = at(5, 9);
    const raised = point.wy - 2 * LEVEL_PX;
    const up = read(map, point.wx, raised);
    expect(up[3]).toBe(255);
    expect(up[2], 'the terrace is the sea').toBeGreaterThan(up[0]);

    // The riser hangs from the south-east edge down to the meadow in front: it
    // is the ground it belongs to, darker, not a hole and not another biome.
    const ncy = raised - TILE_CENTRE_Y;
    const face = read(map, point.wx + 16, ncy + 24 + 10);
    expect(face[3]).toBe(255);
    expect(face[2], 'still the sea, not the meadow in front').toBeGreaterThan(face[0]);
    expect(lum(map, Math.floor((point.wx + 16 - map.x) / map.texel), Math.floor((ncy + 24 + 10 - map.y) / map.texel))).toBeLessThan(
      lum(map, Math.floor((point.wx - map.x) / map.texel), Math.floor((raised - map.y) / map.texel)),
    );
    // And the ground the terrace stands on is not a hole either: the riser
    // reaches it, because the drop is the drop the edge declares.
    expect(read(map, point.wx, point.wy)[3]).toBe(255);
  });

  it('puts a biome boundary on the line the diamonds share', () => {
    // Tiles west of x = 16 are meadow, east of it are sea: the coast is the line
    // of the tile space where the two diamonds meet, x = 15.5. A probe a little
    // either side of it must read the two sides, at every offset along the
    // coast — half a tile of error would read meadow on both.
    const chunk = fakeChunk(0, 0, (x, y) => tile(x, y, x >= 16));
    const map = paintChunkMap(chunk, LIGHT, 4);
    const probe = (ex: number, ey: number): [number, number, number, number] => {
      const p = at(ex, ey);
      return read(map, p.wx, p.wy);
    };
    for (const ey of [4, 9, 20, 27]) {
      const land = probe(15.2, ey);
      const sea = probe(15.8, ey);
      expect(land[1], `land at ${ey}`).toBeGreaterThan(land[2]);
      expect(sea[2], `sea at ${ey}`).toBeGreaterThan(sea[0]);
    }
  });

  it('leaves no gap between two neighbouring chunks', () => {
    // Flat ground, so the test is the geometry of the diamond and nothing else.
    const a = paintChunkMap(fakeChunk(10, 10, (x, y) => tile(x, y, false)), LIGHT);
    const b = paintChunkMap(fakeChunk(11, 10, (x, y) => tile(x, y, false)), LIGHT);
    const covers = (map: typeof a, wx: number, wy: number): boolean => {
      const i = Math.floor((wx - map.x) / map.texel);
      const j = Math.floor((wy - map.y) / map.texel);
      if (i < 0 || j < 0 || i >= map.width || j >= map.height) return false;
      return texelAt(map, i, j)[3] > 0;
    };
    // The shared border is the line x = 351.5 between tile (351, y) of the first
    // chunk and tile (352, y) of the second. Every point of it must be covered by
    // the chunk that owns it: a gap here is the black speck at a chunk corner.
    let gaps = 0;
    for (let k = 1; k < CHUNK - 1; k++) {
      const ey = 10 * CHUNK + k + 0.5;
      const left = at(351.3, ey);
      const right = at(351.7, ey);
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
    // it must be covered by one of the four maps, not show the background. The
    // four are read together because that is how the band draws them: a terrace
    // near the border is lifted over the chunk behind it.
    let holes = 0;
    for (let a = -6; a <= 6; a++) {
      for (let b = -3; b <= 3; b++) {
        const p = at(351.5 + a * 0.25, 351.5 + b * 0.25);
        if (!maps.some((m) => covers(m, p.wx, p.wy))) holes++;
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

  it('paints the burnt ground burnt, and only where the fire was', () => {
    // The strategic view is a picture of the same world: a country the fire has
    // been at must stay charred when the camera pulls back, or the map is lying
    // about the state the band is walking on.
    const burned = (x: number, y: number): boolean => x >= 4 && x < 20 && y >= 4 && y < 20;
    const chunk = fakeChunk(-150, -52, (x, y) => tile(x, y, false));
    const charOf = (t: Tile): { keep: number; ash: number } => {
      // What the band is handed for a tile the front crossed: charred ground
      // under a carpet of ash (see `charGround` in `scar.ts`).
      const b = burned(t.x + 150 * CHUNK, t.y + 52 * CHUNK);
      return b ? { keep: 0.3, ash: 0.94 } : { keep: 1, ash: 0 };
    };
    const plain = paintChunkMap(chunk, LIGHT, 4);
    const scar = paintChunkMap(chunk, LIGHT, 4, undefined, charOf);
    const ox = -150 * CHUNK;
    const oy = -52 * CHUNK;
    let darker = 0;
    let changedFar = 0;
    let warmer = 0;
    let inScar = 0;
    for (let j = 0; j < plain.height; j += 3) {
      for (let i = 0; i < plain.width; i += 3) {
        if (!texelAt(plain, i, j)[3]) continue;
        const wx = plain.x + (i + 0.5) * plain.texel;
        const wy = plain.y + (j + 0.5) * plain.texel;
        const ex = (wx / 32 + (wy - TILE_CENTRE_Y) / 16) / 2;
        const ey = ((wy - TILE_CENTRE_Y) / 16 - wx / 32) / 2;
        if (burned(Math.round(ex) - ox, Math.round(ey) - oy)) {
          inScar++;
          if (lum(scar, i, j) < lum(plain, i, j)) darker++;
          const [r, g] = texelAt(scar, i, j);
          if (r >= g) warmer++;
        } else if (scar.data[(j * plain.width + i) * 4] !== plain.data[(j * plain.width + i) * 4]) {
          changedFar++;
        }
      }
    }
    expect(darker).toBeGreaterThan(100);
    // The ground away from the fire is the same ground: the burn is a state,
    // not a tint of the whole chunk.
    expect(changedFar).toBeLessThan(darker);
    // …and the scar is *ash*, not a hole of dark green. Grass is green (g > r);
    // the ash the band lays is warm (r > g), so the two bands tell the same
    // story about the same ground (s90).
    expect(warmer).toBeGreaterThan(inScar * 0.6);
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

  it('paints the biome band of the ground, not only the play zoom', () => {
    // The play band mixes the neighbouring biome's ground over the boundary
    // (`Tile.ecotone`); a strategic map that kept painting a ruled line between
    // two biomes would be the same world contradicted by its own picture. This
    // chunk is three chunks from the spawn of a new world, where the meadow runs
    // into rainforest; the control is the same ground with the field stripped,
    // and nothing else about the chunk is touched.
    const chunk = generateChunk(hashSeed('society'), -120, -23);
    expect(chunk.tiles.filter((t) => t.ecotone).length).toBeGreaterThan(20);
    const stripped: Chunk = { ...chunk, tiles: chunk.tiles.map((t) => ({ ...t, ecotone: null })) };
    const band = paintChunkMap(chunk, LIGHT, 2);
    const plain = paintChunkMap(stripped, LIGHT, 2);
    let changed = 0;
    let opaque = 0;
    let max = 0;
    for (let p = 0; p < band.data.length; p += 4) {
      if (!band.data[p + 3]) continue;
      opaque++;
      const d = Math.abs(band.data[p] - plain.data[p]) + Math.abs(band.data[p + 1] - plain.data[p + 1]) + Math.abs(band.data[p + 2] - plain.data[p + 2]);
      if (d > 6) changed++;
      max = Math.max(max, d);
    }
    // The band moves real texels, it is not the whole map, and the difference is
    // a tone the eye reads and not a rounding of the painter.
    expect(changed).toBeGreaterThan(2000);
    expect(changed).toBeLessThan(opaque * 0.2);
    expect(max).toBeGreaterThan(20);
  });
});
