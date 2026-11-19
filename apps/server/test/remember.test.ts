import { describe, expect, it } from 'vitest';
import type { PersonName } from '@ais/world';
import { deathMemories, talkMemories, type MemoryBody } from '../src/remember';

/**
 * What the world keeps of a death and of a conversation — as **facts**.
 *
 * The two writers used to live inside `app.ts` and `deliberate.ts`, composing a
 * single English sentence per record, so the one thing a person's own sheet
 * showed that the interface had not written itself was also the one thing it
 * could not say in Italian. They are pure functions of the bodies now, and this
 * file holds them to both halves of the contract: *who* keeps the memory and how
 * heavily, and *what facts* the memory is made of.
 */

const named = (parts: string[]): PersonName => ({ parts, since: 0, by: { agent: 'self', via: 'reflex' } });

function body(over: Partial<MemoryBody> & { id: string }): MemoryBody {
  return {
    name: null,
    sex: 'female',
    x: 10,
    y: 20,
    cause: null,
    bonds: {},
    aware: [],
    ...over,
  };
}

describe('a death is kept as the fact of who died, of what, and whether the reader must agree', () => {
  it('gives every witness the same place and the same cause, and the facts with them', () => {
    const dead = body({ id: 'dead', name: named(['Nemi']), sex: 'female', x: 812.4, y: 640.6 });
    const friend = body({ id: 'friend', bonds: { dead: { contacts: 20, affection: 0.2 } } });
    const records = deathMemories('w1', 500, [dead, friend], 'dead', 'hypothermia');
    expect(records).toHaveLength(1);
    const [one] = records;
    expect(one.bodyId).toBe('friend');
    expect(one.kind).toBe('death');
    expect(one.about).toBe('dead');
    expect(one.place).toEqual({ x: 812, y: 641 });
    // The facts are what the interface reads: a name the world gave, a cause the
    // body layer measured, and the sex the reader's grammar may need.
    expect(one.facts).toEqual({ name: 'Nemi', cause: 'hypothermia', sex: 'female' });
    // The sentence stays, because it is the search index — and it is no longer
    // the only reading of the record.
    expect(one.text).toBe('Nemi died of hypothermia');
  });

  it('weighs a grief above a shock, and writes nobody else', () => {
    const dead = body({ id: 'dead', name: named(['Aru']) });
    const close = body({ id: 'close', bonds: { dead: { contacts: 40, affection: 1 } } });
    const saw = body({ id: 'saw', aware: [{ id: 'dead' }] });
    const elsewhere = body({ id: 'elsewhere' });
    const alsoDead = body({ id: 'also-dead', cause: 'injury' });
    const records = deathMemories('w1', 10, [dead, close, saw, elsewhere, alsoDead], 'dead', 'injury');
    expect(records.map((r) => r.bodyId).sort()).toEqual(['close', 'saw']);
    const byId = Object.fromEntries(records.map((r) => [r.bodyId, r]));
    expect(byId.close.salience).toBeGreaterThan(byId.saw.salience);
    // A person who was only seen to fall still keeps it: 0.25 is a shock, not a
    // grief, and it is not nothing.
    expect(byId.saw.salience).toBeGreaterThanOrEqual(0.25);
  });

  it('keeps no name for a person the world has not named', () => {
    const dead = body({ id: 'dead', name: null, sex: 'male' });
    const friend = body({ id: 'friend', bonds: { dead: { contacts: 4 } } });
    const [one] = deathMemories('w1', 10, [dead, friend], 'dead', 'starvation');
    // The reader has its own word for *someone*: an English one written here
    // would be the same defect in a new place.
    expect(one.facts).toEqual({ cause: 'starvation', sex: 'male' });
    expect(one.facts).not.toHaveProperty('name');
  });

  it('writes nothing when the dead is not in the world, or nobody knew them', () => {
    const lonely = body({ id: 'lonely' });
    expect(deathMemories('w1', 10, [lonely], 'gone', 'age')).toEqual([]);
    expect(deathMemories('w1', 10, [lonely], 'lonely', 'age')).toEqual([]);
  });
});

describe('a conversation is kept by both, each from their own end', () => {
  it('writes one record per side, with the other one\'s name and the words that were said', () => {
    const a = body({ id: 'a', name: named(['Aru']), x: 4, y: 9 });
    const b = body({ id: 'b', name: named(['Nemi']), x: 6, y: 9 });
    const records = talkMemories('w1', 300, { x: 5.2, y: 9.4 }, a, b, '  the river is low ', true, 'talk');
    expect(records).toHaveLength(2);
    const [fromA, fromB] = records;
    expect(fromA.bodyId).toBe('a');
    expect(fromA.about).toBe('b');
    expect(fromA.facts).toEqual({ name: 'Nemi', said: 'the river is low' });
    expect(fromA.text).toBe('I spoke with Nemi: the river is low');
    expect(fromB.facts).toEqual({ name: 'Aru', said: 'the river is low' });
    // One place for the exchange, and it is the one the talk happened at.
    expect(fromA.place).toEqual({ x: 5, y: 9 });
    expect(fromB.place).toEqual({ x: 5, y: 9 });
    // A first exchange is how a stranger stops being one.
    expect(fromA.salience).toBe(0.5);
    expect(fromB.salience).toBe(0.5);
  });

  it('weighs the same words said again as ordinary company', () => {
    const a = body({ id: 'a', name: named(['Aru']) });
    const b = body({ id: 'b', name: named(['Nemi']) });
    const again = talkMemories('w1', 300, { x: 5, y: 9 }, a, b, 'yes', false, 'talk');
    expect(again.every((r) => r.salience === 0.3)).toBe(true);
  });

  it('writes nothing when nothing was said, and keeps the silence as its own provenance', () => {
    const a = body({ id: 'a' });
    const b = body({ id: 'b' });
    expect(talkMemories('w1', 1, { x: 0, y: 0 }, a, b, '   ', true, 'talk')).toEqual([]);
    const silent = talkMemories('w1', 1, { x: 0, y: 0 }, a, b, 'hmm', true, 'talk-silence');
    expect(silent.map((r) => r.provenance)).toEqual(['talk-silence', 'talk-silence']);
    // Neither has a name yet: the facts say what was said and nothing else.
    expect(silent[0].facts).toEqual({ said: 'hmm' });
  });

  it('gives the two sides different ids, so one mind\'s memory is not the other\'s', () => {
    const a = body({ id: 'a', name: named(['Aru']) });
    const b = body({ id: 'b', name: named(['Nemi']) });
    const [x, y] = talkMemories('w1', 7, { x: 0, y: 0 }, a, b, 'water?', true, 'talk');
    expect(x.id).not.toBe(y.id);
  });
});
