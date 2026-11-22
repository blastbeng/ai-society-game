/**
 * The camp: the place a band holds, and the one mechanism that lets a band
 * leave it (S6).
 *
 * The world so far had a home per *body* — `homeX/homeY` set at spawn and never
 * moved — which is why there was one band, in one place, forever: a body that
 * wandered was leashed back to a point nobody could change. Session 51 measured
 * both halves of the problem and wrote down the answer: the home has to belong
 * to the *group*, and the ground a travelling band walks over has to be cheap
 * (which session 53 delivered with the terrain cache).
 *
 * So a place is a record with a lifetime — taken at a minute, left at a minute —
 * and every body that holds it carries the same anchor. When the place moves,
 * *all* of them move, and the leash that used to pin the band now walks it to
 * the new place. Cohesion is not enforced by a script: there is one anchor, and
 * everybody is on it.
 *
 * Nothing here knows what a village, a territory or a nation is. A place is
 * geography plus people; what they build on it is theirs to invent.
 */
import { type Body, type BodyWorld, energyFraction } from './body';
import { BODY, CAMP } from './params';

/**
 * A place, for as long as somebody holds it.
 *
 * The record is deliberately thin: the ground, when it was taken, when it was
 * left. Everything else about a camp — how many people, what they know, what
 * they call it — is read off the bodies and the codex, never stored here, so a
 * place can never disagree with the people standing on it.
 */
export interface Camp {
  /** What the place is: the ground and the minute it was taken (`campId`). */
  id: string;
  /** Centre of the ground the band holds, in tiles. */
  x: number;
  y: number;
  /** The simulated minute the place was taken. */
  since: number;
  /** The minute it was left, or null while it is held. */
  until: number | null;
  /**
   * The minute the ground started failing its band, or null while it feeds
   * them. A strain that has not held for `CAMP.PATIENCE_MINUTES` is not yet a
   * reason to move: this is the world's patience, in the state and in the
   * digest, so a reload does not reset it.
   */
  strainedSince: number | null;
  /**
   * The minute a body was last sent to look for another place. It is what stops
   * a band that found nothing from searching the whole horizon every tick.
   */
  sentAt: number | null;
  /**
   * The minute the ground was last read. The look is hourly (`CAMP.REGARD_MINUTES`)
   * and the clock it reads advances in fractions of a minute, so the interval is
   * remembered here instead of being recomputed as `tick % 60` — a modulo of a
   * fractional clock is almost never even, and the place would never be regarded.
   */
  regardedAt: number;
}

/**
 * A place's id is what the place is: the ground and the minute it was taken.
 *
 * The minute is rounded, because the band's clock advances in fractions of one
 * and an id is read by people: `k-3144:-1642:81` is a place, `…:80.94999…` is a
 * floating-point artefact. Two places on the same tile taken in the same minute
 * are the same place, which rounding states rather than hides.
 */
export function campId(x: number, y: number, since: number): string {
  return `k${Math.round(x)}:${Math.round(y)}:${Math.round(since)}`;
}

/** A place taken now, held by nobody until bodies are handed it. */
export function foundedCamp(x: number, y: number, tick: number): Camp {
  const cx = Math.round(x);
  const cy = Math.round(y);
  return {
    id: campId(cx, cy, tick),
    x: cx,
    y: cy,
    since: tick,
    until: null,
    strainedSince: null,
    sentAt: null,
    regardedAt: tick,
  };
}

/**
 * The place the band holds. Camps are appended in the order they are taken, so
 * the held one is the last that nobody has left — no flag to trust, no index to
 * keep in step with the array.
 */
export function activeCamp(camps: readonly Camp[]): Camp | null {
  for (let i = camps.length - 1; i >= 0; i -= 1) {
    const camp = camps[i];
    if (camp && camp.until === null) return camp;
  }
  return null;
}

/** What a stretch of ground can still give, sampled on the ground itself. */
export interface HeldGround {
  /** Share of the sampled tiles that can still be foraged, in [0,1]. */
  fed: number;
  /**
   * Mean share of the standing forage already picked out of the ground the band
   * can eat on, in [0,1]. This is the eating, not the biome: a thin ground
   * nobody has touched reads near 0, a rich one eaten down reads near 1.
   */
  picked: number;
  /** Share of the sampled tiles a body can walk on, in [0,1]. */
  walkable: number;
  /** Somewhere within `CAMP.WATER_REACH_TILES` there is water a body can drink. */
  water: boolean;
  /** Samples taken (never zero: the centre is always one). */
  samples: number;
}

