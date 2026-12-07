// What a mind that can *see* who is failing does with the share verb — the S4
// named-person unit measured, not asserted.
//
//   npx tsx scripts/measure-share-named.ts --days 20 --seeds 1234,42,7
//   npx tsx scripts/measure-share-named.ts --days 20 --seeds 1234,42,7 --off
//   npx tsx scripts/measure-share-named.ts --days 20 --seeds 1234,42,7 --pick
//
// `--pick` asks for a *gathered* meal (session 117): the order names the person
// and sets `pick`, so the body picks a meal and keeps part of the handful for
// them instead of opening its own store. The default ask is the store gift of
// sessions 114–115, so the same band asked the old way is the control.
//
// The band is stepped exactly as the server steps it and the gateway is off (no
// client is passed). Once per simulated hour the harness stands in for a mind:
// it builds the same observation the will is given, reads `others[].condition`,
// and — if it sees somebody failing — asks the world to feed the emptiest one it
// can see, naming that person by id (`of`) and no place at all. This is the one
// thing a mind could not do before session 115: the observation did not carry a
// person's condition, so a share could only aim at a place computed *outside*
// the observation.
//
// `--off` runs the same seeds untouched: the difference is the mechanism.
//
// What it prints per seed:
// - `asks`: how many hours the harness had a giver with something to spare;
// - `offers`: of those, how many hours it could see somebody failing;
// - `gifts` / `kcal`: matter that left a store through the named share;
// - `namedFed`: gifts whose eater is exactly the person the mind named (should
//   equal `gifts`, and is the point of the unit);
// - `wrongMouth`: gifts that fed somebody else (should be 0);
// - `busy`: offers the mind let pass because its own body was asleep, cold,
//   thirsty or in the middle of an episode (`body.action` sleep/shelter/nurse).
//   The observation carries every one of those numbers, so a mind that spends
//   the hour ordering a meal it will not carry is deciding badly, not being
//   refused;
// - `outcomes`: why each named errand did or did not end with a meal — `fed`
//   (a gift out of a store reached the person named); `fed-gathered` (a meal
//   picked for them reached their mouth, `--pick` only); `never-walked` (the
//   body never took the meal towards the person); `expired` (the order outlived
//   `BODY.INTENT_MINUTES` mid-walk; with `--trace` the last steps of each are
//   printed); `target-recovered` (the person ate on their own before the giver
//   arrived, so the world gave nothing, which is the rule); `replaced:verb:source`
//   (something took the order away — `group`, `carried`, or the band's own
//   scout). An offer with no gift is only honest if it is explained, so this
//   column is the point of the harness;
// - `namedTiles`: the mean straight-line distance a mind named a person at;
// - the ledger and the demography on vs off.

import { BODY, WORLD, energyFraction } from '@ais/world';
import type { Body } from '@ais/world';
import { observe, parseIntention, type Intention } from '@ais/world/will';
import { Deliberator } from '../apps/server/src/deliberate';
import { createRuntime, stepRuntime, type WorldRuntime } from '../apps/server/src/sim';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const flag = (name: string): boolean => process.argv.includes(`--${name}`);

const DAYS = Number(arg('days', '20'));
const SEEDS = arg('seeds', '1234').split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n));
const STEP_MINUTES = Number(arg('step', '4'));
/** One question per simulated hour, like a mind that looks up every so often. */
const ASK_MINUTES = Number(arg('ask', '60'));
const OFF = flag('off');
/** Ask for a gathered meal instead of a gift out of the giver's own store. */
const PICK = flag('pick');
/** `--trace` prints the first `--trace-n` steps of every named errand. */
const TRACE = flag('trace');
const TRACE_N = Number(arg('trace-n', '20'));

/** One named errand: what a mind asked for, and how it ended. */
interface Errand {
  giver: Body;
  of: Body;
  intent: Intention;
  startTick: number;
  distance: number;
  /** Whether the body ever actually carried the meal towards the person named. */
  walked: boolean;
  /** The last few steps, kept so a lost errand can be explained from the record. */
  recent: Array<Record<string, unknown>>;
}

