/**
 * The gateway client, against a stub that speaks the protocol.
 *
 * These tests are the *contract* of the optional exit: what happens when the
 * gateway is off, when a tool is not allowed, when the answer arrives as SSE
 * instead of JSON, when the tool refuses, when the wire is slow or sick, and
 * when the same fact is asked twice. None of them needs the real gateway, and
 * none of them runs inside a tick — this package is never reached from one.
 */

import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { McpClient, allowlistOf, loadMcpConfig, safeUrl, type McpConfig } from '../src';

interface Seen {
  method: string;
  headers: IncomingMessage['headers'];
  body: Record<string, unknown>;
}

interface Stub {
  url: string;
  seen: Seen[];
  close: () => Promise<void>;
}

interface Behaviour {
  /** The JSON-RPC result for a method; `undefined` means "answer as the spec". */
  result?: (method: string, body: Record<string, unknown>, index: number) => { status?: number; json?: unknown; sse?: unknown; empty?: boolean };
  /** Adds the session header to the initialize answer. */
  session?: string;
  /** Never answers at all (the timeout test). */
  silent?: boolean;
}

function startGateway(behaviour: Behaviour = {}): Promise<Stub> {
  const seen: Seen[] = [];
  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    if (req.method === 'DELETE') {
      res.writeHead(204).end();
      return;
    }
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      let body: Record<string, unknown> = {};
      try {
        body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>;
      } catch {
        body = {};
      }
      const method = String(body.method ?? '');
      seen.push({ method, headers: req.headers, body });
      if (behaviour.silent) return;
      const index = seen.length - 1;
      const custom = behaviour.result?.(method, body, index);
      const status = custom?.status ?? 200;
      if (custom?.empty || method === 'notifications/initialized') {
        res.writeHead(202, custom?.empty ? {} : { 'content-type': 'application/json' });
        res.end();
        return;
      }
      let payload: unknown = custom?.json;
      if (payload === undefined && custom?.sse === undefined) {
        if (method === 'initialize') {
          payload = { jsonrpc: '2.0', id: body.id, result: { protocolVersion: '2025-06-18', serverInfo: { name: 'stub' }, capabilities: {} } };
        } else if (method === 'tools/list') {
          payload = { jsonrpc: '2.0', id: body.id, result: { tools: [{ name: 'send_message' }] } };
        } else {
          payload = { jsonrpc: '2.0', id: body.id, result: { content: [{ type: 'text', text: 'ok' }] } };
        }
      }
      const headers: Record<string, string> = {};
      if (method === 'initialize' && behaviour.session) headers['mcp-session-id'] = behaviour.session;
      if (custom?.sse !== undefined) {
        res.writeHead(status, { ...headers, 'content-type': 'text/event-stream' });
        const event = custom.sse;
        res.end(`event: message\ndata: ${JSON.stringify(event)}\n\n`);
        return;
      }
      res.writeHead(status, { ...headers, 'content-type': 'application/json' });
      res.end(JSON.stringify(custom?.json ?? payload));
    });
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      resolve({
        url: `http://127.0.0.1:${port}/mcp`,
        seen,
        close: () => new Promise<void>((done) => server.close(() => done())),
      });
    });
  });
}

function config(url: string, over: Record<string, string> = {}): McpConfig {
  return loadMcpConfig({
    MCP_ENABLED: '1',
    MCP_GATEWAY_URL: url,
    MCP_ALLOWLIST: 'send_message',
    MCP_TIMEOUT_MS: '2000',
    MCP_RETRY: '0',
    MCP_CACHE_MS: '60000',
    MCP_BREAKER_FAILS: '2',
    MCP_BREAKER_BASE_MS: '1000',
    MCP_BREAKER_MAX_MS: '60000',
    MCP_NOTIFY_TOOL: 'send_message',
    ...over,
  });
}

let open: Stub | null = null;
afterEach(async () => {
  if (open) await open.close();
  open = null;
});