/**
 * Is there water a body can drink within reach of a point?
 *
 * The answer is the walk, not the distance: the terraced world can put a lake
 * ten tiles away behind a wall the body cannot climb. So this asks the same
 * flood the bodies ask (`BodyWorld.waterPath`) — one formula for "water I can
 * reach", never a second notion of water grown next to it.
 *
 * It used to sample a coarse disc for a bank, which read the ground a band
 * actually drinks from as dry: a river is two tiles wide and a sampling step of
 * eight walks straight past it (measured at the spawn, 2026-11-22).
 */
export function waterInReach(world: BodyWorld, x: number, y: number, radius = CAMP.WATER_REACH_TILES): boolean {
  const path = world.waterPath(x, y);
  // The walk ends on the bank, so a bank `radius` tiles away is `radius + 1` steps.
  return path !== null && path.length <= radius + 1;
}

/**
 * Read a place's ground: how much of it can still be foraged, how much of it has
 * been eaten, how much of it can be walked, and whether there is water in it.
 *
 * Three different questions, three different fields, deliberately not collapsed
 * into one number:
 *
 * - `fed` is `local().food`, the same field a body forages from, already net of
 *   what has been picked — how much food stands on the ground *now*;
 * - `picked` is `pickedHere()`, the share of the standing forage the band has
 *   already taken out of it — *that* is what makes a ground spent, because it is
 *   the human act and not the biome's potential (a thin savanna nobody has
 *   touched is a hard place, not an exhausted one);
 * - `water` is `waterPath()`, the walk a body would make.
 */
export function heldGround(world: BodyWorld, x: number, y: number, radius = CAMP.GROUND_RADIUS_TILES): HeldGround {
  const step = CAMP.SAMPLE_STEP_TILES;
  let samples = 0;
  let fed = 0;
  let walkable = 0;
  let picked = 0;
  let eaten = 0;
  const take = (sx: number, sy: number): void => {
    const sense = world.local(sx, sy);
    samples += 1;
    if (sense.food >= BODY.EDIBLE_FOOD) fed += 1;
    if (sense.walkable) walkable += 1;
    // Only the ground a body can stand and eat on counts for the eating: water
    // and cliff tiles are not part of what the band has drawn down.
    if (sense.walkable && !sense.water) {
      picked += world.pickedHere(sx, sy);
      eaten += 1;
    }
  };
  take(x, y);
  for (let dy = -radius; dy <= radius; dy += step) {
    for (let dx = -radius; dx <= radius; dx += step) {
      if (dx === 0 && dy === 0) continue;
      if (Math.hypot(dx, dy) > radius) continue;
      take(x + dx, y + dy);
    }
  }
  return {
    fed: fed / samples,
    picked: eaten ? picked / eaten : 0,
    walkable: walkable / samples,
    water: waterInReach(world, x, y),
    samples,
  };
}

/** What the band is living through, measured on the bodies and on its ground. */
export interface CampStrain {
  /** The place is failing its band: they are hungry, or the ground is spent. */
  failing: boolean;
  /** Share of the holders whose own reserve is below `CAMP.HUNGRY_RESERVE`. */
  hungry: number;
  /** Share of the ground that can still be foraged, in [0,1]. */
  fed: number;
  /** Mean share of the ground already picked out, in [0,1]. */
  picked: number;
  /** The ground is eaten down: more of it picked than `SPENT_PICKED`. */
  spent: boolean;
  /** How many bodies hold this place. */
  holders: number;
  /** How bad it is, in [0,1]: the chronicle says it, the state decides on it. */
  severity: number;
}

/**
 * The strain of a place, and the patience that turns it into a decision.
 *
 * This is the body's own signal, not a model of carrying capacity: people are
 * hungry or they are not, and the ground is what the same field says it is. The
 * function writes `strainedSince`, because a strain has a duration in the state
 * (and in the digest) and not in a scratch variable.
 */
