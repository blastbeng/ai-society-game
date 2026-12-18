// Does a place become a settlement, and does the world keep it? — measured, not
// asserted (session 161, issue #10).
//
//   npx tsx scripts/measure-settle.ts --days 600 --seeds 1234,7
//
// The band is stepped exactly as the server steps it, the gateway is off (no
// client is passed), and nothing here is authored: every founding is a `camp`
// event with `phase: 'taken'` carrying the author, the place, the tick and the
// reason, and every settlement is the record the world itself made. The script
// logs each founding, the open settlements at each sample with their footprint
// size and elevation range (checked against the terrain function), the words
// the band gives its ground, and finally reloads the world from its own
// snapshot and compares the hot state and the digest.
//
// It writes no file and changes no state outside its own process.

import { BODY, CAMP, WORLD, ageYearsAt, energyFraction, heldGround, holdersOf, openCamps } from '@ais/world';
import { Deliberator } from '../apps/server/src/deliberate';
import {
  createRuntime, hotState, placeNameOf, prepareSave, stateDigest, stepRuntime, type WorldRuntime,
} from '../apps/server/src/sim';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const DAYS = Number(arg('days', '600'));
const SEEDS = arg('seeds', '1234').split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n));
const STEP_MINUTES = Number(arg('step', '4'));
const SAMPLE_DAYS = Number(arg('sample', '50'));

interface Run {
  foundings: number;
  splits: number;
  maxOpen: number;
  twoAtOnce: number;
  firstTwoAtDay: number | null;
  terrainMismatch: number;
  reloadMismatch: number;
  digestMismatch: number;
  namedPlaces: number;
  unnamedOpen: number;
  /** The largest share of a place's holders the body layer itself called hungry, in [0,1]. */
  maxHungryShare: number;
  /** The largest number of grown holders hungry at once: the mouths a split could send. */
  maxHungryAdults: number;
  /** Place-hours in which a place was inside a strain episode (from the first failing look to `CAMP.EASE_MINUTES` of calm). */
  failingHours: number;
  /** The longest strain episode of one place, in hours: the patience is 12 h of hunger, 72 h spent. */
  longestStrainHours: number;
}

/**
 * Let the microtasks of a deliberator turn land, without sleeping: the server
 * asks its questions in the event loop after the tick and the deterministic
 * reflexes answer inside that turn. The same flush the demography harness uses.
 */
const flush = (): Promise<void> => new Promise<void>((resolve) => setImmediate(resolve));