describe('configuration', () => {
  it('is off by default and needs both a flag and an address', () => {
    expect(loadMcpConfig({}).enabled).toBe(false);
    expect(loadMcpConfig({ MCP_ENABLED: '1' }).enabled).toBe(true);
    expect(loadMcpConfig({ MCP_ENABLED: '0', MCP_GATEWAY_URL: 'http://x/mcp' }).enabled).toBe(false);
    expect(loadMcpConfig({ MCP_ENABLED: '1', MCP_GATEWAY_URL: '   ' }).enabled).toBe(false);
  });

  it('reads the allowlist as a set and never as a list of guesses', () => {
    expect(allowlistOf(' a, b ,,a,, c ')).toEqual(['a', 'b', 'c']);
    expect(allowlistOf('')).toEqual([]);
  });

  it('shows a URL without its credentials or its query', () => {
    expect(safeUrl('http://user:pass@host:8813/mcp?token=abc#x')).toBe('http://host:8813/mcp');
    expect(safeUrl('not a url')).toBe('');
  });
});

describe('the gateway off', () => {
  it('answers every call as disabled, without a socket', async () => {
    const client = new McpClient({ config: loadMcpConfig({ MCP_ENABLED: '0' }) });
    const call = await client.callTool('send_message', { text: 'hi' });
    const list = await client.listTools();
    expect(call.ok).toBe(false);
    expect(list.ok).toBe(false);
    if (!call.ok) expect(call.reason).toBe('disabled');
    expect(client.status().calls).toBe(0);
    expect(client.status().state).toBe('off');
  });
});

describe('the allowlist', () => {
  it('refuses a tool it does not hold before any request', async () => {
    open = await startGateway();
    const client = new McpClient({ config: config(open.url) });
    const result = await client.callTool('delete_everything', {});
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('not-allowed');
    expect(open.seen.length).toBe(0);
    expect(client.status().refused).toBe(1);
  });
});

describe('the protocol', () => {
  it('handshakes once, keeps the session, and reads a JSON answer', async () => {
    open = await startGateway({ session: 'sess-1' });
    const client = new McpClient({ config: config(open.url) });
    const result = await client.callTool('send_message', { text: 'hello' });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.text).toBe('ok');
    // initialize, initialized, tools/call
    expect(open.seen.map((s) => s.method)).toEqual(['initialize', 'notifications/initialized', 'tools/call']);
    // The session the server handed out is carried back.
    expect(open.seen[2]?.headers['mcp-session-id']).toBe('sess-1');
    expect(client.status().session).toBe(true);
    // A second call reuses the same session: no second handshake.
    await client.callTool('send_message', { text: 'again' });
    expect(open.seen.filter((s) => s.method === 'initialize').length).toBe(1);
  });

  it('reads an answer that arrives as an event stream', async () => {
    open = await startGateway({
      result: (method, body) => (method === 'tools/call'
        ? { sse: { jsonrpc: '2.0', id: body.id, result: { content: [{ type: 'text', text: 'from the event stream' }] } } }
        : undefined),
    });
    const client = new McpClient({ config: config(open.url) });
    const result = await client.callTool('send_message', { text: 'hi' });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.text).toBe('from the event stream');
  });

  it('reports a tool that ran and refused as its own answer, not a sick gateway', async () => {
    open = await startGateway({
      result: (method, body) => (method === 'tools/call'
        ? { json: { jsonrpc: '2.0', id: body.id, result: { isError: true, content: [{ type: 'text', text: 'no chat' }] } } }
        : undefined),
    });
    const client = new McpClient({ config: config(open.url) });
    const result = await client.callTool('send_message', { text: 'hi' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('tool-error');
    expect(client.status().answered).toBe(1);
    expect(client.status().state).toBe('closed');
  });

  it('calls the configured notification tool', async () => {
    open = await startGateway();
    const client = new McpClient({ config: config(open.url) });
    await client.notify('a line');
    const call = open.seen.find((s) => s.method === 'tools/call');
    expect((call?.body.params as { name?: string })?.name).toBe('send_message');
    expect((call?.body.params as { arguments?: { text?: string } })?.arguments?.text).toBe('a line');
  });
});

