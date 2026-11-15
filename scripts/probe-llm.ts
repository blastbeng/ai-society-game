/**
 * Are the models answering? One command, with the deployment's own configuration.
 *
 *   npx tsx scripts/probe-llm.ts                 # the config the server uses
 *   npx tsx scripts/probe-llm.ts --models 8      # also ask 8 ids of each surface
 *   npx tsx scripts/probe-llm.ts --chain fast --ask "say ok"
 *
 * It reads `data/world.db` exactly as the server does (the panel's saved config
 * wins over `.env`, the key is the encrypted one), then asks the chains through
 * the shipped client — so what it prints is what a chat or a deliberation meets,
 * not what a `.env` says. Exit code 1 when the chain that was asked cannot answer.
 *
 * The reason this exists: "the NPC chat does not answer" and "the chain is
 * broken" look identical from the outside, and on this deployment they were two
 * different facts — a token budget too small for a reasoning model, and a queue
 * that answered a sentence with "empty answer" while a healthy model waited.
 */
import { readFileSync } from 'node:fs';
import { existsSync } from 'node:fs';
import { LlmClient, LlmUnavailable, loadLlmConfig, type ChainName } from '@ais/llm';
import { Store, loadAppSecret } from '../apps/server/src/db';
import { deriveKey } from '../apps/server/src/auth';
import { loadLlmRuntime } from '../apps/server/src/llm-settings';

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
const flag = (name: string): boolean => process.argv.includes(`--${name}`);

/**
 * `.env` is where a deployment puts the key. A script has no Vite and no Docker,
 * so it reads the file itself — never a secret printed, only what it resolves to.
 */
