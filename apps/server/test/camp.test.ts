import { describe, expect, it } from 'vitest';
import { BODY, CAMP, WORLD, ageYearsAt, currentCamp, foundedCamp, heldGround, nextPlace, noteStrain, openCamps, peopleOfCamp, rehome, type Body, type PickMark } from '@ais/world';
import {
  createRuntime, placeView, prepareSave, simMinutesPerTick, stateDigest, stepRuntime,
  type SimEvent, type WorldRow,
} from '../src/sim';

/**
 * The place a band holds, on the real runtime.
 *
 * The rules of the place live in `packages/world/test/camp.test.ts`; what is
 * proved here is the wiring the world cannot prove alone — that a naked world is
 * born on a place, that the place survives a save, and that a place whose ground
 * is eaten down really moves its band, together, through the same tick every
 * other behavior goes through.
 */

function row(seed: number): WorldRow {
  return {
    id: 'camp', name: 'camp', seed, owner_id: 'u', tick: 0, speed: 1, paused: 0,
    sim_state: '{}', created_at: 0, updated_at: 0,
  };
}

/**
 * Step the runtime over one simulated day at the band's own resolution.
 *
 * One simulated minute a step, and the tick is landed on that whole minute: a
 * coarse four-minute jump fed the band two-minute slices (what
 * `BODY.MAX_STEP_MINUTES` allows) and, once a walk covers twice the ground per
 * simulated minute, made the band cross the same ground in jumps instead of
 * steps. Sub-pacing the harness to a minute keeps the slices the pace of the
 * legs was measured at, and landing the tick whole makes the scenario the same
 * wherever `SIM_MINUTES_PER_REAL_SECOND` puts the fractional advance.
 */
function stepDay(
  rt: ReturnType<typeof createRuntime>,
  day: number,
  each?: () => void,
  stop?: (event: SimEvent) => boolean,
): SimEvent[] {
  const events: SimEvent[] = [];
  const advance = simMinutesPerTick();
  for (let minute = 0; minute < WORLD.MINUTES_PER_DAY; minute += 1) {
    // A scenario may hold a condition in force before the world takes its step
    // (the famine of `starveHalf`, which has to outlast the walk).
    each?.();
    const target = day * WORLD.MINUTES_PER_DAY + minute;
    rt.row.tick = Math.max(rt.row.tick, target - advance);
    const out = stepRuntime(rt);
    events.push(...out);
    // A scenario that ends on an event ends on the minute of the event: the
    // rest of the day is the world after the thing the test is about, and
    // under the ten-minute day that is hours of walking (session 174).
    if (stop && out.some(stop)) break;
  }
  return events;
}

/** Step the runtime for this many simulated minutes from a given minute. */
function stepFrom(rt: ReturnType<typeof createRuntime>, from: number, minutes: number): SimEvent[] {
  const events: SimEvent[] = [];
  const advance = simMinutesPerTick();
  for (let minute = 0; minute < minutes; minute += 1) {
    rt.row.tick = Math.max(rt.row.tick, from + minute - advance);
    events.push(...stepRuntime(rt));
  }
  return events;
}

/**
 * Eat the held ground out, on the same grid the strain is read on.
 *
 * The eating is written where the world keeps it — `sim.foraged`, the marks the
 * snapshot carries — because a mark poked into the body layer alone is replaced
 * on the next step by the state's own list (measured: the ground read fresh
 * again four minutes after being stripped).
 */
function strip(rt: ReturnType<typeof createRuntime>, x: number, y: number): void {
  // A new list, not a push into the one the body layer already indexes: a
  // runtime opened from the snapshot hands `sim.foraged` to `setPicks` by
  // reference, and `setPicks` does not re-index a list it is already holding
  // (the same reference is the same ground). Pushing and handing it back left
  // the ground reading fresh (picked 0, measured session 174).
  const marks: PickMark[] = [...rt.sim.foraged];
  for (let dy = -CAMP.GROUND_RADIUS_TILES; dy <= CAMP.GROUND_RADIUS_TILES; dy += CAMP.SAMPLE_STEP_TILES) {
    for (let dx = -CAMP.GROUND_RADIUS_TILES; dx <= CAMP.GROUND_RADIUS_TILES; dx += CAMP.SAMPLE_STEP_TILES) {
      if (Math.hypot(dx, dy) > CAMP.GROUND_RADIUS_TILES) continue;
      marks.push({ x: x + dx, y: y + dy, at: 0, picked: 0.9 });
    }
  }
  rt.sim.foraged = marks;
  rt.bodyWorld.setPicks(marks);
}

