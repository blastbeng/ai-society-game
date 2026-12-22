import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  NORM, interpretClaim, nameIdea, ruleSignature, splitPeople,
  type Body, type Practice, type Structure, type Technique,
} from '@ais/world';
import { createRuntime, type WorldRuntime } from '../src/sim';
import { createServer, type ServerContext } from '../src/app';
import { PEOPLES_FORMAT, buildPeoplesDocument, type PeoplesDocument } from '../src/peoples';

/**
 * The peoples and what they hold (S7, issue #13): a reader over the state the
 * world keeps — the words its living holders say, the ideas they hold, the
 * practices they keep, the grounds they hold and what they raised — and a
 * pair-by-pair comparison of what differs.
 *
 * What is proven here: the document counts only living holders, dead bodies
 * and empty peoples are not a people, two peoples are distinguishable only when
 * both their lexicon and what they do differ, a same vocabulary or a same doing
 * is not called a difference, the same state always folds to the same document,
 * the state is untouched, and `/api/world/peoples` serves it behind the world's
 * session gate with provenance and a download name.
 */

function runtime(seed = 1234, tick = 0): WorldRuntime {
  return createRuntime({
    id: 'test', name: 'test', seed, owner_id: 'u', tick, speed: 1, paused: 0,
    sim_state: '{}', created_at: 0, updated_at: 0,
  });
}

function technique(agent: string, minutes = 240, label = 'two hands'): Technique {
  const verdict = interpretClaim(
    {
      kind: 'gathering',
      label,
      when: { fact: 'body.distress', op: 'gte', value: 0.5 },
      then: [{ op: 'modifier', outcome: 'forage.kcal', factor: 1.35, minutes }],
      cost: [{ target: 'energyKcal', amount: 40 }],
    },
    { id: `${agent}:0`, agent, tick: 0, place: { x: 10, y: 10 }, via: 'outcome', known: [] },
  );
  if (!verdict.technique) throw new Error(`fixture: ${verdict.reason}`);
  return verdict.technique;
}

function say(body: Body, signature: string, word: string): void {
  const named = nameIdea(body, {
    id: `${body.id}:${signature}:${word}`,
    signature,
    word,
    kind: 'gathering',
    origin: { agent: body.id, tick: 10, place: { x: 0, y: 0 }, via: 'outcome' },
    tick: 10,
  });
  if (!named) throw new Error('fixture: the word was refused');
}

function practice(need: Practice['need'], action: Practice['action']): Practice {
  return { need, action, times: NORM.REPEATS, since: 10, lastAt: 20, x: 0, y: 0 };
}

function raised(builderId: string, kindId: string, id: string): Structure {
  return {
    id, kindId, ruleId: 'r1', builderId, x: 1, y: 1, spanTiles: 1, heightM: 1, matterKg: 1000,
    densityKgM3: 1600, taken: [], material: 'soil', since: 50, savedKcal: 0,
  };
}

