import { describe, expect, it } from 'vitest';
import {
  BODY,
  bearingOf, BodyWorld, WORLD, advanceEffort, bodyView, energyFraction, environmentFor, fatCapacity,
  findSpawn, frameFraction, glycogenCapacity, metabolize, muscleFraction, noteEffort, normalizeBody, spawnBand, stepBodies,
  waterCapacity, waterFraction,
  type Body,
} from '../src/index';

/** A body hash: the same seed and the same days must give the same bodies. */
function digest(bodies: Body[]): string {
  let h = 2166136261;
  const feed = (v: number): void => {
    h ^= Math.round(v * 1000) | 0;
    h = Math.imul(h, 16777619);
  };
  for (const b of bodies) {
    feed(b.x);
    feed(b.y);
    feed(b.coreC);
    feed(b.waterL);
    feed(b.energyKcal);
    feed(b.fatKcal);
    feed(b.fatigue);
    feed(b.health);
    feed(b.action.length);
  }
  return (h >>> 0).toString(16);
}

function run(seed: number, days: number): { bodies: Body[]; world: BodyWorld } {
  const spawn = findSpawn(seed);
  const world = new BodyWorld(seed);
  const bodies = spawnBand(seed, spawn, 0, world);
  for (let t = 0; t < days * 1440; t += 3) stepBodies(world, bodies, t, 3);
  return { bodies, world };
}

describe('a body is a mammal with needs, not a character', () => {
  it('is deterministic: the same seed lives the same month', () => {
    const a = run(42, 6);
    const b = run(42, 6);
    expect(digest(a.bodies)).toBe(digest(b.bodies));
  }, 120_000);

  it('is varied: eighteen people are not eighteen copies', () => {
    const spawn = findSpawn(42);
    const world = new BodyWorld(42);
    const bodies = spawnBand(42, spawn, 0, world);
    expect(bodies.length).toBe(BODY.BAND_SIZE);
    expect(new Set(bodies.map((b) => b.sex)).size).toBe(2);
    const heights = bodies.map((b) => b.heightM);
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.5);
    const caution = bodies.map((b) => b.caution);
    expect(Math.max(...caution) - Math.min(...caution)).toBeGreaterThan(0.6);
    expect(new Set(bodies.map((b) => b.skin)).size).toBeGreaterThan(1);
    // Every body is a physical being: mass follows height, and nobody is a point.
    for (const b of bodies) {
      expect(b.massKg).toBeGreaterThan(5);
      expect(b.heightM).toBeGreaterThan(BODY.HEIGHT_AT_BIRTH_M);
      expect(bodyView(b, 0).ageYears).toBeGreaterThanOrEqual(0);
    }
  }, 60_000);

  it('draws a different band for a different seed: two seeds are two populations', () => {
    // The draw behind the band collapsed for small seeds until session 140
    // (seeds 2 and 3 were the same eighteen bodies in a different order), and a
    // band of four women cannot grow whatever the world offers it — which is
    // exactly why the 1 000-day run of that session measured the draw and not
    // the world. This asserts the wiring end to end, not the primitive.
    const band = (seed: number): string[] => {
      const world = new BodyWorld(seed);
      return spawnBand(seed, findSpawn(seed), 0, world)
        .map((b) => `${b.sex}:${b.bornAt.toFixed(4)}:${b.heightM.toFixed(4)}`)
        .sort();
    };
    const seen = new Set<string>();
    for (const seed of [0, 1, 2, 3, 5, 7, 11, 42]) {
      const key = band(seed).join('|');
      expect(seen.has(key), `seed ${seed} is the same band as an earlier seed`).toBe(false);
      seen.add(key);
    }
  }, 120_000);

  it('survives a month with empty hands: no culture, no tools, no mind', () => {
    for (const seed of [42, 0, 1234]) {
      const { bodies } = run(seed, 30);
      const alive = bodies.filter((b) => !b.cause);
      // The band lives. Individuals may die of cold, thirst or poison, but the
      // band as a whole must not be wiped out by its own reflexes.
      expect(alive.length).toBeGreaterThanOrEqual(Math.ceil(bodies.length * 2 / 3));
      // Every death is a physical cause, never a script.
      for (const b of bodies) {
        if (b.cause) expect(['dehydration', 'starvation', 'hypothermia', 'hyperthermia', 'injury', 'age']).toContain(b.cause);
      }
      // And the survivors are alive in the full sense: warm, watered, not frozen.
      for (const b of alive) {
        expect(b.coreC).toBeGreaterThan(BODY.CORE_DEATH_LOW_C);
        expect(waterFraction(b)).toBeGreaterThan(0.2);
        expect(Number.isFinite(b.x) && Number.isFinite(b.y)).toBe(true);
      }
    }
  }, 180_000);

  it('walks at the pace of a person at 1x: 1.35 metres per real second', () => {
    // The world's day lasts ten real minutes, so one 250 ms tick is a quarter
    // of a real second and 0.6 simulated minutes. In it a walking body must
    // cover what a person covers in a quarter of a second: 0.3375 m, no more.
    const spawn = findSpawn(0);
    const world = new BodyWorld(0);
    const bodies = spawnBand(0, spawn, 0, world);
    const body = bodies[0];
    // This test is about the pace of the legs, not about what the body decided
    // to do: the walk is given a goal and kept from re-deciding.
    body.action = 'wander';
    body.engaged = false;
    body.lastDecision = 1e9;
    body.actionUntil = 1e9;
    const realSeconds = WORLD.TICK_INTERVAL_MS / 1000;
    const dt = realSeconds * WORLD.SIM_MINUTES_PER_REAL_SECOND; // one tick at 1x
    const perStep = BODY.WALK_MPS * dt * 60;                   // metres walked in it
    expect(perStep).toBeCloseTo(BODY.WALK_MPS_REAL * realSeconds, 9);
    let walked = 0;
    let steps = 0;
    for (let i = 0; i < 8 && steps < 5; i++) {
      const x0 = body.x;
      const y0 = body.y;
      body.goalX = body.x + 4;
      body.goalY = body.y;
      stepBodies(world, [body], 0, dt);
      const metres = Math.hypot(body.x - x0, body.y - y0) * WORLD.TILE_METRES;
      // A cliff or a river stops a walk; only the steps that walked count.
      if (metres > 0.01) {
        walked += metres;
        steps++;
      }
    }
    expect(steps).toBeGreaterThanOrEqual(5);
    // The legs are the legs; the ground is the ground. Since session 79 the
    // surface a body stands on carries it differently (`MATERIALS[*].bearing`),
    // so the step is the documented pace **of firm ground** and is longer or
    // shorter exactly as the earth under the feet says. Asserting the bare pace
    // would have been true only on soil, and false the moment a band crossed a
    // sand bank — which is the world working, not a bug.
    const under = world.tile(Math.round(body.x), Math.round(body.y));
    expect(walked / steps).toBeCloseTo(perStep * bearingOf(under.material), 4);
    expect(bearingOf(under.material)).toBeLessThanOrEqual(1);
  });

  it('moves: a band that cannot move would starve standing still', () => {
    const spawn = findSpawn(0);
    const world = new BodyWorld(0);
    const bodies = spawnBand(0, spawn, 0, world);
    const start = bodies.map((b) => ({ x: b.x, y: b.y }));
    for (let t = 0; t < 720; t += 1) stepBodies(world, bodies, t, 1);
    const moved = bodies.filter((b, i) => Math.hypot(b.x - start[i].x, b.y - start[i].y) > 2).length;
    expect(moved).toBeGreaterThan(bodies.length / 2);
  }, 60_000);
});

