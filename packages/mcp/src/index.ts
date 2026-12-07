/**
 * The MCP gateway, as this game may use it: a client and its configuration.
 *
 * Nothing in this package knows about the world. It speaks the protocol, keeps
 * a session, scores the gateway's health and refuses tools the operator did not
 * allow; what a call *means* is decided by the caller, outside the tick. With
 * the gateway off every method answers `{ ok: false, reason: 'disabled' }` and
 * the game is identical to one that never heard of it.
 */

export {
  allowlistOf,
  disabledMcpConfig,
  loadMcpConfig,
  mcpConfigured,
  safeUrl,
  type McpConfig,
} from './config';
export {
  McpClient,
  describeMcp,
  stableKey,
  type BreakerState,
  type McpClientOptions,
  type McpFailure,
  type McpFailureReason,
  type McpOk,
  type McpResult,
  type McpStatus,
} from './client';
