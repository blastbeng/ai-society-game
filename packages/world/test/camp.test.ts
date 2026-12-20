import { describe, expect, it } from 'vitest';
import {
  BODY, CAMP, WORLD, BodyWorld, ageYearsAt, campId, campOf, comersTo, currentCamp, daylightFactor, decide,
  energyFraction, findSpawn, foundedCamp, foundCamp, freeHands, glycogenCapacity, heldGround, holdersOf,
  latitudeAt, localMinutesAt, nextPlace, noteStrain, openCamps, regardCamp, rehome, spawnBand, stepBodies,
  sunEphemeris, waterCapacity, type Body, type PlaceEvent, type PlaceState,
} from '../src/index';

/**
 * The camp: the place a band holds, and the one mechanism that lets the band
 * leave it (S6).
 *
 * What these tests pin:
 *
 * 1. a place is a record with a lifetime, founded from the ground — not from a
 *    name written in the code;
 * 2. its ground is read off the same field the bodies forage from, so a spent
 *    ground reads as spent;
 * 3. a band whose holders are hungry strains it, and the strain has a duration;
 * 4. the next place is the nearest fed, watered ground that beats this one;
 * 5. moving the place moves every holder's anchor — the band travels as one
 *    because there is one anchor, not because a script walks them;
 * 6. a body sent to a place walks there by day, the world is told once, and an
 *    errand that cannot be completed expires.
 *
 * Session 51 measured why this was missing: with a home per *body* the band
 * dispersed, and with no place at all it could never move. Both are answered
 * here, and `home.test.ts` still pins the leash that the place now moves.
 */

const SEED = 1234;
const spawn = () => findSpawn(SEED);

/** A band on the ground it was born on, holding the place the world would found. */
function bandOnItsGround(tick = 0) {
  const world = new BodyWorld(SEED);
  const at = spawn();
  const bodies = spawnBand(SEED, at, tick, world);
  const camp = foundedCamp(at.x, at.y, tick);
  rehome(bodies, camp);
  return { world, bodies, camp, at };
}

describe('a place is a record with a lifetime', () => {
  it('is founded on the ground the band was born on, and every body holds it', () => {
    const { bodies, camp, at } = bandOnItsGround();
    expect(camp.x).toBe(Math.round(at.x));
    expect(camp.y).toBe(Math.round(at.y));
    expect(camp.until).toBeNull();
    expect(openCamps([camp]).map((c) => c.id)).toEqual([camp.id]);
    for (const body of bodies) {
      expect(body.campId).toBe(camp.id);
      expect(body.homeX).toBe(camp.x);
      expect(body.homeY).toBe(camp.y);
    }
  });

  it('has an id that is what it is: the ground and the minute it was taken', () => {
    // No counter, no wall clock: two worlds that take the same ground on the
    // same minute name the same place, and a replay can compare them.
    expect(campId(12.4, -7.6, 900)).toBe('k12:-8:900');
    expect(foundedCamp(12.4, -7.6, 900).id).toBe(campId(12, -8, 900));
    expect(foundedCamp(12.4, -7.6, 901).id).not.toBe(foundedCamp(12.4, -7.6, 900).id);
  });

  it('is closed when the place moves whole, and only then', () => {
    const { camp } = bandOnItsGround();
    const camps = [camp];
    const next = foundCamp(camps, camp, camp.x + 40, camp.y + 3, 1_000);
    expect(camps[0]!.until).toBe(1_000);
    expect(next.until).toBeNull();
    expect(openCamps(camps).map((c) => c.id)).toEqual([next.id]);
    expect(camps).toHaveLength(2);
  });
});

describe('a world can hold more than one place (session 119)', () => {
  it('keeps every place somebody still holds, and names each body its own', () => {
    const { bodies, camp } = bandOnItsGround();
    const camps = [camp];
    // A second place opened beside the first, as a split opens it: the old one
    // is not closed and stays in the record.
    const second = foundedCamp(camp.x + 60, camp.y - 40, 2_000);
    camps.push(second);
    expect(openCamps(camps)).toHaveLength(2);
    expect(camp.until).toBeNull();
    // Each body keeps the ground its own place names — a reload rehomes nobody
    // onto "the last one".
    const movers = bodies.slice(0, 3);
    rehome(movers, second);
    for (const body of bodies) {
      const home = campOf(camps, body.campId)!;
      expect(home.id).toBe(movers.includes(body) ? second.id : camp.id);
      expect(body.homeX).toBe(home.x);
    }
    expect(holdersOf(camp, bodies)).toHaveLength(bodies.length - 3);
    expect(holdersOf(second, bodies)).toHaveLength(3);
    // The place the world reports is the one with the most living people.
    expect(currentCamp(camps, bodies)?.id).toBe(camp.id);
  });

  it('reports no place when nobody holds one any more', () => {
    const { camp } = bandOnItsGround();
    camp.until = 500;
    expect(currentCamp([camp], [])).toBeNull();
    expect(campOf([camp], camp.id)?.id).toBe(camp.id);
    expect(campOf([camp], null)).toBeNull();
  });
});

