import { describe, expect, it } from 'vitest';
import {
  BodyWorld, ONTOLOGY, WORLD, codexOf, copyTechnique, findSpawn, interpretClaim, ruleSignature,
  shownTechnique, spawnBand, stepBodies, transmissions,
  type ClaimContext, type Technique, type TransmitBody,
} from '../src';

/**
 * Transmission: what one mind can give another.
 *
 * What is proven here: a record moves from a body that has done a thing to one
 * that has not, by showing or by watching; the copy is a new record with its own
 * provenance, no evidence and no trials, so what the teacher measured is never
 * inherited; the numbers drift and the words are sometimes lost; a copy that
 * drifts outside the closed vocabulary is refused; one idea is not copied twice
 * into the same mind; a lineage of copies is still one concept in the Codex; and
 * a real band, stepped by the real clock, does it without being told to.
 */

const SEED = 1234;

const ctx = (over: Partial<ClaimContext> = {}): ClaimContext => ({
  id: 'claim-1',
  agent: 'b-1',
  tick: 0,
  place: { x: 10, y: 10 },
  via: 'model',
  known: [],
  ...over,
});

function claim(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    kind: 'gathering',
    label: 'two hands',
    when: { fact: 'body.distress', op: 'gte', value: 0.5 },
    then: [{ op: 'modifier', outcome: 'forage.kcal', factor: 1.35, minutes: 240 }],
    cost: [{ target: 'energyKcal', amount: 40 }],
    parents: [],
    ...over,
  };
}

function technique(id: string, over: Record<string, unknown> = {}): Technique {
  const verdict = interpretClaim(claim(over), ctx({ id }));
  if (!verdict.technique) throw new Error(`invalid fixture: ${verdict.reason}`);
  return verdict.technique;
}

/** A body that holds records and has done them: what can be shown. */
function holder(id: string, techniques: Technique[], over: Partial<TransmitBody> = {}): TransmitBody {
  for (const t of techniques) {
    t.rule.adoption.state = 'adopted';
    t.rule.adoption.realisations = 6;
    t.rule.adoption.wins = 5;
  }
  return {
    id,
    x: 10,
    y: 10,
    cause: null,
    carriedBy: null,
    techniques,
    lexicon: [],
    bonds: {},
    aware: [],
    ...over,
  };
}

function learner(id: string, over: Partial<TransmitBody> = {}): TransmitBody {
  return {
    id,
    x: 10,
    y: 10,
    cause: null,
    carriedBy: null,
    techniques: [],
    lexicon: [],
    bonds: {},
    aware: [],
    ...over,
  };
}

/** Look at somebody a tile away. */
const sees = (id: string, distance = 1) => [{ id, distance, heard: false }];

/** Run the cadence until something is copied, or give up after `buckets`. */
function untilCopy(teacher: TransmitBody, pupil: TransmitBody, buckets = 40) {
  const out = [];
  for (let k = 1; k <= buckets; k++) {
    const tick = ONTOLOGY.TRANSMIT_CHECK_MINUTES * k;
    out.push(...transmissions([teacher, pupil], tick, 1));
    if (out.length) break;
  }
  return out;
}

