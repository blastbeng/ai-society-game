import { generateChunk } from '@ais/world';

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
}

const post = (message: unknown): void => {
  (self as unknown as { postMessage(m: unknown): void }).postMessage(message);
};

self.onmessage = (event: MessageEvent<Request>): void => {
  const { id, seed, cx, cy } = event.data;
  const chunk = generateChunk(seed, cx, cy);
  post({ id, cx, cy, chunk });
};
