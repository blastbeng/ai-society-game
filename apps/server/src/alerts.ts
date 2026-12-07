/**
 * Admin alerts: the world telling the person who keeps it that something is
 * wrong — without ever making the world wait for the telling.
 *
 * The constitution asks for an admin alert through the MCP gateway (Telegram
 * notifications), and it also forbids an MCP call inside the tick. Those two
 * are compatible only if the simulation never sees the call: a caller **pushes**
 * a line (synchronous, a few microseconds) and a separate clock **flushes** the
 * queue later, off the tick, over the network. This class is that queue and
 * that clock, and nothing else.
 *
 * Four rules, each one a failure that would otherwise be silent:
 *
 * - **One line per episode.** The backup retries an upload for hours; a phone
 *   that buzzes every forty seconds is a phone that gets muted. A line whose
 *   text was already sent within `MCP_ALERT_COOLDOWN_MS` is suppressed, and the
 *   caller is told so in the status.
 * - **A bounded queue is a telemetry budget.** The world holds at most
 *   `ALERT_BACKLOG` lines; a gateway that is down for a day costs the oldest
 *   alerts and never grows the heap. It bounds *messages*, never state.
 * - **Nothing is retried behind the caller's back.** A timed-out notification
 *   may already have been delivered, so it is dropped rather than sent twice —
 *   the same rule the client applies to an act.
 * - **No secret reaches the channel.** Every line passes `redact` on the way in:
 *   a URL with a token, an `Authorization` value or a `key=…` pair is stripped,
 *   because a log line is a copy of the world that leaves the machine.
 *
 * With the gateway off there is no `AdminAlerts` at all: the server writes the
 * same lines to its own log and the game is identical.
 */

import type { McpResult } from '@ais/mcp';

/** What this class needs from the client: one act, and its status. */
export interface NotifySink {
  notify(text: string): Promise<McpResult>;
}

export interface AlertStatus {
  /** Lines waiting for the next flush. */
  queued: number;
  /** Lines the gateway accepted since boot. */
  sent: number;
  /** Lines the gateway (or the wire) refused. */
  failed: number;
  /** Lines the queue could not hold, or that were not retried after a failure. */
  dropped: number;
  /** Lines suppressed because the same text was already sent recently. */
  suppressed: number;
  lastSentAt: number | null;
  lastError: string | null;
}

export interface AlertOptions {
  client: NotifySink;
  /** How long the same line stays quiet after it was sent once. */
  cooldownMs?: number;
  /** How often the queue is offered to the gateway, in real milliseconds. */
  flushMs?: number;
  /** How many lines may wait at once. A budget of messages, not of state. */
  backlogMax?: number;
  now?: () => number;
  log?: (line: string) => void;
}

/** The same line stays quiet for six hours unless the deployment says otherwise. */
const DEFAULT_COOLDOWN_MS = 21_600_000;
const DEFAULT_FLUSH_MS = 2_000;
const DEFAULT_BACKLOG = 32;

/**
 * Remove what must never leave the machine.
 *
 * Deliberately blunt: a false positive (a path that happens to contain `key=`)
 * costs a less readable alert, while a false negative costs a credential.
 */