async function run(seed: number): Promise<Run> {
  const rt: WorldRuntime = createRuntime({
    id: `settle-${seed}`, name: `settle-${seed}`, seed, owner_id: 'measure',
    tick: 0, speed: 1, paused: 0, sim_state: '{}', created_at: 0, updated_at: 0,
  });
  const deliberator = new Deliberator({ client: null, emit: () => {}, minRealMs: 0 });
  const count: Run = {
    foundings: 0, splits: 0, maxOpen: 0, twoAtOnce: 0, firstTwoAtDay: null,
    terrainMismatch: 0, reloadMismatch: 0, digestMismatch: 0, namedPlaces: 0, unnamedOpen: 0,
    maxHungryShare: 0, maxHungryAdults: 0, failingHours: 0, longestStrainHours: 0,
  };
  const end = DAYS * WORLD.MINUTES_PER_DAY;
  const started = Date.now();
  // The episode each place is living through (`strainedSince` in the state: it
  // begins on the first failing look and ends only after `CAMP.EASE_MINUTES` of
  // calm, so a nightly hunger that comes back is the same shortage), printed
  // when it begins and when it ends, once per change.
  const lastStrained = new Map<string, number | null>();
  let asked = 0;
  for (let tick = 0; tick < end; tick += STEP_MINUTES) {
    rt.row.tick = tick;
    const events = stepRuntime(rt);
    for (const e of events) {
      if (e.kind !== 'camp') continue;
      const d = e.data as Record<string, unknown>;
      if (d.phase === 'set-out') {
        // A band sending somebody to look is a search decided on the ground: it
        // is printed so a run that never founds says whether it ever looked.
        console.log(JSON.stringify({
          seed, day: Math.round(tick / WORLD.MINUTES_PER_DAY), phase: 'set-out',
          tick: Math.round(tick), by: d.by, to: d.to, distance: d.distance,
          hungry: d.hungry, fed: d.fed, picked: d.picked, spent: d.spent, holders: d.holders,
        }));
        continue;
      }
      if (d.phase !== 'taken') continue;
      count.foundings += 1;
      if (d.split === true) count.splits += 1;
      const settlement = rt.sim.settlements.find((s) => s.id === d.settlementId);
      // The footprint the event announces is the record the state holds, and
      // every tile's elevation level is the terrain's own.
      let levelsMatch = true;
      if (settlement) {
        for (const tile of settlement.footprint) {
          if (rt.bodyWorld.tile(tile.x, tile.y).level !== tile.level) levelsMatch = false;
        }
      } else {
        levelsMatch = false;
      }
      if (!levelsMatch) count.terrainMismatch += 1;
      console.log(JSON.stringify({
        seed, day: Math.round(tick / WORLD.MINUTES_PER_DAY), phase: 'taken',
        tick: d.tick, by: d.by, because: d.because, split: d.split,
        distance: d.distance, holders: d.holders, moved: d.moved, stayed: d.stayed,
        settlementId: d.settlementId, footprint: d.footprint,
        site: settlement ? {
          water: settlement.site.water, workable: settlement.site.workable,
          fed: settlement.site.fed, fuel: settlement.site.fuel,
          shelter: settlement.site.shelter, ford: settlement.site.ford,
        } : null,
        footprintMatchesTerrain: levelsMatch,
      }));
    }
    // What the place layer itself is reading: the same bodies, the same hunger
    // line (`BODY.HUNGER_BELOW`) and the same share the camp decides on. Printed
    // only when a place starts or stops failing, so a run that founds nothing
    // still says how close the band came and for how long.
    const now = rt.sim.lastBodyTick;
    for (const camp of openCamps(rt.sim.camps)) {
      const holders = holdersOf(camp, rt.sim.bodies);
      const hungryBodies = holders.filter((b) => energyFraction(b) < BODY.HUNGER_BELOW);
      const share = holders.length ? hungryBodies.length / holders.length : 0;
      const adults = hungryBodies.filter((b) => ageYearsAt(b, now) >= BODY.ADULT_AGE_YEARS).length;
      if (share > count.maxHungryShare) count.maxHungryShare = share;
      if (adults > count.maxHungryAdults) count.maxHungryAdults = adults;
      const was = lastStrained.get(camp.id) ?? null;
      if (was === null && camp.strainedSince !== null) {
        const ground = heldGround(rt.bodyWorld, camp.x, camp.y);
        lastStrained.set(camp.id, camp.strainedSince);
        console.log(JSON.stringify({
          seed, day: Number((now / WORLD.MINUTES_PER_DAY).toFixed(2)), phase: 'strain', state: 'begin',
          campId: camp.id, tick: Math.round(now), holders: holders.length, hungry: hungryBodies.length,
          hungryAdults: adults, share: Number(share.toFixed(2)),
          fed: Number(ground.fed.toFixed(3)), picked: Number(ground.picked.toFixed(3)),
          shareLine: CAMP.HUNGRY_SHARE, patienceMinutes: CAMP.PATIENCE_MINUTES,
          spentPatienceMinutes: CAMP.SPENT_PATIENCE_MINUTES, easeMinutes: CAMP.EASE_MINUTES,
        }));
      } else if (was !== null && camp.strainedSince === null) {
        lastStrained.set(camp.id, null);
        console.log(JSON.stringify({
          seed, day: Number((now / WORLD.MINUTES_PER_DAY).toFixed(2)), phase: 'strain', state: 'end',
          campId: camp.id, tick: Math.round(now), heldMinutes: Math.round(now - was),
        }));
      } else if (camp.strainedSince !== null) {
        count.failingHours += STEP_MINUTES / 60;
        const hours = (now - camp.strainedSince) / 60;
        if (hours > count.longestStrainHours) count.longestStrainHours = hours;
      }
    }
    const living = rt.sim.bodies.filter((b) => !b.cause);
    const openSettlements = rt.sim.settlements.filter((s) => s.until === null);
    if (openSettlements.length > count.maxOpen) count.maxOpen = openSettlements.length;
    if (openSettlements.length >= 2) {
      count.twoAtOnce += 1;
      const day = Math.round(tick / WORLD.MINUTES_PER_DAY);
      if (count.firstTwoAtDay === null) count.firstTwoAtDay = day;
    }
    if (tick % (WORLD.MINUTES_PER_DAY * SAMPLE_DAYS) === 0) {
      console.log(JSON.stringify({
        seed, day: Math.round(tick / WORLD.MINUTES_PER_DAY), phase: 'sample',
        alive: living.length, settlements: rt.sim.settlements.length,
        open: openSettlements.length,
        places: openSettlements.map((s) => {
          const levels = s.footprint.map((t) => t.level);
          const camp = rt.sim.camps.find((c) => c.id === s.campId);
          const holders = camp ? holdersOf(camp, rt.sim.bodies) : [];
          const ground = camp ? heldGround(rt.bodyWorld, camp.x, camp.y) : null;
          const hungry = holders.filter((b) => energyFraction(b) < CAMP.HUNGRY_RESERVE).length;
          return {
            id: s.id, x: s.x, y: s.y, because: s.because, by: s.by,
            holders: living.filter((b) => b.campId === s.campId).length,
            tiles: s.footprint.length,
            levels: levels.length ? [Math.min(...levels), Math.max(...levels)] : [],
            name: placeNameOf(rt, s.campId)?.word ?? null,
            // The ground the place stands on, read with the same function the
            // camp reads: it is what says whether a strain is coming.
            fed: ground ? Number(ground.fed.toFixed(3)) : null,
            picked: ground ? Number(ground.picked.toFixed(3)) : null,
            water: ground ? ground.water : null,
            hungry,
            hungryShare: holders.length ? Number((hungry / holders.length).toFixed(3)) : 0,
            strainedSince: camp && camp.strainedSince !== null ? Math.round(camp.strainedSince) : null,
            sentAt: camp && camp.sentAt !== null ? Math.round(camp.sentAt) : null,
          };
        }),
      }));
    }
    // The server's own turn: the will and the reflexes share the band's time
    // (even turns ask the will, odd turns ask the names and the talking), and
    // the microtasks a turn raises are let to land before the next step.
    deliberator.turn(rt, ++asked % 2 === 0);
    await flush();
    if (!living.length) {
      console.log(JSON.stringify({ seed, extinctAtDay: Math.round(tick / WORLD.MINUTES_PER_DAY) }));
      break;
    }
  }

  // Reload from the world's own snapshot: every body still walks on the ground
  // its record names, and the state comes back to the same bytes and digest.
  const beforeState = JSON.stringify(hotState(rt.sim));
  const beforeDigest = stateDigest(rt.row, rt.sim, 0);
  const restored = createRuntime(prepareSave(rt));
  for (const body of restored.sim.bodies) {
    const camp = restored.sim.camps.find((c) => c.id === body.campId);
    if (!camp) { count.reloadMismatch += 1; continue; }
    if (camp.until === null) {
      const settlement = restored.sim.settlements.find((s) => s.campId === camp.id);
      if (!settlement || settlement.until !== null) count.reloadMismatch += 1;
      if (settlement && (Math.round(settlement.x) !== Math.round(camp.x) || Math.round(settlement.y) !== Math.round(camp.y))) {
        count.reloadMismatch += 1;
      }
    }
  }
  if (JSON.stringify(hotState(restored.sim)) !== beforeState) count.reloadMismatch += 1;
  if (stateDigest(restored.row, restored.sim, 0) !== beforeDigest) count.digestMismatch += 1;

  let named = 0;
  let unnamed = 0;
  for (const s of rt.sim.settlements.filter((x) => x.until === null)) {
    if (placeNameOf(rt, s.campId)) named += 1;
    else unnamed += 1;
  }
  count.namedPlaces = named;
  count.unnamedOpen = unnamed;

  console.log(JSON.stringify({
    seed, days: Math.round(rt.row.tick / WORLD.MINUTES_PER_DAY),
    alive: rt.sim.bodies.filter((b) => !b.cause).length,
    settlements: rt.sim.settlements.length, openNow: rt.sim.settlements.filter((s) => s.until === null).length,
    ...count,
    sameAfterReload: count.reloadMismatch === 0 && count.digestMismatch === 0,
    cpuSeconds: Math.round((Date.now() - started) / 1000),
  }));
  return count;
}

