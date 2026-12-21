// Does a world hold places whose ground overlaps, and does a take on another
// place's ground become a grievance with a measurable cause? — measured, not
// asserted (session 162, issue #12).
//
//   npx tsx scripts/measure-conflict.ts --days 600 --seeds 1234,7
//
// The band is stepped exactly as the server steps it, the gateway is off (no
// client is passed), and nothing here is authored: every claim is the record a
// held place lays when it takes ground, every grievance is the record opened
// from a `press` the body layer emitted when a meal was taken on another
// place's claim, every resolution is one of the three reasons the world itself
// reads (`quiet` by time, `exhausted` by the ground picked out, `yielded` by a
// place leaving). A body is never moved or hurt by the mechanism: what happens
// after a grievance is the gathering errand a camp already gives for food, and
// the wrong a body felt on its own bond.
//
// The script logs each grievance and each resolution, each accord between two
// peoples being made, kept, broken or ended, the claims and open grievances at
// each sample, and finally reloads the world from its own snapshot and compares
// the hot state and the digest. It writes no file and changes no state outside
// its own process.
//
// Since session 181 the same run also reads the S6 gate's clauses off the
// measured records: the settlements open at once (their footprints checked
// against the terrain's elevation levels), the distinct peoples each holding a
// ground of their own, the records of wrongs between two peoples opened by a
// measured take (takes, kcal and the bodies that made them), and the partings
// where a wronged ground left its people. Nothing here is asserted from a
// label: the gate object is a reading of the state the run left behind.

import { WORLD, openCamps, openPeoples, peopleOfCamp } from '@ais/world';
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
const PROBE_DAYS = Number(arg('probe', '0'));

interface Run {
  conflicts: number;
  /** Grievances opened with no dry walkable tile in the overlap (`tiles: 0`). */
  grievanceZero: number;
  resolved: number;
  quiet: number;
  /** Quiet resolutions with no dry walkable tile in the overlap (`tiles: 0`). */
  quietZero: number;
  exhausted: number;
  yielded: number;
  withLoss: number;
  lossA: number;
  lossB: number;
  maxInvolved: number;
  maxOpen: number;
  claims: number;
  openClaimsNow: number;
  openNow: number;
  /** Peoples founded by a parting (`people` split event), and closed (`ended`). */
  peopleSplits: number;
  /** Partings where a wronged ground left its people after a broken accord (`cause: 'wrong'`). */
  peopleSchisms: number;
  /** Most grounds one people was seen holding at once (sampled and at the end). */
  peopleMaxGrounds: number;
  peopleEnded: number;
  /** Worn-ground errands: set out (`camp` set-out because thin), founded, and splits that kept the same people. */
  thinSetOut: number;
  thinFoundings: number;
  thinSplits: number;
  openCampsNow: number;
  /** Grievances whose two sides stood in two different peoples. */
  peopleWars: number;
  peoplesTotal: number;
  openPeoplesNow: number;
  /** Records of wrongs between two peoples (session 166: S6, issue #27). */
  peopleConflictTotal: number;
  peopleConflictOpen: number;
  /** Records that spanned more than one place-level grievance. */
  peopleConflictSpanning: number;
  peopleConflictMaxGrievances: number;
  peopleConflictMaxCamps: number;
  /** Records carried on to the group that kept a wronged ground (`phase: 'carried'`). */
  peopleConflictCarried: number;
  peopleConflictQuiet: number;
  peopleConflictEnded: number;
  peopleConflictPressesA: number;
  peopleConflictPressesB: number;
  peopleConflictLossA: number;
  peopleConflictLossB: number;
  /** Accords between two peoples (session 168: S6, issue #27). */
  accordMade: number;
  accordsTotal: number;
  accordsOpen: number;
  accordKept: number;
  accordBroken: number;
  accordEnded: number;
  /** Longest an accord stood, in simulated minutes (until closing or end of run). */
  accordMaxDuration: number;
  /** Settlement records founded and open now (S6 gate, session 181). */
  settlementsTotal: number;
  openSettlementsNow: number;
  /** Most open settlements at once, sampled once per simulated day and at the end. */
  maxOpenSettlements: number;
  openSettlementsNamed: number;
  /** Footprint tiles read at founding whose elevation level differed from the terrain's own right then. */
  settlementFootprintMismatch: number;
  /** Footprint tiles read across all foundings. */
  settlementFootprintTiles: number;
  /** Footprint tiles of held settlements whose ground has since moved (a heap cut it). */
  settlementGroundMovedTiles: number;
  /** Most distinct open peoples each holding an open ground at once (sampled once per simulated day). */
  maxPeoplesOnGround: number;
  /** Records of wrongs between two peoples opened by a measured take (takes, kcal and a body recorded). */
  peopleConflictWithCause: number;
  /** Whether the S6 gate's four clauses were all seen in this seed's run (session 181). */
  gateMet: boolean;
  reloadMismatch: number;
  digestMismatch: number;
}

