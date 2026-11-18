import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LlmClient } from '@ais/llm';
import { Deliberator, type JournalEntry } from '../src/deliberate';
import { createRuntime, prepareSave, stateDigest, type WorldRuntime } from '../src/sim';

/**
 * How often the will may ask is a **real-time** gate (`WILL.MIN_REAL_MS`): the
 * cadences of a question are in simulated minutes, so at a fast clock every
 * question is due on every tick. A test that walks simulated days in a few real
 * milliseconds would therefore ask a handful of questions and report the world
 * as broken; the floor has its own test (`will-floor.test.ts`) and every other
 * test here says it is off.
 */
const GATE_OFF = { minRealMs: 0 } as const;

/**
 * The will outside the tick.
 *
 * What is proven here is the boundary, not a model's quality: an answer that
 * arrives is validated, becomes an intention on exactly one body and an entry in
 * the journal; an answer that does not arrive changes nothing; and the world is
 * identical whether or not the gateway is there. The world never waits.
 */

const SEED = 1234;

function runtime(tick = 0): WorldRuntime {
  return createRuntime({
    id: 'test', name: 'test', seed: SEED, owner_id: 'u', tick, speed: 1, paused: 0,
    sim_state: '{}', created_at: 0, updated_at: 0,
  });
}

/** A gateway that answers with whatever the test says, without a socket. */
function client(reply: (call: number) => { status?: number; content?: string; reject?: boolean }): LlmClient {
  let calls = 0;
  const fetchImpl = (async () => {
    calls++;
    const r = reply(calls);
    if (r.reject) throw new TypeError('fetch failed');
    return new Response(JSON.stringify({ choices: [{ message: { content: r.content ?? '' } }] }), { status: r.status ?? 200 });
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

describe('a deliberation is asked outside the tick and journaled', () => {
  it('turns a valid answer into an intention on one body and one journal entry', async () => {
    const rt = runtime();
    const body = rt.sim.bodies[0];
    const before = stateDigest(rt.row, rt.sim, 0);
    const deliberator = new Deliberator({ ...GATE_OFF,
      client: client(() => ({ content: JSON.stringify({ action: 'wander', x: body.x + 3, y: body.y, minutes: 5, because: 'a walk' }) })),
    });
    const done = deliberator.maybe(rt);
    expect(done).toBeInstanceOf(Promise);
    await done;

    expect(rt.sim.journal).toHaveLength(1);
    const entry = rt.sim.journal[0];
    expect(entry.accepted).toBe(true);
    expect(entry.bodyId).toBe(body.id);
    expect(entry.model).toBe('fake-model');
    expect(entry.input).toMatchObject({ body: { id: body.id } });
    expect(entry.intention).toMatchObject({ action: 'wander', minutes: 5 });
    expect(body.intent).toMatchObject({ action: 'wander', x: body.x + 3 });
    // The journal is state: it moves the digest, and it is in the snapshot.
    expect(stateDigest(rt.row, rt.sim, 0)).not.toBe(before);
    const saved = JSON.parse(prepareSave(rt).sim_state) as { journal: JournalEntry[] };
    expect(saved.journal).toHaveLength(1);
  });

  it('journals a refusal instead of forgetting it: the answer was used, by being rejected', async () => {
    const rt = runtime();
    const deliberator = new Deliberator({ ...GATE_OFF, client: client(() => ({ content: '{"action":"sing a song"}' })) });
    await deliberator.maybe(rt);
    expect(rt.sim.journal).toHaveLength(1);
    expect(rt.sim.journal[0].accepted).toBe(false);
    expect(rt.sim.journal[0].reason).toBe('schema');
    expect(rt.sim.bodies[0].intent).toBeNull();
    const status = deliberator.status(1);
    expect(status.refused).toBe(1);
    expect(status.accepted).toBe(0);
  });

  it('changes nothing at all when the chain cannot answer: the reflexes are the fallback', async () => {
    const rt = runtime();
    const body = rt.sim.bodies[0];
    const before = JSON.stringify(rt.sim);
    const deliberator = new Deliberator({ ...GATE_OFF, client: client(() => ({ reject: true })) });
    await deliberator.maybe(rt);
    expect(rt.sim.journal).toHaveLength(0);
    expect(JSON.stringify(rt.sim)).toBe(before);
    expect(body.intent).toBeNull();
    expect(deliberator.status(0).lastError).toContain('fetch failed');
  });

  it('asks one body per cadence, and nothing while an answer is in flight', async () => {
    const rt = runtime();
    // Every request parks in the transport until the test lets it through: the
    // assertions are about the cadence, not about a race with the socket.
    const waiting: Array<() => void> = [];
    const nextRequest = async (): Promise<() => void> => {
      for (let i = 0; i < 250 && waiting.length === 0; i++) await new Promise((resolve) => setTimeout(resolve, 2));
      const release = waiting.shift();
      if (!release) throw new Error('the request never reached the transport');
      return release;
    };
    const slow = new LlmClient(
      { baseUrl: 'http://gateway.invalid/v1', apiKey: 'k', timeoutMs: 5_000, budgetPerMinute: 100, chain: [[{ id: 'fake-model' }]] },
      {
        random: () => 0.99,
        now: () => 1_000_000,
        fetchImpl: (async () => {
          await new Promise<void>((resolve) => { waiting.push(resolve); });
          return new Response(JSON.stringify({ choices: [{ message: { content: '{"action":"idle"}' } }] }), { status: 200 });
        }) as unknown as typeof fetch,
      },
    );
    const deliberator = new Deliberator({ ...GATE_OFF, client: slow, cadenceMinutes: 30 });
    const first = deliberator.maybe(rt);
    expect(first).not.toBeNull();
    // A second question while the first is unanswered is not asked at all.
    expect(deliberator.maybe(rt)).toBeNull();
    expect(deliberator.status(0).inFlight).toBe(true);
    (await nextRequest())();
    await first;
    expect(rt.sim.journal).toHaveLength(1);
    // Inside the cadence the world is not asked again.
    rt.row.tick += 5;
    expect(deliberator.maybe(rt)).toBeNull();
    rt.row.tick += 30;
    const again = deliberator.maybe(rt);
    expect(again).not.toBeNull();
    (await nextRequest())();
    await again;
    expect(rt.sim.journal).toHaveLength(2);
  });

  it('is inert without a key: the game is identical with the gateway off', async () => {
    const rt = runtime();
    const deliberator = new Deliberator({ ...GATE_OFF, client: new LlmClient({ apiKey: '', chain: [[{ id: 'fake-model' }]] }) });
    expect(deliberator.enabled).toBe(false);
    expect(deliberator.maybe(rt)).toBeNull();
    expect(rt.sim.journal).toHaveLength(0);
    expect(deliberator.status(0).llm.enabled).toBe(false);
  });
});

describe('the journal is what a replay reads', () => {
  const entry = (answer: string): JournalEntry => ({
    tick: 0,
    bodyId: 'b-1',
    model: 'fake-model',
    latencyMs: 12,
    via: 'network',
    input: { body: { id: 'b-1' } },
    answer,
    intention: { action: 'idle', x: null, y: null, minutes: 5, because: '', issuedAt: 0, until: 20 },
    accepted: true,
    reason: null,
  });

  it('gives the same digest to the same seed with the same journal, and a different one otherwise', () => {
    const a = runtime();
    const b = runtime();
    expect(stateDigest(a.row, a.sim, 0)).toBe(stateDigest(b.row, b.sim, 0));
    a.sim.journal.push(entry('{"action":"idle"}'));
    b.sim.journal.push(entry('{"action":"idle"}'));
    expect(stateDigest(a.row, a.sim, 0)).toBe(stateDigest(b.row, b.sim, 0));
    b.sim.journal.push(entry('{"action":"forage"}'));
    expect(stateDigest(a.row, a.sim, 0)).not.toBe(stateDigest(b.row, b.sim, 0));
  });
});

describe('no model is reachable from the deterministic core', () => {
  it('imports no network client from the simulation or the body', () => {
    const files: string[] = [];
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (name.endsWith('.ts')) files.push(path);
      }
    };
    walk('packages/world/src');
    for (const path of files) {
      const text = readFileSync(path, 'utf8');
      expect(text, `${path} must not call a model`).not.toMatch(/@ais\/llm|\bfetch\s*\(/);
    }
    // And the tick itself holds no client: only the ticker asks, outside it.
    const sim = readFileSync('apps/server/src/sim.ts', 'utf8');
    expect(sim).not.toMatch(/@ais\/llm|new Deliberator/);
  });
});
