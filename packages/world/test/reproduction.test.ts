import { describe, expect, it } from 'vitest';
import {
  BODY, BodyWorld, CAMP, WORLD, ageYearsAt, amenorrhoeaOver, bodyView, campOf, comersTo, cycleDay, energyFraction,
  fatCapacity, fertileNow, findSpawn, foundedCamp, foundCamp, heightForAge, heldGround, holdersOf, inFertileWindow,
  massForHeight, metabolize, milkYield, nextPlace, noteStrain, nursedSince, normalizeBody, openCamps, rehome,
  reserveFraction, spawnBand, stepBodies, waterFraction, type Body, type BodyEvent, type Camp,
} from '../src/index';

/**
 * Reproduction is the closed core of a mammal, not a script about families: a
 * body grows with the clock, a fertile woman in her window conceives while a
 * fertile man is within reach of her, a pregnancy runs for its gestation and
 * ends in a body, and a child too young to feed itself draws its food from its
 * mother. These tests are the mechanical form of those sentences.
 */

const DAY = WORLD.MINUTES_PER_DAY;

function band(seed: number): { bodies: Body[]; world: BodyWorld } {
  const spawn = findSpawn(seed);
  const world = new BodyWorld(seed);
  return { bodies: spawnBand(seed, spawn, 0, world), world };
}

/**
 * Advance a band for `minutes` in the slices the tick uses; return the events.
 *
 * Hour-long chunks: `stepBodies` cuts every chunk into the two-minute slices
 * the tick lives in, so the chunk is only how often the harness looks. A
 * three-minute chunk cut every call into a two-minute and a one-minute slice
 * (session 174), which was a harness of its own and doubled the calls.
 */
function advance(world: BodyWorld, bodies: Body[], from: number, minutes: number): string[] {
  const events: string[] = [];
  let t = from;
  const end = from + minutes;
  while (t < end) {
    const dt = Math.min(CAMP.REGARD_MINUTES, end - t);
    t += dt;
    for (const e of stepBodies(world, bodies, t, dt)) events.push(`${e.kind}:${e.bodyId}`);
  }
  return events;
}

/**
 * A band on a place: its birth ground opened as a camp and every body handed it
 * (`foundedCamp` + `rehome`), which is what the world does when it opens.
 */
function placed(seed: number): { bodies: Body[]; world: BodyWorld; camps: Camp[] } {
  const spawn = findSpawn(seed);
  const world = new BodyWorld(seed);
  const bodies = spawnBand(seed, spawn, 0, world);
  const camps = [foundedCamp(spawn.x, spawn.y, 0)];
  rehome(bodies, camps[0]!);
  return { bodies, world, camps };
}

/**
 * The place, kept the way the world keeps it (`regardCamp` / `takePlace` in
 * the server, over the rules of `camp.ts`).
 *
 * The ground is not a backdrop. Eighteen mouths eat the ground of their birth
 * down in days, and under the ten-minute day a body walks 0.140625 tiles a
 * simulated minute and is leashed to ~20 tiles around its home
 * (`BODY.HOME_RADIUS_TILES`), so a band whose home never moves cannot reach
 * fresh ground. Measured on 2cca731 (session 174): seed 1234 with a fixed home
 * at the spawn — the body layer alone, no place record — had nobody die and
 * nobody conceive in 400 days, while the same seed and the same body layer in
 * the server of the demography run 50600934670 moved its camp on day 2 to a
 * better ground 26 tiles off and held it there. So the probe that asks whether
 * a band renews itself steps a band that has a place: the hour's look at the
 * ground and on the bodies (`noteStrain`), the failed ground's patience, one
 * look for a fresh place (`nextPlace`), the best-fed grown holder sent with a
 * `settle` errand, and the ground handed to the comers when the walker arrives
 * (`comersTo`, `foundCamp`/`foundedCamp`, `rehome`).
 */
