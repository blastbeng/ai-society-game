import { describe, expect, it } from 'vitest';
import type { McpResult } from '@ais/mcp';
import { AdminAlerts, redact } from '../src/alerts';

/**
 * The channel that tells the person who keeps the world that something is
 * wrong — proven without a phone and without a gateway.
 *
 * What is asserted is the part the constitution actually cares about: the
 * simulation **pushes** a line and never waits for it (the queue is synchronous
 * and the send happens on a clock of the owner), one episode is one message,
 * the queue is a budget of messages and not of state, a refused line is not
 * secretly retried (it may already have been delivered), and no secret ever
 * leaves the machine.
 */

/** Stands in for the gateway client: records the text, may refuse it. */
class Sink {
  readonly lines: string[] = [];
  fail = false;
  async notify(text: string): Promise<McpResult> {
    this.lines.push(text);
    if (this.fail) {
      return { ok: false, tool: 'send_message', reason: 'network', detail: 'the gateway is down', ms: 1 };
    }
    return { ok: true, tool: 'send_message', text: 'ok', ms: 1, cached: false };
  }
}

function make(over: { cooldownMs?: number; backlogMax?: number; flushMs?: number } = {}) {
  const sink = new Sink();
  const clock = { now: 1_700_000_000_000 };
  const alerts = new AdminAlerts({
    client: sink,
    cooldownMs: over.cooldownMs ?? 60_000,
    flushMs: over.flushMs ?? 250,
    backlogMax: over.backlogMax ?? 32,
    now: () => clock.now,
  });
  return { sink, clock, alerts };
}

/** Wait for a queue that drains off its own clock, without guessing a delay. */
async function until(done: () => boolean, timeoutMs = 5_000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (done()) return true;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return done();
}

describe('the alert queue', () => {
  it('takes a line without waiting for anything, and sends it later', async () => {
    const { sink, alerts } = make();
    const before = Date.now();
    alerts.push('[backup] the durable copy is failing: HTTP 403');
    // The push is synchronous and costs a few microseconds: it is reached from
    // the save clock, which must never wait for a network.
    // The proof is that nothing was sent, not a stopwatch: a synchronous wait on
    // a network would be seconds, and this is a save clock.
    expect(Date.now() - before).toBeLessThan(500);
    expect(sink.lines.length).toBe(0);
    expect(alerts.status().queued).toBe(1);
    await alerts.flush();
    expect(sink.lines).toEqual(['[backup] the durable copy is failing: HTTP 403']);
    expect(alerts.status()).toMatchObject({ queued: 0, sent: 1, failed: 0, dropped: 0 });
  });

  it('is one line per episode: the same text is quiet for the cooldown', async () => {
    const { sink, clock, alerts } = make({ cooldownMs: 60_000 });
    alerts.push('same line');
    alerts.push('same line');
    // Offered twice before a flush: still one line.
    expect(alerts.status().queued).toBe(1);
    expect(alerts.status().suppressed).toBe(1);
    await alerts.flush();
    alerts.push('same line');
    expect(alerts.status().queued).toBe(0);
    expect(alerts.status().suppressed).toBe(2);
    expect(sink.lines).toEqual(['same line']);
    // Past the cooldown the same line may be said again: a new episode is new.
    clock.now += 60_001;
    alerts.push('same line');
    await alerts.flush();
    expect(sink.lines).toEqual(['same line', 'same line']);
  });

  it('refuses to grow without bound, and says how many lines it lost', () => {
    const { alerts } = make({ backlogMax: 4 });
    for (let i = 0; i < 10; i += 1) alerts.push(`line ${i}`);
    // Bounded messages, never bounded state: the world is untouched, only the
    // channel is allowed to be smaller than the bad news.
    expect(alerts.status().queued).toBe(4);
    expect(alerts.status().dropped).toBe(6);
  });

  it('does not send a refused line twice, and does not silence it either', async () => {
    const { sink, alerts } = make();
    sink.fail = true;
    alerts.push('the world could not be saved');
    await alerts.flush();
    expect(sink.lines.length).toBe(1);
    // A timed-out notification may have been delivered: it is dropped, not
    // retried. The status keeps the count and the reason.
    expect(alerts.status()).toMatchObject({ queued: 0, sent: 0, failed: 1 });
    expect(alerts.status().lastError).toContain('network');
    // It never went out, so it was never made quiet: a later attempt is allowed.
    sink.fail = false;
    alerts.push('the world could not be saved');
    await alerts.flush();
    expect(sink.lines.length).toBe(2);
    expect(alerts.status()).toMatchObject({ sent: 1, failed: 1 });
  });

  it('drains its queue from its own clock, and stops when told', async () => {
    const { sink, alerts } = make({ flushMs: 250 });
    const stop = alerts.start();
    alerts.push('a storm is due');
    expect(await until(() => sink.lines.length === 1, 3_000)).toBe(true);
    stop();
    expect(alerts.status().sent).toBe(1);
  });
});

describe('what may leave the machine', () => {
  it('strips credentials from a URL, a header and a key pair', () => {
    // userinfo in an endpoint an error pasted back at us
    expect(redact('POST http://admin:sup3rs3cret@gw:8813/mcp failed')).toBe('POST http://gw:8813/mcp failed');
    // a bearer token, in either spelling
    expect(redact('authorization: Bearer abcdefghijklmnop')).not.toContain('abcdefghijklmnop');
    // a query or form parameter whose name says it is a secret
    expect(redact('GET /mcp?token=abc123&x=1')).toContain('token=…');
    expect(redact('config GATEWAY_TOKEN=abc123')).toContain('GATEWAY_TOKEN=…');
    expect(redact('api_key: abc123')).toContain('api_key=…');
    // a blob with no label at all is treated as one
    expect(redact('the token is s3cr3tvaluewithnospacesatallandverylong0123456789')).toContain('…');
  });

  it('never carries a secret into the channel', async () => {
    const { sink, alerts } = make();
    alerts.push('rclone failed for http://user:hunter2@gw:8813/mcp?token=topsecret');
    await alerts.flush();
    expect(sink.lines[0]).not.toContain('hunter2');
    expect(sink.lines[0]).not.toContain('topsecret');
  });

  it('drops an empty line instead of sending a blank message', async () => {
    const { sink, alerts } = make();
    alerts.push('   ');
    await alerts.flush();
    expect(sink.lines).toEqual([]);
    expect(alerts.status().queued).toBe(0);
  });
});
