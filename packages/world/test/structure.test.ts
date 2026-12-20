import { describe, expect, it } from 'vitest';
import {
  BODY, BodyWorld, MATERIALS, ONTOLOGY, STRUCTURE, WORLD, canRaise, cutShiftOf, decide, environmentFor, energyFraction, factsOfBody,
  fatCapacity, findSpawn, fireTechniques, glycogenCapacity, groundDeltaAt, heightAt, heightWith, interpretClaim, matterAvailableKg,
  heapBaseM, heapLabourKcal, labourKcalOf, leeIn, leePaysForItsHours, metabolize, normalizeStructure, planStructure, proposeFromHistory, shelterIn,
  shelterIndexOf, shelterOf, spawnBand, stepBodies, structureHeightM, structureShelterAt, waterCapacity, waterFraction,
  windPaysForALee,
  workMinutesFor,
  type BodyEvent, type ClaimContext, type FactSheet, type Structure, type Technique, type Tile,
} from '../src';

/**
 * The construction capability (unit 3 of the real-world programme).
 *
 * What is proven here, in the order the world does it:
 *
 *  1. a rule that raises matter is a rule the interpreter accepts — and one that
 *     asks for a heap the planet cannot carry, or names a record the body layer
 *     does not know, is refused;
 *  2. the matter is *taken*, tile by tile, in the amount that tile's own earth
 *     can give, and never conjured;
 *  3. the height is a heap's — a cone on its own base, capped by the angle of
 *     repose — so the same mass stands as the same cone wherever its rule
 *     claimed the ground, and the cone holds the kilograms that were lifted;
 *  4. the lee is the best windbreak standing there and never a sum, and it falls
 *     off with distance, so a body two steps downwind is still covered and one
 *     across the meadow is not;
 *  5. the ground refuses what physics refuses: water, a face too steep to hold a
 *     heap, an islet with nothing to take, ground already built on;
 *  6. the raised heap really warms a body: `local().shelter` reads it,
 *     `environmentFor` passes it on, and `metabolize` loses measurably less heat
 *     in its lee than in the same air without it;
 *  7. a body that holds such a rule takes the errand on, spends its own hours on
 *     it, and the heap is in the world when the hours are done;
 *  8. it is state: the same seed and the same act raise the same heap, and a
 *     record from an older build is re-derived rather than invented.
 *
 * Nothing here names a hut, a wall, a house or a granary: the tests hold one
 * physical act and the consequences the earth gives it.
 */

const SEED = 1234;
const spawn = findSpawn(SEED);
/** Mid-morning of the world's first day: a body is not asleep and not cold. */
const TICK = 600;

function claim(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    kind: 'raising',
    label: '',
    when: { fact: 'air.temperature', op: 'lt', value: 60 },
    then: [{ op: 'create', record: 'structure', matterKg: 600, spanTiles: 1 }],
    cost: [{ target: 'energyKcal', amount: 40 }],
    ...over,
  };
}

function ctx(over: Partial<ClaimContext> = {}): ClaimContext {
  return { id: 'claim-1', agent: 'b-1', tick: TICK, place: { x: 10, y: 10 }, via: 'model', known: [], ...over };
}

/** A technique that raises a heap, built the way the world builds one. */
function raiser(over: Record<string, unknown> = {}, id = 'claim-1'): Technique {
  const verdict = interpretClaim(claim(over), ctx({ id }));
  expect(verdict.reason).toBeNull();
  return verdict.technique!;
}

/** The ground as `planStructure` reads it: the one `world.tile`. */
function groundOf(world: BodyWorld): { tile(x: number, y: number): Tile } {
  return { tile: (x, y) => world.tile(x, y) };
}

/**
 * The most open dry, gentle tiles near the spawn: ground a heap can really stand
 * on and a windbreak rule really fires over.
 *
 * Ordered by shelter, then by a fixed order, so the scan is deterministic (every
 * run stands on the same ground) and the tiles are at least `apart` tiles from
 * each other, so two of them are two places and not one.
 */
function openTiles(world: BodyWorld, count: number, apart = 6): Array<{ x: number; y: number }> {
  const found: Array<{ x: number; y: number; shelter: number }> = [];
  for (let dy = -12; dy <= 12; dy++) {
    for (let dx = -12; dx <= 12; dx++) {
      const x = Math.round(spawn.x) + dx;
      const y = Math.round(spawn.y) + dy;
      const t = world.tile(x, y);
      if (t.water || t.slope > STRUCTURE.MAX_SLOPE) continue;
      found.push({ x, y, shelter: world.local(x, y).shelter });
    }
  }
  found.sort((a, b) => a.shelter - b.shelter || a.y - b.y || a.x - b.x);
  const out: Array<{ x: number; y: number }> = [];
  for (const t of found) {
    if (out.length >= count) break;
    if (out.every((o) => Math.hypot(o.x - t.x, o.y - t.y) >= apart)) out.push({ x: t.x, y: t.y });
  }
  if (out.length < count) throw new Error('no dry gentle ground near the spawn');
  return out;
}

/** The one most open tile: the ground the lee tests measure a heap on. */
function flatDry(world: BodyWorld): { x: number; y: number } {
  return openTiles(world, 1)[0];
}

/**
 * A body of the band standing on a tile, with the stores a living body has.
 *
 * It lives where it stands unless a test says otherwise, so the place it holds
 * and the ground it is standing on are the same place: a fixture whose home was
 * the spawn while the body stood twelve tiles away would be testing two places
 * at once.
 */
function standing(world: BodyWorld, x: number, y: number) {
  const body = spawnBand(SEED, spawn, TICK, world)[0];
  body.x = x;
  body.y = y;
  body.homeX = x;
  body.homeY = y;
  body.waterL = waterCapacity(body);
  body.energyKcal = glycogenCapacity(body);
  body.fatKcal = fatCapacity(body);
  body.fatigue = 0;
  body.coreC = BODY.TARGET_CORE_C;
  body.action = 'idle';
  body.actionUntil = TICK;
  body.engaged = false;
  body.crowding = 0;
  return body;
}

describe('a rule that raises matter is data, and the interpreter is its only meaning', () => {
  it('accepts a heap in the closed vocabulary and keeps its provenance', () => {
    const verdict = interpretClaim(claim(), ctx());
    expect(verdict.reason).toBeNull();
    const technique = verdict.technique!;
    expect(technique.rule.then).toEqual([{ op: 'create', record: 'structure', matterKg: 600, spanTiles: 1 }]);
    expect(technique.rule.origin).toEqual({ agent: 'b-1', tick: TICK, place: { x: 10, y: 10 }, via: 'model' });
    expect(canRaise([technique])).toBe(true);
  });

  it('refuses a heap the planet could not carry or a record nothing can raise', () => {
    // More matter than a pair of hands moves in a day: the bounds are physical.
    expect(interpretClaim(claim({ then: [{ op: 'create', record: 'structure', matterKg: 50_000, spanTiles: 1 }] }), ctx()).reason)
      .toBe('effect');
    // A footprint no heap has.
    expect(interpretClaim(claim({ then: [{ op: 'create', record: 'structure', matterKg: 600, spanTiles: 9 }] }), ctx()).reason)
      .toBe('effect');
    // No cultural noun reaches the engine: `hut` is not a record the body layer
    // knows, and a claim that creates one would do nothing.
    expect(interpretClaim(claim({ then: [{ op: 'create', record: 'hut', matterKg: 600, spanTiles: 1 }] }), ctx()).reason)
      .toBe('effect');
    // A rule that only spends is a sentence, not an act.
    expect(interpretClaim(
      claim({ then: [{ op: 'consume', target: 'energyKcal', amount: 40 }] }), ctx(),
    ).reason).toBe('no-effect');
  });
});