describe('a world nobody has touched is already somebody\'s place', () => {
  it('is born on one place, and every body holds it', () => {
    const rt = createRuntime(row(1234));
    expect(rt.sim.camps).toHaveLength(1);
    const camp = currentCamp(rt.sim.camps, rt.sim.bodies)!;
    expect(camp.until).toBeNull();
    expect(camp.x).toBe(Math.round(camp.x));
    expect(camp.y).toBe(Math.round(camp.y));
    for (const body of rt.sim.bodies) {
      expect(body.campId).toBe(camp.id);
      expect(body.homeX).toBe(camp.x);
      expect(body.homeY).toBe(camp.y);
    }
    // The place is older than nothing: it is the minute the band was born.
    expect(camp.since).toBeLessThanOrEqual(rt.sim.lastBodyTick);
    // The place is already a settlement: its site read on the ground, its
    // footprint with the level of every tile, and the cause is the birth of the
    // band. No name and no type in the engine.
    const settlement = rt.sim.settlements[0]!;
    expect(rt.sim.settlements).toHaveLength(1);
    expect(settlement.id).toBe(camp.id);
    expect(settlement.campId).toBe(camp.id);
    expect(settlement.until).toBeNull();
    expect(settlement.because).toBe('born');
    expect(settlement.by).toBeNull();
    expect(settlement.fromId).toBeNull();
    expect(settlement.site.water).toBe(true);
    expect(settlement.footprint.length).toBeGreaterThan(0);
    for (const tile of settlement.footprint) {
      expect(tile.level).toBe(rt.bodyWorld.tile(tile.x, tile.y).level);
    }
  });

  it('dates the place on the world calendar, not on a counter', () => {
    const rt = createRuntime(row(1234));
    const camp = currentCamp(rt.sim.camps, rt.sim.bodies)!;
    const view = placeView(camp, rt.sim.settlements[0]!, null)!;
    expect(Number.isFinite(view.sinceYear)).toBe(true);
    expect(view.sinceDay).toBeGreaterThanOrEqual(1);
    expect(view.untilYear).toBeNull();
    // The view carries the settlement record and the word the world has given
    // the place (none yet: nobody has named it).
    expect(view.settlement).toEqual(rt.sim.settlements[0]);
    expect(view.name).toBeNull();
  });
});

describe('a place survives the save', () => {
  it('comes back with the same ground, the same age and the same digest', () => {
    const rt = createRuntime(row(1234));
    stepDay(rt, 0);
    const before = currentCamp(rt.sim.camps, rt.sim.bodies)!;
    // A strain in the middle of its calm day survives with both clocks: the
    // patience keeps running from the same minute after a reload.
    before.strainedSince = before.since + 1;
    before.calmSince = before.since + 2;
    const digest = stateDigest(rt.row, rt.sim, 0);

    const restored = createRuntime(prepareSave(rt));
    const after = currentCamp(restored.sim.camps, restored.sim.bodies)!;
    expect(after).toEqual(before);
    expect(restored.sim.camps).toEqual(rt.sim.camps);
    expect(restored.sim.settlements).toEqual(rt.sim.settlements);
    expect(stateDigest(restored.row, restored.sim, 0)).toBe(digest);
  });
});

describe('a spent ground moves the band, and the band moves together', () => {
  it('sends one body, takes the new ground when it stands on it, and rehomes every holder', () => {
    const rt = createRuntime(row(1234));
    const camp = currentCamp(rt.sim.camps, rt.sim.bodies)!;
    const holders = rt.sim.bodies.filter((b) => b.campId === camp.id);
    expect(holders.length).toBeGreaterThan(0);

    // The scenario: the ground has been eaten down and the band has lived on it
    // long enough for the patience of a spent place to run out. Nothing else is
    // touched — the decision, the walk and the taking are the world's own.
    strip(rt, camp.x, camp.y);
    expect(heldGround(rt.bodyWorld, camp.x, camp.y).picked).toBeGreaterThanOrEqual(CAMP.SPENT_PICKED);
    camp.strainedSince = rt.sim.lastBodyTick - CAMP.SPENT_PATIENCE_MINUTES - 1;

    const events: SimEvent[] = [];
    let taken: SimEvent | undefined;
    const byTaken = (event: SimEvent) =>
      event.kind === 'camp' && (event.data as { phase?: string }).phase === 'taken';
    for (let day = 1; day <= 4 && !taken; day += 1) {
      const out = stepDay(rt, day, undefined, byTaken);
      events.push(...out);
      taken = out.find(byTaken);
    }

    const setOut = events.find((e) => e.kind === 'camp' && (e.data as { phase?: string }).phase === 'set-out');
    expect(setOut).toBeDefined();
    expect(taken).toBeDefined();

    // One place closed, one place open, and nobody left behind on the old one.
    expect(rt.sim.camps).toHaveLength(2);
    const left = rt.sim.camps[0]!;
    const next = currentCamp(rt.sim.camps, rt.sim.bodies)!;
    expect(left.until).not.toBeNull();
    expect(next.id).not.toBe(left.id);
    expect(Math.hypot(next.x - camp.x, next.y - camp.y)).toBeGreaterThan(CAMP.SEARCH_RINGS_TILES[0]! - 2);
    expect(currentCamp(rt.sim.camps, rt.sim.bodies)!.until).toBeNull();

    for (const body of rt.sim.bodies) {
      expect(body.campId).toBe(next.id);
      expect(body.homeX).toBe(next.x);
      expect(body.homeY).toBe(next.y);
    }

    // The place they walked to is a place they can live on: watered, fresh,
    // and better than the one they left.
    const there = heldGround(rt.bodyWorld, next.x, next.y);
    expect(there.water).toBe(true);
    expect(there.picked).toBeLessThanOrEqual(CAMP.FRESH_PICKED);
    expect(there.fed).toBeGreaterThan(heldGround(rt.bodyWorld, camp.x, camp.y).fed);

    // Nobody was teleported: the band is on the new ground because the body that
    // walked there took it, and the record says who.
    const data = taken!.data as { by?: string; from?: { x: number; y: number } };
    expect(typeof data.by).toBe('string');
    expect(data.from).toEqual({ x: camp.x, y: camp.y });
    expect(rt.sim.bodies.some((b) => b.id === data.by)).toBe(true);
    expect(rt.sim.bodies.find((b) => b.id === data.by)!.cause).toBeNull();

    // The new ground is a settlement of its own: the old record closed when the
    // place moved whole, and the new one carries the mover, the cause and the
    // footprint on the ground with its levels.
    expect(rt.sim.settlements).toHaveLength(2);
    const oldSettlement = rt.sim.settlements.find((s) => s.campId === left.id)!;
    const newSettlement = rt.sim.settlements.find((s) => s.campId === next.id)!;
    expect(oldSettlement.until).not.toBeNull();
    expect(newSettlement.until).toBeNull();
    expect(newSettlement.id).toBe(next.id);
    expect(newSettlement.by).toBe(data.by);
    expect(newSettlement.fromId).toBe(left.id);
    expect(['spent', 'whole', 'small']).toContain(newSettlement.because);
    expect(newSettlement.site.water).toBe(true);
    expect(newSettlement.footprint.length).toBeGreaterThan(0);
    for (const tile of newSettlement.footprint) {
      expect(tile.level).toBe(rt.bodyWorld.tile(tile.x, tile.y).level);
    }
    const founding = taken!.data as {
      settlementId?: string; tick?: number;
      footprint?: { tiles: number; lowLevel: number; highLevel: number };
    };
    expect(founding.settlementId).toBe(next.id);
    expect(founding.tick).toBeLessThanOrEqual(rt.sim.lastBodyTick);
    expect(founding.footprint?.tiles).toBe(newSettlement.footprint.length);
    const levels = newSettlement.footprint.map((t) => t.level);
    expect(founding.footprint?.lowLevel).toBe(Math.min(...levels));
    expect(founding.footprint?.highLevel).toBe(Math.max(...levels));
  });
});

