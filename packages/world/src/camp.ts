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
 * and every body that holds it carries its anchor. When the place moves as one,
 * *all* of them move, and the leash that used to pin the band now walks it to
 * the new place. Cohesion is not enforced by a script: there is one anchor per
 * place, and everybody on that place is on it.
 *
 * **A world holds more than one place** (session 119). A place whose ground is
 * spending everybody at once — a spent ground — still moves whole; but a place
 * that is failing only *some* of its mouths sends those and stays open for the
 * rest (`comersTo`). What a body follows is its own belly, not a flag: the
 * hungry go, the fed keep the ground they are fed on, and a child goes with the
 * one who carried it. That is the whole of the split — no capacity model, no
 * vote, no seat at the fire — and it is how a second place can exist at all.
 *
 * Nothing here knows what a village, a territory or a nation is. A place is
 * geography plus people; what they build on it is theirs to invent.
 */
import { type Body, type BodyWorld, ageYearsAt, energyFraction } from './body';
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
   * The minute the ground stopped being fresh (`CAMP.FRESH_PICKED`) while it
   * still fed the band, or null while it is fresh or the place is failing. It
   * is the clock of worn ground: after `CAMP.THIN_PATIENCE_MINUTES` the grown
   * bodies with no small child in care set out for a fresh place and keep the
   * same people, while the ones carrying a child stay on the worn ground.
   */
  thinSince: number | null;
  /**
   * The minute a strained place was first read feeding its band again. The
   * strain ends only after `CAMP.EASE_MINUTES` of calm (`noteStrain`): hunger
   * that returns the next night is the same shortage, and one calm hourly look
   * must not hand the band a fresh patience to spend again.
   */
  calmSince: number | null;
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
    thinSince: null,
    calmSince: null,
    sentAt: null,
    regardedAt: tick,
  };
}

/**
 * Every place somebody still holds, in the order they were taken.
 *
 * Camps are appended in the order they are founded, and `until` is the only
 * flag: a place is held while it is null. Since session 119 a world can hold
 * more than one — a place that split keeps its ground while the new one opens —
 * so "the place the band holds" is no longer one record and nothing may assume
 * it is. Use `campOf` for a body's own place, and `currentCamp` for the one the
 * world reports when a screen asks.
 */
export function openCamps(camps: readonly Camp[]): Camp[] {
  return camps.filter((camp) => camp.until === null);
}

/** The place a body's `campId` names, or null when the world never held it. */
export function campOf(camps: readonly Camp[], id: string | null): Camp | null {
  if (!id) return null;
  for (const camp of camps) if (camp.id === id) return camp;
  return null;
}

/**
 * The place the world reports as *current*: the held one with the most living
 * holders, ties to the one held longest, then to the smaller id.
 *
 * It exists for the one question a single number has to answer — where the
 * camera and the World drawer start — and it is derived from the bodies every
 * time it is asked, never stored: a place cannot disagree with the people
 * standing on it. A world with no living holder has no current place.
 */
