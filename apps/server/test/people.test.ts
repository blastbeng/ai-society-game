import { describe, expect, it } from 'vitest';
import {
  BODY, CAMP, WORLD, ageYearsAt, currentCamp, nextPlace, noteStrain, openCamps, openPeoples,
  peopleOfCamp, peopleSignature, splitPeople, joinPeople, peopleWord, type Body,
} from '@ais/world';
import { LlmClient } from '@ais/llm';
import { Deliberator } from '../src/deliberate';
import {
  createRuntime, prepareSave, simMinutesPerTick, stateDigest, stepRuntime,
  type SimEvent, type WorldRow,
} from '../src/sim';

/**
 * The people: a group of living bodies that outlives the place it holds (S6).
 *
 * The rules of the people live in `packages/world/test/people.test.ts`; what is
 * proved here is the wiring the world cannot prove alone: that a band is born
 * in one people, that a place splitting on hunger founds a second people for
 * the goers (and leaves the stayers in the old one), that the people survives
 * the save and the digest, that it closes when nobody living stands in it, and
 * that its name is a word of the band like any other.
 */

const GATE_OFF = { minRealMs: 0 } as const;

function row(seed: number): WorldRow {
  return {
    id: 'people', name: 'people', seed, owner_id: 'u', tick: 0, speed: 1, paused: 0,
    sim_state: '{}', created_at: 0, updated_at: 0,
  };
}

/**
 * Step the runtime over one simulated day at the band's own resolution: one
 * simulated minute a step, landed on whole minutes, so a walk is walked in
 * slices the pace of the legs and the scenario does not depend on where
 * `SIM_MINUTES_PER_REAL_SECOND` puts the fractional tick advance.
 */