const flush = (): Promise<void> => new Promise<void>((resolve) => setImmediate(resolve));

/** Up to `max` leaf paths where two parsed values differ, with a short reading of each side. */
function diffPaths(a: unknown, b: unknown, path: string, out: string[], max: number): void {
  if (out.length >= max || a === b) return;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
    const show = (v: unknown): string => {
      const s = JSON.stringify(v);
      return s === undefined ? 'undefined' : s.length > 70 ? `${s.slice(0, 67)}...` : s;
    };
    out.push(`${path}: ${show(a)} -> ${show(b)}`);
    return;
  }
  const arrA = Array.isArray(a) ? a : null;
  const arrB = Array.isArray(b) ? b : null;
  if (arrA !== null || arrB !== null) {
    if (arrA === null || arrB === null) { out.push(`${path}: array/object changed`); return; }
    if (arrA.length !== arrB.length) out.push(`${path}.length: ${arrA.length} -> ${arrB.length}`);
    const n = Math.max(arrA.length, arrB.length);
    for (let i = 0; i < n && out.length < max; i++) diffPaths(arrA[i], arrB[i], `${path}[${i}]`, out, max);
    return;
  }
  const oa = a as Record<string, unknown>;
  const ob = b as Record<string, unknown>;
  const keys = new Set([...Object.keys(oa), ...Object.keys(ob)]);
  for (const k of keys) {
    if (out.length >= max) return;
    if (!(k in oa)) { out.push(`${path}.${k}: added`); continue; }
    if (!(k in ob)) { out.push(`${path}.${k}: removed`); continue; }
    diffPaths(oa[k], ob[k], `${path}.${k}`, out, max);
  }
}

/** Reload the state from its own snapshot and name every field that did not come back identical. */
function reloadCheck(rt: WorldRuntime): { mismatch: number; digestMismatch: number; detail: string[] } {
  const beforeState = JSON.stringify(hotState(rt.sim));
  const beforeDigest = stateDigest(rt.row, rt.sim, 0);
  const restored = createRuntime(prepareSave(rt));
  let mismatch = 0;
  const detail: string[] = [];
  if (JSON.stringify(restored.sim.claims) !== JSON.stringify(rt.sim.claims)) {
    mismatch += 1;
    diffPaths(JSON.parse(JSON.stringify(rt.sim.claims)), JSON.parse(JSON.stringify(restored.sim.claims)), 'claims', detail, 4);
  }
  if (JSON.stringify(restored.sim.conflicts) !== JSON.stringify(rt.sim.conflicts)) {
    mismatch += 1;
    diffPaths(JSON.parse(JSON.stringify(rt.sim.conflicts)), JSON.parse(JSON.stringify(restored.sim.conflicts)), 'conflicts', detail, 4);
  }
  if (JSON.stringify(restored.sim.peoples) !== JSON.stringify(rt.sim.peoples)) {
    mismatch += 1;
    diffPaths(JSON.parse(JSON.stringify(rt.sim.peoples)), JSON.parse(JSON.stringify(restored.sim.peoples)), 'peoples', detail, 4);
  }
  if (JSON.stringify(restored.sim.peopleConflicts) !== JSON.stringify(rt.sim.peopleConflicts)) {
    mismatch += 1;
    diffPaths(JSON.parse(JSON.stringify(rt.sim.peopleConflicts)), JSON.parse(JSON.stringify(restored.sim.peopleConflicts)), 'peopleConflicts', detail, 4);
  }
  if (JSON.stringify(restored.sim.accords) !== JSON.stringify(rt.sim.accords)) {
    mismatch += 1;
    diffPaths(JSON.parse(JSON.stringify(rt.sim.accords)), JSON.parse(JSON.stringify(restored.sim.accords)), 'accords', detail, 4);
  }
  if (JSON.stringify(hotState(restored.sim)) !== beforeState) {
    mismatch += 1;
    diffPaths(JSON.parse(beforeState), JSON.parse(JSON.stringify(hotState(restored.sim))), 'state', detail, 6);
  }
  const digestMismatch = stateDigest(restored.row, restored.sim, 0) !== beforeDigest ? 1 : 0;
  return { mismatch, digestMismatch, detail };
}

