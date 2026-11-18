import { describe, expect, it } from 'vitest';
import { factsOfBody, proposeFromHistory, ruleSignature, stepBodies, type Body, type FactSheet } from '@ais/world';
import { LlmClient } from '@ais/llm';
import { Deliberator, type JournalEntry } from '../src/deliberate';
import { createRuntime, noteLost, noteProduced, prepareSave, stateDigest, type WorldRuntime } from '../src/sim';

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
 * The invention asked outside the tick.
 *
 * What is proven here is the boundary and the fallback, never a model's quality:
 * a claim that arrives is validated against the closed vocabulary before it can
 * touch a body; a claim that is refused changes nothing but the journal; with
 * the gateway off the body's own measured history proposes the same kind of
 * record; and a body that has measured nothing invents nothing.
 */

const SEED = 1234;

function runtime(tick = 0): WorldRuntime {
  return createRuntime({
    id: 'test', name: 'test', seed: SEED, owner_id: 'u', tick, speed: 1, paused: 0,
    sim_state: '{}', created_at: 0, updated_at: 0,
  });
}

/** A body that has eaten ten times: an idea can be *about* something it measured. */
function experienced(rt: WorldRuntime) {
  const body = rt.sim.bodies[0];
  body.baselines['forage.kcal'] = { mean: 80, n: 10 };
  return body;
}

/**
 * The first tick at which this body works out an idea — or, when a signature is
 * given, the first tick at which it works out *that* idea again.
 */
function ideaAt(body: Body, facts: FactSheet, from: number, signature?: string) {
  for (let tick = from; tick < from + 20_000; tick += 30) {
    const technique = proposeFromHistory(body, facts, tick).technique;
    if (!technique) continue;
    if (signature && ruleSignature(technique.rule) !== signature) continue;
    return { tick, technique };
  }
  return null;
}

