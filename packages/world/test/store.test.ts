import { describe, expect, it } from 'vitest';
import {
  BODY, BodyWorld, STORE, WORLD, appetiteBelow, energyFraction, fatCapacity, findSpawn,
  glycogenCapacity, normalizeBody, spawnBand, spoilFractionPerDay, spoilKcal, stepBodies,
  type Body, type BodyEvent,
} from '../src/index';

/**
 * What a body keeps beside itself, and what the air takes back (S6, issue #11).
 *
 * Until this unit a meal larger than the stomach and larger than the room in the
 * fat reserve was **destroyed**: the reserve stands at its capacity from about
 * the twentieth day on every measured seed, so every surplus of the world
 * evaporated. What is proven here is the replacement, mechanism by mechanism:
 * the spoilage law is the Q10 shape it claims and compounds over steps, the
 * surplus of a meal is *kept* instead of thrown away, the reserve still comes
 * first, a kept meal is eaten before a body walks hungry, a body carrying more
 * than it lives on hands a meal to somebody failing beside it, keeping costs
 * something the air charges and the body records, and a body written before any
 * of this existed comes back with nothing kept rather than an invented past.
 */

const SEED = 1234;

/** The richest tile within eight tiles of the spawn, once per seed. */
const TILES = new Map<number, { x: number; y: number; food: number } | null>();
function foodTile(world: BodyWorld, seed: number, x: number, y: number): { x: number; y: number; food: number } | null {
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
  TILES.set(seed, best);
  return best;
}

/**
 * A body standing on a rich tile, ready for the step that finishes a forage, with
 * the glycogen and the reserve it is given and `kept` in the bundle beside it.
 */
function forager(storeFractionOfReserve: number, kept: number, seed = SEED, tick = 0): { world: BodyWorld; body: Body } {
  const spawn = findSpawn(seed);
  const world = new BodyWorld(seed);
  const [body] = spawnBand(seed, spawn, tick, world);
  const tile = foodTile(world, seed, spawn.x + 0.5, spawn.y + 0.5);
  expect(tile).not.toBeNull();
  body.x = tile!.x;
  body.y = tile!.y;
  body.homeX = body.x;
  body.homeY = body.y;
  body.action = 'forage';
  body.engaged = true;
  body.goalX = tile!.x;
  body.goalY = tile!.y;
  body.actionUntil = tick;
  body.fatigue = 0;
  body.energyKcal = glycogenCapacity(body) * 0.5;
  body.fatKcal = fatCapacity(body) * storeFractionOfReserve;
  body.storeKcal = kept;
  body.storeSpoiledKcal = 0;
  body.waterL = BODY.WATER_CAPACITY_L_PER_KG * body.massKg;
  return { world, body };
}

describe('the air takes back what a body keeps', () => {
  it('is the stated share at the reference air and doubles every SPOIL_Q10 degrees', () => {
    expect(spoilFractionPerDay(STORE.SPOIL_REF_C)).toBeCloseTo(STORE.SPOIL_PER_DAY, 12);
    expect(spoilFractionPerDay(STORE.SPOIL_REF_C + STORE.SPOIL_Q10))
      .toBeCloseTo(Math.min(1, STORE.SPOIL_PER_DAY * 2), 12);
    expect(spoilFractionPerDay(STORE.SPOIL_REF_C + 2 * STORE.SPOIL_Q10))
      .toBeCloseTo(Math.min(1, STORE.SPOIL_PER_DAY * 4), 12);
    // Cold slows it without stopping the world: a frost is cheaper, not free.
    expect(spoilFractionPerDay(0)).toBeLessThan(spoilFractionPerDay(STORE.SPOIL_REF_C));
    expect(spoilFractionPerDay(-30)).toBeLessThan(spoilFractionPerDay(0));
    expect(spoilFractionPerDay(-30)).toBeGreaterThan(0);
    // No temperature makes it negative or total.
    expect(spoilFractionPerDay(200)).toBeLessThanOrEqual(1);
    expect(spoilFractionPerDay(-200)).toBeGreaterThanOrEqual(0);
  });

  it('costs nothing over no time, and never more than was kept', () => {
    expect(spoilKcal(1000, 20, 0)).toBe(0);
    expect(spoilKcal(0, 20, WORLD.MINUTES_PER_DAY)).toBe(0);
    expect(spoilKcal(-5, 20, WORLD.MINUTES_PER_DAY)).toBe(0);
    // A day at the reference air is exactly the daily share.
    expect(spoilKcal(1000, STORE.SPOIL_REF_C, WORLD.MINUTES_PER_DAY)).toBeCloseTo(1000 * STORE.SPOIL_PER_DAY, 6);
    expect(spoilKcal(1000, 20, WORLD.MINUTES_PER_DAY * 1000)).toBeLessThanOrEqual(1000);
  });

  it('compounds over steps exactly as it does over one long span', () => {
    const span = WORLD.MINUTES_PER_DAY * 3;
    const whole = 1000 - spoilKcal(1000, 25, span);
    let stepwise = 1000;
    for (let minute = 0; minute < span; minute += BODY.MAX_STEP_MINUTES) {
      const slice = Math.min(BODY.MAX_STEP_MINUTES, span - minute);
      stepwise -= spoilKcal(stepwise, 25, slice);
    }
    expect(stepwise).toBeCloseTo(whole, 6);
  });
});