describe('the peoples reader folds what the living holders of each group hold', () => {
  it('counts only living holders, and reads words, ideas, practices, places and what was raised', () => {
    const rt = runtime();
    const bodies = rt.sim.bodies;
    const band = rt.sim.peoples[0]!;
    const goers = bodies.slice(12);
    const parted = splitPeople(band, goers[0]!.id, null, null, 'hunger', 100);
    rt.sim.peoples.push(parted);
    for (const body of goers) body.peopleId = parted.id;

    const first = bodies[0]!;
    const ideaA = technique(first.id);
    const sigA = ruleSignature(ideaA.rule);
    first.techniques.push(ideaA);
    say(first, sigA, 'kora');

    const second = bodies[1]!;
    const ideaB = technique(second.id, 480, 'a different trick');
    const sigB = ruleSignature(ideaB.rule);
    expect(sigB).not.toBe(sigA);
    second.techniques.push(ideaB);
    say(second, sigB, 'solo');

    // The same idea reached the parted group, where it is said differently.
    const copy = technique(goers[0]!.id);
    expect(ruleSignature(copy.rule)).toBe(sigA);
    goers[0]!.techniques.push(copy);
    say(goers[0]!, sigA, 'temu');
    goers[1]!.practices.push(practice('body.water', 'drink'));

    // A body that died holds nothing: its people is read off the living only.
    const dead = bodies[7]!;
    dead.cause = 'age';
    dead.diedAt = 90;
    // A people nobody living stands in is not an open people.
    const empty = splitPeople(parted, null, null, null, 'hunger', 110);
    rt.sim.peoples.push(empty);

    const structures = [raised(bodies[2]!.id, 'concept-x', 's1'), raised(goers[2]!.id, 'concept-y', 's2')];
    const meta = { world: 'w', seed: 1234, tick: 120 };
    const doc = buildPeoplesDocument(
      { bodies, peoples: rt.sim.peoples, settlements: rt.sim.settlements, structures },
      meta,
    );

    expect(doc.format).toBe(PEOPLES_FORMAT);
    expect(doc.provenance).toEqual({ world: 'w', seed: 1234, source: 'state', tick: 120 });
    expect(doc.openPeoples).toBe(2);
    expect(doc.peoples.map((p) => p.id)).toEqual([band.id, parted.id]);
    expect(doc.peoples.map((p) => p.holders)).toEqual([11, 6]);

    const a = doc.peoples[0]!;
    const b = doc.peoples[1]!;
    expect(a.ideas).toEqual([sigA, sigB].sort());
    expect(b.ideas).toEqual([sigA]);
    expect(a.words).toEqual(expect.arrayContaining([
      { signature: sigA, word: 'kora', kind: 'gathering', holders: 1 },
      { signature: sigB, word: 'solo', kind: 'gathering', holders: 1 },
    ]));
    expect(b.words).toEqual([{ signature: sigA, word: 'temu', kind: 'gathering', holders: 1 }]);
    expect(a.distinctWords).toBe(2);
    expect(b.distinctWords).toBe(1);
    expect(a.practices).toEqual([]);
    expect(b.practices).toEqual([{ need: 'body.water', action: 'drink', holders: 1 }]);
    expect(a.places).toHaveLength(1);
    expect(b.places).toEqual([]);
    expect(a.making).toEqual([{ kindId: 'concept-x', count: 1 }]);
    expect(b.making).toEqual([{ kindId: 'concept-y', count: 1 }]);

    expect(doc.pairs).toHaveLength(1);
    expect(doc.pairs[0]).toMatchObject({
      a: band.id, b: parted.id,
      namedAlike: 0, namedDifferently: 1, wordsOnlyA: 1, wordsOnlyB: 0,
      lexiconDiffers: true,
      ideasShared: 1, ideasOnlyA: 1, ideasOnlyB: 0,
      practicesShared: 0, practicesOnlyA: 0, practicesOnlyB: 1,
      makingOnlyA: 1, makingOnlyB: 1,
      doingDiffers: true, differs: true,
    });
    expect(doc.distinguishable).toBe(2);

    // Pure and deterministic: the same state folds to the same document, and
    // the state itself is not touched by the reader.
    const again = buildPeoplesDocument(
      { bodies, peoples: rt.sim.peoples, settlements: rt.sim.settlements, structures },
      meta,
    );
    expect(JSON.stringify(again)).toBe(JSON.stringify(doc));
  });

  it('does not call two peoples distinguishable unless both coordinates differ', () => {
    const rt = runtime(7);
    const bodies = rt.sim.bodies;
    const band = rt.sim.peoples[0]!;

    // One people alone at t=0: nobody to differ from, no word said yet.
    const alone = buildPeoplesDocument(
      { bodies, peoples: rt.sim.peoples, settlements: rt.sim.settlements, structures: [] },
      { world: 'w', seed: 7, tick: 0 },
    );
    expect(alone.openPeoples).toBe(1);
    expect(alone.distinguishable).toBe(0);
    expect(alone.pairs).toEqual([]);
    expect(alone.peoples[0]!.called).toBe('');
    expect(alone.peoples[0]!.words).toEqual([]);
    expect(alone.peoples[0]!.ideas).toEqual([]);

    // A parting that keeps the same word for the same idea and the same doing
    // is not a difference: the vocabulary is the same and so is the work.
    const goers = bodies.slice(12);
    const parted = splitPeople(band, goers[0]!.id, null, null, 'hunger', 100);
    rt.sim.peoples.push(parted);
    for (const body of goers) body.peopleId = parted.id;
    const idea = technique(bodies[0]!.id);
    const sig = ruleSignature(idea.rule);
    bodies[0]!.techniques.push(idea);
    goers[0]!.techniques.push(technique(goers[0]!.id));
    say(bodies[0]!, sig, 'kora');
    say(goers[0]!, sig, 'kora');
    const same = buildPeoplesDocument(
      { bodies, peoples: rt.sim.peoples, settlements: rt.sim.settlements, structures: [] },
      { world: 'w', seed: 7, tick: 120 },
    );
    expect(same.pairs[0]).toMatchObject({ namedAlike: 1, namedDifferently: 0, lexiconDiffers: false, differs: false });
    expect(same.distinguishable).toBe(0);

    // Different doing with the same lexicon is still not both coordinates.
    const other = technique(goers[0]!.id, 480, 'a different trick');
    goers[1]!.techniques.push(other);
    const doingOnly = buildPeoplesDocument(
      { bodies, peoples: rt.sim.peoples, settlements: rt.sim.settlements, structures: [] },
      { world: 'w', seed: 7, tick: 130 },
    );
    expect(doingOnly.pairs[0]).toMatchObject({ lexiconDiffers: false, doingDiffers: true, differs: false });
    expect(doingOnly.distinguishable).toBe(0);

    // The same idea said with another word, and the doing already differs:
    // now both coordinates differ and the two are distinguishable.
    for (const lexeme of goers[0]!.lexicon) lexeme.until = 0;
    goers[0]!.lexicon = [];
    say(goers[0]!, sig, 'temu');
    const both = buildPeoplesDocument(
      { bodies, peoples: rt.sim.peoples, settlements: rt.sim.settlements, structures: [] },
      { world: 'w', seed: 7, tick: 140 },
    );
    expect(both.pairs[0]).toMatchObject({ namedDifferently: 1, lexiconDiffers: true, doingDiffers: true, differs: true });
    expect(both.distinguishable).toBe(2);
  });
});

