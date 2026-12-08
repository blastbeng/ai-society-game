// What a world works out, forgets and works out again — the S3 gate measured,
// not asserted.
//
//   npx tsx scripts/measure-ideas.ts --days 60 --seeds 1234,7
//
// The band is stepped exactly as the server steps it, the gateway is off (no
// client is passed, so the deterministic proposer is the mind, which is
// production whenever no model answers), and nothing here is authored: the
// script only asks the world what happened and counts it. It writes no file and
// changes no state outside its own process.
//
// What it prints per seed: ideas conceived, copies that changed hands, trials
// adopted and rejected, ideas forgotten, ideas that came back after being lost,
// and the ideas alive at the end with how many minds hold each. A rediscovery
// is the one number the S3 gate needs and the one a short run may not produce:
// it is reported as zero and not smoothed over.

import { ONTOLOGY, WORLD, ruleSignature } from '@ais/world';
import { Deliberator } from '../apps/server/src/deliberate';
import { createRuntime, stepRuntime, type WorldRuntime } from '../apps/server/src/sim';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const DAYS = Number(arg('days', '60'));
const SEEDS = arg('seeds', '1234').split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n));
/** How often the world asks for an idea, in simulated minutes. */
const INVENT_MINUTES = Number(arg('invent', '60'));
/**
 * How much simulated time one step of this harness covers. The server ticks
 * every 0.05 simulated minutes; the band's own step is cut at
 * `BODY.MAX_STEP_MINUTES`, so a 4-minute harness step is the same world cut
 * coarser. `--step 0.05` runs it at the pace the deployment runs, which is how
 * a mechanism that reads `dtMinutes` is checked (session 14's lesson).
 */
const STEP_MINUTES = Number(arg('step', '4'));

interface Tally {
  conceived: number;
  /** Ideas whose effect is matter raised on the ground, not a changed yield. */
  createConceived: number;
  rediscovered: number;
  copied: number;
  adopted: number;
  rejected: number;
  forgotten: number;
  wordsSaid: number;
  wordsForgotten: number;
  /** Heaps that came to stand in the world during the run. */
  heaps: number;
}

function emptyTally(): Tally {
  return {
    conceived: 0, createConceived: 0, rediscovered: 0, copied: 0, adopted: 0, rejected: 0,
    forgotten: 0, wordsSaid: 0, wordsForgotten: 0, heaps: 0,
  };
}

function count(tally: Tally, kind: string, data: Record<string, unknown>): void {
  // A heap standing in the world is not an idea but its consequence, counted
  // here because the whole question of session 126 is whether the idea the band
  // works out is ever raised.
  // A `structure` line is either a heap that now stands or the verdict of the
  // trial that heap opened (`data.state`, session 128). The verdict is what the
  // heap returned against its fuel, not a second heap: counting it would report
  // a band that raised twice what it raised.
  if (kind === 'structure') {
    if (data.state !== 'worth-the-hours' && data.state !== 'not-worth-the-hours') tally.heaps++;
    return;
  }
  if (kind === 'word') {
    if (data.state === 'forgotten') tally.wordsForgotten++;
    else tally.wordsSaid++;
    return;
  }
  if (kind !== 'technique') return;
  switch (data.state) {
    case 'invented':
      tally.conceived++;
      if (data.effect === 'create') tally.createConceived++;
      break;
    case 'rediscovered':
      tally.conceived++;
      tally.rediscovered++;
      if (data.effect === 'create') tally.createConceived++;
      break;
    case 'adopted': tally.adopted++; break;
    case 'rejected': tally.rejected++; break;
    case 'forgotten': tally.forgotten++; break;
    case 'learned': tally.copied++; break;
    default: break;
  }
}

/** Ideas alive at the end: one row per signature, however many minds hold it. */
function alive(rt: WorldRuntime): Array<{ signature: string; holders: number; words: number }> {
  const bySignature = new Map<string, { holders: number; words: Set<string> }>();
  for (const body of rt.sim.bodies) {
    if (body.cause) continue;
    for (const technique of body.techniques) {
      if (technique.rule.until != null) continue;
      const signature = ruleSignature(technique.rule);
      const row = bySignature.get(signature) ?? { holders: 0, words: new Set<string>() };
      row.holders++;
      for (const lexeme of body.lexicon) if (lexeme.until == null && lexeme.signature === signature) row.words.add(lexeme.word);
      bySignature.set(signature, row);
    }
  }
  return [...bySignature.entries()].map(([signature, row]) => ({ signature, holders: row.holders, words: row.words.size }));
}

