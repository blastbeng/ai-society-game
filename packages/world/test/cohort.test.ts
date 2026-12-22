import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  BODY, COHORT, BodyWorld, cohortId, cohortSplit, currentCamp, findSpawn, foundedCamp, normalizeCohort,
  openCohortOfCamp, openCohorts, rehome, spawnBand, stepBodies, stepCohort, workable, type Camp,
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
 * 4. `stepCohort` steps a slice longer than `BODY.MAX_STEP_MINUTES` and
 *    quantises an act of work to the slice it is done in, so a distant body
 *    does not gather once per two minutes; at `BODY.MAX_STEP_MINUTES` it is
 *    exactly `stepBodies`.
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