const OWNER = 'owner@example.com';
const MEMBER = 'member@example.com';
const PASSWORD = 'a-longer-secret-9137';

let server: ServerContext;
let dir: string;
let cookie: string;
let memberCookie: string;

async function login(email: string): Promise<string> {
  const res = await server.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password: 'default' } });
  const value = res.cookies.find((c) => c.name === 'ais_session')?.value ?? '';
  const changed = await server.app.inject({
    method: 'POST', url: '/api/auth/password', cookies: { ais_session: value },
    payload: { currentPassword: 'default', newPassword: PASSWORD },
  });
  expect(changed.statusCode).toBe(200);
  return value;
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'ais-peoples-api-'));
  server = await createServer({
    dbFile: join(dir, 'world.db'),
    appSecret: 'test-secret-value-0123456789',
    seedFile: join(dir, 'no-seed-file.json'),
    logger: false,
  });
  cookie = await login(OWNER);
  memberCookie = await login(MEMBER);
});

afterAll(async () => {
  await server.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('GET /api/world/peoples exports what the groups hold', () => {
  it('serves the document behind the world gate, reflects a parting, and names the download', async () => {
    const rt = server.runtimes.get('society')!;
    const before = await server.app.inject({ method: 'GET', url: '/api/world/peoples', cookies: { ais_session: memberCookie } });
    expect(before.statusCode).toBe(200);
    const base = before.json() as PeoplesDocument;
    expect(base.format).toBe('ais-peoples/1');
    expect(base.provenance).toMatchObject({ world: 'society', seed: rt.row.seed, source: 'state' });
    expect(base.openPeoples).toBe(1);
    expect(base.peoples[0]!.holders).toBeGreaterThan(0);

    // The simulation state changes: a group parts and the two name one idea
    // differently and hold different ideas. The reader sees it at once.
    const bodies = rt.sim.bodies;
    const band = rt.sim.peoples[0]!;
    const goers = bodies.slice(0, 2);
    const parted = splitPeople(band, goers[0]!.id, null, null, 'hunger', Math.max(rt.row.tick, 200));
    rt.sim.peoples.push(parted);
    for (const body of goers) body.peopleId = parted.id;
    const idea = technique(bodies[2]!.id);
    const sig = ruleSignature(idea.rule);
    bodies[2]!.techniques.push(idea);
    say(bodies[2]!, sig, 'kora');
    goers[0]!.techniques.push(technique(goers[0]!.id));
    say(goers[0]!, sig, 'temu');
    goers[1]!.techniques.push(technique(goers[1]!.id, 480, 'a different trick'));

    const afterRes = await server.app.inject({ method: 'GET', url: '/api/world/peoples', cookies: { ais_session: memberCookie } });
    expect(afterRes.statusCode).toBe(200);
    const after = afterRes.json() as PeoplesDocument;
    expect(after.openPeoples).toBe(2);
    expect(after.pairs).toHaveLength(1);
    expect(after.pairs[0]).toMatchObject({ a: band.id, b: parted.id, namedDifferently: 1, differs: true });
    expect(after.distinguishable).toBe(2);

    const anon = await server.app.inject({ method: 'GET', url: '/api/world/peoples' });
    expect(anon.statusCode).toBe(401);

    const download = await server.app.inject({
      method: 'GET', url: '/api/world/peoples?download=1', cookies: { ais_session: cookie },
    });
    expect(download.statusCode).toBe(200);
    const disposition = String(download.headers['content-disposition']);
    expect(disposition).toContain('attachment; filename="ais-peoples-');
    expect(disposition).toContain(`${rt.row.seed}-${Math.round(rt.row.tick)}.json`);

    const a = await server.app.inject({ method: 'GET', url: '/api/world/peoples', cookies: { ais_session: cookie } });
    const b = await server.app.inject({ method: 'GET', url: '/api/world/peoples', cookies: { ais_session: cookie } });
    expect(a.json()).toEqual(b.json());
  });
});
