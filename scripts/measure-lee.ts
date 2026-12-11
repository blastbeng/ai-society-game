// Who does a windbreak's warmth belong to?
//
//   npx tsx scripts/measure-lee.ts --seed 1234 --days 200 --sample-hours 6
//
// Session 147 is about the number session 128 installed and session 146 gave a
// reason to: a body standing in the lee of the heaps books the warmth the lee
// spared it (`Structure.savedKcal`) on **the one heap that wins there**
// (`BodyWorld.local` → `env.leeId`), and the trial of the rule that ordered that
// heap is judged on what *that* heap booked.
//
// The engine's own physics is a maximum, not a sum: "two low mounds do not add
// up to a wall, they are two low mounds" (`shelterOf`). So the winner is the
// only heap that can have stopped the wind at that point, and every other heap
// reaching the point is credited nothing — which is right if a band raises one
// windbreak, and a question if it raises seventy-five around a camp. This
// harness asks the question with the world's own numbers, on the band the server
// steps, with the gateway off:
//
//   reach    for each body standing in a lee: how many heaps reach that point at
//            all, and what share of the lee the winning heap gives (the winner's
//            shelter over the sum of them). A share near 1 is one heap doing all
//            the work; a share near 1/n is a band whose windbreaks overlap.
//   credit   the per-heap distribution of what the heaps have booked: how many
//            booked nothing at all, how many booked less than their own labour,
//            how many more. Trials that close `not-worth-the-hours` come from
//            the first two columns.
//   worth    what the trial would have said under the two readings: the winner's
//            whole warmth (what the world books today) against the heap's share
//            of it, both over the window the trial uses.
//
// It writes no file and changes no state outside its own process.

import { Deliberator } from '../apps/server/src/deliberate';
import { labourKcalOf, shelterOf, workMinutesFor, STRUCTURE } from '@ais/world';
import { createRuntime, stepRuntime, type WorldRuntime } from '../apps/server/src/sim';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const SEED = Number(arg('seed', '1234'));
const DAYS = Number(arg('days', '200'));
const STEP_MINUTES = Number(arg('step', '4'));
const SAMPLE_HOURS = Number(arg('sample-hours', '6'));
const QUIET = process.argv.includes('--quiet');

const rt: WorldRuntime = createRuntime({
  id: 'bench', name: 'bench', seed: SEED, owner_id: 'bench', tick: 0,
  speed: STEP_MINUTES / 0.2, paused: 0, sim_state: '{}', created_at: 0, updated_at: 0,
});
rt.row.speed = STEP_MINUTES / 0.2;

const deliberator = new Deliberator({ client: null, minRealMs: 0 });

/** The heaps reaching a point with a lee, in the world's own reading. */
function reachAt(x: number, y: number): number[] {
  const out: number[] = [];
  for (const s of rt.sim.structures) {
    const shelter = shelterOf(s, x, y);
    if (shelter > 0) out.push(shelter);
  }
  return out;
}

interface Sample {
  day: number;
  alive: number;
  heaps: number;
  inLee: number;
  /** Histogram of how many heaps reach a body that stands in a lee. */
  reach: Map<number, number>;
  /** The winning heap's shelter over the sum of every heap's, per such body. */
  shares: number[];
  /** Heaps that are the winner for at least one body at this instant. */
  winners: Set<string>;
  /** What each standing heap has booked so far, kcal. */
  booked: number[];
}

const samples: Sample[] = [];
/**
 * Every heap's booked warmth, sample by sample, keyed by structure id.
 *
 * The trial's window is a choice (`STRUCTURE.LEE_TRIAL_MINUTES`), and this run
 * exists to say which window and which reading agree with what the heaps really
 * did: a heap's verdict at a window of `w` days is read from this series, and the
 * truth it is scored against is the heap's own rate over the whole time it stood.
 */
const series = new Map<string, Array<{ day: number; saved: number }>>();
/**
 * The verdicts the trials closed, and what each heap had booked when it was
 * judged. The trial's window is `STRUCTURE.LEE_TRIAL_DAYS`; what the heap went on
 * to book over the rest of the run is the other half of the same sentence, and
 * only the run can say it.
 */
const verdicts: Array<{ structureId: string; saved: number; cost: number; judged: string; worth: boolean }> = [];
const stepHours = (STEP_MINUTES / 60);
const sampleEvery = Math.max(1, Math.round(SAMPLE_HOURS / stepHours));
const ticks = Math.round((DAYS * 24 * 60) / STEP_MINUTES);

