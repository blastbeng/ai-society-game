import { describe, expect, it } from 'vitest';
import { LlmClient } from '@ais/llm';
import { Deliberator } from '../src/deliberate';
import { createRuntime, type WorldRuntime } from '../src/sim';

/**
 * The council's clock, and why the world's own cadence is not enough.
 *
 * Every cadence in the engine is expressed in *simulated* minutes, because that
 * is the pace the world is lived at. The models that answer are finite and live
 * on a wall clock, and the two clocks diverge the moment the world is observed
 * faster than 1x: at 8192x, twenty simulated minutes pass in a quarter of a
 * second of real time, so a question "due every twenty minutes of the world" is
 * due on every tick. Measured on the deployment before the floor existed: 532
 * questions in 23 minutes for 26 accepted answers.
 *
 * These tests are the measurement, kept as a test: the same simulated ticks,
 * with and without the floor, and the number of questions actually put to the
 * council.
 */

const SEED = 1234;

function runtime(): WorldRuntime {
  return createRuntime({
    id: 'test', name: 'test', seed: SEED, owner_id: 'u', tick: 0, speed: 8192, paused: 0,
    sim_state: '{}', created_at: 0, updated_at: 0,
  });
}

/** A gateway that answers at once: the cost of a question is the floor, not the model. */
function instantClient(): LlmClient {
  const fetchImpl = (async () => new Response(JSON.stringify({
    choices: [{ message: { content: '{"action":"idle","minutes":1,"because":"nothing"}' } }],
  }), { status: 200 })) as unknown as typeof fetch;
  return new LlmClient(
    {
      baseUrl: 'http://gateway.invalid/v1', apiKey: 'k', timeoutMs: 1_000, budgetPerMinute: 10_000,
      chain: [[{ id: 'fake-model' }]], jsonMode: true,
    },
    { fetchImpl, random: () => 0.99, now: () => 1_000_000 },
  );
}

/** A gateway that never answers: what is outstanding stays outstanding. */
function silentClient(): LlmClient {
  const fetchImpl = (() => new Promise<Response>(() => { /* never */ })) as unknown as typeof fetch;
  return new LlmClient(
    {
      baseUrl: 'http://gateway.invalid/v1', apiKey: 'k', timeoutMs: 60_000, budgetPerMinute: 10_000,
      chain: [[{ id: 'fake-model' }]], jsonMode: true,
    },
    { fetchImpl, random: () => 0.99, now: () => 1_000_000 },
  );
}

/** Every question the ticker asks, in the order the ticker asks them. */
async function askEverything(d: Deliberator, rt: WorldRuntime): Promise<void> {
  await d.maybe(rt);
  await d.maybeInvent(rt);
  await d.maybeConvene(rt);
  await d.maybeName(rt);
  await d.maybeNameConcept(rt);
  await d.maybeTalk(rt);
}

describe('a fast world does not ask the council faster than it can answer', () => {
  it('caps a question of the same kind to one per real floor, however fast the world runs', async () => {
    let clock = 1_000_000;
    const rt = runtime();
    const d = new Deliberator({
      client: instantClient(),
      minRealMs: 1_200,
      maxInFlight: 2,
      now: () => clock,
    });
    // Fifty seconds of a world observed at 8192x, four ticks a second, asking
    // everything it is allowed to ask on every tick.
    for (let i = 0; i < 200; i++) {
      rt.row.tick += 1_638;
      await askEverything(d, rt);
      clock += 250;
    }
    const asked = d.status(rt.sim.journal.length).asked;
    // The floor is 1200 ms: over 50 s, a kind cannot be asked more than 42 times.
    expect(asked).toBeLessThanOrEqual(43);
    expect(asked).toBeGreaterThan(30);
  });

  it('without the floor the same fifty seconds ask on every tick — the cost that was found', async () => {
    let clock = 1_000_000;
    const rt = runtime();
    const d = new Deliberator({
      client: instantClient(),
      minRealMs: 0,
      maxInFlight: 100,
      now: () => clock,
    });
    for (let i = 0; i < 200; i++) {
      rt.row.tick += 1_638;
      await askEverything(d, rt);
      clock += 250;
    }
    // Every tick: 200 questions instead of 42, on a band of eighteen people who
    // have moved sixteen simulated minutes each.
    expect(d.status(rt.sim.journal.length).asked).toBe(200);
  });

  it('holds a question back instead of stacking it on an unanswered one', async () => {
    const rt = runtime();
    const d = new Deliberator({
      client: silentClient(),
      minRealMs: 0,
      maxInFlight: 1,
      now: () => 1_000_000,
    });
    const first = d.maybe(rt);
    expect(first).toBeInstanceOf(Promise);
    // The ceiling is one: whatever else this turn had to ask is held back (the
    // ones with a candidate; a question with nothing to ask returns before the
    // gate), and the world keeps living — none of them blocks the tick.
    expect(d.maybeInvent(rt)).toBeNull();
    expect(d.maybeConvene(rt)).toBeNull();
    expect(d.maybeName(rt)).toBeNull();
    expect(d.maybeNameConcept(rt)).toBeNull();
    expect(d.maybeTalk(rt)).toBeNull();
    const status = d.status(0);
    expect(status.outstanding).toBe(1);
    expect(status.heldBack).toBeGreaterThanOrEqual(2);
    expect(status.minRealMs).toBe(0);
    expect(status.maxInFlight).toBe(1);
  });
});
