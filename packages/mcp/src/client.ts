/**
 * A client of the MCP gateway, over its **streamable-HTTP** transport.
 *
 * The protocol is the one every MCP server speaks: a JSON-RPC 2.0 message is
 * POSTed to the endpoint, the answer comes back either as `application/json`
 * or as a `text/event-stream` whose `data:` lines carry the same messages, and
 * the server may hand out a `Mcp-Session-Id` on `initialize` that every later
 * request must carry. This module implements exactly that, plus the four
 * guards the constitution asks of a network exit: a timeout, a retry budget for
 * reads, a circuit breaker with half-open re-entry, and a local allowlist.
 *
 * Three boundaries are deliberate, and each one has a reason:
 *
 * 1. **The allowlist is checked before the wire.** A tool the operator did not
 *    list is refused locally (`not-allowed`) and no request is made. The world
 *    can call a gateway that answers with anything; it cannot be talked into
 *    calling a tool nobody approved.
 * 2. **An act is never retried and never cached; a fact is both.** A dropped
 *    connection in the middle of `tools/call` may have delivered the request
 *    already, and a second attempt would send the message twice — a duplicate
 *    the world has no way to notice. `tools/list` and `initialize` are safe to
 *    repeat and to cache (`MCP_CACHE_MS`), and that is where `MCP_RETRY` applies.
 * 3. **Nothing blocks the caller.** Every method is a promise; the server calls
 *    it from a timer outside the tick, never from the simulation, and the
 *    client itself has no timer that drives the world.
 *
 * Failures are *values*, not exceptions: a caller gets `{ ok: false, reason }`
 * and decides what its deterministic fallback is. That is what makes "the game
 * is identical with the gateway off" a property rather than a promise.
 */

import { z } from 'zod';
import { allowlistOf, loadMcpConfig, safeUrl, type McpConfig } from './config';

/** Why a call did not produce a usable answer. */
export type McpFailureReason =
  | 'disabled'
  | 'not-allowed'
  | 'breaker-open'
  | 'timeout'
  | 'network'
  | 'http'
  | 'protocol'
  | 'tool-error';

export interface McpOk {
  ok: true;
  tool: string;
  /** The text the tool returned, joined line by line. */
  text: string;
  /** Milliseconds spent on the request (0 for a cached answer). */
  ms: number;
  cached: boolean;
}

export interface McpFailure {
  ok: false;
  tool: string;
  reason: McpFailureReason;
  /** A short, secret-free description for a log line or a status panel. */
  detail: string;
  /** The HTTP status, when the failure came from one. */
  status?: number;
  ms: number;
}

export type McpResult = McpOk | McpFailure;

export type BreakerState = 'off' | 'closed' | 'open' | 'half-open';

export interface McpStatus {
  /** The gateway may be used at all. */
  enabled: boolean;
  /** The endpoint, stripped of credentials and query. */
  url: string;
  /** Tool names this deployment may call. */
  allowlist: string[];
  state: BreakerState;
  /** Requests sent since boot (retries included). */
  calls: number;
  /** Answers that came back, an error reported by a tool included. */
  answered: number;
  /** Requests refused by the allowlist, before the wire. */
  refused: number;
  /** Requests that failed after the wire (transport, HTTP, protocol, timeout). */
  failed: number;
  /** Answers served from the fact cache. */
  cacheHits: number;
  /** Extra attempts spent on reads. */
  retries: number;
  /** When the breaker may be probed again, in epoch ms (0 when closed). */
  breakerUntil: number;
  /** A session id was negotiated. */
  session: boolean;
  /** The last failure, secret-free. */
  lastError: string | null;
  /** Epoch ms of the last request and of the last usable answer. */
  lastCallAt: number | null;
  lastOkAt: number | null;
}

export interface McpClientOptions {
  config?: McpConfig;
  /** Injected in tests; the process's own `fetch` otherwise. */
  fetchImpl?: typeof fetch;
  /** The wall clock, injected so the breaker can be tested without waiting. */
  now?: () => number;
  /** 0..1, injected for the same reason. */
  jitter?: () => number;
  log?: (line: string) => void;
}

const rpcError = z.object({ code: z.number(), message: z.string() });
const rpcEnvelope = z.object({
  jsonrpc: z.literal('2.0'),
  id: z.union([z.number(), z.string()]).optional(),
  result: z.unknown().optional(),
  error: rpcError.optional(),
});
const initializeResult = z.object({
  protocolVersion: z.string(),
  serverInfo: z.object({ name: z.string().optional(), version: z.string().optional() }).passthrough().optional(),
  capabilities: z.record(z.unknown()).optional(),
}).passthrough();
const contentItem = z.object({ type: z.string() }).passthrough();
const callResult = z.object({
  content: z.array(contentItem).optional(),
  isError: z.boolean().optional(),
  structuredContent: z.unknown().optional(),
}).passthrough();
const toolsResult = z.object({
  tools: z.array(z.object({ name: z.string() }).passthrough()),
  nextCursor: z.string().optional(),
}).passthrough();

