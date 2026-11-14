import { describe, expect, it } from 'vitest';
import { unknownModels } from '../src/ui/llm-chain';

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