describe('who takes a new ground is measured on the bodies and the ground', () => {
  it('sends the whole place when the ground is spent for everybody', () => {
    const { world, bodies, camp } = bandOnItsGround();
    for (let round = 0; round < 6; round += 1) {
      for (let dy = -CAMP.GROUND_RADIUS_TILES; dy <= CAMP.GROUND_RADIUS_TILES; dy += CAMP.SAMPLE_STEP_TILES) {
        for (let dx = -CAMP.GROUND_RADIUS_TILES; dx <= CAMP.GROUND_RADIUS_TILES; dx += CAMP.SAMPLE_STEP_TILES) {
          if (Math.hypot(dx, dy) > CAMP.GROUND_RADIUS_TILES) continue;
          world.takeFrom(camp.x + dx, camp.y + dy, 10);
        }
      }
    }
    const came = comersTo(world, camp, bodies[0]!, bodies, 600);
    expect(came.spent).toBe(true);
    expect(came.split).toBe(false);
    expect(came.because).toBe('spent');
    expect(came.goers).toHaveLength(bodies.length);
  });

  it('sends only the mouths the ground is failing, and the children of those who go', () => {
    const { world, bodies, camp } = bandOnItsGround();
    // Every adult fed, a set of them hungry: the ground is failing those and
    // feeding the rest. A child of a goer goes with the one who carried it.
    for (const body of bodies) body.energyKcal = 2_000;
    // A grown body is one old enough to hold a place — not one without a
    // mother: the drawn band opens with children (session 140), and a child is
    // not a holder whatever its line in the roster.
    const grown = (b: (typeof bodies)[number]): boolean => ageYearsAt(b, 600) >= BODY.ADULT_AGE_YEARS;
    const adults = bodies.filter((b) => b.motherId === null && grown(b));
    const hungry = adults.slice(0, Math.max(CAMP.SPLIT_MIN_HOLDERS, 4));
    for (const body of hungry) body.energyKcal = 0;
    const child = bodies.find((b) => b.motherId === hungry[0]!.id && !b.cause);
    if (child) child.energyKcal = 2_000;

    const came = comersTo(world, camp, hungry[0]!, bodies, 600);
    expect(came.spent).toBe(false);
    expect(came.split).toBe(true);
    expect(came.because).toBe('hunger');
    for (const body of hungry) expect(came.goers).toContain(body);
    if (child) expect(came.goers).toContain(child);
    // A fed adult with no hungry mother does not walk off the ground feeding it.
    const settled = bodies.find((b) => !came.goers.includes(b) && b.motherId === null && grown(b));
    expect(settled).toBeDefined();
    expect(came.goers.length).toBeLessThan(bodies.length);
  });

  it('moves whole when too few would go to make a place', () => {
    const { world, bodies, camp } = bandOnItsGround();
    for (const body of bodies) body.energyKcal = 2_000;
    // One hungry body, and it is not enough to found anything: a handful is not
    // a band, and the place moves as it always did.
    const hungry = bodies[0]!;
    hungry.energyKcal = 0;
    const came = comersTo(world, camp, hungry, bodies, 600);
    expect(came.split).toBe(false);
    expect(came.because).toBe('small');
    expect(came.goers).toHaveLength(bodies.length);
  });

  it('is not a vote: the mover goes wherever it stands, even well fed', () => {
    const { world, bodies, camp } = bandOnItsGround();
    for (const body of bodies) body.energyKcal = 2_000;
    // A mover and hungry holders: the drawn band opens with children as well
    // (session 140), and a hungry child is a mouth carried, not a holder — the
    // group that walks off has to be made of grown bodies or it is too small to
    // found anything, which is a different sentence from "it is not a vote".
    const mover = bodies.find((b) => ageYearsAt(b, 600) >= BODY.ADULT_AGE_YEARS)!;
    const others = bodies.filter((b) => b !== mover && ageYearsAt(b, 600) >= BODY.ADULT_AGE_YEARS);
    for (const body of others.slice(0, CAMP.SPLIT_MIN_HOLDERS + 1)) body.energyKcal = 0;
    const came = comersTo(world, camp, mover, bodies, 600);
    expect(came.goers).toContain(mover);
    expect(came.split).toBe(true);
  });
});

