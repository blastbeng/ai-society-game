// What a save costs, and which part of the state it is paying for.
//
//   npx tsx scripts/measure-save.ts --seed 1234 --days 400
//
// Session 143 is about the one cost session 142 left declared: the
// `JSON.stringify` of the hot state on every save (79 ms on the deployed
// 11.5 MB state). A number that size says nothing about where it comes from, so
// this harness decomposes it on the same band the server steps, with the gateway
// off:
//
//   total    the whole hot state, stringified once (what `applySavedWorld` does)
//   parts    the same state key by key: bytes and milliseconds per member
//   digest   the SHA-256 the save takes over that string
//   delta    of the bytes a save writes, how many belong to members that a step
//            actually changed — the difference between rewriting the world and
//            rewriting what moved
//
// plus the per-body share of the biggest member, so a fix can be aimed at a
// record instead of at "the state". It writes no file and changes no state
// outside its own process.

import { createHash } from 'node:crypto';
import { Deliberator } from '../apps/server/src/deliberate';
import { ruleSignature } from '@ais/world';
import { createRuntime, digestOf, hotState, stepRuntime, type WorldRuntime } from '../apps/server/src/sim';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const SEED = Number(arg('seed', '1234'));
const DAYS = Number(arg('days', '400'));
const STEP_MINUTES = Number(arg('step', '4'));
/** How many times each member is stringified for the timing: one call is noise. */
const REPS = Number(arg('reps', '10'));

const rt: WorldRuntime = createRuntime({
  id: 'bench', name: 'bench', seed: SEED, owner_id: 'bench', tick: 0,
  speed: STEP_MINUTES / 0.2, paused: 0, sim_state: '{}', created_at: 0, updated_at: 0,
});
rt.row.speed = STEP_MINUTES / 0.2;

const deliberator = new Deliberator({ client: null, minRealMs: 0 });

const kb = (n: number): string => (n / 1024).toFixed(1).padStart(9);
const msOf = (fn: () => void): number => {
  let best = Infinity;
  for (let i = 0; i < REPS; i++) {
    const t0 = process.hrtime.bigint();
    fn();
    const dt = Number(process.hrtime.bigint() - t0) / 1e6;
    if (dt < best) best = dt;
  }
  return best;
};

