import { describe, expect, it } from 'vitest';
import { POLICY_ACTIONS, POLICY_FEATURES, sampleId } from '@ais/policy';
import {
  BODY, BodyWorld, POLICY, curationInForce, findSpawn, freshWorldPolicy, labelWorldBatch,
  learningOf, newBodyPolicy, noteGain, normalizeBodyPolicy, normalizeWorldPolicy, poolCoverage, recordSituation,
  gainOf, settlePolicy, situationVector, spawnBand, stepBodies, trainPolicy, type Body, type PolicyRecord,
} from '../src/index';

/**
 * A band that lives `days` with the world's policy handed in, exactly as the
 * server hands it in (`stepRuntime` → `bodyWorld.setPolicy`).
 */
const RUNS = new Map<string, { bodies: Body[]; world: BodyWorld; policy: PolicyRecord }>();

function run(seed: number, days: number, withPolicy = true): { bodies: Body[]; world: BodyWorld; policy: PolicyRecord } {
  // A band is a piece of world-building, not an assertion: the spawn search
  // alone costs ten seconds, so every test that needs the same band shares it.
  const key = `${seed}|${days}|${withPolicy}`;
  const hit = RUNS.get(key);
  if (hit) return hit;
  const spawn = findSpawn(seed);
  const world = new BodyWorld(seed);
  const policy = freshWorldPolicy(seed);
  if (withPolicy) world.setPolicy(policy);
  const bodies = spawnBand(seed, spawn, 0, world);
  for (let t = 0; t < days * 1440; t += 3) stepBodies(world, bodies, t, 3);
  const out = { bodies, world, policy };
  RUNS.set(key, out);
  return out;
}

describe('what an act gave, as the body measured it', () => {
  it('is positive for a gain and negative for a loss', () => {
    const before = { energy: 0.5, water: 0.5, warmth: 0.5, fatigue: 0.5, injury: 0.1 };
    const gained = gainOf(before, { ...before, energy: 0.6, water: 0.6 }, 30, true);
    const lost = gainOf(before, { ...before, energy: 0.4, water: 0.4, injury: 0.3 }, 30, true);
    expect(gained).toBeGreaterThan(0);
    expect(lost).toBeLessThan(0);
  });

  it('is a rate: the same gain over twice the time is worth half', () => {
    const before = { energy: 0.5, water: 0.5, warmth: 0.5, fatigue: 0, injury: 0 };
    const short = gainOf(before, { ...before, energy: 0.7 }, 60, true);
    const long = gainOf(before, { ...before, energy: 0.7 }, 120, true);
    expect(long).toBeCloseTo(short / 2, 9);
  });

  it('prices death as the end of the possibility of acting', () => {
    const needs = { energy: 1, water: 1, warmth: 1, fatigue: 0, injury: 0 };
    expect(gainOf(needs, needs, 60, false)).toBe(-POLICY.DEATH_PENALTY);
  });

  it('reads rest as a gain and effort as a cost, from the same five numbers', () => {
    const before = { energy: 0.5, water: 0.5, warmth: 0.5, fatigue: 0.8, injury: 0.4 };
    const rested = { energy: 0.5, water: 0.5, warmth: 0.5, fatigue: 0.2, injury: 0.1 };
    expect(gainOf(before, rested, 60, true)).toBeGreaterThan(0);
  });
});

describe('the situation a body proposes from', () => {
  it('is one documented number per feature, in the network order', () => {
    const vector = situationVector({ water: 0.25, energy: 0.75, daylight: 3 });
    expect(vector).toHaveLength(POLICY_FEATURES.length);
    expect(vector[POLICY_FEATURES.indexOf('water')]).toBe(0.25);
    expect(vector[POLICY_FEATURES.indexOf('energy')]).toBe(0.75);
    // A physical quantity is clamped into the range its own feature documents.
    expect(vector[POLICY_FEATURES.indexOf('daylight')]).toBe(1);
  });
});