/** A stable key for an argument bag: the same call is the same cache entry. */
export function stableKey(tool: string, args: unknown): string {
  const walk = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(walk);
    if (value && typeof value === 'object') {
      const out: Record<string, unknown> = {};
      for (const key of Object.keys(value as Record<string, unknown>).sort()) {
        out[key] = walk((value as Record<string, unknown>)[key]);
      }
      return out;
    }
    return value;
  };
  return `${tool}:${JSON.stringify(walk(args))}`;
}

/** The text of a `tools/call` result, line by line. */
function textOf(result: z.infer<typeof callResult>): string {
  const lines: string[] = [];
  for (const item of result.content ?? []) {
    // The schema pins `type` and leaves the rest of a content block open: a text
    // block carries `text`, an image one `data`, and a gateway may add its own.
    const block = item as unknown as { type?: unknown; text?: unknown };
    if (block.type === 'text' && typeof block.text === 'string') {
      lines.push(block.text);
    }
  }
  if (!lines.length && result.structuredContent !== undefined) {
    lines.push(JSON.stringify(result.structuredContent));
  }
  return lines.join('\n');
}

/** One answer off the wire. */
type Wire =
  | { ok: true; result: unknown; sessionId: string | null }
  | { ok: false; reason: McpFailureReason; detail: string; status?: number };

export class McpClient {
  private readonly config: McpConfig;
  private readonly fetchImpl: typeof fetch;
  private readonly now: () => number;
  private readonly jitter: () => number;
  private readonly log: (line: string) => void;

  /** JSON-RPC ids are a counter: two answers can never be confused. */
  private nextId = 1;
  private sessionId: string | null = null;
  private protocolVersion: string | null = null;
  /** The handshake, once: concurrent first calls share it. */
  private handshake: Promise<void> | null = null;
  /** The last handshake failure, so a caller can report it as a value. */
  private handshakeError: McpFailure | null = null;

  private calls = 0;
  private answered = 0;
  private refused = 0;
  private failed = 0;
  private cacheHits = 0;
  private retries = 0;
  private breakerUntil = 0;
  private consecutiveFails = 0;
  /** How many times the breaker has been opened; the wait doubles on each. */
  private opens = 0;
  private probing = false;
  private halfOpenSuccesses = 0;
  private lastError: string | null = null;
  private lastCallAt: number | null = null;
  private lastOkAt: number | null = null;
  private readonly cache = new Map<string, { text: string; expiresAt: number }>();

  constructor(opts: McpClientOptions = {}) {
    this.config = opts.config ?? loadMcpConfig();
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.now = opts.now ?? Date.now;
    this.jitter = opts.jitter ?? Math.random;
    this.log = opts.log ?? (() => { /* quiet unless the caller has a logger */ });
  }

  /** The configuration, without the token. */
  get endpoint(): { url: string; allowlist: string[] } {
    return { url: safeUrl(this.config.url), allowlist: this.config.allowlist.slice() };
  }

  status(): McpStatus {
    return {
      enabled: this.config.enabled,
      url: safeUrl(this.config.url),
      allowlist: this.config.allowlist.slice(),
      state: this.state(),
      calls: this.calls,
      answered: this.answered,
      refused: this.refused,
      failed: this.failed,
      cacheHits: this.cacheHits,
      retries: this.retries,
      breakerUntil: this.breakerUntil,
      session: this.sessionId != null,
      lastError: this.lastError,
      lastCallAt: this.lastCallAt,
      lastOkAt: this.lastOkAt,
    };
  }

  /** The breaker's state, read from the clocks and never written by a reader. */
  state(): BreakerState {
    if (!this.config.enabled) return 'off';
    const now = this.now();
    if (this.breakerUntil > now) return 'open';
    if (this.breakerUntil > 0) return 'half-open';
    return 'closed';
  }

  /** Whether the deployment may call this tool at all. */
  may(tool: string): boolean {
    return this.config.allowlist.includes(tool);
  }