describe('a record that changes hands', () => {
  it('gives the learner a new record, not the teacher’s: no evidence, no trials, its own provenance', () => {
    const src = technique('b-1:0');
    src.concept.evidence.push({ tick: 10, outcome: 'forage.kcal', value: 80, net: 12 });
    const teacher = holder('b-1', [src]);
    const pupil = learner('b-2');
    pupil.bonds['b-1'] = { trust: 0.6 };
    teacher.bonds['b-2'] = { trust: 0.6 };
    pupil.aware = sees('b-1', 1);

    const copies = untilCopy(teacher, pupil);
    expect(copies.length).toBe(1);
    const copy = copies[0];
    const record = copy.technique;
    if (!record) throw new Error('a teaching should have carried the rule');
    expect(copy.mode).toBe('teaching');
    expect(copy.from).toBe('b-1');
    expect(copy.to).toBe('b-2');
    // A copy is a record of the learner.
    expect(record.rule.id).not.toBe(src.rule.id);
    expect(pupil.techniques).toContain(record);
    // And it carries no proof: what the teacher measured is not what it measured.
    expect(record.concept.evidence).toEqual([]);
    expect(record.rule.adoption).toEqual({ state: 'trial', realisations: 0, wins: 0, losses: 0 });
    // Provenance is where it came from and how, never who wrote it.
    expect(record.rule.origin.via).toBe('teaching');
    expect(record.rule.origin.agent).toBe('b-1');
    expect(record.rule.transmission?.from).toBe('b-1');
    // The same thought, at the resolution at which a thought has an identity.
    expect(copy.signature).toBe(ruleSignature(src.rule));
    // A lesson that had a name says it: the word is its own record now.
    expect(copy.word?.lexeme.word).toBe('two hands');
    expect(pupil.lexicon[0].word).toBe(copy.word?.lexeme.word);
  });

  it('refuses to show a record the body has never realised', () => {
    const src = technique('b-1:0');
    src.rule.adoption.realisations = 0;
    const teacher = holder('b-1', [src]);
    teacher.techniques[0].rule.adoption.realisations = 0;
    const pupil = learner('b-2');
    pupil.aware = sees('b-1', 1);
    expect(shownTechnique(teacher)).toBeNull();
    expect(untilCopy(teacher, pupil, 20)).toEqual([]);
  });

  it('lets a stranger be watched, not taught, and only while the doing is recent', () => {
    const src = technique('b-1:0');
    src.rule.lastUsed = 0;
    const teacher = holder('b-1', [src]);
    const pupil = learner('b-2');
    // No bond in either direction: nobody is showing anything to anybody.
    pupil.aware = sees('b-1', 1);

    // Long after the doing, there is nothing to watch either.
    const stale = transmissions([teacher, pupil], ONTOLOGY.TRANSMIT_CHECK_MINUTES, 1);
    expect(stale.every((t) => t.mode === 'imitation')).toBe(true);

    // The same pair, at a minute when the record had just been used, does copy.
    src.rule.lastUsed = ONTOLOGY.TRANSMIT_CHECK_MINUTES;
    const fresh = [];
    for (let k = 2; k <= 60 && !fresh.length; k++) {
      const tick = ONTOLOGY.TRANSMIT_CHECK_MINUTES * k;
      src.rule.lastUsed = tick;
      fresh.push(...transmissions([teacher, pupil], tick, 1));
    }
    expect(fresh.length).toBe(1);
    expect(fresh[0].mode).toBe('imitation');
  });

  it('does not give a mind a second copy of an idea it already holds', () => {
    const src = technique('b-1:0');
    const teacher = holder('b-1', [src]);
    const pupil = learner('b-2', { techniques: [technique('b-2:0')] });
    pupil.bonds['b-1'] = { trust: 0.9 };
    pupil.aware = sees('b-1', 0.5);
    expect(untilCopy(teacher, pupil, 60)).toEqual([]);
    expect(pupil.techniques.length).toBe(1);
  });

  it('learns nothing while carried, and dies with the body', () => {
    const src = technique('b-1:0');
    const teacher = holder('b-1', [src]);
    const infant = learner('b-9', { carriedBy: 'b-1' });
    infant.aware = sees('b-1', 0.5);
    expect(untilCopy(teacher, infant, 40)).toEqual([]);
    const dead = holder('b-1', [technique('b-1:0')], { cause: 'age' });
    const pupil = learner('b-2');
    pupil.aware = sees('b-1', 0.5);
    expect(untilCopy(dead, pupil, 40)).toEqual([]);
  });
});

describe('a lesson happened somewhere', () => {
  it('carries the ground the learner stood on, not the ground the idea came from', () => {
    // The chronicle sends a reader back to the place of the event: a copy whose
    // place was the record's origin would take every reader to the same spot,
    // which is the one place the lesson did *not* happen.
    const src = technique('b-1:0');
    src.rule.origin.place = { x: 4, y: 9 };
    const teacher = holder('b-1', [src]);
    const pupil = learner('b-2', { x: 812.4, y: 640.6 });
    pupil.aware = sees('b-1', 0.5);
    const copy = copyTechnique(teacher, pupil, src, 'imitation', 40, 3);
    expect(copy).not.toBeNull();
    expect(copy!.place).toEqual({ x: 812.4, y: 640.6 });
  });
});