async function run(seed: number): Promise<void> {
  const rt: WorldRuntime = createRuntime({
    id: `measure-share-named-${seed}`, name: `measure-share-named-${seed}`, seed, owner_id: 'measure',
    tick: 0, speed: 1, paused: 0, sim_state: '{}', created_at: 0, updated_at: 0,
  });
  let asks = 0;
  let offers = 0;
  let gifts = 0;
  let kcal = 0;
  let namedFed = 0;
  let wrongMouth = 0;
  // A gathered meal (S4, session 117): what reached the named mouth out of a
  // handful picked for them, and what reached somebody else.
  let picked = 0;
  let pickedKcal = 0;
  let pickedNamed = 0;
  let pickedOther = 0;
  /** The last person each giver was asked to feed, so a delivery can be named. */
  const lastAsk = new Map<string, { of: string; tick: number }>();
  const refused = new Map<string, number>();
  const busy = new Map<string, number>();
  const outcomes = new Map<string, number>();
  const namedDistance: number[] = [];
  const deaths = new Map<string, number>();
  let errand: Errand | null = null;

  const close = (why: string): void => {
    if (!errand) return;
    outcomes.set(why, (outcomes.get(why) ?? 0) + 1);
    errand = null;
  };
  const count = (event: { kind: string; data: Record<string, unknown> }): void => {
    if (event.kind === 'death') {
      const cause = String((event.data as { cause?: string }).cause ?? 'unknown');
      deaths.set(cause, (deaths.get(cause) ?? 0) + 1);
      return;
    }
    if (event.kind !== 'share') return;
    const data = event.data as { bodyId?: string; otherId?: string; kcal?: number; fromStore?: number; keptFor?: number };
    if (data.keptFor) {
      picked++;
      pickedKcal += Number(data.kcal ?? 0);
      const asked = data.bodyId ? lastAsk.get(data.bodyId) : undefined;
      if (asked && data.otherId === asked.of) pickedNamed++;
      else pickedOther++;
      // The errand that asked for this meal ends here: matter picked for the
      // person named reached that person's mouth.
      if (errand && data.bodyId === errand.giver.id && data.otherId === errand.of.id) close('fed-gathered');
      return;
    }
    if (!data.fromStore) return;
    gifts++;
    kcal += Number(data.kcal ?? 0);
    if (data.otherId && data.otherId === errand?.of.id && data.bodyId === errand.giver.id) {
      namedFed++;
      close('fed');
    } else {
      // A store gift the harness did not ask for through a name: a reflex at a
      // patch, or an errand that outlived its window. Never the named path.
      wrongMouth++;
    }
  };
  const deliberator = new Deliberator({ client: null, emit: count, minRealMs: 0 });

  const started = Date.now();
  const end = DAYS * WORLD.MINUTES_PER_DAY;
  let nextAsk = 0;
  for (let tick = 0; tick < end; tick += STEP_MINUTES) {
    rt.row.tick = tick;
    if (!OFF && tick >= nextAsk) {
      nextAsk += ASK_MINUTES;
      asks++;
      // A body with something to spare: the same floor the verb enforces.
      const giver = rt.sim.bodies
        .filter((b) => !b.cause && !b.carriedBy && energyFraction(b) >= BODY.SHARE_RECEIVER_BELOW)
        .sort((a, b) => energyFraction(b) - energyFraction(a))[0];
      if (giver) {
        const obs = observe(rt.bodyWorld, giver, tick, rt.sim.bodies);
        const failing = obs.others
          .filter((o) => o.condition && o.condition.failing)
          .sort((a, b) => (a.condition?.energy ?? 1) - (b.condition?.energy ?? 1));
        const seen = failing[0];
        if (seen) {
          offers++;
          /**
           * A mind looks at its own body first, and only from what it was given.
           *
           * The observation carries `clock.daylight`, `body.fatigue`, `body.water`
           * and `body.coreC`, and the prompt says the reflexes handle thirst, cold
           * and sleep debt. So a mind that orders a meal for somebody else while it
           * is itself falling asleep has decided badly — the order is never refused,
           * it simply never happens, and the errand dies of its own expiry. A real
           * mind would not spend the hour that way, so the harness does not either:
           * those hours are counted separately (`busy`) instead of being charged to
           * the named share.
           */
          const night = obs.clock.daylight < BODY.NIGHT_DAYLIGHT;
          const asleep = (night && obs.body.fatigue > BODY.SLEEP_AT_NIGHT_ABOVE) || obs.body.fatigue > BODY.SLEEP_ABOVE;
          const cold = obs.body.coreC < BODY.COLD_SEEK_BELOW_C && obs.body.energy > BODY.HUNGER_BELOW;
          const thirsty = obs.body.water < BODY.THIRST_BELOW;
          // A body in the middle of an episode of its own — asleep, out of the
          // air, nursing a child — will not be got out of it by an order that
          // lives `BODY.INTENT_MINUTES`: the observation says what it is doing
          // (`body.action`), so a mind that reads it does not spend the hour.
          const engaged = obs.body.action === 'sleep' || obs.body.action === 'shelter' || obs.body.action === 'nurse';
          if (asleep || cold || thirsty || engaged) {
            const why = asleep ? 'sleep' : cold ? 'cold' : thirsty ? 'thirst' : `busy-${obs.body.action}`;
            busy.set(why, (busy.get(why) ?? 0) + 1);
          } else {
            // The mind names *the person*, never a place: the observation gave it
            // an id and a condition, and the body follows that person from there.
            const verdict = parseIntention(
              { action: 'share', of: seen.id, ...(PICK ? { pick: true } : {}), minutes: 5, because: 'it is going under' },
              { tick, x: giver.x, y: giver.y, visible: obs.others.map((o) => o.id) },
            );
            const target = rt.sim.bodies.find((b) => b.id === seen.id);
            if (verdict.intention && target) {
              // A previous errand replaced by this one is closed as such.
              if (errand && errand.giver === giver) close('replaced');
              giver.intent = verdict.intention;
              lastAsk.set(giver.id, { of: seen.id, tick });
              errand = {
                giver, of: target, intent: verdict.intention, startTick: tick, distance: seen.distance,
                walked: false, recent: [],
              };
              namedDistance.push(seen.distance);
            } else {
              const why = verdict.reason ?? 'no-target';
              refused.set(why, (refused.get(why) ?? 0) + 1);
            }
          }
        }
      }
    }
    for (const event of stepRuntime(rt)) count(event);
    if (TRACE && errand) {
      const steps = Math.round((tick - errand.startTick) / STEP_MINUTES);
      if (steps < TRACE_N) {
        console.log(JSON.stringify({
          seed, tick, step: steps,
          action: errand.giver.action,
          shareOf: errand.giver.shareOf,
          intent: errand.giver.intent ? errand.giver.intent.action : null,
          giverE: Number(energyFraction(errand.giver).toFixed(2)),
          ofE: Number(energyFraction(errand.of).toFixed(2)),
          tiles: Number(Math.hypot(errand.of.x - errand.giver.x, errand.of.y - errand.giver.y).toFixed(1)),
          // Where the body actually is, what it holds and whether it has
          // stopped to work: an errand that never delivers is explained by
          // these fields, not by the verb alone.
          at: [Number(errand.giver.x.toFixed(1)), Number(errand.giver.y.toFixed(1))],
          goal: [errand.giver.goalX, errand.giver.goalY],
          engaged: errand.giver.engaged,
          hand: Math.round(errand.giver.handKcal),
          handFor: errand.giver.handFor,
          // A person in somebody's arms cannot take a meal from a pair of
          // hands: an errand naming them can never be carried out, and the
          // trace has to say so instead of leaving it to be guessed.
          ofCarried: errand.of.carriedBy,
          ofCause: errand.of.cause,
        }));
      }
    }
    if (errand) {
      errand.recent.push({
        tick,
        action: errand.giver.action,
        shareOf: errand.giver.shareOf,
        intent: errand.giver.intent ? `${errand.giver.intent.action}@${errand.giver.intent.until}` : null,
        tiles: Number(Math.hypot(errand.of.x - errand.giver.x, errand.of.y - errand.giver.y).toFixed(1)),
      });
      if (errand.recent.length > 4) errand.recent.shift();
    }
    // The errand is being carried the minute the body takes the meal towards the
    // person it named: that is the mechanism under measurement, and an errand
    // that never got that far was ignored by the body's own needs.
    if (errand && errand.giver.shareOf === errand.of.id) errand.walked = true;
    // An errand ends when the order is no longer on the body (the walk is over,
    // the order expired, or another decision took the body elsewhere) or when
    // the person it was for is dead. Why it ended is the honest column.
    // A gathered meal outlives the sentence that asked for it: the order lives
    // `INTENT_MINUTES`, the pick and the walk may take longer, and the errand
    // then lives in the hands (`handFor`) or in the walk (`shareOf`). Closing it
    // when the sentence ends would charge the mechanism for its own patience.
    const carried = PICK && errand != null
      && (errand.giver.handFor === errand.of.id || errand.giver.shareOf === errand.of.id);
    if (errand && errand.giver.intent !== errand.intent && !carried) {
      // Past its own life the order is over whatever is standing where it was:
      // a group that agrees afterwards is not taking anything away.
      // The harness asks on a four-minute grid; the world steps in sub-minute
      // increments (`issuedAt` 5960.05 measured), so an order that ran out at the
      // very minute the grid reads is already over: `>=`, not `>`.
      // A person who ate on their own before the meal was ready is not a lost
      // errand: the order named somebody who was going under, and by the time
      // the handful existed they were not. That is the world, and the column
      // says so instead of charging the mechanism for it (measured 2026-12-07:
      // seeds 7 and 99, both recovered at the patch before the pick).
      if (energyFraction(errand.of) >= BODY.SHARE_RECEIVER_BELOW) close('target-recovered');
      else if (tick >= errand.intent.until) {
        // An order that ran out with the person still failing: the last steps
        // say whether the body was walking, gathering or carrying when the
        // sentence ended, so the column is explained and not merely counted.
        if (TRACE) console.log(JSON.stringify({ seed, expired: errand.recent }));
        close('expired');
      }
      else if (errand.giver.intent !== null) {
        // What took the body's errand away from it, so the column is not a guess:
        // the verb, and whether it came from a group (`sharedBy`) or from another
        // body's order carried in (`carriedBy`), or from the band's own scout.
        const took = errand.giver.intent;
        // A carried order copies `sharedBy` from the group it came from, so the
        // hand it actually reached this body by is asked first.
        const source = took.carriedBy ? 'carried' : took.sharedBy ? 'group' : took.because || 'own';
        // `live` means the order was still binding when it was taken away — a real
        // theft; `late` means it had already run out and the new order merely
        // arrived afterwards, which is expiry with extra steps.
        if (TRACE) {
          // A live order taken away would be a defect to be explained, not a
          // number: the last four steps are printed with the verb that took it.
          console.log(JSON.stringify({ seed, lost: errand.recent, took: { ...took } }));
        }
        close(`replaced:${took.action}:${source}:${tick <= errand.intent.until ? 'live' : 'late'}`);
      }
      else if (!errand.walked) close('never-walked');
      else if (energyFraction(errand.of) >= BODY.SHARE_RECEIVER_BELOW) close('target-recovered');
      else close('expired-walking');
    }
    else if (errand && errand.of.cause) close('target-died');
    const pending = deliberator.maybeConvene(rt);
    if (pending) await pending;
  }
  if (errand) close('still-walking');
  const live = rt.sim.bodies.filter((b) => !b.cause);
  const totalDebt = live.reduce(
    (sum, b) => sum + Object.values(b.bonds).reduce((t, bond) => t + Math.max(0, bond.debtKcal), 0),
    0,
  );
  const energies = live.map((b) => energyFraction(b));
  const meanEnergy = energies.length ? energies.reduce((s, v) => s + v, 0) / energies.length : 0;
  const minEnergy = energies.length ? Math.min(...energies) : 0;
  const spread = energies.length
    ? Math.sqrt(energies.reduce((s, v) => s + (v - meanEnergy) ** 2, 0) / energies.length)
    : 0;
  const meanTiles = namedDistance.length
    ? namedDistance.reduce((s, v) => s + v, 0) / namedDistance.length
    : 0;
  console.log(JSON.stringify({
    seed,
    days: Number((rt.row.tick / WORLD.MINUTES_PER_DAY).toFixed(1)),
    cpuSeconds: Math.round((Date.now() - started) / 1000),
    sharing: OFF ? 'off' : PICK ? 'named-pick' : 'named-store',
    asks,
    offers,
    refused: Object.fromEntries([...refused.entries()].sort()),
    /** Offers the mind let pass because its own body was asleep, cold or thirsty. */
    busy: Object.fromEntries([...busy.entries()].sort()),
    gifts,
    kcal: Math.round(kcal),
    namedFed,
    wrongMouth,
    picked,
    pickedKcal: Math.round(pickedKcal),
    pickedNamed,
    pickedOther,
    outcomes: Object.fromEntries([...outcomes.entries()].sort()),
    namedTiles: Number(meanTiles.toFixed(1)),
    totalDebtKcal: Math.round(totalDebt),
    people: live.length,
    deaths: Object.fromEntries([...deaths.entries()].sort()),
    meanEnergy: Number(meanEnergy.toFixed(3)),
    minEnergy: Number(minEnergy.toFixed(3)),
    spread: Number(spread.toFixed(3)),
  }));
}

void (async (): Promise<void> => {
  for (const seed of SEEDS) await run(seed);
})();