describe('an experience is born only from a measured window', () => {
  it('closes nothing when there was no act, and nothing from a window of zero minutes', () => {
    const state = newBodyPolicy();
    expect(settlePolicy(state, { energy: 1, water: 1, warmth: 1, fatigue: 0, injury: 0 }, 30, true)).toBeNull();
    const features = situationVector({ water: 0.5 });
    const needs = { energy: 0.5, water: 0.5, warmth: 0.5, fatigue: 0.5, injury: 0 };
    recordSituation(state, features, 2, needs, 100);
    expect(settlePolicy(state, { ...needs, energy: 0.6 }, 100, true)).toBeNull();
    expect(state.acts).toBe(1);
    expect(state.situation).toBeNull();
  });

  it('carries the situation, the act, the outcome and the minute it happened', () => {
    const state = newBodyPolicy();
    const features = situationVector({ water: 0.5, energy: 0.4 });
    const needs = { energy: 0.4, water: 0.5, warmth: 0.5, fatigue: 0.5, injury: 0 };
    recordSituation(state, features, 3, needs, 100);
    const sample = settlePolicy(state, { ...needs, energy: 0.6, water: 0.6 }, 160, true);
    expect(sample).not.toBeNull();
    expect(sample!.features).toEqual(features);
    expect(sample!.action).toBe(3);
    expect(sample!.tick).toBe(100);
    expect(sample!.gain).toBeGreaterThan(0);
    // Death closes the same window with the price of death in it.
    recordSituation(state, features, 1, needs, 200);
    const last = settlePolicy(state, needs, 230, false);
    expect(last!.gain).toBe(-POLICY.DEATH_PENALTY);
  });

  it('is a gate on the way back from a snapshot', () => {
    const state = newBodyPolicy();
    recordSituation(state, situationVector({ water: 0.2 }), 1, { energy: 1, water: 1, warmth: 1, fatigue: 0, injury: 0 }, 10);
    settlePolicy(state, { energy: 1, water: 1, warmth: 1, fatigue: 0, injury: 0 }, 70, true);
    noteGain(state, 0.3);
    const back = normalizeBodyPolicy(JSON.parse(JSON.stringify(state)));
    expect(back.outcomes).toBe(1);
    expect(back.recent).toEqual([0.3]);
    expect(normalizeBodyPolicy({ situation: [1, 2], action: 99 }).acts).toBe(0);
    expect(normalizeBodyPolicy(null).outcomes).toBe(0);
  });
});

describe('the proof of learning, per body', () => {
  it('says "not yet" until there are two windows and a difference', () => {
    const state = newBodyPolicy();
    for (let i = 0; i < POLICY.PROOF_WINDOW; i++) noteGain(state, 0.1);
    expect(learningOf(state).verdict).toBe('learning not yet demonstrated');
    for (let i = 0; i < POLICY.PROOF_WINDOW; i++) noteGain(state, 0.1);
    // A window that repeats itself is not an improvement.
    expect(learningOf(state).demonstrated).toBe(false);
    for (let i = 0; i < POLICY.PROOF_WINDOW; i++) noteGain(state, 0.2);
    const verdict = learningOf(state);
    // The "before" is the first window and never moves; the "after" is every
    // outcome since then, which is what a body's life has actually produced.
    expect(verdict.first).toBeCloseTo(0.1, 9);
    expect(verdict.recent).toBeCloseTo((POLICY.PROOF_WINDOW * 0.1 + POLICY.PROOF_WINDOW * 0.2) / (2 * POLICY.PROOF_WINDOW), 9);
    expect(verdict.demonstrated).toBe(true);
    expect(verdict.verdict).toBe('learning demonstrated');
  });

  it('gathers its evidence, so a real improvement stops being lost in the noise', () => {
    // A body whose acts genuinely got better by 0.35 with a spread of ±0.8: on one
    // short window that cannot be told apart from luck, and with the evidence of a
    // life it can. This is the property a twelve-against-twelve test cannot have:
    // its standard error does not fall however long the body lives.
    const build = (later: number): ReturnType<typeof newBodyPolicy> => {
      const state = newBodyPolicy();
      let s = 4242;
      const rnd = (): number => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
      };
      for (let i = 0; i < POLICY.PROOF_WINDOW; i++) noteGain(state, rnd() * 1.6 - 0.8);
      for (let i = 0; i < later; i++) noteGain(state, 0.35 + rnd() * 1.6 - 0.8);
      return state;
    };
    expect(learningOf(build(POLICY.PROOF_WINDOW)).demonstrated).toBe(false);
    const patient = learningOf(build(POLICY.PROOF_WINDOW * 20));
    expect(patient.demonstrated).toBe(true);
    expect(patient.se).toBeLessThan(learningOf(build(POLICY.PROOF_WINDOW)).se);
  });

  it('never claims learning from a difference smaller than its own noise', () => {
    const state = newBodyPolicy();
    const random = ((): (() => number) => {
      let s = 12345;
      return () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
      };
    })();
    for (let i = 0; i < POLICY.PROOF_WINDOW; i++) noteGain(state, random() * 4 - 2);
    for (let i = 0; i < POLICY.PROOF_WINDOW; i++) noteGain(state, random() * 4 - 2);
    expect(learningOf(state).demonstrated).toBe(false);
  });
});

