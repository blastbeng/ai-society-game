import { BODY, CAMP } from './params';
import { worldTime } from './clock';
import {
  campOf, comersTo, foundedCamp, foundCamp, freeHands, holdersOf, nextPlace, noteStrain, rehome,
  type Camp,
} from './camp';
import { ageYearsAt, energyFraction, type Body, type BodyEvent, type BodyWorld } from './body';
import { joinPeople, peopleOf, splitPeople, type People } from './people';
import { closeSettlement, settleAt, type Settlement } from './settle';
import { claimAt, claimOfCamp, closeClaim, type Claim } from './claim';

/**
 * A place and what stands on it: the ground the band holds, the people who hold
 * it, and the records the world lays when a place is taken or left.
 *
 * The rules of keeping a place lived in the server's tick loop, and the probe
 * that asks whether a band renews itself kept a hand-written copy of them that
 * silently fell behind (session 174: the copy had no worn-ground errand, no
 * `endSettleErrand`, and read the camp events an hour late, so it reported a
 * band that died out where the server's own rules bore three children in the
 * same four hundred days). They live here once, on the world side, and the tick
 * and the probe both call them.
 */
export interface PlaceState {
  readonly world: BodyWorld;
  readonly camps: Camp[];
  readonly bodies: Body[];
  readonly settlements: Settlement[];
  readonly claims: Claim[];
  readonly peoples: People[];
}

/** What keeping a place says on the chronicle: the same shape the caller books. */
export interface PlaceEvent {
  kind: string;
  severity: number;
  data: Record<string, unknown>;
}

/**
 * The errand is answered when its ground is taken: the body stands on it, or
 * another walker of the same errand reached it first, so the `settle` intent
 * and the founding that carries it are spent. Leaving them armed made a body
 * re-found its own ground every decision and, with two walkers of one place
 * aiming at two grounds, move the whole band back and forth between them
 * (measured, seed 7, 400 days, run 50198910594: 2 591 foundings from one
 * split). The walk is over; whatever the body does next it decides itself.
 */
export function endSettleErrand(body: Body, tick: number): void {
  if (body.intent?.action === 'settle') body.intent = null;
  body.founding = null;
  if (body.action === 'settle') {
    body.action = 'idle';
    body.goalX = null;
    body.goalY = null;
    body.actionUntil = tick;
  }
}

/**
 * A place sends one walker at a time (session 176).
 *
 * The errand outlives the hour that sent it: a holder carrying a `settle`
 * intent still in force, or a founding it was given for a ground, is already
 * the place's look at the horizon. Looking again while that walker is still out
 * sent a second, third and ninth body after the same ground — measured on seed
 * 7, 200 days, gateway off: 256 set-outs and 12 grounds taken, up to nine of
 * eighteen bodies holding an errand at once, the best-fed holder chosen anew
 * every six hours while the last one had not yet walked 26 tiles. The ground is
 * still strained and still regarded while the walk is under way; what waits is
 * only the sending.
 */
function errandLive(camp: Camp, bodies: readonly Body[], tick: number): boolean {
  return holdersOf(camp, bodies).some((body) => {
    if (body.founding && tick - body.founding.since <= CAMP.FOUNDING_LIMIT_MINUTES) return true;
    return body.intent?.action === 'settle' && body.intent.until >= tick;
  });
}

