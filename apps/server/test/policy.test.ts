import { describe, expect, it } from 'vitest';
import { LlmClient } from '@ais/llm';
import { sampleId } from '@ais/policy';
import { POLICY, WORLD, freshWorldPolicy, learningOf } from '@ais/world';
import { Deliberator } from '../src/deliberate';
import {
  createRuntime, policySummary, prepareSave, simMinutesPerTick, stateDigest, stepRuntime, type WorldRow,
} from '../src/sim';

function worldRow(seed: number, simState = '{}'): WorldRow {
  // Eight times real time: the tick advances six simulated minutes per step, so
  // a test can let the band live days instead of hours. Nothing else changes —
  // the cadence of the policy is in simulated minutes, like every other clock.
  return {
    id: 'test', name: 'test', seed, owner_id: 'u', tick: 0, speed: 8, paused: 0,
    sim_state: simState, created_at: 0, updated_at: 0,
  };
}

/** Let the world live `days` at the server's own pace, through its own tick. */
function live(seed: number, days: number): ReturnType<typeof createRuntime> {
  const rt = createRuntime(worldRow(seed));
  const end = days * WORLD.MINUTES_PER_DAY;
  const step = simMinutesPerTick() * rt.row.speed;
  while (rt.row.tick < end) stepRuntime(rt);
  return rt;
}

describe('the band learns inside the tick', () => {
  it('takes steps of its own, and the weights it decides with move', () => {
    const rt = live(1234, 3);
    const summary = policySummary(rt);
    expect(summary.steps).toBeGreaterThan(0);
    expect(summary.steps).toBeLessThanOrEqual(Math.ceil((3 * WORLD.MINUTES_PER_DAY) / POLICY.TRAIN_EVERY_MINUTES) + 1);
    expect(summary.hash).not.toBe(freshWorldPolicy(1234).hash);
    expect(summary.samples).toBeGreaterThan(0);
    expect(summary.acts).toBeGreaterThan(rt.sim.bodies.length);
    // The policy the tick used is the one the snapshot holds.
    expect(rt.sim.policy.hash).toBe(summary.hash);
    expect(rt.sim.policy.steps).toBe(summary.steps);
  }, 300_000);

  it('is the same world at the same minute: the same seed takes the same steps', () => {
    const a = live(42, 2);
    const b = live(42, 2);
    expect(b.sim.policy.hash).toBe(a.sim.policy.hash);
    expect(b.sim.policy.steps).toBe(a.sim.policy.steps);
    expect(stateDigest(b.row, b.sim, 0)).toBe(stateDigest(a.row, a.sim, 0));
    // A different seed is a different life, and a different mind.
    const other = live(43, 2);
    expect(other.sim.policy.hash).not.toBe(a.sim.policy.hash);
  }, 300_000);

  it('is not a claim: a body without enough outcomes is "not yet demonstrated"', () => {
    const fresh = createRuntime(worldRow(7));
    const none = policySummary(fresh);
    expect(none.demonstrated).toBe(0);
    expect(none.notYet).toBe(0);
    expect(none.steps).toBe(0);
    const rt = live(7, 2);
    const lived = policySummary(rt);
    // The two counts partition the bodies that have measured something: nobody is
    // counted twice, nobody is counted "learned" without the evidence of two
    // windows, and a body with nothing measured is in neither count.
    const measured = rt.sim.bodies.filter((b) => b.policy && learningOf(b.policy).samples > 0);
    expect(lived.demonstrated + lived.notYet).toBe(measured.length);
    for (const body of measured) {
      const verdict = learningOf(body.policy!);
      if (verdict.demonstrated) expect(verdict.samples).toBeGreaterThanOrEqual(POLICY.PROOF_WINDOW * 2);
      else expect(verdict.verdict).toBe('learning not yet demonstrated');
    }
  }, 300_000);
});

describe('the policy is state, like any other', () => {
  it('survives a snapshot: the same weights, the same steps, the same digest', () => {
    const rt = live(1234, 1);
    const saved = prepareSave(rt);
    const back = createRuntime(saved);
    expect(back.sim.policy.hash).toBe(rt.sim.policy.hash);
    expect(back.sim.policy.steps).toBe(rt.sim.policy.steps);
    expect(back.sim.policy.pool.length).toBe(rt.sim.policy.pool.length);
    expect(stateDigest(back.row, back.sim, 0)).toBe(stateDigest(rt.row, rt.sim, 0));
    // And it keeps living from there: the world continues, it does not restart.
    const before = back.sim.policy.steps;
    stepRuntime(back);
    expect(back.sim.policy.steps).toBeGreaterThanOrEqual(before);
  }, 300_000);

  it('gives an older snapshot the seed\'s first weights instead of inventing a past', () => {
    // A snapshot written before S5 has no `policy` field at all.
    const old = JSON.parse(JSON.stringify(createRuntime(worldRow(1234)))) as {
      sim: Record<string, unknown>;
    };
    delete old.sim.policy;
    const row = worldRow(1234, JSON.stringify(old.sim));
    const rt = createRuntime(row);
    expect(rt.sim.policy.steps).toBe(0);
    expect(rt.sim.policy.hash).toBe(freshWorldPolicy(1234).hash);
    expect(rt.sim.policy.pool).toEqual([]);
    // The bodies of that snapshot have no policy state either, and start empty.
    expect(rt.sim.bodies.every((b) => b.policy !== null && b.policy.acts === 0)).toBe(true);
  });

  it('is in the digest: two policies are two worlds even at the same minute', () => {
    const rt = createRuntime(worldRow(1234));
    const digestBefore = stateDigest(rt.row, rt.sim, 0);
    rt.sim.policy.steps = 1;
    rt.sim.policy.hash = 'deadbeefdeadbeef';
    expect(stateDigest(rt.row, rt.sim, 0)).not.toBe(digestBefore);
  });
});

