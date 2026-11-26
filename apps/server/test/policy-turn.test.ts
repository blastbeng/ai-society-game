import { describe, expect, it } from 'vitest';
import { LlmClient } from '@ais/llm';
import { WORLD } from '@ais/world';
import { Deliberator } from '../src/deliberate';
import { createRuntime, simMinutesPerTick, stepRuntime, type WorldRow } from '../src/sim';

/**
 * The order in which one turn of the ticker asks the chain.
 *
 * The boundary of the curation itself is proven in `policy.test.ts`; what is
 * proven here is that the question is *reached* at all. It was not: the live
 * world ran forty-one simulated days with a chain that answered, and the batch
 * was curated by `reflex` every single step, because `maybeCurate` was asked
 * fourth in a turn whose two in-flight slots were already taken by the naming
 * questions. These tests hold the turn to its order, with a chain that never
 * answers and with one that always answers.
 */

function worldRow(seed: number): WorldRow {
  // Eight times real time, as in `policy.test.ts`: a test should let the band
  // live days instead of hours, and the cadence of the policy is in simulated
  // minutes like every other clock.
  return {
    id: 'test', name: 'test', seed, owner_id: 'u', tick: 0, speed: 8, paused: 0,
    sim_state: '{}', created_at: 0, updated_at: 0,
  };
}

function live(seed: number, days: number): ReturnType<typeof createRuntime> {
  const rt = createRuntime(worldRow(seed));
  const end = days * WORLD.MINUTES_PER_DAY;
  const step = simMinutesPerTick() * rt.row.speed;
  while (rt.row.tick < end) stepRuntime(rt);
  return rt;
}

/** A chain that records what it was asked, and answers — or never does. */
function chain(log: string[], answer: boolean): LlmClient {
  const fetchImpl = (async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as { messages: Array<{ content: string }> };
    log.push(body.messages[0].content);
    if (!answer) return new Promise<Response>(() => undefined);
    return new Response(JSON.stringify({ choices: [{ message: { content: '{}' } }] }), { status: 200 });
  }) as unknown as typeof fetch;
  return new LlmClient(
    {
      baseUrl: 'http://gateway.invalid/v1',
      apiKey: 'test-key',
      // The deadline is the client's own clock, and it is frozen: a chain that
      // does not answer stays unanswered for as long as the test needs.
      timeoutMs: 60_000,
      budgetPerMinute: 100,
      chain: [[{ id: 'fake-model' }]],
      jsonMode: true,
    },
    { fetchImpl, random: () => 0.99, now: () => 1_000_000 },
  );
}

const who = (system: string): string => {
  if (system.includes('one shared mind learns from next')) return 'curate';
  if (system.includes('what do we call')) return 'name';
  return 'other';
};

const settle = async (ms = 3_000): Promise<void> => {
  const until = Date.now() + ms;
  while (Date.now() < until) await new Promise((r) => setTimeout(r, 10));
};

describe('one turn of the ticker asks the rarest question first', () => {
  it('asks the mind before the words, so a full budget cannot shut the batch out', async () => {
    const rt = live(1234, 1);
    const log: string[] = [];
    // A chain that never answers fills both in-flight slots and keeps them. If
    // the curation were asked after the naming questions it would be held back
    // on this very turn — which is exactly what the live world did for 41 days.
    const deliberator = new Deliberator({ minRealMs: 0, client: chain(log, false) });

    deliberator.turn(rt, false);

    await settle(500);
    expect(log.length).toBeGreaterThan(0);
    expect(who(log[0])).toBe('curate');
    // A question that is held back is not a question that is lost: the ones
    // behind it are asked on the next turn, and the world's own label keeps the
    // batch whatever happens.
    expect(rt.sim.policy.curation?.by).toBe('reflex');
  }, 120_000);

  it('asks it once per cadence, and the words still get their turn', async () => {
    const rt = live(1234, 1);
    const log: string[] = [];
    const deliberator = new Deliberator({ minRealMs: 0, client: chain(log, true) });

    deliberator.turn(rt, false);
    await settle(800);
    const first = log.length;
    expect(first).toBeGreaterThan(0);
    expect(who(log[0])).toBe('curate');
    // The same minute of the world is not a second question about the same
    // batch, and the turn after it belongs to the names and the talk.
    deliberator.turn(rt, false);
    await settle(800);
    expect(log.slice(first).some((s) => who(s) !== 'curate')).toBe(true);
    expect(log.filter((s) => who(s) === 'curate')).toHaveLength(1);
  }, 120_000);
});
