import { describe, expect, it } from 'vitest';
import {
  BodyWorld, CAMP, SETTLE, closeSettlement, findSpawn, foundedCamp, footprintOf, normalizeSettlement,
  placeWord, settleAt, settlementOf, settlementSignature, surveySite,
} from '../src/index';
import type { Lexeme } from '../src/index';

/**
 * The settlement: a held place that is also a measured site and a footprint on
 * the ground (S6, issue #10).
 *
 * What these tests pin:
 *
 * 1. the site is measured on the same ground the bodies read — food, walkable
 *    ground, fuel, shelter, picked share, water, a ford, the wind — and it is
 *    deterministic in (seed, point, minute);
 * 2. the footprint is dry walkable ground with the elevation level the terrain
 *    gives each tile, sorted deterministically;
 * 3. a settlement record carries no name, no type and no cost: who founded it,
 *    when, why, what was measured, and the ground it stands on;
 * 4. a place's word lives in lexicons, read with `settlementSignature` and
 *    `placeWord` (most holders, then oldest, then lexicographic);
 * 5. a snapshot record is read back safely: invalid records are dropped, nested
 *    readings are coerced, and a good record round-trips unchanged.
 */

const SEED = 1234;
const world = new BodyWorld(SEED);
const spawn = findSpawn(SEED);

function lexeme(over: Partial<Lexeme> & { id: string; signature: string; word: string }): Lexeme {
  return {
    kind: '',
    origin: { agent: 'a', tick: 10, place: { x: 0, y: 0 }, via: 'model' },
    since: 10,
    until: null,
    ...over,
  };
}

describe('the site is what the ground already measures', () => {
  it('surveys the ground around the spawn deterministically', () => {
    const a = surveySite(world, spawn.x, spawn.y, 0);
    const b = surveySite(world, spawn.x, spawn.y, 0);
    expect(a).toEqual(b);
    expect(a.samples).toBeGreaterThan(0);
    expect(a.water).toBe(true);
    expect(a.workable).toBeGreaterThan(0);
    for (const value of [a.fed, a.workable, a.fuel, a.shelter, a.picked]) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
    expect(Number.isFinite(a.windDir)).toBe(true);
    expect(a.windSpeed).toBeGreaterThanOrEqual(0);
  });

  it('measures the site where the terrain gives it: a point in open water has no walkable ground', () => {
    // Find a point far enough out that the whole survey disc is deep open water.
    let open: ReturnType<typeof surveySite> | null = null;
    for (let r = 20; r <= 800 && !open; r += 10) {
      for (let k = 0; k < 16 && !open; k++) {
        const ang = (k / 16) * Math.PI * 2;
        const x = Math.round(spawn.x + Math.cos(ang) * r);
        const y = Math.round(spawn.y + Math.sin(ang) * r);
        const tile = world.tile(x, y);
        if (!tile.water || tile.water.depth <= 3) continue;
        const survey = surveySite(world, x, y, 0);
        if (survey.workable === 0) open = survey;
      }
    }
    expect(open).not.toBeNull();
    expect(open!.samples).toBeGreaterThan(0);
    expect(open!.workable).toBe(0);
    expect(open!.ford).toBe(false);
  });
});

describe('the footprint stands on the terrain it occupies', () => {
  it('is dry walkable ground, each tile at the level the terrain gives it', () => {
    const tiles = footprintOf(world, spawn.x, spawn.y);
    expect(tiles.length).toBeGreaterThan(0);
    for (const tile of tiles) {
      const sense = world.local(tile.x, tile.y);
      expect(sense.walkable).toBe(true);
      expect(sense.water).toBe(false);
      expect(tile.level).toBe(world.tile(tile.x, tile.y).level);
      expect(Math.hypot(tile.x - Math.round(spawn.x), tile.y - Math.round(spawn.y)))
        .toBeLessThanOrEqual(SETTLE.FOOTPRINT_RADIUS_TILES);
    }
    const ordered = [...tiles].sort((a, b) => (a.y - b.y) || (a.x - b.x));
    expect(tiles).toEqual(ordered);
  });

  it('is the same footprint every time the ground is read', () => {
    const a = footprintOf(world, spawn.x, spawn.y);
    const b = footprintOf(world, spawn.x, spawn.y);
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThan(0);
  });
});