describe('the matter is taken from the ground, never conjured', () => {
  it('gives what each material really gives: rock more than soil, peat far less', () => {
    const world = new BodyWorld(SEED);
    const base = world.tile(Math.round(spawn.x), Math.round(spawn.y));
    const gives = (material: Tile['material']): number => matterAvailableKg({ ...base, material });
    expect(gives('rock')).toBeGreaterThan(gives('soil'));
    expect(gives('soil')).toBeGreaterThan(gives('peat'));
    expect(gives('snow')).toBeLessThan(gives('soil'));
    // The depth is the parameter, the area is the tile's, the density is the
    // earth's: no other number enters.
    expect(gives('rock')).toBeCloseTo(MATERIALS.rock.massKgPerM3 * 16 * STRUCTURE.TAKE_DEPTH_M, 6);
  });

  it('writes a ledger of what each tile gave, summing to exactly the mass it holds', () => {
    const world = new BodyWorld(SEED);
    const at = flatDry(world);
    const technique = raiser({ then: [{ op: 'create', record: 'structure', matterKg: 1_500, spanTiles: 1 }] });
    const plan = planStructure(groundOf(world), [], technique, 'b-1', at.x, at.y, TICK);
    expect(plan.refusal).toBeNull();
    const structure = plan.structure!;
    expect(structure.matterKg).toBe(1_500);
    expect(structure.taken.length).toBeGreaterThan(0);
    const taken = structure.taken.reduce((sum, p) => sum + p.kg, 0);
    expect(taken).toBeCloseTo(1_500, 6);
    // No tile gives more than its own earth could: the ledger is bounded by the
    // ground, tile by tile.
    for (const part of structure.taken) {
      expect(part.kg).toBeLessThanOrEqual(matterAvailableKg(world.tile(part.x, part.y)) + 1e-9);
    }
    // It stands where it was ordered, and it belongs to the idea that ordered it.
    expect(structure.x).toBe(at.x);
    expect(structure.y).toBe(at.y);
    expect(structure.kindId).toBe(technique.concept.id);
    expect(structure.ruleId).toBe(technique.rule.id);
    expect(structure.builderId).toBe('b-1');
  });
});

describe('a heap stands in a cone on its own base', () => {
  /** The volume of the cone the two numbers describe, in m³. */
  const coneVolume = (kg: number, density: number): number => {
    const base = heapBaseM(kg, density);
    const h = structureHeightM(kg, density);
    const r = base / 2;
    return (Math.PI / 3) * r * r * h;
  };

  it('holds the mass it was raised from: the cone is the earth, not a shape', () => {
    const density = MATERIALS.soil.massKgPerM3;
    for (const kg of [400, 1_500, 4_000, STRUCTURE.MATTER_MAX_KG]) {
      expect(coneVolume(kg, density)).toBeCloseTo(kg / density, 6);
    }
  });

  it('does not depend on the ground the rule claimed', () => {
    // The earth does not know about claims: the same mass stands the same in the
    // middle of a one-tile claim and of a nine-tile one. Before session 143 the
    // claimed footprint was read as the heap's own base, so the same earth asked
    // for over three tiles spread into a five-centimetre pancake.
    const density = MATERIALS.soil.massKgPerM3;
    const h = structureHeightM(STRUCTURE.MATTER_MAX_KG, density);
    const base = heapBaseM(STRUCTURE.MATTER_MAX_KG, density);
    // 9.6 t of soil on its own base: a metre and a half on four and a bit metres.
    expect(h).toBeCloseTo(1.5, 1);
    expect(base).toBeGreaterThan(4);
    expect(base).toBeLessThan(5);
    // A plan of that rule, over three tiles or one, carries the same geometry.
    const world = new BodyWorld(SEED);
    const at = flatDry(world);
    const one = planStructure(
      groundOf(world), [],
      raiser({ then: [{ op: 'create', record: 'structure', matterKg: STRUCTURE.MATTER_MAX_KG, spanTiles: 1 }] }),
      'b-1', at.x, at.y, TICK,
    ).structure!;
    const three = planStructure(
      groundOf(world), [],
      raiser({ then: [{ op: 'create', record: 'structure', matterKg: STRUCTURE.MATTER_MAX_KG, spanTiles: 3 }] }),
      'b-2', at.x, at.y, TICK,
    ).structure!;
    expect(three.spanTiles).toBe(3);
    expect(three.heightM).toBeCloseTo(one.heightM, 9);
  });

  it('grows with the mass and is capped by the angle of repose and by the ceiling', () => {
    const density = MATERIALS.soil.massKgPerM3;
    expect(structureHeightM(600, density)).toBeGreaterThan(0);
    expect(structureHeightM(1_200, density)).toBeGreaterThan(structureHeightM(600, density));
    for (const kg of [400, 4_000, 9_600]) {
      const h = structureHeightM(kg, density);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThanOrEqual(STRUCTURE.MAX_HEIGHT_M);
    }
    // A heap of snow fills a far larger cone for the same kilograms, because the
    // bulk it fills is not the bulk it weighs.
    expect(structureHeightM(2_000, MATERIALS.snow.massKgPerM3))
      .toBeGreaterThan(structureHeightM(2_000, MATERIALS.soil.massKgPerM3));
  });
});

describe('the lee is the best windbreak there, and never a sum', () => {
  const heap = (over: Partial<Structure> = {}): Structure => ({
    id: 's1', kindId: 'k', ruleId: 'r', builderId: 'b-1', x: 0, y: 0, spanTiles: 1,
    heightM: 1.4, matterKg: 9_600, densityKgM3: MATERIALS.soil.massKgPerM3, material: 'soil',
    taken: [], since: TICK, savedKcal: 0,
    ...over,
  });

  it('breaks the full cover of its height inside the footprint and nothing far away', () => {
    const tall = heap({ heightM: STRUCTURE.FULL_SHELTER_M });
    expect(shelterOf(tall, 0, 0)).toBeCloseTo(1, 6);
    // Two low mounds do not add up to a wall.
    const low = heap({ heightM: STRUCTURE.FULL_SHELTER_M / 2 });
    expect(structureShelterAt([low, low], 0, 0)).toBeCloseTo(0.5, 6);
    expect(structureShelterAt([low, low], 0, 0)).toBeCloseTo(structureShelterAt([low], 0, 0), 9);
  });

  it('falls off with distance and is gone beyond its reach', () => {
    const tall = heap({ heightM: STRUCTURE.FULL_SHELTER_M });
    const near = shelterOf(tall, 1, 0);
    const far = shelterOf(tall, 2, 0);
    expect(near).toBeGreaterThan(far);
    expect(far).toBeGreaterThan(0);
    expect(shelterOf(tall, STRUCTURE.REACH_TILES + 2, 0)).toBe(0);
    // Downwind is the same as upwind: a heap breaks the wind on both sides.
    expect(shelterOf(tall, -1, 0)).toBeCloseTo(near, 9);
  });
});

