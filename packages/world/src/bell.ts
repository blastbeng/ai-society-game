/**
 * A bell, and the sum of a bell over the lattice the tiles live on.
 *
 * Every shape the ground takes when matter moves is one of these: a bowl that
 * goes down, a heap that comes up, a summit that sank. The rule of the whole
 * family is that a bell is **exactly zero at its rim**, so a moved patch of
 * ground joins the untouched ground with a continuous slope and never with a
 * ring, a cliff of one tile or a seam between two chunks.
 *
 * The two functions live here, alone, because more than one module derives a
 * shape from a volume and each of them must derive it the same way: what turns
 * a depth into a volume is the *lattice* sum and not the area of a circle, so a
 * shape computed at 1 m resolution and a shape computed at the tile resolution
 * would disagree by a third of the matter they claim to conserve.
 */

import { smoothstep } from './noise';

/** A bell: full strength at the centre, exactly zero at the rim, smooth. */
export function bell(distance: number, radius: number): number {
  if (radius <= 0 || distance >= radius) return 0;
  return 1 - smoothstep(0, 1, distance / radius);
}

/**
 * The lattice sum of a bell: what turns a depth into a volume and back. It is
 * computed on the same integer lattice the tiles use, so the volume that leaves
 * is exactly the volume that arrives.
 */
export function bellSum(cx: number, cy: number, radius: number): number {
  let sum = 0;
  const x0 = Math.ceil(cx - radius);
  const x1 = Math.floor(cx + radius);
  const y0 = Math.ceil(cy - radius);
  const y1 = Math.floor(cy + radius);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) sum += bell(Math.hypot(x - cx, y - cy), radius);
  }
  return sum;
}
