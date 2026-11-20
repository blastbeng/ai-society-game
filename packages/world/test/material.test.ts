import { describe, expect, it } from 'vitest';
import {
  BodyWorld,
  MATERIALS,
  MATERIAL_IDS,
  MATERIAL,
  bearingOf,
  findSpawn,
  groundDeltaAt,
  groundSignature,
  movedEarthAt,
  planetMaterialAt,
  shiftMaterial,
  spawnBand,
  stepBodies,
  surfaceMaterialAt,
  tileAt,
  waterAt,
  type GroundShift,
  type MaterialId,
} from '../src/index';

/**
 * What the ground is made of.
 *
 * A planet of one substance is a drawing: a causeway laid across a marsh and a
 * pit dug into clay would be the same earth, and a foot would not know rock from
 * a bog. These tests hold the three things that make the substance real — it is
 * a function of the world's own fields, it travels with the matter a hand moves,
 * and it changes how far a step carries — and they hold the one thing that would
 * make it a lie: that it is only a colour on the screen.
 */
const SEED = 1234;
const SPAWN = findSpawn(SEED);

/** A ring of sampled points around a place: enough ground to meet every material. */
function ring(cx: number, cy: number, from: number, to: number, step: number): Array<{ x: number; y: number }> {
  const out: Array<{ x: number; y: number }> = [];
  for (let r = from; r <= to; r += step) {
    for (let a = 0; a < 16; a++) {
      const th = (a / 16) * Math.PI * 2;
      out.push({ x: Math.round(cx + Math.cos(th) * r), y: Math.round(cy + Math.sin(th) * r) });
    }
  }
  return out;
}

function digAt(x: number, y: number, radius: number, depth: number, spread: number): GroundShift {
  const cells: number[] = [];
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy <= radius * radius) cells.push(x + dx, y + dy);
    }
  }
  return {
    id: `test-${x}-${y}`, x, y, radiusTiles: radius, dropM: depth, spreadTiles: spread,
    tick: 0, by: 'test', cells, mode: 'dig',
  };
}

/** A place of the planet whose own surface is this substance, flat enough to act on. */
function aPlaceOf(want: MaterialId, near: { x: number; y: number } = SPAWN): { x: number; y: number } {
  for (const p of ring(near.x, near.y, 10, 220, 6)) {
    const tile = tileAt(SEED, p.x, p.y);
    if (tile.water || tile.material !== want) continue;
    if (tile.slope > 0.8) continue;
    return p;
  }
  throw new Error(`no ${want} within reach of the spawn on seed ${SEED}`);
}

describe('the ground is made of something', () => {
  it('every point of the planet is one of nine substances, and the same one twice', () => {
    const seen = new Set<MaterialId>();
    for (const p of ring(SPAWN.x, SPAWN.y, 4, 160, 8)) {
      const id = planetMaterialAt(SEED, p.x, p.y);
      expect(MATERIAL_IDS).toContain(id);
      expect(planetMaterialAt(SEED, p.x, p.y)).toBe(id);
      seen.add(id);
    }
    // A planet of one substance would pass the loop above and fail this.
    expect(seen.size).toBeGreaterThan(2);
  });

  it('the substance follows the planet, not a dice: water, cold and steepness decide it', () => {
    const points = ring(SPAWN.x, SPAWN.y, 4, 300, 10);
    let submerged = 0;
    for (const p of points) {
      const tile = tileAt(SEED, p.x, p.y);
      const sample = waterAt(SEED, p.x, p.y, undefined);
      const id = tile.material;
      if (sample.kind) {
        submerged++;
        // A bed is a bed before it is a slope: sand where the waves work it, silt
        // where it is deep, ice where it is frozen.
        expect(['sand', 'silt', 'ice']).toContain(id);
        if (sample.depth > MATERIAL.BED_SAND_DEPTH_M) expect(id).not.toBe('sand');
        continue;
      }
      if (tile.temperature <= MATERIAL.SNOW_MAX_C) {
        // Nothing grows a meadow under zero: a cold surface wears snow or ice.
        expect(['snow', 'ice']).toContain(id);
        continue;
      }
      if (tile.slope >= MATERIAL.ROCK_SLOPE) expect(id).toBe('rock');
      // Wet and warm is never a dune, dry and warm is never a bog.
      if (tile.temperature > MATERIAL.SAND_MIN_C && tile.moisture >= MATERIAL.CLAY_MIN_MOISTURE) {
        expect(id).not.toBe('sand');
      }
    }
    // The sample must actually have crossed water, or the clause above is empty.
    expect(submerged).toBeGreaterThan(0);
  });

  it('the tile says what the surface is, and the surface is the rule the record uses', () => {
    for (const p of ring(SPAWN.x, SPAWN.y, 2, 40, 6)) {
      expect(tileAt(SEED, p.x, p.y).material).toBe(surfaceMaterialAt(SEED, undefined, p.x, p.y));
    }
  });
});