describe('a settlement record is measured ground, cause and time — never a name or a type', () => {
  const camp = foundedCamp(spawn.x, spawn.y, 0);
  const record = settleAt(world, camp, 0, { by: null, because: 'born', fromId: null });

  it('is the camp it was founded on, open, with the site and the footprint', () => {
    expect(record.id).toBe(camp.id);
    expect(record.campId).toBe(camp.id);
    expect(record.x).toBe(camp.x);
    expect(record.y).toBe(camp.y);
    expect(record.since).toBe(camp.since);
    expect(record.until).toBeNull();
    expect(record.by).toBeNull();
    expect(record.because).toBe('born');
    expect(record.fromId).toBeNull();
    expect(record.site).toEqual(surveySite(world, camp.x, camp.y, 0));
    expect(record.footprint).toEqual(footprintOf(world, camp.x, camp.y));
  });

  it('has no name, no type and no cost field in the engine', () => {
    expect(Object.keys(record).sort()).toEqual([
      'because', 'by', 'campId', 'footprint', 'fromId', 'id', 'since', 'site', 'until', 'x', 'y',
    ]);
    expect(Object.keys(record.site).sort()).toEqual([
      'fed', 'ford', 'fuel', 'picked', 'samples', 'shelter', 'water', 'windDir', 'windSpeed', 'workable',
    ]);
    expect(Object.keys(record.footprint[0]!).sort()).toEqual(['level', 'x', 'y']);
  });

  it('records who came from where and why when a ground is taken', () => {
    const into = foundedCamp(camp.x + 60, camp.y + 20, 500);
    const taken = settleAt(world, into, 500, { by: 'body-1', because: 'hunger', fromId: camp.id });
    expect(taken.id).toBe(into.id);
    expect(taken.by).toBe('body-1');
    expect(taken.because).toBe('hunger');
    expect(taken.fromId).toBe(camp.id);
    expect(taken.since).toBe(500);
  });

  it('is found by its camp and closed once', () => {
    const list = [record];
    expect(settlementOf(list, camp.id)).toBe(record);
    expect(settlementOf(list, 'nope')).toBeNull();
    closeSettlement(list, camp.id, 700);
    expect(record.until).toBe(700);
    closeSettlement(list, camp.id, 900);
    expect(record.until).toBe(700);
  });

  it('declares its geometry as documented parameters', () => {
    expect(SETTLE.SITE_RADIUS_TILES).toBeGreaterThan(0);
    expect(SETTLE.SITE_STEP_TILES).toBeGreaterThan(0);
    expect(SETTLE.SITE_RADIUS_TILES).toBeGreaterThanOrEqual(SETTLE.SITE_STEP_TILES);
    expect(SETTLE.FOOTPRINT_RADIUS_TILES).toBeGreaterThan(0);
    expect(CAMP.WATER_REACH_TILES).toBeGreaterThan(0);
  });
});

describe('a place has a word only if the world said it', () => {
  const campId = 'k10:20:30';
  const signature = settlementSignature(campId);

  it('carries the place\'s own identity: the camp id under `place:`', () => {
    expect(signature).toBe('place:k10:20:30');
    expect(settlementSignature('k1:2:3')).not.toBe(signature);
  });

  it('is silent when nobody has named the place', () => {
    expect(placeWord([{ lexicon: [] }], campId)).toBeNull();
    // A word for another idea is not the place's word.
    expect(placeWord([{ lexicon: [lexeme({ id: 'w1', signature: 'rule:food', word: 'kora' })] }], campId)).toBeNull();
  });

  it('chooses the word most holders say, then the oldest, then the smaller word', () => {
    const a = lexeme({ id: 'w1', signature, word: 'talo', since: 50, origin: { agent: 'p1', tick: 50, place: { x: 0, y: 0 }, via: 'model' } });
    const b = lexeme({ id: 'w2', signature, word: 'niru', since: 40, origin: { agent: 'p2', tick: 40, place: { x: 0, y: 0 }, via: 'outcome' } });
    expect(placeWord([{ lexicon: [a] }, { lexicon: [a] }, { lexicon: [b] }], campId))
      .toMatchObject({ word: 'talo', holders: 2, since: 50, by: 'p1', via: 'model', signature });
    // Tie on holders: the older word wins.
    expect(placeWord([{ lexicon: [a] }, { lexicon: [b] }], campId)).toMatchObject({ word: 'niru', since: 40, holders: 1 });
    // Same age and same holders: lexicographically smaller word, deterministically.
    const c = lexeme({ id: 'w3', signature, word: 'moka', since: 40 });
    expect(placeWord([{ lexicon: [b] }, { lexicon: [c] }], campId)).toMatchObject({ word: 'moka' });
  });

  it('ignores dead and empty lexemes', () => {
    const dead = lexeme({ id: 'w1', signature, word: 'talo', until: 60 });
    const empty = lexeme({ id: 'w2', signature, word: '   ' });
    const live = lexeme({ id: 'w3', signature, word: 'niru' });
    expect(placeWord([{ lexicon: [dead, empty, live] }], campId)).toMatchObject({ word: 'niru', holders: 1 });
  });
});

describe('a settlement record survives a snapshot safely', () => {
  const camp = foundedCamp(spawn.x, spawn.y, 0);
  const record = settleAt(world, camp, 0, { by: null, because: 'born', fromId: null });

  it('round-trips a good record unchanged', () => {
    expect(normalizeSettlement(JSON.parse(JSON.stringify(record)))).toEqual(record);
  });

  it('drops records that name no ground', () => {
    expect(normalizeSettlement(null)).toBeNull();
    expect(normalizeSettlement('settlement')).toBeNull();
    expect(normalizeSettlement({})).toBeNull();
    expect(normalizeSettlement({ id: 'x', x: 0, y: 0, since: 0 })).toBeNull();
    expect(normalizeSettlement({ id: 'x', campId: 'x', x: 0, y: 0 })).toBeNull();
    expect(normalizeSettlement({ id: 'x', campId: 'x', x: 'north', y: 0, since: 0 })).toBeNull();
  });

  it('coerces nested readings to safe values without throwing', () => {
    const read = normalizeSettlement({
      id: 'k1:2:3', campId: 'k1:2:3', x: 1, y: 2, since: 3,
      because: 'not-a-cause',
      site: { fed: 4, water: 'yes', windSpeed: -3, samples: 'many' },
      footprint: [{ x: 1, y: 2, level: 3 }, { x: 'bad', y: 2, level: 1 }, null, { x: 4, y: 5, level: 6.4 }],
    })!;
    expect(read).not.toBeNull();
    expect(read.because).toBe('born');
    expect(read.until).toBeNull();
    expect(read.site).toMatchObject({ fed: 1, water: false, windSpeed: 0, samples: 0, ford: false });
    expect(read.footprint).toEqual([{ x: 1, y: 2, level: 3 }, { x: 4, y: 5, level: 6 }]);
  });
});
