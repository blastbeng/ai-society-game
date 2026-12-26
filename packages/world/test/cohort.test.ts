import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  BODY, COHORT, BodyWorld, atWorkHere, canStep, cohortId, cohortSplit, currentCamp, fatCapacityForMass, findSpawn,
  foundedCamp, glycogenCapacityForMass, normalizeCohort, openCohortOfCamp, openCohorts, rehome, spawnBand,
  stepBodies, stepCohort, waterCapacity, waterFraction, workable, type Camp,
} from '../src/index';

/**
 * Cohorts: a distant ground's people lived at a coarser clock (S7, issue #13).
 *
 * What these tests pin:
 *
 * 1. the partition of the band is pure in the state: the people of a ground
 *    farther than `COHORT.WATCH_TILES` from the world's current place are a
 *    cohort, the others are lived at full frequency, and no body is lost,
 *    merged or retyped — identity is kept to the last id;
 * 2. a cohort is a record with a lifetime (opened when the ground becomes
 *    distant, closed when the ground closes or becomes the current place), and
 *    `COHORT.SLICE_MINUTES = 0` leaves everyone at full frequency (the control);
 * 3. a record round-trips through a snapshot field by field, and a malformed
 *    record is dropped instead of guessed at;
 * 4. `stepCohort` steps a slice longer than `BODY.MAX_STEP_MINUTES` as the body
 *    layer would live it — in windows of at most `BODY.MAX_STEP_MINUTES`, each
 *    window the body's physiology and then its action (session 189, D103): an
 *    act of work takes its own minutes, a 40-minute slice keeps the core
 *    temperature where the body layer's own two-minute steps keep it, a body
 *    drinks before the minutes after the drink are judged, a walk covers the
 *    ground the body layer walks, and a free body decides once per slice
 *    (session 190, D105); at `BODY.MAX_STEP_MINUTES` it is exactly `stepBodies`;
 * 5. a failing body is woken out of an errand that is not work (session 190,
 *    D105): a body whose water is going, held in a `forage` errand beside a
 *    patch it cannot work, re-decides and heads for the bank — while work in
 *    hand (a body at the patch, a drink under way) is finished first.
 */

const SEED = 1234;

function twoGrounds(): { camps: Camp[]; bodies: ReturnType<typeof spawnBand>; main: Camp; far: Camp } {
  const spawn = findSpawn(SEED);
  const world = new BodyWorld(SEED);
  const bodies = spawnBand(SEED, spawn, 0, world);
  const main = foundedCamp(spawn.x, spawn.y, 0);
  rehome(bodies, main);
  // A second ground, 200 tiles east: past `COHORT.WATCH_TILES` (120), a ground
  // whose people have drifted out of the current ground's neighbourhood.
  const far = foundedCamp(Math.round(spawn.x) + 200, Math.round(spawn.y), 240);
  for (const body of bodies.slice(12)) {
    body.campId = far.id;
    body.homeX = far.x;
    body.homeY = far.y;
    body.x += 200;
  }
  return { camps: [main, far], bodies, main, far };
}

// The cohort clock is off by default (measured, see `COHORT.SLICE_MINUTES`):
// the partition tests turn it on so the coarse clock is exercised.
let clockWas = COHORT.SLICE_MINUTES;
beforeEach(() => { clockWas = COHORT.SLICE_MINUTES; COHORT.SLICE_MINUTES = 20; });
afterEach(() => { COHORT.SLICE_MINUTES = clockWas; });

