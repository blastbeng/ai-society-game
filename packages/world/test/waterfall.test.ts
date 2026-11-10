import { describe, expect, it } from 'vitest';
import { findSpawn, generateChunk, type Chunk } from '../src/index';

/**
 * A waterfall is not decoration: it is the face where the drawn water surface
 * steps down over a terrace. These assertions hold the mechanism to the physics
 * the map already carries, so a later art pass cannot quietly invent water
 * climbing a slope, a fall that has nothing to fall from, or foam that is not
 * under a fall.
 */

const SEED = 7;
const SIZE = 32;

/** Chunks around the spawn that carry a fall, found the way the camera would. */
function torrents(): Chunk[] {
  const spawn = findSpawn(SEED);
  const scx = Math.floor(spawn.x / SIZE);
  const scy = Math.floor(spawn.y / SIZE);
  const out: Chunk[] = [];
  for (let r = 1; r <= 6 && out.length < 3; r++) {
    for (let dy = -r; dy <= r && out.length < 3; dy++) {
      for (let dx = -r; dx <= r && out.length < 3; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        const chunk = generateChunk(SEED, scx + dx, scy + dy);
        if (chunk.waterfalls.length) out.push(chunk);
      }
    }
  }
  return out;
}

const CHUNKS = torrents();
const tileIn = (chunk: Chunk, x: number, y: number) =>
  chunk.tiles[(y - chunk.cy * SIZE) * SIZE + (x - chunk.cx * SIZE)];

describe('a waterfall is the face the water surface falls over', () => {
  it('exists where the map has a step', () => {
    expect(CHUNKS.length, 'no fall anywhere near the spawn: the mechanism is dead').toBeGreaterThan(0);
  });

  it('falls only over water, downhill, by exactly the difference of the two surfaces', () => {
    for (const chunk of CHUNKS) {
      for (const fall of chunk.waterfalls) {
        const from = tileIn(chunk, fall.x, fall.y)!;
        expect(from.water, `fall at ${fall.x},${fall.y} has no water on top`).not.toBeNull();
        expect(from.water!.kind, 'the sea is one flat surface').not.toBe('sea');
        const landing = tileIn(chunk, fall.to.x, fall.to.y);
        if (landing) {
          expect(landing.water, `fall at ${fall.x},${fall.y} pours onto dry ground`).not.toBeNull();
          expect(landing.waterLevel).toBeLessThan(from.waterLevel);
          expect(fall.dropLevels).toBe(from.waterLevel - landing.waterLevel);
        }
        expect(fall.dropLevels).toBeGreaterThanOrEqual(1);
        // A drop is a terrace, not a canyon: the drawn sheet (levels * LEVEL_PX
        // + 16) stays a finite sprite.
        expect(fall.dropLevels).toBeLessThan(25);
        // The receiving tile is the one on the face `dir` names.
        expect(fall.to).toEqual(
          fall.dir === 'se' ? { x: fall.x + 1, y: fall.y } : { x: fall.x, y: fall.y + 1 },
        );
      }
    }
  });

  it('draws a fall on every face where a river drops, and on no other', () => {
    for (const chunk of CHUNKS) {
      const falls = new Set(chunk.waterfalls.map((f) => `${f.x},${f.y},${f.dir}`));
      for (const tile of chunk.tiles) {
        if (!tile.water || tile.water.kind !== 'river') continue;
        const faces = [
          { other: tileIn(chunk, tile.x + 1, tile.y), dir: 'se' },
          { other: tileIn(chunk, tile.x, tile.y + 1), dir: 'sw' },
        ];
        for (const face of faces) {
          // A face on the chunk border is emitted by the neighbouring chunk,
          // which owns the falling tile: this chunk cannot see it.
          if (!face.other) continue;
          const drop = face.other.water ? tile.waterLevel - face.other.waterLevel : 0;
          expect(falls.has(`${tile.x},${tile.y},${face.dir}`), `river ${tile.x},${tile.y} ${face.dir} drop ${drop}`)
            .toBe(drop > 0 && drop < 25);
        }
      }
    }
  });

  it('gives every fall a plunge pool on the tile it lands on', () => {
    for (const chunk of CHUNKS) {
      const pools = new Map(chunk.cascades.map((c) => [`${c.x},${c.y}`, c]));
      for (const fall of chunk.waterfalls) {
        const landing = tileIn(chunk, fall.to.x, fall.to.y);
        if (!landing) continue; // the pool is drawn by the chunk owning that tile
        const pool = pools.get(`${fall.to.x},${fall.to.y}`);
        expect(pool, `no plunge pool under the fall at ${fall.x},${fall.y}`).toBeDefined();
        expect(pool!.dropLevels).toBeGreaterThanOrEqual(fall.dropLevels);
        // The pool knows which edge the water comes over, so the renderer can
        // put the whitewash on the line the sheet lands on.
        expect(fall.dir === 'se' ? pool!.nw : pool!.ne).toBe(true);
        expect(landing.water).not.toBeNull();
      }
    }
  });

  it('builds the same falls and pools on every run', () => {
    for (const chunk of CHUNKS.slice(0, 2)) {
      const again = generateChunk(SEED, chunk.cx, chunk.cy);
      expect(again.waterfalls).toEqual(chunk.waterfalls);
      expect(again.cascades).toEqual(chunk.cascades);
    }
  });
});