describe('a copy is never the thing itself', () => {
  /** Every pair of distinct ids, so that the draws that drift are all exercised. */
  function allPairs(count = 24) {
    const out: Array<{ fidelity: number; labelLost: boolean; technique: Technique | null }> = [];
    for (let i = 0; i < count; i++) {
      const src = technique(`s-${i}:0`);
      const teacher = holder(`s-${i}`, [src]);
      const pupil = learner(`l-${i}`);
      for (let bucket = 1; bucket <= 30; bucket++) {
        const copy = copyTechnique(teacher, pupil, src, i % 2 ? 'imitation' : 'teaching', bucket * ONTOLOGY.TRANSMIT_CHECK_MINUTES, bucket);
        if (copy) out.push(copy);
      }
    }
    return out;
  }

  it('drifts the numbers inside the closed vocabulary, and carries no word of its own', () => {
    const copies = allPairs();
    expect(copies.length).toBeGreaterThan(20);
    // Something survived exactly, something did not: both are the mechanism.
    expect(copies.some((c) => c.fidelity === 1)).toBe(true);
    expect(copies.some((c) => c.fidelity < 0.99)).toBe(true);
    for (const copy of copies) {
      if (!copy.technique) throw new Error('a copy lost its rule');
      const effect = copy.technique.rule.then[0];
      if (effect.op !== 'modifier') throw new Error('a copy lost its modifier');
      expect(effect.factor).toBeGreaterThanOrEqual(ONTOLOGY.FACTOR_MIN);
      expect(effect.factor).toBeLessThanOrEqual(ONTOLOGY.FACTOR_MAX);
      expect(copy.technique.rule.cost[0].amount).toBe(40);
      expect(copy.fidelity).toBeGreaterThan(0);
      expect(copy.fidelity).toBeLessThanOrEqual(1);
      // The rule travels unnamed: the copy's record has no birth name, because a
      // name is something somebody says and not something a record contains.
      expect(copy.technique.concept.label).toBe('');
      expect(copy.technique.concept.kind).toBe('');
    }
    // With a teacher who says the name, some copies carry a word and some lose
    // it — and a copy that drifted is never an empty name.
    const named: Array<{ fidelity: number; labelLost: boolean; technique: Technique | null }> = [];
    for (let i = 0; i < 24; i++) {
      const src = technique(`w-${i}:0`);
      const teacher = holder(`w-${i}`, [src]);
      teacher.lexicon.push({
        id: `${src.concept.id}:w`, signature: ruleSignature(src.rule), word: 'two hands', kind: 'gathering',
        origin: src.concept.origin, since: 0, until: null,
      });
      const pupil = learner(`wl-${i}`);
      teacher.bonds[pupil.id] = { trust: 0.8 };
      pupil.bonds[teacher.id] = { trust: 0.8 };
      pupil.aware = sees(teacher.id, 0.5);
      for (let bucket = 1; bucket <= 40; bucket++) {
        const tick = ONTOLOGY.TRANSMIT_CHECK_MINUTES * bucket;
        const said = transmissions([teacher, pupil], tick, 1);
        if (said.length) {
          named.push(...said);
          break;
        }
      }
    }
    expect(named.length).toBeGreaterThan(2);
    expect(named.some((t) => t.word != null)).toBe(true);
    expect(named.some((t) => t.labelLost)).toBe(true);
    for (const t of named) {
      if (t.word) {
        expect(t.word.lexeme.word.length).toBeGreaterThan(0);
        expect(t.word.fidelity).toBeGreaterThan(0);
        expect(t.word.fidelity).toBeLessThanOrEqual(1);
      }
    }
  });

  it('is deterministic in the two minds, the record and the minute', () => {
    const a = copyTechnique(holder('s-1', [technique('s-1:0')]), learner('l-1'), technique('s-1:0'), 'teaching', 600, 10);
    const b = copyTechnique(holder('s-1', [technique('s-1:0')]), learner('l-1'), technique('s-1:0'), 'teaching', 600, 10);
    expect(a?.fidelity).toBe(b?.fidelity);
    expect(a?.technique.rule.id).toBe(b?.technique.rule.id);
    expect(a?.technique.rule.then).toEqual(b?.technique.rule.then);
    expect(a?.technique.rule.when).toEqual(b?.technique.rule.when);
    expect(a?.signature).toBe(b?.signature);
  });
});

