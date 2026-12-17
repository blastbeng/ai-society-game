import { describe, expect, it } from 'vitest';
import {
  BODY, BodyWorld, FAUNA, SKILL, WORLD, bodyView, decide, fatCapacity, findSpawn,
  glycogenCapacity, lightAt, normalizeBody, normalizeSkills, noteSkill, skillFactor,
  skillLevel, skillOf, skillViews, spawnBand, stepBodies,
  type Body, type Skill,
} from '../src/index';

/**
 * Practice that becomes a specialty (S6, issue #11).
 *
 * A body that has gathered every day for a season gathers better than the same
 * body on its first morning, and it chooses to gather earlier in the day than a
 * novice does. What is proven here is the law, mechanism by mechanism: the
 * level closes a fixed share of the remaining gap per act and never passes one,
 * it halves every `FORGET_HALF_DAYS` days without the act and never before the
 * last one, it multiplies the yield of the act between 1 and `1 + YIELD_GAIN`,
 * two bodies with the same needs and the same ground but different practice put
 * different amounts of matter in the mouth, the decision layer reads the level
 * when it decides whether to go gathering, the sheet shows what was practised,
 * and a body written before practice was state comes back with nothing
 * practised rather than an invented past.
 */

const SEED = 1234;

describe('the law of practice', () => {
  it('grows with every act, closes a fixed share of the gap and never passes one', () => {
    // One act closes `GAIN_PER_ACT` of the gap that is left: the first act
    // teaches the most and the hundredth is a small step towards the same
    // ceiling, which is 1 and is never passed.
    const first = noteSkill([], 'forage', 0);
    expect(first).toEqual([{ task: 'forage', level: SKILL.GAIN_PER_ACT, lastAt: 0 }]);
    const second = noteSkill(first, 'forage', 10);
    // The ten minutes between the two acts have already taken a little back
    // (`skillLevel` reads the decay), so the step closes its share of the gap
    // from the level the record stands at this minute, not from the old one.
    const current = skillLevel(first, 'forage', 10);
    const expected = current + SKILL.GAIN_PER_ACT * (1 - current);
    expect(second[0].level).toBeCloseTo(expected, 12);
    expect(second[0].level - first[0].level).toBeLessThan(first[0].level);
    let many: Skill[] = [];
    for (let i = 0; i < 5000; i++) many = noteSkill(many, 'forage', i);
    expect(skillOf(many, 'forage')!.level).toBeLessThan(1);
    expect(skillOf(many, 'forage')!.level).toBeGreaterThan(0.99);
    expect(skillLevel(many, 'forage', 4999)).toBeLessThanOrEqual(1);
  });

  it('keeps one record per task, sorted by task, and never mutates the input', () => {
    const start: Skill[] = [];
    const one = noteSkill(start, 'forage', 100);
    expect(start).toEqual([]);
    const two = noteSkill(one, 'build', 110);
    const three = noteSkill(two, 'forage', 120);
    expect(two.map((s) => s.task)).toEqual(['build', 'forage']);
    expect(three.map((s) => s.task)).toEqual(['build', 'forage']);
    expect(three.find((s) => s.task === 'build')!.level).toBeCloseTo(SKILL.GAIN_PER_ACT, 12);
    expect(three.find((s) => s.task === 'forage')!.lastAt).toBe(120);
    // The same sequence twice is the same state: the digest of two equal worlds.
    expect(JSON.stringify(three)).toBe(JSON.stringify(noteSkill(two, 'forage', 120)));
  });

  it('halves every FORGET_HALF_DAYS days without the act, and never before the last one', () => {
    const half = SKILL.FORGET_HALF_DAYS * WORLD.MINUTES_PER_DAY;
    const skills: Skill[] = [{ task: 'forage', level: 0.8, lastAt: 1000 }];
    expect(skillLevel(skills, 'forage', 1000)).toBeCloseTo(0.8, 12);
    expect(skillLevel(skills, 'forage', 1000 + half)).toBeCloseTo(0.4, 12);
    expect(skillLevel(skills, 'forage', 1000 + 2 * half)).toBeCloseTo(0.2, 12);
    // A record written in the future (a corrupted snapshot) is not decayed
    // forward: the past is not invented in either direction.
    expect(skillLevel(skills, 'forage', 500)).toBeCloseTo(0.8, 12);
    // A task never practised is zero, and a bad level is clamped, not trusted.
    expect(skillLevel(skills, 'sleep', 1000)).toBe(0);
    expect(skillLevel(undefined, 'forage', 1000)).toBe(0);
    expect(skillLevel([{ task: 'forage', level: 5, lastAt: 0 }], 'forage', 0)).toBe(1);
    expect(skillLevel([{ task: 'forage', level: Number.NaN, lastAt: 0 }], 'forage', 0)).toBe(0);
    expect(skillLevel([{ task: 'forage', level: 1, lastAt: Number.NaN }], 'forage', 0)).toBe(0);
  });

  it('turns a level into a bounded yield factor: 1 for a novice, 1 + YIELD_GAIN at full practice', () => {
    expect(skillFactor(0)).toBe(1);
    expect(skillFactor(1)).toBeCloseTo(1 + SKILL.YIELD_GAIN, 12);
    expect(skillFactor(0.5)).toBeCloseTo(1 + SKILL.YIELD_GAIN / 2, 12);
    // A bad number never makes the yield NaN, negative or unbounded.
    expect(skillFactor(Number.NaN)).toBe(1);
    expect(skillFactor(-3)).toBe(1);
    expect(skillFactor(99)).toBeCloseTo(1 + SKILL.YIELD_GAIN, 12);
  });

  it('views what has been practised at this minute, sorted and rounded', () => {
    const skills: Skill[] = [
      { task: 'forage', level: 0.5, lastAt: 0 },
      { task: 'build', level: 0, lastAt: 0 },
    ];
    const view = skillViews(skills, 0);
    expect(view).toEqual([
      { task: 'forage', level: 0.5, bonus: Math.round(0.5 * SKILL.YIELD_GAIN * 1000) / 1000 },
    ]);
    const later = skillViews(skills, SKILL.FORGET_HALF_DAYS * WORLD.MINUTES_PER_DAY);
    expect(later[0].level).toBeCloseTo(0.25, 3);
    expect(later[0].bonus).toBeCloseTo(SKILL.YIELD_GAIN * 0.25, 3);
  });

  it('heals a missing or malformed list without inventing a past', () => {
    expect(normalizeSkills(undefined)).toEqual([]);
    expect(normalizeSkills('not a list')).toEqual([]);
    expect(normalizeSkills([
      null,
      { task: '', level: 1, lastAt: 0 },
      { task: 'forage', level: Number.NaN, lastAt: 0 },
      { task: 'forage', level: 1, lastAt: Number.NaN },
      { task: 'forage', level: 2, lastAt: 10 },
    ])).toEqual([{ task: 'forage', level: 1, lastAt: 10 }]);
    // A task listed twice keeps the stronger record, then the later one; the
    // result is sorted so a reload hashes equal to the world that was saved.
    expect(normalizeSkills([
      { task: 'sleep', level: 0.2, lastAt: 5 },
      { task: 'forage', level: 0.4, lastAt: 9 },
      { task: 'forage', level: 0.6, lastAt: 3 },
      { task: 'forage', level: 0.6, lastAt: 7 },
      { task: 'build', level: -1, lastAt: 1 },
    ])).toEqual([
      { task: 'build', level: 0, lastAt: 1 },
      { task: 'forage', level: 0.6, lastAt: 7 },
      { task: 'sleep', level: 0.2, lastAt: 5 },
    ]);
  });
});