function keepPlace(world: BodyWorld, bodies: Body[], camps: Camp[], tick: number, raw: BodyEvent[]): void {
  for (const event of raw) {
    if (event.kind !== 'camp') continue;
    const mover = bodies.find((b) => b.id === event.bodyId) ?? null;
    const from = campOf(camps, mover?.campId ?? null);
    const x = Math.round(Number(event.data.x));
    const y = Math.round(Number(event.data.y));
    if (!from) continue;
    if (Math.round(from.x) === x && Math.round(from.y) === y) continue;
    if (camps.some((c) => c.until === null && Math.round(c.x) === x && Math.round(c.y) === y)) continue;
    const errand = event.data.because === 'camp:thin' ? 'thin' : 'ground';
    const came = mover
      ? comersTo(world, from, mover, bodies, tick, errand)
      : { goers: bodies.filter((b) => !b.cause), split: false, spent: false, because: 'whole' as const };
    if (came.goers.length === 0) continue;
    const camp = came.split ? foundedCamp(x, y, tick) : foundCamp(camps, from, x, y, tick);
    if (came.split) camps.push(camp);
    rehome(came.goers, camp);
    for (const body of came.goers) if (body.intent?.action === 'settle') body.intent = null;
  }
  for (const camp of openCamps(camps)) {
    if (tick - camp.regardedAt < CAMP.REGARD_MINUTES) continue;
    camp.regardedAt = tick;
    const strain = noteStrain(world, camp, bodies, tick);
    if (!strain.holders) {
      camp.until = tick;
      continue;
    }
    if (!strain.failing) continue;
    const patience = strain.hungry >= CAMP.HUNGRY_SHARE ? CAMP.PATIENCE_MINUTES : CAMP.SPENT_PATIENCE_MINUTES;
    if (tick - (camp.strainedSince ?? tick) < patience) continue;
    if (camp.sentAt !== null && tick - camp.sentAt < CAMP.RECONSIDER_MINUTES) continue;
    camp.sentAt = tick;
    const site = nextPlace(world, camp);
    if (!site) continue;
    let mover: Body | null = null;
    for (const body of holdersOf(camp, bodies)) {
      if (ageYearsAt(body, tick) < BODY.ADULT_AGE_YEARS) continue;
      if (!mover || energyFraction(body) > energyFraction(mover)) mover = body;
    }
    if (!mover) continue;
    mover.intent = {
      action: 'settle', x: site.x, y: site.y, minutes: CAMP.FOUNDING_LIMIT_MINUTES,
      because: 'camp:ground', issuedAt: tick, until: tick + CAMP.FOUNDING_LIMIT_MINUTES,
    };
  }
}

/** Advance a band on its place for `minutes`; return the events. One look an
 *  hour, the cadence the place itself is regarded at (`CAMP.REGARD_MINUTES`):
 *  `stepBodies` cuts the hour into the tick's two-minute slices. */
function advanceOnPlace(world: BodyWorld, bodies: Body[], camps: Camp[], from: number, minutes: number): string[] {
  const events: string[] = [];
  let t = from;
  const end = from + minutes;
  while (t < end) {
    const dt = Math.min(CAMP.REGARD_MINUTES, end - t);
    t += dt;
    const raw = stepBodies(world, bodies, t, dt);
    for (const e of raw) events.push(`${e.kind}:${e.bodyId}`);
    keepPlace(world, bodies, camps, t, raw);
  }
  return events;
}

describe('a body grows with the clock', () => {
  it('recomputes stature and mass from the age of the body, every step', () => {
    const { bodies, world } = band(7);
    const adult = bodies.find((b) => ageYearsAt(b, 0) > 25)!;
    // A one-year-old, made here so the measurement spans a short time.
    const child: Body = { ...bodies.find((b) => ageYearsAt(b, 0) < 6)!, bornAt: -WORLD.MINUTES_PER_YEAR, action: 'idle' };
    // The first step takes the clock to minute 3 — a slice ending at zero is no
    // time at all, and `stepBodies` cuts a slice of three into the pieces the
    // body lives. The stature is read at that minute, from the body's own age.
    stepBodies(world, [child], 3, 3);
    const height0 = child.heightM;
    const mass0 = child.massKg;
    const aged = ageYearsAt(child, 3);
    expect(height0).toBeCloseTo(heightForAge(child.sex, aged, child.adultHeightM), 9);
    expect(mass0).toBeCloseTo(massForHeight(height0, child.adultHeightM, child.adultMassKg, child.build), 9);

    // Twenty days of living: a child of one year grows, and its mass follows.
    advance(world, [child], 3, 20 * DAY);
    expect(child.heightM).toBeGreaterThan(height0 + 0.001);
    expect(child.massKg).toBeGreaterThan(mass0);
    expect(child.heightM).toBeLessThan(child.adultHeightM);

    // An adult has reached her stature and does not grow: age is not a script.
    const adult0 = adult.heightM;
    stepBodies(world, [adult], 3, 3);
    expect(adult.heightM).toBeCloseTo(adult0, 9);
  }, 120_000);

  it('keeps the frame a body was born with, so its first step changes no mass', () => {
    const { bodies, world } = band(1234);
    // Bodies old enough that the clock has stopped making them taller: whatever
    // moves their mass in one tick can only be the frame being dropped.
    const grown = bodies.filter((b) => ageYearsAt(b, 0) > BODY.ADULT_AGE_YEARS + 8);
    expect(grown.length).toBeGreaterThan(3);
    const mass = new Map(grown.map((b) => [b.id, b.massKg]));
    const stature = new Map(grown.map((b) => [b.id, b.heightM]));
    advance(world, grown, 0, 3);
    for (const b of grown) {
      if (b.cause) continue;
      expect(b.heightM).toBeCloseTo(stature.get(b.id)!, 9);
      expect(b.massKg, `${b.id} changed mass on its first step`).toBeCloseTo(mass.get(b.id)!, 6);
      // ...and the mass it reports is still its own frame applied to its stature.
      expect(b.massKg).toBeCloseTo(massForHeight(b.heightM, b.adultHeightM, b.adultMassKg, b.build), 9);
    }
  }, 120_000);

  it('keeps a band a population of bodies, not eighteen adults', () => {
    const { bodies } = band(11);
    const ages = bodies.map((b) => ageYearsAt(b, 0));
    expect(Math.min(...ages)).toBeLessThan(BODY.ADULT_AGE_YEARS);
    expect(Math.max(...ages)).toBeGreaterThan(BODY.ADULT_AGE_YEARS);
    for (const b of bodies) {
      expect(b.heightM).toBeCloseTo(heightForAge(b.sex, ageYearsAt(b, 0), b.adultHeightM), 6);
    }
  });
});

