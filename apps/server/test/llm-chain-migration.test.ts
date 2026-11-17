import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CHAIN, DEFAULT_FAST_CHAIN, DEFAULT_VISION_CHAIN } from '@ais/llm';
import { Store } from '../src/db';
import { deriveKey } from '../src/auth';
import { LLM_CONFIG_KEY, loadLlmRuntime } from '../src/llm-settings';

/**
 * The chains are configuration, and the constitution has rewritten them more
 * than once. A deployment that saved one of the older shapes must come up on the
 * current one **once**, without an operator retyping it, and without the
 * migration ever touching a chain the operator wrote themselves.
 */
const OLD_FOUR_IN_ONE = 'openrouter/free|ollama-cloud/*|groq/*|gemini/*,synthetic/syn:small:text';
const OLD_GPT4FREE = 'openrouter/free|ollama-cloud/*|groq/*,gpt4free/auto|gpt4free/free,synthetic/syn:small:text';

function store(): { db: Store; file: string } {
  const file = join(mkdtempSync(join(tmpdir(), 'ais-chain-migration-')), 'world.db');
  return { db: new Store(file), file };
}

const key = deriveKey('a-test-secret-value-0123456789');

describe('a chain a previous session wrote', () => {
  it('comes up on the chain this session ships, and stays there', () => {
    const { db, file } = store();
    db.setSetting(LLM_CONFIG_KEY, JSON.stringify({
      chain: OLD_FOUR_IN_ONE,
      fastChain: OLD_GPT4FREE,
      visionChain: 'openrouter/free|ollama-cloud/*|groq/*,synthetic/syn:small:vision',
    }));
    const runtime = loadLlmRuntime(db, key, {});
    expect(runtime.overrides.chain).toBe(DEFAULT_CHAIN);
    expect(runtime.overrides.fastChain).toBe(DEFAULT_FAST_CHAIN);
    expect(runtime.overrides.visionChain).toBe(DEFAULT_VISION_CHAIN);
    // The migration is written down, not repeated: a second boot reads the new
    // rule and has nothing left to rewrite.
    const reread = new Store(file);
    expect(JSON.parse(reread.getSetting(LLM_CONFIG_KEY)!).fastChain).toBe(DEFAULT_FAST_CHAIN);
  });

  it('gives the fast chain its own last word back, and leaves the world its two', () => {
    // The interregnum: the migration of the older shape copied the world's chain
    // into the fast one, so a line of chat was allowed to end at a vision model.
    // A dialogue line is waited for by a person; the world's chain keeps both.
    const { db } = store();
    db.setSetting(LLM_CONFIG_KEY, JSON.stringify({
      chain: DEFAULT_CHAIN,
      fastChain: DEFAULT_CHAIN,
      visionChain: DEFAULT_VISION_CHAIN,
    }));
    const runtime = loadLlmRuntime(db, key, {});
    expect(runtime.overrides.fastChain).toBe(DEFAULT_FAST_CHAIN);
    expect(runtime.overrides.chain).toBe(DEFAULT_CHAIN);
  });

  it('never rewrites a chain an operator wrote themselves', () => {
    const mine = 'openrouter/free,my-own-surface/*,synthetic/syn:small:text';
    const { db } = store();
    db.setSetting(LLM_CONFIG_KEY, JSON.stringify({
      chain: mine,
      fastChain: mine,
      visionChain: mine,
    }));
    const runtime = loadLlmRuntime(db, key, {});
    expect(runtime.overrides.chain).toBe(mine);
    expect(runtime.overrides.fastChain).toBe(mine);
    expect(runtime.overrides.visionChain).toBe(mine);
  });
});