describe('the earth a hand takes is the earth it lays', () => {
  it('the act states the substance it took, and the ground it lays wears it', () => {
    const place = aPlaceOf('soil');
    const own = planetMaterialAt(SEED, place.x, place.y);
    const act = digAt(place.x, place.y, 3, 3, 9);
    act.material = own;
    const ground = [act];

    // The record is what it took: the earth of the place the hand worked.
    expect(shiftMaterial(SEED, act)).toBe(own);

    // The matter it laid downhill is that same earth, and nothing else is.
    let laid = 0;
    for (let dy = -20; dy <= 20; dy++) {
      for (let dx = -20; dx <= 20; dx++) {
        const x = place.x + dx;
        const y = place.y + dy;
        const moved = groundDeltaAt(ground, SEED, x, y) !== 0;
        const earth = movedEarthAt(ground, SEED, x, y);
        const tile = tileAt(SEED, x, y, ground);
        if (moved) {
          expect(earth).toBe(own);
          expect(tile.earth).toBe(own);
          expect(tile.material).toBe(own);
          laid++;
        } else {
          expect(earth).toBeNull();
          expect(tile.earth).toBeNull();
          expect(tile.material).toBe(surfaceMaterialAt(SEED, ground, x, y));
        }
      }
    }
    expect(laid).toBeGreaterThan(0);
  });

  it('a causeway and a basin are not the same earth, even with the same geometry', () => {
    const sandy = aPlaceOf('sand');
    const loamy = aPlaceOf('soil', { x: sandy.x + 90, y: sandy.y });
    const a = digAt(sandy.x, sandy.y, 3, 3, 9);
    a.material = planetMaterialAt(SEED, sandy.x, sandy.y);
    const b = digAt(loamy.x, loamy.y, 3, 3, 9);
    b.material = planetMaterialAt(SEED, loamy.x, loamy.y);
    expect(a.material).not.toBe(b.material);

    // Two records of the same shape on the same kind of ground are two different
    // grounds, and the caches keyed by this signature must see the difference or
    // a causeway would repaint as the meadow the last act left there.
    expect(groundSignature([a])).not.toBe(groundSignature([b]));
    expect(tileAt(SEED, a.x, a.y, [a]).earth).toBe(a.material);
    expect(tileAt(SEED, b.x, b.y, [b]).earth).toBe(b.material);
  });

  it('a record from before the world knew its ground is read as the earth of its place', () => {
    const place = aPlaceOf('soil');
    const old = digAt(place.x, place.y, 2, 2, 7);
    expect(old.material).toBeUndefined();
    // Migration by reading: the old record takes the earth of its own place, and
    // no snapshot is rewritten to make it true.
    expect(shiftMaterial(SEED, old)).toBe(planetMaterialAt(SEED, old.x, old.y));
    expect(tileAt(SEED, old.x, old.y, [old]).earth).toBe(planetMaterialAt(SEED, old.x, old.y));
  });

  it('water moved is not earth moved: a poured lake leaves the ground under it as it was', () => {
    const place = aPlaceOf('soil');
    const own = planetMaterialAt(SEED, place.x, place.y);
    const pool: GroundShift = {
      ...digAt(place.x, place.y, 2, 0, 4),
      mode: 'pour',
      pool: { verb: 'pour', surfaceM: 20, heldM3: 4000, spilledM3: 0, removedM3: 0, rimM: 24, bedM: 18 },
    };
    expect(movedEarthAt([pool], SEED, place.x, place.y)).toBeNull();
    const under = tileAt(SEED, place.x, place.y, [pool]);
    expect(under.earth).toBeNull();
    // While the water stands on it the surface reads as a bed — that is a view
    // of the water, not a record of earth: take the pool away and the ground is
    // the meadow it was, because nothing about it was ever written down.
    expect(['sand', 'silt', 'ice']).toContain(under.material);
    expect(tileAt(SEED, place.x, place.y, []).material).toBe(own);
  });
});