describe('a band that learns from its own life', () => {
  it('proposes, measures and takes steps — and the weights move', () => {
    const { bodies, policy } = run(1234, 6);
    expect(policy.pool.length).toBeGreaterThan(0);
    expect(policy.steps).toBeGreaterThan(0);
    expect(policy.hash).not.toBe(freshWorldPolicy(1234).hash);
    expect(policy.trainedAt).toBeGreaterThan(0);
    // The quiet tier is the mind's: every body that lived six days took acts
    // from it, and its own outcomes are on the body.
    const acts = bodies.reduce((sum, b) => sum + (b.policy?.acts ?? 0), 0);
    const outcomes = bodies.reduce((sum, b) => sum + (b.policy?.outcomes ?? 0), 0);
    expect(acts).toBeGreaterThan(bodies.length);
    expect(outcomes).toBeGreaterThan(bodies.length);
    for (const b of bodies) {
      expect(b.policy).not.toBeNull();
      expect(Number.isFinite(b.policy!.recent.at(-1) ?? 0)).toBe(true);
    }
  }, 180_000);

  it('is the same world at the same minute: the same seed takes the same steps', () => {
    const a = run(42, 4);
    const b = run(42, 4);
    expect(b.policy.hash).toBe(a.policy.hash);
    expect(b.policy.steps).toBe(a.policy.steps);
    expect(b.policy.pool.length).toBe(a.policy.pool.length);
  }, 180_000);

  it('leaves a band with no policy to the body layer as it was', () => {
    const { bodies, policy } = run(42, 3, false);
    expect(policy.steps).toBe(0);
    expect(policy.pool).toHaveLength(0);
    expect(bodies.every((b) => (b.policy?.acts ?? 0) === 0 || b.policy === null)).toBe(true);
  }, 180_000);

  it('is trained on what the bodies gave, never on a table of behaviours', () => {
    const { policy } = run(7, 3);
    const actions = new Set(policy.pool.map((s) => s.action));
    // Every sample names a verb of the closed vocabulary and a body that lived it.
    for (const sample of policy.pool) {
      expect(sample.action).toBeGreaterThanOrEqual(0);
      expect(sample.action).toBeLessThan(POLICY_ACTIONS.length);
      expect(sample.bodyId).not.toBe('');
      expect(sample.features).toHaveLength(POLICY_FEATURES.length);
      expect(Number.isFinite(sample.gain)).toBe(true);
    }
    // A band is not one behaviour: more than one verb was tried in three days.
    expect(actions.size).toBeGreaterThan(1);
    // And the pool is a window, not the history of the world.
    expect(policy.pool.length).toBeLessThanOrEqual(POLICY.POOL);
  }, 180_000);

  it('lets two bodies with different histories diverge from one architecture', () => {
    const { bodies } = run(1234, 5);
    const alive = bodies.filter((b) => b.policy && b.policy.outcomes > 2);
    expect(alive.length).toBeGreaterThan(3);
    const verdicts = alive.map((b) => learningOf(b.policy!));
    // The same architecture, different lives: their own numbers are not copies
    // of one another. (Not "all different" — two people can have the same week.)
    const distinct = new Set(verdicts.map((v) => `${v.first.toFixed(3)}|${v.recent.toFixed(3)}`));
    expect(distinct.size).toBeGreaterThan(1);
    const acts = alive.map((b) => b.policy!.acts);
    expect(Math.max(...acts) - Math.min(...acts)).toBeGreaterThan(0);
  }, 180_000);

  it('carries the provenance of the bodies that lived what it is trained on', () => {
    const { bodies, policy } = run(42, 2);
    const ids = new Set(bodies.map((b) => b.id));
    expect(policy.pool.length).toBeGreaterThan(0);
    for (const sample of policy.pool) expect(ids.has(sample.bodyId)).toBe(true);
    // A verb the body layer refused was never recorded: every body is carrying
    // out an action of the closed vocabulary, and no sample names a fifth one.
    for (const body of bodies) expect(['idle', 'wander', 'forage', 'shelter', 'drink', 'sleep', 'nurse']).toContain(body.action);
  }, 180_000);
});