describe('weather acts on bodies with measurable effects', () => {
  it('cools a naked body in the open and keeps one out of the wind warm', () => {
    const spawn = findSpawn(42);
    const world = new BodyWorld(42);
    const templates = spawnBand(42, spawn, 0, world);
    const cold: Body = { ...templates[0], x: spawn.x, y: spawn.y, coreC: BODY.TARGET_CORE_C };
    const warm: Body = { ...cold };
    // The comparison is made in cold air: in the heat of the afternoon the same
    // windbreak would keep the body *cooler*, which is the same physics.
    // The hour is chosen for both halves of the weather: cold air *and* wind.
    // A windbreak is worth nothing in a calm — it removes wind, not heat — so a
    // test that only looks for the coldest hour proves nothing about shelter.
    // Ten days of nights and days, not one: the spawn the seed chooses has its
    // own weather, and a valley can be calm through a whole night. What the test
    // needs is one cold *windy* hour, and the question is the mechanism's (does a
    // windbreak keep heat in?) — not whether this particular hillside is breezy
    // at three days.
    let t = 3 * 1440;
    let best = 0;
    let bestAir = Infinity;
    let bestWind = 0;
    for (let d = 2; d <= 12; d++) {
      for (let h = 0; h < 24; h++) {
        const probe = environmentFor(world, cold, d * 1440 + h * 60);
        if (probe.airC >= 16) continue;
        const score = probe.windSpeed * (16 - probe.airC);
        if (score > best) {
          best = score;
          bestAir = probe.airC;
          bestWind = probe.windSpeed;
          t = d * 1440 + h * 60;
        }
      }
    }
    expect(bestAir).toBeLessThan(16);
    expect(bestWind).toBeGreaterThan(1.5);
    const open = environmentFor(world, cold, t);
    expect(open.windSpeed).toBeGreaterThan(1.5);
    // The same air, with and without the windbreak the world offers.
    const sheltered = { ...open, shelter: 1 };
    let a = cold.coreC;
    let b = warm.coreC;
    const step = { ...cold };
    const stepWarm = { ...warm };
    // Twenty minutes, not two hours: in this air a naked body is already
    // shivering at its ceiling, and two long runs both settle on the same
    // equilibrium — the difference has to be read over the transient, where the
    // windbreak is still worth something. Reading the settled value measures
    // which of the two happened to be on the warm side of the shiver cycle.
    for (let i = 0; i < 20; i++) {
      step.coreC = a;
      stepWarm.coreC = b;
      metabolize(step, open, 1);
      metabolize(stepWarm, sheltered, 1);
      a = step.coreC;
      b = stepWarm.coreC;
    }
    // The same air, the same body: out of the wind it holds measurably more heat.
    expect(b).toBeGreaterThan(a + 0.02);
  }, 60_000);

  /**
   * The cover of a huddle is what a band has instead of clothes.
   *
   * Measured before it existed: a naked adult asleep in the open at 6 °C lost
   * seven kelvin of core in one night, and a band could not live through its
   * first winter (seed 5: extinct by day 739). A body in a crowd survives the
   * same night; a body on its own does not.
   */
  it('holds a body through a cold night that kills it alone', () => {
    const spawn = findSpawn(11);
    const world = new BodyWorld(11);
    const template = spawnBand(11, spawn, 0, world)[0];
    const alone: Body = { ...template, coreC: BODY.TARGET_CORE_C, crowding: 0, action: 'sleep', fatigue: 0.9 };
    const crowded: Body = { ...template, coreC: BODY.TARGET_CORE_C, crowding: 1, action: 'sleep', fatigue: 0.9 };
    // A wet winter night in the open: 2 °C, wind and rain, no windbreak.
    const coldNight = { airC: 2, windSpeed: 2, wetness: 0.6, daylight: 0, sunAltitude: 0, shade: 0, shelter: 0, wading: false, waterDepth: 0 };
    for (let i = 0; i < 8 * 60; i++) {
      metabolize(alone, coldNight, 1);
      metabolize(crowded, coldNight, 1);
    }
    // The body of a band holds its core; the body on its own is at the edge of
    // hypothermia after one night, and would be through it in a colder one.
    expect(crowded.coreC).toBeGreaterThan(BODY.HYPOTHERMIA_C + 1);
    expect(alone.coreC).toBeLessThan(BODY.HYPOTHERMIA_C + 1);
    expect(crowded.coreC - alone.coreC).toBeGreaterThan(0.5);
  }, 60_000);
});