describe('a meal the body cannot use is kept, not thrown away', () => {
  it('lays the surplus down beside the body when the reserve has no room for it', () => {
    // A reserve at its own capacity is what every measured band stands at from
    // about the twentieth day: this is the case the world was destroying matter in.
    const { world, body } = forager(1, 0);
    // A surplus only exists when the stomach is nearly full too: a body that has
    // room for the whole handful eats it and keeps nothing, which is the other
    // half of the order. This is the full body of a good day.
    body.energyKcal = glycogenCapacity(body) * 0.995;
    const fatBefore = body.fatKcal;
    stepBodies(world, [body], 0, 0.05);
    expect(body.storeKcal).toBeGreaterThan(0);
    // The reserve was full: nothing of the surplus could go there, and eating
    // never makes a body thinner.
    expect(body.fatKcal).toBeGreaterThanOrEqual(fatBefore - 1e-9);
    // A bundle, not a granary: the body keeps what it can carry and no more.
    expect(body.storeKcal).toBeLessThanOrEqual(STORE.MAX_KCAL);
  });

  it('still gives the fat reserve the meal first, so no reserve ever shrinks by eating', () => {
    // A thin body (a reserve with room) puts the whole surplus into fat at the
    // conversion cost and keeps nothing: the order is stomach, reserve, bundle,
    // and it is what keeps every fertility constant where it was (D7).
    const { world, body } = forager(0.3, 0);
    body.energyKcal = glycogenCapacity(body) * 0.995;
    stepBodies(world, [body], 0, 0.05);
    expect(body.storeKcal).toBe(0);
    // The surplus really existed and it went into the reserve, not nowhere.
    expect(body.fatKcal).toBeGreaterThan(fatCapacity(body) * 0.3);
  });

  it('reaches the same state twice from the same seed and the same body', () => {
    const a = forager(1, 0);
    const b = forager(1, 0);
    a.body.energyKcal = glycogenCapacity(a.body) * 0.995;
    b.body.energyKcal = glycogenCapacity(b.body) * 0.995;
    stepBodies(a.world, [a.body], 0, 0.05);
    stepBodies(b.world, [b.body], 0, 0.05);
    // Same seed, same minute, same inputs: the same bundle to the calorie.
    expect(a.body.storeKcal).toBeGreaterThan(0);
    expect(a.body.storeKcal).toBe(b.body.storeKcal);
    expect(a.body.fatKcal).toBe(b.body.fatKcal);
    expect(a.body.energyKcal).toBe(b.body.energyKcal);
  });
});

describe('a kept meal stands between a body and a hungry walk', () => {
  it('eats out of the bundle when it is under its own appetite and its hands are empty', () => {
    const { world, body } = forager(1, STORE.MAX_KCAL / 2);
    body.action = 'idle';
    body.engaged = false;
    body.actionUntil = 0;
    body.energyKcal = glycogenCapacity(body) * 0.2;
    expect(energyFraction(body)).toBeLessThan(appetiteBelow(body));
    const keptBefore = body.storeKcal;
    const spoiledBefore = body.storeSpoiledKcal;
    const energyBefore = body.energyKcal;
    stepBodies(world, [body], 0, 0.05);
    expect(body.storeKcal).toBeLessThan(keptBefore);
    expect(body.energyKcal).toBeGreaterThan(energyBefore);
    // One meal at most, never the whole bundle at once. The air is charged for the
    // same step, so what the mouth took is what left the bundle *net of what the
    // air booked*: the meal and the spoilage are two different causes of the same
    // drop, and only one of them is eating.
    const spoiledNow = body.storeSpoiledKcal - spoiledBefore;
    expect(keptBefore - body.storeKcal - spoiledNow).toBeLessThanOrEqual(STORE.MEAL_KCAL + 1e-6);
  });

  it('leaves the bundle alone while the body is not hungry', () => {
    const { world, body } = forager(1, STORE.MAX_KCAL / 2);
    body.action = 'idle';
    body.engaged = false;
    body.actionUntil = 0;
    body.energyKcal = glycogenCapacity(body);
    expect(energyFraction(body)).toBeGreaterThanOrEqual(appetiteBelow(body));
    const keptBefore = body.storeKcal;
    stepBodies(world, [body], 0, 0.05);
    // Only the air took anything: nothing was eaten out of a bundle nobody needed.
    expect(keptBefore - body.storeKcal).toBeCloseTo(body.storeSpoiledKcal, 6);
  });
});