/** The richest workable tile without small game near the spawn, once per seed. */
function forageTile(world: BodyWorld, seed: number, cx: number, cy: number): { x: number; y: number; food: number } {
  let best: { x: number; y: number; food: number } | null = null;
  for (let dy = -14; dy <= 14; dy++) {
    for (let dx = -14; dx <= 14; dx++) {
      const tx = Math.round(cx) + dx;
      const ty = Math.round(cy) + dy;
      const sense = world.local(tx, ty);
      if (!sense.walkable || sense.water || sense.food <= BODY.EDIBLE_FOOD) continue;
      // Small game is a different food with its own die: left out so the pair
      // below differs in practice and in nothing else (`FAUNA.CATCH_CHANCE`).
      if (sense.game > 0 || world.catchableHere(tx, ty, FAUNA.GRAZE_TILES)) continue;
      if (!best || sense.food > best.food) best = { x: tx, y: ty, food: sense.food };
    }
  }
  if (!best) throw new Error(`no workable meadow within reach of seed ${seed}`);
  return best;
}

interface Scene {
  world: BodyWorld;
  body: Body;
  tile: { x: number; y: number; food: number };
}

/**
 * A body standing on a rich tile, about to complete one forage act, in a world
 * of its own. `level` is null for a novice (never practised) or the level of a
 * practised gatherer written at this minute.
 */