async function run(): Promise<void> {
  const ticks = Math.round((DAYS * 24 * 60) / STEP_MINUTES);
  for (let i = 0; i < ticks; i++) {
    stepRuntime(rt);
    deliberator.turn(rt, i % 2 === 0);
    if (i % 2 === 0) await new Promise<void>((resolve) => setImmediate(resolve));
  }

  const hot = hotState(rt.sim);
  const keys = Object.keys(hot) as Array<keyof typeof hot>;
  const whole = JSON.stringify(hot);
  const wholeBytes = Buffer.byteLength(whole);
  const wholeMs = msOf(() => void JSON.stringify(hot));

  // The save's second pass: the digest over the string it just built.
  const row = { ...rt.row, sim_state: whole };
  const digestMs = msOf(() => void digestOf(row, whole, '', 0));
  const digest = digestOf(row, whole, '', 0);

  console.log(`seed ${SEED} · ${DAYS} days · ${rt.sim.bodies.length} bodies · tick ${rt.row.tick.toFixed(0)}`);
  console.log(`total    ${kb(wholeBytes)} kB  ${wholeMs.toFixed(2).padStart(7)} ms/stringify   (what a save builds)`);
  console.log(`digest   ${' '.repeat(8)}     ${digestMs.toFixed(2).padStart(7)} ms/hash        (sha-256 of that string, ${digest})`);
  console.log('parts, largest first:');
  const parts = keys
    .map((k) => {
      const value = hot[k];
      const json = JSON.stringify(value);
      const bytes = Buffer.byteLength(json);
      const ms = msOf(() => void JSON.stringify(value));
      return { k: String(k), bytes, ms, count: Array.isArray(value) ? value.length : null };
    })
    .sort((a, b) => b.bytes - a.bytes);
  for (const p of parts) {
    if (p.bytes < 1024) continue;
    const share = ((p.bytes / wholeBytes) * 100).toFixed(1).padStart(5);
    const n = p.count == null ? '' : `  ${String(p.count).padStart(6)} records`;
    console.log(`  ${kb(p.bytes)} kB  ${p.ms.toFixed(2).padStart(7)} ms  ${share} %${n}  ${p.k}`);
  }

  // What a step actually moves: each member stringified before and after one
  // step, and compared. This is the ceiling on any save that rewrites only what
  // changed — it says nothing about how a fix would be built, only how large the
  // prize is.
  const before = new Map<string, string>();
  for (const k of keys) before.set(String(k), JSON.stringify(hot[k]));
  stepRuntime(rt);
  deliberator.turn(rt, true);
  await new Promise<void>((resolve) => setImmediate(resolve));
  const after = hotState(rt.sim);
  let changedBytes = 0;
  const changed: string[] = [];
  for (const k of Object.keys(after) as Array<keyof typeof after>) {
    const a = JSON.stringify(after[k]);
    const b = before.get(String(k));
    if (a !== b) {
      const bytes = Buffer.byteLength(a);
      changedBytes += bytes;
      changed.push(`${String(k)} ${(bytes / 1024).toFixed(1)} kB`);
    }
  }
  console.log(
    `delta    ${kb(changedBytes)} kB changed by one step  (${((changedBytes / wholeBytes) * 100).toFixed(1)} % of the state)`,
  );
  console.log(`         ${changed.join(', ') || 'nothing'}`);

  // The biggest member, per record: the number a fix is aimed at.
  const biggest = parts[0];
  if (biggest?.count) {
    console.log(
      `         ${biggest.k}: ${(biggest.bytes / biggest.count / 1024).toFixed(2)} kB/record over ${biggest.count} records`,
    );
  }

  // How many of those records are one idea held many times. A mind that holds
  // the same shape nineteen times is not nineteen times as knowledgeable: it is
  // the same idea paid for nineteen times, and every copy can fire on its own.
  const all = rt.sim.bodies.flatMap((b) => b.techniques.map((t) => ruleSignature(t.rule)));
  const world = new Set(all);
  let duplicates = 0;
  let worstBody = 0;
  for (const b of rt.sim.bodies) {
    const seen = new Map<string, number>();
    for (const t of b.techniques) {
      const sig = ruleSignature(t.rule);
      const n = (seen.get(sig) ?? 0) + 1;
      seen.set(sig, n);
      if (n > 1) duplicates++;
      if (n > worstBody) worstBody = n;
    }
  }
  const alive = rt.sim.bodies.filter((b) => !b.cause).length;
  const born = rt.sim.bodies.filter((b) => b.bornAt > 0).length;
  console.log(
    `band     ${alive} alive · ${rt.sim.bodies.length - alive} dead · ${born} ever born · ${((rt.sim.bodies.length - alive) / Math.max(1, born) * 100).toFixed(0)} % of the born are dead`,
  );
  // What the heaps are, not just how many: a heap of earth stands as its own
  // mass does, so a height under a third of a metre is the signature of the
  // pancake this session is about — the ground claimed by the idea spread the
  // same earth flat instead of the earth standing on its own base.
  const heights = rt.sim.structures.map((s) => s.heightM).sort((a, b) => a - b);
  const median = heights.length ? heights[Math.floor(heights.length / 2)] : 0;
  const pancakes = heights.filter((h) => h < 0.3).length;
  const spans = new Map<number, number>();
  for (const s of rt.sim.structures) spans.set(s.spanTiles, (spans.get(s.spanTiles) ?? 0) + 1);
  const spanText = [...spans.entries()].sort((a, b) => a[0] - b[0]).map(([s, n]) => `${s} tile ×${n}`).join(', ') || 'none';
  console.log(
    `heaps    ${rt.sim.structures.length} standing · ${(rt.sim.structures.length / Math.max(1, alive)).toFixed(1)} per living body · median ${median.toFixed(2)} m tall · ${pancakes} under 0.3 m`,
  );
  console.log(`         footprints: ${spanText}`);
  console.log(
    `ideas    ${all.length} records · ${world.size} distinct shapes · ${duplicates} copies of a shape a mind already held (worst ${worstBody} in one mind)`,
  );

  // Inside the biggest member, field by field: a body is 60 kB and "a body is
  // heavy" is not a finding. The sum is over every record, so a member that is
  // large because there are many of it and one that is large because a single
  // record is read the same way.
  if (Array.isArray(hot[biggest.k as keyof typeof hot])) {
    const list = hot[biggest.k as keyof typeof hot] as unknown as Array<Record<string, unknown>>;
    const fields = new Map<string, number>();
    for (const rec of list) {
      for (const f of Object.keys(rec)) fields.set(f, (fields.get(f) ?? 0) + Buffer.byteLength(JSON.stringify(rec[f])));
    }
    const top = [...fields.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
    console.log(`inside ${biggest.k}:`);
    for (const [f, bytes] of top) {
      console.log(`  ${kb(bytes)} kB  ${((bytes / biggest.bytes) * 100).toFixed(1).padStart(5)} %  ${f}`);
    }
  }
}

void run();
