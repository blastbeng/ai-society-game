import { describe, expect, it } from 'vitest';
import {
  BODY, BodyWorld, fatCapacity, findSpawn, glycogenCapacity,
  spawnBand, stepBodies, type Body, decide,
} from '../src/index';
// The will lives behind its own entry point, exactly as the server reads it.
import { parseIntention } from '../src/will';

/**
 * A meal gathered for the person a mind named (S4, session 117).
 *
 * A share used to be one thing only: matter leaving the store the giver happens
 * to carry, which costs the giver its own reserve — and a mind had no way to ask
 * for a meal to be *picked* for somebody, so the hands were only ever a debtor's.
 * What is proven here is that the will can ask for a gathered gift: the body
 * walks to a patch, keeps part of the handful for the person it was told about,
 * carries it to them and hands it over — that the meal reaches that person and
 * nobody else, that the giver's own store is not opened to feed them, that a
 * name that has recovered is not a claim on the carrier's food, and that the
 * matter is conserved on the way.
 */

const SEED = 1234;
const TICK = 0;

/** A rich, walkable tile within eight tiles of the spawn, once per seed. */
const TILES = new Map<number, { x: number; y: number } | null>();
function foodTile(world: BodyWorld, seed: number, x: number, y: number): { x: number; y: number } | null {
  const cached = TILES.get(seed);
  if (cached !== undefined) return cached;
  let best: { x: number; y: number; food: number } | null = null;
  for (let dy = -8; dy <= 8; dy++) {
    for (let dx = -8; dx <= 8; dx++) {
      const tx = Math.round(x) + dx;
      const ty = Math.round(y) + dy;
      const sense = world.local(tx, ty);
      if (!sense.walkable || sense.water || sense.food < 0.3) continue;
      if (!best || sense.food > best.food) best = { x: tx, y: ty, food: sense.food };
    }
  }
  TILES.set(seed, best ? { x: best.x, y: best.y } : null);
  return best ? { x: best.x, y: best.y } : null;
}

interface Scene {
  world: BodyWorld;
  giver: Body;
  named: Body;
}

/**
 * A well-fed giver and a body that is going under, `apart` tiles apart, on the
 * spawn of the seed. Nothing is in anybody's hands, nobody owes anything and
 * nothing is failing but the named body, so the only layer that can speak is the
 * one under test.
 */
function scene(apart: number, seed = SEED, tick = TICK): Scene {
  const spawn = findSpawn(seed);
  const world = new BodyWorld(seed);
  const [giver, named] = spawnBand(seed, spawn, tick, world);
  for (const b of [giver, named]) {
    b.action = 'idle';
    b.engaged = false;
    b.intent = null;
    b.actionUntil = 0;
    b.fatigue = 0;
    b.handKcal = 0;
    b.handFor = null;
    b.shareOf = null;
    b.coreC = BODY.TARGET_CORE_C;
    b.waterL = BODY.WATER_CAPACITY_L_PER_KG * b.massKg;
  }
  giver.x = spawn.x;
  giver.y = spawn.y;
  giver.homeX = giver.x;
  giver.homeY = giver.y;
  giver.energyKcal = glycogenCapacity(giver) * 0.9;
  giver.fatKcal = fatCapacity(giver) * 0.6;
  named.x = spawn.x + apart;
  named.y = spawn.y;
  named.homeX = named.x;
  named.homeY = named.y;
  named.energyKcal = glycogenCapacity(named) * 0.15;
  named.fatKcal = fatCapacity(named) * 0.1;
  return { world, giver, named };
}

