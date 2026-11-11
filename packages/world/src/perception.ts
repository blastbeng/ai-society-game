import { BODY } from './params';
import { clamp } from './noise';

/**
 * Perception: what one body can see and hear of another.
 *
 * This module is geometry and attention, nothing else. It says which bodies are
 * within the reach of the eyes, which are hidden behind a ridge, which cry is
 * carried by the air, and which few of them the body is actually holding in mind
 * — it never says what to do about any of it. The decision layer (`decide`) is
 * what turns a perceived body into an action, and it does so from its own needs
 * and from the facts of the other body (posture, a wound, a cry, whose child it
 * is), never from a social label.
 *
 * The ground matters: the world has an elevation field and a person on a slope
 * sees over the ground in front of them, while a body beyond a crest is hidden.
 * That is why the sight line is sampled against `Ground.tile(...).height` and
 * not decided by distance alone.
 */

/** What a sight line has to cross: the ground height in metres, per tile. */
export interface Ground {
  tile(x: number, y: number): { height: number };
  /**
   * A memo of sight lines already walked, keyed by the two tiles and the two
   * eye heights. It is a cache of a pure function of the seed and the ground:
   * dropping it costs a walk and can never change an answer, which is why its
   * size is a cache limit and not a limit on the world.
   */
  losCache?: Map<string, boolean>;
}

/** What the body of another person is doing, as far as the eye can tell. */
export type Posture = 'standing' | 'walking' | 'lying' | 'dead';

/**
 * What one body presents to the eyes and the ears of another.
 *
 * Every field is a physical fact that can be read at a distance: the height of
 * the figure, a wound, a belly, a body on the ground, a cry, and the one thing
 * another body carries about it that is not visible — whose child it is. The
 * relation is a fact of the world (`motherId`), not a social rule: perception
 * reports it the way it reports a posture.
 */
export interface BodySignal {
  id: string;
  x: number;
  y: number;
  level: number;
  heightM: number;
  sex: 'female' | 'male';
  ageYears: number;
  posture: Posture;
  /** 0..1: blood, a limp, a body that holds itself wrong. */
  injury: number;
  /** A belly late enough to be seen. */
  pregnancy: boolean;
  /** 0..1 how far a distress cry carries; 0 for a body that does not cry. */
  cry: number;
  /** A fact the body carries about the other: whose child, whose mother. */
  kin: 'child' | 'mother' | null;
}

/** A body that was seen or heard, with the geometry of the encounter. */
export interface PerceivedBody extends BodySignal {
  /** Tiles. */
  distance: number;
  /** Radians in the world frame, from the perceiver toward the perceived. */
  bearing: number;
  /** True when it was heard rather than seen: a cry carries over a crest. */
  heard: boolean;
  /** Lower is more urgent; the order in which attention holds them. */
  salience: number;
}

export interface Perception {
  /** The bodies held in attention at this look, most urgent first. */
  bodies: PerceivedBody[];
  /**
   * Everything the senses reached, in salience order. Attention is a mind's
   * capacity; it cannot be the reason a body fails to notice who is standing
   * twenty tiles away, so the decision layer queries this list when it asks a
   * question with a radius in it (where is the nearest body to huddle with?).
   */
  all: PerceivedBody[];
  /** The closest body seen or heard, or null for a body alone. */
  nearest: PerceivedBody | null;
  /** The closest audible cry, or null. */
  cry: PerceivedBody | null;
}

/** What a body of this stature has its eyes at, over the ground it stands on. */
export function eyeHeightM(heightM: number): number {
  return heightM * BODY.SIGHT_EYE_FRACTION;
}

/**
 * Is the line between two eyes clear of the ground?
 *
 * The sight line runs from the perceiver's eyes to the other's eyes and is
 * sampled against the elevation field. A rise of more than `LOS_CLEARANCE_M`
 * above the line is a crest and hides what is behind it; a body on the far side
 * of a valley is seen, and a body over the shoulder of a ridge is not. The
 * samples are taken at even fractions of a tile-space segment, so the answer is
 * deterministic for a pair of places and independent of who is asking.
 */
export function lineOfSight(
  ground: Ground,
  fromX: number,
  fromY: number,
  fromEyeM: number,
  toX: number,
  toY: number,
  toEyeM: number,
): boolean {
  const cache = ground.losCache;
  const fromGround = ground.tile(Math.round(fromX), Math.round(fromY)).height;
  const toGround = ground.tile(Math.round(toX), Math.round(toY)).height;
  // The memo is keyed by the two tiles and the two eye heights above their own
  // ground, so two people looking from the same places get the same answer.
  const key = cache
    ? `${Math.round(fromX)},${Math.round(fromY)},${Math.round(toX)},${Math.round(toY)},${Math.round(fromEyeM - fromGround)},${Math.round(toEyeM - toGround)}`
    : '';
  if (cache) {
    const hit = cache.get(key);
    if (hit !== undefined) return hit;
  }
  const clear = walkSightLine(ground, fromX, fromY, fromEyeM, toX, toY, toEyeM);
  if (cache) {
    if (cache.size >= BODY.LOS_CACHE) cache.clear();
    cache.set(key, clear);
  }
  return clear;
}

