/**
 * The model gateway as a property of the *deployment*, not of a world.
 *
 * The constitution asks for two things this file exists to keep apart:
 *
 *  - the configuration is shared by every world, present and future, because a
 *    world does not own the network it thinks over. It lives in `settings`,
 *    which has no world column, so a world created tomorrow inherits it;
 *  - the key is a secret. It is stored encrypted with a key derived from
 *    `APP_SECRET` (the same mechanism as the TOTP secrets) and is never returned
 *    by an API: the panel shows where it comes from and the last four characters.
 *
 * The environment stays the fallback: a deployment that has never opened the
 * panel behaves exactly as its `.env` says.
 */

import {
  composeLlmConfig, overridesFromEnv, validateChain,
  type LlmConfig, type LlmOverrides,
} from '@ais/llm';
import { decryptSecret, encryptSecret } from './auth';
import type { Store } from './db';

export const LLM_CONFIG_KEY = 'llm.config';
export const LLM_SECRET_KEY = 'llm.secret';

export interface LlmSecrets {
  /** The gateway key; empty means the will cannot speak. */
  apiKey: string;
  /**
   * Keys that belong to an endpoint rather than to one model id, by base URL.
   * A provider is an address with one key: every model living behind it is
   * addressed with that key, including the models added after the key was
   * written. `''` is a key of its own — "this endpoint is called without one".
   */
  endpoints: Record<string, string>;
  /** Keys of one model id, which is how `.env`'s `LLM_MODEL_CONFIG` speaks. */
  models: Record<string, string>;
}

export interface LlmRuntime {
  overrides: LlmOverrides;
  secrets: LlmSecrets;
  config: LlmConfig;
}

function envModelKeys(env: NodeJS.ProcessEnv): Record<string, string> {
  if (!env.LLM_MODEL_CONFIG) return {};
  try {
    const parsed = JSON.parse(env.LLM_MODEL_CONFIG) as Record<string, { apiKey?: string }>;
    const out: Record<string, string> = {};
    for (const [id, model] of Object.entries(parsed || {})) {
      if (model && typeof model.apiKey === 'string') out[id] = model.apiKey;
    }
    return out;
  } catch {
    return {};
  }
}

function readSecrets(store: Store, encKey: Buffer, env: NodeJS.ProcessEnv): LlmSecrets {
  const raw = store.getSetting(LLM_SECRET_KEY);
  let saved: Partial<LlmSecrets> = {};
  if (raw) {
    try {
      const plain = decryptSecret(raw, encKey);
      if (plain) saved = JSON.parse(plain) as Partial<LlmSecrets>;
    } catch {
      /* an unreadable secret is an absent secret, never a crash on boot */
    }
  }
  return {
    apiKey: typeof saved.apiKey === 'string' ? saved.apiKey : (env.LITELLM_API_KEY || ''),
    endpoints: { ...(saved.endpoints || {}) },
    models: { ...envModelKeys(env), ...(saved.models || {}) },
  };
}

/** The configuration a running server must use: env defaults, then saved overrides. */
export function loadLlmRuntime(store: Store, encKey: Buffer, env: NodeJS.ProcessEnv = process.env): LlmRuntime {
  const defaults = overridesFromEnv(env);
  let saved: Partial<LlmOverrides> | null = null;
  const raw = store.getSetting(LLM_CONFIG_KEY);
  if (raw) {
    try {
      saved = JSON.parse(raw) as Partial<LlmOverrides>;
    } catch {
      saved = null;
    }
  }
  const overrides: LlmOverrides = {
    ...defaults,
    ...(saved || {}),
    // Headers and per-model endpoints are additive: a saved map must not erase
    // what the deployment wrote, and the admin edits exactly what it sees.
    headers: { ...defaults.headers, ...(saved?.headers || {}) },
    models: { ...defaults.models, ...(saved?.models || {}) },
  };
  const secrets = readSecrets(store, encKey, env);
  return {
    overrides,
    secrets,
    config: composeLlmConfig(overrides, secrets.apiKey, secrets.models, secrets.endpoints),
  };
}

export function saveLlmRuntime(store: Store, encKey: Buffer, overrides: LlmOverrides, secrets: LlmSecrets): void {
  store.setSetting(LLM_CONFIG_KEY, JSON.stringify(overrides));
  store.setSetting(LLM_SECRET_KEY, encryptSecret(JSON.stringify(secrets), encKey));
}

/** The chains are what makes the world speak: a typo is refused where it is typed. */
export function validateOverrides(
  overrides: Pick<LlmOverrides, 'chain' | 'fastChain' | 'visionChain'>,
): string | null {
  for (const [name, spec] of [
    ['primary', overrides.chain],
    ['fast', overrides.fastChain],
    ['vision', overrides.visionChain],
  ] as const) {
    const verdict = validateChain(spec);
    if (!verdict.ok) return `${name} chain: ${verdict.error}`;
  }
  return null;
}
