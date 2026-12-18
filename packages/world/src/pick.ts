import { FLORA, WORLD } from './params';

/**
 * The ground the band has eaten (S0/S4).
 *
 * The biosphere is a flow, not a pool: `groundFood` says how much a tile can
 * hold and a gathering act takes a share of what is standing there, which grows
 * back at the biome's pace. This module is the *one* formula of that regrowth —
 * the body that feels a patch, the take that charges the next meal for it and the
 * map that draws it thin all read `lossAt`, because three formulas would be three
 * different worlds: a body standing on a patch the screen shows as bare while its
 * feet smell it full.
 *
 * A mark is state of the world (it is in the snapshot, in the digest and in every
 * replay), never a cache of the seed: it is the record of a meal, and what a seed
 * can say is only what the ground *could* hold.
 */
export interface PickMark {
  x: number;
  y: number;
  /** The simulated minute of the last take. */
  at: number;
  /** What is missing from the tile, 0..1 of what the biome can hold there. */
  picked: number;
  /**
   * The place whose claim the last taker stood on (`Camp.id`), or null when the
   * taker held no place or the record predates claims (S6, issue #12). It is the
   * one fact that lets a take on another place's ground be attributed to the
   * place that took, so a grievance has a cause in the ground itself.
   */
  camp?: string | null;
}

/** How much of one mark is still missing at a minute: 1 when fresh, 0 when grown back. */
export function lossAt(mark: PickMark, tick: number): number {
  if (mark.picked <= 0) return 0;
  const minutes = FLORA.REGROWTH_DAYS * WORLD.MINUTES_PER_DAY;
  const gone = (tick - mark.at) / minutes;
  return gone >= 1 ? 0 : mark.picked * (1 - Math.max(0, gone));
}

/**
 * The marks indexed by the tile they are on. A per-tile question — what do the
 * feet find here, how bare is this plant's ground — is asked thousands of times
 * per paint, and a scan of the list would make the layer cost a city squared.
 */
export function pickIndex(marks: readonly PickMark[] | undefined): Map<string, PickMark> {
  const index = new Map<string, PickMark>();
  if (!marks) return index;
  for (const m of marks) index.set(`${m.x},${m.y}`, m);
  return index;
}

/** What is missing from this tile at a minute, 0..1, through an index. */
export function pickedIn(index: Map<string, PickMark>, x: number, y: number, tick: number): number {
  if (index.size === 0) return 0;
  const m = index.get(`${x},${y}`);
  return m ? lossAt(m, tick) : 0;
}

/**
 * What changed about the marks, cheaply: the map repaints its ground layer when
 * this differs, and a JSON of the whole list on every frame is not a signature.
 * A take moves a mark's `at` and `picked`, a sweep removes one, and none of those
 * can happen without changing the length or the two sums.
 */
export function pickSignature(marks: readonly PickMark[] | undefined): string {
  if (!marks || marks.length === 0) return '';
  let at = 0;
  let picked = 0;
  for (const m of marks) {
    at += m.at;
    picked += Math.round(m.picked * 1000);
  }
  return `${marks.length}:${at}:${picked}`;
}