describe('the substance carries a foot', () => {
  it('firm ground carries as it always did and the loose earths do not', () => {
    expect(MATERIALS.rock.bearing).toBe(1);
    expect(MATERIALS.soil.bearing).toBe(1);
    expect(bearingOf('sand')).toBeLessThan(1);
    expect(bearingOf('peat')).toBeLessThan(bearingOf('sand'));
    expect(bearingOf('snow')).toBeLessThan(bearingOf('peat'));
    // A surface nobody has named carries as firm ground: the walk must never
    // stop for a reason the world cannot state.
    expect(bearingOf(null)).toBe(1);
    expect(MATERIAL.BEARING_FLOOR).toBeGreaterThan(0.5);
    for (const id of MATERIAL_IDS) expect(bearingOf(id)).toBeGreaterThanOrEqual(MATERIAL.BEARING_FLOOR);
  });

  it('a body walking on the loose earth covers less ground than a body on firm ground', () => {
    // The pair is found, not named: whatever the spawn's own neighbourhood is
    // made of, the test takes the firmest flat tile and the loosest one within
    // reach of it, so the clause holds on any seed instead of on this one.
    let firm: { x: number; y: number } | null = null;
    let loose: { x: number; y: number } | null = null;
    for (let r = 6; r <= 560 && !(firm && loose); r += 6) {
      for (let a = 0; a < 64; a++) {
        const th = (a / 64) * Math.PI * 2;
        const p = { x: Math.round(SPAWN.x + Math.cos(th) * r), y: Math.round(SPAWN.y + Math.sin(th) * r) };
        const tile = tileAt(SEED, p.x, p.y);
        if (tile.water || tile.slope > 0.4) continue;
        const b = bearingOf(tile.material);
        if (b >= 0.99 && !firm) firm = p;
        if (b <= 0.9 && !loose) loose = p;
      }
    }
    expect(firm).not.toBeNull();
    expect(loose).not.toBeNull();
    const walk = (x: number, y: number): number => {
      const world = new BodyWorld(SEED);
      const body = spawnBand(SEED, findSpawn(SEED), 0, world)[0];
      body.x = x + 0.5;
      body.y = y + 0.5;
      body.goalX = x + 40;
      body.goalY = y;
      // Put to walk and left to walk: no decision of its own inside the step.
      body.action = 'wander';
      body.actionUntil = 1e9;
      body.energyKcal = 2500;
      body.waterL = 1;
      body.health = 1;
      body.fatigue = 0;
      body.injury = 0;
      const x0 = body.x;
      const y0 = body.y;
      // One step, so that what the walk answers for is the ground under the
      // feet and not sixty minutes of the body's own intentions.
      stepBodies(world, [body], 0, 2);
      return Math.hypot(body.x - x0, body.y - y0);
    };
    // The ground under the feet is the only difference: same seed, same world,
    // same body, same minutes, same goal.
    const onLoose = walk(loose!.x, loose!.y);
    const onFirm = walk(firm!.x, firm!.y);
    expect(bearingOf(tileAt(SEED, loose!.x, loose!.y).material))
      .toBeLessThan(bearingOf(tileAt(SEED, firm!.x, firm!.y).material));
    expect(onLoose).toBeLessThan(onFirm);
  });
});