export function redact(text: string): string {
  return text
    // userinfo in a URL: scheme://user:password@host -> scheme://host
    .replace(/([a-z][a-z0-9+.-]*:\/\/)[^/@\s]+@/gi, '$1')
    // Authorization headers pasted into an error, in any case
    .replace(/\b(authorization|bearer)\s*[:=]?\s*[A-Za-z0-9._~+/=-]{8,}/gi, '$1 …')
    // key=value pairs whose name says it is a secret
    .replace(/\b([a-z0-9_.-]*(?:token|secret|password|passwd|api[_-]?key|access[_-]?key)[a-z0-9_.-]*)\s*[:=]\s*[^\s,;&"']+/gi, '$1=…')
    // A long opaque blob is treated as a credential even with no label on it.
    .replace(/\b[A-Za-z0-9_-]{40,}\b/g, '…');
}

export class AdminAlerts {
  private readonly client: NotifySink;
  private readonly cooldownMs: number;
  private readonly flushMs: number;
  private readonly backlogMax: number;
  private readonly now: () => number;
  private readonly log: (line: string) => void;

  private readonly queue: string[] = [];
  /** Which lines are already waiting: a duplicate offered twice is still one line. */
  private readonly waiting = new Set<string>();
  /** When each distinct line was last sent; pruned as the cooldown expires. */
  private readonly sentAt = new Map<string, number>();

  private sent = 0;
  private failed = 0;
  private dropped = 0;
  private suppressed = 0;
  private lastSentAt: number | null = null;
  private lastError: string | null = null;
  private flushing = false;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(opts: AlertOptions) {
    this.client = opts.client;
    this.cooldownMs = Math.max(0, opts.cooldownMs ?? DEFAULT_COOLDOWN_MS);
    this.flushMs = Math.max(250, opts.flushMs ?? DEFAULT_FLUSH_MS);
    this.backlogMax = Math.max(1, opts.backlogMax ?? DEFAULT_BACKLOG);
    this.now = opts.now ?? Date.now;
    this.log = opts.log ?? (() => { /* the caller has a logger */ });
  }

  /**
   * Offer a line. Synchronous by design: the caller is a timer or a save, and
   * whatever it is doing must not wait for a phone.
   */
  push(line: string): void {
    const text = redact(line).trim();
    if (!text) return;
    const now = this.now();
    const last = this.sentAt.get(text);
    if (last != null && now - last < this.cooldownMs) {
      this.suppressed += 1;
      return;
    }
    // Two pushes of the same line before a flush are one line: the caller may
    // be a retry loop, and the channel is a phone.
    if (this.waiting.has(text)) {
      this.suppressed += 1;
      return;
    }
    if (this.queue.length >= this.backlogMax) {
      // The world is louder than the channel: the line refused is the one being
      // offered, the queue keeps describing how it got here, and the count says
      // how much was lost.
      this.dropped += 1;
      return;
    }
    this.queue.push(text);
    this.waiting.add(text);
  }

  /** Start the clock that drains the queue. Returns the stop function. */
  start(): () => void {
    if (this.timer) return () => this.stop();
    this.timer = setInterval(() => {
      void this.flush();
    }, this.flushMs);
    // The alert clock must not be the reason the process stays alive.
    this.timer.unref?.();
    return () => this.stop();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /**
   * Send what is queued, one line at a time, and forget it.
   *
   * A failure is not put back: the gateway may have delivered the message
   * before the answer was lost, and a duplicate alert is worse than a lost one.
   * The status says how many went and how many did not.
   */
  async flush(): Promise<void> {
    if (this.flushing) return;
    this.flushing = true;
    try {
      while (this.queue.length) {
        const line = this.queue.shift()!;
        this.waiting.delete(line);
        const result = await this.client.notify(line);
        if (result.ok) {
          const at = this.now();
          this.sent += 1;
          this.lastSentAt = at;
          this.sentAt.set(line, at);
          this.prune();
        } else {
          this.failed += 1;
          this.lastError = `${result.reason}: ${result.detail}`.slice(0, 300);
          this.log(`[alerts] not delivered (${result.reason}): ${result.detail}`);
        }
      }
    } finally {
      this.flushing = false;
    }
  }

  status(): AlertStatus {
    return {
      queued: this.queue.length,
      sent: this.sent,
      failed: this.failed,
      dropped: this.dropped,
      suppressed: this.suppressed,
      lastSentAt: this.lastSentAt,
      lastError: this.lastError,
    };
  }

  /** Forget the cooldown records of lines that may be sent again. */
  private prune(): void {
    if (this.sentAt.size < 64) return;
    const now = this.now();
    for (const [text, at] of this.sentAt) {
      if (now - at >= this.cooldownMs) this.sentAt.delete(text);
    }
  }
}