describe('the lee is found without reading every heap in the world', () => {
  /** A deterministic scatter of heaps over a patch, the way a long-lived band leaves them. */
  function scatter(count: number): Structure[] {
    let state = 0x2f6e2b1;
    const next = (): number => {
      state = (state * 1_664_525 + 1_013_904_223) >>> 0;
      return state / 0x1_0000_0000;
    };
    const out: Structure[] = [];
    for (let i = 0; i < count; i++) {
      out.push({
        id: `s${i}`, kindId: 'k', ruleId: 'r', builderId: 'b-1',
        x: Math.round((next() - 0.5) * 220),
        y: Math.round((next() - 0.5) * 220),
        spanTiles: 1 + Math.floor(next() * 3),
        heightM: 0.3 + next() * (STRUCTURE.MAX_HEIGHT_M - 0.3),
        matterKg: 400 + Math.round(next() * 9_000),
        densityKgM3: MATERIALS.soil.massKgPerM3,
        material: 'soil', taken: [], since: TICK, savedKcal: 0,
      });
    }
    return out;
  }

  it('answers the same lee as the full walk, tile for tile, and a heap raised later is found too', () => {
    const heaps = scatter(600);
    const index = shelterIndexOf(heaps);
    let standing = 0;
    for (let y = -80; y <= 80; y++) {
      for (let x = -80; x <= 80; x++) {
        const walked = structureShelterAt(heaps, x, y);
        expect(shelterIn(index, x, y)).toBe(walked);
        // The same lee with the heap kept, so a warmth can be booked on the mass
        // that broke the wind: the two reads agree tile for tile.
        const lee = leeIn(index, x, y);
        expect(lee ? lee.shelter : 0).toBe(walked);
        if (walked > 0) standing++;
      }
    }
    // The patch really does hold tiles in a lee: an equality over zeroes proves nothing.
    expect(standing).toBeGreaterThan(500);

    // A heap the band raises now is appended to the very list the state holds,
    // and the index picks it up from where it stopped: no rebuild, no miss.
    const raised: Structure = { ...heaps[0], id: 'fresh', x: 0, y: 0, spanTiles: 1, heightM: STRUCTURE.FULL_SHELTER_M };
    heaps.push(raised);
    expect(shelterIn(shelterIndexOf(heaps), raised.x, raised.y)).toBeCloseTo(1, 6);
    expect(shelterIn(shelterIndexOf(heaps), raised.x, raised.y))
      .toBe(structureShelterAt(heaps, raised.x, raised.y));
  });

  it('is the lee the body layer reads, through `setStructures` and `addStructure`', () => {
    const heaps = scatter(200);
    const world = new BodyWorld(SEED);
    world.setStructures(heaps);
    for (let y = -60; y <= 60; y += 3) {
      for (let x = -60; x <= 60; x += 3) {
        expect(world.builtShelterAt(x, y)).toBe(structureShelterAt(heaps, x, y));
      }
    }
    const extra: Structure = { ...heaps[0], id: 'added', x: 20, y: 20, spanTiles: 1, heightM: STRUCTURE.FULL_SHELTER_M };
    world.addStructure(extra);
    expect(world.builtShelterAt(20, 20)).toBeCloseTo(1, 6);
    expect(world.builtShelterAt(20, 20)).toBe(structureShelterAt(world.structuresOf(), 20, 20));
  });
});

describe('the ground refuses what physics refuses', () => {
  it('will not stand a heap in water, on a face, on an islet or on itself', () => {
    const world = new BodyWorld(SEED);
    const technique = raiser();
    const at = flatDry(world);
    const dry = world.tile(at.x, at.y);
    const under = (over: Partial<Tile>): { tile(x: number, y: number): Tile } => ({
      tile: () => ({ ...dry, ...over }),
    });

    // Standing water holds no heap.
    expect(planStructure(under({ water: { kind: 'lake', surface: dry.height, depth: 0.4 } }), [], technique, 'b-1', at.x, at.y, TICK).refusal)
      .toBe('water');
    // A face steeper than loose earth can lie on sheds it.
    expect(planStructure(under({ slope: STRUCTURE.MAX_SLOPE + 0.2 }), [], technique, 'b-1', at.x, at.y, TICK).refusal)
      .toBe('steep');
    // An islet: the footprint is dry, the ring around it is water, and the mass
    // is more than the one tile under the hands can give, whatever it is made of.
    const islet: { tile(x: number, y: number): Tile } = {
      tile: (x, y) => (x === at.x && y === at.y ? dry : { ...dry, x, y, water: { kind: 'sea', surface: dry.height, depth: 1 } }),
    };
    const heavy = raiser({ then: [{ op: 'create', record: 'structure', matterKg: STRUCTURE.MATTER_MAX_KG, spanTiles: 1 }] }, 'claim-heavy');
    expect(matterAvailableKg(dry)).toBeLessThan(STRUCTURE.MATTER_MAX_KG);
    expect(planStructure(islet, [], heavy, 'b-1', at.x, at.y, TICK).refusal).toBe('no-matter');
    // Two heaps do not stand on one ground.
    const first = planStructure(groundOf(world), [], technique, 'b-1', at.x, at.y, TICK).structure!;
    expect(planStructure(groundOf(world), [first], technique, 'b-2', at.x, at.y, TICK).refusal).toBe('occupied');
    // A step away there is room.
    expect(planStructure(groundOf(world), [first], technique, 'b-2', at.x + 3, at.y, TICK).refusal).not.toBe('occupied');
  });
});

describe('a raised heap is a windbreak the body layer reads', () => {
  it('warms a body standing in its lee: the same air, less heat lost', () => {
    const world = new BodyWorld(SEED);
    const at = flatDry(world);
    const body = standing(world, at.x, at.y);
    // The ground's own lee, before any hand has raised anything.
    const groundLee = world.local(at.x, at.y).shelter;
    const technique = raiser({ then: [{ op: 'create', record: 'structure', matterKg: STRUCTURE.MATTER_MAX_KG, spanTiles: 1 }] });
    const plan = planStructure(groundOf(world), [], technique, body.id, at.x, at.y, TICK);
    expect(plan.refusal).toBeNull();
    world.addStructure(plan.structure!);

    // The senses read the heap: the lee is at least the heap's own cover.
    expect(world.local(at.x, at.y).shelter).toBeGreaterThan(groundLee);
    expect(world.builtShelterAt(at.x, at.y)).toBeGreaterThan(0);

    const air = environmentFor(world, body, TICK);
    // The heap is the one that wins the lee here, so the warmth can be booked on
    // it: an environment that could not name the heap could not measure it.
    expect(air.leeId).toBe(world.structuresOf()[0].id);
    expect(air.builtShelter).toBeGreaterThan(0);
    // A hard half-hour: cold, windy and damp enough that the lee matters, and
    // short enough that both bodies are still alive when it is over. The hour
    // has to be one a body survives: a body that dies of the cold books no
    // warmth (see the `body.cause` return in `metabolize`), so a test that froze
    // its subject would measure the morgue and not the heap.
    const sheltered = { ...air, windSpeed: 8, airC: 6, wetness: 0.15 };
    // The same half-hour, the same body, the same air: only the heap differs.
    const open = { ...sheltered, shelter: groundLee, wildShelter: groundLee, builtShelter: 0, leeId: null };
    const inLee = { ...sheltered };

    const a = JSON.parse(JSON.stringify(body));
    const b = JSON.parse(JSON.stringify(body));
    const openOut = metabolize(a, open, 30);
    const leeOut = metabolize(b, inLee, 30);
    expect(a.cause).toBeNull();
    expect(b.cause).toBeNull();
    // The heap is not decoration: a body that stood in its lee holds more of its
    // heat than one that stood in the same wind without it.
    expect(b.coreC).toBeGreaterThan(a.coreC + 0.1);
    // And the warmth the step booked on the heap is the heap's: the dry loss the
    // same body would have suffered on the same ground with the heap taken out,
    // less the loss it really suffered. Without a heap there is nothing to book.
    expect(leeOut.leeKcal).toBeGreaterThan(0);
    expect(openOut.leeKcal).toBe(0);
    // A wood that already breaks more of the wind than the heap credits the heap
    // with less: the measurement is the difference, never the whole lee.
    const underWood = JSON.parse(JSON.stringify(body));
    expect(metabolize(underWood, { ...sheltered, wildShelter: 0.9 }, 30).leeKcal)
      .toBeLessThan(leeOut.leeKcal);
  });
});

