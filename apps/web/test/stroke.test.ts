import { describe, expect, it } from 'vitest';
import { brushCells, strokeTiles } from '@ais/world';
import { appendStrokeSample } from '../src/ui/stroke';
import type { PaintStroke } from '../src/render/world';

/**
 * The hand's stroke is the samples of its path, and the footprint is derived
 * from them.
 *
 * What is proven here is the part of the brush that lives on the client: a
 * pointer that reports the same tile a hundred times does not make a longer
 * stroke, a new press begins a new stroke, and a drag that jumped still paints
 * every tile between the two samples it reported — the gap a fast hand would
 * otherwise leave in the ground.
 */

const sample = (phase: PaintStroke['phase'], x: number, y: number): PaintStroke => ({
  phase, x, y, finger: false,
});

describe('a stroke is the path the hand drew', () => {
  it('keeps the samples, one per tile the hand reached', () => {
    let stroke = appendStrokeSample(null, sample('start', 3, 4));
    stroke = appendStrokeSample(stroke, sample('move', 4, 4));
    stroke = appendStrokeSample(stroke, sample('move', 5, 5));
    stroke = appendStrokeSample(stroke, sample('end', 5, 5));
    expect(stroke).toEqual([3, 4, 4, 4, 5, 5]);
  });

  it('drops a report of the tile the stroke already ends on', () => {
    let stroke = appendStrokeSample([0, 0], sample('move', 0, 0));
    expect(stroke).toEqual([0, 0]);
    stroke = appendStrokeSample(stroke, sample('move', 2, 0));
    expect(stroke).toEqual([0, 0, 2, 0]);
  });

  it('begins a new stroke on a new press: the last gesture is not this one', () => {
    const stroke = appendStrokeSample([9, 9, 10, 10], sample('start', 1, 1));
    expect(stroke).toEqual([1, 1]);
  });

  it('paints every tile between two samples, so a fast drag leaves no gap', () => {
    let stroke = appendStrokeSample(null, sample('start', 0, 0));
    stroke = appendStrokeSample(stroke, sample('move', 20, 7));
    const cells = brushCells(strokeTiles(stroke), 1);
    // Both ends are painted, and so is the middle: the line is filled in.
    const has = (x: number, y: number): boolean => {
      for (let i = 0; i < cells.length; i += 2) if (cells[i] === x && cells[i + 1] === y) return true;
      return false;
    };
    expect(has(0, 0)).toBe(true);
    expect(has(20, 7)).toBe(true);
    expect(has(10, 3)).toBe(true);
  });
});