function client(reply: () => { status?: number; content?: string; reject?: boolean }): LlmClient {
  const fetchImpl = (async () => {
    const r = reply();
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

const VALID = JSON.stringify({
  kind: 'gathering',
  label: 'two hands',
  when: { fact: 'body.energy', op: 'lt', value: 0.7 },
  then: [{ op: 'modifier', outcome: 'forage.kcal', factor: 1.4, minutes: 120 }],
  cost: [{ target: 'energyKcal', amount: 25 }],
  because: 'more food for the same walk',
});

describe('a claim becomes a record only through the interpreter', () => {
  it('turns a valid answer into a technique on one body and an entry in the journal', async () => {
    const rt = runtime();
    const body = experienced(rt);
    const before = stateDigest(rt.row, rt.sim, 0);
    const deliberator = new Deliberator({ ...GATE_OFF, client: client(() => ({ content: VALID })) });

    const done = deliberator.maybeInvent(rt);
    expect(done).toBeInstanceOf(Promise);
    await done;

    expect(body.techniques).toHaveLength(1);
    const record = body.techniques[0];
    expect(record.concept.label).toBe('two hands');
    expect(record.concept.kind).toBe('gathering');
    // The mind that named the idea left a word behind, and the word is carried
    // by the body: it is what it will say to somebody else.
    expect(body.lexicon).toHaveLength(1);
    expect(body.lexicon[0].word).toBe('two hands');
    expect(body.lexicon[0].signature).toBe(ruleSignature(record.rule));
    expect(record.rule.origin.via).toBe('model');
    expect(record.rule.origin.agent).toBe(body.id);
    expect(record.rule.adoption.state).toBe('trial');
    // The record is state: it moves the digest and it is in the snapshot.
    expect(stateDigest(rt.row, rt.sim, 0)).not.toBe(before);
    const saved = JSON.parse(prepareSave(rt).sim_state) as { journal: JournalEntry[]; bodies: Array<{ techniques: unknown[] }> };
    expect(saved.journal).toHaveLength(1);
    expect(saved.journal[0].kind).toBe('concept');
    expect(saved.journal[0].technique).not.toBeNull();
    expect(saved.bodies[0].techniques).toHaveLength(1);
  });

  it('refuses a claim outside the vocabulary, and never lets one reach a body', async () => {
    const rt = runtime();
    const body = experienced(rt);
    const deliberator = new Deliberator({ ...GATE_OFF, client: client(() => ({ content: JSON.stringify({ ...JSON.parse(VALID), then: [{ op: 'modifier', outcome: 'forage.kcal', factor: 40, minutes: 120 }] }) })) });
    // The model's claim is refused; on this tick the body's own history may or
    // may not have an idea. Whatever happens, nothing a model wrote is used.
    let model = 0;
    for (let i = 0; i < 80; i++) {
      rt.row.tick += 60;
      const p = deliberator.maybeInvent(rt);
      if (p) await p;
      model += body.techniques.filter((t) => t.rule.origin.via === 'model').length;
    }
    expect(model).toBe(0);
    const refused = rt.sim.journal.filter((e) => !e.accepted);
    expect(refused.length).toBeGreaterThan(0);
    expect(refused[0].reason).toBe('effect');
    expect(rt.sim.bodies[0].techniques.every((t) => t.rule.origin.via === 'outcome')).toBe(true);
  });

  it('invents nothing when the body has measured nothing', async () => {
    const rt = runtime();
    const deliberator = new Deliberator({ ...GATE_OFF, client: null });
    expect(deliberator.maybeInvent(rt)).toBeNull();
    expect(rt.sim.journal).toHaveLength(0);
    expect(rt.sim.bodies[0].techniques).toHaveLength(0);
  });

  it('asks one body per cadence and never twice while a question is in flight', async () => {
    const rt = runtime();
    experienced(rt);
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
          return new Response(JSON.stringify({ choices: [{ message: { content: VALID } }] }), { status: 200 });
        }) as unknown as typeof fetch,
      },
    );
    const deliberator = new Deliberator({ ...GATE_OFF, client: slow, inventMinutes: 30 });
    const first = deliberator.maybeInvent(rt);
    expect(first).not.toBeNull();
    expect(deliberator.maybeInvent(rt)).toBeNull();
    (await nextRequest())();
    await first;
    expect(rt.sim.journal).toHaveLength(1);
    rt.row.tick += 5;
    expect(deliberator.maybeInvent(rt)).toBeNull();
  });
});

describe('with the chain off the world still works things out, from what it measured', () => {
  it('proposes a record out of the body’s own experience, journaled like any answer', async () => {
    const rt = runtime();
    const body = experienced(rt);
    const deliberator = new Deliberator({ ...GATE_OFF, client: null, inventMinutes: 30 });
    expect(deliberator.enabled).toBe(false);

    let made = 0;
    for (let i = 0; i < 120 && made === 0; i++) {
      rt.row.tick += 30;
      const p = deliberator.maybeInvent(rt);
      if (p) await p;
      made = body.techniques.length;
    }
    expect(made).toBeGreaterThan(0);
    const record = body.techniques[0];
    expect(record.rule.origin.via).toBe('outcome');
    // No mind, no word: a record invented from measurement has no name yet.
    expect(record.concept.label).toBe('');
    expect(record.concept.kind).toBe('');

    const last = rt.sim.journal[rt.sim.journal.length - 1];
    expect(last.kind).toBe('concept');
    expect(last.via).toBe('outcome');
    expect(last.model).toBeNull();
    expect(last.technique).not.toBeNull();
    expect(deliberator.status(rt.sim.journal.length).invented).toBe(made);
  });
});