describe('a body that holds such a rule raises the heap, and its own hours finish it', () => {
  it('takes the errand on when the rule fires, and the matter is standing when the hours are done', () => {
    const world = new BodyWorld(SEED);
    const at = flatDry(world);
    const body = standing(world, at.x, at.y);
    const technique = raiser({ then: [{ op: 'create', record: 'structure', matterKg: 600, spanTiles: 1 }] });
    body.techniques.push(technique);
    expect(energyFraction(body)).toBeGreaterThan(0.7);

    // The rule fires on a world-fact and pays its price; what it *would* raise is
    // in the firing, read by the errand builder. A second copy of the record is
    // used here so the cooldown it pays does not muzzle the body's own decision.
    const probe = raiser({}, 'claim-probe');
    const probeHost = standing(world, at.x, at.y);
    probeHost.techniques.push(probe);
    const fired = fireTechniques(probeHost, {
      'body.water': 0.9, 'body.energy': 0.95, 'body.fatigue': 0, 'body.warmth': 0.7, 'body.coreC': 37,
      'body.injury': 0, 'body.health': 1, 'body.distress': 0, 'body.fear': 0,
      'air.temperature': 12, 'air.precipitation': 0, 'air.windSpeed': 3, 'air.daylight': 0.8,
      'ground.food': 0.5, 'ground.shelter': 0.1, 'ground.water': 1, 'self.others': 0,
    } as FactSheet, TICK);
    expect(fired.find((f) => f.creates > 0)?.creates).toBe(600);
    expect(workMinutesFor(600)).toBeGreaterThan(0);

    decide(world, body, TICK, [body]);
    expect(body.raising).not.toBeNull();
    const errand = body.raising!;
    expect(errand.minutes).toBeCloseTo(workMinutesFor(600), 6);
    expect(body.action).toBe('build');

    // The body works the errand at its own pace until the minutes are paid.
    const events: BodyEvent[] = [];
    let tick = TICK;
    for (let i = 0; i < 20 && world.structuresOf().length === 0; i++) {
      tick += 10;
      events.push(...stepBodies(world, [body], tick, 10));
    }
    const built = events.filter((e) => e.kind === 'structure');
    expect(built).toHaveLength(1);
    const data = built[0].data as Record<string, unknown>;
    expect(data.matterKg).toBe(600);
    expect(data.spanTiles).toBe(1);
    expect(typeof data.heightM).toBe('number');
    expect(typeof data.kindId).toBe('string');
    expect(data.kindId).toBe(technique.concept.id);
    expect(data.ruleId).toBe(technique.rule.id);
    // The heap is in the world, on the ground the body chose, and only once.
    expect(world.structuresOf()).toHaveLength(1);
    const heap = world.structuresOf()[0];
    expect(heap.matterKg).toBe(600);
    expect(heap.builderId).toBe(body.id);
    expect(world.local(heap.x, heap.y).shelter).toBeGreaterThan(0);
    // The errand is over: the body is not still carrying it.
    expect(body.raising).toBeNull();
  });

  it('raises the heap on the ground it is cold on, a few steps from where it stands', () => {
    const world = new BodyWorld(SEED);
    const at = flatDry(world);
    const technique = raiser({ then: [{ op: 'create', record: 'structure', matterKg: STRUCTURE.MATTER_MAX_KG, spanTiles: 1 }] }, 'claim-here');
    const body = standing(world, at.x, at.y);
    // Its place — the camp — is somewhere else: the heap is the answer to the
    // cold at its feet, not a work trip home (moving it to the camp was measured
    // and rejected: it killed the band, session 143).
    body.homeX = at.x + 40;
    body.homeY = at.y + 40;
    body.techniques.push(technique);
    expect(world.local(body.x, body.y).shelter).toBeLessThan(BODY.SHELTER_MIN);

    decide(world, body, TICK, [body]);
    expect(body.raising).not.toBeNull();
    const errand = body.raising!;
    // The rings around where it stands: a stride or three, never the camp.
    expect(Math.hypot(errand.x - body.x, errand.y - body.y)).toBeLessThanOrEqual(3.5);
    expect(Math.hypot(errand.x - body.homeX, errand.y - body.homeY)).toBeGreaterThan(3.5);
    // Nothing is standing yet: the hours have not been paid.
    expect(world.structuresOf()).toHaveLength(0);
  });

  it('breaks the wind over the ground it stands on, whatever ground the rule claimed', () => {
    const world = new BodyWorld(SEED);
    const at = flatDry(world);
    for (const spanTiles of [1, 2, 3] as const) {
      const heap = planStructure(
        groundOf(world), [],
        raiser({ then: [{ op: 'create', record: 'structure', matterKg: STRUCTURE.MATTER_MAX_KG, spanTiles }] }, `claim-span-${spanTiles}`),
        'b-1', at.x, at.y, TICK,
      ).structure!;
      // A windbreak that breaks no wind is not a windbreak: `shelterOf` weighs the
      // lee by the height the heap really stands, and the slab geometry put 9.6 t
      // asked for over three tiles 15 cm high — a disc metres wide that sheltered
      // nobody, so the rule fired again on the next windy morning and the band
      // carpeted the spawn with them (session 143: the shipped world carried 122
      // heaps for 17 bodies, 119 of them under 30 cm).
      expect(heap.heightM).toBeGreaterThan(1);
      expect(structureShelterAt([heap], at.x, at.y)).toBeGreaterThanOrEqual(BODY.SHELTER_MIN);
    }
  });

  it('still raises where the ground is only covered by the wild, not by a heap', () => {
    const world = new BodyWorld(SEED);
    const at = flatDry(world);
    const snowy = raiser({ then: [{ op: 'create', record: 'structure', matterKg: STRUCTURE.MATTER_MAX_KG, spanTiles: 1 }] }, 'claim-wild');
    const body = standing(world, at.x, at.y);
    body.techniques.push(snowy);
    // Wild cover is not a reason not to raise: the rule fired *because* the air
    // is moving over ground the body already judged unsheltered. Reading the
    // total shelter as "already answered" is the defect that left seed 1234 with
    // one heap and not one body alive (measured, session 143).
    expect(world.local(body.x, body.y).built).toBe(0);
    decide(world, body, TICK, [body]);
    expect(body.raising).not.toBeNull();
  });

  it('does not start a heap for a body that holds no such rule', () => {
    const world = new BodyWorld(SEED);
    const at = flatDry(world);
    const body = standing(world, at.x, at.y);
    expect(canRaise(body.techniques)).toBe(false);
    decide(world, body, TICK, [body]);
    expect(body.raising).toBeNull();
    expect(world.structuresOf()).toHaveLength(0);
  });
});