describe('a woman has a cycle, and a fertile window in it', () => {
  it('counts the cycle from the body itself, and the window is a few days', () => {
    const { bodies } = band(3);
    const woman = bodies.find((b) => b.sex === 'female' && ageYearsAt(b, 0) > 20 && ageYearsAt(b, 0) < 40)!;
    const shift = (BODY.OVULATION_DAY - cycleDay(woman, 0) + BODY.CYCLE_DAYS) % BODY.CYCLE_DAYS;
    const ovulationTick = shift * DAY;
    expect(cycleDay(woman, ovulationTick)).toBeCloseTo(BODY.OVULATION_DAY, 6);
    expect(inFertileWindow(woman, ovulationTick)).toBe(true);
    expect(inFertileWindow(woman, ovulationTick + 5 * DAY)).toBe(false);
    // Two women are not in step: the cycle belongs to the body, not to a calendar.
    const other = bodies.find((b) => b !== woman && b.sex === 'female')!;
    expect(Math.abs(cycleDay(woman, 0) - cycleDay(other, 0))).toBeGreaterThan(0.01);
  });

  it('does not conceive out of the window, in a bad state, or in the days after a birth', () => {
    const { bodies } = band(5);
    const woman = bodies.find((b) => b.sex === 'female' && ageYearsAt(b, 0) > 20 && ageYearsAt(b, 0) < 40)!;
    const shift = (BODY.OVULATION_DAY + 10 - cycleDay(woman, 0) + BODY.CYCLE_DAYS) % BODY.CYCLE_DAYS;
    expect(inFertileWindow(woman, shift * DAY)).toBe(false);
    expect(fertileNow({ ...woman, health: 0.2 }, 0)).toBe(false);
    // A birth this very minute: the amenorrhoea has not begun to lift.
    expect(fertileNow({ ...woman, nursingUntil: BODY.WEAN_DAYS * DAY }, 0)).toBe(false);
    expect(fertileNow({ ...woman, pregnant: { fatherId: null, conceivedAt: 0, dueAt: 9 } }, 0)).toBe(false);
    expect(fertileNow(woman, 0)).toBe(true);
  });
});

describe("a nursing body's cycle returns from her own store, not from a date", () => {
  /**
   * Lactational amenorrhoea is the body's spacing, and it is the body that ends
   * it: the days of nursing and the mother's own fat reserve must both allow it,
   * and the weaning is only the ceiling. What proves it is the same body on the
   * same day twice — once with a recovered store, once thin — and two different
   * answers. A rule that read a calendar could not tell the two apart.
   */
  const born = 30 * DAY;
  const nursingBody = (seed: number): Body => {
    const { bodies } = band(seed);
    const woman = bodies.find((b) => b.sex === 'female' && ageYearsAt(b, 0) > 20 && ageYearsAt(b, 0) < 40)!;
    return {
      ...woman,
      pregnant: null,
      health: 1,
      nursingUntil: born + BODY.WEAN_DAYS * DAY,
      fatKcal: fatCapacity(woman),
    };
  };

  it('lifts the amenorrhoea when the days and the reserve agree, before the weaning', () => {
    const recovered = nursingBody(5);
    // The record dates the birth by the weaning date it holds, and nothing else.
    expect(nursedSince(recovered)).toBe(born);
    // Before the floor of days, no body has ovulated again, however well fed.
    expect(amenorrhoeaOver(recovered, born + (BODY.AMENORRHOEA_MIN_DAYS - 1) * DAY)).toBe(false);
    expect(amenorrhoeaOver(recovered, born + (BODY.AMENORRHOEA_MIN_DAYS + 1) * DAY)).toBe(true);
    // And she can conceive again while the first child still nurses: the
    // interval is her body's, not the weaning's.
    expect(fertileNow(recovered, born + (BODY.AMENORRHOEA_MIN_DAYS + 1) * DAY)).toBe(true);
  });

  it('keeps a thin body amenorrhoeic until the weaning, whatever the day', () => {
    const recovered = nursingBody(5);
    const thin: Body = { ...recovered, fatKcal: fatCapacity(recovered) * (BODY.AMENORRHOEA_RESERVE - 0.1) };
    // Above the conception floor and still short of the recovery threshold: she
    // could conceive if she were not nursing, and nursing she cannot.
    expect(reserveFraction(thin)).toBeGreaterThan(BODY.CONCEPTION_MIN_RESERVE);
    expect(reserveFraction(thin)).toBeLessThan(BODY.AMENORRHOEA_RESERVE);
    expect(amenorrhoeaOver(thin, born + 600 * DAY)).toBe(false);
    expect(fertileNow(thin, born + 600 * DAY)).toBe(false);
    // The weaning is the ceiling: with no child at the breast the question ends.
    expect(amenorrhoeaOver(thin, born + BODY.WEAN_DAYS * DAY)).toBe(true);
  });

  it('reads the same body the same way on every step, and a body that never nursed is free', () => {
    const recovered = nursingBody(7);
    const tick = born + 500 * DAY;
    expect(amenorrhoeaOver(recovered, tick)).toBe(amenorrhoeaOver({ ...recovered }, tick));
    const never: Body = { ...recovered, nursingUntil: null };
    expect(nursedSince(never)).toBeNull();
    expect(amenorrhoeaOver(never, 0)).toBe(true);
    expect(fertileNow(never, 0)).toBe(true);
  });
});