describe('the wind is a cost the body pays in fuel, and it is measured', () => {
  /**
   * `Body.windKcal`: the heat the moving air takes from a body, in kcal per day,
   * averaged over `BODY.WIND_MEASURE_MINUTES`.
   *
   * Why it exists (session 146): a naked band defends its core — it
   * vasoconstricts and it shivers — so it pays for the wind long before its
   * temperature crosses `COLD_SEEK_BELOW_C`. The heap was proposed from that
   * crossing, which almost never came on a warm seed; it is proposed from this
   * measure instead, so the measure has to be a real reading of the air.
   */
  const air = (over: Partial<{ airC: number; windSpeed: number; shelter: number }> = {}) => ({
    airC: 4, windSpeed: 3, wetness: 0, daylight: 0.5, sunAltitude: 20, shade: 0, shelter: 0,
    wading: false, waterDepth: 0, ...over,
  });
  const subject = (): Body => {
    const spawn = findSpawn(19);
    const world = new BodyWorld(19);
    const b: Body = { ...spawnBand(19, spawn, 0, world)[0], coreC: BODY.TARGET_CORE_C, action: 'idle', fatigue: 0 };
    return b;
  };

  it('takes nothing from a body in still air, however cold that air is', () => {
    const b = subject();
    for (let i = 0; i < 4 * 60; i++) metabolize(b, air({ windSpeed: 0 }), 1);
    expect(b.windKcal).toBe(0);
  });

  it('reads the air the body stands in: more wind costs more, and a lee costs less', () => {
    const open = subject();
    const lee = subject();
    const windy = subject();
    for (let i = 0; i < 120; i++) {
      metabolize(open, air(), 1);
      metabolize(lee, air({ shelter: 1 }), 1);
      metabolize(windy, air({ windSpeed: 8 }), 1);
    }
    expect(open.windKcal).toBeGreaterThan(0);
    expect(lee.windKcal).toBeLessThan(open.windKcal);
    expect(windy.windKcal).toBeGreaterThan(open.windKcal);
  });

  it('is a memory of half a day, not a gust: it climbs toward the rate and settles there', () => {
    const hour = subject();
    const day = subject();
    const twoDays = subject();
    for (let i = 0; i < 60; i++) metabolize(hour, air(), 1);
    for (let i = 0; i < 1440; i++) metabolize(day, air(), 1);
    for (let i = 0; i < 2 * 1440; i++) metabolize(twoDays, air(), 1);
    // One cold windy hour is a tendency, not a reason: the first hour is a
    // fraction of what a whole day of the same air costs.
    expect(hour.windKcal).toBeLessThan(day.windKcal * 0.5);
    expect(day.windKcal).toBeLessThan(twoDays.windKcal);
    // And the horizon is a horizon: the second day adds less than the first.
    expect(twoDays.windKcal - day.windKcal).toBeLessThan(day.windKcal - hour.windKcal);
    // The magnitude is a naked body's: hundreds to thousands of kcal a day, not
    // a decorative fraction — this is why a lee is worth a day of labour.
    expect(twoDays.windKcal).toBeGreaterThan(200);
    expect(twoDays.windKcal).toBeLessThan(6000);
  });

  it('a snapshot written before the measure existed loads as "nothing measured"', () => {
    const b = subject();
    for (let i = 0; i < 120; i++) metabolize(b, air(), 1);
    expect(b.windKcal).toBeGreaterThan(0);
    // What a save carries is what comes back: the measure is state, not a view.
    const saved = JSON.parse(JSON.stringify(b)) as Body;
    expect(normalizeBody(saved, 0).windKcal).toBeCloseTo(b.windKcal, 9);
    // A body written before this field existed has no burden to its name, and
    // the past is not invented: the physiology fills it in from the next step.
    const old = JSON.parse(JSON.stringify(b)) as Record<string, unknown>;
    delete old.windKcal;
    expect(normalizeBody(old as never, 0).windKcal).toBe(0);
  });
});