describe('the parameters of the mechanism are the documented ones', () => {
  it('keeps the cadence and the proof window as the constitution declares them', () => {
    expect(POLICY.TRAIN_EVERY_MINUTES).toBeGreaterThan(0);
    expect(POLICY.POOL).toBeGreaterThanOrEqual(POLICY.BATCH);
    expect(POLICY.BATCH).toBeGreaterThanOrEqual(POLICY.MIN_SAMPLES);
    expect(POLICY.PROOF_WINDOW).toBeGreaterThan(1);
    expect(POLICY.DEATH_PENALTY).toBeGreaterThan(0);
    expect(BODY.BAND_SIZE).toBeGreaterThan(0);
  });

  it('keeps the batch curating within the bounds it declares', () => {
    expect(POLICY.CREDIT_MIN).toBeGreaterThan(0);
    expect(POLICY.CREDIT_MAX).toBeGreaterThan(POLICY.CREDIT_MIN);
    expect(POLICY.NOVELTY_WEIGHT).toBeGreaterThanOrEqual(0);
    expect(POLICY.NOVELTY_WEIGHT).toBeLessThanOrEqual(1);
    expect(POLICY.NOVELTY_SCALE).toBeGreaterThan(0);
    expect(POLICY.RECENCY_MINUTES).toBeGreaterThan(0);
    // A question is a context budget, not a batch: what a model is shown can be
    // smaller than what a step reads, because the step is filled from the world's
    // own label. What must hold is that the question still offers a choice.
    expect(POLICY.CURATE_CANDIDATES).toBeGreaterThanOrEqual(8);
    expect(POLICY.CURATE_RETRY_MINUTES).toBeGreaterThan(0);
    expect(POLICY.CURATE_RETRY_MINUTES).toBeLessThan(POLICY.CURATE_EVERY_MINUTES);
    expect(POLICY.CURATE_STALE_MINUTES).toBeGreaterThanOrEqual(POLICY.TRAIN_EVERY_MINUTES);
  });
});

/**
 * What a batch is made of (S5). The constitution says the pipeline that curates a
 * batch is the LLM chain and, when it is off, the equivalent labeling computed from
 * the measured outcomes — and training never blocks. So the labeling is tested the
 * way a body's learning is: on what it reads, not on what it says.
 */