function stepDay(rt: ReturnType<typeof createRuntime>, day: number, each?: () => void): SimEvent[] {
  const events: SimEvent[] = [];
  const advance = simMinutesPerTick();
  for (let minute = 0; minute < WORLD.MINUTES_PER_DAY; minute += 1) {
    // A scenario may hold a condition in force before the world takes its step
    // (the famine of `starveHalf`, which has to outlast the walk).
    each?.();
    const target = day * WORLD.MINUTES_PER_DAY + minute;
    rt.row.tick = Math.max(rt.row.tick, target - advance);
    events.push(...stepRuntime(rt));
  }
  return events;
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
 * Force a hunger strain exactly as the camp test does: a share of the grown
 * holders empty, the rest fed, the ground still fresh.
 */
function starveHalf(rt: ReturnType<typeof createRuntime>): { camp: ReturnType<typeof currentCamp>; holders: number; starved: Body[] } {
  const camp = currentCamp(rt.sim.camps, rt.sim.bodies)!;
  const tick = rt.sim.lastBodyTick;
  const holders = rt.sim.bodies.filter((b) => b.campId === camp.id && !b.cause);
  const adults = holders.filter((b) => ageYearsAt(b, tick) >= BODY.ADULT_AGE_YEARS);
  const hungry = Math.min(
    adults.length - 2,
    Math.max(CAMP.SPLIT_MIN_HOLDERS, Math.ceil(holders.length * CAMP.HUNGRY_SHARE)),
  );
  for (const body of holders) {
    body.storeKcal = 0;
    body.handKcal = 0;
    body.handFor = null;
    body.shareOf = null;
    body.action = 'idle';
    body.engaged = false;
    body.actionUntil = tick;
  }
  for (let i = 0; i < adults.length; i += 1) adults[i]!.energyKcal = i < hungry ? 0 : 2_000;
  camp.strainedSince = tick - CAMP.PATIENCE_MINUTES - 1;
  camp.sentAt = null;
  camp.regardedAt = -10_000;
  return { camp, holders: holders.length, starved: adults.slice(0, hungry) };
}

/**
 * The famine, held in force until the errand is carried out. The same reason as
 * in `camp.test.ts`: under the ten-minute day the walk to the chosen ground
 * lasts hours, and a body emptied for a minute forages and eats on the way, so
 * the place reads a whole camp and sends nobody (measured on 2cca731, session
 * 174). The starved are emptied again before every minute of the world while
 * they still stand on the strained ground.
 */
function holdFamine(rt: ReturnType<typeof createRuntime>, camp: NonNullable<ReturnType<typeof currentCamp>>, starved: Body[]): void {
  for (const body of starved) {
    if (body.cause || body.campId !== camp.id) continue;
    body.energyKcal = 0;
    body.storeKcal = 0;
    body.handKcal = 0;
    body.handFor = null;
    body.shareOf = null;
    body.action = 'idle';
    body.engaged = false;
    body.actionUntil = rt.sim.lastBodyTick;
  }
}

describe('a world nobody has touched is born in one people', () => {
  it('opens the band\'s people and every living body stands in it', () => {
    const rt = createRuntime(row(1234));
    expect(rt.sim.peoples).toHaveLength(1);
    const people = rt.sim.peoples[0]!;
    expect(people.origin).toBe('born');
    expect(people.cause).toBe('born');
    expect(people.until).toBeNull();
    expect(people.fromId).toBeNull();
    expect(people.by).toBeNull();
    expect(people.fromCampId).toBeNull();
    expect(people.toCampId).toBeNull();
    expect(people.since).toBeLessThanOrEqual(rt.sim.lastBodyTick);
    for (const body of rt.sim.bodies) {
      if (body.cause) continue;
      expect(body.peopleId).toBe(people.id);
    }
    expect(openPeoples(rt.sim.peoples)).toEqual([people]);
  });

  it('comes back from its own snapshot with the same people, the same bodies and the same digest', () => {
    const rt = createRuntime(row(1234));
    stepDay(rt, 0);
    const digest = stateDigest(rt.row, rt.sim, 0);
    const restored = createRuntime(prepareSave(rt));
    expect(restored.sim.peoples).toEqual(rt.sim.peoples);
    for (const body of restored.sim.bodies) {
      const before = rt.sim.bodies.find((b) => b.id === body.id)!;
      expect(body.peopleId).toBe(before.peopleId);
    }
    expect(stateDigest(restored.row, restored.sim, 0)).toBe(digest);
  });
});

describe('a place that splits on hunger founds a second people for those who go', () => {
  it('leaves the stayers in the old people and puts the goers in a new one, with its cause on the record', () => {
    const rt = createRuntime(row(1234));
    stepDay(rt, 0);
    const band = rt.sim.peoples[0]!;
    const { camp, starved } = starveHalf(rt);
    const setup = {
      strain: noteStrain(rt.bodyWorld, camp!, rt.sim.bodies, rt.sim.lastBodyTick),
      next: nextPlace(rt.bodyWorld, camp!),
    };
    expect(setup.strain.failing, JSON.stringify(setup)).toBe(true);
    expect(setup.next).not.toBeNull();

    let taken: SimEvent | undefined;
    let splitPeopleEvent: SimEvent | undefined;
    const events: SimEvent[] = [];
    for (let day = 1; day <= 8 && !taken; day += 1) {
      for (const event of stepDay(rt, day, () => holdFamine(rt, camp!, starved))) {
        events.push(event);
        if (event.kind === 'camp' && (event.data as { phase?: string }).phase === 'taken') taken = event;
      }
    }
    expect(taken, 'a hunger strain must found a ground').toBeDefined();
    const data = taken!.data as { split?: boolean; because?: string; by?: string; fromId?: string; moved?: number; stayed?: number };
    expect(data.split, JSON.stringify({
      data,
      setup,
      tick: rt.sim.lastBodyTick,
      camps: rt.sim.camps.filter((c) => c.until === null).map((c) => ({ id: c.id, x: c.x, y: c.y })),
      holders: rt.sim.bodies.filter((b) => !b.cause && b.campId === camp!.id).length,
    })).toBe(true);
    expect(data.because).toBe('hunger');

    splitPeopleEvent = events.find((e) => e.kind === 'people' && (e.data as { phase?: string }).phase === 'split');
    expect(splitPeopleEvent, 'the parting must be on the chronicle').toBeDefined();
    const pd = splitPeopleEvent!.data as Record<string, unknown>;
    expect(pd.cause).toBe('hunger');
    expect(pd.by).toBe(data.by);
    expect(pd.fromPeople).toBe(band.id);
    expect(pd.movers).toBe(data.moved);
    expect(pd.stayed).toBe(data.stayed);

    // Two peoples in the state: the old one (still holding the old ground) and
    // the one founded by the parting, with its origin and cause recorded.
    expect(rt.sim.peoples).toHaveLength(2);
    const splinter = rt.sim.peoples.find((p) => p.id !== band.id)!;
    expect(splinter.origin).toBe('split');
    expect(splinter.cause).toBe('hunger');
    expect(splinter.by).toBe(data.by);
    expect(splinter.fromId).toBe(band.id);
    expect(splinter.fromCampId).toBe(data.fromId);
    expect(pd.people).toBe(splinter.id);
    expect(band.until).toBeNull();
    expect(splinter.until).toBeNull();

    const from = rt.sim.camps.find((c) => c.id === data.fromId)!;
    const into = openCamps(rt.sim.camps).find((c) => c.id !== from.id)!;
    expect(splinter.toCampId).toBe(into.id);
    const movers = rt.sim.bodies.filter((b) => !b.cause && b.campId === into.id);
    const stayers = rt.sim.bodies.filter((b) => !b.cause && b.campId === from.id);
    expect(movers.length).toBeGreaterThan(0);
    expect(stayers.length).toBeGreaterThan(0);
    for (const body of movers) expect(body.peopleId).toBe(splinter.id);
    for (const body of stayers) expect(body.peopleId).toBe(band.id);
    expect(pd.to).toEqual({ x: into.x, y: into.y });
    expect(pd.from).toEqual({ x: from.x, y: from.y });
    expect(peopleOfCamp(rt.sim.peoples, rt.sim.bodies, into.id)?.id).toBe(splinter.id);
    expect(peopleOfCamp(rt.sim.peoples, rt.sim.bodies, from.id)?.id).toBe(band.id);

    // The reload keeps both peoples and every body's own people, with the digest.
    const restored = createRuntime(prepareSave(rt));
    expect(restored.sim.peoples).toEqual(rt.sim.peoples);
    for (const body of restored.sim.bodies) {
      const before = rt.sim.bodies.find((b) => b.id === body.id)!;
      expect(body.peopleId).toBe(before.peopleId);
    }
    expect(stateDigest(restored.row, restored.sim, 0)).toBe(stateDigest(rt.row, rt.sim, 0));
  });
});

describe('a people ends when nobody living stands in it any more', () => {
  it('closes the people and says so on the chronicle', () => {
    const rt = createRuntime(row(1234));
    const people = rt.sim.peoples[0]!;
    const tick = rt.sim.lastBodyTick;
    // Every living body is gone: the ground is empty and no one holds the people.
    for (const body of rt.sim.bodies) {
      if (!body.cause) body.cause = 'age';
    }
    const events: SimEvent[] = [];
    for (let minute = 4; minute <= 32; minute += 4) {
      rt.row.tick = tick + minute;
      events.push(...stepRuntime(rt));
    }
    const ended = events.find((e) => e.kind === 'people' && (e.data as { phase?: string }).phase === 'ended');
    expect(ended, 'the people nobody stands in must close on the chronicle').toBeDefined();
    const d = ended!.data as Record<string, unknown>;
    expect(d.people).toBe(people.id);
    expect(d.origin).toBe('born');
    expect(d.fromId).toBeNull();
    expect(typeof d.lastedMinutes).toBe('number');
    expect(people.until).not.toBeNull();
    expect(openPeoples(rt.sim.peoples)).toEqual([]);
    // The closure is state: the reload keeps it and the digest agrees.
    const restored = createRuntime(prepareSave(rt));
    expect(restored.sim.peoples).toEqual(rt.sim.peoples);
    expect(stateDigest(restored.row, restored.sim, 0)).toBe(stateDigest(rt.row, rt.sim, 0));
  });
});

describe('the band names the peoples it stands in', () => {
  it('gives a people a word a mind invents, and the holders hear it', async () => {
    const rt = createRuntime(row(1234));
    const people = rt.sim.peoples[0]!;
    const signature = peopleSignature(people.id);
    const events: SimEvent[] = [];
    const deliberator = new Deliberator({
      ...GATE_OFF,
      client: client(() => ({ content: JSON.stringify({ word: 'Karu', kind: 'Pek', because: 'the band on the river' }) })),
      emit: (e) => events.push(e),
    });

    await deliberator.maybeNamePeople(rt);

    const lexeme = rt.sim.bodies.flatMap((b) => b.lexicon)
      .find((l) => l.signature === signature && l.origin.via === 'model');
    expect(lexeme).toBeDefined();
    expect(lexeme!.word).toBe('Karu');
    const holding = rt.sim.bodies.filter((b) => b.lexicon.some((l) => l.signature === signature));
    expect(holding.length).toBeGreaterThan(0);
    const named = events.find((e) => e.kind === 'word' && e.data.scope === 'people');
    expect(named?.data.word).toBe('Karu');
    expect(named?.data.people).toBe(people.id);
    expect(named?.data.signature).toBe(signature);
    expect(named?.data.holders).toBeGreaterThan(0);
    const journal = rt.sim.journal.at(-1)!;
    expect(journal.kind).toBe('name');
    expect(journal.via).toBe('network');
    expect(journal.accepted).toBe(true);
    expect(journal.input.scope).toBe('people');
    expect(journal.input.people).toBe(people.id);
    expect(deliberator.status(0).namedPeoples).toBe(1);
    // The word is state: it survives the snapshot.
    const restored = createRuntime(prepareSave(rt));
    expect(peopleWord(restored.sim.bodies, people.id)?.word).toBe('Karu');
  });

  it('falls back to a word of the world when no mind answers, marked as a reflex', async () => {
    const rt = createRuntime(row(1234));
    const people = rt.sim.peoples[0]!;
    const signature = peopleSignature(people.id);
    const deliberator = new Deliberator({ ...GATE_OFF, client: null });

    await deliberator.maybeNamePeople(rt);

    const lexeme = rt.sim.bodies.flatMap((b) => b.lexicon)
      .find((l) => l.signature === signature && l.origin.via === 'outcome');
    expect(lexeme).toBeDefined();
    expect(lexeme!.word.length).toBeGreaterThan(1);
    const journal = rt.sim.journal.at(-1)!;
    expect(journal.via).toBe('outcome');
    expect(journal.accepted).toBe(false);
    expect(deliberator.status(0).refusedPeoples).toBeGreaterThan(0);
  });

  it('names each people with a word of its own, and never a people nobody living stands in', async () => {
    const rt = createRuntime(row(1234));
    const tick = rt.sim.lastBodyTick;
    const band = rt.sim.peoples[0]!;
    const leader = rt.sim.bodies.find((b) => !b.cause)!;
    const splinter = splitPeople(band, leader.id, null, null, 'hunger', tick + 10);
    rt.sim.peoples.push(splinter);
    joinPeople([leader], splinter);
    // The band already has a word of its own; only the people that parted is
    // still unnamed, so the next naming is for it and not for the band.
    const bandSignature = peopleSignature(band.id);
    const splinterSignature = peopleSignature(splinter.id);
    for (const body of rt.sim.bodies) {
      if (body.id === leader.id) continue;
      body.lexicon.push({
        id: `${body.id}:seed`, signature: bandSignature, word: 'Tara', kind: 'Pek',
        origin: { agent: body.id, tick: 0, place: { x: body.x, y: body.y }, via: 'model' },
        since: 0, until: null,
      });
    }
    const deliberator = new Deliberator({ ...GATE_OFF, client: null, peopleMinutes: 0 });

    await deliberator.maybeNamePeople(rt);

    const bandWord = peopleWord(rt.sim.bodies, band.id);
    const splinterWord = peopleWord(rt.sim.bodies, splinter.id);
    expect(bandWord?.word).toBe('Tara');
    expect(splinterWord).not.toBeNull();
    expect(splinterWord!.word).not.toBe('Tara');
    expect(rt.sim.bodies.some((b) => b.lexicon.some((l) => l.signature === splinterSignature))).toBe(true);
    expect(deliberator.status(0).namedPeoples).toBe(1);

    // A people that has closed is not asked about any more: only open peoples
    // with a living holder still in them are groups to be named.
    band.until = tick + 20;
    splinter.until = tick + 20;
    const fresh = new Deliberator({ ...GATE_OFF, client: null, peopleMinutes: 0 });
    expect(fresh.maybeNamePeople(rt)).toBeNull();
  });

  it('does not open the naming gate for a people nobody living stands in', () => {
    const rt = createRuntime(row(1234));
    const tick = rt.sim.lastBodyTick;
    const band = rt.sim.peoples[0]!;
    band.until = tick + 5;
    const empty = splitPeople(band, null, null, null, 'hunger', tick + 6);
    rt.sim.peoples.push(empty);
    const deliberator = new Deliberator({ ...GATE_OFF, client: null, peopleMinutes: 0 });

    expect(deliberator.maybeNamePeople(rt)).toBeNull();
    expect(rt.sim.bodies.every((b) => b.lexicon.length === 0)).toBe(true);
  });
});