describe('drinking is a physical act', () => {
  it('does not create water where there is none', () => {
    const spawn = findSpawn(42);
    const world = new BodyWorld(42);
    const bodies = spawnBand(42, spawn, 0, world);
    const b = bodies[0];
    // Far from any bank — dry ground, no water within a step — with no drink in
    // hand: a body cannot gain water. (The spawn has water *within reach*, so a
    // body left there would be drinking correctly; this one is put on dry ground.)
    let dry: { x: number; y: number } | null = null;
    for (let r = 4; r < 80 && !dry; r += 2) {
      for (let dy = -r; dy <= r && !dry; dy += 2) {
        for (let dx = -r; dx <= r; dx += 2) {
          const x = Math.round(spawn.x) + dx;
          const y = Math.round(spawn.y) + dy;
          const s = world.local(x, y);
          if (!s.water && !s.waterNear && s.walkable) { dry = { x, y }; break; }
        }
      }
    }
    expect(dry).not.toBeNull();
    b.x = dry!.x;
    b.y = dry!.y;
    b.waterL = 1;
    b.action = 'drink';
    b.engaged = true;
    b.goalX = spawn.x + 400;
    b.goalY = spawn.y + 400;
    b.actionUntil = 0;
    const before = b.waterL;
    stepBodies(world, bodies, 1, 1);
    expect(b.waterL).toBeLessThanOrEqual(before);
  }, 60_000);

  it('gives every body of the first band water it can walk to', () => {
    const spawn = findSpawn(42);
    const world = new BodyWorld(42);
    const bodies = spawnBand(42, spawn, 0, world);
    for (const b of bodies) {
      expect(world.water.distance(Math.round(b.x), Math.round(b.y))).toBeGreaterThanOrEqual(0);
      expect(world.waterPath(b.x, b.y)).not.toBeNull();
    }
  }, 60_000);

  /**
   * A body drinks where it stands, not where it aimed.
   *
   * Arriving within `REACH_TILES` of the aim is arriving; a bank is a bank. A
   * thirsty body that halted a step short of its waypoint and asked the
   * *waypoint* whether there was water there drank nothing, asked again, and
   * stood at the edge of a lake with its water at zero until it died (seed 42,
   * day 146, two bodies 1.9 tiles from the bank).
   */
  it('drinks from the bank under its feet, not only from the waypoint', () => {
    const spawn = findSpawn(42);
    const world = new BodyWorld(42);
    const body = spawnBand(42, spawn, 0, world)[0];
    // A bank: dry ground beside water a body can drink.
    let bank: { x: number; y: number } | null = null;
    for (let r = 1; r < 60 && !bank; r++) {
      for (let dy = -r; dy <= r && !bank; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const x = Math.round(spawn.x) + dx;
          const y = Math.round(spawn.y) + dy;
          if (world.local(x, y).waterNear) { bank = { x, y }; break; }
        }
      }
    }
    expect(bank).not.toBeNull();
    body.x = bank!.x;
    body.y = bank!.y;
    body.waterL = waterCapacity(body) * 0.1;
    body.action = 'drink';
    body.engaged = true;
    // The waypoint is dry ground a step short of the water, as it is when the
    // body stops within reach of an aim it cannot step onto.
    body.goalX = bank!.x + 1;
    body.goalY = bank!.y;
    body.actionUntil = 0;
    const before = body.waterL;
    stepBodies(world, [body], 0, 0.05);
    expect(body.waterL).toBeGreaterThan(before);
    expect(waterFraction(body)).toBeGreaterThan(0.1);
  }, 120_000);
});