describe('a birth is a body with a mother and a past', () => {
  it('delivers a child when the pregnancy is due, and only then', () => {
    const { bodies, world } = band(9);
    const mother = bodies.find((b) => b.sex === 'female' && ageYearsAt(b, 0) > 18 && ageYearsAt(b, 0) < 40)!;
    const father = bodies.find((b) => b.sex === 'male' && ageYearsAt(b, 0) > 18 && ageYearsAt(b, 0) < 50)!;
    const due = BODY.GESTATION_DAYS * DAY;
    const woman: Body = { ...mother, pregnant: { fatherId: father.id, conceivedAt: 0, dueAt: due }, action: 'idle' };

    // A step before term: she carries the child, and no body is born.
    stepBodies(world, [woman], due - 10, 3);
    expect(woman.pregnant).not.toBeNull();
    expect(bodyView(woman, due - 10).pregnancyDays).toBeCloseTo(BODY.GESTATION_DAYS - 10 / 1440, 1);

    // At term the child exists, whole, and the mother has paid for it.
    const energyBefore = woman.energyKcal + woman.fatKcal;
    const born: Body[] = [woman];
    const events = advance(world, born, due - 10, 20);
    const child = born.find((b) => b !== woman);
    expect(child).toBeDefined();
    expect(child!.motherId).toBe(woman.id);
    expect(child!.bornAt).toBeGreaterThanOrEqual(due);
    // Born on the growth law's own first point (session 140): the law at age
    // zero, not the floor constant, so the first three-minute step is not a
    // one-centimetre jump no formula asked for.
    const birthHeight = heightForAge(child!.sex, ageYearsAt(child!, child!.bornAt + 20), child!.adultHeightM);
    const birthMass = massForHeight(birthHeight, child!.adultHeightM, child!.adultMassKg, child!.build);
    expect(child!.heightM).toBeCloseTo(birthHeight, 3);
    expect(child!.massKg).toBeCloseTo(birthMass, 2);
    expect(woman.pregnant).toBeNull();
    expect(woman.nursingUntil).not.toBeNull();
    expect(woman.energyKcal + woman.fatKcal).toBeLessThan(energyBefore);
    // It inherits its parents' stature, and is a body of its own.
    const mid = (mother.adultHeightM + father.adultHeightM) / 2;
    expect(Math.abs(child!.adultHeightM - mid)).toBeLessThan(0.2);
    expect(child!.id.startsWith(mother.id)).toBe(true);
    expect(['female', 'male']).toContain(child!.sex);
    expect(events.some((e) => e.startsWith('birth:'))).toBe(true);
  }, 60_000);

  it('ends a pregnancy with its mother: a dead woman does not give birth', () => {
    const { bodies, world } = band(13);
    const mother = bodies.find((b) => b.sex === 'female')!;
    const woman: Body = { ...mother, coreC: 25, pregnant: { fatherId: null, conceivedAt: 0, dueAt: 2000 } };
    stepBodies(world, [woman], 10_000, 3);
    expect(woman.cause).not.toBeNull();
    expect(woman.pregnant).toBeNull();
  });
});

