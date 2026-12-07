import { describe, expect, it } from 'vitest';
import {
  BODY, BodyWorld, FAUNA, FAUNA_SPECIES, WORLD, atWorkHere, catchableWithin, cellOf, chargerWithin, faunaIndex,
  findSpawn, gameAt, grazeLoss, herdAt, herdLand, herdsNear, predatorWithin, takeOf, takenAt, threatAt, tileAt,
  type FaunaMark, type HerdLand,
} from '../src';

/**
 * The animals of the world, unit 2 of the real-world programme.
 *
 * A herd is not state and not a sprite layer: it is a **pure function** of the
 * seed, the territory cell and the minute (`herdAt`), the same function the body
 * layer senses with and the map draws with. What the world keeps is only what the
 * band took (`FaunaMark`), exactly as it keeps the ground it ate.
 *
 * These tests are the mechanism, not a catalogue: the same seed gives the same
 * herds at the same minute; the ground founds none where it cannot feed one; a
 * herd thins the sward it stands on for the body too; a take feeds a body to the
 * calorie and leaves the herd smaller until it grows back.
 */

const SEED = 4242;

/**
 * The ground a cell founds, remembered for the run.
 *
 * `herdLand` reads the whole terrain field of its cell's centre, and the search
 * below walks thousands of cells: the memo is a cache of a pure function (an
 * evicted entry costs a computation and changes nothing), exactly like the one
 * the body layer and the map keep.
 */
const LAND = new Map<string, HerdLand>();
function landAt(seed: number, cx: number, cy: number): HerdLand {
  const key = `${seed},${cx},${cy}`;
  let found = LAND.get(key);
  if (!found) {
    found = herdLand(seed, cx, cy);
    LAND.set(key, found);
  }
  return found;
}

/** The first cell near the spawn whose ground satisfies `want`. */
function landWith(seed: number, want: (land: HerdLand) => boolean, span = 40): HerdLand {
  const spawn = findSpawn(seed);
  const { cx, cy } = cellOf(spawn.x, spawn.y);
  for (let r = 0; r <= span; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const found = landAt(seed, cx + dx, cy + dy);
        if (found.species && want(found)) return found;
      }
    }
  }
  throw new Error('no such land near the spawn');
}

const grazer = (land: HerdLand): boolean => FAUNA_SPECIES[land.species!].guild === 'grazer';
const hunter = (land: HerdLand): boolean => FAUNA_SPECIES[land.species!].guild === 'predator';
const smallGame = (land: HerdLand): boolean => FAUNA_SPECIES[land.species!].catchable;

describe('a herd is a pure function of the seed, the cell and the minute', () => {
  it('gives the same herd at the same minute, and the same ground founds it', () => {
    const land = landWith(SEED, grazer);
    const a = herdAt(SEED, land.cx, land.cy, 600)!;
    const b = herdAt(SEED, land.cx, land.cy, 600)!;
    expect(b).toEqual(a);
    expect(herdLand(SEED, land.cx, land.cy)).toEqual(land);
    // The animals stand on their ground and walk it: another minute is another
    // place, and the population is the cell's, not a dice per frame.
    const later = herdAt(SEED, land.cx, land.cy, 660)!;
    expect(later.count).toBe(a.count);
    expect(Math.hypot(later.x - a.x, later.y - a.y)).toBeGreaterThan(0);
  });

  it('founds a different world from a different seed', () => {
    const a = landWith(SEED, grazer);
    let differs = false;
    for (let cy = a.cy - 3; cy <= a.cy + 3 && !differs; cy++) {
      for (let cx = a.cx - 3; cx <= a.cx + 3 && !differs; cx++) {
        const one = herdLand(SEED, cx, cy);
        const two = herdLand(SEED + 1, cx, cy);
        differs = one.species !== two.species || one.count !== two.count;
      }
    }
    expect(differs).toBe(true);
  });

  it('is found by the same query the eyes and the senses share, across a cell edge', () => {
    const land = landWith(SEED, grazer);
    const herd = herdAt(SEED, land.cx, land.cy, 300)!;
    // The query point is put on the *other* side of the cell the herd belongs to,
    // which is the case a cell-overlap enumeration silently dropped (audited this
    // session): anything within the radius must be found, whichever cell it is in.
    const qx = herd.x + FAUNA.TERRITORY_TILES * 0.9;
    const qy = herd.y + FAUNA.TERRITORY_TILES * 0.9;
    const r = Math.hypot(herd.x - qx, herd.y - qy) + 0.5;
    const found = herdsNear(SEED, qx, qy, r, 300);
    expect(found.some((h) => h.cx === herd.cx && h.cy === herd.cy)).toBe(true);
    // And the brute force agrees with the query: whatever stands within the disc
    // is in the list, and nothing that stands outside it is.
    const brute: string[] = [];
    const span = Math.ceil((r + FAUNA.TERRITORY_TILES) / FAUNA.TERRITORY_TILES);
    const here = cellOf(qx, qy);
    for (let cy = here.cy - span; cy <= here.cy + span; cy++) {
      for (let cx = here.cx - span; cx <= here.cx + span; cx++) {
        const one = herdAt(SEED, cx, cy, 300);
        if (one && Math.hypot(one.x - qx, one.y - qy) <= Math.max(FAUNA.TERRITORY_TILES, r)) brute.push(`${cx},${cy}`);
      }
    }
    expect(found.map((h) => `${h.cx},${h.cy}`).sort()).toEqual(brute.sort());
  });
});