describe('the ground a place is, is read on the ground itself', () => {
  it('reads as fresh on ground nobody has eaten, and as spent once it is stripped', () => {
    const { world, camp } = bandOnItsGround();
    const before = heldGround(world, camp.x, camp.y);
    expect(before.fed).toBeGreaterThan(0.5);
    expect(before.picked).toBeLessThan(CAMP.FRESH_PICKED);
    expect(before.samples).toBeGreaterThan(8);
    // Water is decided by the walk a body would make, not by a distance on a map:
    // the spawn is guaranteed a bank within `SPAWN_WATER_REACH_TILES`.
    expect(before.water).toBe(true);

    // Six takes of 35 % leave a tile at ~8 % of what stood on it — below what a
    // body will pick (`BODY.EDIBLE_FOOD`), which is the world's own threshold.
    for (let round = 0; round < 6; round += 1) {
      for (let dy = -CAMP.GROUND_RADIUS_TILES; dy <= CAMP.GROUND_RADIUS_TILES; dy += CAMP.SAMPLE_STEP_TILES) {
        for (let dx = -CAMP.GROUND_RADIUS_TILES; dx <= CAMP.GROUND_RADIUS_TILES; dx += CAMP.SAMPLE_STEP_TILES) {
          if (Math.hypot(dx, dy) > CAMP.GROUND_RADIUS_TILES) continue;
          world.takeFrom(camp.x + dx, camp.y + dy, 10);
        }
      }
    }
    const after = heldGround(world, camp.x, camp.y);
    expect(after.fed).toBeLessThan(before.fed);
    expect(after.picked).toBeGreaterThan(before.picked);
    expect(after.picked).toBeGreaterThanOrEqual(CAMP.SPENT_PICKED);

    // And a spent ground is what strains the place, without anybody starving.
    const strain = noteStrain(world, camp, [], 1_000);
    expect(strain.spent).toBe(true);
    expect(strain.picked).toBeGreaterThanOrEqual(CAMP.SPENT_PICKED);
  });

  it('reads the same ground a walking body senses, tile for tile, from the tile alone', () => {
    // `heldGround` samples a candidate ground through `groundHere`, which reads
    // one tile instead of the thirteen `local()` reads for canopy and shelter a
    // place never asks for (session 174). The saving is only legitimate if the
    // two answer the same: one formula, checked where picked ground, fresh
    // ground and the water's edge all stand in the same walk.
    const { world, camp } = bandOnItsGround();
    for (let round = 0; round < 3; round += 1) {
      for (let dy = -8; dy <= 8; dy += 4) {
        for (let dx = -8; dx <= 8; dx += 4) world.takeFrom(camp.x + dx, camp.y + dy, 10);
      }
    }
    for (let dy = -30; dy <= 30; dy += 3) {
      for (let dx = -30; dx <= 30; dx += 3) {
        const x = camp.x + dx;
        const y = camp.y + dy;
        const sense = world.local(x, y);
        const ground = world.groundHere(x, y);
        expect(ground.food).toBe(sense.food);
        expect(ground.walkable).toBe(sense.walkable);
        expect(ground.water).toBe(sense.water);
        expect(ground.picked).toBe(world.pickedHere(x, y));
      }
    }
  });
});

describe('a band is hungry when its people are (session 161)', () => {
  it('reads the body layer\'s own hunger line: one threshold, not two', () => {
    // Session 161: the camp read `0.3` while a body feels hungry below
    // `BODY.HUNGER_BELOW` (`0.45`). Measured over 1 095 simulated days, gateway
    // off, the camp never read a strain although people were below the body's
    // own line. A holder at 40 % of its store feels hungry to itself and must
    // be one of the mouths the ground is failing.
    expect(CAMP.HUNGRY_RESERVE).toBe(BODY.HUNGER_BELOW);
    const { world, bodies, camp } = bandOnItsGround(600);
    const grown = bodies.filter((b) => ageYearsAt(b, 600) >= BODY.ADULT_AGE_YEARS);
    const hungryCount = Math.max(CAMP.SPLIT_MIN_HOLDERS, Math.ceil(bodies.length * CAMP.HUNGRY_SHARE));
    expect(grown.length).toBeGreaterThan(hungryCount);
    for (const body of bodies) {
      body.storeKcal = 0;
      body.handKcal = 0;
      body.energyKcal = glycogenCapacity(body) * 0.9;
    }
    const under = grown.slice(0, hungryCount);
    for (const body of under) body.energyKcal = glycogenCapacity(body) * 0.4;
    for (const body of under) {
      expect(energyFraction(body)).toBeLessThan(BODY.HUNGER_BELOW);
      expect(energyFraction(body)).toBeGreaterThan(0.3);
    }
    // The body feels hungry and the place reads it as failing, with the ground
    // untouched: the old 0.3 line saw a fed band here.
    const strain = noteStrain(world, camp, bodies, 600);
    expect(strain.hungry).toBeGreaterThanOrEqual(CAMP.HUNGRY_SHARE);
    expect(strain.failing).toBe(true);
    // And the mouths the ground is failing are the ones the walk names.
    const came = comersTo(world, camp, under[0]!, bodies, 600);
    for (const body of under) expect(came.goers).toContain(body);
  });
});