async function main(): Promise<void> {
  const totals: Run = {
    foundings: 0, splits: 0, maxOpen: 0, twoAtOnce: 0, firstTwoAtDay: null,
    terrainMismatch: 0, reloadMismatch: 0, digestMismatch: 0, namedPlaces: 0, unnamedOpen: 0,
    maxHungryShare: 0, maxHungryAdults: 0, failingHours: 0, longestStrainHours: 0,
  };
  for (const seed of SEEDS) {
    const r = await run(seed);
    totals.foundings += r.foundings;
    totals.splits += r.splits;
    totals.maxOpen = Math.max(totals.maxOpen, r.maxOpen);
    totals.twoAtOnce += r.twoAtOnce;
    if (totals.firstTwoAtDay === null || (r.firstTwoAtDay !== null && r.firstTwoAtDay < totals.firstTwoAtDay)) {
      totals.firstTwoAtDay = r.firstTwoAtDay;
    }
    totals.terrainMismatch += r.terrainMismatch;
    totals.reloadMismatch += r.reloadMismatch;
    totals.digestMismatch += r.digestMismatch;
    totals.namedPlaces += r.namedPlaces;
    totals.unnamedOpen += r.unnamedOpen;
    totals.maxHungryShare = Math.max(totals.maxHungryShare, r.maxHungryShare);
    totals.maxHungryAdults = Math.max(totals.maxHungryAdults, r.maxHungryAdults);
    totals.failingHours += r.failingHours;
    totals.longestStrainHours = Math.max(totals.longestStrainHours, r.longestStrainHours);
  }
  console.log(JSON.stringify({ phase: 'totals', seeds: SEEDS, ...totals }));
}

void main();