async function run(seed: number): Promise<void> {
  const rt = createRuntime({
    id: `measure-${seed}`, name: `measure-${seed}`, seed, owner_id: 'measure',
    tick: 0, speed: 1, paused: 0, sim_state: '{}', created_at: 0, updated_at: 0,
  });
  const tally = emptyTally();
  const deliberator = new Deliberator({
    client: null,
    // Real time must not decide a run stepped as fast as the CPU allows: the
    // harness spaces the inventions itself, in the world's own minutes.
    minRealMs: 0,
    inventMinutes: INVENT_MINUTES,
    // An idea that arrives from outside the tick goes into the chronicle through
    // the same door the server gives it.
    emit: (event) => count(tally, event.kind, event.data as Record<string, unknown>),
  });

  const end = DAYS * WORLD.MINUTES_PER_DAY;
  let lastInvent = -Infinity;
  const started = Date.now();
  for (let tick = 0; tick < end; tick += STEP_MINUTES) {
    rt.row.tick = tick;
    for (const event of stepRuntime(rt)) count(tally, event.kind, event.data as Record<string, unknown>);
    if (tick - lastInvent >= INVENT_MINUTES) {
      lastInvent = tick;
      const pending = deliberator.maybeInvent(rt);
      if (pending) await pending;
    }
  }
  const days = (rt.row.tick / WORLD.MINUTES_PER_DAY).toFixed(1);
  const aliveIdeas = alive(rt);
  const holders = aliveIdeas.reduce((n, idea) => n + idea.holders, 0);
  const archive = rt.sim.codexHistory;
  const lost = archive.filter((e) => e.until != null).length;
  const rediscoveries = archive.reduce((n, e) => n + e.rediscoveries, 0);
  const people = rt.sim.bodies.filter((b) => !b.cause).length;
  // Why a body invents so rarely is a question about the mechanism, not about
  // the run: how many bodies have measured enough to have an idea at all, how
  // many are still inside a trial, and how many answers a mind refused.
  const able = rt.sim.bodies.filter((b) => !b.cause && (b.baselines['forage.kcal']?.n ?? 0) >= ONTOLOGY.PROPOSE_MIN_REALISATIONS).length;
  const status = deliberator.status(rt.sim.journal.length);
  const aliveRecords = rt.sim.bodies.flatMap((b) => b.techniques).filter((t) => t.rule.until == null);
  const byState = { trial: 0, adopted: 0, rejected: 0 };
  for (const record of aliveRecords) byState[record.rule.adoption.state]++;
  // The construction half of the ontology: records whose effect is matter raised,
  // the minds that hold one, and the heaps actually standing at the end. A zero
  // here while `createConceived` is not zero would mean an idea the world cannot
  // act on; a zero everywhere would mean the band never raised anything at all.
  const createAlive = aliveRecords.filter((t) => t.rule.then.some((e) => e.op === 'create'));
  const createHolders = new Set(rt.sim.bodies.filter((b) => !b.cause).flatMap((b) => b.techniques
    .filter((t) => t.rule.until == null && t.rule.then.some((e) => e.op === 'create'))
    .map(() => b.id))).size;
  const heapsStanding = rt.bodyWorld.structuresOf().length;

  console.log(JSON.stringify({
    seed,
    days: Number(days),
    cpuSeconds: Math.round((Date.now() - started) / 1000),
    people,
    conceived: tally.conceived,
    createConceived: tally.createConceived,
    heapsBuilt: tally.heaps,
    createAlive: createAlive.length,
    createHolders,
    heapsStanding,
    rediscovered: tally.rediscovered,
    copied: tally.copied,
    adopted: tally.adopted,
    rejected: tally.rejected,
    forgotten: tally.forgotten,
    wordsSaid: tally.wordsSaid,
    wordsForgotten: tally.wordsForgotten,
    ideasAlive: aliveIdeas.length,
    holders,
    archiveEntries: archive.length,
    archiveLostNow: lost,
    archiveRediscoveries: rediscoveries,
    ableBodies: able,
    asked: status.asked,
    invented: status.invented,
    refusedClaims: status.refusedClaims,
    journal: rt.sim.journal.length,
    recordsAlive: aliveRecords.length,
    trial: byState.trial,
    adoptedAlive: byState.adopted,
    rejectedAlive: byState.rejected,
    forgetInDays: ONTOLOGY.FORGET_DAYS,
  }));
}

(async () => {
  for (const seed of SEEDS) await run(seed);
})();