function forager(level: number | null, seed = SEED, tick = 0): Scene {
  const spawn = findSpawn(seed);
  const world = new BodyWorld(seed);
  const [body] = spawnBand(seed, spawn, tick, world);
  const tile = forageTile(world, seed, spawn.x + 0.5, spawn.y + 0.5);
  body.x = tile.x;
  body.y = tile.y;
  body.homeX = tile.x;
  body.homeY = tile.y;
  body.action = 'forage';
  body.engaged = true;
  body.goalX = tile.x;
  body.goalY = tile.y;
  body.actionUntil = tick;
  body.skills = level == null ? [] : [{ task: 'forage', level, lastAt: tick }];
  // The same needs in both arms: a low meal fills the stomach and then the
  // reserve, never overflowing, so the whole yield can be weighed.
  body.fatigue = 0;
  body.energyKcal = glycogenCapacity(body) * 0.1;
  body.fatKcal = 0;
  body.storeKcal = 0;
  body.storeSpoiledKcal = 0;
  body.handKcal = 0;
  body.waterL = BODY.WATER_CAPACITY_L_PER_KG * body.massKg;
  return { world, body, tile };
}

/** What the body holds before or after the step: the matter one act brought in. */
function held(body: Body): number {
  return body.energyKcal + body.fatKcal + body.storeKcal + body.handKcal;
}

describe('a practised hand gathers more from the same ground', () => {
  it('a practised body and a novice with the same needs take different amounts from the same tile', () => {
    const novice = forager(null);
    const practised = forager(1);
    const sense = novice.world.local(novice.tile.x, novice.tile.y);
    const expectedNovice = sense.food * BODY.FORAGE_KCAL_PER_PRODUCTIVITY;
    const beforeNovice = held(novice.body);
    const beforePractised = held(practised.body);
    stepBodies(novice.world, [novice.body], 0, 0.05);
    stepBodies(practised.world, [practised.body], 0, 0.05);
    const gainNovice = held(novice.body) - beforeNovice;
    const gainPractised = held(practised.body) - beforePractised;
    // The novice takes exactly what the world gave before this law existed (the
    // step's own burn is under a kcal in 0.05 minutes and identical in both arms).
    expect(Math.abs(gainNovice - expectedNovice)).toBeLessThan(1);
    // The whole difference is the plant yield times `YIELD_GAIN`: the same
    // ground, the same act, the same body, and a practised hand.
    const difference = gainPractised - gainNovice;
    expect(difference).toBeGreaterThan(expectedNovice * SKILL.YIELD_GAIN * 0.9);
    expect(difference).toBeLessThan(expectedNovice * SKILL.YIELD_GAIN * 1.1);
    // The act counted as practice for both, and the practised body still stands
    // at the top of the curve while the novice has just made its first step.
    expect(skillOf(novice.body.skills, 'forage')!.level).toBeCloseTo(SKILL.GAIN_PER_ACT, 6);
    expect(skillOf(practised.body.skills, 'forage')!.level).toBeCloseTo(1, 6);
  });

  it('the sheet reads the practice at this minute, with the yield it buys', () => {
    const scene = forager(0.5, SEED, 0);
    const before = bodyView(scene.body, 0).skills;
    expect(before).toEqual([{
      task: 'forage',
      level: 0.5,
      bonus: Math.round(SKILL.YIELD_GAIN * 0.5 * 1000) / 1000,
    }]);
    // Half a forgetting period later the same record is worth half as much.
    const later = bodyView(scene.body, SKILL.FORGET_HALF_DAYS * WORLD.MINUTES_PER_DAY).skills[0];
    expect(later.level).toBeCloseTo(0.25, 3);
    expect(later.bonus).toBeCloseTo(SKILL.YIELD_GAIN * 0.25, 3);
    // A novice has practised nothing, which is an empty list and not a zero row.
    expect(bodyView(forager(null).body, 0).skills).toEqual([]);
  });

  it('is deterministic and survives a reload: two identical worlds keep identical practice', () => {
    const a = forager(null);
    const b = forager(null);
    stepBodies(a.world, [a.body], 0, 0.05);
    stepBodies(b.world, [b.body], 0, 0.05);
    expect(JSON.stringify(a.body.skills)).toBe(JSON.stringify(b.body.skills));
    const reloaded = JSON.parse(JSON.stringify(a.body)) as Body;
    normalizeBody(reloaded, 0);
    expect(reloaded.skills).toEqual(a.body.skills);
    // The practice is in the body's own state, not a derived guess: the
    // recorded minute is the minute of the act.
    expect(skillOf(reloaded.skills, 'forage')!.lastAt).toBe(0);
    // A snapshot written before practice was state comes back with nothing
    // practised rather than an invented past.
    const old = JSON.parse(JSON.stringify(a.body)) as Body;
    delete (old as Partial<Body>).skills;
    const healed = normalizeBody(old, 0);
    expect(healed.skills).toEqual([]);
  });
});