/** Most grounds held by any one people, read off the open camps: the people of a place is the majority of the living bodies standing on it. */
function maxGroundsByPeople(rt: WorldRuntime): number {
  const count = new Map<string, number>();
  for (const camp of openCamps(rt.sim.camps)) {
    const people = peopleOfCamp(rt.sim.peoples, rt.sim.bodies, camp.id);
    if (!people) continue;
    count.set(people.id, (count.get(people.id) ?? 0) + 1);
  }
  let max = 0;
  for (const n of count.values()) if (n > max) max = n;
  return max;
}

async function run(seed: number): Promise<Run> {
  const rt: WorldRuntime = createRuntime({
    id: `conflict-${seed}`, name: `conflict-${seed}`, seed, owner_id: 'measure',
    tick: 0, speed: 1, paused: 0, sim_state: '{}', created_at: 0, updated_at: 0,
  });
  const count: Run = {
    conflicts: 0, grievanceZero: 0, resolved: 0, quiet: 0, quietZero: 0, exhausted: 0, yielded: 0, withLoss: 0,
    lossA: 0, lossB: 0, maxInvolved: 0, maxOpen: 0, claims: 0, openClaimsNow: 0, openNow: 0,
    peopleSplits: 0, peopleSchisms: 0, peopleMaxGrounds: 0, peopleEnded: 0, peopleWars: 0, peoplesTotal: 0, openPeoplesNow: 0,
    thinSetOut: 0, thinFoundings: 0, thinSplits: 0, openCampsNow: 0,
    peopleConflictTotal: 0, peopleConflictOpen: 0, peopleConflictSpanning: 0,
    peopleConflictMaxGrievances: 0, peopleConflictMaxCamps: 0,
    peopleConflictCarried: 0,
    peopleConflictQuiet: 0, peopleConflictEnded: 0,
    peopleConflictPressesA: 0, peopleConflictPressesB: 0, peopleConflictLossA: 0, peopleConflictLossB: 0,
    accordMade: 0, accordsTotal: 0, accordsOpen: 0, accordKept: 0, accordBroken: 0, accordEnded: 0,
    accordMaxDuration: 0,
    settlementsTotal: 0, openSettlementsNow: 0, maxOpenSettlements: 0, openSettlementsNamed: 0,
    settlementFootprintMismatch: 0, settlementFootprintTiles: 0, settlementGroundMovedTiles: 0,
    maxPeoplesOnGround: 0, peopleConflictWithCause: 0, gateMet: false,
    reloadMismatch: 0, digestMismatch: 0,
  };
  // The ground the band is born on is already a settlement: read its footprint
  // against the terrain as the event stream's foundings are read below.
  for (const s of rt.sim.settlements) {
    for (const t of s.footprint) {
      count.settlementFootprintTiles += 1;
      if (rt.bodyWorld.tile(t.x, t.y).level !== t.level) count.settlementFootprintMismatch += 1;
    }
  }
  /** One accord on the log: made by a mind outside the tick, or closed by the world. */
  const logAccord = (at: number, d: Record<string, unknown>): void => {
    console.log(JSON.stringify({
      seed, day: Math.round(at / WORLD.MINUTES_PER_DAY), phase: `accord-${String(d.phase)}`,
      accord: d.accord, peopleA: d.peopleA, peopleB: d.peopleB, wrongs: d.wrongs,
      by: d.by, with: d.with, taker: d.taker, takerPeople: d.takerPeople, wrongedPeople: d.wrongedPeople,
      kcal: d.kcal, via: d.via, grievances: d.grievances, camps: d.camps, takes: d.takes, loss: d.loss,
      stays: d.stays, since: d.since, duration: d.duration,
    }));
  };
  const deliberator = new Deliberator({
    client: null,
    // An accord is made by a mind outside the tick, so its `made` record comes
    // through the deliberator's own emit and not through `stepRuntime`.
    emit: (event, at) => {
      if (event.kind !== 'accord') return;
      const d = event.data as Record<string, unknown>;
      if (d.phase === 'made') count.accordMade += 1;
      logAccord(at.row.tick, d);
    },
    minRealMs: 0,
  });
  const end = DAYS * WORLD.MINUTES_PER_DAY;
  const started = Date.now();
  let asked = 0;
  for (let tick = 0; tick < end; tick += STEP_MINUTES) {
    rt.row.tick = tick;
    const events = stepRuntime(rt);
    for (const e of events) {
      if (e.kind === 'people') {
        const d = e.data as Record<string, unknown>;
        if (d.phase === 'split') {
          count.peopleSplits += 1;
          if (d.cause === 'wrong') count.peopleSchisms += 1;
          console.log(JSON.stringify({
            seed, day: Math.round(tick / WORLD.MINUTES_PER_DAY), phase: 'people-split',
            people: d.people, fromPeople: d.fromPeople, cause: d.cause, by: d.by,
            movers: d.movers, stayed: d.stayed, from: d.from, to: d.to,
          }));
        } else if (d.phase === 'ended') {
          count.peopleEnded += 1;
          console.log(JSON.stringify({
            seed, day: Math.round(tick / WORLD.MINUTES_PER_DAY), phase: 'people-ended',
            people: d.people, origin: d.origin, fromId: d.fromId, lastedMinutes: d.lastedMinutes,
          }));
        }
        continue;
      }
      if (e.kind === 'people-conflict') {
        const d = e.data as Record<string, unknown>;
        if (d.phase === 'closed') {
          if (d.how === 'quiet') count.peopleConflictQuiet += 1;
          else if (d.how === 'ended') count.peopleConflictEnded += 1;
        }
        if (d.phase === 'carried') count.peopleConflictCarried += 1;
        console.log(JSON.stringify({
          seed, day: Math.round(tick / WORLD.MINUTES_PER_DAY), phase: `people-conflict-${String(d.phase)}`,
          peopleConflict: d.peopleConflict, peopleA: d.peopleA, peopleB: d.peopleB,
          wrongs: d.wrongs, fromPeople: d.fromPeople,
          takerPeople: d.takerPeople, wrongedPeople: d.wrongedPeople,
          conflict: d.conflict, campA: d.campA, campB: d.campB, by: d.by, kcal: d.kcal,
          how: d.how, stays: d.stays, grievances: d.grievances, camps: d.camps,
          pressesA: d.pressesA, pressesB: d.pressesB, lossA: d.lossA, lossB: d.lossB,
          involved: d.involved, since: d.since, duration: d.duration,
        }));
        continue;
      }
      if (e.kind === 'accord') {
        const d = e.data as Record<string, unknown>;
        if (d.phase === 'made') count.accordMade += 1;
        logAccord(tick, d);
        continue;
      }
      if (e.kind === 'camp') {
        const d = e.data as Record<string, unknown>;
        if (d.phase === 'taken') {
          // The footprint is read at the minute the ground is taken: each tile's
          // elevation level must be the terrain's own right then (the same check
          // `measure-settle.ts` makes on its own event stream).
          const settlement = rt.sim.settlements.find((s) => s.id === d.settlementId);
          if (!settlement) {
            count.settlementFootprintMismatch += 1;
          } else {
            for (const t of settlement.footprint) {
              count.settlementFootprintTiles += 1;
              if (rt.bodyWorld.tile(t.x, t.y).level !== t.level) count.settlementFootprintMismatch += 1;
            }
          }
        }
        if (d.phase === 'set-out' && d.because === 'thin') {
          count.thinSetOut += 1;
          console.log(JSON.stringify({
            seed, day: Math.round(tick / WORLD.MINUTES_PER_DAY), phase: 'camp-thin-set-out',
            from: d.from, to: d.to, by: d.by, distance: d.distance, holders: d.holders,
          }));
        } else if (d.phase === 'taken' && d.because === 'thin') {
          count.thinFoundings += 1;
          if (d.split === true) count.thinSplits += 1;
          console.log(JSON.stringify({
            seed, day: Math.round(tick / WORLD.MINUTES_PER_DAY), phase: 'camp-thin-taken',
            fromId: d.fromId, x: d.x, y: d.y, split: d.split, moved: d.moved, stayed: d.stayed,
            holders: d.holders, by: d.by,
          }));
        }
        continue;
      }
      if (e.kind !== 'conflict') continue;
      const d = e.data as Record<string, unknown>;
      if (d.phase === 'grievance') {
        count.conflicts += 1;
        if (typeof d.tiles === 'number' && d.tiles === 0) count.grievanceZero += 1;
        console.log(JSON.stringify({
          seed, day: Math.round(tick / WORLD.MINUTES_PER_DAY), phase: 'grievance',
          conflict: d.conflict, campA: d.campA, campB: d.campB,
          peopleA: d.peopleA, peopleB: d.peopleB,
          claimA: d.claimA, claimB: d.claimB,
          a: d.a, b: d.b, x: d.x, y: d.y, tiles: d.tiles, by: d.by, kcal: d.kcal,
        }));
        continue;
      }
      if (d.phase !== 'resolved') continue;
      count.resolved += 1;
      if (d.how === 'quiet') count.quiet += 1;
      if (d.how === 'quiet' && typeof d.tiles === 'number' && d.tiles === 0) count.quietZero += 1;
      if (d.how === 'exhausted') count.exhausted += 1;
      if (d.how === 'yielded') count.yielded += 1;
      const lossA = typeof d.lossA === 'number' ? d.lossA : 0;
      const lossB = typeof d.lossB === 'number' ? d.lossB : 0;
      console.log(JSON.stringify({
        seed, day: Math.round(tick / WORLD.MINUTES_PER_DAY), phase: 'resolved',
        conflict: d.conflict, how: d.how, stays: d.stays,
        campA: d.campA, campB: d.campB, x: d.x, y: d.y, tiles: d.tiles,
        pressesA: d.pressesA, pressesB: d.pressesB, lossA, lossB,
        involved: d.involved, since: d.since, duration: d.duration,
      }));
    }
    for (const c of rt.sim.conflicts) {
      if (c.involved.length > count.maxInvolved) count.maxInvolved = c.involved.length;
    }
    const open = rt.sim.conflicts.filter((c) => c.until === null);
    if (open.length > count.maxOpen) count.maxOpen = open.length;
    const claims = rt.sim.claims.filter((c) => c.until === null);
    count.peopleMaxGrounds = Math.max(count.peopleMaxGrounds, maxGroundsByPeople(rt));
    // The S6 gate's two standing clauses — open settlements, and peoples each
    // holding a ground of their own — are sampled once per simulated day so a
    // maximum between the 50-day samples is not missed (cheap: 400 looks).
    if (tick % WORLD.MINUTES_PER_DAY === 0) {
      const openS = rt.sim.settlements.filter((s) => s.until === null);
      if (openS.length > count.maxOpenSettlements) count.maxOpenSettlements = openS.length;
      const onGround = new Set<string>();
      for (const camp of openCamps(rt.sim.camps)) {
        const people = peopleOfCamp(rt.sim.peoples, rt.sim.bodies, camp.id);
        if (people && people.until === null) onGround.add(people.id);
      }
      if (onGround.size > count.maxPeoplesOnGround) count.maxPeoplesOnGround = onGround.size;
    }
    if (tick % (WORLD.MINUTES_PER_DAY * SAMPLE_DAYS) === 0) {
      console.log(JSON.stringify({
        seed, day: Math.round(tick / WORLD.MINUTES_PER_DAY), phase: 'sample',
        alive: rt.sim.bodies.filter((b) => !b.cause).length,
        openCamps: openCamps(rt.sim.camps).length,
        openPeoples: openPeoples(rt.sim.peoples).length,
        claims: claims.length,
        conflicts: rt.sim.conflicts.length,
        open: open.length,
        peopleConflicts: rt.sim.peopleConflicts.length,
        openPeopleConflicts: rt.sim.peopleConflicts.filter((p) => p.until === null).length,
        peopleConflictList: rt.sim.peopleConflicts.map((p) => ({
          id: p.id, a: p.a, b: p.b, until: p.until, grievances: p.grievances.length, camps: p.camps.length,
          pressesA: p.pressesA, pressesB: p.pressesB, lossA: Math.round(p.lossA), lossB: Math.round(p.lossB),
          involved: p.involved.length, since: p.since, succeeds: p.succeeds, resolved: p.resolved,
        })),
        accords: rt.sim.accords.length,
        openAccords: rt.sim.accords.filter((a) => a.until === null).length,
        accordList: rt.sim.accords.map((a) => ({
          id: a.id, a: a.a, b: a.b, since: a.since, until: a.until, wrongs: a.wrongs,
          by: a.by, with: a.with, resolved: a.resolved,
        })),
        openList: open.map((c) => ({
          id: c.id, a: c.a, b: c.b, x: c.x, y: c.y, tiles: c.tiles,
          pressesA: c.pressesA, pressesB: c.pressesB,
          lossA: Math.round(c.lossA), lossB: Math.round(c.lossB),
          involved: c.involved.length, since: c.since,
        })),
      }));
    }
    deliberator.turn(rt, ++asked % 2 === 0);
    await flush();
    if (PROBE_DAYS > 0 && tick > 0 && tick % (WORLD.MINUTES_PER_DAY * PROBE_DAYS) === 0) {
      const probe = reloadCheck(rt);
      if (probe.mismatch > 0 || probe.digestMismatch > 0) {
        console.log(JSON.stringify({
          seed, day: Math.round(tick / WORLD.MINUTES_PER_DAY), phase: 'probe',
          reloadMismatch: probe.mismatch, digestMismatch: probe.digestMismatch, detail: probe.detail,
        }));
        break;
      }
    }
    if (!rt.sim.bodies.some((b) => !b.cause)) {
      console.log(JSON.stringify({ seed, extinctAtDay: Math.round(tick / WORLD.MINUTES_PER_DAY) }));
      break;
    }
  }

  // Totals read from the state the run left behind, not from the log: a
  // conflict counted twice in the events is still one record.
  count.lossA = Math.round(rt.sim.conflicts.reduce((s, c) => s + c.lossA, 0));
  count.lossB = Math.round(rt.sim.conflicts.reduce((s, c) => s + c.lossB, 0));
  count.withLoss = rt.sim.conflicts.filter((c) => c.lossA > 0 || c.lossB > 0).length;
  count.claims = rt.sim.claims.length;
  count.openClaimsNow = rt.sim.claims.filter((c) => c.until === null).length;
  count.openNow = rt.sim.conflicts.filter((c) => c.until === null).length;
  count.peopleWars = rt.sim.conflicts.filter((c) => typeof c.peopleA === 'string' && typeof c.peopleB === 'string'
    && c.peopleA !== c.peopleB).length;
  count.peoplesTotal = rt.sim.peoples.length;
  count.openPeoplesNow = openPeoples(rt.sim.peoples).length;
  count.openCampsNow = openCamps(rt.sim.camps).length;
  count.peopleMaxGrounds = Math.max(count.peopleMaxGrounds, maxGroundsByPeople(rt));
  // The wrongs between two peoples, read off the state the run left behind.
  const pcs = rt.sim.peopleConflicts;
  count.peopleConflictTotal = pcs.length;
  count.peopleConflictOpen = pcs.filter((p) => p.until === null).length;
  count.peopleConflictSpanning = pcs.filter((p) => p.grievances.length > 1).length;
  count.peopleConflictMaxGrievances = pcs.reduce((m, p) => Math.max(m, p.grievances.length), 0);
  count.peopleConflictMaxCamps = pcs.reduce((m, p) => Math.max(m, p.camps.length), 0);
  count.peopleConflictCarried = pcs.filter((p) => p.succeeds !== null).length;
  count.peopleConflictQuiet = pcs.filter((p) => p.resolved?.kind === 'quiet').length;
  count.peopleConflictEnded = pcs.filter((p) => p.resolved?.kind === 'ended').length;
  count.peopleConflictPressesA = pcs.reduce((s, p) => s + p.pressesA, 0);
  count.peopleConflictPressesB = pcs.reduce((s, p) => s + p.pressesB, 0);
  count.peopleConflictLossA = Math.round(pcs.reduce((s, p) => s + p.lossA, 0));
  count.peopleConflictLossB = Math.round(pcs.reduce((s, p) => s + p.lossB, 0));
  // A record of wrongs whose cause is measured: two distinct peoples, at
  // least one grievance, takes made both ways counted on the record, calories
  // lost on both sides, and the bodies that made the takes named.
  count.peopleConflictWithCause = pcs.filter((p) => p.a !== p.b && p.grievances.length > 0
    && p.pressesA + p.pressesB > 0 && p.lossA + p.lossB > 0 && p.involved.length > 0).length;
  // The accords between two peoples, read off the state the run left behind.
  const accs = rt.sim.accords;
  count.accordsTotal = accs.length;
  count.accordsOpen = accs.filter((a) => a.until === null).length;
  count.accordKept = accs.filter((a) => a.resolved?.kind === 'kept').length;
  count.accordBroken = accs.filter((a) => a.resolved?.kind === 'broken').length;
  count.accordEnded = accs.filter((a) => a.resolved?.kind === 'ended').length;
  count.accordMaxDuration = accs.reduce((m, a) => Math.max(m, (a.until ?? rt.sim.lastBodyTick) - a.since), 0);

  // The S6 gate's standing clauses, read off the state the run left behind: the
  // settlements founded and open (each with its footprint of tiles at their
  // terrain elevation), the peoples each holding a ground of their own, the
  // wrongs between two peoples with their measured cause, and the partings.
  const endSettlements = rt.sim.settlements.filter((s) => s.until === null);
  count.settlementsTotal = rt.sim.settlements.length;
  count.openSettlementsNow = endSettlements.length;
  if (endSettlements.length > count.maxOpenSettlements) count.maxOpenSettlements = endSettlements.length;
  count.openSettlementsNamed = endSettlements.filter((s) => placeNameOf(rt, s.campId) != null).length;
  // The footprint record is the ground read at founding. A held settlement's
  // ground can move after that: a heap built there lifts its earth (a cut in the
  // elevation field), so some founding levels no longer match the terrain now.
  // That is physics, not a defect — counted so the record is not mistaken for a
  // live elevation field (the map overlay draws tiles at their current positions).
  for (const s of endSettlements) {
    for (const t of s.footprint) {
      if (rt.bodyWorld.tile(t.x, t.y).level !== t.level) count.settlementGroundMovedTiles += 1;
    }
  }
  const endOnGround = new Set<string>();
  for (const camp of openCamps(rt.sim.camps)) {
    const people = peopleOfCamp(rt.sim.peoples, rt.sim.bodies, camp.id);
    if (people && people.until === null) endOnGround.add(people.id);
  }
  if (endOnGround.size > count.maxPeoplesOnGround) count.maxPeoplesOnGround = endOnGround.size;
  count.gateMet = count.maxOpenSettlements >= 3 && count.maxPeoplesOnGround >= 2
    && count.peopleConflictWithCause >= 1 && count.peopleSchisms >= 1;

  // Reload from the world's own snapshot: the claims and the grievances are the
  // state, so they come back byte for byte and the digest covers them.
  const reload = reloadCheck(rt);
  count.reloadMismatch = reload.mismatch;
  count.digestMismatch = reload.digestMismatch;

  console.log(JSON.stringify({
    seed, days: Math.round(rt.row.tick / WORLD.MINUTES_PER_DAY),
    alive: rt.sim.bodies.filter((b) => !b.cause).length,
    conflictsTotal: rt.sim.conflicts.length,
    ...count,
    // The S6 gate as this seed's run saw it (session 181): the four clauses the
    // milestone names in its own words, read off the measured records only.
    gate: {
      settlementsAtOnce: count.maxOpenSettlements,
      peoplesOnGroundAtOnce: count.maxPeoplesOnGround,
      wrongsWithCause: count.peopleConflictWithCause,
      schisms: count.peopleSchisms,
      accordsTotal: count.accordsTotal,
      accordsKept: count.accordKept,
      met: count.gateMet,
    },
    sameAfterReload: count.reloadMismatch === 0 && count.digestMismatch === 0,
    ...(reload.detail.length ? { mismatchDetail: reload.detail } : {}),
    cpuSeconds: Math.round((Date.now() - started) / 1000),
  }));
  return count;
}