describe('the labour stops when the body itself says stop', () => {
  it('puts the hands down for thirst, keeps the minutes worked, and returns to the heap', () => {
    const world = new BodyWorld(SEED);
    const at = flatDry(world);
    const body = standing(world, at.x, at.y);
    const technique = raiser({ then: [{ op: 'create', record: 'structure', matterKg: STRUCTURE.MATTER_MAX_KG, spanTiles: 1 }] });
    body.techniques.push(technique);
    decide(world, body, TICK, [body]);
    expect(body.action).toBe('build');
    expect(body.raising).not.toBeNull();

    // Some of the hours are paid: the errand has minutes in it.
    let tick = TICK;
    const events: BodyEvent[] = [];
    for (let i = 0; i < 3; i++) {
      tick += 10;
      events.push(...stepBodies(world, [body], tick, 10));
    }
    const paid = body.raising!.worked;
    expect(paid).toBeGreaterThan(0);

    // The body is dry: it stops lifting earth and goes to drink, and the heap it
    // was raising is still half-built — nothing is thrown away with the hands.
    body.waterL = waterCapacity(body) * 0.4;
    tick += 10;
    events.push(...stepBodies(world, [body], tick, 10));
    expect(body.raising!.worked).toBeCloseTo(paid, 6);
    expect(body.action).toBe('drink');
    expect(world.structuresOf()).toHaveLength(0);

    // Water drunk, nothing failing: the same errand is taken up again with the
    // minutes already paid still in it, and the heap is finished.
    body.waterL = waterCapacity(body) * 0.9;
    body.coreC = BODY.TARGET_CORE_C;
    body.fatigue = 0;
    body.energyKcal = glycogenCapacity(body);
    decide(world, body, tick, [body]);
    expect(body.action).toBe('build');
    expect(body.raising!.worked).toBeCloseTo(paid, 6);
    // Days, not hours: the body answers night and thirst between shifts, and the
    // heap is finished when the minutes are paid, however many days that takes.
    // Twelve and a half simulated days: under the ten-minute day the walk back
    // from the bank is ~8 tiles at 0.140625 tiles a minute, and the travel
    // horizon (`BODY.TRAVEL_LIMIT_MINUTES`, 960) has to let it return rather
    // than drop the heap — the defect that kept this loop from finishing
    // (session 174).
    const trace: unknown[] = [];
    let last = '';
    for (let i = 0; i < 600 && world.structuresOf().length === 0; i++) {
      tick += 30;
      events.push(...stepBodies(world, [body], tick, 30));
      const now = `${body.action}/${body.cause ?? ''}`;
      if (now !== last || i % 20 === 0) {
        last = now;
        trace.push({
          tick: Math.round(tick), action: body.action, cause: body.cause,
          x: Math.round(body.x * 10) / 10, y: Math.round(body.y * 10) / 10,
          worked: body.raising ? Math.round(body.raising.worked) : null,
          minutes: body.raising ? body.raising.minutes : null,
          energy: Math.round(energyFraction(body) * 100) / 100,
          water: Math.round(waterFraction(body) * 100) / 100,
          coreC: Math.round(body.coreC * 10) / 10, fatigue: Math.round(body.fatigue * 100) / 100,
          heap: { x: at.x, y: at.y },
        });
      }
    }
    expect(world.structuresOf().length, JSON.stringify(trace.slice(-40))).toBe(1);
    expect(events.filter((e) => e.kind === 'structure')).toHaveLength(1);
  });

  it('stops for the cold the reflex already answers, instead of working through it', () => {
    const world = new BodyWorld(SEED);
    const at = flatDry(world);
    const body = standing(world, at.x, at.y);
    const technique = raiser({ then: [{ op: 'create', record: 'structure', matterKg: STRUCTURE.MATTER_MAX_KG, spanTiles: 1 }] });
    body.techniques.push(technique);
    decide(world, body, TICK, [body]);
    let tick = TICK;
    for (let i = 0; i < 3; i++) {
      tick += 10;
      stepBodies(world, [body], tick, 10);
    }
    const paid = body.raising!.worked;
    // A windbreak already stands beside the body, so the cold reflex has a place
    // to send it that the seed cannot take away.
    const sheltering = raiser({ then: [{ op: 'create', record: 'structure', matterKg: STRUCTURE.MATTER_MAX_KG, spanTiles: 1 }] }, 'claim-windbreak');
    const windbreak_ = planStructure(groundOf(world), [], sheltering, 'other', at.x, at.y, TICK);
    expect(windbreak_.refusal).toBeNull();
    world.addStructure(windbreak_.structure!);
    // The lee it gives really is a windbreak by the body's own threshold.
    expect(world.local(at.x, at.y).shelter).toBeGreaterThan(BODY.SHELTER_MIN);
    // One degree under the body's own cold threshold, with fuel in the store.
    body.coreC = BODY.COLD_SEEK_BELOW_C - 0.4;
    tick += 10;
    stepBodies(world, [body], tick, 10);
    expect(body.raising!.worked).toBeCloseTo(paid, 6);
    expect(body.action).toBe('shelter');
  });
});

describe('a heap is state: the same seed raises the same one', () => {
  it('plans the same mass from the same tiles, with the same id, twice', () => {
    const world = new BodyWorld(SEED);
    const at = flatDry(world);
    const technique = raiser({ then: [{ op: 'create', record: 'structure', matterKg: 2_400, spanTiles: 2 }] });
    const a = planStructure(groundOf(world), [], technique, 'b-7', at.x, at.y, TICK).structure!;
    const b = planStructure(groundOf(world), [], technique, 'b-7', at.x, at.y, TICK).structure!;
    expect(b).toEqual(a);
    // And a world that has not done it yet plans it the same way: the heap is a
    // function of the idea, the hands, the place and the ground.
    const other = new BodyWorld(SEED);
    expect(planStructure(groundOf(other), [], technique, 'b-7', at.x, at.y, TICK).structure).toEqual(a);
  });

  it('re-derives a record from an older build instead of inventing its height', () => {
    const world = new BodyWorld(SEED);
    const at = flatDry(world);
    const technique = raiser({ then: [{ op: 'create', record: 'structure', matterKg: 1_200, spanTiles: 1 }] });
    const made = planStructure(groundOf(world), [], technique, 'b-1', at.x, at.y, TICK).structure!;

    // A snapshot that wrote a height will keep it, but one that wrote none gets
    // the height its own mass and bulk give, not a made-up number.
    const legacy = JSON.parse(JSON.stringify(made)) as Record<string, unknown>;
    delete legacy.heightM;
    delete legacy.taken;
    const back = normalizeStructure(legacy)!;
    expect(back.heightM).toBeCloseTo(structureHeightM(back.matterKg, back.densityKgM3), 6);
    expect(back.taken).toEqual([]);
    expect(back.x).toBe(made.x);
    expect(back.kindId).toBe(made.kindId);

    // Nonsense is not a heap.
    expect(normalizeStructure(null)).toBeNull();
    expect(normalizeStructure({ x: 1 })).toBeNull();
  });
});

