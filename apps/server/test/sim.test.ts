import { describe, expect, it } from 'vitest';
import { BODY, WORLD, weatherAt, weatherCategory, worldTime } from '@ais/world';
import {
  bodiesView, createRuntime, detectEvent, maxLiveSpeed, prepareSave, publicWorld, realSecondsPerDay, simMinutesPerTick,
  simulateDays, spawnFor, stateDigest, stepRuntime, tickIntervalMs,
  type SimState, type WorldRow,
} from '../src/sim';

const PHYSICAL_KINDS = new Set(['rain', 'snow', 'storm', 'fog', 'clear', 'frost', 'heat', 'wind', 'flood', 'drought']);

function blankSim(seed: number): SimState {
  const spawn = spawnFor(seed);
  const w = weatherAt(seed, 0, spawn.x, spawn.y, spawn.height);
  return {
    prevCategory: weatherCategory(w), prevTemp: w.temperature, prevWind: w.windSpeed, wetRun: 0, lastEventAt: {},
    // Nothing is pushing the air: the weather of a world nobody has touched.
    forcings: [], forceSeq: 1,
    // Nobody has moved the ground either: the planet's own elevation field.
    ground: [], groundSeq: 1,
  } as SimState;
}

function worldRow(seed: number): WorldRow {
  return {
    id: 'test', name: 'test', seed, owner_id: 'u', tick: 0, speed: 1, paused: 0,
    sim_state: '{}', created_at: 0, updated_at: 0,
  };
}