/**
 * Walk the line, a tile at a time, along its dominant axis.
 *
 * Stepping by the dominant axis is what makes a one-tile crest impossible to
 * look through: every column (or row) the line crosses is sampled once, which a
 * fixed number of divisions cannot promise. The cost is one sample per tile of
 * distance — at the limit of sight, two dozen of them.
 */
function walkSightLine(
  ground: Ground,
  fromX: number,
  fromY: number,
  fromEyeM: number,
  toX: number,
  toY: number,
  toEyeM: number,
): boolean {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const steps = Math.max(2, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const height = ground.tile(Math.round(fromX + dx * t), Math.round(fromY + dy * t)).height;
    const line = fromEyeM + (toEyeM - fromEyeM) * t;
    if (height > line + BODY.LOS_CLEARANCE_M) return false;
  }
  return true;
}

/**
 * Look around.
 *
 * Two channels, as a mammal has two:
 *  - **sight**, out to `SIGHT_TILES`, cut by the ground in between;
 *  - **hearing**, out to `CRY_HEAR_TILES`, only for a cry, because a cry is
 *    sound and sound goes over a crest.
 *
 * What comes back is ranked by salience and cut to the attention a mind can
 * hold. That cut is a property of the perceiver (a person tracks a handful of
 * others at once), never a limit on the world: every body in the band exists
 * whether or not it is looked at, and the state of the world holds them all.
 */
export function perceive(
  ground: Ground,
  self: { id: string; x: number; y: number; heightM: number },
  signals: Iterable<BodySignal>,
  /** How far the eyes reach now: the night shortens them, a cry does not. */
  sightTiles: number = BODY.SIGHT_TILES,
): Perception {
  const eye = eyeHeightM(self.heightM);
  const fromGround = ground.tile(Math.round(self.x), Math.round(self.y)).height;
  const out: PerceivedBody[] = [];
  for (const signal of signals) {
    if (signal.id === self.id) continue;
    const dx = signal.x - self.x;
    const dy = signal.y - self.y;
    const distance = Math.hypot(dx, dy);
    if (distance > BODY.CRY_HEAR_TILES) continue;
    let heard = false;
    if (distance > sightTiles) {
      // Out of sight: only a cry reaches this far.
      if (signal.cry < BODY.CRY_AUDIBLE) continue;
      heard = true;
    } else {
      const toGround = ground.tile(Math.round(signal.x), Math.round(signal.y)).height;
      const toEye = toGround + eyeHeightM(signal.heightM);
      if (lineOfSight(ground, self.x, self.y, fromGround + eye, signal.x, signal.y, toEye)) {
        // Seen.
      } else if (signal.cry >= BODY.CRY_AUDIBLE) {
        heard = true;
      } else {
        continue;
      }
    }
    const distress = signal.posture === 'dead' || signal.posture === 'lying'
      ? 1
      : clamp(signal.injury / BODY.SALIENCE_INJURY_FULL, 0, 1);
    const salience = distance
      - BODY.SALIENCE_CRY_TILES * clamp(signal.cry, 0, 1)
      - BODY.SALIENCE_KIN_TILES * (signal.kin ? 1 : 0)
      - BODY.SALIENCE_DISTRESS_TILES * distress;
    out.push({
      ...signal,
      distance,
      bearing: Math.atan2(dy, dx),
      heard,
      salience,
    });
  }
  out.sort((a, b) => a.salience - b.salience || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  let nearest: PerceivedBody | null = null;
  let cry: PerceivedBody | null = null;
  for (const body of out) {
    if (!nearest || body.distance < nearest.distance) nearest = body;
    if (body.cry >= BODY.CRY_AUDIBLE && (!cry || body.distance < cry.distance)) cry = body;
  }
  return { bodies: out.slice(0, BODY.ATTENTION_MAX), all: out, nearest, cry };
}

/**
 * A grid over the band, so that looking does not compare every body of a city
 * with every other one. It is a cache of the positions of this step, rebuilt
 * every step and never stored: nothing in it is state.
 */
export class BodyGrid<T extends { id: string; x: number; y: number }> {
  private cells = new Map<number, T[]>();

  constructor(private readonly cellTiles: number) {}

  add(body: T): void {
    const key = this.key(body.x, body.y);
    const cell = this.cells.get(key);
    if (cell) cell.push(body);
    else this.cells.set(key, [body]);
  }

  /** Every body within `radiusTiles` of a point, near enough to be looked at. */
  around(x: number, y: number, radiusTiles: number): T[] {
    const out: T[] = [];
    const span = Math.ceil(radiusTiles / this.cellTiles);
    const cx = Math.floor(x / this.cellTiles);
    const cy = Math.floor(y / this.cellTiles);
    for (let j = -span; j <= span; j++) {
      for (let i = -span; i <= span; i++) {
        const cell = this.cells.get((cx + i) * 0x100000 + (cy + j));
        if (!cell) continue;
        for (const body of cell) {
          if (Math.abs(body.x - x) > radiusTiles || Math.abs(body.y - y) > radiusTiles) continue;
          out.push(body);
        }
      }
    }
    return out;
  }

  private key(x: number, y: number): number {
    return Math.floor(x / this.cellTiles) * 0x100000 + Math.floor(y / this.cellTiles);
  }
}

/** The widest radius any sense reaches: what the grid must hold around a body. */
export const SENSE_RADIUS_TILES = BODY.CRY_HEAR_TILES;