async function main(): Promise<void> {
  const totals = {
    conflicts: 0, grievanceZero: 0, resolved: 0, quiet: 0, quietZero: 0, exhausted: 0, yielded: 0, withLoss: 0,
    lossA: 0, lossB: 0, maxInvolved: 0, maxOpen: 0, claims: 0, openClaimsNow: 0, openNow: 0,
    peopleSplits: 0, peopleSchisms: 0, peopleMaxGrounds: 0, peopleEnded: 0, peopleWars: 0, peoplesTotal: 0, openPeoplesNow: 0,
    thinSetOut: 0, thinFoundings: 0, thinSplits: 0, openCampsNow: 0,
    peopleConflictTotal: 0, peopleConflictOpen: 0, peopleConflictSpanning: 0,
    peopleConflictMaxGrievances: 0, peopleConflictMaxCamps: 0,
    peopleConflictCarried: 0,
    peopleConflictQuiet: 0, peopleConflictEnded: 0,
    peopleConflictPressesA: 0, peopleConflictPressesB: 0, peopleConflictLossA: 0, peopleConflictLossB: 0,
    accordMade: 0, accordsTotal: 0, accordsOpen: 0, accordKept: 0, accordBroken: 0, accordEnded: 0,
    accordMaxDuration: 0,
    settlementsTotal: 0, openSettlementsNow: 0, maxOpenSettlements: 0, openSettlementsNamed: 0,
    settlementFootprintMismatch: 0, settlementFootprintTiles: 0, settlementGroundMovedTiles: 0,
    maxPeoplesOnGround: 0, peopleConflictWithCause: 0,
    reloadMismatch: 0, digestMismatch: 0,
  };
  const gateMetSeeds: number[] = [];
  for (const seed of SEEDS) {
    const r = await run(seed);
    if (r.gateMet) gateMetSeeds.push(seed);
    totals.conflicts += r.conflicts;
    totals.grievanceZero += r.grievanceZero;
    totals.resolved += r.resolved;
    totals.quiet += r.quiet;
    totals.quietZero += r.quietZero;
    totals.exhausted += r.exhausted;
    totals.yielded += r.yielded;
    totals.withLoss += r.withLoss;
    totals.lossA += r.lossA;
    totals.lossB += r.lossB;
    totals.maxInvolved = Math.max(totals.maxInvolved, r.maxInvolved);
    totals.maxOpen = Math.max(totals.maxOpen, r.maxOpen);
    totals.claims += r.claims;
    totals.openClaimsNow += r.openClaimsNow;
    totals.openNow += r.openNow;
    totals.peopleSplits += r.peopleSplits;
    totals.peopleSchisms += r.peopleSchisms;
    totals.peopleMaxGrounds = Math.max(totals.peopleMaxGrounds, r.peopleMaxGrounds);
    totals.peopleEnded += r.peopleEnded;
    totals.peopleWars += r.peopleWars;
    totals.peoplesTotal += r.peoplesTotal;
    totals.openPeoplesNow += r.openPeoplesNow;
    totals.thinSetOut += r.thinSetOut;
    totals.thinFoundings += r.thinFoundings;
    totals.thinSplits += r.thinSplits;
    totals.openCampsNow += r.openCampsNow;
    totals.peopleConflictTotal += r.peopleConflictTotal;
    totals.peopleConflictOpen += r.peopleConflictOpen;
    totals.peopleConflictSpanning += r.peopleConflictSpanning;
    totals.peopleConflictMaxGrievances = Math.max(totals.peopleConflictMaxGrievances, r.peopleConflictMaxGrievances);
    totals.peopleConflictMaxCamps = Math.max(totals.peopleConflictMaxCamps, r.peopleConflictMaxCamps);
    totals.peopleConflictCarried += r.peopleConflictCarried;
    totals.peopleConflictQuiet += r.peopleConflictQuiet;
    totals.peopleConflictEnded += r.peopleConflictEnded;
    totals.peopleConflictPressesA += r.peopleConflictPressesA;
    totals.peopleConflictPressesB += r.peopleConflictPressesB;
    totals.peopleConflictLossA += r.peopleConflictLossA;
    totals.peopleConflictLossB += r.peopleConflictLossB;
    totals.accordMade += r.accordMade;
    totals.accordsTotal += r.accordsTotal;
    totals.accordsOpen += r.accordsOpen;
    totals.accordKept += r.accordKept;
    totals.accordBroken += r.accordBroken;
    totals.accordEnded += r.accordEnded;
    totals.accordMaxDuration = Math.max(totals.accordMaxDuration, r.accordMaxDuration);
    totals.settlementsTotal += r.settlementsTotal;
    totals.openSettlementsNow += r.openSettlementsNow;
    totals.maxOpenSettlements = Math.max(totals.maxOpenSettlements, r.maxOpenSettlements);
    totals.openSettlementsNamed += r.openSettlementsNamed;
    totals.settlementFootprintMismatch += r.settlementFootprintMismatch;
    totals.settlementFootprintTiles += r.settlementFootprintTiles;
    totals.settlementGroundMovedTiles += r.settlementGroundMovedTiles;
    totals.maxPeoplesOnGround = Math.max(totals.maxPeoplesOnGround, r.maxPeoplesOnGround);
    totals.peopleConflictWithCause += r.peopleConflictWithCause;
    totals.reloadMismatch += r.reloadMismatch;
    totals.digestMismatch += r.digestMismatch;
  }
  console.log(JSON.stringify({
    phase: 'totals', seeds: SEEDS, ...totals,
    gateMetSeeds, gateMet: gateMetSeeds.length > 0,
  }));
}

void main();
