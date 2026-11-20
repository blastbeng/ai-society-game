import { describe, expect, it } from 'vitest';
import { LlmClient } from '@ais/llm';
import {
  TALK, WORLD, fatCapacity, glycogenCapacity, normalizeBond, waterCapacity, type Body,
} from '@ais/world';
import { Deliberator } from '../src/deliberate';
import { createRuntime, stepRuntime, type SimEvent, type WorldRuntime } from '../src/sim';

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
 * Two inhabitants talking, outside the tick.
 *
 * What is proven here is the boundary and the record, never a model's quality:
 *
 * - **the encounter is state and it is opened before any word exists.** The two
 *   bodies stop and face each other the moment the world decides they talk, so a
 *   replay opens exactly the same conversation at exactly the same minute, and a
 *   chain that never answers leaves a conversation that still happened.
 * - **the words are history.** They land in the journal (replay), in the
 *   chronicle (the world's own account) and on the screens (an interface
 *   concern), and the simulation never reads one back.
 * - **the gateway changes nothing.** With no client the two still stand, still
 *   speak in the body layer's own vocabulary of silence, and still move the bond
 *   by the minutes — because the bond was never moved by words.
 */

const SEED = 4321;

function runtime(tick = 0): WorldRuntime {
  return createRuntime({
    id: 'test', name: 'test', seed: SEED, owner_id: 'u', tick, speed: 1, paused: 0,
    sim_state: '{}', created_at: 0, updated_at: 0,
  });
}