describe('a strain is a duration, not an instant', () => {
  it('starts the clock when a quarter of the holders are hungry, and ends it only after a day of calm', () => {
    const { world, bodies, camp } = bandOnItsGround();
    const quiet = noteStrain(world, camp, bodies, 100);
    expect(quiet.failing).toBe(false);
    expect(camp.strainedSince).toBeNull();
    expect(camp.calmSince).toBeNull();

    const hungry = Math.max(1, Math.ceil(bodies.length * CAMP.HUNGRY_SHARE));
    for (let i = 0; i < hungry; i += 1) bodies[i]!.energyKcal = 0;
    const strained = noteStrain(world, camp, bodies, 500);
    expect(strained.failing).toBe(true);
    expect(strained.hungry).toBeGreaterThanOrEqual(CAMP.HUNGRY_SHARE);
    expect(camp.strainedSince).toBe(500);

    // A second look does not restart the patience: the strain began at 500.
    noteStrain(world, camp, bodies, 560);
    expect(camp.strainedSince).toBe(500);

    // They eat, and one calm look does not hand the band a fresh patience: the
    // strain is still the same shortage, with its calm clock started.
    for (const body of bodies) body.energyKcal = 2_000;
    expect(noteStrain(world, camp, bodies, 620).failing).toBe(false);
    expect(camp.strainedSince).toBe(500);
    expect(camp.calmSince).toBe(620);

    // Less than a day of calm is not the end of it, and hunger returning before
    // the calm day is spent is the same strain: the clock still runs from 500.
    const almost = 620 + CAMP.EASE_MINUTES - 60;
    expect(noteStrain(world, camp, bodies, almost).failing).toBe(false);
    expect(camp.strainedSince).toBe(500);
    for (let i = 0; i < hungry; i += 1) bodies[i]!.energyKcal = 0;
    expect(noteStrain(world, camp, bodies, almost + 60).failing).toBe(true);
    expect(camp.strainedSince).toBe(500);
    expect(camp.calmSince).toBeNull();

    // Fed for a whole day, the strain is over: the next hunger is a new one.
    for (const body of bodies) body.energyKcal = 2_000;
    const calm = almost + 60;
    expect(noteStrain(world, camp, bodies, calm).failing).toBe(false);
    expect(camp.strainedSince).toBe(500);
    expect(camp.calmSince).toBe(calm);
    expect(noteStrain(world, camp, bodies, calm + CAMP.EASE_MINUTES).failing).toBe(false);
    expect(camp.strainedSince).toBeNull();
    expect(camp.calmSince).toBeNull();
    for (let i = 0; i < hungry; i += 1) bodies[i]!.energyKcal = 0;
    expect(noteStrain(world, camp, bodies, calm + CAMP.EASE_MINUTES + 60).failing).toBe(true);
    expect(camp.strainedSince).toBe(calm + CAMP.EASE_MINUTES + 60);
  });
});

describe('a worn ground sends the free hands and keeps the same people (session 172)', () => {
  /** Take one share off every sample of the ground: picked ~0.35, past fresh but not spent. */
  function wear(world: BodyWorld, camp: ReturnType<typeof foundedCamp>): void {
    for (let dy = -CAMP.GROUND_RADIUS_TILES; dy <= CAMP.GROUND_RADIUS_TILES; dy += CAMP.SAMPLE_STEP_TILES) {
      for (let dx = -CAMP.GROUND_RADIUS_TILES; dx <= CAMP.GROUND_RADIUS_TILES; dx += CAMP.SAMPLE_STEP_TILES) {
        if (Math.hypot(dx, dy) > CAMP.GROUND_RADIUS_TILES) continue;
        world.takeFrom(camp.x + dx, camp.y + dy, 0);
      }
    }
  }

  it('starts the worn clock only while the ground is worn and not failing, and clears it on failure', () => {
    const { world, bodies, camp } = bandOnItsGround(600);
    for (const body of bodies) body.energyKcal = 2_000;
    const fresh = noteStrain(world, camp, bodies, 600);
    expect(fresh.failing).toBe(false);
    expect(fresh.worn).toBe(false);
    expect(camp.thinSince).toBeNull();

    wear(world, camp);
    const ground = heldGround(world, camp.x, camp.y);
    expect(ground.picked).toBeGreaterThanOrEqual(CAMP.FRESH_PICKED);
    expect(ground.picked).toBeLessThan(CAMP.SPENT_PICKED);
    const worn = noteStrain(world, camp, bodies, 700);
    expect(worn.failing).toBe(false);
    expect(worn.worn).toBe(true);
    expect(camp.thinSince).toBe(700);
    // The clock is a duration: a second look does not restart it.
    noteStrain(world, camp, bodies, 760);
    expect(camp.thinSince).toBe(700);

    // The emergency path clears the worn clock: hunger is not the slow errand.
    for (let i = 0; i < Math.max(1, Math.ceil(bodies.length * CAMP.HUNGRY_SHARE)); i += 1) bodies[i]!.energyKcal = 0;
    const failing = noteStrain(world, camp, bodies, 800);
    expect(failing.failing).toBe(true);
    expect(camp.thinSince).toBeNull();
  });

  it('sends the grown bodies with no small child in care, and a grown body keeps the old ground', () => {
    const { world, bodies, camp } = bandOnItsGround(600);
    wear(world, camp);
    for (const body of bodies) body.energyKcal = 2_000;
    const grown = bodies.filter((b) => ageYearsAt(b, 600) >= BODY.ADULT_AGE_YEARS);
    expect(grown.length).toBeGreaterThanOrEqual(CAMP.SPLIT_MIN_HOLDERS + 1);
    const mother = grown.find((b) => b.sex === 'female') ?? grown[0]!;
    const child: Body = {
      ...mother, id: `${mother.id}.child`, bornAt: 600 - 60, motherId: mother.id,
      carriedBy: null, pregnant: null, nursingUntil: null,
    };
    const all = [...bodies, child];
    const mover = grown.find((b) => b.id !== mother.id)!;
    expect(freeHands(holdersOf(camp, all), all, 600).map((b) => b.id)).not.toContain(mother.id);

    const came = comersTo(world, camp, mover, all, 600, 'thin');
    expect(came.because).toBe('thin');
    expect(came.spent).toBe(false);
    expect(came.split).toBe(true);
    expect(came.goers).toContain(mover);
    expect(came.goers).not.toContain(mother);
    expect(came.goers).not.toContain(child);
    // The mother and the small child keep the worn ground: a grown body stays.
    const stayers = all.filter((b) => b.campId === camp.id && !came.goers.includes(b));
    expect(stayers.some((b) => ageYearsAt(b, 600) >= BODY.ADULT_AGE_YEARS)).toBe(true);
  });

  it('calls the errand off instead of leaving small children alone or churning a worn ground whole', () => {
    const { world, bodies, camp } = bandOnItsGround(600);
    wear(world, camp);
    const grown = bodies.filter((b) => ageYearsAt(b, 600) >= BODY.ADULT_AGE_YEARS);
    const mover = grown[0]!;

    // Too few free hands: a handful is not a band.
    const few = grown.slice(0, CAMP.SPLIT_MIN_HOLDERS - 1);
    expect(comersTo(world, camp, few[0]!, few, 600, 'thin').goers).toEqual([]);

    // The mover is not one of the free hands: a mother with a small child does not walk.
    const mother = grown[1]!;
    const child: Body = {
      ...mother, id: `${mother.id}.child`, bornAt: 600 - 60, motherId: mother.id,
      carriedBy: null, pregnant: null, nursingUntil: null,
    };
    const all = [...bodies, child];
    expect(comersTo(world, camp, mother, all, 600, 'thin').goers).toEqual([]);

    // Every grown holder is free: a worn ground still feeding everybody is not a
    // reason to move whole. The errand is called off — the place stays until it
    // fails (session 173: the whole-move branch relocated seed 7 every five days).
    const plain = comersTo(world, camp, mover, bodies, 600, 'thin');
    expect(plain.because).toBe('thin');
    expect(plain.split).toBe(false);
    expect(plain.goers).toEqual([]);

    // Every grown body is free and only small children would stay: still called
    // off — nobody grown would keep the old ground open.
    const orphan: Body = {
      ...mother, id: `${mother.id}.small`, bornAt: 600 - 60, motherId: null,
      carriedBy: null, pregnant: null, nursingUntil: null,
    };
    const withSmall = [...bodies, orphan];
    const together = comersTo(world, camp, mover, withSmall, 600, 'thin');
    expect(together.because).toBe('thin');
    expect(together.split).toBe(false);
    expect(together.goers).toEqual([]);

    // The ground grew back fresh: no reason to leave.
    const freshWorld = new BodyWorld(SEED);
    const freshCamp = foundedCamp(camp.x, camp.y, 600);
    expect(comersTo(freshWorld, freshCamp, mover, all, 600, 'thin').goers).toEqual([]);
  });
});