describe('the ground founds a herd only where it can feed one', () => {
  it('puts no herd on a cell whose centre is water or ice', () => {
    const spawn = findSpawn(SEED);
    const { cx, cy } = cellOf(spawn.x, spawn.y);
    let founded = 0;
    let bare = 0;
    for (let j = -8; j <= 8; j++) {
      for (let i = -8; i <= 8; i++) {
        const here = landAt(SEED, cx + i, cy + j);
        const centre = tileAt(SEED, here.x, here.y);
        const dry = !centre.water
          && centre.biome !== 'glacier' && centre.biome !== 'snow'
          && centre.biome !== 'ocean' && centre.biome !== 'shallow';
        if (here.species) {
          founded++;
          expect(dry).toBe(true);
          // A herd is on the ground its species can live on: the climate
          // envelope is the species' own, read from the same tile.
          const traits = FAUNA_SPECIES[here.species!];
          expect(centre.temperature).toBeGreaterThanOrEqual(traits.temp[0]);
          expect(centre.temperature).toBeLessThanOrEqual(traits.temp[1]);
        } else if (!dry) {
          bare++;
        }
      }
    }
    // The spawn is green with water within reach (the spawn rules guarantee it):
    // a 17×17 block of cells around it holds both herds and bare water.
    expect(founded).toBeGreaterThan(0);
    expect(bare).toBeGreaterThan(0);
  });

  it('found nothing on the water the spawn guarantees within reach', () => {
    const spawn = findSpawn(SEED);
    let checked = 0;
    for (let r = 0; r <= 140 && checked < 3; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const x = Math.round(spawn.x) + dx;
          const y = Math.round(spawn.y) + dy;
          if (!tileAt(SEED, x, y).water) continue;
          const { cx, cy } = cellOf(x, y);
          const here = landAt(SEED, cx, cy);
          if (!tileAt(SEED, here.x, here.y).water) continue;
          expect(here.species).toBeNull();
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(0);
  });
});

describe('a herd eats the ground it stands on, and is a larder on it', () => {
  it('thins the sward under a grazer and nothing past its reach', () => {
    const land = landWith(SEED, grazer);
    const herd = herdAt(SEED, land.cx, land.cy, 120)!;
    expect(herd.graze).toBeGreaterThan(0);
    // At its own feet the whole kernel is its own; past `GRAZE_TILES` nothing.
    expect(grazeLoss([herd], herd.x, herd.y)).toBeCloseTo(herd.graze, 9);
    expect(grazeLoss([herd], herd.x + FAUNA.GRAZE_TILES + 0.01, herd.y)).toBe(0);
    // And it falls off with distance, never in a step.
    const near = grazeLoss([herd], herd.x + 0.4, herd.y);
    const far = grazeLoss([herd], herd.x + 1.2, herd.y);
    expect(near).toBeGreaterThan(far);
  });

  it('is worth stopping for only where the animal stands within a stride', () => {
    const land = landWith(SEED, smallGame);
    const herd = herdAt(SEED, land.cx, land.cy, 240)!;
    // The floor separates "an animal at the feet" from "the trace of a herd at
    // the edge of its reach": a body on its way to a meadow stops for the first
    // and not for the second (session 123 — with no floor the band stopped at
    // picked ground beside a hare, foraged nothing and stopped conceiving).
    expect(gameAt([herd], herd.x, herd.y)).toBeGreaterThan(FAUNA.WORTH_HUNT_KCAL);
    expect(gameAt([herd], herd.x + FAUNA.GRAZE_TILES * 0.9, herd.y)).toBeLessThan(FAUNA.WORTH_HUNT_KCAL);
  });

  it('grazes nothing where a predator stands: a wolf does not eat grass', () => {
    const land = landWith(SEED, hunter);
    const herd = herdAt(SEED, land.cx, land.cy, 120)!;
    expect(grazeLoss([herd], herd.x, herd.y)).toBe(0);
  });

  it('is a place to walk to even where the sward is thin, because of the small game', () => {
    const land = landWith(SEED, smallGame);
    const herd = herdAt(SEED, land.cx, land.cy, 240)!;
    expect(gameAt([herd], herd.x, herd.y)).toBeGreaterThan(0);
    expect(gameAt([herd], herd.x + FAUNA.GRAZE_TILES + 1, herd.y)).toBe(0);
    // The body layer reads the same animals, on dry ground: the herd walks its
    // circuit, so the minute is chosen as the first one in which the tile the
    // animals stand on is a place a body can work. (A herd crossing a shore is a
    // herd on water, and no test should pretend otherwise.)
    const world = new BodyWorld(SEED);
    world.setHerds([]);
    let minute = 0;
    let spot: { x: number; y: number; herd: NonNullable<ReturnType<typeof herdAt>> } | null = null;
    for (let m = 200; m <= 1500 && !spot; m += 5) {
      world.now = m;
      const one = herdAt(SEED, land.cx, land.cy, m)!;
      const x = Math.round(one.x);
      const y = Math.round(one.y);
      if (world.local(x, y).walkable) spot = { x, y, herd: one };
      minute = m;
    }
    expect(spot).not.toBeNull();
    // The block cache is a cache of a pure function (`herdsHere`), refreshed
    // every `REFRESH_MINUTES`: cleared here so the reading below is the herd at
    // *this* minute, not the one it stood at when the block was last asked.
    world.now = minute;
    world.setHerds([]);
    // The tile the herd stands on is the tile its cell founds, so the senses find
    // it there — never a second fauna invented beside the drawn one.
    expect(world.herdsHere(spot!.herd.x, spot!.herd.y).length).toBeGreaterThan(0);
    const sense = world.local(spot!.x, spot!.y);
    expect(sense.graze + sense.game).toBeGreaterThan(0);
    expect(atWorkHere(world, 'forage', spot!.x, spot!.y)).toBe(true);
    expect(minute).toBeGreaterThan(0);
  });
});

describe('a take feeds a body and leaves the herd smaller until it grows back', () => {
  it('takes one animal at a time, to the calorie, and the population falls', () => {
    const land = landWith(SEED, smallGame);
    const minute = 480;
    const herd = herdAt(SEED, land.cx, land.cy, minute)!;
    const { animals, kcal } = takeOf(herd);
    expect(animals).toBeGreaterThanOrEqual(1);
    expect(kcal).toBeGreaterThan(0);
    // The meal is the animal's own mass, not a number invented for it.
    const traits = FAUNA_SPECIES[land.species!];
    expect(kcal).toBeCloseTo(animals * traits.massKg * FAUNA.MEAT_SHARE * FAUNA.KCAL_PER_KG_MEAT, 6);
    expect(takeOf(herd).animals).toBeLessThanOrEqual(Math.max(1, Math.floor(herd.count * FAUNA.TAKE_SHARE) + 1));

    const marks: FaunaMark[] = [];
    const world = new BodyWorld(SEED);
    world.now = minute;
    world.setHerds(marks);
    const got = world.takeHerd(herd, minute);
    // What leaves the herd arrives in the hand: the same calories, not a copy.
    expect(got).toBeCloseTo(kcal, 6);
    expect(marks).toHaveLength(1);
    expect(marks[0]).toMatchObject({ cx: land.cx, cy: land.cy, at: minute });
    expect(marks[0].taken).toBeGreaterThan(0);
    expect(marks[0].taken).toBeLessThanOrEqual(1);

    // The herd stands there smaller, at the same minute, from the same function.
    const after = herdAt(SEED, land.cx, land.cy, minute, faunaIndex(marks));
    expect(after === null || after.count < herd.count).toBe(true);
  });

  it('grows back on the documented days, in a straight line, and is whole again', () => {
    const land = landWith(SEED, smallGame);
    const at = 1000;
    const mark: FaunaMark = { cx: land.cx, cy: land.cy, at, taken: 0.4 };
    const full = FAUNA.HERD_REGROWTH_DAYS * WORLD.MINUTES_PER_DAY;
    expect(takenAt(mark, at)).toBeCloseTo(0.4, 9);
    expect(takenAt(mark, at + full / 2)).toBeCloseTo(0.2, 9);
    expect(takenAt(mark, at + full)).toBe(0);
    expect(takenAt(mark, at + full * 2)).toBe(0);
    // And the herd the ground founds is whole again, because it is the ground.
    const whole = herdAt(SEED, land.cx, land.cy, at + full, faunaIndex([mark]))!;
    const fresh = herdAt(SEED, land.cx, land.cy, at + full)!;
    expect(whole.count).toBe(fresh.count);
  });

  it('compounds what is missing instead of adding it: two takes never take more than all', () => {
    const land = landWith(SEED, smallGame);
    const minute = 2000;
    const marks: FaunaMark[] = [];
    const world = new BodyWorld(SEED);
    world.now = minute;
    world.setHerds(marks);
    let tick = minute;
    for (let i = 0; i < 40; i++) {
      const herd = herdAt(SEED, land.cx, land.cy, tick, faunaIndex(marks));
      if (!herd) break;
      world.takeHerd(herd, tick);
      tick += 1;
    }
    expect(marks).toHaveLength(1);
    expect(marks[0].taken).toBeLessThanOrEqual(1);
    // When the herd is gone, nothing stands there to take: the function says so.
    expect(herdAt(SEED, land.cx, land.cy, tick, faunaIndex(marks))).toBeNull();
  });
});

describe('the animals are danger as well as food', () => {
  it('puts fear in a body from the distance a predator is felt at', () => {
    const land = landWith(SEED, hunter);
    const herd = herdAt(SEED, land.cx, land.cy, 900)!;
    expect(FAUNA_SPECIES[land.species!].danger).toBeGreaterThan(0);
    const close = threatAt([herd], herd.x, herd.y);
    expect(close).toBeGreaterThan(0);
    expect(close).toBeLessThanOrEqual(1);
    expect(threatAt([herd], herd.x + FAUNA.THREAT_TILES + 1, herd.y)).toBe(0);
    expect(predatorWithin([herd], herd.x, herd.y, FAUNA.BITE_TILES)).not.toBeNull();
    expect(predatorWithin([herd], herd.x + FAUNA.BITE_TILES + 1, herd.y, FAUNA.BITE_TILES)).toBeNull();
    // A predator is not small game: empty hands take what empty hands can take.
    expect(catchableWithin([herd], herd.x, herd.y, FAUNA.GRAZE_TILES)).toBeNull();
  });

  it('frightens more than it feeds when it is a big dangerous grazer', () => {
    const land = landWith(SEED, (l) => grazer(l) && FAUNA_SPECIES[l.species!].danger > 0);
    const herd = herdAt(SEED, land.cx, land.cy, 900)!;
    expect(chargerWithin([herd], herd.x, herd.y, FAUNA.DANGER_RADIUS_TILES)).not.toBeNull();
    expect(chargerWithin([herd], herd.x + FAUNA.DANGER_RADIUS_TILES + 1, herd.y, FAUNA.DANGER_RADIUS_TILES)).toBeNull();
  });
});

describe('the herds are drawn from the same function the senses read', () => {
  it('keeps `BODY` out of the animal model: nothing here is a mind', () => {
    // The fauna module carries biology only: no need, no mood, no goal. This is
    // the fence that keeps a herd a herd (a policy-driven fauna is a later unit,
    // declared in `project_vision.md`, never smuggled in as data).
    const keys = Object.keys(FAUNA_SPECIES.hare).sort();
    expect(keys).toEqual([
      'catchable', 'danger', 'foodFloor', 'group', 'guild', 'massKg', 'moisture', 'paceMPerMin', 'plan', 'shoulderM', 'temp',
    ]);
    expect(BODY.EDIBLE_FOOD).toBeGreaterThan(0);
  });
});