describe('the partition of the band into the near and the cohorts', () => {
  it('has no cohort while the world holds one ground', () => {
    const spawn = findSpawn(SEED);
    const world = new BodyWorld(SEED);
    const bodies = spawnBand(SEED, spawn, 0, world);
    const camp = foundedCamp(spawn.x, spawn.y, 0);
    rehome(bodies, camp);
    const split = cohortSplit([camp], [], bodies, 0);
    expect(split.groups).toHaveLength(0);
    expect(split.cohorts).toHaveLength(0);
    expect(split.near.map((b) => b.id)).toEqual(bodies.map((b) => b.id));
  });

  it('makes the people of a far ground a cohort and keeps every body with its identity', () => {
    const { camps, bodies, far } = twoGrounds();
    const split = cohortSplit(camps, [], bodies, 500);
    expect(split.groups).toHaveLength(1);
    const group = split.groups[0];
    expect(group.cohort.campId).toBe(far.id);
    expect(group.cohort.id).toBe(cohortId(far.id, 500));
    expect(group.cohort.since).toBe(500);
    expect(group.cohort.until).toBeNull();
    expect(group.cohort.lastStepTick).toBe(500);
    // The cohort's bodies are exactly the far ground's, in the band's order.
    expect(group.bodies.map((b) => b.id)).toEqual(bodies.filter((b) => b.campId === far.id).map((b) => b.id));
    // Every body of the world is in exactly one of the two sides: nothing dropped.
    const all = [...split.near, ...split.groups.flatMap((g) => g.bodies)].map((b) => b.id).sort();
    expect(all).toEqual(bodies.map((b) => b.id).sort());
    expect(split.near.some((b) => b.campId === far.id)).toBe(false);
  });

  it('keeps a carried child with the arms that carry it, whatever its own ground says', () => {
    const { camps, bodies, far } = twoGrounds();
    const carrier = bodies.find((b) => b.campId === far.id)!;
    const child = { ...bodies[0], id: 'child-of-the-cohort', campId: bodies[0].campId, carriedBy: carrier.id };
    const split = cohortSplit(camps, [], [...bodies, child], 500);
    const group = split.groups[0];
    expect(group.bodies.some((b) => b.id === child.id)).toBe(true);
    expect(split.near.some((b) => b.id === child.id)).toBe(false);
  });

  it('leaves a ground within `COHORT.WATCH_TILES` at full frequency', () => {
    const { camps, bodies, main } = twoGrounds();
    const near = foundedCamp(main.x + COHORT.WATCH_TILES - 1, main.y, 240);
    for (const body of bodies.slice(12)) { body.campId = near.id; body.homeX = near.x; body.homeY = near.y; body.x = near.x; }
    const split = cohortSplit([main, near], [], bodies, 500);
    expect(split.groups).toHaveLength(0);
    expect(split.near).toHaveLength(bodies.length);
  });

  it('is pure: the same state and minute give the same partition', () => {
    const { camps, bodies } = twoGrounds();
    const a = cohortSplit(camps, [], bodies, 500);
    const b = cohortSplit(camps, [], bodies, 500);
    expect(a.cohorts).toEqual(b.cohorts);
    expect(a.groups.map((g) => g.bodies.map((x) => x.id))).toEqual(b.groups.map((g) => g.bodies.map((x) => x.id)));
    expect(a.near.map((x) => x.id)).toEqual(b.near.map((x) => x.id));
  });

  it('with the clock off records the far ground as a cohort and lives every body at full frequency', () => {
    const { camps, bodies, far } = twoGrounds();
    COHORT.SLICE_MINUTES = 0;
    const split = cohortSplit(camps, [], bodies, 500);
    // The world still knows and records its distant people...
    expect(split.cohorts).toHaveLength(1);
    expect(split.cohorts[0].campId).toBe(far.id);
    expect(split.cohorts[0].until).toBeNull();
    // ...while the tick steps the band's own array at full frequency.
    expect(split.groups).toHaveLength(0);
    expect(split.near).toBe(bodies);
  });
});