/**
 * A place is reached on foot, not near it.
 *
 * A bank, a patch of food, a windbreak: a body works where its feet are. The
 * walk and the arrival test used two different radii — `REACH_TILES` (1.3) for
 * "arrived", a radius just under half a tile for "standing on the ground" — and
 * the gap between them was a place where a body was told it had arrived, drank
 * nothing, asked again and stood there until it died of thirst. These tests hold
 * the two radii together: the walk closes the last tile, and nothing is drunk or
 * gathered from an aim point the body is not standing on.
 */
describe('a place is reached on foot', () => {
  /** The bank nearest the spawn, and the side the water lies on. */
  function bankNear(world: BodyWorld, spawn: { x: number; y: number }): { x: number; y: number; dx: number; dy: number } {
    for (let r = 1; r < 60; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const x = Math.round(spawn.x) + dx;
          const y = Math.round(spawn.y) + dy;
          if (!world.local(x, y).waterNear) continue;
          for (let j = -1; j <= 1; j++) {
            for (let i = -1; i <= 1; i++) {
              const tile = world.tile(x + i, y + j);
              if (tile.water && tile.water.depth < BODY.DRINK_DEPTH_M) return { x, y, dx: i, dy: j };
            }
          }
        }
      }
    }
    throw new Error('no bank near the spawn');
  }

  const canDrinkAt = (world: BodyWorld, body: Body): boolean => {
    const sense = world.local(Math.round(body.x), Math.round(body.y));
    return sense.waterNear || (sense.water && sense.waterDepth <= BODY.DRINK_DEPTH_M);
  };

  it('walks the last tile to the bank instead of drinking from a distance', () => {
    const spawn = findSpawn(42);
    const world = new BodyWorld(42);
    const body = spawnBand(42, spawn, 0, world)[0];
    const bank = bankNear(world, spawn);
    // One step inland of the bank: dry ground, water out of reach of the feet.
    const inland = { x: bank.x - bank.dx, y: bank.y - bank.dy };
    expect(world.local(inland.x, inland.y).waterNear).toBe(false);
    body.x = inland.x;
    body.y = inland.y;
    body.waterL = waterCapacity(body) * 0.1;
    body.action = 'drink';
    body.engaged = false;
    body.goalX = bank.x;
    body.goalY = bank.y;
    body.actionUntil = 0;
    body.lastDecision = 0;
    // It drank, and it drank with its feet on the bank: the walk closed the last
    // tile instead of stopping a step short and drinking from the aim point.
    let drankAtTheBank = false;
    for (let t = 0; t < 120 && !drankAtTheBank; t += 2) {
      const before = body.waterL;
      stepBodies(world, [body], t, 2);
      if (body.waterL > before + 1e-6) drankAtTheBank = canDrinkAt(world, body);
    }
    expect(drankAtTheBank).toBe(true);
    expect(body.waterL).toBeGreaterThan(waterCapacity(body) * 0.1);
  }, 120_000);

  it('drinks nothing from a waypoint it is not standing on', () => {
    const spawn = findSpawn(42);
    const world = new BodyWorld(42);
    const body = spawnBand(42, spawn, 0, world)[0];
    const bank = bankNear(world, spawn);
    const inland = { x: bank.x - bank.dx, y: bank.y - bank.dy };
    body.x = inland.x;
    body.y = inland.y;
    body.waterL = waterCapacity(body) * 0.1;
    body.action = 'drink';
    body.engaged = true;
    body.goalX = bank.x;
    body.goalY = bank.y;
    body.actionUntil = 0;
    const before = body.waterL;
    stepBodies(world, [body], 0, 0.05);
    // Whatever the body loses to its own physiology, it gains nothing here.
    expect(body.waterL).toBeLessThanOrEqual(before);
  }, 120_000);

  it('gathers only what grows under its feet', () => {
    const spawn = findSpawn(42);
    const world = new BodyWorld(42);
    const body = spawnBand(42, spawn, 0, world)[0];
    // The body stands on the *richest* ground in sight and aims at the poorest
    // it can name: what it gathers is the ground under its feet, not the patch it
    // named. The rate is the tile's own productivity to the calorie, so the two
    // places must differ by more than the tolerance for the test to say
    // anything — the meadow's spread is small but it is not zero.
    let poorest: { x: number; y: number; food: number } | null = null;
    for (let dy = -40; dy <= 40; dy++) {
      for (let dx = -40; dx <= 40; dx++) {
        const x = Math.round(spawn.x) + dx;
        const y = Math.round(spawn.y) + dy;
        const sense = world.local(x, y);
        if (!sense.walkable || sense.water) continue;
        if (!poorest || sense.food < poorest.food) poorest = { x, y, food: sense.food };
      }
    }
    expect(poorest).not.toBeNull();
    let rich: { x: number; y: number; food: number } | null = null;
    for (let dy = -40; dy <= 40; dy++) {
      for (let dx = -40; dx <= 40; dx++) {
        const x = Math.round(spawn.x) + dx;
        const y = Math.round(spawn.y) + dy;
        if (Math.hypot(x - poorest!.x, y - poorest!.y) < 3) continue;
        const sense = world.local(x, y);
        if (!sense.walkable || sense.water) continue;
        if (!rich || sense.food > rich.food) rich = { x, y, food: sense.food };
      }
    }
    expect(rich).not.toBeNull();
    expect(rich!.food).toBeGreaterThan(poorest!.food);
    // Far enough apart that a body gathering at the named place would be told
    // apart from one gathering where it stands.
    expect((rich!.food - poorest!.food) * BODY.FORAGE_KCAL_PER_PRODUCTIVITY).toBeGreaterThan(4);
    body.x = rich!.x;
    body.y = rich!.y;
    const feet = world.local(Math.round(body.x), Math.round(body.y)).food;
    expect(feet).toBeGreaterThan(poorest!.food + 0.01);
    body.energyKcal = glycogenCapacity(body) * 0.1;
    body.action = 'forage';
    body.engaged = true;
    body.goalX = poorest!.x;
    body.goalY = poorest!.y;
    body.actionUntil = 0;
    const before = body.energyKcal;
    stepBodies(world, [body], 0, 0.05);
    // What it gathered is the product of the tile it stands on, to the calorie.
    const gathered = body.energyKcal - before;
    expect(gathered).toBeGreaterThan(0);
    expect(Math.abs(gathered - feet * BODY.FORAGE_KCAL_PER_PRODUCTIVITY)).toBeLessThan(2);
  }, 120_000);
});