describe('the world works things out on its own, with no model and no content', () => {
  it('produces a first record inside a few simulated days of a band living', async () => {
    const rt = runtime();
    // No client at all: this is the gateway-off world, which is production
    // today, and it must still invent — out of what its own bodies measured.
    const deliberator = new Deliberator({ ...GATE_OFF, client: null, inventMinutes: 60 });
    let lastInvent = -1e9;
    const end = 4 * 1440;
    for (let tick = 0; tick < end; tick += 2) {
      stepBodies(rt.bodyWorld, rt.sim.bodies, tick, 2);
      if (tick - lastInvent >= 60) {
        rt.row.tick = tick;
        const pending = deliberator.maybeInvent(rt);
        if (pending) await pending;
        lastInvent = tick;
      }
    }
    const records = rt.sim.bodies.flatMap((b) => b.techniques);
    expect(records.length).toBeGreaterThan(0);
    // The world invents out of measurement, and then a record *moves*: a body
    // that has worked something out and a body that has only watched it end up
    // with the same idea, and the copy says where it came from. Nobody wrote a
    // word: the world has no language yet, so no record carries a name.
    expect(records.some((r) => r.rule.origin.via === 'outcome')).toBe(true);
    for (const record of records) {
      expect(['outcome', 'teaching', 'imitation']).toContain(record.rule.origin.via);
      expect(record.concept.label).toBe('');
      expect(record.rule.when).toBeTruthy();
      if (record.rule.origin.via !== 'outcome') {
        // A copy has a body it came from, and its evidence — if it has any —
        // is its own: every realisation is stamped after the copy was made.
        expect(record.rule.transmission?.from).toBeTruthy();
        for (const seen of record.concept.evidence) expect(seen.tick).toBeGreaterThanOrEqual(record.rule.since);
      }
    }
    expect(rt.sim.journal.some((e) => e.kind === 'concept' && e.accepted)).toBe(true);
  }, 120_000);
});

describe('an idea the world has lost can be worked out again', () => {
  it('calls its return a rediscovery, and says when it was lost', async () => {
    const rt = runtime();
    const body = experienced(rt);
    // One need failing and everything else well: the subject of a hypothesis
    // follows from that state, so the same problem can reach the same idea
    // twice in a world that has forgotten the first one.
    body.waterL = 0.4;
    body.energyKcal = 1900;
    body.coreC = 37;
    body.fatigue = 0.1;
    body.injury = 0;

    const facts = factsOfBody(rt.bodyWorld, body, 0);
    const first = ideaAt(body, facts, 0);
    expect(first).not.toBeNull();
    const signature = ruleSignature(first!.technique.rule);
    const record = {
      signature,
      conceptId: first!.technique.concept.id,
      kind: first!.technique.concept.kind,
      label: first!.technique.concept.label,
    };

    // The body works it out, and the world remembers that the idea exists.
    body.techniques.push(first!.technique);
    expect(noteProduced(rt, record, first!.tick)).toBeNull();
    expect(rt.sim.codexHistory).toHaveLength(1);
    expect(rt.sim.codexHistory[0].until).toBeNull();

    // Then nobody holds it any more: the archive closes the idea, and keeps it
    // as history. This is the state a rediscovery is measured against.
    body.techniques = [];
    const lostAt = first!.tick + 500;
    expect(noteLost(rt, record, lostAt)?.until).toBe(lostAt);

    // Later, with the same problem in front of it, the body works out the same
    // idea again — and it is the *same* idea, because the subject came from its
    // state and not from a draw over the whole vocabulary.
    const again = ideaAt(body, facts, first!.tick + 30, signature);
    expect(again).not.toBeNull();

    const events: Array<{ kind: string; data: Record<string, unknown> }> = [];
    const deliberator = new Deliberator({ ...GATE_OFF,
      client: null,
      inventMinutes: 30,
      emit: (event) => { events.push({ kind: event.kind, data: event.data }); },
    });
    rt.row.tick = again!.tick;
    const pending = deliberator.maybeInvent(rt);
    expect(pending).not.toBeNull();
    await pending;

    expect(body.techniques).toHaveLength(1);
    expect(ruleSignature(body.techniques[0].rule)).toBe(signature);
    const said = events.find((e) => e.kind === 'technique');
    expect(said).toBeTruthy();
    expect(said!.data.state).toBe('rediscovered');
    expect(said!.data.lostAt).toBe(lostAt);
    expect(said!.data.rediscoveredFrom).toBe(record.conceptId);
    expect(rt.sim.codexHistory[0].rediscoveries).toBe(1);
    expect(rt.sim.codexHistory[0].until).toBeNull();
  });
});