/** A gateway that answers with whatever the test says, without a socket. */
function client(content: string | (() => never), seen?: Array<Record<string, string>>): LlmClient {
  const fetchImpl = (async (_url: string, init?: RequestInit) => {
    // Only the questions, not the catalogue: a fact may be reused, an act may not.
    if (seen && String(_url).endsWith('/chat/completions')) {
      seen.push(Object.fromEntries(new Headers(init?.headers).entries()));
    }
    if (typeof content === 'function') content();
    return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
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
 * Two adults standing together, comfortable, and nobody else able to talk.
 *
 * The rest of the band is left thirsty on purpose: `talkCandidate` walks the band
 * in its own order, and a test that cannot say *which* two people speak cannot
 * say anything about what they said.
 */
function twoTogether(rt: WorldRuntime, tick = 0): [Body, Body] {
  const [a, b] = rt.sim.bodies;
  for (const body of rt.sim.bodies) {
    body.waterL = 0;
    body.action = 'idle';
    body.talk = null;
    body.talkAt = -1e6;
    body.cause = null;
    body.carriedBy = null;
    body.bornAt = tick - 30 * WORLD.MINUTES_PER_YEAR;
  }
  b.x = a.x + 0.6;
  b.y = a.y;
  b.level = a.level;
  for (const body of [a, b]) {
    body.waterL = waterCapacity(body);
    body.energyKcal = glycogenCapacity(body);
    body.fatKcal = fatCapacity(body);
    body.fatigue = 0;
    body.injury = 0;
    body.distress = 0;
    body.fear = 0;
  }
  return [a, b];
}

describe('the encounter is opened before a word exists', () => {
  it('stops and turns two bodies as state, then journals and chronicles the words', async () => {
    const rt = runtime();
    const [a, b] = twoTogether(rt);
    const events: SimEvent[] = [];
    const messages: Array<Record<string, unknown>> = [];
    const deliberator = new Deliberator({ ...GATE_OFF,
      client: client(JSON.stringify({
        lines: [
          { who: 'a', text: 'Hai ancora un po’ d’acqua?' },
          { who: 'b', text: 'Poca. Andiamo al fiume insieme.' },
        ],
      })),
      emit: (event) => events.push(event),
      broadcast: (message) => messages.push(message),
      talkLang: 'it',
    });

    const done = deliberator.maybeTalk(rt);
    expect(done).toBeInstanceOf(Promise);
    // The hold is already true of the world, before the answer: two bodies are
    // standing and facing each other, and the record is in the state.
    expect(a.talk).toMatchObject({ with: b.id });
    expect(b.talk).toMatchObject({ with: a.id });
    expect(a.action).toBe('idle');
    expect(rt.sim.talks).toHaveLength(1);
    expect(rt.sim.talks[0].via).toBe('pending');
    expect(rt.sim.talks[0].lines).toEqual([]);

    await done;

    // The words are in the live record, in the journal and in the chronicle.
    expect(rt.sim.talks[0].via).toBe('network');
    expect(rt.sim.talks[0].lines).toHaveLength(2);
    expect(rt.sim.journal).toHaveLength(1);
    const entry = rt.sim.journal[0];
    expect(entry.kind).toBe('talk');
    expect(entry.accepted).toBe(true);
    expect(entry.via).toBe('network');
    expect(entry.members).toEqual([a.id, b.id]);
    // The journal keeps the whole answer, because replay reads it instead of a
    // network; and it keeps the lines as they were delivered.
    expect(entry.answer).toContain('fiume');
    expect(entry.spoken?.map((line) => line.who)).toEqual(['a', 'b']);

    expect(events).toHaveLength(1);
    expect(events[0].kind).toBe('talk');
    expect(events[0].data).toMatchObject({ state: 'spoke', bodyId: a.id, withId: b.id, via: 'network' });
    expect(events[0].data.spoken).toHaveLength(2);
    // A first exchange weighs more than the hundredth: it is how a stranger
    // stops being one.
    expect(events[0].severity).toBe(TALK.SEVERITY_FIRST);

    // And the screens are told where it happened, so the words can be drawn over
    // the two heads instead of in a panel.
    const talk = messages.find((m) => m.type === 'talk');
    expect(talk).toBeTruthy();
    expect((talk!.talk as { lines: unknown[] }).lines).toHaveLength(2);
    expect(Number((talk!.talk as { x: number }).x)).toBeCloseTo((a.x + b.x) / 2, 6);

    const status = deliberator.status(rt.sim.journal.length);
    expect(status.talked).toBe(1);
    expect(status.lastTalkTick).toBe(0);
    expect(status.talkMinutes).toBe(TALK.CADENCE_MINUTES);
  });
});

describe('the world is the same with the gateway off', () => {
  it('holds the conversation and reports the silence in the body layer’s own words', async () => {
    const rt = runtime();
    const [a, b] = twoTogether(rt);
    const events: SimEvent[] = [];
    const deliberator = new Deliberator({ ...GATE_OFF, emit: (event) => events.push(event), talkLang: 'en' });

    await deliberator.maybeTalk(rt);

    expect(a.talk).not.toBeNull();
    expect(rt.sim.talks).toHaveLength(1);
    // No mind, but not a refusal: the two stood together and the world says what
    // it sees of them. The lines are descriptions, and the chronicle must not
    // quote them as if somebody had said them out loud.
    expect(rt.sim.talks[0].via).toBe('fallback');
    expect(rt.sim.talks[0].lines.length).toBeGreaterThan(0);
    expect(rt.sim.talks[0].lines.every((line) => line.text.length > 0)).toBe(true);
    // The journal is the answer of a mind: with no mind there is nothing to
    // replay, so the state carries no entry and a world with the gateway off stays
    // identical to what it was before the feature existed.
    expect(rt.sim.journal).toHaveLength(0);
    expect(events[0].data.via).toBe('fallback');
    // The encounter itself is state either way, and the chronicle tells it.
    expect(events[0].severity).toBe(TALK.SEVERITY_FIRST);
  });

  it('refuses a model answer that leaves the world, and still keeps the exchange', async () => {
    const rt = runtime();
    const [a, b] = twoTogether(rt);
    const deliberator = new Deliberator({ ...GATE_OFF,
      client: client(JSON.stringify({ lines: [{ who: 'a', text: 'This is a game about a model.' }] })),
    });
    await deliberator.maybeTalk(rt);
    expect(a.talk).not.toBeNull();
    expect(rt.sim.talks[0].via).toBe('fallback');
    // Nothing that left the world is journaled or drawn: the bodies' own silence
    // is what the exchange becomes, and the state keeps no trace of the refusal.
    expect(rt.sim.journal).toHaveLength(0);
    expect(rt.sim.talks[0].lines.every((line) => !line.text.includes('game'))).toBe(true);
  });
});

describe('the cadence and the guard', () => {
  it('asks once per cadence, and never twice while an answer is in flight', async () => {
    const rt = runtime();
    twoTogether(rt);
    const deliberator = new Deliberator({ ...GATE_OFF, talkMinutes: 60 });
    const first = deliberator.maybeTalk(rt);
    expect(first).not.toBeNull();
    expect(deliberator.maybeTalk(rt)).toBeNull();
    await first;
    // Inside the cadence, and with the two still talking, there is nothing to ask.
    rt.row.tick += 30;
    expect(deliberator.maybeTalk(rt)).toBeNull();
  });

  it('asks the council with the cache refused, because a meeting is not a lookup', async () => {
    const rt = runtime();
    const [a] = twoTogether(rt);
    const seen: Array<Record<string, string>> = [];
    const answer = JSON.stringify({ lines: [{ who: 'A', text: 'Il vento si e alzato.' }] });
    const deliberator = new Deliberator({
      ...GATE_OFF, client: client(answer, seen), talkMinutes: 60, talkLang: 'it',
    });
    await deliberator.maybeTalk(rt);
    expect(seen.length).toBeGreaterThan(0);
    // `no-cache` (do not read an answer for this question) and `no-store` (do
    // not keep one): the gateway's cache matches semantically, so a conversation
    // allowed to read it would answer every similar meeting with one sentence.
    for (const headers of seen) expect(headers['cache-control']).toBe('no-cache, no-store');
    expect(a.talk).not.toBeNull();
  });

  it('asks nothing at all when nobody can talk', () => {
    const rt = runtime();
    for (const body of rt.sim.bodies) body.waterL = 0;
    const deliberator = new Deliberator({ ...GATE_OFF,});
    expect(deliberator.maybeTalk(rt)).toBeNull();
    expect(rt.sim.talks).toEqual([]);
  });
});

describe('what counts as having spoken before', () => {
  it('tells the first conversation between two people who had only ever shared a night', async () => {
    const rt = runtime();
    const [a, b] = twoTogether(rt);
    // A bond they already have: a night huddled together, a way one pushed past
    // the other. `lastAt` moves for all of those, and none of them is speech.
    a.bonds[b.id] = normalizeBond(b.id, { lastAt: 5, trust: 0.25, contacts: 2 }, 5);
    b.bonds[a.id] = normalizeBond(a.id, { lastAt: 5, trust: 0.25, contacts: 2 }, 5);
    const events: SimEvent[] = [];
    const deliberator = new Deliberator({ ...GATE_OFF, emit: (event) => events.push(event) });

    await deliberator.maybeTalk(rt);

    // Their first words are news even though the bond is not new: reading the
    // bond's `lastAt` instead of `spokeAt` would have swallowed this line for
    // most of a band, since nearly everybody has shared a night with somebody.
    expect(events).toHaveLength(1);
    expect(events[0].data.first).toBe(true);
  });
});

describe('the bond moves by the minutes, never by the words', () => {
  it('moves the bond and frees the two when the hold runs out', async () => {
    const rt = runtime();
    const [a, b] = twoTogether(rt);
    const deliberator = new Deliberator({ ...GATE_OFF,});
    await deliberator.maybeTalk(rt);
    expect(a.bonds[b.id]).toBeUndefined();
    const talk = rt.sim.talks[0];
    // The hold is ten simulated minutes. The world steps past them.
    rt.row.tick = talk.until + 1;
    rt.row.paused = 0;
    stepRuntime(rt);
    expect(rt.sim.talks).toHaveLength(0);
    expect(a.talk).toBeNull();
    expect(b.talk).toBeNull();
    // It is company that moved the bond: trust and affection up, and the two
    // remember that they spoke, not merely that they were near.
    expect(a.bonds[b.id].trust).toBeGreaterThan(0);
    expect(a.bonds[b.id].affection).toBeGreaterThan(0);
    expect(a.bonds[b.id].spokeAt).toBeDefined();
  });

  it('moves the bond again the second time, and does not tell the chronicle twice', async () => {
    const rt = runtime();
    const [a, b] = twoTogether(rt);
    const events: SimEvent[] = [];
    const deliberator = new Deliberator({ ...GATE_OFF, emit: (event) => events.push(event) });

    await deliberator.maybeTalk(rt);
    expect(events).toHaveLength(1);
    const talk = rt.sim.talks[0];
    rt.row.tick = talk.until + 1;
    stepRuntime(rt);
    const trust = a.bonds[b.id].trust;
    const spokeAt = a.bonds[b.id].spokeAt;

    // A band does this every day: the two are rested, the clock has passed the
    // cooldown, and they meet again. Nothing about the encounter is unusual.
    for (const body of [a, b]) {
      body.waterL = waterCapacity(body);
      body.energyKcal = glycogenCapacity(body);
      body.fatKcal = fatCapacity(body);
      body.fatigue = 0;
      body.talkAt = -1e6;
    }
    rt.row.tick += TALK.COOLDOWN_MINUTES + 1;
    const again = deliberator.maybeTalk(rt);
    expect(rt.sim.talks).toHaveLength(1);
    const second = rt.sim.talks[0];
    // A new conversation, not the old one kept open.
    expect(second.startedAt).toBeGreaterThan(talk.startedAt);
    await again;
    // The bond is moved when the hold ends, as it is for every conversation.
    rt.row.tick = second.until + 1;
    stepRuntime(rt);
    expect(rt.sim.talks).toHaveLength(0);

    // The second conversation happened and moved the bond by its minutes ...
    expect(a.bonds[b.id].trust).toBeGreaterThan(trust);
    expect(a.bonds[b.id].spokeAt).toBeGreaterThan(spokeAt!);
    // ... and it is not news: the chronicle already has the first exchange, and a
    // line per conversation would grow with time instead of with the people who
    // met. The screens still get the words, because somebody may be watching.
    expect(events).toHaveLength(1);
    expect(events[0].data.first).toBe(true);
  });
});