  /**
   * The gateway's catalogue.
   *
   * A **fact**: cached for `MCP_CACHE_MS`, retried `MCP_RETRY` times, and the
   * one way an operator can discover the real tool names an allowlist must
   * hold. Never used to decide what the world may call — that is the allowlist.
   */
  async listTools(opts: { cache?: boolean } = {}): Promise<McpResult> {
    const tool = 'tools/list';
    if (!this.config.enabled) return this.failure(tool, 'disabled', 'the gateway is off', 0);
    const useCache = opts.cache !== false && this.config.cacheMs > 0;
    const key = stableKey(tool, {});
    if (useCache) {
      const hit = this.cache.get(key);
      if (hit && hit.expiresAt > this.now()) {
        this.cacheHits += 1;
        return { ok: true, tool, text: hit.text, ms: 0, cached: true };
      }
      if (hit) this.cache.delete(key);
    }
    const started = this.now();
    const gate = this.enter(tool);
    if (gate) return gate;
    const ready = await this.ready(tool);
    if (ready) return ready;
    const answer = await this.request('tools/list', {}, tool, this.config.retries);
    if (!answer.ok) return answer.failure;
    const parsed = toolsResult.safeParse(answer.result);
    if (!parsed.success) return this.settle(tool, this.failure(tool, 'protocol', 'the catalogue did not match the protocol', this.now() - started));
    const text = parsed.data.tools.map((entry) => entry.name).join('\n');
    this.succeed();
    if (useCache) this.cache.set(key, { text, expiresAt: this.now() + this.config.cacheMs });
    return { ok: true, tool, text, ms: this.now() - started, cached: false };
  }

  /**
   * Call one tool.
   *
   * The allowlist is checked here, on this side, before a byte leaves the
   * process. `cache` is opt-in and must only ever be set for a **fact**: an act
   * that is answered from a cache is an act that did not happen.
   */
  async callTool(tool: string, args: Record<string, unknown> = {}, opts: { cache?: boolean } = {}): Promise<McpResult> {
    if (!this.config.enabled) return this.failure(tool, 'disabled', 'the gateway is off', 0);
    if (!this.may(tool)) {
      this.refused += 1;
      return this.failure(tool, 'not-allowed', `the allowlist does not hold "${tool}"`, 0);
    }
    const useCache = opts.cache === true && this.config.cacheMs > 0;
    const key = stableKey(tool, args);
    if (useCache) {
      const hit = this.cache.get(key);
      if (hit && hit.expiresAt > this.now()) {
        this.cacheHits += 1;
        return { ok: true, tool, text: hit.text, ms: 0, cached: true };
      }
      if (hit) this.cache.delete(key);
    }
    const started = this.now();
    const gate = this.enter(tool);
    if (gate) return gate;
    const ready = await this.ready(tool);
    if (ready) return ready;
    // An act is sent once, whatever `MCP_RETRY` says: a second attempt after a
    // dropped connection may deliver the message twice.
    const answer = await this.request('tools/call', { name: tool, arguments: args }, tool, 0);
    if (!answer.ok) return answer.failure;
    const parsed = callResult.safeParse(answer.result);
    if (!parsed.success) return this.settle(tool, this.failure(tool, 'protocol', 'the result did not match the protocol', this.now() - started));
    const text = textOf(parsed.data);
    // The gateway answered, and that is what the breaker scores — even when the
    // tool's own answer is a refusal. A broken tool is not a sick gateway.
    this.succeed();
    if (parsed.data.isError) {
      return this.failure(tool, 'tool-error', text.slice(0, 300) || 'the tool reported an error', this.now() - started);
    }
    if (useCache) this.cache.set(key, { text, expiresAt: this.now() + this.config.cacheMs });
    return { ok: true, tool, text, ms: this.now() - started, cached: false };
  }

  /** A one-to-one notification through the configured tool (admin alerts). */
  async notify(text: string): Promise<McpResult> {
    return this.callTool(this.config.notifyTool, { text });
  }

  /**
   * Say goodbye: a session the gateway offered is best closed by the client.
   * A failure here is not a failure of anything the world did — it is dropped.
   */
  async close(): Promise<void> {
    if (!this.config.enabled || this.sessionId == null) return;
    try {
      await this.fetchImpl(this.config.url, {
        method: 'DELETE',
        headers: this.headers(),
        signal: AbortSignal.timeout(this.config.timeoutMs),
      });
    } catch {
      /* a gateway that cannot be reached to say goodbye is already gone */
    } finally {
      this.sessionId = null;
    }
  }

  // ---------------------------------------------------------------------------
  // The wire
  // ---------------------------------------------------------------------------