describe('a cohort is a record with a lifetime', () => {
  it('opens once: the same far ground is one cohort on the next slice', () => {
    const { camps, bodies, far } = twoGrounds();
    const first = cohortSplit(camps, [], bodies, 500);
    const second = cohortSplit(camps, first.cohorts, bodies, 502);
    expect(second.cohorts).toHaveLength(1);
    expect(openCohorts(second.cohorts)).toHaveLength(1);
    expect(second.cohorts[0].id).toBe(first.cohorts[0].id);
    expect(openCohortOfCamp(second.cohorts, far.id)?.since).toBe(500);
  });

  it('closes when its ground closes, or when that ground becomes the current one', () => {
    const { camps, bodies, main, far } = twoGrounds();
    const opened = cohortSplit(camps, [], bodies, 500).cohorts;
    // The far ground is left.
    far.until = 520;
    const closed = cohortSplit(camps, opened, bodies, 520);
    expect(openCohorts(closed.cohorts)).toHaveLength(0);
    expect(closed.cohorts[0].until).toBe(520);
    expect(closed.groups).toHaveLength(0);
    // Now the far ground is held again but its people have all left the main
    // ground: it is the place with the most living holders, so it is the current
    // place and its people are lived at full frequency — while the old main
    // ground, left with fewer holders and far enough, becomes the cohort.
    far.until = null;
    const moved = twoGrounds();
    // Eight more people join the far ground: fourteen there, four left on the
    // main one, so the far ground is the current place.
    for (const body of moved.bodies.slice(0, 8)) {
      body.campId = moved.far.id;
      body.homeX = moved.far.x;
      body.homeY = moved.far.y;
      body.x += 200;
    }
    const watch = currentCamp([moved.main, moved.far], moved.bodies);
    expect(watch?.id).toBe(moved.far.id);
    const split = cohortSplit([moved.main, moved.far], [], moved.bodies, 600);
    expect(split.groups.map((g) => g.cohort.campId)).toEqual([moved.main.id]);
    expect(split.near.every((b) => b.campId === moved.far.id)).toBe(true);
    void main;
  });
});

describe('a cohort record round-trips through a snapshot', () => {
  it('keeps its fields and drops a malformed record instead of guessing at it', () => {
    const good = { id: 'co:k1:2:10', campId: 'k1:2:10', since: 10, until: null, lastStepTick: 30 };
    expect(normalizeCohort(good)).toEqual(good);
    // A record written before the clock existed reads its clock from its opening.
    expect(normalizeCohort({ id: 'co:k:0', campId: 'k:0', since: 7 })?.lastStepTick).toBe(7);
    expect(normalizeCohort({ id: '', campId: 'k', since: 1 })).toBeNull();
    expect(normalizeCohort({ id: 'co:k', campId: '', since: 1 })).toBeNull();
    expect(normalizeCohort({ id: 'co:k', campId: 'k', since: 'soon' })).toBeNull();
    expect(normalizeCohort(null)).toBeNull();
    expect(normalizeCohort('x')).toBeNull();
  });
});

