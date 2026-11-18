import { describe, expect, it } from 'vitest';
import { NAMING, interpretClaim, nameText, ruleSignature, type Technique } from '@ais/world';
import { LlmClient } from '@ais/llm';
import { Deliberator, type JournalEntry } from '../src/deliberate';
import { createRuntime, prepareSave, type SimEvent, type WorldRuntime } from '../src/sim';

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
 * Naming, asked outside the tick.
 *
 * What is proven here is the boundary and the fallback, never a model's taste:
 * the names of a band come from the answer of a mind when there is one and from
 * the reflex of the world when there is not; a name that names two people is
 * refused; a name is state (it is in the snapshot, and a body without one says so
 * instead of carrying a number); and an idea the band holds but has not named is
 * given a word by the people who hold it, which is what the Codex was missing.
 */

const SEED = 1234;

function runtime(tick = 0): WorldRuntime {
  return createRuntime({
    id: 'test', name: 'test', seed: SEED, owner_id: 'u', tick, speed: 1, paused: 0,
    sim_state: '{}', created_at: 0, updated_at: 0,
  });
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

/**
 * Name everybody in the band, one cadence at a time: a naming question describes
 * `NAMING.QUESTION_PEOPLE` people, and the rest are named by the next one. The
 * bound is the context of a request, never a limit on who can be named.
 */
async function nameEverybody(deliberator: Deliberator, rt: WorldRuntime): Promise<void> {
  for (let i = 0; i < 8 && rt.sim.bodies.some((b) => !b.name); i++) {
    const asked = deliberator.maybeName(rt);
    if (asked) await asked;
    rt.row.tick += NAMING.CADENCE_MINUTES;
  }
}

/** A record the band really holds, made through the interpreter like any other. */
function held(rt: WorldRuntime, bodyId: string): Technique {
  const verdict = interpretClaim({
    kind: 'gathering',
    label: '',
    when: { fact: 'body.energy', op: 'lt', value: 0.7 },
    then: [{ op: 'modifier', outcome: 'forage.kcal', factor: 1.4, minutes: 120 }],
    cost: [{ target: 'energyKcal', amount: 25 }],
  }, { id: `${bodyId}:1`, agent: bodyId, tick: 0, place: { x: 0, y: 0 }, via: 'outcome', known: [] });
  const technique = verdict.technique!;
  // The band has used it: a word is for a thing that is done, not for a guess.
  technique.rule.adoption.realisations = 8;
  return technique;
}

describe('the band names its people', () => {
  it('takes the names a mind gives, one per person, and journals them', async () => {
    const rt = runtime();
    const people = rt.sim.bodies;
    const answer = JSON.stringify({
      names: people.map((b, i) => ({ id: b.id, parts: [`Va${String.fromCharCode(97 + i)}r`, 'Ken'] })),
      because: 'two short sounds, the second shared',
    });
    const events: SimEvent[] = [];
    const deliberator = new Deliberator({ ...GATE_OFF, client: client(() => ({ content: answer })), emit: (e) => events.push(e) });

    await nameEverybody(deliberator, rt);

    expect(people.every((b) => b.name)).toBe(true);
    expect(people.map((b) => nameText(b.name))).toEqual(people.map((b, i) => `Va${String.fromCharCode(97 + i)}r Ken`));
    expect(people[0].name?.by.via).toBe('model');
    // The names are the world's state: they are in the snapshot, and the
    // chronicle says that a band was named.
    const saved = JSON.parse(prepareSave(rt).sim_state) as { bodies: Array<{ name: { parts: string[] } | null }>; journal: JournalEntry[] };
    expect(saved.bodies[0].name?.parts).toHaveLength(2);
    expect(saved.journal[0].kind).toBe('name');
    expect(events.some((e) => e.kind === 'name')).toBe(true);
  });

  it('refuses a name that names two people, and the reflex names the second', async () => {
    const rt = runtime();
    const people = rt.sim.bodies;
    const same = JSON.stringify({ names: people.map((b) => ({ id: b.id, parts: ['Aru'] })) });
    const deliberator = new Deliberator({ ...GATE_OFF, client: client(() => ({ content: same })) });

    await nameEverybody(deliberator, rt);

    const names = people.map((b) => nameText(b.name));
    expect(new Set(names).size).toBe(people.length);
    expect(names[0]).toBe('Aru');
    expect(people[1].name?.by.via).toBe('reflex');
    expect(deliberator.status(0).refusedNames).toBeGreaterThan(0);
  });

  it('names everybody from the reflex when no model answers, and a child shares a sound with its mother', async () => {
    const rt = runtime();
    // The mother is named before her child, as a band names its adults first:
    // a sound is inherited from a name that already exists.
    const child = rt.sim.bodies[rt.sim.bodies.length - 1];
    const mother = rt.sim.bodies.find((b) => b.sex === 'female' && b.id !== child.id)!;
    child.motherId = mother.id;
    const deliberator = new Deliberator({ ...GATE_OFF, client: null });

    await nameEverybody(deliberator, rt);

    expect(rt.sim.bodies.every((b) => b.name)).toBe(true);
    expect(rt.sim.bodies.every((b) => b.name?.by.via === 'reflex')).toBe(true);
    // Mother and child share a sound; nobody shares a whole name.
    expect(child.name!.parts[0]).toBe(mother.name!.parts[0]);
    expect(nameText(child.name)).not.toBe(nameText(mother.name));
  });
});

describe('the band names what it has worked out', () => {
  it('gives the idea of its holders a word, and the holders hear it', async () => {
    const rt = runtime();
    const holders = rt.sim.bodies.slice(0, 3);
    for (const body of holders) body.techniques.push(held(rt, body.id));
    const events: SimEvent[] = [];
    const deliberator = new Deliberator({ ...GATE_OFF,
      client: client(() => ({ content: JSON.stringify({ word: 'Karu', kind: 'Pek', because: 'the ground gives more' }) })),
      emit: (e) => events.push(e),
    });

    await deliberator.maybeNameConcept(rt);

    const speaker = holders.find((b) => b.lexicon.length)!;
    expect(speaker.lexicon).toHaveLength(1);
    expect(speaker.lexicon[0].word).toBe('Karu');
    expect(speaker.lexicon[0].signature).toBe(ruleSignature(holders[0].techniques[0].rule));
    expect(speaker.lexicon[0].origin.via).toBe('model');
    // The word is a group act: the other holders standing in earshot have it too.
    expect(holders.every((b) => b.lexicon.length > 0)).toBe(true);
    const named = events.find((e) => e.kind === 'word');
    expect(named?.data.word).toBe('Karu');
    expect(rt.sim.journal.at(-1)?.kind).toBe('name');
  });

  it('never asks for a word for something nobody has done', async () => {
    const rt = runtime();
    const body = rt.sim.bodies[0];
    const untried = held(rt, body.id);
    untried.rule.adoption.realisations = 0;
    body.techniques.push(untried);
    const deliberator = new Deliberator({ ...GATE_OFF, client: client(() => ({ content: '{}' })) });

    expect(deliberator.maybeNameConcept(rt)).toBeNull();
    expect(body.lexicon).toHaveLength(0);
  });

  it('falls back to a word of the world when no mind answers, marked as a reflex', async () => {
    const rt = runtime();
    const body = rt.sim.bodies[0];
    body.techniques.push(held(rt, body.id));
    const deliberator = new Deliberator({ ...GATE_OFF, client: null });

    await deliberator.maybeNameConcept(rt);

    expect(body.lexicon).toHaveLength(1);
    expect(body.lexicon[0].origin.via).toBe('outcome');
    expect(body.lexicon[0].word.length).toBeGreaterThan(1);
  });
});

/**
 * The room a naming answer is given.
 *
 * Measured on the deployed world: the chain was answering, the will was being
 * accepted, and yet *every* name in the band came back as a reflex — because a
 * naming answer is a batch and the engine's default budget was spent thinking
 * before a single name was written. What is proven here is the request, not a
 * model's taste: a naming question asks for more room than the default, and a
 * word for an idea asks for the same.
 */
describe('a naming question asks for room to answer', () => {
  /** A client that answers every call the same way and remembers what it was asked. */
  function asked(): { client: LlmClient; bodies: Array<Record<string, unknown>> } {
    const bodies: Array<Record<string, unknown>> = [];
    const fetchImpl = (async (_url: string, init: { body?: string }) => {
      bodies.push(JSON.parse(String(init.body)) as Record<string, unknown>);
      return new Response(JSON.stringify({ choices: [{ message: { content: '{}' } }] }), { status: 200 });
    }) as unknown as typeof fetch;
    const client = new LlmClient(
      {
        baseUrl: 'http://gateway.invalid/v1',
        apiKey: 'test-key',
        timeoutMs: 1_000,
        budgetPerMinute: 100,
        maxTokens: 200,
        chain: [[{ id: 'fake-model' }]],
        jsonMode: true,
      },
      { fetchImpl, random: () => 0.99, now: () => 1_000_000 },
    );
    return { client, bodies };
  }

  it('asks for the batch\'s room, not the default of the engine', async () => {
    const rt = runtime();
    const recorder = asked();
    const deliberator = new Deliberator({ ...GATE_OFF, client: recorder.client });

    await deliberator.maybeName(rt);

    expect(recorder.bodies.length).toBeGreaterThan(0);
    for (const body of recorder.bodies) {
      expect(body.max_tokens).toBe(NAMING.ANSWER_TOKENS);
      expect(Number(body.max_tokens)).toBeGreaterThan(200);
    }
  });

  it('asks for the same room for the word of an idea', async () => {
    const rt = runtime();
    const body = rt.sim.bodies[0];
    body.techniques.push(held(rt, body.id));
    const recorder = asked();
    const deliberator = new Deliberator({ ...GATE_OFF, client: recorder.client });

    await deliberator.maybeNameConcept(rt);

    expect(recorder.bodies.length).toBeGreaterThan(0);
    expect(recorder.bodies[0].max_tokens).toBe(NAMING.ANSWER_TOKENS);
  });
});