describe('the next place is the nearest ground that feeds the band better', () => {
  it('walks past its own spent ground for a fed, watered one, and chooses it the same way twice', () => {
    const { world, camp } = bandOnItsGround();
    // Strip the held ground, then look: the nearest ring that is fed wins.
    for (let round = 0; round < 6; round += 1) {
      for (let dy = -CAMP.GROUND_RADIUS_TILES; dy <= CAMP.GROUND_RADIUS_TILES; dy += CAMP.SAMPLE_STEP_TILES) {
        for (let dx = -CAMP.GROUND_RADIUS_TILES; dx <= CAMP.GROUND_RADIUS_TILES; dx += CAMP.SAMPLE_STEP_TILES) {
          if (Math.hypot(dx, dy) > CAMP.GROUND_RADIUS_TILES) continue;
          world.takeFrom(camp.x + dx, camp.y + dy, 10);
        }
      }
    }
    const site = nextPlace(world, camp);
    expect(site).not.toBeNull();
    const again = nextPlace(world, camp);
    expect(again).toEqual(site);

    const ground = heldGround(world, site!.x, site!.y);
    expect(ground.water).toBe(true);
    expect(ground.picked).toBeLessThanOrEqual(CAMP.FRESH_PICKED);
    expect(ground.fed).toBeGreaterThanOrEqual(heldGround(world, camp.x, camp.y).fed + CAMP.BETTER_MARGIN);
    // Nearest ring first: a band walks only as far as it has to.
    const distance = Math.hypot(site!.x - camp.x, site!.y - camp.y);
    expect(distance).toBeLessThanOrEqual(CAMP.SEARCH_RINGS_TILES[0]! + 1);
  });

  it('never sends a band to a ground that does not beat the one it holds', () => {
    const { world, camp } = bandOnItsGround();
    const here = heldGround(world, camp.x, camp.y);
    const site = nextPlace(world, camp);
    // No site is a legitimate answer: a band does not leave for a rounding error,
    // and nothing in reach has to beat a good ground. What must never happen is a
    // site that is no better than where they already stand.
    if (!site) return;
    const there = heldGround(world, site.x, site.y);
    expect(there.fed).toBeGreaterThanOrEqual(here.fed + CAMP.BETTER_MARGIN);
    expect(there.picked).toBeLessThanOrEqual(CAMP.FRESH_PICKED);
    expect(there.water).toBe(true);
  });
});

describe('the band moves together, because the place moves', () => {
  it('hands the new ground to every holder, and nobody keeps the old anchor', () => {
    const { bodies, camp } = bandOnItsGround();
    const camps = [camp];
    const next = foundCamp(camps, camp, camp.x + 44, camp.y - 30, 2_000);
    rehome(bodies, next);
    for (const body of bodies) {
      expect(body.campId).toBe(next.id);
      expect(body.homeX).toBe(next.x);
      expect(body.homeY).toBe(next.y);
    }
    expect(bodies.every((b) => b.homeX === next.x && b.homeY === next.y)).toBe(true);
  });
});