describe('the cohort clock is a coarser slice of the same body layer', () => {
  it('is exactly the body layer at `BODY.MAX_STEP_MINUTES`', () => {
    const spawn = findSpawn(SEED);
    const a = new BodyWorld(SEED);
    const b = new BodyWorld(SEED);
    const one = spawnBand(SEED, spawn, 0, a).slice(0, 1);
    const two = spawnBand(SEED, spawn, 0, b).slice(0, 1);
    const evA = stepCohort(a, one, BODY.MAX_STEP_MINUTES, BODY.MAX_STEP_MINUTES);
    const evB = stepBodies(b, two, BODY.MAX_STEP_MINUTES, BODY.MAX_STEP_MINUTES);
    expect(JSON.stringify(one)).toBe(JSON.stringify(two));
    expect(evA).toEqual(evB);
  });

  it('integrates a longer slice and lives an act of work at the body layer\'s own minutes', () => {
    const spawn = findSpawn(SEED);
    const world = new BodyWorld(SEED);
    const body = spawnBand(SEED, spawn, 0, world)[0];
    // A tile where something grows, within a few tiles of the spawn.
    let work: { x: number; y: number } | null = null;
    for (let r = 0; r <= 6 && !work; r += 1) {
      for (let dy = -r; dy <= r && !work; dy += 1) {
        for (let dx = -r; dx <= r && !work; dx += 1) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const x = Math.round(spawn.x) + dx;
          const y = Math.round(spawn.y) + dy;
          const local = world.local(x, y);
          if (local.walkable && !local.water && local.food > 0.35) work = { x, y };
        }
      }
    }
    expect(work).not.toBeNull();
    body.x = work!.x;
    body.y = work!.y;
    body.action = 'forage';
    body.engaged = false;
    body.goalX = work!.x;
    body.goalY = work!.y;
    body.actionUntil = 0;
    body.lastDecision = 0;
    // Not a body that has stood still too long: the stuck breaker is the body
    // layer's own and would turn it to wandering before it ever works.
    body.lastMoved = 20;
    const before = body.energyKcal + body.fatKcal + body.storeKcal;
    // One slice long enough for the act: the body layer engages on its first
    // tick (2 minutes) and a 20-minute forage closes at minute 22. The coarse
    // step lives the same minutes, so the body is idle again at the slice's end.
    stepCohort(world, [body], 22, 22);
    expect(body.action).toBe('idle');
    expect(body.engaged).toBe(false);
    expect(body.energyKcal + body.fatKcal + body.storeKcal).toBeGreaterThan(before + 100);
    // The same slice cut by the body layer's own clock does not finish it in
    // 20 minutes: at full frequency an act keeps its own `FORAGE_MINUTES`.
    const other = new BodyWorld(SEED);
    const slow = spawnBand(SEED, spawn, 0, other)[0];
    slow.x = work!.x;
    slow.y = work!.y;
    slow.action = 'forage';
    slow.engaged = false;
    slow.goalX = work!.x;
    slow.goalY = work!.y;
    slow.actionUntil = 0;
    slow.lastDecision = 0;
    slow.lastMoved = 20;
    for (let t = 2; t <= 20; t += 2) stepBodies(other, [slow], t, 2);
    expect(slow.action).toBe('forage');
  });

  it('starts at minute zero of the world', () => {
    const spawn = findSpawn(SEED);
    const world = new BodyWorld(SEED);
    const bodies = spawnBand(SEED, spawn, 0, world);
    expect(() => stepCohort(world, bodies, 20, 20)).not.toThrow();
    for (const body of bodies) {
      expect(Number.isFinite(body.x)).toBe(true);
      expect(Number.isFinite(body.energyKcal)).toBe(true);
      expect(Number.isFinite(body.coreC)).toBe(true);
    }
  });

  /** A hungry body on a workable tile, ready to gather from the first minute. */
  function foragerAt(world: BodyWorld, spawn: { x: number; y: number }): { body: ReturnType<typeof spawnBand>[number]; work: { x: number; y: number } } {
    const body = spawnBand(SEED, spawn, 0, world)[0];
    // Hungry enough that the reflex chooses gathering again when it is free,
    // as a body in a real band is between meals.
    body.energyKcal = Math.min(body.energyKcal, 60);
    body.fatKcal = Math.min(body.fatKcal, 500);
    let work: { x: number; y: number } | null = null;
    for (let r = 0; r <= 6 && !work; r += 1) {
      for (let dy = -r; dy <= r && !work; dy += 1) {
        for (let dx = -r; dx <= r && !work; dx += 1) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const x = Math.round(spawn.x) + dx;
          const y = Math.round(spawn.y) + dy;
          const local = world.local(x, y);
          if (local.walkable && !local.water && local.food > 0.35) work = { x, y };
        }
      }
    }
    expect(work).not.toBeNull();
    body.x = work!.x;
    body.y = work!.y;
    body.action = 'forage';
    body.engaged = false;
    body.goalX = work!.x;
    body.goalY = work!.y;
    body.actionUntil = 0;
    body.lastDecision = 0;
    body.lastMoved = 20;
    return { body, work: work! };
  }

  it('keeps the rate of work over a coarse slice: a minute of the world is a minute of gathering', () => {
    const spawn = findSpawn(SEED);
    const short = new BodyWorld(SEED);
    const shortBody = foragerAt(short, spawn).body;
    const baseShort = shortBody.energyKcal + shortBody.fatKcal + shortBody.storeKcal;
    // One act: engaged on the body layer's first tick (minute 2), closes at 22.
    stepCohort(short, [shortBody], 22, 22);
    const gainOne = shortBody.energyKcal + shortBody.fatKcal + shortBody.storeKcal - baseShort;
    const long = new BodyWorld(SEED);
    const longBody = foragerAt(long, spawn).body;
    const baseLong = longBody.energyKcal + longBody.fatKcal + longBody.storeKcal;
    // Two acts: the first closes at 22, the body decides again on the next
    // tick (24) and gathers once more by 44 — the coarse step hands the rest
    // of the slice back to the body layer instead of stopping after one handful.
    stepCohort(long, [longBody], 44, 44);
    const gainTwo = longBody.energyKcal + longBody.fatKcal + longBody.storeKcal - baseLong;
    expect(gainOne).toBeGreaterThan(100);
    // The second handful is smaller (the patch is thinner and the first meal
    // has already filled part of the store), so the rate is proved by the
    // second act existing at all, not by an exact doubling.
    expect(gainTwo - gainOne).toBeGreaterThan(100);
    expect(gainTwo).toBeGreaterThan(gainOne * 1.25);
  });

  it('does not lose the rest of a coarse slice while walking to the patch', () => {
    const spawn = findSpawn(SEED);
    const world = new BodyWorld(SEED);
    const body = spawnBand(SEED, spawn, 0, world)[0];
    body.energyKcal = Math.min(body.energyKcal, 60);
    body.fatKcal = Math.min(body.fatKcal, 500);
    // The edge of a patch: a workable tile with a walkable neighbour that is
    // not itself workable. The walk takes a few simulated minutes, and the
    // rest of the 20-minute slice is spent working.
    let work: { x: number; y: number } | null = null;
    let stand: { x: number; y: number } | null = null;
    for (let r = 0; r <= 6 && !stand; r += 1) {
      for (let dy = -r; dy <= r && !stand; dy += 1) {
        for (let dx = -r; dx <= r && !stand; dx += 1) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const x = Math.round(spawn.x) + dx;
          const y = Math.round(spawn.y) + dy;
          const here = world.local(x, y);
          if (!here.walkable || here.water || here.food <= 0.35) continue;
          // A neighbour eaten bare is ground a body can stand on but cannot
          // work: the walk must happen before the act can start.
          for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]] as const) {
            const sx = x + ox;
            const sy = y + oy;
            const next = world.local(sx, sy);
            if (!next.walkable || next.water) continue;
            for (let take = 0; take < 12 && workable(world.local(sx, sy)); take += 1) {
              world.takeFrom(sx, sy, 0, null);
            }
            if (!workable(world.local(sx, sy))) {
              work = { x, y };
              stand = { x: sx, y: sy };
              break;
            }
          }
        }
      }
    }
    expect(work).not.toBeNull();
    expect(stand).not.toBeNull();
    body.x = stand!.x;
    body.y = stand!.y;
    body.action = 'forage';
    body.engaged = false;
    body.goalX = work!.x;
    body.goalY = work!.y;
    body.actionUntil = 0;
    body.lastDecision = 0;
    body.lastMoved = 20;
    const before = body.energyKcal + body.fatKcal + body.storeKcal;
    stepCohort(world, [body], 20, 20);
    // Arrived part-way through the slice and is engaged on the act, which
    // runs past the slice's end rather than being discarded and re-quantised.
    expect(body.engaged).toBe(true);
    expect(body.actionUntil).toBeGreaterThan(20);
    stepCohort(world, [body], 40, 20);
    expect(body.energyKcal + body.fatKcal + body.storeKcal).toBeGreaterThan(before + 100);
  });
});

