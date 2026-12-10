import { describe, expect, it } from 'vitest';
import {
  STRUCTURE, bodySheetView, canRaise, factsOfBody, glycogenCapacity, heapLabourKcal, proposeFromHistory, ruleSignature,
  stepBodies, waterCapacity, type Body, type FactSheet, type Technique,
} from '@ais/world';
import { LlmClient } from '@ais/llm';
import { Deliberator, type JournalEntry } from '../src/deliberate';
import { bodiesView, createRuntime, noteLost, noteProduced, prepareSave, stateDigest, type WorldRuntime } from '../src/sim';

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

  /**
   * The live view is what a map draws; the sheet is what one selection asks for
   * (session 142). A mind holds hundreds of records, so a per-second feed that
   * carried every mind's list was thousands of records and their JSON for a
   * panel open on one body at most. The count is a fact every screen reads; the
   * list travels only when somebody opens the sheet.
   */
  it('keeps the records off the live view and serves them on the sheet', async () => {
    const rt = runtime();
    const body = experienced(rt);
    const deliberator = new Deliberator({ ...GATE_OFF, client: client(() => ({ content: VALID })) });
    await deliberator.maybeInvent(rt);
    expect(body.techniques).toHaveLength(1);

    const live = bodiesView(rt).find((v) => v.id === body.id)!;
    expect(live.techniqueCount).toBe(1);
    // Not a lazy getter and not an empty list: the field is absent, so a feed
    // cannot grow back to thousands of records through a later spread.
    expect('techniques' in live).toBe(false);

    const sheet = bodySheetView(body, rt.row.tick);
    expect(sheet.techniqueCount).toBe(1);
    expect(sheet.techniques).toHaveLength(1);
    expect(sheet.techniques[0].id).toBe(body.techniques[0].rule.id);
    // The sheet is the same body seen twice: everything the live view says of
    // shape and need is identical, so opening it never re-describes a person.
    expect(sheet.id).toBe(live.id);
    expect(sheet.energy).toBe(live.energy);
    expect(sheet.bonds).toEqual(live.bonds);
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

describe('one idea, one copy: a mind never holds the same shape twice (session 143)', () => {
  /**
   * The signature is what makes two records versions of one thought, and the
   * transmission path has always refused to hand a mind a second copy of a shape
   * it holds (only the word still changes hands). The delivery of an invention
   * did not: a body that re-derived something it knew appended a duplicate, and
   * two copies are not twice the knowledge — they are one idea paid for twice,
   * with every copy firing on its own clock and two live windows of one modifier
   * multiplying each other.
   */
  it('a body that already holds an idea does not work it out a second time', () => {
    const rt = runtime();
    const body = experienced(rt);
    const facts = factsOfBody(rt.bodyWorld, body, 0);
    const first = ideaAt(body, facts, 0);
    expect(first).not.toBeNull();
    const signature = ruleSignature(first!.technique.rule);

    // It is in the mind's hand now, and settled: a trial of its own would stop
    // the proposer for a different, legitimate reason (`already-trying`), and
    // this test is about the shape, not about the trial bookkeeping.
    first!.technique.rule.adoption.state = 'adopted';
    body.techniques.push(first!.technique);
    let others = 0;
    for (let tick = first!.tick; tick < first!.tick + 20_000; tick += 30) {
      const technique = proposeFromHistory(body, facts, tick).technique;
      if (!technique) continue;
      expect(ruleSignature(technique.rule)).not.toBe(signature);
      others++;
    }
    // Silence would be a different defect, so the window says the mind did go on
    // thinking: the fall-through from a known shape is an exploration, not a stop.
    expect(others).toBeGreaterThan(0);
  });

  it('the door refuses a claim of a shape the mind already holds, and says why', async () => {
    const rt = runtime();
    const body = experienced(rt);
    const deliberator = new Deliberator({ ...GATE_OFF, client: client(() => ({ content: VALID })), inventMinutes: 30 });
    await deliberator.maybeInvent(rt);
    expect(body.techniques).toHaveLength(1);
    const signature = ruleSignature(body.techniques[0].rule);

    // The very same claim, asked again of the very same mind. The interpreter
    // still accepts the record — it is a valid one — and the mind does not take
    // it, because it is a copy of something it already has.
    let refused: JournalEntry | undefined;
    for (let i = 0; i < 40 && !refused; i++) {
      rt.row.tick += 30;
      const pending = deliberator.maybeInvent(rt);
      if (pending) await pending;
      refused = rt.sim.journal.find((e) => !e.accepted && e.reason === 'known-idea');
    }
    expect(refused).toBeDefined();
    expect(body.techniques).toHaveLength(1);
    expect(ruleSignature(body.techniques[0].rule)).toBe(signature);
    // The claim that was refused is still in the log: a replay reads it, and a
    // screen can say what the mind answered and why nothing was written.
    expect(refused!.technique).toBeNull();
    expect(refused!.answer).toBe(VALID);
  });

  it('after a band has lived, no mind holds one idea twice', async () => {
    const rt = runtime();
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
    for (const b of rt.sim.bodies) {
      const seen = b.techniques.map((t) => ruleSignature(t.rule));
      expect(new Set(seen).size).toBe(seen.length);
    }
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

describe('a body that pays for the wind works out matter to raise, with no model and no name', () => {
  it('invents a create rule out of its own history, and the world can raise it', async () => {
    const rt = runtime();
    const body = experienced(rt);
    // Cold is the failing need and nothing else is, and the air has taken enough
    // heat from this body to pay for the hours: the one problem it has is the
    // wind, and the answer to the wind that is not a word is a lee. The burden
    // is the measured one (`Body.windKcal`), at the rate the heap's own trial
    // would call a win — which is what the proposer reads since session 146.
    body.coreC = 35.6;
    body.windKcal = heapLabourKcal(body.massKg) / STRUCTURE.LEE_TRIAL_DAYS;
    body.waterL = waterCapacity(body);
    body.energyKcal = glycogenCapacity(body);
    body.fatigue = 0.1;
    body.injury = 0;
    const deliberator = new Deliberator({ ...GATE_OFF, client: null, inventMinutes: 30 });

    let made: Technique | undefined;
    for (let i = 0; i < 200 && !made; i++) {
      rt.row.tick += 30;
      const pending = deliberator.maybeInvent(rt);
      if (pending) await pending;
      made = body.techniques[0];
    }
    expect(made).toBeTruthy();
    // The effect is matter raised, bounded by what a pair of hands lifts in a
    // day: not a better way to forage, which is what a warm body would invent.
    expect(made!.rule.then).toEqual([
      { op: 'create', record: 'structure', matterKg: STRUCTURE.MATTER_MAX_KG, spanTiles: STRUCTURE.SPAN_MIN_TILES },
    ]);
    const when = made!.rule.when as { all: Array<{ fact: string; op: string }> };
    expect(when.all.map((leaf) => leaf.fact)).toEqual(expect.arrayContaining([
      'body.coreC', 'ground.shelter', 'air.windSpeed',
    ]));
    // No mind, no word: a record invented from measurement has no name yet.
    expect(made!.concept.label).toBe('');
    expect(made!.rule.origin.via).toBe('outcome');
    // It is state, journaled like any answer, and it is executable by the world.
    expect(canRaise(body.techniques)).toBe(true);
    const last = rt.sim.journal[rt.sim.journal.length - 1];
    expect(last.kind).toBe('concept');
    expect(last.accepted).toBe(true);
    expect(last.via).toBe('outcome');
    expect(last.model).toBeNull();
    expect(last.technique).not.toBeNull();
  });
});

describe('a mind may invent matter raised, and the interpreter is still the only meaning', () => {
  const CREATE = JSON.stringify({
    kind: 'lee',
    label: 'earth bank',
    when: { fact: 'body.coreC', op: 'gte', value: 36.2 },
    then: [{ op: 'create', record: 'structure', matterKg: 1_200, spanTiles: 1 }],
    cost: [],
    because: 'a heap of earth breaks the wind and keeps a body warm behind it',
  });

  it('accepts a claim that raises a mass of earth, and keeps the word the mind chose', async () => {
    const rt = runtime();
    const body = experienced(rt);
    const before = stateDigest(rt.row, rt.sim, 0);
    const deliberator = new Deliberator({ ...GATE_OFF, client: client(() => ({ content: CREATE })) });

    const pending = deliberator.maybeInvent(rt);
    expect(pending).not.toBeNull();
    await pending;

    expect(body.techniques).toHaveLength(1);
    const record = body.techniques[0];
    expect(record.rule.then).toEqual([{ op: 'create', record: 'structure', matterKg: 1_200, spanTiles: 1 }]);
    expect(record.rule.origin.via).toBe('model');
    // The mind named the thing it raised, and the name is data, carried by the
    // body that thought of it — the engine knows nothing called an earth bank.
    expect(record.concept.label).toBe('earth bank');
    expect(body.lexicon[0].word).toBe('earth bank');
    expect(canRaise(body.techniques)).toBe(true);
    expect(stateDigest(rt.row, rt.sim, 0)).not.toBe(before);
    const saved = JSON.parse(prepareSave(rt).sim_state) as { journal: JournalEntry[] };
    expect(saved.journal.at(-1)?.accepted).toBe(true);
    // The provenance of the *record* is the mind; the journal also carries how
    // the answer travelled (`network`), which a replay reads and never re-asks.
    expect(saved.journal.at(-1)?.model).toBe('fake-model');
    expect(saved.journal.at(-1)?.technique?.rule.origin.via).toBe('model');
  });
});

describe('the ticker’s own turn reaches the inventor, so a measured world can raise what it works out', () => {
  it('asks the body with a problem, and the turn delivers a create rule the world can execute', async () => {
    const rt = runtime();
    const body = experienced(rt);
    // The same state as the case above — a body that pays for the wind: the only
    // difference is the *path*.
    // This one goes through `Deliberator.turn`, the method `apps/server/src/app.ts`
    // calls after every tick, and the path `scripts/measure-demography.ts` asks
    // once per step since session 127. A harness that stepped the band but never
    // asked the world its questions measured a band with empty hands — and the
    // heaps units 3–4 built could never appear in its number.
    body.coreC = 35.6;
    body.windKcal = heapLabourKcal(body.massKg) / STRUCTURE.LEE_TRIAL_DAYS;
    body.waterL = waterCapacity(body);
    body.energyKcal = glycogenCapacity(body);
    body.fatigue = 0.001;
    body.injury = 0;
    const deliberator = new Deliberator({ ...GATE_OFF, client: null, inventMinutes: 30 });

    let made: Technique | undefined;
    for (let i = 0; i < 40 && !made; i++) {
      rt.row.tick += 30;
      // The caller never awaits a turn (the world never waits on the mind).
      deliberator.turn(rt, true);
      // Let the deterministic answers land before the next step, exactly as the
      // server's event loop lands them between two ticks.
      await new Promise<void>((resolve) => setImmediate(resolve));
      made = body.techniques[0];
    }
    expect(made).toBeTruthy();
    expect(canRaise([made!])).toBe(true);
    expect(rt.sim.journal.some((e) => e.kind === 'concept' && e.accepted && e.via === 'outcome')).toBe(true);
  }, 60_000);
});