describe('the hole a heap left is the take, in the elevation field', () => {
  it('digs exactly the ledger, and the ground it lost is the heap it holds', () => {
    const world = new BodyWorld(SEED);
    const at = flatDry(world);
    const technique = raiser({ then: [{ op: 'create', record: 'structure', matterKg: 2_400, spanTiles: 2 }] });
    const structure = planStructure(groundOf(world), [], technique, 'b-1', at.x, at.y, TICK).structure!;
    const cut = cutShiftOf(structure)!;
    expect(cut).not.toBeNull();
    expect(cut.id).toBe(`cut:${structure.id}`);
    const ledger = cut.cut!;
    // One cell per ledger line, in the same order and on the same tiles.
    expect(ledger.cells.length / 2).toBe(structure.taken.length);
    const area = WORLD.TILE_METRES * WORLD.TILE_METRES;
    // The volume is the depths on the same integer lattice the tiles use, to the
    // millilitre: the same ledger read in a second geometry.
    let volume = 0;
    for (const d of ledger.depths) volume += d * area;
    expect(ledger.volumeM3).toBeCloseTo(volume, 9);
    let mass = 0;
    const bulks = Object.values(MATERIALS).map((m) => m.massKgPerM3);
    for (let i = 0; i < ledger.depths.length; i++) {
      const part = structure.taken[i];
      const want = typeof part.depthM === 'number' ? part.depthM : part.kg / (structure.densityKgM3 * area);
      expect(ledger.depths[i]).toBeCloseTo(want, 9);
      expect(ledger.cells[i * 2]).toBe(Math.round(part.x));
      expect(ledger.cells[i * 2 + 1]).toBe(Math.round(part.y));
      mass += part.kg;
      // The depth is `kg / (ρ·A)` for the tile's own bulk: the ground an equal
      // mass digs is the ground of a real substance, not a number invented for
      // the drawing.
      const bulk = part.kg / (ledger.depths[i] * area);
      expect(bulks.some((b) => Math.abs(b - bulk) < 1e-6)).toBe(true);
    }
    // And what the hole holds is the heap: the same mass the ledger took.
    expect(mass).toBeCloseTo(structure.matterKg, 6);
  });

  it('lowers the named tiles where the world walks, and moves nothing else', () => {
    const world = new BodyWorld(SEED);
    const at = flatDry(world);
    const technique = raiser({ then: [{ op: 'create', record: 'structure', matterKg: 1_200, spanTiles: 1 }] });
    const structure = planStructure(groundOf(world), [], technique, 'b-1', at.x, at.y, TICK).structure!;
    const cut = cutShiftOf(structure)!;
    const cell = structure.taken[0];
    const before = heightAt(SEED, cell.x, cell.y);
    const after = heightWith(SEED, cell.x, cell.y, [cut]);
    // The tile went down by exactly its own depth, and no other tile moved.
    expect(after).toBeCloseTo(before - (cell.depthM ?? 0), 6);
    expect(groundDeltaAt([cut], SEED, at.x + 40, at.y + 40)).toBeCloseTo(0, 9);
  });

  it('is no hole when the heap took no ledger, so a legacy record digs nothing', () => {
    const world = new BodyWorld(SEED);
    const at = flatDry(world);
    const technique = raiser({ then: [{ op: 'create', record: 'structure', matterKg: 1_200, spanTiles: 1 }] });
    const structure = planStructure(groundOf(world), [], technique, 'b-1', at.x, at.y, TICK).structure!;
    expect(cutShiftOf({ ...structure, taken: [] })).toBeNull();
    expect(cutShiftOf({ ...structure, taken: [{ x: structure.x, y: structure.y, kg: 0 }] })).toBeNull();
  });
});

describe('the yardstick of a lee is the heap’s own trial', () => {
  /**
   * Why a heap is proposed at all, and when it is not (session 146).
   *
   * Both sides of the decision are energies the world already books: the heat
   * the moving air takes from a body over `BODY.WIND_MEASURE_MINUTES`, held for
   * the window the trial will judge the heap on, against the fuel the hours of
   * labour cost. A body that has measured nothing, or whose air is still, raises
   * nothing — and a heavier body, which pays more for the same heap, needs more
   * wind. No rate is written anywhere: the yardstick is read off the trial.
   */
  it('asks the burden a body has measured to pay for the hours, in the trial’s own terms', () => {
    const cost = heapLabourKcal(60);
    expect(cost).toBeGreaterThan(0);
    // The labour is the fuel of the work minutes at this body's own rate: the
    // same number the trial books when the heap stands (`completeBuild`).
    expect(cost).toBeCloseTo(labourKcalOf(60, workMinutesFor(STRUCTURE.MATTER_MAX_KG)), 9);
    const rate = cost / STRUCTURE.LEE_TRIAL_DAYS;
    expect(windPaysForALee({ massKg: 60, windKcal: rate * 0.99 })).toBe(false);
    expect(windPaysForALee({ massKg: 60, windKcal: rate })).toBe(true);
    // A heavier body lifts the same earth at a higher price, so the same wind
    // pays it less: the yardstick is the body's own book, never a fixed rate.
    expect(windPaysForALee({ massKg: 120, windKcal: rate })).toBe(false);
    // Still air takes nothing, and a body that has measured nothing pays nothing.
    expect(windPaysForALee({ massKg: 60, windKcal: 0 })).toBe(false);
    expect(windPaysForALee({ massKg: 60, windKcal: Number.NaN })).toBe(false);
  });
});