describe('the decision layer uses what the body has practised', () => {
  /** The brightest minute of the first day, so no body is held by the night. */
  function noonTick(body: Body): number {
    let best = { t: 0, light: -1 };
    for (let t = 0; t < WORLD.MINUTES_PER_DAY; t += 10) {
      const light = lightAt(body, t);
      if (light > best.light) best = { t, light };
    }
    expect(best.light).toBeGreaterThan(0.5);
    return best.t;
  }

  /** A fed, watered, rested body with its reserve full: `appetiteBelow` is `FORAGE_PLAN_BELOW`. */
  function planner(level: number | null, tick: number): Scene {
    const spawn = findSpawn(SEED);
    const world = new BodyWorld(SEED);
    const [body] = spawnBand(SEED, spawn, tick, world);
    const tile = forageTile(world, SEED, spawn.x + 0.5, spawn.y + 0.5);
    body.x = tile.x;
    body.y = tile.y;
    body.homeX = tile.x;
    body.homeY = tile.y;
    body.action = 'idle';
    body.actionUntil = tick;
    body.engaged = false;
    body.skills = level == null ? [] : [{ task: 'forage', level, lastAt: tick }];
    body.fatigue = 0;
    body.distress = 0;
    body.coreC = BODY.TARGET_CORE_C;
    body.health = 1;
    body.injury = 0;
    body.fatKcal = fatCapacity(body);
    body.energyKcal = glycogenCapacity(body) * 0.8;
    body.storeKcal = 0;
    body.handKcal = 0;
    body.waterL = BODY.WATER_CAPACITY_L_PER_KG * body.massKg;
    return { world, body, tile };
  }

  it('a practised gatherer plans gathering earlier than a novice with the same needs', () => {
    const probe = planner(null, 0);
    const tick = noonTick(probe.body);
    // At 0.8 of its store with a full reserve the novice is above the planning
    // threshold (0.7) and does not go gathering; a practised gatherer raises
    // that threshold by `PLAN_THRESHOLD_GAIN` (to 0.9) and does.
    expect(0.8).toBeGreaterThan(BODY.FORAGE_PLAN_BELOW);
    expect(0.8).toBeLessThan(BODY.FORAGE_PLAN_BELOW + SKILL.PLAN_THRESHOLD_GAIN);
    const novice = planner(null, tick);
    decide(novice.world, novice.body, tick, [novice.body]);
    expect(novice.body.action).not.toBe('forage');
    const practised = planner(1, tick);
    decide(practised.world, practised.body, tick, [practised.body]);
    expect(practised.body.action).toBe('forage');
    expect(practised.body.goalX).not.toBeNull();
    expect(practised.body.goalY).not.toBeNull();
  });
});