function loadEnvFile(path = '.env'): void {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    const [, name, raw] = match;
    if (process.env[name] != null) continue;
    process.env[name] = raw.trim().replace(/^['"]|['"]$/g, '');
  }
}

loadEnvFile();

const dataDir = arg('data', 'data');
const dbFile = arg('db', `${dataDir}/world.db`);
const wanted = arg('chain', 'fast');
const ask = arg('ask', 'Answer with one short sentence: are you there?');
const models = Number(arg('models', '0'));
const asJson = flag('json');

interface ConfigSource {
  label: string;
  client: LlmClient;
  close: () => void;
}

/** The configuration the *server* would use; the environment is the fallback. */
function build(): ConfigSource {
  if (existsSync(dbFile)) {
    const store = new Store(dbFile);
    const appSecret = process.env.APP_SECRET || loadAppSecret(dataDir);
    const runtime = loadLlmRuntime(store, deriveKey(`${appSecret}:totp`));
    store.close?.();
    return { label: `saved settings + ${dbFile}`, client: new LlmClient(runtime.config, { env: process.env }), close: () => undefined };
  }
  return { label: 'environment only (no database)', client: new LlmClient(loadLlmConfig(process.env)), close: () => undefined };
}

const chains: ChainName[] = wanted === 'all' ? ['primary', 'fast', 'vision'] : [wanted as ChainName];

const out: string[] = [];
const say = (line = ''): void => {
  out.push(line);
  if (!asJson) console.log(line);
};

async function main(): Promise<number> {
  const source = build();
  const client = source.client;
  const summary = client.summary();
  const metrics = client.metrics();

  say(`configuration: ${source.label}`);
  say(`  gateway     ${summary.baseUrl}`);
  say(`  key         ${summary.apiKeySet ? `set (${summary.apiKeyMasked})` : 'MISSING — nothing can answer'}`);
  say(`  timeout     ${summary.timeoutMs} ms per attempt · deadline ${metrics.deadlineMs} ms per question`);
  say(`  budget      ${summary.budgetPerMinute}/min (fast may spend ${metrics.budgetCap.fast}, the rest ${metrics.budgetCap.other})`);
  say(`  room        ${summary.maxTokens} tokens, ${metrics.reasoningFloor} when a model is cut off mid-thought`);
  say(`  chains      primary ${summary.chain.map((g) => g.join('|')).join(', ')}`);
  say(`              fast    ${summary.fastChain.map((g) => g.join('|')).join(', ')}`);
  say(`              vision  ${summary.visionChain.map((g) => g.join('|')).join(', ')}`);

  const catalogue = await client.catalogue();
  say();
  say(`catalogue: ${catalogue.models.length} ids, ${catalogue.chat.length} chat, ${catalogue.vision.length} vision`
    + `${catalogue.error ? ` — ${catalogue.error}` : ''}${catalogue.warming ? ' (warming: the list is still loading)' : ''}`);

  let failed = 0;
  for (const name of chains) {
    const generated = await client.expandedChain(name);
    const ids = generated.flat();
    say();
    say(`${name} chain as a request generates it: ${generated.map((g) => `[${g.join(', ') || '—'}]`).join(' → ')}`);
    if (ids.length === 0) {
      say('  nothing to ask: the surfaces match no id the gateway serves');
      failed++;
      continue;
    }
    const started = Date.now();
    try {
      const answer = await client.complete(
        [{ role: 'user', content: ask }],
        { chain: name, maxTokens: name === 'fast' ? 320 : undefined },
      );
      const text = answer.content.replace(/\s+/g, ' ').slice(0, 160);
      say(`  ANSWERED by ${answer.model} in ${Date.now() - started} ms${answer.via === 'cache' ? ' (from cache)' : ''}: ${text}`);
    } catch (err) {
      failed++;
      const code = err instanceof LlmUnavailable ? err.code : 'unknown';
      const tried = err instanceof LlmUnavailable ? err.tried : [];
      const reasons = err instanceof LlmUnavailable ? err.reasons : [String(err)];
      say(`  NO ANSWER (${code}) after ${Date.now() - started} ms; asked ${tried.length} of ${ids.length}: ${tried.join(', ') || '—'}`);
      for (const reason of reasons.slice(0, 8)) say(`    · ${reason}`);
    }
  }

  if (models > 0) {
    say();
    say(`one request per model (up to ${models} per surface):`);
    const generated = await client.expandedChain(chains[chains.length - 1]);
    const seen = new Set<string>();
    for (const group of generated) {
      for (const id of group) {
        if (seen.has(id) || seen.size >= models) continue;
        seen.add(id);
        const result = await client.probe(id, { maxTokens: 320 });
        say(`  ${result.ok ? 'ok  ' : 'FAIL'} ${id.padEnd(42)} ${String(result.latencyMs).padStart(6)} ms`
          + `${result.ok ? `  “${String(result.answer ?? '').replace(/\s+/g, ' ').slice(0, 60)}”` : `  ${String(result.error ?? '').slice(0, 120)}`}`);
      }
    }
  }

  // One named id, on demand: the question "is the last word of the chain
  // alive?" is the one that matters when a chat answers with a reflex.
  const named = arg('model', '').split(',').map((id) => id.trim()).filter(Boolean);
  if (named.length > 0) {
    say();
    say('one request per named id:');
    for (const id of named) {
      const result = await client.probe(id, { maxTokens: 320 });
      if (!result.ok) failed++;
      say(`  ${result.ok ? 'ok  ' : 'FAIL'} ${id.padEnd(42)} ${String(result.latencyMs).padStart(6)} ms`
        + `${result.ok ? `  “${String(result.answer ?? '').replace(/\s+/g, ' ').slice(0, 60)}”` : `  ${String(result.error ?? '').slice(0, 120)}`}`);
    }
  }

  const after = client.metrics();
  say();
  say(`after: ${after.calls} calls, ${after.ok} ok, ${after.failed} failed, ${after.cacheHits} cached, ${after.budgetWindow} in the last minute`);
  say(`  breaker ${after.breaker}${after.breakerUntil ? ` until ${new Date(after.breakerUntil).toISOString()}` : ''}`
    + `${after.lastError ? ` · last error: ${after.lastError.slice(0, 160)}` : ''}`);
  const benched = Object.entries(after.models).filter(([, h]) => h.blacklistedUntil > Date.now());
  say(`  benched models: ${benched.length ? benched.map(([id, h]) => `${id} (${Math.round((h.blacklistedUntil - Date.now()) / 1000)} s)`).join(', ') : 'none'}`);
  const refused = after.refusedSurfaces.filter((r) => r.until > Date.now());
  say(`  refused surfaces: ${refused.length ? refused.map((r) => `${r.surface} (${r.reason})`).join(', ') : 'none'}`);

  if (asJson) console.log(JSON.stringify({ lines: out, metrics: after }, null, 2));
  return failed === 0 ? 0 : 1;
}

main().then((code) => process.exit(code)).catch((err) => {
  console.error(err);
  process.exit(1);
});