describe('the idea a body that pays for the wind works out is the heap it then stands behind', () => {
  it('raises the mass its own hypothesis asked for, and the lee it was after is there', () => {
    const world = new BodyWorld(SEED);
    const at = flatDry(world);
    const body = standing(world, at.x, at.y);
    body.baselines['forage.kcal'] = { mean: 80, n: 10 };
    // The burden that pays for the hours: the heat the air takes from this body,
    // at the rate the heap's own trial would call a win. It is the measured
    // quantity the proposal reads (`Body.windKcal`), and the trial that follows
    // is judged on the same window.
    body.windKcal = heapLabourKcal(body.massKg) / STRUCTURE.LEE_TRIAL_DAYS;
    // The state a hypothesis is drawn from: cold is the failing need and nothing
    // else is, so the deterministic mind — the one that works with no model —
    // has exactly one problem in front of it.
    const cold = {
      'body.water': 0.95, 'body.energy': 0.95, 'body.fatigue': 0.1, 'body.coreC': 35.6, 'body.injury': 0,
    } as FactSheet;
    let idea: Technique | null = null;
    for (let tick = 0; tick < 4_000 && !idea; tick += 30) {
      const verdict = proposeFromHistory(body, cold, tick);
      if (verdict.technique) idea = verdict.technique;
    }
    expect(idea).not.toBeNull();
    const effect = idea!.rule.then[0];
    expect(effect.op).toBe('create');
    if (effect.op !== 'create') throw new Error('a cold body’s idea is matter raised');
    expect(effect.matterKg).toBe(STRUCTURE.MATTER_MAX_KG);
    body.techniques.push(idea!);

    // The rule fires on ground that gives no lee while the air moves, and that
    // state is the world's weather, not something the test may assume: the first
    // such minute is read off the same facts the body reads.
    const open = world.local(at.x, at.y).shelter;
    expect(open).toBeLessThan(BODY.SHELTER_MIN);
    let when = -1;
    for (let tick = TICK; tick < TICK + 2 * WORLD.MINUTES_PER_DAY && when < 0; tick += 5) {
      const facts = factsOfBody(world, body, tick);
      if ((facts['air.windSpeed'] as number) > ONTOLOGY.SHELTER_RAISE_WIND_MPS
        && (facts['ground.shelter'] as number) < BODY.SHELTER_MIN) when = tick;
    }
    expect(when).toBeGreaterThan(0);

    decide(world, body, when, [body]);
    expect(body.raising).not.toBeNull();
    expect(body.raising!.minutes).toBeCloseTo(workMinutesFor(effect.matterKg), 6);
    expect(body.action).toBe('build');

    // The hours are the body's own: the heap stands when they are paid.
    const events: BodyEvent[] = [];
    let tick = when;
    // The body works in the time it has, not in the time the test gives it: a
    // lone builder breaks off to shelter from the weather, to sleep, to eat and
    // to drink, and comes back to the heap. Measured on this seed under the
    // four-hour day (session 140) it had paid 446 of its 480 minutes after
    // 2 000 minutes of world time. Under the ten-minute day the same hours of
    // work are spread over more world time, because each walk to the bank and
    // back is ~8 tiles at 0.140625 tiles a minute and the night is still eight
    // hours long: the budget is the work itself times twenty (9 600 simulated
    // minutes, six and a half days), so the test measures whether the heap ever
    // stands, not how patiently the clock can be read.
    const stepMinutes = 10;
    const budgetMinutes = workMinutesFor(effect.matterKg) * 20;
    const budgetSteps = Math.ceil(budgetMinutes / stepMinutes);
    const trace: unknown[] = [];
    let last = '';
    for (let i = 0; i < budgetSteps && world.structuresOf().length === 0; i++) {
      tick += stepMinutes;
      events.push(...stepBodies(world, [body], tick, stepMinutes));
      const now = `${body.action}/${body.cause ?? ''}`;
      if (now !== last || i % 60 === 0) {
        last = now;
        trace.push({
          tick: Math.round(tick), action: body.action, cause: body.cause,
          x: Math.round(body.x * 10) / 10, y: Math.round(body.y * 10) / 10,
          worked: body.raising ? Math.round(body.raising.worked) : null,
          minutes: body.raising ? body.raising.minutes : null,
          energy: Math.round(energyFraction(body) * 100) / 100,
          water: Math.round(waterFraction(body) * 100) / 100,
          coreC: Math.round(body.coreC * 10) / 10, fatigue: Math.round(body.fatigue * 100) / 100,
          heap: { x: at.x, y: at.y },
        });
      }
    }
    const built = events.filter((e) => e.kind === 'structure');
    expect(built, JSON.stringify(trace.slice(-40))).toHaveLength(1);
    expect((built[0].data as Record<string, unknown>).matterKg).toBe(effect.matterKg);
    const heap = world.structuresOf()[0];
    // The world the idea was worked out in has changed: ground that gave no lee
    // now gives one the body layer reads.
    expect(world.local(heap.x, heap.y).shelter).toBeGreaterThanOrEqual(BODY.SHELTER_MIN);
    expect(heap.builderId).toBe(body.id);
    // The trial is opened when the heap is finished, not decided: the ontology
    // waits for the warmth the lee really returns (session 128), so a heap that
    // was finished this minute is no realisation yet.
    expect(body.raisingTrial).not.toBeNull();
    expect(body.raisingTrial!.structureId).toBe(heap.id);
    expect(body.raisingTrial!.ruleId).toBe(idea!.rule.id);
    expect(body.raisingTrial!.costKcal).toBeGreaterThan(0);
    expect(body.raisingTrial!.until - body.raisingTrial!.since).toBe(STRUCTURE.LEE_TRIAL_MINUTES);
    expect(idea!.rule.adoption.realisations).toBe(0);
  });
});

describe('a heap is judged on the rate its lee pays, not on three days against a whole life', () => {
  /**
   * Why the verdict is a rate (session 148).
   *
   * A heap is a capital good: a day of labour spent once, warmth every hour it
   * stands. Judged on its window against its whole labour, it had to repay itself
   * in three days — and the world then rejected heaps that went on paying for
   * months. Measured on seed 1234 over 150 days: 36 verdicts, 5 in favour; read
   * again at the end, 19 of the same heaps (52.8 %) had repaid their hours. The
   * verdict must read what the heap *returns per day it stands*, against the
   * labour spread over `STRUCTURE.LIFE_DAYS`.
   */
  it('accepts a heap that returns a quarter of its labour inside the window, because it stands for a season', () => {
    const cost = 703;
    const savedInWindow = cost / 4;
    const rate = savedInWindow / STRUCTURE.LEE_TRIAL_DAYS;
    const need = cost / STRUCTURE.LIFE_DAYS;
    expect(rate).toBeGreaterThan(need);
    expect(leePaysForItsHours(savedInWindow, cost, STRUCTURE.LEE_TRIAL_DAYS)).toBe(true);
    // A heap that returns the same rate over a much longer window is judged the
    // same way: the verdict is the rate, not the length of the window.
    expect(leePaysForItsHours(savedInWindow * 10, cost, STRUCTURE.LEE_TRIAL_DAYS * 10)).toBe(true);
    // And one that returns less than its life rate is not worth the hours, however
    // long it has stood.
    expect(leePaysForItsHours(cost / STRUCTURE.LIFE_DAYS * 0.99 * 30, cost, 30)).toBe(false);
    expect(leePaysForItsHours(cost / STRUCTURE.LIFE_DAYS * 1.01 * 30, cost, 30)).toBe(true);
  });

  it('never lets a displaced trial be made generous by measuring less than a day', () => {
    const cost = 703;
    // A heap raised twice in a morning: a few minutes of lee. Divided by what
    // really elapsed the rate would be read off noise; the divisor is held at
    // `MIN_WINDOW_DAYS`, which only lowers the rate.
    const savedInMinutes = cost / STRUCTURE.LIFE_DAYS / 1_440 * 5;
    expect(leePaysForItsHours(savedInMinutes, cost, 5 / 1_440))
      .toBe(leePaysForItsHours(savedInMinutes, cost, STRUCTURE.MIN_WINDOW_DAYS));
    expect(leePaysForItsHours(savedInMinutes, cost, 0)).toBe(false);
    // A heap nobody stood behind took no warmth: zero rate, never worth the hours.
    expect(leePaysForItsHours(0, cost, STRUCTURE.LEE_TRIAL_DAYS)).toBe(false);
    // A record without an energy or a labour is not a verdict.
    expect(leePaysForItsHours(Number.NaN, cost, 3)).toBe(false);
    expect(leePaysForItsHours(100, 0, 3)).toBe(false);
    expect(leePaysForItsHours(100, cost, Number.NaN)).toBe(false);
  });
});