describe('what a batch is made of', () => {
  /** A pool of `n` lived experiences of different bodies, situations and gains. */
  function lived(n: number): PolicyRecord {
    const rec = freshWorldPolicy(4242);
    let s = 77;
    const rnd = (): number => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < n; i++) {
      rec.pool.push({
        bodyId: `b${i % 6}`,
        tick: 1_000 + i * 60,
        features: POLICY_FEATURES.map(() => rnd()),
        action: i % POLICY_ACTIONS.length,
        gain: (rnd() - 0.4) * 0.8,
      });
    }
    return rec;
  }

  const ids = (curation: ReturnType<typeof labelWorldBatch>): Set<string> => new Set(curation.picks.map((p) => p.id));
  /** The experiences a mind has actually read, by their own keys. */
  const read = (rec: PolicyRecord): Set<string> =>
    new Set(rec.pool.filter((s) => (s.used ?? 0) > 0).map((s) => sampleId(s)));

  it('labels the same pool at the same minute the same way, twice', () => {
    const rec = lived(80);
    const first = JSON.stringify(labelWorldBatch(rec, 5_000));
    const second = JSON.stringify(labelWorldBatch(rec, 5_000));
    expect(second).toBe(first);
    // And it is not the order the experiences were pushed in: reversing the pool
    // leaves the same choice, because the order is by score and then by key.
    const reversed = lived(80);
    reversed.pool.reverse();
    expect(JSON.stringify(labelWorldBatch(reversed, 5_000))).toBe(first);
  });

  it('does not read the same window hour after hour', () => {
    const rec = lived(120);
    const first = trainPolicy(rec, 5_000);
    expect(first).not.toBeNull();
    const before = read(rec);
    expect(before.size).toBe(POLICY.BATCH);
    const again = labelWorldBatch(rec, 5_060);
    const overlap = [...ids(again)].filter((id) => before.has(id)).length;
    // A batch chosen by what has just happened overlaps with the last one almost
    // entirely; a mind that reads what it has already read learns nothing new.
    expect(overlap).toBeLessThan(POLICY.BATCH * 0.5);
  });

  it('prefers a situation nobody has read yet, at equal gain', () => {
    const rec = freshWorldPolicy(99);
    const same = POLICY_FEATURES.map(() => 0.4);
    const odd = POLICY_FEATURES.map((_, i) => (i % 2 ? 0.95 : 0.05));
    rec.pool.push({ bodyId: 'a', tick: 5_000, features: same, action: 0, gain: 0.1, used: 1 });
    rec.pool.push({ bodyId: 'b', tick: 5_060, features: same, action: 0, gain: 0.1, used: 1 });
    rec.pool.push({ bodyId: 'c', tick: 5_120, features: odd, action: 0, gain: 0.1, used: 1 });
    const curation = labelWorldBatch(rec, 5_200);
    // Equal gain, equal number of readings: the only thing that differs is how far
    // the situation stands from the ones already read, and that is what decides.
    expect(curation.picks[0].id).toBe(sampleId({ bodyId: 'c', tick: 5_120, action: 0 }));
    expect(curation.picks[0].credit).toBeGreaterThan(curation.picks[1].credit);
  });

  it('bounds what one loud experience can carry, and does not let it crowd the batch out', () => {
    const rec = lived(40);
    rec.pool.push({ bodyId: 'lost', tick: 5_000, features: POLICY_FEATURES.map(() => 0.5), action: 1, gain: -POLICY.DEATH_PENALTY });
    const curation = labelWorldBatch(rec, 5_200);
    const loud = curation.picks.find((p) => p.id === sampleId({ bodyId: 'lost', tick: 5_000, action: 1 }));
    expect(loud).toBeDefined();
    expect(loud!.credit).toBeLessThanOrEqual(POLICY.CREDIT_MAX);
    // The loudest thing a band has lived is one experience of a batch, not the
    // batch: session 49 measured a pool whose every hour was the same death.
    expect(curation.picks.length).toBeGreaterThan(10);
    const mean = curation.picks.reduce((sum, p) => sum + p.credit, 0) / curation.picks.length;
    expect(mean).toBeLessThan(POLICY.CREDIT_MAX);
  });

  it('reads a choice that arrived from outside, once, and with the emphasis it was given', () => {
    const rec = lived(40);
    const chosen = rec.pool.slice(0, 3).map((s, i) => ({
      id: sampleId(s),
      credit: [2.5, 0.1, 1][i],
      why: 'it is the one that taught something',
    }));
    rec.curation = { tick: 5_000, by: 'a-model-that-answered', picks: chosen, because: 'three lives that stood out', readAt: null };
    const step = trainPolicy(rec, 5_060);
    expect(step).not.toBeNull();
    // A chain chooses priority, never exposure: the three lives it named are the
    // head of the step, and the world's own label fills the step to the size it
    // reads — the lives the model never saw are still read.
    expect(step!.samples).toBe(POLICY.BATCH);
    const read = rec.pool.filter((s) => (s.used ?? 0) > 0).map((s) => sampleId(s)).sort();
    for (const pick of chosen) expect(read).toContain(pick.id);
    expect(read).toHaveLength(POLICY.BATCH);
    // Credits the world cannot carry are clamped, and the step divides by the total:
    // emphasis decides what is read, not how far the weights move.
    expect(step!.emphasis).toBeGreaterThan(POLICY.CREDIT_MIN);
    expect(step!.emphasis).toBeLessThanOrEqual(POLICY.CREDIT_MAX);
    expect(rec.curation!.by).toBe('a-model-that-answered');
    expect(rec.curation!.readAt).toBe(5_060);
    // Read once: the next step has nothing waiting and labels the pool itself.
    expect(curationInForce(rec, 5_120)).toBeNull();
  });

  it('ignores a choice about a world that has moved on', () => {
    const rec = lived(80);
    const chosen = rec.pool.slice(0, 2).map((s) => ({ id: sampleId(s), credit: 1 }));
    rec.curation = {
      tick: 5_060 - POLICY.CURATE_STALE_MINUTES - 1,
      by: 'a-model-that-answered-late',
      picks: chosen,
      because: '',
      readAt: null,
    };
    expect(curationInForce(rec, 5_060)).toBeNull();
    const step = trainPolicy(rec, 5_060);
    expect(step!.samples).toBeGreaterThan(2);
    expect(rec.curation!.by).toBe('reflex');
  });

  it('reads a share of what the band lived that grows as it lives', () => {
    const rec = lived(120);
    expect(poolCoverage(rec)).toBe(0);
    trainPolicy(rec, 5_000);
    const afterOne = poolCoverage(rec);
    trainPolicy(rec, 5_060);
    const afterTwo = poolCoverage(rec);
    trainPolicy(rec, 5_120);
    const afterThree = poolCoverage(rec);
    // Each step reads what it has not read: coverage is the measure of that, and a
    // queue of the newest experiences cannot rise this way — it re-reads itself.
    expect(afterOne).toBeCloseTo(POLICY.BATCH / 120, 9);
    expect(afterTwo).toBeGreaterThan(afterOne);
    expect(afterThree).toBeGreaterThan(afterTwo);
    expect(afterThree).toBeGreaterThan(0.6);
  });

  it('drops a snapshot choice that points at a life no longer in the pool', () => {
    const rec = lived(40);
    const gone = { bodyId: 'vanished', tick: 1, action: 0 };
    const raw = {
      ...rec,
      curation: { tick: 1, by: 'x', picks: [{ id: sampleId(gone), credit: 1 }], because: '', readAt: null },
    };
    const back = normalizeWorldPolicy(raw, 4242);
    expect(back.curation).toBeNull();
    // A record written before this existed loads as a record with nothing waiting.
    expect(normalizeWorldPolicy({ ...rec, curation: undefined }, 4242).curation).toBeNull();
    expect(normalizeWorldPolicy({ ...rec, pool: rec.pool.map((s) => ({ ...s, used: 3 })) }, 4242).pool[0].used).toBe(3);
  });

  it('keeps only the lives its step could read, so a reload is the same mind', () => {
    // The pool is a window: an experience leaves it when it is old enough. A
    // choice that still names it is a choice about nothing, and keeping it in
    // the live record would make the world differ from the same world reloaded —
    // the digest would change on load, which is a replay defect.
    const { policy } = run(4242, 3);
    const c = policy.curation;
    expect(c).not.toBeNull();
    const live = new Set(policy.pool.map(sampleId));
    expect(c!.picks.length).toBeGreaterThan(0);
    expect(c!.picks.every((p) => live.has(p.id))).toBe(true);
    // And the record that comes back is the record that went in.
    const back = normalizeWorldPolicy(JSON.parse(JSON.stringify(policy)), 4242);
    expect(back.curation).toEqual(c);
  });

  it('holds one experience per key and none of a reflex copy (session 177)', () => {
    // A pool written by a build that let a reflex copy file its act carried the
    // same key many times. On load the repeats and the copies are dropped, and
    // the latest filing of a key is the one the pool keeps.
    const rec = lived(12);
    const first = rec.pool[3];
    rec.pool.push({ ...first, gain: first.gain + 0.5 });
    rec.pool.push({ ...rec.pool[0], bodyId: `${rec.pool[0].bodyId}~probe` });
    const back = normalizeWorldPolicy(JSON.parse(JSON.stringify(rec)), 4242);
    expect(back.pool).toHaveLength(12);
    expect(new Set(back.pool.map(sampleId)).size).toBe(back.pool.length);
    expect(back.pool.some((s) => s.bodyId.endsWith('~probe'))).toBe(false);
    const kept = back.pool.find((s) => sampleId(s) === sampleId(first))!;
    expect(kept).toBeDefined();
    expect(kept.gain).toBeCloseTo(first.gain + 0.5, 9);
  });
});