describe('a mother feeds a child that cannot feed itself', () => {
  it('passes energy and water from the mother to the newborn, and stops when she dies', () => {
    const { bodies, world } = band(17);
    const mother: Body = { ...bodies.find((b) => b.sex === 'female' && ageYearsAt(b, 0) > 20)! };
    const child: Body = {
      ...mother,
      id: `${mother.id}.child`,
      bornAt: 0,
      motherId: mother.id,
      heightM: BODY.HEIGHT_AT_BIRTH_M,
      massKg: BODY.MASS_AT_BIRTH_KG,
      energyKcal: 5,
      fatKcal: 5,
      waterL: 0.15,
      // A body's records are its own: spreading the mother's would give the
      // child her bond map by reference, and a debt measured on it would be a
      // debt of shared state.
      bonds: {},
    };
    const pair = [mother, child];

    // That she pays for the milk is proved by conservation on one step, not by
    // a store read after two days: over two days she forages, walks and sweats,
    // and the difference between two lives answers for the weather as much as
    // for the child — the old assertion turned red on a 20 % change of the
    // bearing of the ground (session 79), which is not what it is about. One
    // step, and the same woman and the same child on the same ground, the child
    // hers in one world and a stranger's in the other: nothing else can differ,
    // so what leaves her is exactly what the child's bond records.
    const keptWorld = new BodyWorld(17);
    const keptChild: Body = { ...child, motherId: null };
    const keptMother: Body = { ...mother };
    const keptPair = [keptMother, keptChild];
    const store = (b: Body) => b.energyKcal + b.fatKcal;
    const before = [store(mother), mother.waterL, store(keptMother), keptMother.waterL];
    advance(world, pair, 0, 1);
    advance(keptWorld, keptPair, 0, 1);
    const fed = child.bonds[mother.id]?.debtKcal ?? 0;
    const givenWater = mother.waterL - before[1] - (keptMother.waterL - before[3]);
    expect(fed).toBeGreaterThan(0);
    // Her loss over the step, minus the loss of the same woman whose step the
    // breast did not enter, is the milk: kcal and litres both. Not to the last
    // digit — a body that has just given a third of a kcal away metabolises a
    // hair less than one that has not — so the imbalance is asked to be a
    // thousandth of what she gave, which is still a statement about the milk
    // and not about the day.
    const imbalance = store(mother) - before[0] - (store(keptMother) - before[2]) + fed;
    expect(Math.abs(imbalance)).toBeLessThan(fed / 1000);
    expect(givenWater).toBeLessThan(0);
    expect(child.waterL).toBeGreaterThan(0.15);
    // Spreading the mother gave her the child's own record by reference; the
    // child's store must move without the mother's map moving with it.
    expect(child.energyKcal).toBeGreaterThan(5);

    advance(world, pair, 2, 2 * DAY);
    // The newborn has been fed for two days, and she has kept giving.
    expect(child.bonds[mother.id]?.debtKcal ?? 0).toBeGreaterThan(fed);

    // A dead mother nurses nobody. What proves it is the two records of the
    // transfer, not the child's energy: a child is a body of its own and may
    // still gather what grows under its feet (that is eating, not being fed),
    // so `child.energyKcal` can rise for a reason that has nothing to do with
    // the mother. Her own store must stop moving — the first half asserts it
    // falls while she nurses — and no milk may be credited to the child's debt.
    // Session 41: the old assertion (`energyKcal` must fall) was true for the
    // wrong reason — the child's forage walk never reached the food — and it
    // failed once the walk stopped where its feet could work.
    mother.cause = 'age';
    const motherStore = mother.energyKcal + mother.fatKcal;
    const debt = child.bonds[mother.id]?.debtKcal ?? 0;
    // The debt exists, so a frozen one is a fact and not an empty record.
    expect(debt).toBeGreaterThan(0);
    advance(world, pair, 3 * DAY, 30);
    expect(mother.energyKcal + mother.fatKcal).toBeCloseTo(motherStore, 9);
    expect(child.bonds[mother.id]?.debtKcal ?? 0).toBeLessThanOrEqual(debt);
  }, 120_000);
});