describe('three generations', () => {
  it('carries one idea through a chain of bodies, each with its own provenance', () => {
    const first = technique('a:0');
    first.rule.adoption.state = 'adopted';
    first.rule.adoption.realisations = 5;
    const a = holder('a', [first]);
    const b = learner('b');
    const c = learner('c');
    const d = learner('d');
    b.aware = sees('a', 1);
    a.bonds['b'] = { trust: 0.5 };

    const ab = untilCopy(a, b);
    expect(ab.length).toBe(1);
    // The second generation has done it too, and shows it in turn.
    b.techniques[0].rule.adoption.state = 'adopted';
    b.techniques[0].rule.adoption.realisations = 4;
    b.bonds['c'] = { trust: 0.5 };
    b.aware = sees('c', 1);
    c.aware = sees('b', 1);
    const bc = untilCopy(b, c);
    expect(bc.length).toBe(1);
    c.techniques[0].rule.adoption.state = 'adopted';
    c.techniques[0].rule.adoption.realisations = 3;
    c.bonds['d'] = { trust: 0.5 };
    c.aware = sees('d', 1);
    d.aware = sees('c', 1);
    const cd = untilCopy(c, d);
    expect(cd.length).toBe(1);

    if (!cd[0].technique) throw new Error('the third generation learned no rule');
    expect(cd[0].technique.rule.transmission?.from).toBe('c');
    expect(cd[0].technique.rule.origin.agent).toBe('c');
    // The idea is the same one, three minds later: this is what the Codex groups.
    expect(cd[0].signature).toBe(ab[0].signature);
    const codex = codexOf([a, b, c, d]);
    expect(codex.length).toBe(1);
    expect(codex[0].holders).toBe(4);
    // The name travelled with the lessons, so the Codex shows one word for it.
    expect(codex[0].words.length).toBe(1);
    expect(codex[0].words[0].word).toBe('two hands');
    // And no record inherited anybody else's proof.
    expect(cd[0].technique.concept.evidence).toEqual([]);
  });
});

describe('a real band, stepped by the clock', () => {
  it('copies a record from one body to another without being told to', () => {
    const spawn = findSpawn(SEED);
    const world = new BodyWorld(SEED);
    const bodies = spawnBand(SEED, spawn, 0, world);
    const [teacher, pupil] = bodies;
    // The test gives the teacher something it has done and a reason to show it.
    // Everything else — the cadence, the reach, the perception, the copy — is
    // the world's own mechanism, stepped by its own tick.
    const src = technique(`${teacher.id}:0`);
    src.rule.adoption.state = 'adopted';
    src.rule.adoption.realisations = 8;
    teacher.techniques.push(src);
    teacher.bonds[pupil.id] = { id: pupil.id, trust: 0.7, fear: 0, affection: 0, resentment: 0, debtKcal: 0, lastAt: 0, contacts: 1, dead: false };
    // Both stand together, as a band does at night.
    pupil.x = teacher.x + 0.4;
    pupil.y = teacher.y;
    teacher.aware = [{ id: pupil.id, distance: 0.4, bearing: 0, heard: false, salience: 0, cry: 0, posture: 'stand', moving: false, kind: 'person' } as never];
    pupil.aware = [];
    let learned = 0;
    for (let minute = 1; minute <= 3 * WORLD.MINUTES_PER_DAY && !learned; minute++) {
      const events = stepBodies(world, bodies, minute, 1);
      learned += events.filter((e) => e.kind === 'technique' && e.data.state === 'learned').length;
    }
    expect(learned).toBeGreaterThan(0);
    const holders = bodies.filter((b) => b.techniques.some((t) => ruleSignature(t.rule) === ruleSignature(src.rule)));
    expect(holders.length).toBeGreaterThan(1);
  });
});