/**
 * A place that fails only *some* of its mouths splits, and the world holds two
 * grounds at once (session 119).
 *
 * The rules of who goes live in `packages/world/test/camp.test.ts` (`comersTo`);
 * what is proved here is the wiring the world cannot prove alone: that a hunger
 * strain carried to a taken ground really leaves the old one open, that only the
 * comers are rehomed, and — the reason the boot changed — that a reload keeps
 * both places and gives every body back the ground its own `campId` names,
 * instead of walking half the world's people onto the last open camp.
 */
describe('a place that fails only some of its mouths leaves the rest on the old ground', () => {
  /**
   * Force a hunger strain: a share of the grown holders empty, the rest fed,
   * the ground still fresh.
   *
   * The hungry are emptied of what they keep (`storeKcal`, `handKcal`): a body
   * that still holds a meal eats it out of the bundle before the hour is
   * regarded, and then the place has nothing to read. The count is read off the
   * living mouths so the share `noteStrain` sees is over `CAMP.HUNGRY_SHARE`,
   * and one grown holder at least stays fed so the old ground keeps somebody.
   */
  function starveHalf(rt: ReturnType<typeof createRuntime>): { camp: ReturnType<typeof currentCamp>; holders: number; starved: Body[] } {
    const camp = currentCamp(rt.sim.camps, rt.sim.bodies)!;
    const tick = rt.sim.lastBodyTick;
    const holders = rt.sim.bodies.filter((b) => b.campId === camp.id && !b.cause);
    const adults = holders.filter((b) => ageYearsAt(b, tick) >= BODY.ADULT_AGE_YEARS);
    // Two grown holders stay fed: one walks the errand and one keeps the old
    // ground held — with all grown bodies hungry `comersTo` sees a whole place.
    const hungry = Math.min(
      adults.length - 2,
      Math.max(CAMP.SPLIT_MIN_HOLDERS, Math.ceil(holders.length * CAMP.HUNGRY_SHARE)),
    );
    for (const body of holders) {
      // A kept meal or a pick in hand is not a strain: empty every bundle, and
      // stop the work in hand so no handful is finished and handed out in the
      // minutes between the strain and the place's own regard.
      body.storeKcal = 0;
      body.handKcal = 0;
      body.handFor = null;
      body.shareOf = null;
      body.action = 'idle';
      body.engaged = false;
      body.actionUntil = tick;
    }
    for (let i = 0; i < adults.length; i += 1) adults[i]!.energyKcal = i < hungry ? 0 : 2_000;
    // Let the place believe it has gone hungry long enough to act on the minute,
    // and forget any errand it already sent: the strain is real and its patience
    // is spent, which is what a season of thin ground looks like to the record.
    camp.strainedSince = tick - CAMP.PATIENCE_MINUTES - 1;
    camp.sentAt = null;
    camp.regardedAt = -10_000;
    return { camp, holders: holders.length, starved: adults.slice(0, hungry) };
  }

  /**
   * The famine, held in force until the errand is carried out.
   *
   * A strain is a season, not a moment: under the ten-minute day the walk to
   * the ground the place chose (26 tiles) takes ~308 simulated minutes at
   * 0.140625 tiles a minute, and a body emptied for a minute forages where it
   * stands, eats what it picks and comes to the new ground fed. The place then
   * reads a whole camp and sends nobody (`split: false`, `because: 'small'`,
   * `moved: 18`, `stayed: 0`, measured on 2cca731, session 174). So the starved
   * are emptied again before every minute of the world — and stopped from the
   * work in hand, so no handful is finished and eaten inside the same step —
   * for as long as they still stand on the strained ground. The minute they are
   * rehomed they are somebody else's mouths and eat what the new ground gives.
   */
  function holdFamine(rt: ReturnType<typeof createRuntime>, camp: NonNullable<ReturnType<typeof currentCamp>>, starved: Body[]): void {
    for (const body of starved) {
      if (body.cause || body.campId !== camp.id) continue;
      body.energyKcal = 0;
      body.storeKcal = 0;
      body.handKcal = 0;
      body.handFor = null;
      body.shareOf = null;
      body.action = 'idle';
      body.engaged = false;
      body.actionUntil = rt.sim.lastBodyTick;
    }
  }

  it('splits on a hunger strain, keeps the old ground open, and reloads both places', () => {
    const rt = createRuntime(row(1234));
    stepDay(rt, 0);
    const { camp, holders, starved } = starveHalf(rt);
    expect(holders).toBeGreaterThanOrEqual(CAMP.SPLIT_MIN_HOLDERS + 1);
    const setup = {
      strain: noteStrain(rt.bodyWorld, camp!, rt.sim.bodies, rt.sim.lastBodyTick),
      next: nextPlace(rt.bodyWorld, camp!),
    };
    expect(setup.strain.failing, JSON.stringify(setup)).toBe(true);
    expect(setup.next).not.toBeNull();

    let taken: SimEvent | undefined;
    const campLog: unknown[] = [];
    const days: unknown[] = [];
    const byTaken = (event: SimEvent) =>
      event.kind === 'camp' && (event.data as { phase?: string }).phase === 'taken';
    for (let day = 1; day <= 8 && !taken; day += 1) {
      const out = stepDay(rt, day, () => holdFamine(rt, camp!, starved), byTaken);
      for (const event of out) {
        if (event.kind === 'camp') campLog.push({ day, ...(event.data as object) });
      }
      taken = out.find(byTaken);
      days.push(camp ? { day, strainedSince: camp.strainedSince, sentAt: camp.sentAt, regardedAt: camp.regardedAt, until: camp.until } : null);
    }
    const diagnose = (): string => {
      const here = currentCamp(rt.sim.camps, rt.sim.bodies);
      const live = rt.sim.bodies.filter((b) => !b.cause);
      return JSON.stringify({
        campLog: campLog.slice(-12),
        setup,
        days,
        tick: rt.sim.lastBodyTick,
        camp: here ? { x: here.x, y: here.y, strainedSince: here.strainedSince, sentAt: here.sentAt, regardedAt: here.regardedAt, until: here.until } : null,
        strain: here ? noteStrain(rt.bodyWorld, here, rt.sim.bodies, rt.sim.lastBodyTick) : null,
        next: here ? nextPlace(rt.bodyWorld, here) : null,
        holders: live.filter((b) => b.campId === camp!.id).length,
        adults: live.filter((b) => b.campId === camp!.id && ageYearsAt(b, rt.sim.lastBodyTick) >= BODY.ADULT_AGE_YEARS).length,
        founding: live.filter((b) => b.founding).map((b) => b.id),
        intents: live.filter((b) => b.intent).map((b) => [b.id, b.intent!.action]),
      });
    };
    expect(taken, taken ? '' : diagnose()).toBeDefined();
    const data = taken!.data as {
      split?: boolean; because?: string; moved?: number; stayed?: number; holders?: number; fromId?: string; by?: string;
    };
    expect(data.split, diagnose()).toBe(true);
    expect(data.because).toBe('hunger');
    expect(data.moved).toBeGreaterThanOrEqual(CAMP.SPLIT_MIN_HOLDERS);
    expect(data.stayed).toBeGreaterThan(0);
    // The errand is spent the minute the ground is taken: no body of either
    // place still walks to that ground or carries its founding into the next
    // decision — a live errand re-founded the place every two minutes and moved
    // the whole band back and forth (seed 7, 400 days, run 50198910594).
    const errands = rt.sim.bodies.filter((b) => !b.cause
      && (b.founding !== null || b.intent?.action === 'settle'));
    expect(errands.map((b) => [b.id, b.campId, b.intent, b.founding]), JSON.stringify(errands)).toEqual([]);

    // Two places, both open: the fed did not lose the ground that is still
    // feeding them, and nobody was left out of the record.
    expect(openCamps(rt.sim.camps)).toHaveLength(2);
    const from = rt.sim.camps.find((c) => c.id === data.fromId)!;
    const into = openCamps(rt.sim.camps).find((c) => c.id !== from.id)!;
    expect(from.until).toBeNull();
    expect(into.until).toBeNull();
    expect(Math.hypot(into.x - from.x, into.y - from.y)).toBeGreaterThan(CAMP.SEARCH_RINGS_TILES[0]! - 2);

    const movers = rt.sim.bodies.filter((b) => !b.cause && b.campId === into.id);
    const stayers = rt.sim.bodies.filter((b) => !b.cause && b.campId === from.id);
    expect(movers).toHaveLength(data.moved);
    expect(stayers).toHaveLength(data.stayed);
    for (const body of movers) { expect(body.homeX).toBe(into.x); expect(body.homeY).toBe(into.y); }
    for (const body of stayers) { expect(body.homeX).toBe(from.x); expect(body.homeY).toBe(from.y); }

    // Both open places have their own settlement: the movers' one carries the
    // cause and the footprint, the old one stays open for those it feeds.
    expect(rt.sim.settlements).toHaveLength(2);
    const fromSettlement = rt.sim.settlements.find((s) => s.campId === from.id)!;
    const intoSettlement = rt.sim.settlements.find((s) => s.campId === into.id)!;
    expect(fromSettlement.until).toBeNull();
    expect(intoSettlement.until).toBeNull();
    expect(intoSettlement.id).toBe(into.id);
    expect(intoSettlement.by).toBe(data.by);
    expect(intoSettlement.because).toBe('hunger');
    expect(intoSettlement.fromId).toBe(from.id);
    for (const s of [fromSettlement, intoSettlement]) {
      expect(s.footprint.length).toBeGreaterThan(0);
      for (const tile of s.footprint) {
        expect(tile.level).toBe(rt.bodyWorld.tile(tile.x, tile.y).level);
      }
    }

    // The reload is the reason the boot changed: both places come back, and each
    // body keeps the ground its own place names — no collapsing onto one camp.
    const restored = createRuntime(prepareSave(rt));
    expect(openCamps(restored.sim.camps)).toHaveLength(2);
    expect(restored.sim.settlements).toEqual(rt.sim.settlements);
    for (const body of restored.sim.bodies.filter((b) => !b.cause)) {
      const before = rt.sim.bodies.find((b) => b.id === body.id)!;
      expect(body.campId).toBe(before.campId);
      expect(body.homeX).toBe(before.homeX);
      expect(body.homeY).toBe(before.homeY);
    }
  });
});

