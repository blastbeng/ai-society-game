import { describe, expect, it } from 'vitest';
import { codexOf, interpretClaim, nameIdea, ruleSignature, type Technique } from '@ais/world';
import { createRuntime, noteLost, noteProduced, prepareSave, settleCodex, stateDigest, stepRuntime, type WorldRuntime } from '../src/sim';

/**
 * The Codex's memory of what has existed, and what a *rediscovery* is.
 *
 * What is proven here: an idea enters the archive once and stays there after it
 * is lost; the world can tell a first invention from the return of an idea that
 * had gone; a record still held by somebody is never "rediscovered"; the archive
 * survives a snapshot and a reload; and the band's own transmission lands in it
 * with the provenance the chronicle needs.
 */

const SEED = 1234;

function runtime(tick = 0): WorldRuntime {
  return createRuntime({
    id: 'test', name: 'test', seed: SEED, owner_id: 'u', tick, speed: 1, paused: 0,
    sim_state: '{}', created_at: 0, updated_at: 0,
  });
}

function technique(id: string, label = 'two hands'): Technique {
  const verdict = interpretClaim(
    {
      kind: 'gathering',
      label,
      when: { fact: 'body.distress', op: 'gte', value: 0.5 },
      then: [{ op: 'modifier', outcome: 'forage.kcal', factor: 1.35, minutes: 240 }],
      cost: [{ target: 'energyKcal', amount: 40 }],
    },
    { id, agent: 'b-1', tick: 0, place: { x: 10, y: 10 }, via: 'outcome', known: [] },
  );
  if (!verdict.technique) throw new Error(`fixture: ${verdict.reason}`);
  return verdict.technique;
}

const record = (t: Technique) => ({
  signature: ruleSignature(t.rule),
  conceptId: t.concept.id,
  kind: t.concept.kind,
  label: t.concept.label,
});

describe('the world remembers what has existed', () => {
  it('enters an idea once, and marks it lost when the last holder forgets it', () => {
    const rt = runtime();
    const first = technique('b-1:0');
    // An idea born into a mind: not a rediscovery.
    expect(noteProduced(rt, record(first), 100)).toBeNull();
    expect(rt.sim.codexHistory.length).toBe(1);
    expect(rt.sim.codexHistory[0].until).toBeNull();

    // The mind that held it is gone, so it is lost.
    expect(noteLost(rt, record(first), 900)?.until).toBe(900);

    // And it comes back, worked out again, by somebody who never knew it.
    const again = technique('b-7:900');
    const back = noteProduced(rt, record(again), 900);
    expect(back?.conceptId).toBe(first.concept.id);
    expect(rt.sim.codexHistory[0].rediscoveries).toBe(1);
    expect(rt.sim.codexHistory[0].until).toBeNull();
    // One idea, still one entry: the archive is not a log of every copy.
    expect(rt.sim.codexHistory.length).toBe(1);
  });

  it('never calls it a rediscovery while somebody still holds it', () => {
    const rt = runtime();
    const held = technique('b-1:0');
    rt.sim.bodies[0].techniques.push(held);
    noteProduced(rt, record(held), 10);
    // A second body forgets the same idea: it is not lost, the first holds it.
    expect(noteLost(rt, record(held), 50)).toBeNull();
    expect(rt.sim.codexHistory[0].until).toBeNull();
    // And a third body working it out is one more holder, not a return.
    expect(noteProduced(rt, record(technique('b-3:60')), 60)).toBeNull();
    expect(rt.sim.codexHistory[0].rediscoveries).toBe(0);
  });

  it('marks an idea lost when its last living holder dies, and calls its return a rediscovery', () => {
    const rt = runtime();
    const body = rt.sim.bodies[0];
    const first = technique(`${body.id}:0`);
    body.techniques.push(first);
    noteProduced(rt, record(first), 10);
    // The only holder dies: the archive closes the idea on the same minute.
    body.cause = 'age';
    body.diedAt = 100;
    body.decay = 0;
    settleCodex(rt, [{ kind: 'death', severity: 1, data: { bodyId: body.id, cause: 'age' } }], 100);
    expect(rt.sim.codexHistory[0].until).toBe(100);
    // Somebody who never knew it works it out again: a rediscovery, not a first invention.
    const back = noteProduced(rt, record(technique('b-7:200')), 200);
    expect(back?.conceptId).toBe(first.concept.id);
    expect(rt.sim.codexHistory[0].rediscoveries).toBe(1);
    expect(rt.sim.codexHistory[0].until).toBeNull();
  });

  it('leaves an idea open when another living holder still has it while one dies', () => {
    const rt = runtime();
    const [a, b] = rt.sim.bodies;
    const first = technique(`${a.id}:0`);
    a.techniques.push(first);
    b.techniques.push(technique(`${b.id}:0`));
    noteProduced(rt, record(first), 10);
    a.cause = 'age';
    a.diedAt = 50;
    a.decay = 0;
    settleCodex(rt, [{ kind: 'death', severity: 1, data: { bodyId: a.id, cause: 'age' } }], 50);
    expect(rt.sim.codexHistory[0].until).toBeNull();
  });

  it('survives a snapshot: the archive is state, like everything the world knows of itself', () => {
    const rt = runtime();
    const first = technique('b-1:0');
    noteProduced(rt, record(first), 10);
    noteLost(rt, record(first), 20);
    const row = prepareSave(rt);
    const reloaded = createRuntime(row);
    expect(reloaded.sim.codexHistory).toEqual(rt.sim.codexHistory);
    expect(reloaded.sim.codexHistory[0].until).toBe(20);
  });

  it('starts empty for a snapshot written before it existed', () => {
    const rt = runtime();
    const old = { ...rt.sim } as Record<string, unknown>;
    delete old.codexHistory;
    const reloaded = createRuntime({ ...rt.row, sim_state: JSON.stringify(old) });
    expect(reloaded.sim.codexHistory).toEqual([]);
  });
});