describe('a huddle is an exchange with neighbours, not a stove', () => {
  const air = (airC: number) => ({
    airC, windSpeed: 0.6, wetness: 0, daylight: 0.8, sunAltitude: 30,
    shade: 0, shelter: 0, wading: false, waterDepth: 0,
  });
  /** A body the size of a newborn, built from a body of the band. */
  const small = (body: Body): Body => ({ ...body, heightM: 0.5, massKg: BODY.MASS_AT_BIRTH_KG, coreC: BODY.TARGET_CORE_C });

  it('gives no heat to a body already as warm as the bodies around it', () => {
    const spawn = findSpawn(11);
    const world = new BodyWorld(11);
    const template = spawnBand(11, spawn, 0, world)[0];
    const alone = small(template);
    const crowded = small(template);
    alone.crowding = 0;
    crowded.crowding = 1;
    // A warm afternoon: skin at rest, neighbours at rest, nothing to exchange.
    // The two differ only by the *cover* of the huddle (see `HUDDLE_COVER`): the
    // skin that touches another body is not losing heat to the air, so a crowded
    // body holds a little more of its own heat. That is cover, not a stove: one
    // is a small difference of a tenth of a kelvin in half an hour, the other
    // would be a body cooked by its neighbours.
    for (let i = 0; i < 30; i++) {
      metabolize(alone, air(27), 1);
      metabolize(crowded, air(27), 1);
    }
    expect(crowded.coreC).toBeGreaterThanOrEqual(alone.coreC - 1e-9);
    expect(crowded.coreC - alone.coreC).toBeLessThan(0.25);
    // And the newborn does not die of it: a crowded band in the sun is survivable.
    expect(crowded.coreC).toBeLessThan(BODY.HYPERTHERMIA_C);
  }, 60_000);

  it('still warms a body whose skin is colder than its neighbours', () => {
    const spawn = findSpawn(11);
    const world = new BodyWorld(11);
    const template = spawnBand(11, spawn, 0, world)[0];
    const alone = { ...template, coreC: 36.4, crowding: 0 };
    const crowded = { ...template, coreC: 36.4, crowding: 1 };
    let a = alone.coreC;
    let b = crowded.coreC;
    for (let i = 0; i < 20; i++) {
      alone.coreC = a;
      crowded.coreC = b;
      metabolize(alone, air(2), 1);
      metabolize(crowded, air(2), 1);
      a = alone.coreC;
      b = crowded.coreC;
    }
    expect(b).toBeGreaterThan(a + 0.02);
  }, 60_000);
});

