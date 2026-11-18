// What a tick costs, and what makes it cost more as the world grows old.
//
//   npx tsx scripts/measure-tick.ts --seed 1234 --days 300 --sample 25
//
// The band is stepped exactly as the server steps it (no LLM client, gateway
// off), at a fixed simulated pace, and at sample points the script prints the
// wall time of one step, the bytes the snapshot would write and the number of
// records that grow without bound. A tick whose cost climbs with the age of the
// world is a leak somewhere in the state, and this prints which list it is.

import { createHash } from 'node:crypto';
import { BodyWorld, WORLD, findSpawn, freshWorldPolicy, spawnBand, ventSiteOf } from '@ais/world';
import { createRuntime, stepRuntime, type WorldRuntime } from '../apps/server/src/sim';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const SEED = Number(arg('seed', '1234'));
const DAYS = Number(arg('days', '300'));
const SAMPLE_DAYS = Number(arg('sample', '25'));
const STEP_MINUTES = Number(arg('step', '2'));

const spawn = findSpawn(SEED);
ventSiteOf(SEED, spawn);
const bodyWorld = new BodyWorld(SEED);
const rt: WorldRuntime = createRuntime({
  id: 'bench', name: 'bench', seed: SEED, owner_id: 'bench', tick: 0, speed: STEP_MINUTES / 0.2,
  paused: 0, sim_state: JSON.stringify({
    prevCategory: 'clear', prevTemp: 15, prevWind: 0, wetRun: 0, soil: 0.5,
    lastSampleTick: 0, lastEventAt: {}, bodies: spawnBand(SEED, spawn, 0, bodyWorld),
    lastBodyTick: 0, talks: [], journal: [], codexHistory: [], forcings: [], forceSeq: 1,
    ground: [], groundSeq: 1, fires: [], fireSeq: 1, foraged: [], policy: freshWorldPolicy(SEED),
  }), created_at: 0, updated_at: 0,
});
// `createRuntime` builds its own BodyWorld; use the runtime's, not a second one.
void bodyWorld;
rt.row.speed = STEP_MINUTES / 0.2;

const ms = (): number => Number(process.hrtime.bigint() / 1_000_000n);

function snapshot(rt: WorldRuntime): { bytes: number; stepMs: number; events: number } {
  const t0 = process.hrtime.bigint();
  const events = stepRuntime(rt);
  const stepMs = Number(process.hrtime.bigint() - t0) / 1e6;
  const bytes = Buffer.byteLength(JSON.stringify(rt.sim));
  return { bytes, stepMs, events: events.length };
}

function digest(rt: WorldRuntime): string {
  return createHash('sha256').update(`${rt.row.seed}|${rt.row.tick.toFixed(3)}|${JSON.stringify(rt.sim)}`).digest('hex').slice(0, 16);
}

const samples: string[] = [];
const ticksPerDay = Math.round(WORLD.MINUTES_PER_DAY / STEP_MINUTES);
const days = new Set<number>();
for (let d = 0; d <= DAYS; d += SAMPLE_DAYS) days.add(d);
days.add(DAYS);

let worst = 0;
for (let day = 0; day <= DAYS; day++) {
  if (days.has(day)) {
    // Warm: measure the steady cost of a step at this age, median of 15.
    const cost: number[] = [];
    let bytes = 0;
    let events = 0;
    for (let i = 0; i < 15; i++) {
      const s = snapshot(rt);
      cost.push(s.stepMs);
      bytes = s.bytes;
      events = s.events;
      if (s.stepMs > worst) worst = s.stepMs;
    }
    cost.sort((a, b) => a - b);
    const alive = rt.sim.bodies.filter((b) => !b.cause).length;
    const dead = rt.sim.bodies.length - alive;
    samples.push([
      `day ${String(day).padStart(4)}`,
      `step ${cost[7]!.toFixed(3)} ms (max ${cost[14]!.toFixed(3)})`,
      `state ${(bytes / 1024).toFixed(0)} KB`,
      `bodies ${rt.sim.bodies.length} (alive ${alive}, dead ${dead})`,
      `foraged ${rt.sim.foraged.length}`,
      `fires ${rt.sim.fires.length}`,
      `journal ${rt.sim.journal.length}`,
      `talks ${rt.sim.talks.length}`,
      `events ${events}`,
      `digest ${digest(rt)}`,
    ].join('  |  '));
  }
  if (day === DAYS) break;
  // One day of simulated life at the fixed pace, no measurement.
  for (let i = 0; i < ticksPerDay; i++) stepRuntime(rt);
}

console.log(samples.join('\n'));
console.log(`worst step seen ${worst.toFixed(3)} ms`);