describe('the physical chronicle', () => {
  it('is deterministic: the same seed produces the same history', () => {
    const a = simulateDays(42, 0, 45);
    const b = simulateDays(42, 0, 45);
    expect(b).toEqual(a);
    const other = simulateDays(43, 0, 45);
    expect(other).not.toEqual(a);
  });

  it('grows on its own when nobody is playing (idle run)', () => {
    const month = simulateDays(7, 0, 30);
    const year = simulateDays(7, 0, 365);
    expect(month.length).toBeGreaterThan(2);
    expect(year.length).toBeGreaterThan(month.length);
    expect(year.length).toBeGreaterThan(30);
    const kinds = new Set(year.map((e) => e.kind));
    // A warm meadow sees rain, storms and clear skies in a year; frost and snow
    // belong to colder worlds. The vocabulary is measured across climates
    // instead of asking one place to be every place.
    expect(kinds.size).toBeGreaterThanOrEqual(3);
    const wide = new Set<string>();
    // The six seeds every measurement harness of this repository runs on
    // (`scripts/measure-demography.ts --seeds 1234,42,7,99,5,13`). One seed-year
    // is a place and a year, not a climate: a flood is four consecutive hours
    // over 14 mm/h, so whether a given seed's own year crosses that threshold is
    // luck, and the vocabulary is a claim about the world, not about the luck
    // (session 82: the sea's shelf moved seed 42's year and took its one flood
    // with it, while seed 13 kept one).
    for (const seed of [7, 42, 1234, 99, 5, 13]) {
      for (const e of simulateDays(seed, 0, 365)) wide.add(e.kind);
    }
    expect(wide.size).toBeGreaterThanOrEqual(5);
    for (const e of year) {
      expect(PHYSICAL_KINDS.has(e.kind), `unknown event kind ${e.kind}`).toBe(true);
      expect(e.severity).toBeGreaterThanOrEqual(0);
      expect(e.severity).toBeLessThanOrEqual(1);
      expect(Number.isFinite(Number(e.data.temperature ?? e.data.precipitation ?? 0))).toBe(true);
    }
  });

  it('only records what the weather field really does', () => {
    const spawn = spawnFor(11);
    const sim = blankSim(11);
    let previous = weatherCategory(weatherAt(11, 0, spawn.x, spawn.y, spawn.height));
    let observed = 0;
    for (let tick = 4; tick < WORLD.MINUTES_PER_DAY * 120; tick += 4) {
      const event = detectEvent(11, spawn, sim, tick);
      const now = weatherCategory(weatherAt(11, tick, spawn.x, spawn.y, spawn.height));
      if (event && ['rain', 'snow', 'storm', 'fog', 'clear'].includes(event.kind)) {
        observed++;
        if (event.kind === 'clear') expect(now).not.toBe('rain');
        if (event.kind === 'rain') expect(now).toBe('rain');
        if (event.kind === 'snow') expect(now).toBe('snow');
      }
      previous = now;
    }
    expect(observed).toBeGreaterThan(0);
    expect(previous).toBeDefined();
  });

  it('never repeats the same kind of event faster than its documented rate', () => {
    const events = simulateDays(5, 0, 120);
    const last: Record<string, number> = {};
    for (const e of events) {
      const at = Number((e.data.clock as { totalMinutes?: number } | undefined)?.totalMinutes ?? NaN);
      if (Number.isFinite(at) && last[e.kind] !== undefined) {
        expect(at - last[e.kind]).toBeGreaterThanOrEqual(60);
      }
      if (Number.isFinite(at)) last[e.kind] = at;
    }
  });

  it('advances the tick by the world speed and stops when paused', () => {
    const rt = createRuntime(worldRow(1));
    const start = rt.row.tick;
    rt.row.speed = 4;
    stepRuntime(rt);
    expect(rt.row.tick).toBeCloseTo(start + 4 * simMinutesPerTick(), 9);
    rt.row.paused = 1;
    stepRuntime(rt);
    expect(rt.row.tick).toBeCloseTo(start + 4 * simMinutesPerTick(), 9);
  });

  it('keeps a ten-minute day and a real walk: 25 real seconds to the simulated hour', () => {
    // The pace of the world is a parameter, and this is the parameter: one day
    // of the world costs REAL_SECONDS_PER_DAY of real time — ten minutes, so
    // one simulated hour costs 25 real seconds at 1× — whatever the tick
    // interval is, and the multiplier only changes how fast it is lived.
    expect(WORLD.REAL_SECONDS_PER_DAY).toBe(600);
    expect(WORLD.SIM_MINUTES_PER_REAL_SECOND).toBeCloseTo(1440 / 600, 12);
    expect(simMinutesPerTick()).toBeCloseTo(0.6, 12);
    expect(realSecondsPerDay()).toBeCloseTo(600, 6);

    // A day is ten real minutes, so one real second is 144 simulated ones, a
    // simulated day takes 600 real seconds and a simulated hour 25 real seconds.
    const ticksPerSecond = Math.round(1000 / tickIntervalMs());
    expect(ticksPerSecond * simMinutesPerTick() * 60).toBeCloseTo(144, 6);
    expect(WORLD.MINUTES_PER_DAY / (ticksPerSecond * simMinutesPerTick())).toBeCloseTo(600, 6);
    expect(WORLD.MINUTES_PER_HOUR / (ticksPerSecond * simMinutesPerTick())).toBeCloseTo(25, 6);

    // …and a body still crosses the ground at the pace of a person: 1.35 m of
    // world per REAL second, which is 21.6 px at the default zoom and 3.375
    // tiles of four metres in ten seconds. The two clocks agree because the
    // walk is calibrated in real seconds (`BODY.WALK_MPS_REAL`).
    const rt = createRuntime(worldRow(3));
    const before = rt.row.tick;
    for (let i = 0; i < ticksPerSecond * 10; i++) stepRuntime(rt);
    const simSeconds = (rt.row.tick - before) * 60;
    const realSeconds = simSeconds * (WORLD.REAL_SECONDS_PER_DAY / 86_400);
    expect(realSeconds).toBeCloseTo(10, 6);
    expect((BODY.WALK_MPS * simSeconds) / WORLD.TILE_METRES).toBeCloseTo(3.375, 6);
    expect(BODY.WALK_MPS * simSeconds).toBeCloseTo(BODY.WALK_MPS_REAL * realSeconds, 6);

    // The calendar rolls on the boundary of a simulated day, whatever the pace,
    // and it counts the days of *this* world: tick 0 is year 1, day 1, while the
    // planet's orbital position keeps its own epoch (what the season reads).
    // A civil day ends at the planet's own midnight, which is offset from the
    // epoch by the six hours of the genesis morning.
    const dusk = 100 * WORLD.MINUTES_PER_DAY - (WORLD.EPOCH_MINUTES % WORLD.MINUTES_PER_DAY) - 1 / 120;
    const beforeMidnight = worldTime(dusk);
    const afterMidnight = worldTime(dusk + 1 / 60);
    expect(beforeMidnight.dayOfYear).toBe(100);
    expect(afterMidnight.dayOfYear).toBe(101);
    // The planet's clock never jumps: the two readings are the same minutes,
    // counted in two ways.
    expect(afterMidnight.hour).toBe(0);
    expect(beforeMidnight.hour).toBe(23);
    expect(afterMidnight.totalMinutes - beforeMidnight.totalMinutes).toBeCloseTo(1 / 60, 9);
  });

  it('survives a save and reload with the same history and digest', () => {
    const rt = createRuntime(worldRow(9));
    for (let i = 0; i < 400; i++) stepRuntime(rt);
    const saved = prepareSave(rt);
    const reloaded = createRuntime(saved);
    expect(reloaded.sim).toEqual(rt.sim);
    expect(reloaded.row.tick).toBe(rt.row.tick);
    const before = stateDigest(rt.row, rt.sim, 10);
    const after = stateDigest(reloaded.row, reloaded.sim, 10);
    expect(after).toBe(before);
    expect(stateDigest({ ...rt.row, tick: rt.row.tick + 1 }, rt.sim, 10)).not.toBe(before);
    expect(stateDigest(rt.row, rt.sim, 11)).not.toBe(before);
  });

  it('carries a pregnancy through a save, and migrates a snapshot written before it', () => {
    const rt = createRuntime(worldRow(9));
    const mother = rt.sim.bodies.find((b) => b.sex === 'female')!;
    const conceived = rt.row.tick - 100 * WORLD.MINUTES_PER_DAY;
    mother.pregnant = { fatherId: null, conceivedAt: conceived, dueAt: conceived + BODY.GESTATION_DAYS * WORLD.MINUTES_PER_DAY };
    for (let i = 0; i < 20; i++) stepRuntime(rt);
    const saved = prepareSave(rt);
    const reloaded = createRuntime(saved);
    const back = reloaded.sim.bodies.find((b) => b.id === mother.id)!;
    expect(back.pregnant).toEqual(mother.pregnant);
    // What the sheet reads: the days of a pregnancy already carried.
    const view = bodiesView(reloaded).find((v) => v.id === mother.id)!;
    expect(view.pregnancyDays).toBeCloseTo(100, 0);
    expect(view.gestationDays).toBe(BODY.GESTATION_DAYS);

    // A snapshot written before growth and pregnancy were state is migrated,
    // not read as a half-object: the stature is derived, the pregnancy unknown.
    const legacy = JSON.parse(JSON.stringify(saved)) as WorldRow;
    const parsed = JSON.parse(legacy.sim_state) as SimState;
    for (const b of parsed.bodies) {
      const loose = b as unknown as Record<string, unknown>;
      delete loose.adultHeightM;
      delete loose.adultMassKg;
      delete loose.pregnant;
      delete loose.motherId;
      delete loose.nursingUntil;
    }
    legacy.sim_state = JSON.stringify(parsed);
    const migrated = createRuntime(legacy);
    expect(migrated.sim.bodies.length).toBe(parsed.bodies.length);
    for (const b of migrated.sim.bodies) {
      expect(b.adultHeightM).toBeGreaterThan(1.2);
      expect(b.adultMassKg).toBeGreaterThan(25);
      expect(b.pregnant).toBeNull();
    }
  });

  it('the band lives inside the tick and reaches the client', () => {
    const rt = createRuntime(worldRow(3));
    const start = bodiesView(rt);
    expect(start.length).toBeGreaterThan(0);
    // What a body is on the wire: a body, not an internal record.
    for (const v of start) {
      expect(typeof v.x).toBe('number');
      expect(typeof v.y).toBe('number');
      // A band is a population, children included: every body is a human body.
      expect(v.heightM).toBeGreaterThan(0.4);
      expect(v.heightM).toBeLessThan(2.1);
      expect(v.alive).toBe(true);
    }
    // Two and a half simulated hours at the server's own pace, whatever the
    // pace constant puts in one tick (150 simulated minutes).
    const steps = Math.round(150 / simMinutesPerTick());
    for (let i = 0; i < steps; i++) stepRuntime(rt);
    const now = bodiesView(rt);
    expect(now.length).toBe(start.length);
    // The band is not pinned: after two and a half simulated hours somebody has
    // walked somewhere, and everyone has a physiological state that is not the
    // starting one.
    const moved = now.some((v, i) => Math.hypot(v.x - start[i].x, v.y - start[i].y) > 0.5);
    expect(moved).toBe(true);
    expect(now.some((v) => Math.abs(v.coreC - 37) > 0.05)).toBe(true);
  });

  it('keeps the ground the band has eaten: in the state, in the digest, across a save', () => {
    const rt = createRuntime(worldRow(5));
    // The band's own foraging: nobody is told where to eat. Seventy-two
    // simulated minutes at the server's own pace (the same window the test has
    // always read, whatever the pace constant puts in one tick).
    const steps = Math.round(72 / simMinutesPerTick());
    for (let i = 0; i < steps; i++) stepRuntime(rt);
    const marks = rt.sim.foraged;
    expect(marks.length).toBeGreaterThan(0);
    for (const m of marks) {
      expect(Number.isInteger(m.x)).toBe(true);
      expect(Number.isInteger(m.y)).toBe(true);
      // A take is a share of what stands: never the whole patch, never nothing.
      expect(m.picked).toBeGreaterThan(0);
      expect(m.picked).toBeLessThanOrEqual(1);
      expect(m.at).toBeLessThanOrEqual(rt.row.tick);
    }
    // The same mark is not written twice for one tile: the index is by tile.
    const keys = marks.map((m) => `${m.x},${m.y}`);
    expect(new Set(keys).size).toBe(keys.length);

    const saved = prepareSave(rt);
    const reloaded = createRuntime(saved);
    expect(reloaded.sim.foraged).toEqual(marks);
    // The ground a body stands on is the ground the snapshot kept: the same feet
    // on the same tile sense the same patch after a reload.
    const body = reloaded.sim.bodies[0];
    const mine = reloaded.sim.foraged.find((m) => m.x === Math.round(body.x) && m.y === Math.round(body.y));
    if (mine) expect(reloaded.bodyWorld.pickedHere(mine.x, mine.y)).toBeCloseTo(rt.bodyWorld.pickedHere(mine.x, mine.y), 9);
    expect(stateDigest(reloaded.row, reloaded.sim, 10)).toBe(stateDigest(rt.row, rt.sim, 10));

    // A snapshot written before the ground could be eaten is a band that had
    // never eaten there: an empty list, never an invented past.
    const legacy = JSON.parse(JSON.stringify(saved)) as WorldRow;
    const parsed = JSON.parse(legacy.sim_state) as SimState;
    delete (parsed as unknown as Record<string, unknown>).foraged;
    legacy.sim_state = JSON.stringify(parsed);
    expect(createRuntime(legacy).sim.foraged).toEqual([]);
  });

  it('keeps the herds the band has taken from: in the state, in the digest, across a save', () => {
    const rt = createRuntime(worldRow(7));
    // A take is a fact the world keeps, written where the body layer writes it
    // (`takeHerd`), so the state carries one exactly as a day of hunting would.
    const at = rt.row.tick;
    rt.sim.herds.push({ cx: 2, cy: 3, at, taken: 0.25, kcal: 900 });
    expect(rt.sim.herds).toHaveLength(1);

    const saved = prepareSave(rt);
    const reloaded = createRuntime(saved);
    expect(reloaded.sim.herds).toEqual(rt.sim.herds);
    // The meal is part of what the world is: the digest covers it, so a replay
    // that lost the herd is a different world and says so.
    expect(stateDigest(reloaded.row, reloaded.sim, 10)).toBe(stateDigest(rt.row, rt.sim, 10));

    // A snapshot written before the band could take game is a world where it
    // never had: an empty list, never an invented past.
    const legacy = JSON.parse(JSON.stringify(saved)) as WorldRow;
    const parsed = JSON.parse(legacy.sim_state) as SimState;
    delete (parsed as unknown as Record<string, unknown>).herds;
    legacy.sim_state = JSON.stringify(parsed);
    expect(createRuntime(legacy).sim.herds).toEqual([]);
  });

  it('keeps the heaps the band has raised: in the state, in the digest, across a save', () => {
    const rt = createRuntime(worldRow(7));
    // A heap written where the body layer writes one (`addStructure`), so the
    // state carries it exactly as a finished errand would. It is matter the world
    // has moved, not the change of a derived field: the record is the fact.
    const body = rt.sim.bodies[0];
    const x = Math.round(body.x);
    const y = Math.round(body.y);
    const taken = [{ x: x + 1, y, kg: 1_200, depthM: 1_200 / (1300 * 16) }];
    const heap = {
      id: 'st1', kindId: 'concept-1', ruleId: 'rule-1', builderId: body.id,
      x, y, spanTiles: 1, heightM: 1.1, matterKg: 1_200, densityKgM3: 1300,
      material: 'soil' as const, taken, since: rt.row.tick,
    };
    rt.sim.structures.push(heap);
    expect(rt.sim.structures).toHaveLength(1);

    const saved = prepareSave(rt);
    const reloaded = createRuntime(saved);
    expect(reloaded.sim.structures).toHaveLength(1);
    expect(reloaded.sim.structures[0]).toMatchObject({
      id: 'st1', x, y, spanTiles: 1, matterKg: 1_200, material: 'soil',
    });
    // The hole the heap left is in the elevation field: opening a world that
    // carries a heap digs the ground the heap was raised from, once.
    expect(reloaded.sim.ground.some((g) => g.id === 'cut:st1')).toBe(true);
    // Reloading the reload is the same world: the cut is added once, never twice,
    // so a replay that opens the same snapshot twice is the same state.
    const again = createRuntime(prepareSave(reloaded));
    expect(stateDigest(again.row, again.sim, 10)).toBe(stateDigest(reloaded.row, reloaded.sim, 10));
    // The lee the snapshot kept is the lee the body layer reads: the heap is
    // handed in on the tick, not rebuilt from nothing.
    stepRuntime(reloaded);
    expect(reloaded.bodyWorld.structuresOf()).toEqual(reloaded.sim.structures);
    expect(reloaded.bodyWorld.builtShelterAt(x, y)).toBeGreaterThan(0);

    // A snapshot written before a hand could raise a heap is a band that never
    // did: an empty list, never an invented past.
    const legacy = JSON.parse(JSON.stringify(saved)) as WorldRow;
    const parsed = JSON.parse(legacy.sim_state) as SimState;
    delete (parsed as unknown as Record<string, unknown>).structures;
    legacy.sim_state = JSON.stringify(parsed);
    expect(createRuntime(legacy).sim.structures).toEqual([]);
  });

  it('has a spawn in the same green place at t=0', () => {
    const spawn = spawnFor(1);
    expect(['grassland', 'meadow', 'forest']).toContain(spawn.biome);
    expect(spawnFor(1)).toEqual(spawn);
  });

  it('keeps the ontology empty at t=0: no invented concept, no culture, no tool', () => {
    const rt = createRuntime(worldRow(1));
    const keys = Object.keys(rt.sim).sort();
    // Only physical state: weather memory, the water in the soil, the bodies of a
    // band with empty hands, and the journal of deliberations (empty: no model
    // has answered). No concept, no culture, no tool — the ontology has not been
    // born yet.
    // `codexHistory` is the archive of *ideas that have existed*, and at t=0 no
    // idea has: it is an empty list, which is the honest shape of a world whose
    // ontology has not been born. It holds history, never knowledge a body can
    // read.
    // `forcings` is the air no hand has pushed (empty) and `forceSeq` the counter
    // the hand's own acts are numbered by: a perturbation is physical state, and
    // a world nobody has touched has none of it. `ground` and `groundSeq` are the
    // same for the elevation field: no record means the planet's own ground, and
    // `fires` / `fireSeq` are the same for the burn — a world nobody has lit has
    // no front at all, because nothing in the engine starts one.
    // `policy` is the band's shared network at its first weights: a policy of
    // zero steps is a policy, not knowledge — every body proposes from it and the
    // first quiet hour any of them lives is what changes it.
    // `foraged` is the ground nobody has eaten yet: the biosphere at t=0 is the
    // one the seed grew, and a mark is the record of a meal, never of a plant.
    // `herds` is the same for the animals: the population is derived from the
    // seed, the cell and the minute (`herdAt`), so the state keeps no animal at
    // all — only the herds the band has taken from, and at t=0 none.
    // `talks` is the conversations *in force*, and at t=0 nobody has opened one:
    // an empty list, which is the honest shape of a band that has not yet stood
    // still long enough to speak to anybody.
    // `bandSkipped` is the same ledger seen from the other side: at t=0 the band
    // has been handed no time it did not live, so the debt is zero — a counter,
    // not a record of the world.
    // `camps` is the ground the band stands on, and at t=0 it is exactly one
    // place with no name and nobody but the people it was born with: geography,
    // not culture. A place is taken and left (session 89); it is never invented.
    // `structures` is the matter a body has lifted off the ground (session 124):
    // an empty list at t=0, because nothing has been raised. A heap is a physical
    // act recorded against the ground it came from, never a known object — its
    // kind is the label of the concept that raised it, and that concept does not
    // exist yet either.
    // `claims` is the ground the one place answers for (session 162): one disc
    // laid with the place itself, geography and not a declaration — nothing has
    // been taken from it and it names nobody an enemy. `conflicts` is the list
    // of grievances between places, and at t=0 there is only one place, so no
    // ground is shared and the list is empty until the world lives an occasion.
    // `peoples` is the group the band was born in (session 165): one people the
    // living bodies stand in, with the cause that is the band's own birth — a
    // group of bodies, not a culture: it has no name, no kind and no rule, and
    // a parting founds another only when the world measures the cause.
    // `accords` is the list of accords between two peoples (session 168): at
    // t=0 there is one people and no wrongs laid down, so it is empty.
    // `cohorts` is the list of distant grounds lived at the cohort clock (S7,
    // issue #13): at t=0 the world holds one ground, so nobody is distant and
    // the list is empty.
    expect(keys).toEqual([
      'accords', 'bandSkipped', 'bodies', 'camps', 'claims', 'codexHistory', 'cohorts', 'conflicts', 'fireSeq', 'fires', 'foraged',
      'forceSeq', 'forcings',
      'ground', 'groundSeq', 'herds', 'journal', 'lastBodyTick', 'lastEventAt', 'lastSampleTick',
      // `peopleConflicts` is the record of wrongs between two peoples: at t=0
      // there is one people and no take between two, so it is empty.
      'orderSeq', 'orders', 'peopleConflicts', 'peoples', 'policy',
      'prevCategory', 'prevTemp', 'prevWind', 'settlements', 'soil', 'structures', 'talks', 'wetRun',
    ]);
    expect(rt.sim.peoples).toHaveLength(1);
    expect(rt.sim.peoples[0]!.origin).toBe('born');
    expect(rt.sim.peopleConflicts).toEqual([]);
    expect(rt.sim.accords).toEqual([]);
    expect(rt.sim.bodies.every((b) => b.peopleId === rt.sim.peoples[0]!.id)).toBe(true);
    expect(rt.sim.camps).toHaveLength(1);
    expect(Object.keys(rt.sim.camps[0]!).sort()).toEqual(
      ['calmSince', 'id', 'regardedAt', 'sentAt', 'since', 'strainedSince', 'thinSince', 'until', 'x', 'y'],
    );
    // The place the band is born on is already a settlement: the ground was
    // measured and its footprint recorded with the level of every tile, and the
    // cause is that they were born there. No name, no type and no cost in the
    // engine: the record is the ground, the readings and the cause.
    expect(rt.sim.settlements).toHaveLength(1);
    const born = rt.sim.settlements[0]!;
    expect(born.id).toBe(rt.sim.camps[0]!.id);
    expect(born.campId).toBe(rt.sim.camps[0]!.id);
    expect(Object.keys(born).sort()).toEqual(
      ['because', 'by', 'campId', 'footprint', 'fromId', 'id', 'since', 'site', 'until', 'x', 'y'],
    );
    expect(born.because).toBe('born');
    expect(born.by).toBeNull();
    expect(born.fromId).toBeNull();
    expect(born.until).toBeNull();
    expect(born.site.water).toBe(true);
    expect(born.footprint.length).toBeGreaterThan(0);
    for (const tile of born.footprint) {
      expect(tile.level).toBe(rt.bodyWorld.tile(tile.x, tile.y).level);
    }
    expect(rt.sim.foraged).toEqual([]);
    expect(rt.sim.herds).toEqual([]);
    expect(rt.sim.fires).toEqual([]);
    expect(rt.sim.fireSeq).toBe(1);
    expect(rt.sim.ground).toEqual([]);
    expect(rt.sim.groundSeq).toBe(1);
    expect(rt.sim.codexHistory).toEqual([]);
    // A request for work is something a hand writes (session 149): a world nobody
    // has touched carries none, and the counter that numbers them starts at one.
    expect(rt.sim.orders).toEqual([]);
    expect(rt.sim.orderSeq).toBe(1);
    // The band is there, it is alive, it has nothing: no record, no word.
    expect(rt.sim.bodies.length).toBeGreaterThan(0);
    expect(rt.sim.bodies.every((b) => !b.cause)).toBe(true);
    // The container exists and is empty: no technique, no rule in force, no
    // measurement, and no lexeme. A named field is not a concept — the discipline
    // is that nothing is inside it.
    expect(rt.sim.bodies.every((b) => b.techniques.length === 0)).toBe(true);
    expect(rt.sim.bodies.every((b) => b.lexicon.length === 0)).toBe(true);
    expect(rt.sim.bodies.every((b) => b.effects.length === 0)).toBe(true);
    expect(rt.sim.bodies.every((b) => Object.keys(b.baselines).length === 0)).toBe(true);
    expect(JSON.stringify(rt.sim)).not.toMatch(/"(conceptId|ruleId|signature|lexeme)"|"word":"[^"]+"/);
  });
});