describe('a cohort slice lives each minute the way the body layer does (session 189)', () => {
  it('sub-steps the physiology: a 40-minute slice keeps the core temperature where the body layer keeps it', () => {
    const spawn = findSpawn(SEED);
    const fine = new BodyWorld(SEED);
    const coarse = new BodyWorld(SEED);
    // A dry, mild hour found on the seed's own weather field (the same air in
    // both worlds): what is measured is the integration step of the physiology,
    // not the weather. A rainy night cools a naked sleeper too far for a test
    // of a fever.
    let at = 0;
    for (let hour = 0; hour < 24 * 21 && at === 0; hour += 6) {
      const w = fine.sensed(hour * 60, Math.round(spawn.x), Math.round(spawn.y));
      if (w.precipitation <= 0.05 && w.temperature >= 4 && w.temperature <= 30 && w.windSpeed <= 6) {
        at = hour * 60;
      }
    }
    expect(at).toBeGreaterThan(0);
    const fit = (world: BodyWorld): ReturnType<typeof spawnBand>[number] => {
      const body = spawnBand(SEED, spawn, 0, world)[0];
      body.x = spawn.x;
      body.y = spawn.y;
      // A hot core: sweating answers it within minutes — the feedback an
      // explicit-Euler 40-minute step held at its minute-2 rate to down by
      // degrees and killed 6 of 18 with hypothermia on seed 7 (session 188).
      body.coreC = 38;
      body.waterL = waterCapacity(body);
      body.action = 'sleep';
      body.engaged = true;
      body.goalX = null;
      body.goalY = null;
      body.fatigue = 0.85;
      body.actionUntil = at;
      body.lastDecision = at;
      body.lastMoved = at;
      return body;
    };
    const fineBody = fit(fine);
    const coarseBody = fit(coarse);
    for (let t = at + 2; t <= at + 40; t += 2) stepBodies(fine, [fineBody], t, 2);
    stepCohort(coarse, [coarseBody], at + 40, 40);
    expect(fineBody.cause).toBeNull();
    expect(coarseBody.cause).toBeNull();
    expect(Math.abs(coarseBody.coreC - fineBody.coreC)).toBeLessThan(0.15);
  });

  it('drinks before the minutes after the drink are judged: a body at a bank is not dried out over the whole slice', () => {
    const spawn = findSpawn(SEED);
    const fine = new BodyWorld(SEED);
    const coarse = new BodyWorld(SEED);
    // A dry, walkable tile at the water's edge near the spawn.
    let bank: { x: number; y: number } | null = null;
    for (let r = 0; r <= 24 && !bank; r += 1) {
      for (let dy = -r; dy <= r && !bank; dy += 1) {
        for (let dx = -r; dx <= r && !bank; dx += 1) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const x = Math.round(spawn.x) + dx;
          const y = Math.round(spawn.y) + dy;
          const l = fine.local(x, y);
          if (l.walkable && !l.water && l.waterNear) bank = { x, y };
        }
      }
    }
    expect(bank).not.toBeNull();
    const fit = (world: BodyWorld): ReturnType<typeof spawnBand>[number] => {
      const body = spawnBand(SEED, spawn, 0, world)[0];
      body.x = bank!.x;
      body.y = bank!.y;
      body.waterL = waterCapacity(body) * 0.05;
      body.health = 1;
      body.action = 'drink';
      body.engaged = false;
      body.goalX = bank!.x;
      body.goalY = bank!.y;
      body.actionUntil = 0;
      body.lastDecision = 0;
      body.lastMoved = 20;
      return body;
    };
    const fineBody = fit(fine);
    const coarseBody = fit(coarse);
    for (let t = 2; t <= 40; t += 2) stepBodies(fine, [fineBody], t, 2);
    stepCohort(coarse, [coarseBody], 40, 40);
    expect(fineBody.cause).toBeNull();
    expect(coarseBody.cause).toBeNull();
    // At full frequency the body drinks by minute 4 and the water is judged
    // again only after it is restored; a whole slice of metabolism before the
    // drink drained 0.01 of health at water 0.05 and never recovered it here.
    expect(waterFraction(coarseBody)).toBeGreaterThan(0.2);
    expect(coarseBody.health).toBeGreaterThan(0.995);
    expect(Math.abs(coarseBody.health - fineBody.health)).toBeLessThan(0.002);
  });

  it('lets a free body decide on the body layer\'s own clock, not at the slice\'s end', () => {
    const spawn = findSpawn(SEED);
    const world = new BodyWorld(SEED);
    const body = spawnBand(SEED, spawn, 0, world)[0];
    // A body that decided to stay idle at the minute the slice opens: at full
    // frequency it weighs its needs again `BODY.DECISION_MINUTES` later; the
    // session-188 loop broke out of the slice and left it idle for all 20.
    body.action = 'idle';
    body.engaged = false;
    body.goalX = null;
    body.goalY = null;
    body.actionUntil = 720;
    body.lastDecision = 720;
    body.lastMoved = 720;
    stepCohort(world, [body], 740, 20);
    expect(body.lastDecision).toBeGreaterThan(720);
  });

  it('counts a free cohort body\'s decision once per slice, not every window', () => {
    const spawn = findSpawn(SEED);
    const world = new BodyWorld(SEED);
    const body = spawnBand(SEED, spawn, 0, world)[0];
    // Nothing failing: by noon the body weighs its needs, settles on a quiet
    // spell (idle or wander, `WANDER_MINUTES`), and the spell ends inside the
    // 40-minute slice. The body layer's own clock would ask it again every two
    // minutes; in a cohort's slice the look is paid once per slice (D105).
    body.x = spawn.x;
    body.y = spawn.y;
    body.action = 'idle';
    body.engaged = false;
    body.goalX = null;
    body.goalY = null;
    body.actionUntil = 720;
    body.waterL = waterCapacity(body);
    body.energyKcal = glycogenCapacityForMass(body.massKg);
    body.fatKcal = fatCapacityForMass(body.massKg);
    body.fatigue = 0.1;
    body.health = 1;
    body.injury = 0;
    body.coreC = BODY.TARGET_CORE_C;
    body.lastDecision = 720;
    body.lastMoved = 720;
    stepCohort(world, [body], 760, 40);
    expect(body.lastDecision).toBe(720 + BODY.DECISION_MINUTES);
    // The next slice weighs its needs again — one decision for that slice.
    stepCohort(world, [body], 800, 40);
    expect(body.lastDecision).toBe(760 + BODY.DECISION_MINUTES);
  });

  it('walks the ground the body layer walks inside a long slice, and arrives at its own minute', () => {
    const spawn = findSpawn(SEED);
    const fine = new BodyWorld(SEED);
    const coarse = new BodyWorld(SEED);
    // A clear straight line of walkable ground starting near the spawn.
    let start: { x: number; y: number; dx: number; dy: number } | null = null;
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) {
      for (let r = 0; r <= 24 && !start; r += 1) {
        for (let dy0 = -r; dy0 <= r && !start; dy0 += 1) {
          for (let dx0 = -r; dx0 <= r && !start; dx0 += 1) {
            if (Math.max(Math.abs(dx0), Math.abs(dy0)) !== r) continue;
            const sx = Math.round(spawn.x) + dx0;
            const sy = Math.round(spawn.y) + dy0;
            let ok = true;
            for (let k = 0; k < 31 && ok; k += 1) {
              const x = sx + dx * k;
              const y = sy + dy * k;
              const tile = fine.tile(x, y);
              const local = fine.local(x, y);
              if (tile.water || !local.walkable) ok = false;
              else if (k > 0 && !canStep(fine.tile(sx + dx * (k - 1), sy + dy * (k - 1)), tile)) ok = false;
            }
            if (ok) start = { x: sx, y: sy, dx, dy };
          }
        }
      }
    }
    expect(start).not.toBeNull();
    const fit = (world: BodyWorld): ReturnType<typeof spawnBand>[number] => {
      const body = spawnBand(SEED, spawn, 0, world)[0];
      body.x = start!.x;
      body.y = start!.y;
      body.action = 'sleep';
      body.engaged = false;
      body.goalX = start!.x + start!.dx * 30;
      body.goalY = start!.y + start!.dy * 30;
      body.actionUntil = 0;
      body.fatigue = 0.95;
      body.coreC = 37.2;
      body.waterL = waterCapacity(body);
      body.energyKcal = glycogenCapacityForMass(body.massKg);
      body.lastDecision = 0;
      body.lastMoved = 0;
      return body;
    };
    const fineBody = fit(fine);
    const coarseBody = fit(coarse);
    for (let t = 2; t <= 40; t += 2) stepBodies(fine, [fineBody], t, 2);
    stepCohort(coarse, [coarseBody], 40, 40);
    const walkedFine = Math.hypot(fineBody.x - start!.x, fineBody.y - start!.y);
    const walkedCoarse = Math.hypot(coarseBody.x - start!.x, coarseBody.y - start!.y);
    // A body walks ~0.14 tiles a simulated minute (a tile is 4 m): five and a
    // half tiles in forty. A batched window walked it in one call and a window
    // that started in the same minute as its decision lost the first minutes
    // before it moved; the body-layer windows walk the same ground, tile for
    // tile, as twenty two-minute steps.
    expect(walkedFine).toBeGreaterThan(4);
    expect(Math.abs(walkedCoarse - walkedFine)).toBeLessThan(0.05);
  });
});

