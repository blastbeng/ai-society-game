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
import { LlmClient, LlmUnavailable, jsonFromText, loadLlmConfig, type ChainName } from '@ais/llm';
import { POLICY, labelWorldBatch } from '@ais/world';
import { curationObservation, curationPrompt, parseCuration } from '@ais/world/will';
import { sampleId, type PolicyRecord } from '@ais/policy';
import { Store, loadAppSecret } from '../apps/server/src/db';
import { partsToState } from '../apps/server/src/sim';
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

/**
 * The configuration the *server* would use; the environment is the fallback.
 *
 * The database is opened through the **read-only door** (`StoreOptions.readOnly`):
 * a probe asks a world a question, it does not enter it. Opened the ordinary way
 * it ran the migration and the bootstrap of whatever file it was pointed at, and
 * the file it is pointed at by default is the deployment's own `data/world.db` —
 * so a diagnostic could create an account in the live world. Nothing here writes:
 * with `query_only` on, SQLite refuses the attempt.
 */
function build(): ConfigSource {
  if (existsSync(dbFile)) {
    try {
      const store = new Store(dbFile, undefined, { readOnly: true });
      // `loadAppSecret` takes the file, not the directory it lives in: given a
      // directory it tried to write the secret over `data/`.
      const appSecret = process.env.APP_SECRET || loadAppSecret(`${dataDir}/app.secret`);
      const runtime = loadLlmRuntime(store, deriveKey(`${appSecret}:totp`));
      store.close();
      return { label: `saved settings + ${dbFile} (read-only)`, client: new LlmClient(runtime.config, { env: process.env }), close: () => undefined };
    } catch (err) {
      // A world being written by a live server refuses a read-only handle on some
      // filesystems. That is a reason to fall back, never a reason to open it for
      // writing: the probe says what it could not read and goes on with `.env`.
      console.log(`(the saved settings could not be read: ${(err as Error).message} — using the environment)`);
    }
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

  /**
   * The question the world actually asks its chain, asked once from the state it
   * would be asked about. "The chain is up" and "the chain can answer *this*" are
   * two different facts: a curation prompt was refused by every model while the
   * same chain was answering intentions four seconds later, because the room the
   * answer needed had been left at the deployment default. Only the real prompt,
   * from the real pool, tells them apart.
   */
  if (flag('curate')) {
    say();
    say('the curation question, from the state on disk:');
    const worldId = arg('world', 'society');
    // Read-only again: the world is asked about, not entered (see `build`).
    const store = existsSync(dbFile) ? new Store(dbFile, undefined, { readOnly: true }) : null;
    const row = store?.getWorld(worldId) ?? null;
    if (!store || !row) {
      say(`  no world "${worldId}" in ${dbFile}: nothing to ask about`);
      failed++;
    } else {
      // A world saved since session 182 keeps its state in `world_parts`, one
      // row per member; one written before that is a single document.
      const parts = store.readWorldParts(worldId);
      const state = (parts.length ? partsToState(parts) : JSON.parse(row.sim_state || '{}')) as { policy?: PolicyRecord };
      const rec = state.policy;
      if (!rec || !Array.isArray(rec.pool) || rec.pool.length === 0) {
        say('  this world has no policy pool yet: the question would be about nothing');
      } else {
        const tick = row.tick;
        const reflex = labelWorldBatch(rec, tick);
        const obs = curationObservation(rec, tick, reflex);
        const prompt = curationPrompt(obs);
        say(`  world ${worldId} at tick ${Math.round(tick)}: pool ${rec.pool.length}, `
          + `asked about ${obs.candidates.length}, reflex picks ${reflex.picks.length}`);
        say(`  question: ${prompt.system.length + prompt.user.length} chars `
          + `(system ${prompt.system.length}, user ${prompt.user.length}), room ${POLICY.CURATE_MAX_TOKENS} tokens`);
        const started = Date.now();
        try {
          const answer = await client.complete(
            [{ role: 'system', content: prompt.system }, { role: 'user', content: prompt.user }],
            { json: true, maxTokens: POLICY.CURATE_MAX_TOKENS },
          );
          say(`  ANSWERED by ${answer.model} in ${Date.now() - started} ms: `
            + `${answer.content.replace(/\s+/g, ' ').slice(0, 240)}`);
          const ids = new Set(rec.pool.map(sampleId));
          const verdict = parseCuration(jsonFromText(answer.content), {
            tick,
            by: answer.model,
            ids,
            batch: POLICY.BATCH,
            creditMin: POLICY.CREDIT_MIN,
            creditMax: POLICY.CREDIT_MAX,
          });
          if (verdict.curation) {
            const picked = verdict.curation.picks;
            say(`  ACCEPTED: ${picked.length} lives chosen by the model, `
              + `credit ${Math.min(...picked.map((p) => p.credit))}..${Math.max(...picked.map((p) => p.credit))}, `
              + `because “${verdict.curation.because.slice(0, 100)}”`);
          } else {
            failed++;
            say(`  REFUSED by the validator: ${verdict.reason}`);
          }
        } catch (err) {
          failed++;
          const tried = err instanceof LlmUnavailable ? err.tried : [];
          const reasons = err instanceof LlmUnavailable ? err.reasons : [String(err)];
          say(`  NO ANSWER after ${Date.now() - started} ms; asked ${tried.length}: ${tried.join(', ') || '—'}`);
          for (const reason of reasons.slice(0, 8)) say(`    · ${reason}`);
        }
      }
    }
    store?.close?.();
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