describe('a word is state, like everything else a mind carries', () => {
  it('survives the snapshot, reaches the Codex, and changes the state hash', () => {
    const rt = runtime();
    const body = rt.sim.bodies[0];
    const src = technique(`${body.id}:0`);
    body.techniques.push(src);
    const before = stateDigest(rt.row, rt.sim, 0);
    const word = nameIdea(body, {
      id: `${src.concept.id}:w`,
      signature: ruleSignature(src.rule),
      word: 'tara',
      kind: 'gathering',
      origin: { agent: body.id, tick: 0, place: { x: body.x, y: body.y }, via: 'model' },
      tick: 0,
    });
    expect(word?.word).toBe('tara');
    // A word is part of what the world is: a replay that lost it would be a
    // different world, so the digest must see it.
    expect(stateDigest(rt.row, rt.sim, 0)).not.toBe(before);
    expect(codexOf(rt.sim.bodies)[0].words[0].word).toBe('tara');

    const reloaded = createRuntime(prepareSave(rt));
    expect(reloaded.sim.bodies[0].lexicon[0].word).toBe('tara');
    expect(codexOf(reloaded.sim.bodies)[0].words[0].word).toBe('tara');
    // A snapshot written before words had a life of their own carries none.
    const old = structuredClone(rt.sim) as unknown as Record<string, unknown>;
    delete (old.bodies as Array<Record<string, unknown>>)[0].lexicon;
    const migrated = createRuntime({ ...rt.row, sim_state: JSON.stringify(old) });
    expect(migrated.sim.bodies[0].lexicon).toEqual([]);
  });
});

describe('the band writes its own history of ideas', () => {
  it('records a copy that changed hands, with its provenance and its fidelity', () => {
    const rt = runtime();
    const [teacher, pupil] = rt.sim.bodies;
    const src = technique(`${teacher.id}:0`);
    src.rule.adoption.state = 'adopted';
    src.rule.adoption.realisations = 8;
    teacher.techniques.push(src);
    noteProduced(rt, record(src), 0);
    teacher.bonds[pupil.id] = {
      id: pupil.id, trust: 0.8, fear: 0, affection: 0, resentment: 0, debtKcal: 0, lastAt: 0, contacts: 1, dead: false,
    };
    // The two stand together, as a band does at night.
    pupil.x = teacher.x + 0.4;
    pupil.y = teacher.y;
    teacher.aware = [];
    pupil.aware = [];

    const seen: Array<Record<string, unknown>> = [];
    for (let i = 0; i < 400 && !seen.length; i++) {
      rt.row.tick += 4;
      for (const event of stepRuntime(rt)) {
        if (event.kind === 'technique' && event.data.state === 'learned') seen.push(event.data);
      }
    }
    // More than one mind can take the same lesson in the same hour — the pupil
    // it was taught to, and whoever was standing close enough to see it done
    // (`IMITATE_CHANCE`, no bond needed). What must hold is that every copy is
    // the teacher's idea, carries a fidelity and a mode, and is archived.
    expect(seen.length).toBeGreaterThanOrEqual(1);
    for (const lesson of seen) {
      expect(lesson.from).toBe(teacher.id);
      expect(typeof lesson.fidelity).toBe('number');
      expect(lesson.mode === 'teaching' || lesson.mode === 'imitation').toBe(true);
      expect(lesson.signature).toBe(seen[0].signature);
    }
    // The idea is in the archive — and it is the *same* idea the teacher held.
    expect(rt.sim.codexHistory.length).toBe(1);
    expect(rt.sim.codexHistory[0].signature).toBe(seen[0].signature);
    expect(rt.sim.codexHistory[0].conceptId).toBe(src.concept.id);
  });
});
