import { describe, expect, it } from 'vitest';
import {
  chainDraft, chainSize, chainSpec, chainStep, unknownModels,
} from '../src/ui/llm-chain';

describe('a fallback group is a slot before it is a group', () => {
  it('keeps the card the operator added, in the editor, before it holds a model', () => {
    // The defect the operator reported: the button did nothing. The groups were
    // read back out of the saved spec on every render, and the spec of a chain
    // with an empty group is the spec of the chain without it — so the card was
    // thrown away in the same click that made it.
    const before = chainDraft('a/one|a/two,b/one');
    expect(before.groups).toEqual([['a/one', 'a/two'], ['b/one']]);
    const after = chainStep(before, { kind: 'addGroup' });
    expect(after.groups).toHaveLength(3);
    expect(after.groups[2]).toEqual([]);
    // And it is still not saved: a group of nothing is not a fallback.
    expect(chainSpec(after)).toBe('a/one|a/two,b/one');
    // Typing the first model into it is what makes it real.
    const filled = chainStep(after, { kind: 'addModel', group: 2, id: 'c/one' });
    expect(chainSpec(filled)).toBe('a/one|a/two,b/one,c/one');
  });

  it('opens an empty chain on one empty group, never on no group at all', () => {
    const empty = chainDraft('');
    expect(empty.groups).toEqual([[]]);
    expect(chainStep(empty, { kind: 'addGroup' }).groups).toHaveLength(2);
    // The last card is never taken away: there would be nowhere to put a model.
    expect(chainStep(empty, { kind: 'removeGroup', group: 0 }).groups).toEqual([[]]);
    expect(chainSize(empty)).toBe(0);
  });

  it('writes a chain the server accepts, in the order the cards are shown', () => {
    let draft = chainDraft('a/one');
    draft = chainStep(draft, { kind: 'addModel', group: 0, id: 'a/two' });
    draft = chainStep(draft, { kind: 'addGroup' });
    draft = chainStep(draft, { kind: 'addModel', group: 1, id: 'b/one' });
    expect(chainSpec(draft)).toBe('a/one|a/two,b/one');
    // Moving a card up swaps whole groups: the fallback becomes the first choice.
    const moved = chainStep(draft, { kind: 'moveGroup', group: 1, delta: -1 });
    expect(chainSpec(moved)).toBe('b/one,a/one|a/two');
    // The arrows do nothing at the edges of the list.
    expect(chainStep(moved, { kind: 'moveGroup', group: 0, delta: -1 }).groups).toEqual(moved.groups);
    expect(chainStep(moved, { kind: 'moveGroup', group: 1, delta: 1 }).groups).toEqual(moved.groups);
  });

  it('takes a model away without disturbing the other cards', () => {
    const draft = chainDraft('a/one|a/two,b/one');
    const seven = chainStep(draft, { kind: 'removeModel', group: 0, model: 1 });
    expect(chainSpec(seven)).toBe('a/one,b/one');
    const removed = chainStep(draft, { kind: 'removeGroup', group: 0 });
    expect(chainSpec(removed)).toBe('b/one');
  });
});

describe('the panel does not call a real model missing', () => {
  it('names only ids the catalogue neither lists nor covers', () => {
    const known = new Set([
      'synthetic/syn:small:text',
      'openrouter/free',
      'ollama/*',
      'ollama-cloud/*',
    ]);
    expect(unknownModels('openrouter/free|synthetic/syn:small:text', known)).toEqual([]);
    // A wildcard covers every id under it: the gateway routes it without
    // listing it one by one.
    expect(unknownModels('ollama/qwen3.8:27b', known)).toEqual([]);
    expect(unknownModels('ollama-cloud/llama-4:70b', known)).toEqual([]);
    // Only an id that is neither named nor covered is reported.
    expect(unknownModels('openrouter/free|ghost/model', known)).toEqual(['ghost/model']);
  });

  it('stays silent while the catalogue is unknown or still loading', () => {
    // No catalogue at all: the panel has no evidence, so it makes no claim.
    expect(unknownModels('anything/at-all', null)).toEqual([]);
    // A surface is checked by counting what it expands to, not by membership.
    expect(unknownModels('groq/*', new Set(['openrouter/free']))).toEqual([]);
    // An id with its own endpoint is not expected in the shared catalogue.
    expect(unknownModels('local-model', new Set(['openrouter/free']), new Set(['local-model']))).toEqual([]);
  });

  it('reads the three chains with the same rule', () => {
    const known = new Set(['a/one', 'a/two']);
    const chains = ['a/one|b/two', 'a/two,a/one', 'a/one|b/two|b/three'];
    expect(chains.map((spec) => unknownModels(spec, known))).toEqual([
      ['b/two'],
      [],
      ['b/two', 'b/three'],
    ]);
  });
});
