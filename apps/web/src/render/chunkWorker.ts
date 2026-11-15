import { generateChunk, type GroundShift } from '@ais/world';
import { paintChunkMap, type ChunkMap, type MapLight } from './farmap';

/**
 * Chunk generation on a worker.
 *
 * Generating a 32-tile chunk costs ~7 ms on a fast desktop and far more on an
 * RPi5, and the first chunk of a hydrology block costs 100–250 ms because the
 * block's flow network has to be solved. Doing that on the frame thread is a
 * visible hitch every time the camera crosses a chunk border, so the terrain is
 * generated here and only *built* (sprites) on the frame thread.
 *
 * Generation is a pure function of (seed, cx, cy): which thread runs it cannot
 * change the world, only when a chunk becomes available to draw.
 */

interface Request {
  id: number;
  seed: number;
  cx: number;
  cy: number;
  /**
   * Set in the overview band: paint the chunk's map here as well, so the frame
   * thread only has to upload an image. Painting is ~30 000 texels per chunk,
   * which is frame work nobody wants during a zoom-out.
   */
  map?: MapLight;
  /** World px per map texel (see `mapTexelFor`). */
  texel?: number;
  /** How far the tile colours are interpolated (see `mapSmoothFor`). */
  smooth?: number;
  /**
   * The ground this world has moved. It is part of the request for the same
   * reason the seed is: a chunk is a pure function of (seed, ground, cx, cy), and
   * a worker that generated the planet without the moved ground would deliver a
   * hill the water does not agree with.
   */
  shifts?: readonly GroundShift[];
  /** The generation of the ground this chunk was asked for (see `setShifts`). */
  epoch?: number;
}

const post = (message: unknown): void => {
  (self as unknown as { postMessage(m: unknown): void }).postMessage(message);
};

self.onmessage = (event: MessageEvent<Request>): void => {
  const { id, seed, cx, cy, map, texel, smooth, shifts, epoch } = event.data;
  const chunk = generateChunk(seed, cx, cy, shifts);
  if (!map) {
    post({ id, cx, cy, chunk, epoch });
    return;
  }
  const painted: ChunkMap = paintChunkMap(chunk, map, texel, smooth);
  const transfer = [(painted.data as Uint8ClampedArray<ArrayBuffer>).buffer];
  (self as unknown as { postMessage(m: unknown, t?: Transferable[]): void }).postMessage({ id, cx, cy, chunk, epoch, map: painted }, transfer);
};
