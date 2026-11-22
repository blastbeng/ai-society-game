import { describe, expect, it } from 'vitest';
import {
  BODY, CAMP, BodyWorld, activeCamp, campId, decide, energyFraction, findSpawn, foundedCamp,
  foundCamp, heldGround, nextPlace, noteStrain, rehome, spawnBand, stepBodies,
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
    expect(activeCamp([camp])?.id).toBe(camp.id);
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

  it('is closed when the band takes another ground, and only then', () => {
    const { camp } = bandOnItsGround();
    const camps = [camp];
    const next = foundCamp(camps, camp.x + 40, camp.y + 3, 1_000);
    expect(camps[0]!.until).toBe(1_000);
    expect(next.until).toBeNull();
    expect(activeCamp(camps)?.id).toBe(next.id);
    expect(camps).toHaveLength(2);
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
});

describe('a strain is a duration, not an instant', () => {
  it('starts the clock when a quarter of the holders are hungry, and clears it when they eat', () => {
    const { world, bodies, camp } = bandOnItsGround();
    const quiet = noteStrain(world, camp, bodies, 100);
    expect(quiet.failing).toBe(false);
    expect(camp.strainedSince).toBeNull();

    const hungry = Math.max(1, Math.ceil(bodies.length * CAMP.HUNGRY_SHARE));
    for (let i = 0; i < hungry; i += 1) bodies[i]!.energyKcal = 0;
    const strained = noteStrain(world, camp, bodies, 500);
    expect(strained.failing).toBe(true);
    expect(strained.hungry).toBeGreaterThanOrEqual(CAMP.HUNGRY_SHARE);
    expect(camp.strainedSince).toBe(500);

    // A second look does not restart the patience: the strain began at 500.
    noteStrain(world, camp, bodies, 560);
    expect(camp.strainedSince).toBe(500);

    for (const body of bodies) body.energyKcal = 2_000;
    expect(noteStrain(world, camp, bodies, 620).failing).toBe(false);
    expect(camp.strainedSince).toBeNull();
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
    const next = foundCamp(camps, camp.x + 44, camp.y - 30, 2_000);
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
    for (let minute = 600; minute < 600 + 1_440; minute += 5) {
      events.push(...stepBodies(world, bodies, minute, 5));
      if (events.some((e) => e.kind === 'camp')) break;
    }
    const founded = events.filter((e) => e.kind === 'camp');
    expect(founded).toHaveLength(1);
    expect(Math.round(Number(founded[0]!.data.x))).toBe(site!.x);
    expect(Math.round(Number(founded[0]!.data.y))).toBe(site!.y);
    expect(body.founding).toBeNull();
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

describe('the place is what the world says it is, never a name', () => {
  it('carries no label of its own: a camp is ground, people and no words', () => {
    const { camp } = bandOnItsGround();
    // The record is geography and time. A name, a kind, a role would be content
    // written by hand; the world invents the words, and the place can live
    // without any (the Codex says so instead of filling the gap).
    expect(Object.keys(camp).sort()).toEqual(
      ['id', 'regardedAt', 'sentAt', 'since', 'strainedSince', 'until', 'x', 'y'],
    );
    expect(energyFraction(bandOnItsGround().bodies[0]!)).toBeGreaterThan(0);
    expect(BODY.HOME_RADIUS_TILES).toBe(CAMP.GROUND_RADIUS_TILES);
  });
});