describe('a carried child does not break the save and its reload', () => {
  it('reloads to the same bodies and the same digest after its carrier is rehomed to another place', () => {
    // Measured on seed 7, day 371 (run 50242681722): the carrier was handed a
    // ground another place already held, the child's anchor moved with her
    // while its `campId` named the old place, and the reload — which reads every
    // body's anchor from the camp it names — put the anchor back. The live
    // world and its reload had two digests. This is that scenario, on the real
    // runtime.
    const rt = createRuntime(row(1234));
    stepDay(rt, 0);
    const camp = currentCamp(rt.sim.camps, rt.sim.bodies)!;
    const mother = rt.sim.bodies.find((b) => b.sex === 'female' && !b.cause)!;
    const tick = rt.row.tick;
    const child = JSON.parse(JSON.stringify({
      ...mother,
      id: `${mother.id}.carried`,
      bornAt: tick - 60,
      motherId: mother.id,
      carriedBy: mother.id,
      campId: camp.id,
      homeX: camp.x,
      homeY: camp.y,
      massKg: BODY.MASS_AT_BIRTH_KG,
      heightM: BODY.HEIGHT_AT_BIRTH_M,
      pregnant: null,
      nursingUntil: null,
    })) as Body;
    rt.sim.bodies.push(child);
    const other = foundedCamp(camp.x + 60, camp.y - 40, tick + 10);
    rt.sim.camps.push(other);
    rehome([mother], other);
    stepFrom(rt, tick, 16);
    expect(child.carriedBy).toBe(mother.id);
    expect(child.campId).toBe(other.id);
    expect(child.homeX).toBe(other.x);
    expect(child.homeY).toBe(other.y);
    const digest = stateDigest(rt.row, rt.sim, 0);
    const restored = createRuntime(prepareSave(rt));
    expect(stateDigest(restored.row, restored.sim, 0)).toBe(digest);
    const back = restored.sim.bodies.find((b) => b.id === child.id)!;
    expect(back.campId).toBe(child.campId);
    expect(back.homeX).toBe(child.homeX);
    expect(back.homeY).toBe(child.homeY);
  });
});