describe('a bruise is not a death sentence', () => {
  const mild = { airC: 22, windSpeed: 0.2, wetness: 0, daylight: 0.6, sunAltitude: 40, shade: 0, shelter: 0, wading: false, waterDepth: 0 };

  it('heals a light injury and recovers health, in a body otherwise well', () => {
    const spawn = findSpawn(5);
    const world = new BodyWorld(5);
    const b: Body = { ...spawnBand(5, spawn, 0, world)[0], injury: 0.2, health: 0.5, action: 'idle' };
    const health0 = b.health;
    const injury0 = b.injury;
    // Twelve hours: long enough for the bruise to fade and the health to climb,
    // short enough that the body is still watered — this air costs it two and a
    // half litres a day, and thirst is not what this test is about.
    for (let i = 0; i < 12 * 60; i++) metabolize(b, mild, 1);
    expect(b.injury).toBeLessThan(injury0);
    expect(b.health).toBeGreaterThan(health0);
  }, 60_000);

  it('still drains a body that has taken a serious wound', () => {
    const spawn = findSpawn(5);
    const world = new BodyWorld(5);
    const b: Body = { ...spawnBand(5, spawn, 0, world)[0], injury: 0.85, health: 0.6, action: 'idle' };
    const health0 = b.health;
    for (let i = 0; i < 6 * 60; i++) metabolize(b, mild, 1);
    expect(b.health).toBeLessThan(health0);
  }, 60_000);
});

describe('the dead stay where they fell', () => {
  it('never moves a corpse, however long the world runs', () => {
    const spawn = findSpawn(42);
    const world = new BodyWorld(42);
    const bodies = spawnBand(42, spawn, 0, world);
    const doomed = bodies[3];
    // A body with no fuel left and no health left: it dies of starvation in the
    // first minute, which is the only way a body dies here — nothing sets a flag.
    doomed.health = 0;
    doomed.fatKcal = 0;
    doomed.energyKcal = 0;
    stepBodies(world, bodies, 3, 3);
    expect(doomed.cause).not.toBeNull();
    const resting = { x: doomed.x, y: doomed.y, level: doomed.level };
    // Two days of band life around it: the others walk, sleep, huddle and are
    // pushed apart, and none of it may drag the body on the ground.
    for (let t = 6; t < 2 * 1440; t += 3) stepBodies(world, bodies, t, 3);
    expect(doomed.x).toBe(resting.x);
    expect(doomed.y).toBe(resting.y);
    expect(doomed.level).toBe(resting.level);
    expect(doomed.cause).not.toBeNull();
    // And no other corpse in the band moved either.
    for (const body of bodies) {
      if (!body.cause || body === doomed) continue;
      const view = bodyView(body, 3);
      expect(view.alive).toBe(false);
    }
  }, 120_000);

  it('stops reporting what the dead were doing', () => {
    const spawn = findSpawn(43);
    const world = new BodyWorld(43);
    const bodies = spawnBand(43, spawn, 0, world);
    const doomed = bodies[3];
    // A body caught by death with a verb in its hands: the last thing it was
    // doing is history, and a sheet that keeps repeating it reads as a corpse
    // still drinking.
    doomed.action = 'drink';
    doomed.health = 0;
    doomed.fatKcal = 0;
    doomed.energyKcal = 0;
    stepBodies(world, bodies, 3, 3);
    expect(doomed.cause).not.toBeNull();
    const view = bodyView(doomed, 3);
    expect(view.alive).toBe(false);
    expect(view.action).toBeNull();
    // The record of the verb survives in the state — a replay of the last
    // minutes must still be able to show what the person was doing when they
    // died — but nothing a screen reads advertises it.
    expect(doomed.action).toBe('drink');
    // And the survivors still say what they are doing: the silence is the
    // corpse's, not the band's.
    const living = bodies.filter((body) => body !== doomed && !body.cause);
    expect(living.length).toBeGreaterThan(0);
    for (const body of living) expect(bodyView(body, 3).action).not.toBeNull();
  }, 120_000);

  it('keeps a dead body out of every motion of the band', () => {
    const spawn = findSpawn(7);
    const world = new BodyWorld(7);
    const bodies = spawnBand(7, spawn, 0, world);
    const doomed = bodies[5];
    doomed.health = 0;
    doomed.fatKcal = 0;
    doomed.energyKcal = 0;
    stepBodies(world, bodies, 3, 3);
    const at = { x: doomed.x, y: doomed.y };
    // Put a living body exactly on top of the corpse: spacing separates the
    // living, and the dead one is not a body that can be pushed.
    bodies[6].x = doomed.x;
    bodies[6].y = doomed.y;
    for (let t = 6; t < 240; t += 3) stepBodies(world, bodies, t, 3);
    expect(doomed.x).toBe(at.x);
    expect(doomed.y).toBe(at.y);
  }, 60_000);
});