async function run(): Promise<void> {
  for (let i = 0; i < ticks; i++) {
    const events = stepRuntime(rt);
    for (const e of events) {
      if (e.kind !== 'structure') continue;
      const data = e.data as { state?: string; structureId?: string; savedKcal?: number; costKcal?: number };
      if (!data.state || !data.structureId) continue;
      verdicts.push({
        structureId: data.structureId,
        saved: data.savedKcal ?? 0,
        cost: data.costKcal ?? 0,
        judged: data.state,
        worth: data.state === 'worth-the-hours',
      });
    }
    if (!QUIET) deliberator.turn(rt, i % 2 === 0);
    if (i % 2 === 0) await new Promise<void>((resolve) => setImmediate(resolve));

    if (i % sampleEvery === 0) {
      const living = rt.sim.bodies.filter((b) => !b.cause);
      const sample: Sample = {
        day: Math.round(rt.row.tick / 1440),
        alive: living.length,
        heaps: rt.sim.structures.length,
        // What the heaps standing at this instant have booked so far, against
        // the labour of one: the number a window of three days is read from.
        booked: rt.sim.structures.map((s) => s.savedKcal),
        inLee: 0,
        reach: new Map(),
        shares: [],
        winners: new Set(),
      };
      for (const body of living) {
        const here = rt.bodyWorld.local(Math.round(body.x), Math.round(body.y));
        if (here.built <= 0 || !here.leeId) continue;
        sample.inLee++;
        sample.winners.add(here.leeId);
        const list = reachAt(Math.round(body.x), Math.round(body.y));
        const sum = list.reduce((a, b) => a + b, 0);
        sample.reach.set(list.length, (sample.reach.get(list.length) ?? 0) + 1);
        sample.shares.push(sum > 0 ? here.built / sum : 1);
      }
      samples.push(sample);
      for (const s of rt.sim.structures) {
        const row = series.get(s.id) ?? [];
        row.push({ day: sample.day, saved: s.savedKcal });
        series.set(s.id, row);
      }
    }
  }

  const mean = (xs: number[]): number => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  const heapCost = (): number => {
    const bodies = rt.sim.bodies.filter((b) => !b.cause);
    const mass = bodies.length ? bodies.reduce((a, b) => a + b.massKg, 0) / bodies.length : 70;
    return labourKcalOf(mass, workMinutesFor(STRUCTURE.MATTER_MAX_KG));
  };
  const pct = (v: number, of: number): string => `${((v / Math.max(1, of)) * 100).toFixed(1).padStart(5)} %`;

  console.log(`seed ${SEED} · ${DAYS} days · ${rt.sim.bodies.length} bodies · ${rt.sim.structures.length} heaps`);
  console.log('day   alive heaps in-lee  reach histogram (heaps reaching a body in a lee)   mean share of the winner');
  let last = -1;
  for (const s of samples) {
    // One line every ten days, and the last sample whatever its day: a run of
    // twenty days that printed only day 0 said nothing about the end of it.
    if (s.day !== samples[samples.length - 1].day && s.day % 10 !== 0) continue;
    if (s.day === last) continue;
    last = s.day;
    const total = [...s.reach.values()].reduce((a, b) => a + b, 0);
    const hist = [...s.reach.entries()].sort((a, b) => a[0] - b[0])
      .map(([n, c]) => `${n}:${((c / Math.max(1, total)) * 100).toFixed(0)}%`).join(' ');
    // How many of the heaps standing now have already booked more than one costs:
    // the question a three-day window is a guess at.
    const cost = heapCost();
    const paid = s.booked.filter((k) => k >= cost).length;
    console.log(
      `${String(s.day).padStart(4)} ${String(s.alive).padStart(6)} ${String(s.heaps).padStart(6)} ${String(s.inLee).padStart(6)}  ${hist.padEnd(52)} ${mean(s.shares).toFixed(2)}  ${(s.heaps ? (paid / s.heaps) * 100 : 0).toFixed(0).padStart(3)} % paid`,
    );
  }

  // The per-heap credit, at the end of the run: what each heap booked, against
  // what its own hours cost. This is the column the trial is read from.
  const living = rt.sim.bodies.filter((b) => !b.cause);
  const bmrCost = living.length ? living.reduce((a, b) => a + b.massKg, 0) / living.length : 70;
  const cost = heapCost();
  const booked = rt.sim.structures.map((s) => s.savedKcal).sort((a, b) => a - b);
  const zero = booked.filter((k) => k <= 0).length;
  const under = booked.filter((k) => k > 0 && k < cost).length;
  const over = booked.filter((k) => k >= cost).length;
  console.log(`\nheaps ${booked.length} · a heap's own labour costs ${Math.round(cost)} kcal (mean body ${bmrCost.toFixed(1)} kg)`);
  console.log(`  booked nothing            ${String(zero).padStart(4)}  ${pct(zero, booked.length)}`);
  console.log(`  booked under its labour   ${String(under).padStart(4)}  ${pct(under, booked.length)}`);
  console.log(`  booked its labour or more ${String(over).padStart(4)}  ${pct(over, booked.length)}`);
  const total = booked.reduce((a, b) => a + b, 0);
  console.log(`  all of it                 ${Math.round(total)} kcal · median ${Math.round(booked[Math.floor(booked.length / 2)] ?? 0)} · max ${Math.round(booked[booked.length - 1] ?? 0)}`);

  // The trials the run closed, each heap read again now that it has stood: the
  // question is not what the window said, it is whether the window was long
  // enough for the heap to say it.
  if (verdicts.length) {
    const worth = verdicts.filter((v) => v.worth).length;
    console.log('');
    console.log(`trials ${verdicts.length} closed · ${worth} worth-the-hours · ${verdicts.length - worth} not`);
    const grown = verdicts.map((v) => {
      const s = rt.sim.structures.find((x) => x.id === v.structureId);
      return { ...v, now: s ? s.savedKcal : v.saved, gone: !s };
    }).sort((a, b) => a.now - b.now);
    const paidAtVerdict = grown.filter((v) => v.saved >= v.cost).length;
    const paidNow = grown.filter((v) => v.now >= v.cost).length;
    console.log(`  paid by the end of its window      ${String(paidAtVerdict).padStart(4)}  ${pct(paidAtVerdict, grown.length)}`);
    console.log(`  paid by the end of the run         ${String(paidNow).padStart(4)}  ${pct(paidNow, grown.length)}`);
    console.log(`  median booked at the verdict ${Math.round(grown[Math.floor(grown.length / 2)]?.saved ?? 0)} kcal · now ${Math.round(grown[Math.floor(grown.length / 2)]?.now ?? 0)} kcal · a heap costs ${Math.round(cost)}`);
  }

  // Which window, and which reading of it, agrees with what the heaps really did?
  //
  // The truth for a heap is its **own rate over the whole time it stood**: the
  // warmth it booked, per day of its standing life, against its labour spread over
  // `STRUCTURE.LIFE_DAYS`. That is the sentence the trial is trying to say early.
  // Each candidate window is scored against it, for the two readings — the total
  // inside the window against the whole labour (the reading session 148 replaced),
  // and the rate inside the window against the life rate (the reading it installed).
  if (series.size) {
    const windows = [3, 7, 14, 30, 60];
    const rows: Array<{ id: string; born: number; end: number; saved: number; truth: boolean }> = [];
    for (const [id, row] of series) {
      if (row.length < 2) continue;
      const born = row[0].day;
      const end = row[row.length - 1].day;
      const stood = Math.max(STRUCTURE.MIN_WINDOW_DAYS, end - born);
      rows.push({ id, born, end, saved: row[row.length - 1].saved - row[0].saved, truth: (row[row.length - 1].saved - row[0].saved) / stood >= cost / STRUCTURE.LIFE_DAYS });
    }
    const trueWorth = rows.filter((r) => r.truth).length;
    console.log('');
    console.log(`heaps scored ${rows.length} · worth the hours by their own whole life ${trueWorth} · mean standing life ${(rows.reduce((a, r) => a + Math.max(0, r.end - r.born), 0) / Math.max(1, rows.length)).toFixed(0)} days`);
    console.log('window  reading   worth   right  false+  false-   accuracy');
    for (const w of windows) {
      for (const reading of ['total', 'rate'] as const) {
        let worth = 0; let right = 0; let fp = 0; let fn = 0; let n = 0;
        for (const r of rows) {
          const row = series.get(r.id)!;
          const at = row.find((p) => p.day >= r.born + w);
          if (!at) continue;
          const got = at.saved - row[0].saved;
          const verdict = reading === 'total'
            ? got >= cost
            : got / w >= cost / STRUCTURE.LIFE_DAYS;
          n++;
          if (verdict) worth++;
          if (verdict === r.truth) right++;
          else if (verdict) fp++;
          else fn++;
        }
        if (!n) continue;
        console.log(`${String(w).padStart(6)}  ${reading.padEnd(8)} ${String(worth).padStart(5)}  ${String(right).padStart(5)}  ${String(fp).padStart(6)}  ${String(fn).padStart(6)}   ${((right / n) * 100).toFixed(1).padStart(5)} %  (of ${n})`);
      }
    }
  }
}

void run();