describe('a body sent to a place walks there and the world is told once', () => {
  it('founds the place it reached, and only after it stands on it', () => {
    const world = new BodyWorld(SEED);
    const at = spawn();
    const bodies = spawnBand(SEED, at, 600, world);
    const camp = foundedCamp(at.x, at.y, 600);
    rehome(bodies, camp);

    const body = bodies.find((b) => b.founding === null)!;
    // A ground a short walk away, dry and walkable, so that the day is enough.
    let site: { x: number; y: number } | null = null;
    for (let ring = 6; ring <= 14 && !site; ring += 2) {
      for (let i = 0; i < 16 && !site; i += 1) {
        const a = (i / 16) * Math.PI * 2;
        const x = Math.round(camp.x + Math.cos(a) * ring);
        const y = Math.round(camp.y + Math.sin(a) * ring);
        const sense = world.local(x, y);
        if (sense.walkable && !sense.water) site = { x, y };
      }
    }
    expect(site).not.toBeNull();
    body.intent = {
      action: 'settle', x: site!.x, y: site!.y, minutes: 600,
      because: 'test', issuedAt: 600, until: 600 + CAMP.FOUNDING_LIMIT_MINUTES,
    };
    decide(world, body, 600, bodies);
    expect(body.founding).not.toBeNull();

    // A day of walking, a step at a time. The band is told once, when the body
    // stands on the ground — not when it sets out.
    const events: Array<{ kind: string; data: Record<string, unknown> }> = [];
    let arrivedAt = 600;
    for (let minute = 600; minute < 600 + 1_440; minute += 5) {
      events.push(...stepBodies(world, bodies, minute, 5));
      if (events.some((e) => e.kind === 'camp')) { arrivedAt = minute; break; }
    }
    const founded = events.filter((e) => e.kind === 'camp');
    expect(founded).toHaveLength(1);
    expect(Math.round(Number(founded[0]!.data.x))).toBe(site!.x);
    expect(Math.round(Number(founded[0]!.data.y))).toBe(site!.y);
    expect(body.founding).toBeNull();
    // The errand is spent when the ground is reached: a body that kept its
    // `settle` intent re-armed the founding on its next decision and arrived
    // again every two minutes (seed 7, 400 days, run 50198910594: 2 591
    // foundings from one split and the band dragged back and forth).
    expect(body.intent).toBeNull();
    const later: Array<{ kind: string; data: Record<string, unknown> }> = [];
    for (let minute = arrivedAt + 5; minute < arrivedAt + 1_440; minute += 5) {
      later.push(...stepBodies(world, bodies, minute, 5));
    }
    expect(later.filter((e) => e.kind === 'camp')).toHaveLength(0);
  });

  it('gives the errand up when the place cannot be reached', () => {
    const { world, bodies } = bandOnItsGround();
    const body = bodies[0]!;
    // An errand older than the limit, with the body still far from the ground:
    // the band keeps the place it has instead of walking to the horizon forever.
    body.founding = { x: body.x + 300, y: body.y + 300, since: 0 };
    body.action = 'settle';
    body.goalX = body.founding.x;
    body.goalY = body.founding.y;
    stepBodies(world, [body], CAMP.FOUNDING_LIMIT_MINUTES + 10, 5);
    expect(body.founding).toBeNull();
  });
});

/**
 * Session 176. The place keeps its own patience, but it sends one walker at a
 * time, and a walker is still a body: it drinks when it is thirsty and eats
 * when its store is empty. Measured on seed 7 (200 days, gateway off): the
 * camp sent 256 errands in 200 days (up to nine bodies holding one at once),
 * the walkers never reached the ground 26 tiles off, and the first dead were
 * two of them — one with `W=0.00` still set to `settle`, one with `E=0.00`
 * after walking three days without foraging. The three mechanisms live in
 * `regardCamp` (`errandLive`) and in `decide` (the founder's gate and the
 * `settle` intent); these tests pin them where the world can see them.
 */
