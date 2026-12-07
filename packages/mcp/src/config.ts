/**
 * The MCP gateway: what this deployment is allowed to ask it, and nothing else.
 *
 * The game must be **identical with the gateway off** (constitution, §"MCP
 * gateway"): every capability reached through it is optional, lives outside the
 * tick, and has a deterministic fallback on this side of the wire. That is why
 * the whole package is inert by default — `MCP_ENABLED` is `0` and the
 * allowlist is empty — and why nothing here names a tool the world depends on.
 *
 * Three rules are encoded in this file rather than in the caller:
 *
 * - **The allowlist is the tool set.** A tool whose name is not in
 *   `MCP_ALLOWLIST` is refused *before* a request is made, so a compromised or
 *   misconfigured gateway cannot be asked for something the operator never
 *   approved. An empty list allows nothing.
 * - **A token is a secret, not state.** `MCP_GATEWAY_TOKEN` is read from the
 *   environment and never written into a snapshot, a log line or `/api/status`
 *   (see `safeUrl`: even the URL is stripped of credential and query parts
 *   before it is shown).
 * - **An act is not a fact.** `tools/list` may be cached and retried; a
 *   `tools/call` may not. Sending a message twice because a connection dropped
 *   is exactly the kind of silent duplication the world cannot see.
 *
 * Every threshold is a documented parameter with a default, a range and a
 * meaning, and lives in the environment like every other budget of the engine
 * (see README §3 and `.env.example`).
 */

export interface McpConfig {
  /** The gateway may be used at all. Off by default: the game is whole without it. */
  enabled: boolean;
  /** The streamable-HTTP endpoint of the MCP gateway, including its path. */
  url: string;
  /** Sent as `Authorization: Bearer …` when non-empty. Never shown, never logged. */
  token: string;
  /** One request may take this long before it is aborted. */
  timeoutMs: number;
  /** The tool names this deployment may call. Empty means none. */
  allowlist: string[];
  /** How many extra attempts a *read* (`tools/list`, `initialize`) earns. */
  retries: number;
  /** Consecutive transport failures that open the breaker. */
  breakerFails: number;
  /** The first sentence of an open breaker, doubling on every re-opening. */
  breakerBaseMs: number;
  /** The ceiling of that sentence. */
  breakerMaxMs: number;
  /** How long a *fact* (`tools/list`) stays cached. An act is never cached. */
  cacheMs: number;
  /** The tool a notification goes through. Configured, never guessed twice. */
  notifyTool: string;
  /** The shortest real interval between two alerts with the same text. */
  alertCooldownMs: number;
}

/**
 * Where the gateway listens when nobody says otherwise.
 *
 * The constitution names `127.0.0.1:8813` for a gateway running beside the
 * server; the deployed gateway lives on another host, so the deployment sets
 * `MCP_GATEWAY_URL` to its published endpoint. The path is part of the URL
 * because a gateway may be mounted anywhere, and guessing one here would be a
 * hardcoded deployment detail.
 */
const DEFAULT_URL = 'http://127.0.0.1:8813/mcp';

function num(raw: string | undefined, fallback: number, min: number, max: number): number {
  if (raw == null || raw.trim() === '') return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function flag(raw: string | undefined, fallback: boolean): boolean {
  if (raw == null || raw.trim() === '') return fallback;
  return /^(1|true|yes|on)$/i.test(raw.trim());
}

/** The tool names of an allowlist spec: comma-separated, trimmed, de-duplicated. */
export function allowlistOf(spec: string | undefined): string[] {
  if (!spec) return [];
  const seen = new Set<string>();
  for (const part of spec.split(',')) {
    const name = part.trim();
    if (name) seen.add(name);
  }
  return [...seen];
}

/**
 * The URL as a person may see it: no credentials, no query, no fragment.
 *
 * A gateway URL is a deployment address, and a deployment that carries its
 * token in `?token=` (some do) must not have that token read back out of a
 * status panel or a screenshot.
 */
export function safeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.username = '';
    parsed.password = '';
    parsed.search = '';
    parsed.hash = '';
    return parsed.toString();
  } catch {
    return '';
  }
}

export function loadMcpConfig(env: NodeJS.ProcessEnv = process.env): McpConfig {
  const url = (env.MCP_GATEWAY_URL || DEFAULT_URL).trim();
  const allowlist = allowlistOf(env.MCP_ALLOWLIST);
  return {
    // A gateway with no address is not a gateway: `MCP_ENABLED=1` alone must not
    // produce a client that fails on every call.
    enabled: flag(env.MCP_ENABLED, false) && url.length > 0,
    url,
    token: (env.MCP_GATEWAY_TOKEN || '').trim(),
    timeoutMs: num(env.MCP_TIMEOUT_MS, 5_000, 250, 120_000),
    allowlist,
    retries: Math.trunc(num(env.MCP_RETRY, 1, 0, 5)),
    breakerFails: Math.trunc(num(env.MCP_BREAKER_FAILS, 2, 1, 20)),
    breakerBaseMs: num(env.MCP_BREAKER_BASE_MS, 30_000, 1_000, 3_600_000),
    breakerMaxMs: num(env.MCP_BREAKER_MAX_MS, 300_000, 1_000, 3_600_000),
    cacheMs: num(env.MCP_CACHE_MS, 60_000, 0, 86_400_000),
    notifyTool: (env.MCP_NOTIFY_TOOL || 'send_message').trim(),
    alertCooldownMs: num(env.MCP_ALERT_COOLDOWN_MS, 21_600_000, 0, 86_400_000),
  };
}

/** Is this deployment able to talk to a gateway at all? */
export function mcpConfigured(config: McpConfig): boolean {
  return config.enabled && config.url.length > 0;
}

/** A configuration that is off, for a caller that must still hold an object. */
export function disabledMcpConfig(env: NodeJS.ProcessEnv = process.env): McpConfig {
  return { ...loadMcpConfig(env), enabled: false };
}