/**
 * The patience is not handed back by one calm look (session 161, issue #10).
 *
 * Measured on 400 simulated days, gateway off (runs 50188083396, 50195991734):
 * the camp was read hourly, hunger came and went with the night's reserve, and
 * the strain clock was cleared on the first calm look, so it never reached
 * `CAMP.PATIENCE_MINUTES` and nobody was ever sent out. The strain now ends
 * only after `CAMP.EASE_MINUTES` of calm: this is the wiring the world proves —
 * a fed hour starts the calm clock without returning the patience, and hunger
 * returning before the calm day is spent sends the errand on the next look.
 */
describe('a strain is one shortage, not one failing hour', () => {
  it('keeps the patience across a calm look and sends the errand when hunger returns', () => {
    const rt = createRuntime(row(1234));
    stepDay(rt, 0);
    const camp = currentCamp(rt.sim.camps, rt.sim.bodies)!;
    const early = rt.sim.lastBodyTick;
    const strained = early - CAMP.PATIENCE_MINUTES - 1;
    const holders = rt.sim.bodies.filter((b) => b.campId === camp.id && !b.cause);
    expect(holders.length).toBeGreaterThan(0);
    // The band has just eaten: every holder is well above the hunger line.
    for (const body of holders) body.energyKcal = 2_000;
    // The ground has been failing since before its patience ran out, and it has
    // not yet been read calm.
    camp.strainedSince = strained;
    camp.calmSince = null;
    camp.sentAt = null;
    camp.regardedAt = early;
    const calm = stepFrom(rt, early, 70);
    expect(calm.filter((e) => e.kind === 'camp')).toHaveLength(0);
    expect(camp.strainedSince).toBe(strained);
    expect(camp.calmSince).not.toBeNull();
    expect(camp.sentAt).toBeNull();

    // The night's hunger returns before the calm day is spent: the patience is
    // still spent, so the very next failing look sends a body to look for
    // another ground.
    const tick = rt.sim.lastBodyTick;
    const live = rt.sim.bodies.filter((b) => b.campId === camp.id && !b.cause);
    const adults = live.filter((b) => ageYearsAt(b, tick) >= BODY.ADULT_AGE_YEARS);
    const hungry = Math.min(
      adults.length - 2,
      Math.max(CAMP.SPLIT_MIN_HOLDERS, Math.ceil(live.length * CAMP.HUNGRY_SHARE)),
    );
    expect(hungry).toBeGreaterThan(0);
    for (const body of live) {
      body.storeKcal = 0;
      body.handKcal = 0;
      body.handFor = null;
      body.shareOf = null;
      body.action = 'idle';
      body.engaged = false;
      body.actionUntil = tick;
    }
    for (let i = 0; i < adults.length; i += 1) adults[i]!.energyKcal = i < hungry ? 0 : 2_000;
    camp.regardedAt = -10_000;
    const sent = stepFrom(rt, tick, 4);
    const out = sent.filter((e) => e.kind === 'camp' && (e.data as { phase?: string }).phase === 'set-out');
    expect(out).toHaveLength(1);
    expect(camp.strainedSince).toBe(strained);
    expect(camp.calmSince).toBeNull();
  });
});