describe('the shape of a body is what its life made of it', () => {
  it('reads fatness from the fat reserve, so starvation shows before death', () => {
    const spawn = findSpawn(11);
    const world = new BodyWorld(11);
    const body = spawnBand(11, spawn, 0, world)[0];
    body.fatKcal = fatCapacity(body);
    const fed = frameFraction(body);
    body.fatKcal = fatCapacity(body) * 0.2;
    const thin = frameFraction(body);
    expect(fed).toBeGreaterThan(thin + 0.3);
    expect(thin).toBeGreaterThanOrEqual(0.05);
    expect(fed).toBeLessThanOrEqual(1);
    // And it is on the wire: the map draws what the sheet says.
    expect(bodyView(body, 0).frame).toBeCloseTo(thin, 3);
  });

  it('builds lean mass from work and loses it again when the work stops', () => {
    const spawn = findSpawn(19);
    const world = new BodyWorld(19);
    const body = spawnBand(19, spawn, 0, world)[1];
    body.activity = 0;
    body.walked = 0;
    body.walkDay = 0;
    const unfit = muscleFraction(body);
    // Twelve days of walking the reference load: the load settles once per day,
    // so the body arrives at it in days rather than in an afternoon.
    for (let day = 0; day < 12; day++) noteEffort(body, day * 1440 + 720, BODY.LOAD_REF_TILES_PER_DAY);
    expect(body.activity).toBeGreaterThan(0.55);
    expect(muscleFraction(body)).toBeGreaterThan(unfit + 0.2);
    // The load is state and it is on the wire: the map draws what the sheet says.
    expect(bodyView(body, 0).muscle).toBeCloseTo(muscleFraction(body), 3);
    // Work that stops fades on the documented constant: a fortnight of rest days
    // leaves a third of it.
    advanceEffort(body, 12 * 1440);
    const worked = body.activity;
    for (let day = 13; day < 27; day++) advanceEffort(body, day * 1440 + 720);
    expect(body.activity / worked).toBeCloseTo(Math.exp(-14 / BODY.MUSCLE_TAU_DAYS), 2);
    expect(body.activity).toBeLessThan(0.3);
    // And a starving body cannot hold the lean mass it earned.
    body.activity = worked;
    body.fatKcal = 0;
    expect(muscleFraction(body)).toBeLessThan(unfit + 0.2);
  }, 60_000);

});

/**
 * The slice a caller steps the band by is not part of the world (session 123).
 *
 * The body layer is honest at `BODY.MAX_STEP_MINUTES` — a body walks instead of
 * teleporting, and a decision fits inside the slice — so `stepBodies` cuts
 * anything longer into pieces of that length before a single body is stepped.
 * Ten minutes at a time and two at a time are then the same twenty days of the
 * same seed. This is the invariant `reproduction.test.ts` relies on when it
 * drives a band in ten-minute slices, and the defect it pins: until the cut
 * lived in `stepBodies`, the same seed conceived at day 110 driven coarsely and
 * at day 21–25 driven as the tick drives it.
 */
describe('a slice is a length of simulated time, not a knob of the caller', () => {
  const lived = (seed: number, minutes: number, slice: number): string => {
    const spawn = findSpawn(seed);
    const world = new BodyWorld(seed);
    const bodies = spawnBand(seed, spawn, 0, world);
    for (let t = 0; t < minutes; t += slice) stepBodies(world, bodies, t + slice, slice);
    return digest(bodies);
  };

  it('lives the same twenty days stepped ten minutes at a time and two at a time', () => {
    const fine = lived(11, 20 * WORLD.MINUTES_PER_DAY, BODY.MAX_STEP_MINUTES);
    const coarse = lived(11, 20 * WORLD.MINUTES_PER_DAY, 10);
    expect(coarse).toBe(fine);
  }, 300_000);

  it('lives the same two days stepped an hour at a time and two minutes at a time', () => {
    const fine = lived(7, 2 * WORLD.MINUTES_PER_DAY, BODY.MAX_STEP_MINUTES);
    const coarse = lived(7, 2 * WORLD.MINUTES_PER_DAY, 60);
    expect(coarse).toBe(fine);
  }, 300_000);

  it('leaves the clock on the minute it was asked for, whatever the slice', () => {
    // The senses read `world.now`: a coarse step must end on the same minute a
    // fine one would, or a body would look at a herd where it stood an hour ago.
    const world = new BodyWorld(3);
    const bodies = spawnBand(3, findSpawn(3), 0, world);
    stepBodies(world, bodies, 60, 60);
    expect(world.now).toBe(60);
  });
});