export function currentCamp(camps: readonly Camp[], bodies: readonly Body[]): Camp | null {
  const living = bodies.filter((body) => !body.cause);
  let best: Camp | null = null;
  let bestHolders = -1;
  for (const camp of camps) {
    if (camp.until !== null) continue;
    const holders = living.filter((body) => body.campId === camp.id).length;
    if (holders > bestHolders
      || (holders === bestHolders && best !== null && (camp.since < best.since
        || (camp.since === best.since && camp.id < best.id)))) {
      best = camp;
      bestHolders = holders;
    }
  }
  // A place nobody stands on is not "the" place: the screen has nothing to
  // centre on. (An open record with no holder is transient — `regardCamp`
  // closes it on its next pass — but the answer is still "none".)
  return bestHolders > 0 ? best : null;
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
 * walk the bodies ask (`canStep`, the same drink rule) — one formula for "water
 * I can reach", never a second notion of water grown next to it.
 *
 * It used to sample a coarse disc for a bank, which read the ground a band
 * actually drinks from as dry: a river is two tiles wide and a sampling step of
 * eight walks straight past it (measured at the spawn, 2026-11-22). It then
 * read the flood of the walkers' disc (`BodyWorld.waterPath`), which for a
 * place looking for a ground meant a 48-tile flood — grown to 96 — for every
 * candidate site; under the ten-minute day that was the whole cost of a long
 * run (session 174). The question is bounded (`BodyWorld.waterWithin`), so the
 * walk it asks for is the only walk it takes.
 */
export function waterInReach(world: BodyWorld, x: number, y: number, radius = CAMP.WATER_REACH_TILES): boolean {
  // The walk ends where water can be drunk, so a bank `radius` tiles away is
  // `radius + 1` steps.
  return world.waterWithin(x, y, radius + 1);
}

/**
 * Read a place's ground: how much of it can still be foraged, how much of it has
 * been eaten, how much of it can be walked, and whether there is water in it.
 *
 * Three different questions, three different fields, deliberately not collapsed
 * into one number:
 *
 * - `fed` is `groundHere().food` — the same food `local().food` reports to a
 *   body, already net of what has been picked — how much food stands on the
 *   ground *now*;
 * - `picked` is `pickedHere()`, the share of the standing forage the band has
 *   already taken out of it — *that* is what makes a ground spent, because it is
 *   the human act and not the biome's potential (a thin savanna nobody has
 *   touched is a hard place, not an exhausted one);
 * - `water` is `waterInReach()`, the bounded walk to a bank a body would make.
 */
export function heldGround(world: BodyWorld, x: number, y: number, radius = CAMP.GROUND_RADIUS_TILES): HeldGround {
  const step = CAMP.SAMPLE_STEP_TILES;
  let samples = 0;
  let fed = 0;
  let walkable = 0;
  let picked = 0;
  let eaten = 0;
  const take = (sx: number, sy: number): void => {
    // The ground a place reads is the ground a body eats from (`groundHere` is
    // the same food and the same ground `local()` reports), taken without the
    // canopy, the shelter and the game a walking body senses around its tile: a
    // place looking for a ground samples every candidate at seventeen points and
    // reads none of what it does not ask. Under the ten-minute day a camp
    // failing on a spent ground re-reads its whole search field every
    // `CAMP.RECONSIDER_MINUTES`, and thirteen tile reads per sample point for
    // canopy nobody read was the whole cost of a long run (session 174).
    const ground = world.groundHere(sx, sy);
    samples += 1;
    if (ground.food >= BODY.EDIBLE_FOOD) fed += 1;
    if (ground.walkable) walkable += 1;
    // Only the ground a body can stand and eat on counts for the eating: water
    // and cliff tiles are not part of what the band has drawn down.
    if (ground.walkable && !ground.water) {
      picked += ground.picked;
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
  /** The ground is worn: picked past `FRESH_PICKED`, but not yet spent. */
  worn: boolean;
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
 * (and in the digest) and not in a scratch variable. It has hysteresis: a place
 * read calm again keeps its clock until it has fed its band for
 * `CAMP.EASE_MINUTES`, so a nightly hunger that comes back the next night is
 * one strain and reaches its patience instead of restarting every evening.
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
  const worn = ground.picked >= CAMP.FRESH_PICKED;
  const failing = holders.length > 0 && (share >= CAMP.HUNGRY_SHARE || spent);
  if (failing) {
    if (camp.strainedSince === null) camp.strainedSince = tick;
    camp.calmSince = null;
    // The slow way to leave does not run while the ground is failing: hunger
    // or a spent ground is the emergency path and settles the place first.
    camp.thinSince = null;
  } else {
    if (worn && holders.length > 0) {
      if (camp.thinSince === null) camp.thinSince = tick;
    } else {
      camp.thinSince = null;
    }
    if (camp.strainedSince !== null) {
      if (camp.calmSince === null) camp.calmSince = tick;
      if (tick - camp.calmSince >= CAMP.EASE_MINUTES) {
        camp.strainedSince = null;
        camp.calmSince = null;
      }
    }
  }
  const severity = Math.max(share, spent ? ground.picked : 0);
  return {
    failing,
    hungry: share,
    fed: ground.fed,
    picked: ground.picked,
    spent,
    worn,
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
export function nextPlace(
  world: BodyWorld,
  camp: Camp,
  margin: number = CAMP.BETTER_MARGIN,
): { x: number; y: number } | null {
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
      if (ground.fed < here.fed + margin) continue;
      return { x, y };
    }
  }
  return null;
}

/**
 * Take the place: the place the comers came *from* is closed at `tick` and the
 * new ground opens. Handing it to people is `rehome`, kept apart because the
 * two are different facts — the ground was taken, and the people are on it.
 *
 * `from` is named and not looked up: a world can hold more than one place, so
 * "the current one" is a question that has three answers. A split does not come
 * through here at all — it opens the new ground with `foundedCamp` and leaves
 * the old one open, because the people who stayed still live on it.
 */
export function foundCamp(camps: Camp[], from: Camp | null, x: number, y: number, tick: number): Camp {
  if (from && from.until === null) from.until = tick;
  const camp = foundedCamp(x, y, tick);
  camps.push(camp);
  return camp;
}

/** The bodies of a place: the living holders of `camp`, in the band's order. */
export function holdersOf(camp: Camp | null, bodies: readonly Body[]): Body[] {
  if (!camp) return [];
  return bodies.filter((body) => !body.cause && body.campId === camp.id);
}

/**
 * The holders who can walk out to a fresh ground without leaving a small child
 * behind: grown bodies with no living child under `BODY.ADULT_AGE_YEARS` of
 * their own. A body that carries a small child keeps the worn ground with the
 * child; the other grown bodies walk. Nothing is voted and nothing is named:
 * a child in care is a fact of the body, like hunger.
 */
export function freeHands(holders: readonly Body[], bodies: readonly Body[], tick: number): Body[] {
  return holders.filter((body) => {
    if (body.cause) return false;
    if (ageYearsAt(body, tick) < BODY.ADULT_AGE_YEARS) return false;
    return !bodies.some((other) => !other.cause && other.motherId === body.id
      && ageYearsAt(other, tick) < BODY.ADULT_AGE_YEARS);
  });
}

/** Why a comers' set was chosen: the whole place, hunger, spent, thin, too small, or called off. */
export type ComersBecause = 'whole' | 'hunger' | 'spent' | 'small' | 'thin';

/** Who goes when a place's ground is taken elsewhere, and whether that is a split. */
export interface Comers {
  /** The living bodies that take the new ground, the body that walked it included. */
  goers: Body[];
  /** True when the place keeps somebody: the old ground stays open. */
  split: boolean;
  /** The ground the place came from is spent for everybody, so everybody goes. */
  spent: boolean;
  /** Why this set: the whole place, its hunger, its spent ground, its worn ground, or too few to divide. */
  because: ComersBecause;
}

/**
 * Who takes a new ground, when the place it was looked for has failed.
 *
 * A place does not decide this as a group and nothing is voted on. Two facts do:
 *
 * - **A spent ground is spent for everybody** (`SPENT_PICKED`): there is nothing
 *   left on it for anyone, so the place moves whole, exactly as before.
 * - **A hunger is per body**: the holders under `HUNGRY_RESERVE` are the mouths
 *   the ground is failing, so those are the ones who go — with the body that
 *   walked the errand, and with any child whose mother goes, because a child
 *   does not walk off alone. The fed holders keep a ground that is still feeding
 *   them, and the place stays open for them.
 *
 * A comers' set smaller than `SPLIT_MIN_HOLDERS` is not a place: the whole camp
 * moves instead. That is a floor on a founding, never on the state — no place is
 * closed and nobody is left out of the record.
 */
export function comersTo(
  world: BodyWorld,
  from: Camp | null,
  mover: Body,
  bodies: readonly Body[],
  tick: number,
  errand: 'ground' | 'thin' = 'ground',
): Comers {
  const holders = holdersOf(from, bodies);
  if (!from) return { goers: [mover], split: false, spent: false, because: 'whole' };
  if (holders.length === 0) return { goers: [mover], split: false, spent: false, because: 'whole' };
  const ground = heldGround(world, from.x, from.y);
  const spent = ground.picked >= CAMP.SPENT_PICKED;
  if (spent) return { goers: holders, split: false, spent: true, because: 'spent' };
  if (errand === 'thin') {
    // A worn ground sends only the grown bodies with no small child in care: the
    // same people stays on both grounds, so nothing parts. The errand is called
    // off — nobody goes — when the ground is fresh again, when the walker is
    // not one of the free hands, when fewer than `SPLIT_MIN_HOLDERS` could go,
    // or when nobody grown would stay behind: a worn ground that is still
    // feeding everybody is not a reason to move whole (session 173) — it leaves
    // whole only when it fails, through the hunger or spent path. Keeping a
    // second ground needs a second ground to keep, and that is a grown carer.
    const free = ground.picked >= CAMP.FRESH_PICKED ? freeHands(holders, bodies, tick) : [];
    if (free.length < CAMP.SPLIT_MIN_HOLDERS) return { goers: [], split: false, spent: false, because: 'thin' };
    if (!free.some((body) => body.id === mover.id)) return { goers: [], split: false, spent: false, because: 'thin' };
    // The old ground stays open only if a grown body stays on it: a ground kept
    // by small children alone is not a place.
    const stayers = holders.filter((body) => !free.includes(body));
    if (!stayers.some((body) => ageYearsAt(body, tick) >= BODY.ADULT_AGE_YEARS)) {
      return { goers: [], split: false, spent: false, because: 'thin' };
    }
    return { goers: free, split: true, spent: false, because: 'thin' };
  }
  const named = new Set<string>([mover.id]);
  for (const body of holders) {
    // Only a grown body is a mouth that can walk off on its own. A hungry child
    // goes with the one who carried it, never alone — so hunger names the
    // adults, and the fixpoint below names the children of those who go.
    if (ageYearsAt(body, tick) < BODY.ADULT_AGE_YEARS) continue;
    if (energyFraction(body) < CAMP.HUNGRY_RESERVE) named.add(body.id);
  }
  let grew = true;
  while (grew) {
    grew = false;
    for (const body of holders) {
      if (named.has(body.id)) continue;
      if (body.motherId && named.has(body.motherId)) {
        named.add(body.id);
        grew = true;
      }
    }
  }
  const goers = holders.filter((body) => named.has(body.id));
  if (goers.length >= holders.length) return { goers: holders, split: false, spent: false, because: 'whole' };
  if (goers.length < CAMP.SPLIT_MIN_HOLDERS) return { goers: holders, split: false, spent: false, because: 'small' };
  return { goers, split: true, spent: false, because: 'hunger' };
}

/**
 * Hand the place to bodies: the anchor of every body named becomes the place.
 *
 * The caller names who — every living holder when a place moves whole, only the
 * comers when it splits. Nobody is teleported: the bodies walk, and they walk
 * because the home they hold has moved.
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