describe('failure, retry and the breaker', () => {
  it('retries a read that the server failed, and never an act', async () => {
    // Counted per method, not by position on the wire: the handshake occupies
    // the first two requests, so "the second tools/list" is index 3 only until
    // the handshake changes shape.
    let lists = 0;
    open = await startGateway({
      result: (method) => {
        // The first tools/list is a 500; the retry answers normally.
        if (method === 'tools/list') {
          lists += 1;
          return lists === 1 ? { status: 500, json: { error: 'boom' } } : undefined;
        }
        if (method === 'tools/call') return { status: 500, json: { error: 'nope' } };
        return undefined;
      },
    });
    const client = new McpClient({ config: config(open.url, { MCP_RETRY: '1' }) });
    const list = await client.listTools({ cache: false });
    expect(list.ok).toBe(true);
    expect(client.status().retries).toBe(1);
    const before = open.seen.filter((s) => s.method === 'tools/call').length;
    const call = await client.callTool('send_message', { text: 'hi' });
    expect(call.ok).toBe(false);
    // One attempt only: an act is never sent twice because a connection dropped.
    expect(open.seen.filter((s) => s.method === 'tools/call').length - before).toBe(1);
  });

  it('times out, opens the breaker after two failures, then closes it on two probes', async () => {
    // One gateway that goes silent and, later, comes back: the state has to
    // follow the *same* client, or the half-open path is never exercised.
    const behaviour: Behaviour = { silent: true };
    open = await startGateway(behaviour);
    let clock = 1_000_000;
    const client = new McpClient({
      config: config(open.url, { MCP_TIMEOUT_MS: '40', MCP_BREAKER_BASE_MS: '1000' }),
      now: () => clock,
      jitter: () => 0,
    });
    const first = await client.callTool('send_message', { text: 'one' });
    expect(first.ok).toBe(false);
    if (!first.ok) expect(['timeout', 'network']).toContain(first.reason);
    const second = await client.callTool('send_message', { text: 'two' });
    expect(second.ok).toBe(false);
    expect(client.status().state).toBe('open');
    // While the breaker is open, no request leaves the process.
    const calls = client.status().calls;
    const refused = await client.callTool('send_message', { text: 'three' });
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.reason).toBe('breaker-open');
    expect(client.status().calls).toBe(calls);
    // The gateway is back. Past the sentence the breaker is half-open: the first
    // answer is only a probe, the second one closes it.
    behaviour.silent = false;
    clock += 1_001;
    expect(client.status().state).toBe('half-open');
    const probe = await client.callTool('send_message', { text: 'four' });
    expect(probe.ok).toBe(true);
    expect(client.status().state).toBe('half-open');
    const again = await client.callTool('send_message', { text: 'five' });
    expect(again.ok).toBe(true);
    expect(client.status().state).toBe('closed');
    expect(client.status().lastError).toBeNull();
  });
});

describe('the fact cache', () => {
  it('answers a repeated catalogue from the cache, and never a repeated call unless asked', async () => {
    open = await startGateway();
    const client = new McpClient({ config: config(open.url) });
    const a = await client.listTools();
    const b = await client.listTools();
    expect(a.ok && b.ok).toBe(true);
    if (b.ok) expect(b.cached).toBe(true);
    expect(open.seen.filter((s) => s.method === 'tools/list').length).toBe(1);
    expect(client.status().cacheHits).toBe(1);
    // An act is not cached, even with the same arguments. And an act is not
    // *offered* the cache either: `cache` is opt-in and must not be set here.
    await client.callTool('send_message', { text: 'same' });
    await client.callTool('send_message', { text: 'same' });
    expect(open.seen.filter((s) => s.method === 'tools/call').length).toBe(2);
  });

  it('can be bypassed for a catalogue read', async () => {
    open = await startGateway();
    const client = new McpClient({ config: config(open.url) });
    await client.listTools({ cache: false });
    await client.listTools({ cache: false });
    expect(open.seen.filter((s) => s.method === 'tools/list').length).toBe(2);
  });
});