describe('a place sends one walker at a time, and the walker still has needs (session 176)', () => {
  /** Strip the held ground on the grid `heldGround` reads, so the place is spent. */
  function stripGround(world: BodyWorld, camp: { x: number; y: number }): void {
    for (let round = 0; round < 6; round += 1) {
      for (let dy = -CAMP.GROUND_RADIUS_TILES; dy <= CAMP.GROUND_RADIUS_TILES; dy += CAMP.SAMPLE_STEP_TILES) {
        for (let dx = -CAMP.GROUND_RADIUS_TILES; dx <= CAMP.GROUND_RADIUS_TILES; dx += CAMP.SAMPLE_STEP_TILES) {
          if (Math.hypot(dx, dy) > CAMP.GROUND_RADIUS_TILES) continue;
          world.takeFrom(camp.x + dx, camp.y + dy, 10);
        }
      }
    }
  }

  /** Wear the held ground: one take on every sample, past fresh and short of spent. */
  function wearGround(world: BodyWorld, camp: { x: number; y: number }): void {
    for (let dy = -CAMP.GROUND_RADIUS_TILES; dy <= CAMP.GROUND_RADIUS_TILES; dy += CAMP.SAMPLE_STEP_TILES) {
      for (let dx = -CAMP.GROUND_RADIUS_TILES; dx <= CAMP.GROUND_RADIUS_TILES; dx += CAMP.SAMPLE_STEP_TILES) {
        if (Math.hypot(dx, dy) > CAMP.GROUND_RADIUS_TILES) continue;
        world.takeFrom(camp.x + dx, camp.y + dy, 0);
      }
    }
  }

  function placeOn(world: BodyWorld, bodies: Body[], camp: ReturnType<typeof foundedCamp>): PlaceState {
    return { world, camps: [camp], bodies, settlements: [], claims: [], peoples: [] };
  }

  /** A tick on the first world day with the sun up, so the day reflexes decide. */
  function daylightTick(body: Body): number {
    for (let t = 0; t < WORLD.MINUTES_PER_DAY; t += 15) {
      const sun = sunEphemeris(localMinutesAt(t, body.x), latitudeAt(body.y));
      if (daylightFactor(sun.altitude) > 0.5) return t;
    }
    return 0;
  }

  /** A dry, walkable ground a short walk from the camp, as the older tests pick one. */
  function drySite(world: BodyWorld, camp: { x: number; y: number }): { x: number; y: number } {
    let site: { x: number; y: number } | null = null;
    for (let ring = 6; ring <= 14 && !site; ring += 2) {
      for (let i = 0; i < 16 && !site; i += 1) {
        const a = (i / 16) * Math.PI * 2;
        const x = Math.round(camp.x + Math.cos(a) * ring);
        const y = Math.round(camp.y + Math.sin(a) * ring);
        const sense = world.local(x, y);
        if (sense.walkable && !sense.water) site = { x, y };
      }
    }
    expect(site).not.toBeNull();
    return site!;
  }

  it('sends one walker for a failing ground while the errand is out, and looks again once it is spent', () => {
    const { world, bodies, camp } = bandOnItsGround(600);
    for (const body of bodies) body.energyKcal = glycogenCapacity(body) * 0.9;
    stripGround(world, camp);
    const place = placeOn(world, bodies, camp);
    camp.strainedSince = 600 - CAMP.SPENT_PATIENCE_MINUTES - 1;
    camp.sentAt = null;
    camp.regardedAt = -10_000;
    const out: PlaceEvent[] = [];
    // Two days of hourly looks: the first sends a walker, the rest find the
    // errand still out and send nobody else.
    const end = 600 + 2 * WORLD.MINUTES_PER_DAY;
    for (let tick = 600; tick <= end; tick += CAMP.REGARD_MINUTES) regardCamp(place, camp, tick, out);
    const setOuts = (): PlaceEvent[] => out.filter((e) => e.kind === 'camp' && e.data.phase === 'set-out');
    expect(setOuts()).toHaveLength(1);
    const carrying = bodies.filter((b) => b.founding !== null || b.intent?.action === 'settle');
    expect(carrying).toHaveLength(1);
    expect(camp.sentAt).toBe(600);

    // The walk is over (the walker arrived or gave up its errand): the next look
    // sends the next walker, because the ground is still spent.
    carrying[0]!.intent = null;
    carrying[0]!.founding = null;
    regardCamp(place, camp, end + CAMP.REGARD_MINUTES, out);
    expect(setOuts()).toHaveLength(2);
  });

  it('holds the worn-ground errand too: the free hands walk one errand, not one an hour', () => {
    const { world, bodies, camp } = bandOnItsGround(600);
    for (const body of bodies) body.energyKcal = glycogenCapacity(body) * 0.9;
    const grown = bodies.filter((b) => ageYearsAt(b, 600) >= BODY.ADULT_AGE_YEARS);
    expect(grown.length).toBeGreaterThanOrEqual(CAMP.SPLIT_MIN_HOLDERS + 1);
    const mother = grown.find((b) => b.sex === 'female') ?? grown[0]!;
    const child: Body = {
      ...mother, id: `${mother.id}.child`, bornAt: 600 - 60, motherId: mother.id,
      carriedBy: null, pregnant: null, nursingUntil: null,
    };
    bodies.push(child);
    wearGround(world, camp);
    const place = placeOn(world, bodies, camp);
    camp.strainedSince = null;
    camp.calmSince = null;
    camp.thinSince = 600 - CAMP.THIN_PATIENCE_MINUTES - 1;
    camp.sentAt = null;
    camp.regardedAt = -10_000;
    const out: PlaceEvent[] = [];
    const end = 600 + WORLD.MINUTES_PER_DAY;
    for (let tick = 600; tick <= end; tick += CAMP.REGARD_MINUTES) regardCamp(place, camp, tick, out);
    const setOuts = out.filter((e) => e.kind === 'camp' && e.data.phase === 'set-out');
    expect(setOuts).toHaveLength(1);
    expect(setOuts[0]!.data.because).toBe('thin');
    expect(camp.sentAt).toBe(600);
  });

  it('drinks before it walks: a thirsty founder answers thirst and keeps its errand', () => {
    const { world, bodies, camp } = bandOnItsGround(600);
    const body = bodies.find((b) => ageYearsAt(b, 600) >= BODY.ADULT_AGE_YEARS && b.nursingUntil == null)!;
    const tick = daylightTick(body);
    const site = drySite(world, camp);
    body.waterL = waterCapacity(body) * 0.9;
    body.energyKcal = glycogenCapacity(body) * 0.9;
    body.storeKcal = 0;
    body.handKcal = 0;
    body.action = 'idle';
    body.actionUntil = tick;
    body.intent = {
      action: 'settle', x: site.x, y: site.y, minutes: CAMP.FOUNDING_LIMIT_MINUTES,
      because: 'camp:ground', issuedAt: tick, until: tick + CAMP.FOUNDING_LIMIT_MINUTES,
    };
    decide(world, body, tick, bodies);
    expect(body.action).toBe('settle');
    expect(body.founding).not.toBeNull();

    // Below `THIRST_BELOW` the next decision is drinking, not the walk; the
    // founding is still the body's, to resume from where it drank.
    body.waterL = waterCapacity(body) * (BODY.THIRST_BELOW - 0.1);
    decide(world, body, tick, bodies);
    expect(body.action).toBe('drink');
    expect(body.founding).not.toBeNull();
    expect(body.intent?.action).toBe('settle');

    // A body that drank walks on: the errand was kept, not thrown away.
    body.waterL = waterCapacity(body) * 0.95;
    body.energyKcal = glycogenCapacity(body) * 0.9;
    decide(world, body, tick, bodies);
    expect(body.action).toBe('settle');
    expect(body.founding?.x).toBe(site.x);
  });

  it('eats before it walks: a hungry body with a settle errand forages and resumes the walk after the meal', () => {
    const { world, bodies, camp } = bandOnItsGround(600);
    const body = bodies.find((b) => ageYearsAt(b, 600) >= BODY.ADULT_AGE_YEARS && b.nursingUntil == null)!;
    const tick = daylightTick(body);
    const site = drySite(world, camp);
    body.waterL = waterCapacity(body) * 0.9;
    body.energyKcal = glycogenCapacity(body) * 0.9;
    body.storeKcal = 0;
    body.handKcal = 0;
    body.action = 'idle';
    body.actionUntil = tick;
    body.intent = {
      action: 'settle', x: site.x, y: site.y, minutes: CAMP.FOUNDING_LIMIT_MINUTES,
      because: 'camp:ground', issuedAt: tick, until: tick + CAMP.FOUNDING_LIMIT_MINUTES,
    };
    decide(world, body, tick, bodies);
    expect(body.action).toBe('settle');
    expect(body.founding).not.toBeNull();

    // The store is gone: the errand does not outrank fuel — a walker kept
    // `action: 'settle'` at `E=0.00` for days before this gate.
    body.energyKcal = 0;
    decide(world, body, tick, bodies);
    expect(body.action).toBe('forage');
    expect(body.founding).not.toBeNull();
    expect(body.intent?.action).toBe('settle');

    // Fed again, the errand is still there to be walked.
    body.energyKcal = glycogenCapacity(body) * 0.9;
    decide(world, body, tick, bodies);
    expect(body.action).toBe('settle');
    expect(body.founding?.x).toBe(site.x);
  });
});