describe('a pregnancy and a lactation overlap at a price', () => {
  const born = 30 * DAY;

  function nursingMother(seed: number): Body {
    const { bodies } = band(seed);
    const woman = bodies.find((b) => b.sex === 'female' && ageYearsAt(b, 0) > 20 && ageYearsAt(b, 0) < 40)!;
    return {
      ...woman,
      pregnant: null,
      health: 1,
      nursingUntil: born + BODY.WEAN_DAYS * DAY,
      fatKcal: fatCapacity(woman),
    };
  }

  it('gives a full share to a body that carries nothing, and a falling share to one that carries a child', () => {
    const woman = nursingMother(5);
    // A body that carries nothing is at a full yield; the same body on the step
    // after she gives birth (pregnancy cleared) is back to it.
    expect(milkYield(woman, born)).toBe(1);
    const carrying: Body = {
      ...woman,
      pregnant: { fatherId: null, conceivedAt: born, dueAt: born + BODY.GESTATION_DAYS * DAY },
    };
    // At conception the older child still draws everything: the cost is the
    // pregnancy's progress, not the fact of it.
    expect(milkYield(carrying, born)).toBeCloseTo(1, 9);
    const half = milkYield(carrying, born + (BODY.GESTATION_DAYS / 2) * DAY);
    expect(half).toBeGreaterThan(BODY.LACTATION_PREGNANCY_FLOOR);
    expect(half).toBeLessThan(1);
    // By term what she gives is only the documented floor, and never less: the
    // child she carries takes the rest.
    expect(milkYield(carrying, born + BODY.GESTATION_DAYS * DAY)).toBeCloseTo(BODY.LACTATION_PREGNANCY_FLOOR, 9);
    expect(milkYield(carrying, born + 10 * BODY.GESTATION_DAYS * DAY)).toBeCloseTo(BODY.LACTATION_PREGNANCY_FLOOR, 9);
    // The yield only falls through a pregnancy: later is never more milk.
    expect(milkYield(carrying, born + 100 * DAY)).toBeLessThanOrEqual(milkYield(carrying, born + 50 * DAY));
    expect(milkYield(carrying, born + 250 * DAY)).toBeLessThan(milkYield(carrying, born + 50 * DAY));
  });

  it('prices the overlap on the older child: less milk reaches it from a pregnant mother', () => {
    /**
     * The same woman and the same child on the same ground, three times: once
     * carrying nothing, once half through a pregnancy, once at term. What the
     * child's bond records is the matter that actually moved from the mother, so
     * the comparison is one step of the same life with one thing changed — her
     * own pregnancy. A rule that read a date instead of her body could not tell
     * the three apart.
     */
    const stepOnce = (pregnant: Body['pregnant']): number => {
      const { bodies } = band(17);
      const woman = bodies.find((b) => b.sex === 'female' && ageYearsAt(b, 0) > 20)!;
      const mother: Body = {
        ...woman,
        action: 'idle',
        pregnant,
        nursingUntil: born + BODY.WEAN_DAYS * DAY,
        coreC: BODY.TARGET_CORE_C,
      };
      const child: Body = {
        ...woman,
        id: `${woman.id}.child`,
        bornAt: 0,
        motherId: woman.id,
        heightM: BODY.HEIGHT_AT_BIRTH_M,
        massKg: BODY.MASS_AT_BIRTH_KG,
        energyKcal: 40,
        fatKcal: 20,
        waterL: 0.15,
        // The child's own records are its own, not the mother's by reference.
        bonds: {},
        aware: [],
        pregnant: null,
        carriedBy: null,
        action: 'idle',
        coreC: BODY.TARGET_CORE_C,
        x: mother.x,
        y: mother.y,
      };
      const world = new BodyWorld(17);
      const pair = [mother, child];
      stepBodies(world, pair, 3, 3);
      return child.bonds[mother.id]?.debtKcal ?? 0;
    };
    const plain = stepOnce(null);
    const mid = stepOnce({ fatherId: null, conceivedAt: 3 - (BODY.GESTATION_DAYS / 2) * DAY, dueAt: 3 + (BODY.GESTATION_DAYS / 2) * DAY });
    const term = stepOnce({ fatherId: null, conceivedAt: 3 - (BODY.GESTATION_DAYS - 1) * DAY, dueAt: 3 + DAY });
    // All three fed the child, and the food only shrank as the pregnancy ran.
    expect(plain).toBeGreaterThan(0);
    expect(mid).toBeGreaterThan(0);
    expect(term).toBeGreaterThan(0);
    expect(mid).toBeLessThan(plain);
    expect(term).toBeLessThan(mid);
    // Near term she gives roughly the documented floor of a full day's milk.
    expect(term).toBeLessThan(plain * (BODY.LACTATION_PREGNANCY_FLOOR + 0.1));
  }, 120_000);
});

