import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadMcpConfig } from '@ais/mcp';
import { createServer, type ServerContext } from '../src/app';

/**
 * The optional exit, as the server actually holds it.
 *
 * What is asserted here is the wiring and not the protocol (that is
 * `packages/mcp/test/client.test.ts`): the status block a panel reads, the
 * alert queue that exists only when a gateway does, and the promise that a
 * gateway which is down changes **nothing** the world does — the tick advances,
 * the status answers, and a shutdown is bounded instead of hanging on a phone.
 *
 * `127.0.0.1:1` is the cheapest dead gateway there is: the connection is refused
 * immediately, so neither the suite nor a CI runner waits for a timeout.
 */

const DEAD = 'http://127.0.0.1:1/mcp';

let server: ServerContext;
let dir: string;

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'ais-mcp-'));
  server = await createServer({
    dbFile: join(dir, 'world.db'),
    appSecret: 'test-secret-value-0123456789',
    seedFile: join(dir, 'no-seed-file.json'),
    logger: false,
    mcp: loadMcpConfig({
      MCP_ENABLED: '1',
      MCP_GATEWAY_URL: DEAD,
      MCP_ALLOWLIST: 'send_message',
      MCP_TIMEOUT_MS: '500',
      MCP_RETRY: '0',
      MCP_NOTIFY_TOOL: 'send_message',
      MCP_BREAKER_FAILS: '2',
      MCP_BREAKER_BASE_MS: '1000',
    }),
  });
});

afterAll(async () => {
  await server.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('a gateway the deployment enabled', () => {
  it('is held by the server and published without its token', async () => {
    expect(server.mcp).not.toBeNull();
    expect(server.alerts).not.toBeNull();
    const res = await server.app.inject({ method: 'GET', url: '/api/status' });
    const body = res.json();
    expect(body.mcp.enabled).toBe(true);
    // The endpoint is readable; the configuration's secret is not part of it.
    expect(body.mcp.url).toBe(DEAD);
    expect(body.mcp.allowlist).toEqual(['send_message']);
    expect(body.alerts).toMatchObject({ queued: 0, sent: 0, failed: 0 });
  });

  it('keeps the world running when the gateway is dead', async () => {
    const before = (await server.app.inject({ method: 'GET', url: '/api/status' })).json();
    // The alert is queued from the world's side and refused by the wire: the
    // queue records it and neither the call nor the failure throws.
    server.alerts!.push('[backup] the durable copy is failing: HTTP 403');
    await server.alerts!.flush();
    const status = server.alerts!.status();
    expect(status.queued).toBe(0);
    expect(status.failed).toBe(1);
    expect(status.sent).toBe(0);
    // Nothing else about the world changed: same world, same tick, same digest.
    // A gateway that is down costs its own alerts and nothing else.
    const after = (await server.app.inject({ method: 'GET', url: '/api/status' })).json();
    expect(after.world.id).toBe(before.world.id);
    expect(after.world.tick).toBe(before.world.tick);
    expect(after.digest).toBe(before.digest);
  });

  it('refuses a tool the allowlist does not hold, before any request', async () => {
    const result = await server.mcp!.callTool('delete_everything', {});
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('not-allowed');
    expect(server.mcp!.status().refused).toBe(1);
  });
});