describe('a failing body is woken out of an errand that is not work (session 190, D105)', () => {
  /**
   * A dry tile near the spawn a body can stand on, cannot work (a patch eaten
   * bare under it), is not standing at a bank on, and can reach water from.
   */
  function bareStand(world: BodyWorld, spawn: { x: number; y: number }): { x: number; y: number } {
    for (let r = 0; r <= 10; r += 1) {
      for (let dy = -r; dy <= r; dy += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const x = Math.round(spawn.x) + dx;
          const y = Math.round(spawn.y) + dy;
          const here = world.local(x, y);
          if (!here.walkable || here.water || atWorkHere(world, 'drink', x, y)) continue;
          for (let take = 0; take < 16 && workable(world.local(x, y)); take += 1) {
            world.takeFrom(x, y, 0, null);
          }
          if (workable(world.local(x, y))) continue;
          if (!world.waterPath(x, y)) continue;
          return { x, y };
        }
      }
    }
    throw new Error('no bare standing ground with a bank in reach near the spawn');
  }

  /** A tile near the spawn where something grows. */
  function patch(world: BodyWorld, spawn: { x: number; y: number }): { x: number; y: number } {
    for (let r = 0; r <= 6; r += 1) {
      for (let dy = -r; dy <= r; dy += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const x = Math.round(spawn.x) + dx;
          const y = Math.round(spawn.y) + dy;
          const local = world.local(x, y);
          if (local.walkable && !local.water && local.food > 0.35) return { x, y };
        }
      }
    }
    throw new Error('no patch near the spawn');
  }

  /** A grown body at `x,y`, its water going but its other needs served. */
  function failingAt(world: BodyWorld, spawn: { x: number; y: number }, x: number, y: number): ReturnType<typeof spawnBand>[number] {
    const body = spawnBand(SEED, spawn, 0, world)[0];
    body.x = x;
    body.y = y;
    body.waterL = waterCapacity(body) * 0.1;
    body.energyKcal = glycogenCapacityForMass(body.massKg);
    body.fatKcal = fatCapacityForMass(body.massKg);
    body.fatigue = 0.1;
    body.health = 1;
    body.injury = 0;
    body.coreC = BODY.TARGET_CORE_C;
    body.engaged = false;
    body.actionUntil = 0;
    body.lastDecision = 800;
    body.lastMoved = 1000;
    return body;
  }

  it('wakes a foraging body whose water is going out of an errand it is not working at', () => {
    const spawn = findSpawn(SEED);
    const world = new BodyWorld(SEED);
    const stand = bareStand(world, spawn);
    const body = failingAt(world, spawn, stand.x, stand.y);
    // The patch it was walking to has been eaten bare under it: a `forage`
    // goal it stands beside and cannot work. This is the stance bodies died in
    // on the seed-7 arms, `lastDecision` hundreds of minutes old.
    body.action = 'forage';
    body.goalX = stand.x;
    body.goalY = stand.y;
    stepBodies(world, [body], 1000, BODY.MAX_STEP_MINUTES);
    // Woken out of the errand: thirst is answered and the walk to a bank begins.
    expect(body.action).toBe('drink');
    expect(body.lastDecision).toBe(1000);
  });

  it('leaves a body at work on its patch to finish the act', () => {
    const spawn = findSpawn(SEED);
    const world = new BodyWorld(SEED);
    const work = patch(world, spawn);
    const body = failingAt(world, spawn, work.x, work.y);
    body.action = 'forage';
    body.goalX = work.x;
    body.goalY = work.y;
    body.engaged = true;
    body.actionUntil = 1005;
    stepBodies(world, [body], 1000, BODY.MAX_STEP_MINUTES);
    // Work in hand is finished first: the act runs on and no decision is taken.
    expect(body.action).toBe('forage');
    expect(body.engaged).toBe(true);
    expect(body.lastDecision).toBe(800);
  });

  it('leaves a drink under way to walk to the water', () => {
    const spawn = findSpawn(SEED);
    const world = new BodyWorld(SEED);
    const stand = bareStand(world, spawn);
    const body = failingAt(world, spawn, stand.x, stand.y);
    const path = world.waterPath(stand.x, stand.y)!;
    const end = path[path.length - 1];
    body.action = 'drink';
    body.goalX = end.x;
    body.goalY = end.y;
    stepBodies(world, [body], 1000, BODY.MAX_STEP_MINUTES);
    // A drink already under way is the answer to thirst and is let be.
    expect(body.action).toBe('drink');
    expect(body.lastDecision).toBe(800);
  });
});