describe('the band renews itself, deterministically', () => {
  it('conceives, carries and gives birth over a long stretch of days', () => {
    const { bodies, world, camps } = placed(1234);
    const start = bodies.length;
    const events = advanceOnPlace(world, bodies, camps, 0, 400 * DAY);
    const births = events.filter((e) => e.startsWith('birth:'));
    const living = bodies.filter((b) => !b.cause);
    const mean = (pick: (b: Body) => number): number => (living.length
      ? living.reduce((sum, b) => sum + pick(b), 0) / living.length : Number.NaN);
    const census = (): string => JSON.stringify({
      camps: camps.map((c) => ({ x: c.x, y: c.y, until: c.until })),
      births: births.length,
      dead: bodies.filter((b) => b.cause).map((b) => b.cause),
      women: living.filter((b) => b.sex === 'female' && ageYearsAt(b, 400 * DAY) < 46 && ageYearsAt(b, 400 * DAY) > 12).length,
      pregnant: living.filter((b) => b.pregnant).length,
      meanReserve: Math.round(mean(reserveFraction) * 100) / 100,
      meanEnergy: Math.round(mean(energyFraction) * 100) / 100,
      meanWater: Math.round(mean(waterFraction) * 100) / 100,
      picked: camps.filter((c) => c.until === null).map((c) => Math.round(heldGround(world, c.x, c.y).picked * 100) / 100),
    });
    expect(births.length, census()).toBeGreaterThan(0);
    expect(bodies.length).toBeGreaterThan(start);
    // Every child has a mother in the world, and was born inside the run.
    for (const child of bodies.slice(start)) {
      expect(bodies.some((b) => b.id === child.motherId)).toBe(true);
      expect(child.bornAt).toBeGreaterThanOrEqual(0);
      expect(ageYearsAt(child, 400 * DAY)).toBeLessThan(2);
    }
    // And the band renews itself: a child born in this run is still alive at its
    // end. A newborn left to the open air died of exposure inside a day, which
    // made every birth of the world a body counted and then lost.
    expect(bodies.some((b) => !b.cause && bodies.slice(start).includes(b))).toBe(true);
  }, 600_000);

  /**
   * The *when*, which is the question an operator watching the world asks: a
   * band conceives in the first weeks and then carries for the gestation the
   * body documents, and nothing is born before that term. The measurement this
   * holds was taken on four seeds: the first pregnancy falls between day 1 and
   * day 22, and every first child arrives at conception + `GESTATION_DAYS`. The
   * window below is wide on purpose — it is the mechanism that is tested, not a
   * rate — but it fails if a band goes sterile, which is the failure that
   * matters: a world of people who never conceive, or who deliver at once.
   */
  it('conceives within the first weeks, and a child comes at the end of the term', () => {
    const { bodies, world, camps } = placed(20260101);
    const conceptionDue = 60 * DAY;
    let tick = 0;
    let conceived: { id: string; at: number } | null = null;
    let born: number | null = null;
    const end = conceptionDue + BODY.GESTATION_DAYS * DAY + 2 * DAY;
    while (tick < end && born == null) {
      // Ten-minute slices, on purpose: reproduction reads the clock, not the
      // slice, and `stepBodies` cuts anything longer than `BODY.MAX_STEP_MINUTES`
      // into slices of its own before the bodies are stepped. So this is the
      // same world the tick lives, only driven by a coarser caller — before the
      // cut (session 123) a band stepped ten minutes at a time conceived at day
      // 110 on this seed and at day 21–25 at the slices the tick uses, which was
      // a property of the harness and not of the people.
      const dt = 10;
      tick += dt;
      const raw = stepBodies(world, bodies, tick, dt);
      keepPlace(world, bodies, camps, tick, raw);
      const motherId = conceived?.id ?? null;
      if (motherId == null) {
        const woman = bodies.find((b) => b.pregnant && !b.cause);
        if (woman && woman.pregnant) conceived = { id: woman.id, at: woman.pregnant.conceivedAt };
        continue;
      }
      if (bodies.some((b) => b.motherId === motherId && b.bornAt > 0)) born = tick;
    }
    const mother = conceived ? bodies.find((b) => b.id === conceived!.id) : undefined;
    const why = JSON.stringify({
      tick,
      mother: mother ? {
        cause: mother.cause, health: mother.health, reserve: reserveFraction(mother),
        water: waterFraction(mother), energy: energyFraction(mother), pregnant: mother.pregnant,
        bornAt: mother.bornAt, nursingUntil: mother.nursingUntil, sex: mother.sex,
      } : null,
      camps: camps.map((c) => ({ x: c.x, y: c.y, until: c.until })),
      alive: bodies.filter((b) => !b.cause).length,
      dead: bodies.filter((b) => b.cause).map((b) => b.cause),
    });
    expect(conceived, 'a band of people that never conceives is a sterile world').not.toBeNull();
    expect(conceived!.at).toBeLessThanOrEqual(conceptionDue);
    expect(born, `a child was never delivered\n${why}`).not.toBeNull();
    const carried = born! - conceived!.at;
    expect(carried).toBeGreaterThanOrEqual(BODY.GESTATION_DAYS * DAY);
    expect(carried).toBeLessThanOrEqual(BODY.GESTATION_DAYS * DAY + 10);
  }, 600_000);

  it('lives the same one hundred and twenty days twice: same births, same bodies', () => {
    const digest = (seed: number): string => {
      const { bodies, world } = band(seed);
      advance(world, bodies, 0, 120 * DAY);
      return bodies.map((b) => `${b.id}|${b.bornAt.toFixed(3)}|${b.heightM.toFixed(4)}|${b.action}`).join(';');
    };
    expect(digest(4242)).toBe(digest(4242));
  }, 600_000);
});

