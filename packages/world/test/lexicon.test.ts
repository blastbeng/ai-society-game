import { describe, expect, it } from 'vitest';
import {
  BodyWorld, ONTOLOGY, WORLD, cleanWord, codexOf, copyWord, findSpawn, forgetWord, interpretClaim,
  lexiconOf, nameIdea, normalizeBody, ruleSignature, spawnBand, stepBodies, transmissions, wordFor,
  type ClaimContext, type Lexeme, type Technique, type TransmitBody,
} from '../src';

/**
 * The lexicon: words the world invents for the ideas it holds.
 *
 * What is proven here: a word exists only because a mind invented it, and the
 * engine holds no vocabulary of its own; one mind keeps one word for one idea;
 * a word is said in a lesson and is not visible to somebody who only watches;
 * a word is copied with one sound lost and never becomes empty; a body that
 * already knows a trick can be told its name without being given a second
 * record; two groups can name the same idea differently and the Codex shows
 * both; and a word is forgotten with the idea it names.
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

function say(id: string, signature: string, word: string): Lexeme {
  return {
    id: `${id}:w`,
    signature,
    word,
    kind: 'gathering',
    origin: { agent: id, tick: 0, place: { x: 10, y: 10 }, via: 'model' },
    since: 0,
    until: null,
  };
}

function holder(id: string, techniques: Technique[], lexicon: Lexeme[] = []): TransmitBody {
  for (const t of techniques) {
    t.rule.adoption.state = 'adopted';
    t.rule.adoption.realisations = 6;
    t.rule.adoption.wins = 5;
  }
  return {
    id, x: 10, y: 10, cause: null, carriedBy: null,
    techniques, lexicon, bonds: {}, aware: [],
  };
}

function learner(id: string, over: Partial<TransmitBody> = {}): TransmitBody {
  return {
    id, x: 10.5, y: 10.5, cause: null, carriedBy: null,
    techniques: [], lexicon: [], bonds: {}, aware: [],
    ...over,
  };
}

const sees = (id: string, distance = 1) => [{ id, distance, heard: false }];

function untilSaid(teacher: TransmitBody, pupil: TransmitBody, buckets = 60) {
  const out = [];
  for (let k = 1; k <= buckets; k++) {
    const tick = ONTOLOGY.TRANSMIT_CHECK_MINUTES * k;
    out.push(...transmissions([teacher, pupil], tick, 1));
    if (out.length) break;
  }
  return out;
}

describe('a word is a thing a mind invented, never a thing the engine knows', () => {
  it('exists only when a mind named the idea', () => {
    const silent = interpretClaim(claim({ label: '', kind: '' }), ctx());
    expect(silent.technique).not.toBeNull();
    expect(silent.lexeme).toBeNull();

    const named = interpretClaim(claim(), ctx());
    expect(named.lexeme?.word).toBe('two hands');
    expect(named.lexeme?.signature).toBe(ruleSignature(named.technique!.rule));
  });

  it('refuses an empty name and keeps the first word a body gave an idea', () => {
    const body = { id: 'b-1', lexicon: [] as Lexeme[] };
    const signature = ruleSignature(technique('t:0').rule);
    const origin = { agent: 'b-1', tick: 1, place: { x: 1, y: 1 }, via: 'model' as const };

    expect(nameIdea(body, { id: 'w0', signature, word: '   ', kind: 'x', origin, tick: 1 })).toBeNull();
    const first = nameIdea(body, { id: 'w1', signature, word: ' two  hands ', kind: 'gathering', origin, tick: 1 });
    expect(first?.word).toBe('two hands');
    // A mind does not rename a thing every time it thinks about it.
    expect(nameIdea(body, { id: 'w2', signature, word: 'other', kind: 'gathering', origin, tick: 5 })).toBeNull();
    expect(wordFor(body, signature)?.word).toBe('two hands');
  });

  it('keeps a word clean without inventing a vocabulary', () => {
    expect(cleanWord('  a\u0007b  ')).toBe('ab');
    expect(cleanWord('x'.repeat(ONTOLOGY.LABEL_MAX + 20)).length).toBe(ONTOLOGY.LABEL_MAX);
    // Nothing is transliterated and nothing is corrected.
    expect(cleanWord('ɬákʷa')).toBe('ɬákʷa');
  });
});

describe('a word travels by being said', () => {
  it('is carried by a lesson and is not visible to a body that only watches', () => {
    const src = technique('t:0');
    const signature = ruleSignature(src.rule);
    // A stranger: no bond, so only imitation is possible.
    const teacher = holder('a', [src], [say('a', signature, 'two hands')]);
    const watcher = learner('b');
    watcher.aware = sees('a', 1);
    draught:
    for (let k = 1; k <= 120; k++) {
      const tick = ONTOLOGY.TRANSMIT_CHECK_MINUTES * k;
      // The doing is recent: what is copied is something being done in front of
      // the watcher, not a memory of last week.
      src.rule.lastUsed = tick;
      const out = transmissions([teacher, watcher], tick, 1);
      for (const t of out) {
        expect(t.mode).toBe('imitation');
        expect(t.word).toBeNull();
        expect(t.technique).not.toBeNull();
        // A name is not visible: the trick travels, the word does not.
        expect(watcher.lexicon).toEqual([]);
      }
      if (out.length) break draught;
    }
    expect(watcher.techniques.length).toBe(1);
  });

  it('is heard, sometimes wrong, and never becomes nothing', () => {
    const src = technique('t:0');
    const signature = ruleSignature(src.rule);
    let said = 0;
    let drifted = 0;
    let lost = 0;
    for (let i = 0; i < 40; i++) {
      const teacher = holder(`t-${i}`, [structuredClone(src)], [say(`t-${i}`, signature, 'two hands')]);
      const pupil = learner(`p-${i}`);
      pupil.bonds['x'] = { trust: 0.8 };
      teacher.bonds[pupil.id] = { trust: 0.8 };
      pupil.aware = sees(teacher.id, 0.5);
      const out = untilSaid(teacher, pupil);
      const word = out.find((t) => t.word)?.word;
      if (word) {
        said += 1;
        if (word.lexeme.word !== 'two hands') drifted += 1;
        expect(word.lexeme.word.length).toBeGreaterThan(0);
        expect(word.fidelity).toBeGreaterThan(0);
        expect(word.fidelity).toBeLessThanOrEqual(1);
        expect(pupil.lexicon[0].word).toBe(word.lexeme.word);
      } else if (out.length) {
        lost += 1;
      }
    }
    // All three outcomes are the mechanism: heard, heard wrong, not heard.
    expect(said).toBeGreaterThan(0);
    expect(drifted).toBeGreaterThan(0);
    expect(lost).toBeGreaterThan(0);
  });

  it('tells the name of a trick the body already knows, without a second record', () => {
    const src = technique('a:0');
    const signature = ruleSignature(src.rule);
    const teacher = holder('a', [src], [say('a', signature, 'two hands')]);
    const pupil = learner('b');
    // The same idea, learned by watching: the rule is there, the word is not.
    const own = technique('b:0');
    pupil.techniques.push(own);
    expect(ruleSignature(own.rule)).toBe(signature);
    expect(wordFor(pupil, signature)).toBeNull();

    pupil.bonds['a'] = { trust: 0.7 };
    teacher.bonds['b'] = { trust: 0.7 };
    pupil.aware = sees('a', 0.5);
    const out = untilSaid(teacher, pupil);
    expect(out.length).toBe(1);
    expect(out[0].technique).toBeNull();
    expect(out[0].word?.lexeme.word.length).toBeGreaterThan(0);
    // Nothing was copied twice into one mind.
    expect(pupil.techniques.length).toBe(1);
  });

  it('is deterministic in the two minds, the word and the minute', () => {
    const src = technique('t:0');
    const signature = ruleSignature(src.rule);
    const lexeme = say('a', signature, 'two hands');
    const inCopy = (id: string) => {
      const body = learner(id);
      return copyWord(lexeme, body, { id: `${id}:w`, tick: 600, place: { x: 1, y: 1 }, via: 'teaching' }, 10);
    };
    const one = inCopy('p-1');
    const again = inCopy('p-1');
    const other = inCopy('p-2');
    expect(one?.lexeme.word).toBe(again?.lexeme.word);
    expect(one?.fidelity).toBe(again?.fidelity);
    expect(one?.lexeme.word).not.toBe(''); // never an empty name
    expect(other?.lexeme.word).not.toBeUndefined();
  });
});

describe('two groups can name one idea differently', () => {
  it('is one concept with two words in the Codex, and two lexicons in the world', () => {
    const first = technique('a:0');
    const second = technique('b:0', { label: 'two hands' });
    // Same shape, different author and different word: the idea is one.
    const a = holder('a', [first], [say('a', ruleSignature(first.rule), 'tara')]);
    const b = holder('b', [second], [say('b', ruleSignature(second.rule), 'gomo')]);
    expect(ruleSignature(first.rule)).toBe(ruleSignature(second.rule));

    const codex = codexOf([a, b]);
    expect(codex.length).toBe(1);
    expect(codex[0].holders).toBe(2);
    expect(codex[0].words.map((w) => w.word).sort()).toEqual(['gomo', 'tara']);
    expect(codex[0].words.every((w) => w.holders === 1)).toBe(true);

    const vocabulary = lexiconOf([a, b]);
    expect(vocabulary.length).toBe(1);
    expect(vocabulary[0].words.length).toBe(2);
  });

  it('does not overwrite a word a body already has', () => {
    const src = technique('a:0');
    const signature = ruleSignature(src.rule);
    const teacher = holder('a', [src], [say('a', signature, 'tara')]);
    const pupil = learner('b', { techniques: [technique('b:0')], lexicon: [say('b', signature, 'gomo')] });
    pupil.bonds['a'] = { trust: 0.9 };
    teacher.bonds['b'] = { trust: 0.9 };
    pupil.aware = sees('a', 0.5);
    expect(untilSaid(teacher, pupil, 120)).toEqual([]);
    expect(pupil.lexicon[0].word).toBe('gomo');
  });
});

describe('a word is forgotten with the idea it names', () => {
  it('closes the lexeme and leaves nothing behind in the body', () => {
    const body = { id: 'b-1', lexicon: [say('b-1', 'sig', 'tara')] as Lexeme[] };
    const gone = forgetWord(body, 'sig', 1200);
    expect(gone?.word).toBe('tara');
    expect(gone?.until).toBe(1200);
    expect(body.lexicon).toEqual([]);
    expect(wordFor(body, 'sig')).toBeNull();
  });

  it('is stated by a band that forgets the technique, and nothing is said by a band without a mind', () => {
    const spawn = findSpawn(SEED);
    const world = new BodyWorld(SEED);
    const bodies = spawnBand(SEED, spawn, 0, world);
    // No model has answered: no mind invented a word, so the world has none.
    expect(bodies.every((b) => b.lexicon.length === 0)).toBe(true);
    // The container survives a snapshot and comes back empty for an old world.
    const old = structuredClone(bodies[0]) as unknown as Record<string, unknown>;
    delete old.lexicon;
    const migrated = normalizeBody(old as never, 0);
    expect(Array.isArray(migrated.lexicon)).toBe(true);
    expect(migrated.lexicon).toEqual([]);
    // A world stepped for a day still invents no word on its own.
    for (let minute = 1; minute <= WORLD.MINUTES_PER_DAY; minute += 5) stepBodies(world, bodies, minute, 5);
    expect(bodies.every((b) => b.lexicon.length === 0)).toBe(true);
  });
});