describe('what is kept and not needed goes to somebody going under', () => {
  it('hands a meal out of the bundle to the failing body in reach', () => {
    const spawn = findSpawn(SEED);
    const world = new BodyWorld(SEED);
    const [rich, poor] = spawnBand(SEED, spawn, 0, world);
    // Two bodies that have never exchanged anything: the gift is caused by the
    // surplus alone, not by an account.
    rich.bonds = {};
    poor.bonds = {};
    rich.x = spawn.x;
    rich.y = spawn.y;
    rich.homeX = rich.x;
    rich.homeY = rich.y;
    rich.action = 'idle';
    rich.engaged = false;
    rich.actionUntil = 0;
    rich.intent = null;
    rich.storeKcal = STORE.MAX_KCAL;
    rich.storeSpoiledKcal = 0;
    rich.energyKcal = glycogenCapacity(rich);
    rich.fatigue = 0;
    poor.x = spawn.x + 1.5;
    poor.y = spawn.y;
    poor.homeX = poor.x;
    poor.homeY = poor.y;
    poor.action = 'idle';
    poor.engaged = false;
    poor.actionUntil = 0;
    poor.intent = null;
    poor.storeKcal = 0;
    poor.energyKcal = glycogenCapacity(poor) * 0.1;
    poor.fatigue = 0;
    const keptBefore = rich.storeKcal;
    const energyBefore = poor.energyKcal;
    const events = stepBodies(world, [rich, poor], 0, 0.05);
    const gift = events.filter((e: BodyEvent) => e.kind === 'share' && e.data.surplus === 1)[0];
    expect(gift).toBeDefined();
    expect(gift.bodyId).toBe(rich.id);
    expect(gift.data.otherId).toBe(poor.id);
    const given = typeof gift.data.kcal === 'number' ? gift.data.kcal : 0;
    expect(given).toBeGreaterThanOrEqual(STORE.MIN_KCAL);
    // What left the bundle is what reached the stomach, to the calorie: the only
    // other thing that moved the bundle is the air over five hundredths of a
    // minute, which is a fraction of a calorie.
    expect(keptBefore - rich.storeKcal - given).toBeLessThan(1);
    expect(poor.energyKcal - energyBefore).toBeCloseTo(given, 0);
    // The eater carries the debt: a gift is still matter that changed hands.
    expect(poor.bonds[rich.id]?.debtKcal ?? 0).toBeGreaterThanOrEqual(given);
  });

  it('keeps its own share: a bundle below the line is not a gift', () => {
    const spawn = findSpawn(SEED);
    const world = new BodyWorld(SEED);
    const [holder, poor] = spawnBand(SEED, spawn, 0, world);
    holder.bonds = {};
    poor.bonds = {};
    holder.x = spawn.x;
    holder.y = spawn.y;
    holder.action = 'idle';
    holder.engaged = false;
    holder.actionUntil = 0;
    holder.intent = null;
    // Just under the line a body hands nothing over.
    holder.storeKcal = STORE.GIVE_ABOVE * STORE.MAX_KCAL - 1;
    holder.energyKcal = glycogenCapacity(holder);
    holder.fatigue = 0;
    poor.x = spawn.x + 1.5;
    poor.y = spawn.y;
    poor.action = 'idle';
    poor.engaged = false;
    poor.actionUntil = 0;
    poor.intent = null;
    poor.energyKcal = glycogenCapacity(poor) * 0.1;
    poor.fatigue = 0;
    const events = stepBodies(world, [holder, poor], 0, 0.05);
    expect(events.filter((e: BodyEvent) => e.kind === 'share' && e.data.surplus === 1)).toHaveLength(0);
  });
});

describe('keeping costs something, and the cost is recorded', () => {
  it('charges the bundle for the air and books exactly what it took', () => {
    const { world, body } = forager(1, STORE.MAX_KCAL);
    body.action = 'idle';
    body.engaged = false;
    body.actionUntil = 0;
    // Full, so nothing is eaten out of the bundle: the only change is the air.
    body.energyKcal = glycogenCapacity(body);
    const keptBefore = body.storeKcal;
    stepBodies(world, [body], 0, BODY.MAX_STEP_MINUTES);
    const lost = keptBefore - body.storeKcal;
    expect(lost).toBeGreaterThan(0);
    expect(body.storeSpoiledKcal).toBeCloseTo(lost, 9);
    // A step of two minutes cannot take a whole bundle.
    expect(lost).toBeLessThan(STORE.MAX_KCAL * 0.01);
  });
});

describe('a body written before the bundle existed comes back honestly', () => {
  it('starts with nothing kept instead of an invented past', () => {
    const { body } = forager(1, 0);
    const old = { ...body } as Record<string, unknown>;
    delete old.storeKcal;
    delete old.storeSpoiledKcal;
    const healed = normalizeBody(old as unknown as Body, 0);
    expect(healed.storeKcal).toBe(0);
    expect(healed.storeSpoiledKcal).toBe(0);
  });

  it('keeps what a body was really carrying across the reload', () => {
    const { body } = forager(1, 1500);
    body.storeSpoiledKcal = 220;
    const reloaded = normalizeBody(JSON.parse(JSON.stringify(body)) as Body, 0);
    expect(reloaded.storeKcal).toBe(1500);
    expect(reloaded.storeSpoiledKcal).toBe(220);
  });
});