describe('a body that cannot walk is carried', () => {
  it('stands where its mother stands, whatever the mother does', () => {
    const { bodies, world } = band(31);
    const mother = bodies.find((b) => b.sex === 'female' && ageYearsAt(b, 0) > 20)!;
    const child: Body = {
      ...mother,
      id: `${mother.id}.carried`,
      bornAt: -30 * DAY,
      motherId: mother.id,
      carriedBy: mother.id,
      massKg: BODY.MASS_AT_BIRTH_KG,
      heightM: BODY.HEIGHT_AT_BIRTH_M,
      pregnant: null,
      nursingUntil: null,
    };
    bodies.push(child);
    const start = { x: mother.x, y: mother.y };
    advance(world, bodies, 0, 240);
    // The mother went somewhere — this is not a test of standing still.
    expect(Math.hypot(mother.x - start.x, mother.y - start.y)).toBeGreaterThan(0.5);
    expect(Math.hypot(child.x - mother.x, child.y - mother.y)).toBeLessThan(1);
    expect(child.carriedBy).toBe(mother.id);
  }, 120_000);

  it('is out of the wind and the sky, so it does not cool like a naked body in the open', () => {
    const { bodies, world } = band(31);
    const mother = bodies.find((b) => b.sex === 'female')!;
    const carried: Body = { ...mother, massKg: BODY.MASS_AT_BIRTH_KG, heightM: BODY.HEIGHT_AT_BIRTH_M, carriedBy: mother.id, coreC: BODY.TARGET_CORE_C };
    const alone: Body = { ...carried, carriedBy: null };
    const cold = { airC: 3, windSpeed: 3, wetness: 0.4, daylight: 0, sunAltitude: -5, shade: 0, shelter: 0, wading: false, waterDepth: 0 };
    for (let i = 0; i < 120; i++) {
      metabolize(carried, cold, 1);
      metabolize(alone, cold, 1);
    }
    expect(carried.coreC).toBeGreaterThan(alone.coreC + 0.5);
  }, 60_000);

  it('lets go of a body that can walk, and of one whose mother is gone', () => {
    const { bodies, world } = band(31);
    const mother = bodies.find((b) => b.sex === 'female')!;
    const grown: Body = { ...mother, id: `${mother.id}.grown`, bornAt: -2 * 365 * DAY, motherId: mother.id, carriedBy: mother.id };
    const orphan: Body = { ...mother, id: `${mother.id}.orphan`, bornAt: -10 * DAY, motherId: 'nobody', carriedBy: 'nobody' };
    bodies.push(grown, orphan);
    advance(world, bodies, 0, 30);
    expect(grown.carriedBy).toBeNull();
    expect(orphan.carriedBy).toBeNull();
    // A carried body that has gone on its own ground decides for itself again.
    expect(grown.action === 'idle' || grown.action === 'wander' || grown.action === 'drink' || grown.action === 'forage' || grown.action === 'sleep' || grown.action === 'shelter').toBe(true);
  }, 60_000);
});

describe('a snapshot carries reproduction, and an old snapshot is migrated', () => {
  it('round-trips a pregnancy through JSON', () => {
    const { bodies } = band(21);
    const woman: Body = { ...bodies.find((b) => b.sex === 'female')!, pregnant: { fatherId: 'x', conceivedAt: 100, dueAt: 400_000 } };
    const back = JSON.parse(JSON.stringify(woman)) as Body;
    expect(back.pregnant).toEqual(woman.pregnant);
    normalizeBody(back, 200);
    expect(bodyView(back, 200).pregnancyDays).toBeGreaterThan(0);
  });

  it('derives the stature a body saved before growth was state must have had', () => {
    const { bodies } = band(23);
    const adult = bodies.find((b) => ageYearsAt(b, 0) > 30)!;
    const legacy = JSON.parse(JSON.stringify(adult)) as Partial<Body>;
    delete legacy.adultHeightM;
    delete legacy.adultMassKg;
    delete legacy.pregnant;
    delete legacy.motherId;
    delete legacy.nursingUntil;
    const fixed = normalizeBody(legacy as Body, 0);
    expect(fixed.adultHeightM).toBeCloseTo(adult.heightM, 2);
    expect(fixed.adultMassKg).toBeGreaterThan(30);
    expect(fixed.pregnant).toBeNull();
    expect(fixed.motherId).toBeNull();
    expect(fixed.carriedBy).toBeNull();

    // A child saved the same way keeps a stature an adult could have.
    const child = bodies.find((b) => ageYearsAt(b, 0) < 8)!;
    const legacyChild = JSON.parse(JSON.stringify(child)) as Partial<Body>;
    delete legacyChild.adultHeightM;
    delete legacyChild.adultMassKg;
    const fixedChild = normalizeBody(legacyChild as Body, 0);
    expect(fixedChild.adultHeightM).toBeGreaterThan(child.heightM - 0.01);
    expect(fixedChild.adultHeightM).toBeLessThan(2.06);
  });
});

describe('nothing about reproduction is cultural', () => {
  it('has no word for marriage, family, tribe or partner in the body module', async () => {
    const { readFileSync } = await import('node:fs');
    const source = readFileSync(new URL('../src/body.ts', import.meta.url), 'utf8').toLowerCase();
    for (const word of ['marriage', 'married', 'husband', 'wife', 'family', 'tribe', 'clan', 'partner', 'ritual']) {
      expect(source).not.toContain(word);
    }
  });
});