/** One place, read on its own clock: the strain, the patience, the errand. */
export function regardCamp(place: PlaceState, camp: Camp, tick: number, out: PlaceEvent[]): void {
  // An hour is enough resolution for a strain that lasts days, and the ground is
  // sampled on the same field the bodies forage from: looking every tick would
  // spend the tick on an answer that cannot have changed. The interval is kept in
  // the record — `tick % 60` on a clock that advances in hundredths of a minute
  // is never even, which left the ground unread for the whole run.
  if (tick - camp.regardedAt < CAMP.REGARD_MINUTES) return;
  camp.regardedAt = tick;
  const strain = noteStrain(place.world, camp, place.bodies, tick);
  if (!strain.holders) {
    // Nobody holds the ground any more: the place is left, and it is history.
    camp.until = tick;
    camp.strainedSince = null;
    camp.thinSince = null;
    camp.calmSince = null;
    closeSettlement(place.settlements, camp.id, tick);
    // A place nobody holds no longer answers for its ground.
    closeClaim(place.claims, camp.id, tick);
    out.push({
      kind: 'camp',
      severity: 0.4,
      data: { phase: 'left', x: camp.x, y: camp.y, since: camp.since, heldMinutes: Math.round(tick - camp.since), clock: worldTime(tick) },
    });
    return;
  }
  if (!strain.failing) {
    // The ground is worn — eaten past `FRESH_PICKED`, still feeding everybody
    // and not spent. After `THIN_PATIENCE_MINUTES` the grown bodies with no
    // small child in care set out for a fresh ground, and the ones carrying a
    // child keep the worn one: the same people holds two grounds without
    // parting. Nobody is hungry enough to make this an emergency, so the
    // patience is longer and the errand asks only for a ground as well fed as
    // this one, not better (`nextPlace` margin 0). A worn ground whose grown
    // holders are all free hands has nobody to keep it open: it stays whole
    // until the hunger or spent path moves it (session 173 — the whole-move
    // branch churned a fresh camp every few days on seed 7).
    if (!strain.worn) return;
    if (camp.thinSince === null || tick - camp.thinSince < CAMP.THIN_PATIENCE_MINUTES) return;
    if (camp.sentAt !== null && tick - camp.sentAt < CAMP.RECONSIDER_MINUTES) return;
    if (errandLive(camp, place.bodies, tick)) return;
    const holders = holdersOf(camp, place.bodies);
    const free = freeHands(holders, place.bodies, tick);
    if (free.length < CAMP.SPLIT_MIN_HOLDERS) return;
    const stayers = holders.filter((body) => !free.includes(body));
    if (!stayers.some((body) => ageYearsAt(body, tick) >= BODY.ADULT_AGE_YEARS)) return;
    let mover: Body | null = null;
    for (const body of free) {
      if (!mover || energyFraction(body) > energyFraction(mover)) mover = body;
    }
    if (!mover) return;
    camp.sentAt = tick;
    const site = nextPlace(place.world, camp, 0);
    if (!site) return;
    mover.intent = {
      action: 'settle',
      x: site.x,
      y: site.y,
      minutes: CAMP.FOUNDING_LIMIT_MINUTES,
      because: 'camp:thin',
      issuedAt: tick,
      until: tick + CAMP.FOUNDING_LIMIT_MINUTES,
    };
    out.push({
      kind: 'camp',
      severity: 0.4,
      data: {
        phase: 'set-out',
        because: 'thin',
        from: { x: camp.x, y: camp.y },
        to: site,
        by: mover.id,
        distance: Math.round(Math.hypot(site.x - camp.x, site.y - camp.y)),
        hungry: Math.round(strain.hungry * 100) / 100,
        fed: Math.round(strain.fed * 100) / 100,
        picked: Math.round(strain.picked * 100) / 100,
        spent: strain.spent,
        holders: strain.holders,
        clock: worldTime(tick),
      },
    });
    return;
  }
  // Hunger is an emergency, a spent ground is a season turning: the two have
  // their own patience, and the band does not break camp for a thin afternoon.
  const patience = strain.hungry >= CAMP.HUNGRY_SHARE ? CAMP.PATIENCE_MINUTES : CAMP.SPENT_PATIENCE_MINUTES;
  if (tick - (camp.strainedSince ?? tick) < patience) return;
  if (camp.sentAt !== null && tick - camp.sentAt < CAMP.RECONSIDER_MINUTES) return;
  if (errandLive(camp, place.bodies, tick)) return;
  // One look at the horizon, then patience again even if nothing was found: a
  // band that searched the whole country this morning does not search it again
  // this afternoon.
  camp.sentAt = tick;
  const site = nextPlace(place.world, camp);
  if (!site) return;
  // Whoever has the most left goes: the walk is the price of the new ground, and
  // the band follows the place, not the person. Children are not sent.
  let mover: Body | null = null;
  for (const body of place.bodies) {
    if (body.campId !== camp.id || body.cause) continue;
    if (ageYearsAt(body, tick) < BODY.ADULT_AGE_YEARS) continue;
    if (!mover || energyFraction(body) > energyFraction(mover)) mover = body;
  }
  if (!mover) return;
  mover.intent = {
    action: 'settle',
    x: site.x,
    y: site.y,
    minutes: CAMP.FOUNDING_LIMIT_MINUTES,
    because: 'camp:ground',
    issuedAt: tick,
    until: tick + CAMP.FOUNDING_LIMIT_MINUTES,
  };
  out.push({
    kind: 'camp',
    severity: 0.5,
    data: {
      phase: 'set-out',
      because: 'ground',
      from: { x: camp.x, y: camp.y },
      to: site,
      by: mover.id,
      distance: Math.round(Math.hypot(site.x - camp.x, site.y - camp.y)),
      hungry: Math.round(strain.hungry * 100) / 100,
      fed: Math.round(strain.fed * 100) / 100,
      picked: Math.round(strain.picked * 100) / 100,
      spent: strain.spent,
      holders: strain.holders,
      clock: worldTime(tick),
    },
  });
}