  /**
   * Make sure a session exists, or give the caller the failure as a value.
   *
   * A handshake is a *read*, so it is retried with the same budget as
   * `tools/list`; a gateway that was restarting answers on the second attempt.
   */
  private async ready(tool: string): Promise<McpFailure | null> {
    if (this.sessionId != null && this.protocolVersion != null) return null;
    if (!this.handshake) {
      this.handshakeError = null;
      this.handshake = this.handshakeOnce().finally(() => {
        this.handshake = null;
      });
    }
    try {
      await this.handshake;
    } catch {
      return this.handshakeError ?? this.failure(tool, 'protocol', 'the handshake failed', 0);
    }
    return null;
  }

  private async handshakeOnce(): Promise<void> {
    let last: McpFailure | null = null;
    const attempts = Math.max(0, this.config.retries) + 1;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      if (attempt > 0) this.retries += 1;
      const started = this.now();
      const id = this.nextId++;
      const wire = await this.post({
        jsonrpc: '2.0',
        id,
        method: 'initialize',
        params: {
          protocolVersion: '2025-06-18',
          capabilities: {},
          clientInfo: { name: 'ai-society-game', version: '0.1.0' },
        },
      }, id);
      if (!wire.ok) {
        last = this.failure('initialize', wire.reason, wire.detail, this.now() - started, wire.status);
        const repeatable = wire.reason === 'timeout' || wire.reason === 'network'
          || (wire.reason === 'http' && (wire.status ?? 0) >= 500);
        if (!repeatable) break;
        continue;
      }
      const parsed = initializeResult.safeParse(wire.result);
      if (!parsed.success) {
        last = this.failure('initialize', 'protocol', 'the handshake did not match the protocol', this.now() - started);
        break;
      }
      this.protocolVersion = parsed.data.protocolVersion;
      if (wire.sessionId) this.sessionId = wire.sessionId;
      // The notification has no id and expects no body; a failure to send it is
      // not a failed handshake (the session is already usable).
      await this.post({ jsonrpc: '2.0', method: 'notifications/initialized' }, null);
      return;
    }
    this.handshakeError = last ?? this.failure('initialize', 'protocol', 'the handshake failed', 0);
    this.fail(this.handshakeError);
    throw new Error(this.handshakeError.detail);
  }

  /** One JSON-RPC request, with the read-only retry budget applied. */
  private async request(
    method: string,
    params: Record<string, unknown>,
    tool: string,
    retries: number,
  ): Promise<{ ok: true; result: unknown } | { ok: false; failure: McpFailure }> {
    let last: McpFailure | null = null;
    const attempts = Math.max(0, retries) + 1;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      if (attempt > 0) this.retries += 1;
      const started = this.now();
      const id = this.nextId++;
      const wire = await this.post({ jsonrpc: '2.0', id, method, params }, id);
      if (wire.ok) return { ok: true, result: wire.result };
      last = this.failure(tool, wire.reason, wire.detail, this.now() - started, wire.status);
      const repeatable = wire.reason === 'timeout' || wire.reason === 'network'
        || (wire.reason === 'http' && (wire.status ?? 0) >= 500);
      if (!repeatable) break;
    }
    const failure = last ?? this.failure(tool, 'network', 'no attempt was made', 0);
    this.fail(failure);
    return { ok: false, failure };
  }

  /** A single POST, parsed as JSON or as an SSE stream of JSON-RPC messages. */
  private async post(body: Record<string, unknown>, expectedId: number | null): Promise<Wire> {
    this.calls += 1;
    this.lastCallAt = this.now();
    const controller = new AbortController();
    let timedOut = false;
    const timer = this.config.timeoutMs > 0
      ? setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, this.config.timeoutMs)
      : null;
    try {
      const res = await this.fetchImpl(this.config.url, {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      const sessionId = res.headers.get('mcp-session-id');
      if (res.status === 202 || res.status === 204) {
        // A notification was accepted: no answer is expected.
        return { ok: true, result: null, sessionId };
      }
      if (!res.ok) {
        return { ok: false, reason: 'http', detail: `HTTP ${res.status}`, status: res.status };
      }
      if (expectedId == null) {
        // A notification answered with a body nobody needs: drain and drop it.
        await res.text();
        return { ok: true, result: null, sessionId };
      }
      const type = (res.headers.get('content-type') || '').toLowerCase();
      const text = await res.text();
      const messages: unknown[] = [];
      if (type.includes('text/event-stream')) {
        for (const block of text.split(/\r?\n\r?\n/)) {
          const data = block
            .split(/\r?\n/)
            .filter((line) => line.startsWith('data:'))
            .map((line) => line.slice(5).trimStart())
            .join('\n');
          if (!data.trim()) continue;
          try {
            messages.push(JSON.parse(data));
          } catch {
            return { ok: false, reason: 'protocol', detail: 'an event carried no JSON' };
          }
        }
      } else if (text.trim()) {
        try {
          messages.push(JSON.parse(text));
        } catch {
          return { ok: false, reason: 'protocol', detail: 'the answer was not JSON' };
        }
      }
      for (const raw of messages) {
        const parsed = rpcEnvelope.safeParse(raw);
        if (!parsed.success) continue;
        const envelope = parsed.data;
        if (envelope.id !== expectedId) continue;
        if (envelope.error) {
          return {
            ok: false,
            reason: 'protocol',
            detail: `rpc ${envelope.error.code}: ${envelope.error.message.slice(0, 200)}`,
          };
        }
        return { ok: true, result: envelope.result, sessionId };
      }
      return { ok: false, reason: 'protocol', detail: 'no answer for this request' };
    } catch (err) {
      if (timedOut) return { ok: false, reason: 'timeout', detail: `no answer in ${this.config.timeoutMs} ms` };
      const said = err instanceof Error ? err.message : String(err);
      return { ok: false, reason: 'network', detail: said.slice(0, 200) };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  private headers(): Record<string, string> {
    const headers: Record<string, string> = {
      'content-type': 'application/json',
      // A streamable-HTTP client must accept both shapes, because the server
      // chooses which one it answers with.
      accept: 'application/json, text/event-stream',
    };
    if (this.config.token) headers.authorization = `Bearer ${this.config.token}`;
    if (this.sessionId) headers['mcp-session-id'] = this.sessionId;
    if (this.protocolVersion) headers['mcp-protocol-version'] = this.protocolVersion;
    return headers;
  }

  // ---------------------------------------------------------------------------
  // The breaker, and the facts around it
  // ---------------------------------------------------------------------------

  /** Whether this call may proceed, or the refusal it gets instead. */
  private enter(tool: string): McpFailure | null {
    const state = this.state();
    if (state === 'open') {
      return this.failure(tool, 'breaker-open', `the gateway is rested until ${this.breakerUntil}`, 0);
    }
    if (state === 'half-open') {
      if (this.probing) return this.failure(tool, 'breaker-open', 'a probe is already in flight', 0);
      this.probing = true;
    }
    return null;
  }

  /** An answer arrived: the breaker counts it, and half-open needs two. */
  private succeed(): void {
    this.answered += 1;
    this.lastOkAt = this.now();
    this.consecutiveFails = 0;
    this.lastError = null;
    if (this.state() === 'half-open') {
      this.halfOpenSuccesses += 1;
      this.probing = false;
      if (this.halfOpenSuccesses >= 2) this.closeBreaker();
      return;
    }
    this.probing = false;
    this.opens = 0;
  }

  /** Score a failure that came back as a value (and was already counted). */
  private settle(tool: string, failure: McpFailure): McpFailure {
    this.fail(failure);
    return failure;
  }

  private fail(failure: McpFailure): void {
    if (failure.reason === 'not-allowed' || failure.reason === 'disabled' || failure.reason === 'tool-error') return;
    this.failed += 1;
    this.lastError = `${failure.reason}: ${failure.detail}`;
    this.consecutiveFails += 1;
    this.probing = false;
    if (this.consecutiveFails >= this.config.breakerFails) this.openBreaker();
  }

  private openBreaker(): void {
    this.opens += 1;
    const raw = Math.min(this.config.breakerMaxMs, this.config.breakerBaseMs * 2 ** (this.opens - 1));
    // Jitter keeps a fleet of clients from probing in lockstep after an outage.
    const wait = Math.max(this.config.breakerBaseMs, Math.round(raw * (1 + 0.2 * this.jitter())));
    this.breakerUntil = this.now() + wait;
    this.halfOpenSuccesses = 0;
    this.consecutiveFails = 0;
    this.log(`[mcp] the gateway is rested for ${wait} ms (opening ${this.opens})`);
  }

  private closeBreaker(): void {
    this.breakerUntil = 0;
    this.opens = 0;
    this.consecutiveFails = 0;
    this.halfOpenSuccesses = 0;
    this.probing = false;
  }

  private failure(tool: string, reason: McpFailureReason, detail: string, ms: number, status?: number): McpFailure {
    return { ok: false, tool, reason, detail, ...(status != null ? { status } : {}), ms };
  }
}

/** The configuration as one string, for a log line that never carries the token. */
export function describeMcp(config: McpConfig): string {
  return `mcp ${config.enabled ? 'on' : 'off'} ${safeUrl(config.url)} tools=${allowlistOf(config.allowlist.join(',')).join('|') || '—'}`;
}