/**
 * The batch a mind reads: the world's own label, and — when there is a chain to
 * ask — a choice made outside the tick about lives already lived.
 *
 * What is proven here is the boundary, never a model's quality: the question is
 * asked on its cadence, the answer is validated against the pool that exists, the
 * lives it names are what the next step reads, and a chain that is off, silent or
 * refused leaves the world training on its own measured outcomes as it always did.
 */
function chooser(reply: (user: { candidates: Array<{ id: string }> }) => string): LlmClient {
  const fetchImpl = (async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as { messages: Array<{ content: string }> };
    const user = JSON.parse(body.messages[1].content) as { candidates: Array<{ id: string }> };
    return new Response(JSON.stringify({ choices: [{ message: { content: reply(user) } }] }), { status: 200 });
  }) as unknown as typeof fetch;
  return new LlmClient(
    {
      baseUrl: 'http://gateway.invalid/v1',
      apiKey: 'test-key',
      timeoutMs: 1_000,
      budgetPerMinute: 100,
      chain: [[{ id: 'fake-model' }]],
      jsonMode: true,
    },
    { fetchImpl, random: () => 0.99, now: () => 1_000_000 },
  );
}

describe('the batch is chosen outside the tick, and the world trains either way', () => {
  it('asks what to learn from, journals the answer, and the next step reads those lives once', async () => {
    const rt = live(1234, 1);
    const events: Array<{ kind?: string }> = [];
    const deliberator = new Deliberator({
      minRealMs: 0,
      emit: (event) => { events.push(event as { kind?: string }); },
      client: chooser((obs) => JSON.stringify({
        picks: [
          { id: obs.candidates[0].id, credit: 2, why: 'the oldest of these lives' },
          { id: obs.candidates[obs.candidates.length - 1].id, credit: 0.4, why: 'the newest' },
        ],
        because: 'one old and one new, so the step is not the same hour twice',
      })),
    });

    await deliberator.maybeCurate(rt);

    const entry = rt.sim.journal[rt.sim.journal.length - 1];
    expect(entry.kind).toBe('curate');
    expect(entry.accepted).toBe(true);
    expect(entry.model).toBe('fake-model');
    expect(entry.input).toMatchObject({ picked: 2 });
    const waiting = rt.sim.policy.curation!;
    expect(waiting.by).toBe('fake-model');
    expect(waiting.picks).toHaveLength(2);
    expect(waiting.readAt).toBeNull();
    // A mind told what to learn from is an event in the world's own history.
    expect(events.some((e) => e.kind === 'curate')).toBe(true);
    // One question per cadence: the same minute is not a second question.
    expect(deliberator.maybeCurate(rt)).toBeNull();

    const named = waiting.picks.map((p) => p.id);
    // Every id it named is a life the pool holds — not a name the world invented.
    expect(named.every((id) => rt.sim.policy.pool.some((s) => sampleId(s) === id))).toBe(true);

    const end = rt.row.tick + POLICY.TRAIN_EVERY_MINUTES * 2;
    while (rt.row.tick < end && rt.sim.policy.curation?.readAt == null) stepRuntime(rt);
    // The step read the chosen lives, exactly, and marked the choice read so it is
    // never the batch of two hours.
    const read = rt.sim.policy.curation!;
    expect(read.readAt).not.toBeNull();
    expect(read.picks.map((p) => p.id)).toEqual(named);
    expect(rt.sim.policy.steps).toBeGreaterThan(0);
  }, 300_000);

  it('asks with the room its answer needs, not the deployment default', async () => {
    // The live defect this guards (measured 2026-11-26): the curation call went
    // out without `maxTokens`, so every model was given the deployment's 700
    // tokens, spent them ranking lives and was cut off — "truncated before
    // answering" for the whole chain, on a question it could answer. The room is
    // a property of the question, and only the call can ask for it.
    const asked: Array<{ max_tokens?: number }> = [];
    const fetchImpl = (async (_url: string, init: RequestInit) => {
      asked.push(JSON.parse(String(init.body)) as { max_tokens?: number });
      return new Response(JSON.stringify({ choices: [{ message: { content: '{"picks":[]}' } }] }), { status: 200 });
    }) as unknown as typeof fetch;
    const client = new LlmClient(
      {
        baseUrl: 'http://gateway.invalid/v1',
        apiKey: 'test-key',
        timeoutMs: 1_000,
        budgetPerMinute: 100,
        chain: [[{ id: 'fake-model' }]],
        jsonMode: true,
      },
      { fetchImpl, random: () => 0.99, now: () => 1_000_000 },
    );
    const rt = live(1234, 1);
    const deliberator = new Deliberator({ minRealMs: 0, client });

    await deliberator.maybeCurate(rt);

    expect(asked).toHaveLength(1);
    expect(asked[0].max_tokens).toBe(POLICY.CURATE_MAX_TOKENS);
    expect(POLICY.CURATE_MAX_TOKENS).toBeGreaterThan(700);
  }, 300_000);

  it('records a refusal, and the mind keeps the world\'s own batch', async () => {
    const rt = live(1234, 1);
    const before = rt.sim.policy.curation?.by ?? null;
    const deliberator = new Deliberator({ minRealMs: 0, client: chooser(() => '{"picks":[]}') });

    await deliberator.maybeCurate(rt);

    const entry = rt.sim.journal[rt.sim.journal.length - 1];
    expect(entry.kind).toBe('curate');
    expect(entry.accepted).toBe(false);
    expect(entry.reason).toBe('schema');
    expect(rt.sim.policy.curation?.by ?? null).toBe(before);
    const status = deliberator.status(rt.sim.journal.length, rt.sim.policy);
    expect(status.refusedCuration).toBe(1);
    expect(status.curated).toBe(0);
  }, 300_000);

  it('records a silence, and asks again in an hour — not in twelve', async () => {
    const rt = live(1234, 1);
    // A gateway that refuses the connection: every model fails, and the question
    // ends in a silence rather than in an answer or a malformed answer.
    const dead = (async () => { throw new Error('ECONNREFUSED'); }) as unknown as typeof fetch;
    const client = new LlmClient(
      { baseUrl: 'http://gateway.invalid/v1', apiKey: 'k', timeoutMs: 500, budgetPerMinute: 100, chain: [[{ id: 'dead-model' }]], jsonMode: true },
      { fetchImpl: dead, random: () => 0.99, now: () => 1_000_000 },
    );
    const deliberator = new Deliberator({ minRealMs: 0, client });

    const asked = rt.row.tick;
    const pending = deliberator.maybeCurate(rt);
    expect(pending).not.toBeNull();
    await pending;

    const entry = rt.sim.journal[rt.sim.journal.length - 1];
    expect(entry.kind).toBe('curate');
    expect(entry.accepted).toBe(false);
    expect(entry.reason).toBe('unavailable');
    // The silence is not a choice: the batch stays the world's own label.
    expect(rt.sim.policy.curation?.by).toBe('reflex');
    expect(deliberator.status(rt.sim.journal.length, rt.sim.policy).curated).toBe(0);

    // And it does not cost the world a day: the cadence is twelve hours, a
    // silence buys one hour (measured: the live chain could not answer the old
    // 54 000-character question, and the batch stayed reflex for a whole day).
    rt.row.tick = asked + POLICY.CURATE_RETRY_MINUTES - 1;
    expect(deliberator.maybeCurate(rt)).toBeNull();
    rt.row.tick = asked + POLICY.CURATE_RETRY_MINUTES;
    const again = deliberator.maybeCurate(rt);
    expect(again).not.toBeNull();
    await again;
  }, 300_000);

  it('asks nobody when there is no chain, and the band learns from its own outcomes', async () => {
    const rt = live(1234, 1);
    const deliberator = new Deliberator({ minRealMs: 0, client: null });

    expect(deliberator.maybeCurate(rt)).toBeNull();
    expect(rt.sim.journal.filter((e) => e.kind === 'curate')).toHaveLength(0);
    expect(rt.sim.policy.curation?.by).toBe('reflex');
    expect(rt.sim.policy.steps).toBeGreaterThan(0);
  }, 300_000);

  it('delivers only lives the window still holds, and says so when it holds none', async () => {
    const rt = live(1234, 1);
    const deliberator = new Deliberator({
      minRealMs: 0,
      client: chooser((obs) => {
        // The band lives while the model thinks: the window rotates under the answer.
        const gone = obs.candidates[0].id;
        rt.sim.policy.pool = rt.sim.policy.pool.filter((s) => sampleId(s) !== gone);
        return JSON.stringify({ picks: [{ id: gone, credit: 1 }] });
      }),
    });

    await deliberator.maybeCurate(rt);

    const entry = rt.sim.journal[rt.sim.journal.length - 1];
    expect(entry.accepted).toBe(false);
    expect(entry.reason).toBe('stale');
    expect(rt.sim.policy.curation?.by).not.toBe('fake-model');
    // A choice about a life nobody can read is not a curation, and the metric says so.
    const status = deliberator.status(rt.sim.journal.length, rt.sim.policy);
    expect(status.curated).toBe(0);
    expect(status.refusedCuration).toBe(0);
  }, 300_000);
});