/**
 * A body has arrived where it was sent: the ground is taken, and the people who
 * take it are handed it on the same minute.
 *
 * **Who takes it is not "everybody"** (session 119, `comersTo`). A ground that
 * was spent is taken by the whole place — nothing on it feeds anyone any more —
 * and the old ground closes at this minute. A ground looked for because the
 * place was failing *some* of its mouths is taken by those mouths, by the body
 * that walked the errand and by the children of those who go: the fed holders
 * keep the old ground, which stays open in the record, and that is a split. In
 * both cases nobody is teleported — they walk, over the days it takes, because
 * the ground their home names is now there.
 */
export function takePlace(place: PlaceState, event: BodyEvent, tick: number, out: PlaceEvent[]): void {
  const x = Number(event.data.x);
  const y = Number(event.data.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  const mover = place.bodies.find((body) => body.id === event.bodyId) ?? null;
  const from = campOf(place.camps, mover ? mover.campId : null);
  if (from && Math.round(from.x) === Math.round(x) && Math.round(from.y) === Math.round(y)) {
    // The body walked to the ground its own place already holds: nothing moves,
    // and the chronicle is not told about a change that did not happen.
    if (mover) endSettleErrand(mover, tick);
    return;
  }
  // A ground another place already holds is not taken twice: the body that
  // walked there moves onto that place and nothing is founded. Two records on
  // one tile would be two places for one ground.
  const held = place.camps.find((camp) => camp.until === null
    && Math.round(camp.x) === Math.round(x) && Math.round(camp.y) === Math.round(y));
  if (held) {
    if (mover) {
      rehome([mover], held);
      endSettleErrand(mover, tick);
    }
    return;
  }
  const errand = event.data.because === 'camp:thin' ? 'thin' : 'ground';
  if (errand === 'thin' && !mover) return;
  const living = place.bodies.filter((body) => !body.cause);
  const came = mover
    ? comersTo(place.world, from, mover, place.bodies, tick, errand)
    : { goers: living, split: false, spent: false, because: 'whole' as const };
  if (came.goers.length === 0) {
    // A worn-ground errand called off — the ground recovered, the walker is
    // not one of the free hands, or too few could go: the walk is over and
    // nothing is founded. No place is closed and nobody changes ground.
    if (mover) endSettleErrand(mover, tick);
    return;
  }
  let camp: Camp;
  if (came.split) {
    // The old ground stays open for the people it is still feeding: the new one
    // is opened beside it, never over it.
    camp = foundedCamp(x, y, tick);
    place.camps.push(camp);
  } else {
    camp = foundCamp(place.camps, from, x, y, tick);
  }
  rehome(came.goers, camp);
  // A place that splits on hunger founds a new people off the one its leader
  // stood in: the goers — not the stayers — stand in it from this minute, and
  // the group that parted is named by its cause (S6). A place that moved whole
  // keeps its people: a group outlives the ground it holds. The parent is read
  // before joining, while the leader still names it.
  let parent: People | null = null;
  let people: People | null = null;
  // Only a hunger split founds a new people: a place that parted on hunger is
  // a group that parted. A worn ground that sends its free hands founds a
  // second ground for the *same* people — nobody parts, so both places stay in
  // the people they already stand in.
  if (came.split && came.because === 'hunger') {
    parent = mover ? peopleOf(place.peoples, mover.peopleId) : null;
    people = splitPeople(
      parent,
      event.bodyId ?? null,
      from ? from.id : null,
      camp.id,
      'hunger',
      tick,
    );
    place.peoples.push(people);
    joinPeople(came.goers, people);
  }
  // The new place answers for its own ground from this minute (S6, issue #12):
  // the claim is laid with the place, and the old claim is given up when the old
  // place closes with the move.
  if (!claimOfCamp(place.claims, camp.id)) place.claims.push(claimAt(camp, tick));
  // The errand is answered when its ground is taken: the comers and the other
  // walkers of the same place heading for this ground spend their `settle`
  // intent. Leaving it armed made walkers re-found their own ground and, with
  // two of them aiming at two grounds, move the whole band back and forth
  // (measured, seed 7, 400 days, run 50198910594: 2 591 foundings from one
  // split). A split's stayers keep the old ground and with it their own errands
  // to other grounds; only the walk to *this* ground is over.
  for (const body of came.goers) endSettleErrand(body, tick);
  if (from) {
    for (const body of place.bodies) {
      if (body.campId !== from.id || body.intent?.action !== 'settle') continue;
      if (body.intent.x == null || body.intent.y == null) continue;
      if (Math.round(body.intent.x) === Math.round(x) && Math.round(body.intent.y) === Math.round(y)) {
        endSettleErrand(body, tick);
      }
    }
  }
  // The place is founded as a settlement on the same minute: its site is read
  // on the ground (what was measured before the band walked) and its footprint
  // is the dry walkable ground it occupies, tile by tile with its level. The
  // old ground closes with its own record when the place moved whole; when the
  // band split, the old ground stays open for those it still feeds.
  const settlement = settleAt(place.world, camp, tick, {
    by: event.bodyId ?? null,
    because: came.because,
    fromId: from ? from.id : null,
  });
  place.settlements.push(settlement);
  if (!came.split && from) {
    closeSettlement(place.settlements, from.id, tick);
    closeClaim(place.claims, from.id, tick);
  }
  let lowLevel = 0;
  let highLevel = 0;
  if (settlement.footprint.length) {
    lowLevel = Math.min(...settlement.footprint.map((t) => t.level));
    highLevel = Math.max(...settlement.footprint.map((t) => t.level));
  }
  out.push({
    kind: 'camp',
    severity: 0.6,
    data: {
      phase: 'taken',
      x: camp.x,
      y: camp.y,
      from: from ? { x: from.x, y: from.y } : null,
      fromId: from ? from.id : null,
      distance: from ? Math.round(Math.hypot(x - from.x, y - from.y)) : 0,
      holders: holdersOf(camp, place.bodies).length,
      moved: came.goers.length,
      stayed: came.split && from ? holdersOf(from, place.bodies).length : 0,
      split: came.split,
      because: came.because,
      by: event.bodyId ?? null,
      tick: Math.round(tick),
      settlementId: settlement.id,
      site: settlement.site,
      footprint: { tiles: settlement.footprint.length, lowLevel, highLevel },
      clock: worldTime(tick),
    },
  });
  if (people) {
    out.push({
      kind: 'people',
      severity: 0.55,
      data: {
        phase: 'split',
        people: people.id,
        fromPeople: parent ? parent.id : null,
        from: from ? { x: from.x, y: from.y } : null,
        to: { x: camp.x, y: camp.y },
        cause: people.cause,
        by: event.bodyId ?? null,
        movers: came.goers.length,
        stayed: from ? holdersOf(from, place.bodies).length : 0,
        clock: worldTime(tick),
      },
    });
  }
}