export function noteStrain(world: BodyWorld, camp: Camp, bodies: readonly Body[], tick: number): CampStrain {
  // The dead do not hold ground: a body that fell on this place is not one of the
  // people the place has to feed, and it must not keep a place open after the
  // last of its living holders has gone.
  const holders = bodies.filter((body) => body.campId === camp.id && !body.cause);
  const hungry = holders.filter((body) => energyFraction(body) < CAMP.HUNGRY_RESERVE).length;
  const ground = heldGround(world, camp.x, camp.y);
  const share = holders.length ? hungry / holders.length : 0;
  // Two ways a place fails, and they are not the same emergency: a band with
  // empty bellies is in trouble today; a band whose ground is eaten down is
  // walking all day for a meal, which is a season turning. The caller gives them
  // their own patience (`PATIENCE_MINUTES` and `SPENT_PATIENCE_MINUTES`).
  const spent = ground.picked >= CAMP.SPENT_PICKED;
  const failing = holders.length > 0 && (share >= CAMP.HUNGRY_SHARE || spent);
  if (failing) {
    if (camp.strainedSince === null) camp.strainedSince = tick;
  } else {
    camp.strainedSince = null;
  }
  const severity = Math.max(share, spent ? ground.picked : 0);
  return {
    failing,
    hungry: share,
    fed: ground.fed,
    picked: ground.picked,
    spent,
    holders: holders.length,
    severity: Math.min(1, Math.max(0, severity)),
  };
}

/**
 * A stable bearing to start the search from, so that not every camp in every
 * world walks off in the same compass direction. Pure in the place's id.
 */
function bearingOffset(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return hash % CAMP.SEARCH_BEARINGS;
}

/**
 * The closest ground that would feed the band better than this one: rings from
 * the place outwards, every bearing on each ring, nearest first — a band walks
 * only as far as it has to.
 *
 * A candidate has to be dry, walkable, have water in reach, be ground nobody has
 * eaten down (`CAMP.FRESH_PICKED`) and feed better than the present one by
 * `CAMP.BETTER_MARGIN`. A band will not cross a valley for a rounding error.
 */
export function nextPlace(world: BodyWorld, camp: Camp): { x: number; y: number } | null {
  const here = heldGround(world, camp.x, camp.y);
  const start = bearingOffset(camp.id);
  for (const ring of CAMP.SEARCH_RINGS_TILES) {
    for (let i = 0; i < CAMP.SEARCH_BEARINGS; i += 1) {
      const bearing = ((start + i) % CAMP.SEARCH_BEARINGS) * ((Math.PI * 2) / CAMP.SEARCH_BEARINGS);
      const x = Math.round(camp.x + Math.cos(bearing) * ring);
      const y = Math.round(camp.y + Math.sin(bearing) * ring);
      const site = world.local(x, y);
      if (!site.walkable || site.water) continue;
      const ground = heldGround(world, x, y);
      if (!ground.water) continue;
      if (ground.picked > CAMP.FRESH_PICKED) continue;
      if (ground.fed < here.fed + CAMP.BETTER_MARGIN) continue;
      return { x, y };
    }
  }
  return null;
}

/**
 * Take the place: the held one is closed at `tick` and a new one opens. Handing
 * it to the band is `rehome`, kept apart because the two are different facts —
 * the ground was taken, and the people are on it.
 */
export function foundCamp(camps: Camp[], x: number, y: number, tick: number): Camp {
  const current = activeCamp(camps);
  if (current) current.until = tick;
  const camp = foundedCamp(x, y, tick);
  camps.push(camp);
  return camp;
}

/**
 * Move the band onto the place: every holder's anchor becomes the place, which
 * is the whole of "the band moves together". Nobody is teleported — the bodies
 * walk, and they walk because the home they share has moved.
 */
export function rehome(bodies: readonly Body[], camp: Camp): void {
  for (const body of bodies) {
    // A corpse belongs to the ground it fell on, not to the ground the band walks
    // to next: the dead are not rehomed.
    if (body.cause) continue;
    body.homeX = camp.x;
    body.homeY = camp.y;
    body.campId = camp.id;
  }
}