/**
 * A worn ground sends its free hands to a fresh one and the same people holds
 * both (session 172, S6).
 *
 * The band's ground is worn — picked past `CAMP.FRESH_PICKED`, still feeding
 * everybody and not spent — and a grown holder keeps a small child in care.
 * After `CAMP.THIN_PATIENCE_MINUTES` the grown bodies with no child walk to a
 * fresh ground; the mother keeps the worn one. Nobody parts, so both grounds
 * stand in the same people and no `people` split is recorded. What is proved is
 * the wiring on the real runtime: the errand marks itself thin, the ground is
 * taken in two places, the same people is read on both, and a reload keeps all
 * of it with the same digest.
 */
describe('a worn ground sends the free hands and the same people holds both grounds', () => {
  /** Mark the held ground worn (picked ~0.45 of it) at this minute, on the grid `heldGround` reads. */
  function wear(rt: ReturnType<typeof createRuntime>, x: number, y: number, tick: number): void {
    const marks: PickMark[] = [];
    for (let dy = -CAMP.GROUND_RADIUS_TILES; dy <= CAMP.GROUND_RADIUS_TILES; dy += CAMP.SAMPLE_STEP_TILES) {
      for (let dx = -CAMP.GROUND_RADIUS_TILES; dx <= CAMP.GROUND_RADIUS_TILES; dx += CAMP.SAMPLE_STEP_TILES) {
        if (Math.hypot(dx, dy) > CAMP.GROUND_RADIUS_TILES) continue;
        marks.push({ x: x + dx, y: y + dy, at: tick, picked: 0.45, camp: null });
      }
    }
    rt.sim.foraged = marks;
    rt.bodyWorld.setPicks(rt.sim.foraged);
  }

  it('founds a second ground for the same people without a parting, and reloads both places', () => {
    const rt = createRuntime(row(1234));
    stepDay(rt, 0);
    const camp = currentCamp(rt.sim.camps, rt.sim.bodies)!;
    const band = rt.sim.peoples[0]!;
    const peoplesBefore = rt.sim.peoples.length;
    const tick = rt.sim.lastBodyTick;
    const holders = rt.sim.bodies.filter((b) => !b.cause && b.campId === camp.id);
    const grown = holders.filter((b) => ageYearsAt(b, tick) >= BODY.ADULT_AGE_YEARS);
    expect(grown.length).toBeGreaterThanOrEqual(CAMP.SPLIT_MIN_HOLDERS + 1);

    // A grown holder with a small child in care keeps the worn ground: the
    // errand takes the free hands and leaves a grown body behind.
    const mother = grown.find((b) => b.sex === 'female') ?? grown[0]!;
    const child = JSON.parse(JSON.stringify({
      ...mother,
      id: `${mother.id}.small`,
      bornAt: tick - 5 * WORLD.MINUTES_PER_YEAR,
      motherId: mother.id,
      carriedBy: null,
      pregnant: null,
      nursingUntil: null,
      action: 'idle',
      engaged: false,
      actionUntil: tick,
    })) as Body;
    rt.sim.bodies.push(child);

    for (const body of rt.sim.bodies) {
      if (body.cause) continue;
      body.storeKcal = 0;
      body.handKcal = 0;
      body.handFor = null;
      body.shareOf = null;
      body.action = 'idle';
      body.engaged = false;
      body.actionUntil = tick;
      body.energyKcal = 2_000;
    }
    wear(rt, camp.x, camp.y, tick);
    const read = heldGround(rt.bodyWorld, camp.x, camp.y);
    expect(read.picked).toBeGreaterThanOrEqual(CAMP.FRESH_PICKED);
    expect(read.picked).toBeLessThan(CAMP.SPENT_PICKED);

    camp.strainedSince = null;
    camp.calmSince = null;
    camp.thinSince = tick - CAMP.THIN_PATIENCE_MINUTES - 1;
    camp.sentAt = null;
    camp.regardedAt = -10_000;
    const setup = {
      strain: noteStrain(rt.bodyWorld, camp, rt.sim.bodies, tick),
      next: nextPlace(rt.bodyWorld, camp, 0),
    };
    expect(setup.strain.failing, JSON.stringify(setup)).toBe(false);
    expect(setup.strain.worn, JSON.stringify(setup)).toBe(true);
    expect(setup.next).not.toBeNull();

    let taken: SimEvent | undefined;
    const campLog: unknown[] = [];
    const days: unknown[] = [];
    for (let day = 1; day <= 8 && !taken; day += 1) {
      // The band keeps taking from its ground while it is worn: refresh the
      // marks so the regrowth does not pretend the ground recovered mid-walk.
      wear(rt, camp.x, camp.y, rt.sim.lastBodyTick);
      for (const event of stepDay(rt, day)) {
        if (event.kind === 'camp') campLog.push({ day, ...(event.data as object) });
        if (event.kind === 'camp' && (event.data as { phase?: string; because?: string }).phase === 'taken'
          && (event.data as { because?: string }).because === 'thin') { taken = event; break; }
      }
      days.push({
        day,
        thinSince: camp.thinSince,
        sentAt: camp.sentAt,
        regardedAt: camp.regardedAt,
        until: camp.until,
      });
    }
    const diagnose = (): string => {
      const here = currentCamp(rt.sim.camps, rt.sim.bodies);
      const live = rt.sim.bodies.filter((b) => !b.cause);
      return JSON.stringify({
        campLog: campLog.slice(-12),
        setup: { strain: setup.strain, next: setup.next },
        days,
        tick: rt.sim.lastBodyTick,
        camps: rt.sim.camps,
        strainNow: here ? noteStrain(rt.bodyWorld, here, rt.sim.bodies, rt.sim.lastBodyTick) : null,
        nextNow: here ? nextPlace(rt.bodyWorld, here, 0) : null,
        holders: here ? live.filter((b) => b.campId === here.id).map((b) => [b.id, ageYearsAt(b, rt.sim.lastBodyTick), b.motherId]) : [],
        errands: live.filter((b) => b.founding || b.intent).map((b) => [b.id, b.intent, b.founding]),
      });
    };
    expect(taken, taken ? '' : diagnose()).toBeDefined();
    const data = taken!.data as {
      split?: boolean; because?: string; moved?: number; stayed?: number;
      fromId?: string; by?: string; holders?: number;
    };
    expect(data.because, diagnose()).toBe('thin');
    expect(data.split, diagnose()).toBe(true);
    expect(data.moved).toBeGreaterThanOrEqual(CAMP.SPLIT_MIN_HOLDERS);
    expect(data.stayed).toBeGreaterThan(0);

    // Two places, both open, and nobody parted: one people on both grounds.
    expect(openCamps(rt.sim.camps)).toHaveLength(2);
    const from = rt.sim.camps.find((c) => c.id === data.fromId)!;
    const into = openCamps(rt.sim.camps).find((c) => c.id !== from.id)!;
    expect(from.id).toBe(camp.id);
    expect(from.until).toBeNull();
    expect(into.until).toBeNull();
    expect(Math.hypot(into.x - from.x, into.y - from.y)).toBeGreaterThan(CAMP.SEARCH_RINGS_TILES[0]! - 2);

    expect(rt.sim.peoples).toHaveLength(peoplesBefore);
    expect(rt.sim.peoples[0]!.until).toBeNull();
    expect(rt.sim.peoples[0]!.id).toBe(band.id);
    const live = rt.sim.bodies.filter((b) => !b.cause);
    for (const body of live) expect(body.peopleId).toBe(band.id);
    expect(peopleOfCamp(rt.sim.peoples, rt.sim.bodies, from.id)?.id).toBe(band.id);
    expect(peopleOfCamp(rt.sim.peoples, rt.sim.bodies, into.id)?.id).toBe(band.id);

    // The mother and the small child kept the worn ground; the free hands walked.
    expect(rt.sim.bodies.find((b) => b.id === mother.id)!.campId).toBe(from.id);
    expect(rt.sim.bodies.find((b) => b.id === child.id)!.campId).toBe(from.id);
    const movers = live.filter((b) => b.campId === into.id);
    const stayers = live.filter((b) => b.campId === from.id);
    expect(movers).toHaveLength(data.moved);
    expect(stayers).toHaveLength(data.stayed);
    expect(movers.some((b) => ageYearsAt(b, rt.sim.lastBodyTick) < BODY.ADULT_AGE_YEARS)).toBe(false);
    expect(stayers.some((b) => ageYearsAt(b, rt.sim.lastBodyTick) >= BODY.ADULT_AGE_YEARS)).toBe(true);
    for (const body of movers) { expect(body.homeX).toBe(into.x); expect(body.homeY).toBe(into.y); }
    for (const body of stayers) { expect(body.homeX).toBe(from.x); expect(body.homeY).toBe(from.y); }

    // The errand is spent the minute the ground is taken.
    const errands = live.filter((b) => b.founding !== null || b.intent?.action === 'settle');
    expect(errands.map((b) => [b.id, b.campId, b.intent, b.founding]), JSON.stringify(errands)).toEqual([]);

    // Two open settlements: the new one carries the cause, the old stays open.
    expect(rt.sim.settlements).toHaveLength(2);
    const fromSettlement = rt.sim.settlements.find((s) => s.campId === from.id)!;
    const intoSettlement = rt.sim.settlements.find((s) => s.campId === into.id)!;
    expect(fromSettlement.until).toBeNull();
    expect(intoSettlement.until).toBeNull();
    expect(intoSettlement.id).toBe(into.id);
    expect(intoSettlement.by).toBe(data.by);
    expect(intoSettlement.fromId).toBe(from.id);
    expect(intoSettlement.because).toBe('thin');
    for (const s of [fromSettlement, intoSettlement]) {
      expect(s.footprint.length).toBeGreaterThan(0);
      for (const tile of s.footprint) {
        expect(tile.level).toBe(rt.bodyWorld.tile(tile.x, tile.y).level);
      }
    }

    // The reload keeps both grounds, the same people on both, and the digest.
    const digest = stateDigest(rt.row, rt.sim, 0);
    const restored = createRuntime(prepareSave(rt));
    expect(openCamps(restored.sim.camps)).toHaveLength(2);
    expect(restored.sim.peoples).toEqual(rt.sim.peoples);
    expect(restored.sim.settlements).toEqual(rt.sim.settlements);
    expect(stateDigest(restored.row, restored.sim, 0)).toBe(digest);
    for (const body of restored.sim.bodies.filter((b) => !b.cause)) {
      const before = rt.sim.bodies.find((b) => b.id === body.id)!;
      expect(body.campId).toBe(before.campId);
      expect(body.homeX).toBe(before.homeX);
      expect(body.homeY).toBe(before.homeY);
    }
  });

  it('sends nobody from a worn ground when no grown holder would stay (session 173)', () => {
    const rt = createRuntime(row(1234));
    stepDay(rt, 0);
    const camp = currentCamp(rt.sim.camps, rt.sim.bodies)!;
    const tick = rt.sim.lastBodyTick;
    const holders = rt.sim.bodies.filter((b) => !b.cause && b.campId === camp.id);
    const grown = holders.filter((b) => ageYearsAt(b, tick) >= BODY.ADULT_AGE_YEARS);
    expect(grown.length).toBeGreaterThanOrEqual(CAMP.SPLIT_MIN_HOLDERS);
    // The band at t=0 has no recorded mother of a small child: every grown
    // holder is a free hand and only the band's own small children, none of
    // them in a grown holder's care, would keep the worn ground open.
    expect(grown.some((b) => holders.some((o) => o.motherId === b.id))).toBe(false);
    expect(holders.filter((b) => ageYearsAt(b, tick) < BODY.ADULT_AGE_YEARS)
      .every((b) => b.motherId === null)).toBe(true);

    for (const body of rt.sim.bodies) {
      if (body.cause) continue;
      body.storeKcal = 0;
      body.handKcal = 0;
      body.handFor = null;
      body.shareOf = null;
      body.action = 'idle';
      body.engaged = false;
      body.actionUntil = tick;
      body.energyKcal = 2_000;
    }
    wear(rt, camp.x, camp.y, tick);
    camp.strainedSince = null;
    camp.calmSince = null;
    camp.thinSince = tick - CAMP.THIN_PATIENCE_MINUTES - 1;
    camp.sentAt = null;
    camp.regardedAt = -10_000;
    const before = { camps: rt.sim.camps.length, settlements: rt.sim.settlements.length };

    let setOut = 0;
    for (let day = 1; day <= 3; day += 1) {
      // Keep the ground worn (not spent) through the window.
      wear(rt, camp.x, camp.y, rt.sim.lastBodyTick);
      for (const event of stepDay(rt, day)) {
        const d = event.data as { phase?: string; because?: string };
        if (event.kind === 'camp' && d.phase === 'set-out' && d.because === 'thin') setOut += 1;
      }
    }
    expect(setOut).toBe(0);
    expect(rt.sim.camps).toHaveLength(before.camps);
    expect(rt.sim.settlements).toHaveLength(before.settlements);
    expect(camp.until).toBeNull();
    expect(rt.sim.bodies.filter((b) => !b.cause).every((b) => b.campId === camp.id)).toBe(true);
  });
});