describe('a heap is judged on the warmth it returns against the fuel its hours cost', () => {
  it('keeps the window in days and in minutes the same number of days', () => {
    // Two spellings of one window: the days are what a reader is told, the
    // minutes are what the body layer steps. They may never drift apart.
    expect(STRUCTURE.LEE_TRIAL_MINUTES).toBe(STRUCTURE.LEE_TRIAL_DAYS * WORLD.MINUTES_PER_DAY);
    expect(STRUCTURE.LEE_TRIAL_DAYS).toBeGreaterThan(0);
    expect(STRUCTURE.LEE_WORTH_RATIO).toBeGreaterThan(0);
  });

  /** A heap standing on the most open ground near the spawn, the rule that ordered it, and the body. */
  function raised(world: BodyWorld): { heap: Structure; body: ReturnType<typeof standing>; technique: Technique } {
    const at = flatDry(world);
    const body = standing(world, at.x, at.y);
    const technique = raiser({ then: [{ op: 'create', record: 'structure', matterKg: 600, spanTiles: 1 }] });
    body.techniques.push(technique);
    const plan = planStructure(groundOf(world), [], technique, body.id, at.x, at.y, TICK);
    expect(plan.refusal).toBeNull();
    world.addStructure(plan.structure!);
    return { heap: plan.structure!, body, technique };
  }

  it('gives the verdict the two energies really have: worth the hours only when the lee repaid the fuel', () => {
    const world = new BodyWorld(SEED);
    const { heap, body, technique } = raised(world);
    const rule = technique.rule;
    const until = TICK + STRUCTURE.LEE_TRIAL_MINUTES;
    // The heap returned twice the fuel its hours took: the window belongs to the
    // heap, so the warmth is booked on the heap like every body-minute of lee.
    const cost = 40;
    world.addLeeKcal(heap.id, cost * 2);
    body.raisingTrial = {
      ruleId: rule.id, structureId: heap.id, since: TICK, until, costKcal: cost, savedAtStart: 0,
    };
    const events = stepBodies(world, [body], until, 10);
    const verdict = events.filter((e) => e.kind === 'structure' && (e.data as { state?: string }).state);
    expect(verdict).toHaveLength(1);
    const data = verdict[0].data as Record<string, unknown>;
    expect(data.state).toBe('worth-the-hours');
    // The window's warmth is what the heap returned inside it — the 80 booked
    // here plus whatever the body standing in the lee during the step really
    // kept — never the heap's whole life.
    expect(data.savedKcal).toBe(Math.round(heap.savedKcal));
    expect(data.savedKcal as number).toBeGreaterThanOrEqual(cost * 2);
    expect(data.costKcal).toBe(cost);
    // The chronicle says the window the verdict was read over and the life the
    // labour is paid off over: a reader can redo the division.
    expect(data.windowDays).toBe(STRUCTURE.LEE_TRIAL_DAYS);
    expect(data.lifeDays).toBe(STRUCTURE.LIFE_DAYS);
    expect(body.raisingTrial).toBeNull();
    expect(rule.adoption.realisations).toBe(1);
    expect(rule.adoption.wins).toBe(1);
    expect(rule.adoption.losses).toBe(0);
  });

  it('will not adopt a heap nobody stood behind: no warmth is not worth the hours', () => {
    const world = new BodyWorld(SEED);
    const { heap, body, technique } = raised(world);
    const rule = technique.rule;
    const until = TICK + STRUCTURE.LEE_TRIAL_MINUTES;
    // Nobody ever stood behind it: the body that raised it is far away when the
    // window closes, so nothing at all was booked on the heap.
    body.x = heap.x + 200;
    body.y = heap.y + 200;
    body.raisingTrial = {
      ruleId: rule.id, structureId: heap.id, since: TICK, until, costKcal: 40, savedAtStart: 0,
    };
    const events = stepBodies(world, [body], until, 10);
    const verdict = events.filter((e) => e.kind === 'structure' && (e.data as { state?: string }).state);
    expect(verdict).toHaveLength(1);
    expect((verdict[0].data as Record<string, unknown>).state).toBe('not-worth-the-hours');
    expect((verdict[0].data as Record<string, unknown>).savedKcal).toBe(0);
    // The rule's own book over the window. The body still holds the idea and
    // keeps trying to raise on ground that refuses it, so a second realisation of
    // the same rule is the world answering again — a refusal, never a heap that
    // stood and was measured. So the verdict is one loss among losses, and not
    // one win: `realisations === losses` is what "no heap repaid anything here"
    // means in the ontology's counters, and it does not break when the body tries
    // one more time.
    expect(rule.adoption.wins).toBe(0);
    expect(rule.adoption.losses).toBeGreaterThanOrEqual(1);
    expect(rule.adoption.realisations).toBe(rule.adoption.losses);
    expect(rule.adoption.state).not.toBe('adopted');
  });

  it('waits for its window: the verdict is not taken the minute the heap stands', () => {
    const world = new BodyWorld(SEED);
    const { heap, body, technique } = raised(world);
    const rule = technique.rule;
    body.raisingTrial = {
      ruleId: rule.id, structureId: heap.id, since: TICK, until: TICK + STRUCTURE.LEE_TRIAL_MINUTES,
      costKcal: 40, savedAtStart: 0,
    };
    const events = stepBodies(world, [body], TICK + STRUCTURE.LEE_TRIAL_MINUTES - 60, 10);
    expect(events.filter((e) => e.kind === 'structure' && (e.data as { state?: string }).state)).toHaveLength(0);
    expect(body.raisingTrial).not.toBeNull();
    expect(rule.adoption.realisations).toBe(0);
  });

  it('books only the warmth returned inside the window, not what the heap had already given', () => {
    const world = new BodyWorld(SEED);
    const { heap, body, technique } = raised(world);
    const rule = technique.rule;
    const until = TICK + STRUCTURE.LEE_TRIAL_MINUTES;
    // The heap already returned 100 kcal before this body's hours: another body
    // slept behind it. That warmth is not this rule's trial.
    world.addLeeKcal(heap.id, 100);
    world.addLeeKcal(heap.id, 30);
    // The labour is priced so that 30 kcal over three days is *below* the rate a
    // heap must keep for its life: 10/day against 4 000/120 = 33.3/day.
    body.raisingTrial = {
      ruleId: rule.id, structureId: heap.id, since: TICK, until, costKcal: 4_000, savedAtStart: 100,
    };
    const events = stepBodies(world, [body], until, 10);
    const verdict = events.filter((e) => e.kind === 'structure' && (e.data as { state?: string }).state);
    // The verdict counts from `savedAtStart`: the 100 kcal of somebody else's
    // night is not this trial's, and the 30 that came after it is.
    expect((verdict[0].data as Record<string, unknown>).savedKcal)
      .toBe(Math.round(heap.savedKcal - 100));
    expect((verdict[0].data as Record<string, unknown>).savedKcal as number).toBeLessThan(100);
    expect((verdict[0].data as Record<string, unknown>).state).toBe('not-worth-the-hours');
    expect(rule.adoption.losses).toBe(1);
  });
});