describe('a carried body holds the place of whoever carries it', () => {
  it('follows its carrier into another place, so the camp it names and its anchor agree', () => {
    const { world, bodies, camp } = bandOnItsGround();
    const mother = bodies.find((b) => b.sex === 'female')!;
    const child = {
      ...mother,
      id: `${mother.id}.carried`,
      bornAt: -60,
      motherId: mother.id,
      carriedBy: mother.id,
      campId: camp.id,
      homeX: camp.x,
      homeY: camp.y,
      massKg: BODY.MASS_AT_BIRTH_KG,
      heightM: BODY.HEIGHT_AT_BIRTH_M,
      pregnant: null,
      nursingUntil: null,
    };
    bodies.push(child);
    // The carrier is handed a ground already held by another place: the world
    // rehomes the body that took it, and the child she carries must not stay
    // behind naming the old camp while its anchor walks with her.
    const other = foundedCamp(camp.x + 60, camp.y - 40, 500);
    rehome([mother], other);
    stepBodies(world, bodies, 1, 1);
    expect(child.carriedBy).toBe(mother.id);
    expect(child.campId).toBe(other.id);
    expect(child.homeX).toBe(other.x);
    expect(child.homeY).toBe(other.y);
  });
});

describe('the place is what the world says it is, never a name', () => {
  it('carries no label of its own: a camp is ground, people and no words', () => {
    const { camp } = bandOnItsGround();
    // The record is geography and time. A name, a kind, a role would be content
    // written by hand; the world invents the words, and the place can live
    // without any (the Codex says so instead of filling the gap).
    expect(Object.keys(camp).sort()).toEqual(
      ['calmSince', 'id', 'regardedAt', 'sentAt', 'since', 'strainedSince', 'thinSince', 'until', 'x', 'y'],
    );
    expect(energyFraction(bandOnItsGround().bodies[0]!)).toBeGreaterThan(0);
    expect(BODY.HOME_RADIUS_TILES).toBe(CAMP.GROUND_RADIUS_TILES);
  });
});