/** The same scene with the giver standing on a rich tile, mid-forage. */
function atPatch(seed = SEED, tick = TICK): Scene & { tile: { x: number; y: number } } {
  const s = scene(0, seed, tick);
  const tile = foodTile(s.world, seed, s.giver.x + 0.5, s.giver.y + 0.5);
  expect(tile).not.toBeNull();
  s.giver.x = tile!.x;
  s.giver.y = tile!.y;
  s.giver.homeX = s.giver.x;
  s.giver.homeY = s.giver.y;
  // Far enough that the handful is not divided at the patch (`SHARE_REACH_TILES`
  // 2.6) and near enough that the carrier walks to them (`HAND_SEEK_TILES` 24).
  s.named.x = s.giver.x + 4;
  s.named.y = s.giver.y;
  s.named.homeX = s.named.x;
  s.named.homeY = s.named.y;
  return { ...s, tile: tile! };
}

describe('a meal gathered for the person a mind named (S4, session 117)', () => {
  it('a pick without a person is refused: the meal would be nobody\'s', () => {
    const verdict = parseIntention(
      { action: 'share', x: 12, y: 8, pick: true, minutes: 5, because: 'for somebody' },
      { tick: TICK, x: 10, y: 8, visible: [] },
    );
    expect(verdict.intention).toBeNull();
    expect(verdict.reason).toBe('no-person');
  });

  it('a pick for a person the observation never carried is refused', () => {
    const verdict = parseIntention(
      { action: 'share', of: 'ghost', pick: true, minutes: 5 },
      { tick: TICK, x: 10, y: 8, visible: ['seen'] },
    );
    expect(verdict.intention).toBeNull();
    expect(verdict.reason).toBe('unknown-person');
  });

  it('a pick for a visible person is kept on the order', () => {
    const verdict = parseIntention(
      { action: 'share', of: 'seen', pick: true, minutes: 5 },
      { tick: TICK, x: 10, y: 8, visible: ['seen'] },
    );
    expect(verdict.reason).toBeNull();
    expect(verdict.intention?.pick).toBe(true);
    expect(verdict.intention?.of).toBe('seen');
  });

  it('a mind that asks for a gathered meal sends the body to pick, not to its own store', () => {
    const { world, giver, named } = scene(4);
    const before = giver.energyKcal;
    const verdict = parseIntention(
      { action: 'share', of: named.id, pick: true, minutes: 5 },
      { tick: TICK, x: giver.x, y: giver.y, visible: [named.id] },
    );
    giver.intent = verdict.intention;

    decide(world, giver, TICK, [giver, named]);

    // The errand is a gather with the person's name on the hands — not a walk
    // that empties the giver's reserve to feed somebody else.
    expect(giver.action).toBe('forage');
    expect(giver.handFor).toBe(named.id);
    expect(giver.shareOf).toBe(named.id);
    expect(giver.energyKcal).toBeCloseTo(before, 6);
    expect(giver.goalX).not.toBeNull();
  });

  it('a share without the pick flag still leaves from the store', () => {
    const { world, giver, named } = scene(4);
    const verdict = parseIntention(
      { action: 'share', of: named.id, minutes: 5 },
      { tick: TICK, x: giver.x, y: giver.y, visible: [named.id] },
    );
    giver.intent = verdict.intention;

    decide(world, giver, TICK, [giver, named]);

    expect(giver.action).toBe('share');
    expect(giver.handFor).toBeNull();
    expect(giver.shareOf).toBe(named.id);
  });

  it('a body that is itself going under gathers for nobody', () => {
    const { world, giver, named } = scene(4);
    giver.energyKcal = glycogenCapacity(giver) * (BODY.SHARE_RECEIVER_BELOW - 0.1);
    const verdict = parseIntention(
      { action: 'share', of: named.id, pick: true, minutes: 5 },
      { tick: TICK, x: giver.x, y: giver.y, visible: [named.id] },
    );
    giver.intent = verdict.intention;

    decide(world, giver, TICK, [giver, named]);

    // The order never opens: the failing body goes and feeds itself, which is
    // what a body going under does.
    expect(giver.handFor).toBeNull();
    expect(giver.shareOf).toBeNull();
  });

  it('the handful keeps a part for the named person and nothing goes to them yet', () => {
    const { world, giver, named } = atPatch();
    // The pick happens at the end of the forage the body is already engaged in.
    giver.action = 'forage';
    giver.engaged = true;
    giver.goalX = giver.x;
    giver.goalY = giver.y;
    giver.actionUntil = TICK;
    giver.handFor = named.id;
    giver.shareOf = named.id;
    const namedBefore = named.energyKcal;

    stepBodies(world, [giver, named], TICK + 1, 1);

    expect(giver.handKcal).toBeGreaterThanOrEqual(BODY.SHARE_MIN_KCAL);
    expect(giver.handFor).toBe(named.id);
    // The patch meal is not the person's yet: it is in the hands, not in a mouth
    // (the only change in their store is the metabolism their own body paid).
    expect(named.energyKcal).toBeLessThanOrEqual(namedBefore);
  });

  it('a carrier with a meal kept for somebody walks to that person', () => {
    const { world, giver, named } = scene(6);
    giver.handKcal = 200;
    giver.handFor = named.id;

    decide(world, giver, TICK, [giver, named]);

    expect(giver.action).toBe('share');
    expect(giver.shareOf).toBe(named.id);
    expect(giver.goalX).toBeCloseTo(named.x, 6);
  });

  it('does not chase a named person beyond HAND_SEEK_TILES: the meal waits in the hands', () => {
    const { world, giver, named } = scene(0);
    named.x = giver.x + BODY.HAND_SEEK_TILES + 4;
    named.y = giver.y;
    giver.handKcal = 200;
    giver.handFor = named.id;

    decide(world, giver, TICK, [giver, named]);

    expect(giver.action).not.toBe('share');
  });

  it('hands the meal to the named person and nobody else', () => {
    const { world, giver, named } = scene(1);
    giver.action = 'share';
    giver.goalX = named.x;
    giver.goalY = named.y;
    giver.handKcal = 200;
    giver.handFor = named.id;
    giver.shareOf = named.id;
    const namedBefore = named.energyKcal;
    const handBefore = giver.handKcal;
    const events = stepBodies(world, [giver, named], TICK + 1, 1);

    const share = events.find((e) => e.kind === 'share');
    expect(share).toBeDefined();
    const data = share!.data as { otherId?: string; kcal?: number; keptFor?: number };
    expect(data.otherId).toBe(named.id);
    expect(data.keptFor).toBe(1);
    // What left the hands is what the event says reached the mouth, and it is
    // the mouth it was picked for: the two agree to the kcal.
    expect(handBefore - giver.handKcal).toBeCloseTo(Number(data.kcal), 6);
    expect(named.energyKcal - namedBefore).toBeGreaterThan(Number(data.kcal) * 0.9);
  });

  it('a named person who has recovered is not a claim on the carrier\'s food', () => {
    const { world, giver, named } = scene(1);
    giver.handKcal = 200;
    giver.handFor = named.id;
    giver.action = 'idle';
    named.energyKcal = glycogenCapacity(named) * 0.9;

    stepBodies(world, [giver, named], TICK + 1, 1);

    // The name is dropped and the carrier eats what it was holding, exactly as a
    // meal with no claim on it is eaten.
    expect(giver.handFor).toBeNull();
    expect(giver.handKcal).toBe(0);
  });

  it('a meal kept for one person never feeds another failing mouth', () => {
    const { world, giver, named } = scene(0);
    const [other] = spawnBand(SEED, findSpawn(SEED), TICK, world);
    for (const b of [giver, named, other]) {
      b.action = 'idle';
      b.engaged = false;
      b.intent = null;
      b.actionUntil = 0;
      b.fatigue = 0;
      b.handKcal = 0;
      b.coreC = BODY.TARGET_CORE_C;
      b.waterL = BODY.WATER_CAPACITY_L_PER_KG * b.massKg;
    }
    // The person the meal is for is out of reach: the meal stays in the hands,
    // and the failing body standing beside it is not fed with it.
    named.x = giver.x + 40;
    named.y = giver.y;
    named.energyKcal = glycogenCapacity(named) * 0.15;
    other.x = 1;
    other.y = 0;
    other.energyKcal = glycogenCapacity(other) * 0.1;
    giver.handKcal = 200;
    giver.handFor = named.id;
    giver.energyKcal = glycogenCapacity(giver) * 0.9;
    const otherBefore = other.energyKcal;

    const events = stepBodies(world, [giver, named, other], TICK + 1, 1);

    // Nobody was fed but the body's own metabolism, and the meal is still in the
    // hands, still with the name of the person it was picked for.
    expect(events.some((e) => e.kind === 'share' && (e.data as { otherId?: string }).otherId === other.id)).toBe(false);
    expect(other.energyKcal).toBeLessThanOrEqual(otherBefore);
    expect(giver.handFor).toBe(named.id);
    expect(giver.handKcal).toBe(200);
  });

  it('empty hands do not drop the name while the meal is still being gathered', () => {
    const { world, giver, named } = atPatch();
    const verdict = parseIntention(
      { action: 'share', of: named.id, pick: true, minutes: 5 },
      { tick: TICK, x: giver.x, y: giver.y, visible: [named.id] },
    );
    expect(verdict.intention).not.toBeNull();
    giver.intent = verdict.intention;

    decide(world, giver, TICK, [giver, named]);
    expect(giver.action).toBe('forage');
    expect(giver.handFor).toBe(named.id);

    // One step of the walk/gather: the handful does not exist yet, and the name
    // is still the one the order put there. A name on empty hands is a claim
    // only when the hands are walking to somebody with nothing — not when they
    // are standing on the ground gathering that person's meal.
    stepBodies(world, [giver, named], TICK + 1, 1);
    expect(giver.handKcal).toBe(0);
    expect(giver.handFor).toBe(named.id);
    expect(giver.shareOf).toBe(named.id);
  });

  it('the handful is kept for the person the order named, from the order to the end', () => {
    const { world, giver, named } = atPatch();
    // The person the meal is for stands where they are: a long idle order is
    // obeyed before the reflexes, so the scene is not changed by their own
    // hunger while the giver works.
    named.intent = {
      action: 'idle', x: null, y: null, minutes: 120, because: 'waits',
      issuedAt: TICK, until: TICK + 120,
    };
    const verdict = parseIntention(
      { action: 'share', of: named.id, pick: true, minutes: 5 },
      { tick: TICK, x: giver.x, y: giver.y, visible: [named.id] },
    );
    giver.intent = verdict.intention;
    decide(world, giver, TICK, [giver, named]);

    const events = [];
    for (let step = 1; step <= BODY.FORAGE_MINUTES + 8 && giver.handKcal < BODY.SHARE_MIN_KCAL; step++) {
      events.push(...stepBodies(world, [giver, named], TICK + step, 1));
    }

    // The work finished into the hands, with the name still on them: the meal
    // was gathered for this person and not swallowed by the picker.
    expect(giver.handKcal).toBeGreaterThanOrEqual(BODY.SHARE_MIN_KCAL);
    expect(giver.handFor).toBe(named.id);
    // Nothing reached the mouth yet: it is carried, not eaten, and the giver's
    // own store was not opened to feed anybody.
    expect(events.some((e) => e.kind === 'share')).toBe(false);
  });

  it('an order for a second person waits while the hands carry the first one\'s meal', () => {
    const { world, giver, named } = scene(4);
    const [other] = spawnBand(SEED, findSpawn(SEED), TICK, world);
    giver.handKcal = 200;
    giver.handFor = named.id;
    const verdict = parseIntention(
      { action: 'share', of: other.id, pick: true, minutes: 5 },
      { tick: TICK, x: giver.x, y: giver.y, visible: [other.id] },
    );
    giver.intent = verdict.intention;

    decide(world, giver, TICK, [giver, named, other]);

    // One pair of hands carries one person's meal: the second order is not
    // turned into a promise to somebody it has nothing for.
    expect(giver.handFor).toBe(named.id);
    expect(giver.action).not.toBe('forage');
  });
});