describe('the speed ladder and the band at warp', () => {
  it('offers every doubling up to 524288×', () => {
    expect(WORLD.MAX_SPEED).toBe(524288);
    expect(WORLD.SPEED_PRESETS[0]).toBe(1);
    expect(WORLD.SPEED_PRESETS[WORLD.SPEED_PRESETS.length - 1]).toBe(WORLD.MAX_SPEED);
    for (let i = 1; i < WORLD.SPEED_PRESETS.length; i++) {
      expect(WORLD.SPEED_PRESETS[i]).toBe(WORLD.SPEED_PRESETS[i - 1] * 2);
    }
  });

  it('stores the top of the ladder as the fastest rung this host can live', () => {
    const rt = createRuntime({ ...worldRow(11), speed: WORLD.MAX_SPEED });
    expect(rt.row.speed).toBe(maxLiveSpeed());
    expect(rt.row.speed).toBe(16);
    expect(rt.row.speed).toBeLessThan(WORLD.MAX_SPEED);
  });

  it('refuses to run the calendar ahead of the band, even if the speed is forced', () => {
    // The stored speed is clamped on the way in; the tick is clamped again, so a
    // snapshot written before the correction, or a longer tick interval, cannot
    // hand the calendar a minute the band did not live.
    const rt = createRuntime(worldRow(11));
    rt.row.speed = WORLD.MAX_SPEED;
    const askedFrom = rt.row.tick;
    stepRuntime(rt);
    expect(rt.row.tick - askedFrom).toBeCloseTo(WORLD.BAND_MINUTES_PER_TICK, 9);
    expect(rt.sim.bandSkipped).toBe(0);
    expect(rt.sim.lastBodyTick).toBeCloseTo(rt.row.tick, 9);
  });

  it('answers the ladder with the fastest rung the host can actually live', () => {
    const fastest = maxLiveSpeed();
    expect(WORLD.SPEED_PRESETS).toContain(fastest);
    // What it lives in a tick fits the band's budget, and the next rung up does
    // not: that is what makes the answer honest rather than approximate.
    expect(fastest * simMinutesPerTick()).toBeLessThanOrEqual(WORLD.BAND_MINUTES_PER_TICK + 1e-9);
    const next = WORLD.SPEED_PRESETS[WORLD.SPEED_PRESETS.indexOf(fastest) + 1];
    if (next != null) expect(next * simMinutesPerTick()).toBeGreaterThan(WORLD.BAND_MINUTES_PER_TICK);
    // At the default interval and the ten-minute day that is 16× (9.6 minutes
    // a tick), and it is what 524288× is stored as.
    expect(fastest).toBe(16);
  });

  it('never ages a body through time the world did not live', () => {
    // The bug the user saw as "nobody is ever born": the calendar ran 30 years
    // while the band lived 11 days, and ages, pregnancies and old age were read
    // off the calendar. The lived clock is the one clock, so a body's age can
    // only move by the minutes it was actually stepped through.
    const rt = createRuntime(worldRow(13));
    rt.row.speed = WORLD.MAX_SPEED;
    const ages = rt.sim.bodies.map((b) => rt.row.tick - b.bornAt);
    const ticks = 25;
    for (let i = 0; i < ticks; i++) stepRuntime(rt);
    const lived = rt.row.tick - rt.sim.lastBodyTick;
    expect(Math.abs(lived)).toBeLessThan(1e-6);
    for (let i = 0; i < rt.sim.bodies.length; i++) {
      const grew = (rt.row.tick - rt.sim.bodies[i].bornAt) - ages[i];
      expect(grew).toBeGreaterThan(0);
      expect(grew).toBeLessThanOrEqual(ticks * WORLD.BAND_MINUTES_PER_TICK + 1e-6);
    }
  });

  it('skips nothing at 1×, where the band can live every minute', () => {
    const rt = createRuntime(worldRow(5));
    for (let i = 0; i < 10; i++) stepRuntime(rt);
    expect(rt.sim.bandSkipped).toBe(0);
    expect(rt.sim.lastBodyTick).toBeCloseTo(rt.row.tick, 6);
  });

  it('publishes the band clock, and a fast-forward that costs it nothing', () => {
    const rt = createRuntime(worldRow(5));
    const fresh = publicWorld(rt.row, rt.spawn, rt.sim);
    expect(fresh.band).toEqual({ atMinutes: rt.sim.lastBodyTick, lagMinutes: 0, skippedMinutes: 0 });
    rt.row.speed = WORLD.MAX_SPEED;
    stepRuntime(rt);
    const warp = publicWorld(rt.row, rt.spawn, rt.sim) as { band: { atMinutes: number; lagMinutes: number; skippedMinutes: number } };
    // The band is not behind the calendar, because the calendar did not go on
    // without it: no minute is skipped at any rung of the ladder.
    expect(warp.band.skippedMinutes).toBe(0);
    expect(warp.band.lagMinutes).toBe(0);
    expect(warp.band.atMinutes).toBeCloseTo(rt.row.tick, 6);
  });

  it('survives a reload of a snapshot written before the counter existed', () => {
    const row = worldRow(5);
    const rt = createRuntime({ ...row, sim_state: JSON.stringify({ prevCategory: 'clear', prevTemp: 12, prevWind: 1, lastBodyTick: 42 }) });
    expect(rt.sim.bandSkipped).toBe(0);
  });
});
