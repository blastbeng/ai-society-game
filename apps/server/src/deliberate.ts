/**
 * The will of the band, outside the tick.
 *
 * The rule this file exists to keep: **the world never waits on a model**. The
 * ticker calls `maybe()` and does not await it; the answer, when it comes,
 * becomes an *intention* on one body and a **journal entry** in the snapshot.
 * If the chain is slow, broken or empty, nothing is written and the reflex layer
 * goes on being the body — which is why the game is identical with the gateway
 * off.
 *
 * The deliberation is one body, one question, one answer: a small deterministic
 * observation of that body's state (built from state it already has, including
 * what it perceived at its last look) and a validated choice among the primitive
 * actions the body layer already implements.
 *
 * A journal entry is state: it is what replay reads instead of a network. So an
 * identical seed plus an identical journal is an identical world, and the state
 * hash covers it (the journal lives in `SimState`).
 */

import { BODY } from '@ais/world';
// The will lives behind its own entry point so that the browser bundle never
// carries the validator (zod) for a decision that is made on the server.
import { observe, parseIntention, willPrompt, type Intention } from '@ais/world/will';
import { LlmClient, jsonFromText, type LlmMetrics } from '@ais/llm';
import type { WorldRuntime } from './sim';

/** One answered deliberation, as it is persisted and replayed. */
export interface JournalEntry {
  tick: number;
  bodyId: string;
  model: string;
  latencyMs: number;
  via: 'network' | 'cache';
  /** The normalized observation the model was given: replay reads this, not the world. */
  input: unknown;
  /** The raw answer. Kept because validation can be audited, never parsed again. */
  answer: string;
  intention: Intention | null;
  accepted: boolean;
  /** Why an answer was refused: `schema`, `half-a-place`, `too-far`, … */
  reason: string | null;
}

export interface WillStatus {
  /** A client exists and has a key: the engine is allowed to ask. */
  enabled: boolean;
  /** The last time the world asked, in simulated minutes; null if it never has. */
  lastAskTick: number | null;
  inFlight: boolean;
  asked: number;
  accepted: number;
  refused: number;
  lastError: string | null;
  journal: number;
  cadenceMinutes: number;
  llm: LlmMetrics;
}

export interface DeliberatorOptions {
  client?: LlmClient | null;
  cadenceMinutes?: number;
}

export class Deliberator {
  private readonly client: LlmClient | null;
  private readonly cadence: number;
  private lastAskTick: number | null = null;
  private inFlight = false;
  private cursor = 0;
  private asked = 0;
  private accepted = 0;
  private refused = 0;
  private lastError: string | null = null;

  constructor(opts: DeliberatorOptions = {}) {
    this.client = opts.client ?? null;
    this.cadence = opts.cadenceMinutes ?? BODY.WILL_TICK_MINUTES;
  }

  get enabled(): boolean {
    return !!this.client?.enabled;
  }

  status(journal: number): WillStatus {
    return {
      enabled: this.enabled,
      lastAskTick: this.lastAskTick,
      inFlight: this.inFlight,
      asked: this.asked,
      accepted: this.accepted,
      refused: this.refused,
      lastError: this.lastError,
      journal,
      cadenceMinutes: this.cadence,
      llm: this.client
        ? this.client.metrics()
        : {
          enabled: false, chain: [], calls: 0, ok: 0, failed: 0, cacheHits: 0, skippedWildcards: 0,
          budgetWindow: 0, breaker: 'closed', breakerUntil: 0, lastModel: null, lastError: null, models: {},
        },
    };
  }

  /**
   * Ask, if it is time and nobody is waiting on an answer. Returns immediately:
   * the ticker must not be held by a model.
   */
  maybe(rt: WorldRuntime): Promise<void> | null {
    if (!this.client?.enabled || this.inFlight) return null;
    const tick = rt.row.tick;
    if (this.lastAskTick != null && tick - this.lastAskTick < this.cadence) return null;
    const living = rt.sim.bodies.filter((b) => !b.cause);
    if (!living.length) return null;
    // One body per turn, in the band's own order: every body gets its turn and
    // no body is asked twice before the others have been asked once.
    const body = living[this.cursor % living.length];
    this.cursor++;
    this.lastAskTick = tick;
    this.inFlight = true;
    // The caller is the ticker and it does not await this: the world keeps
    // going whether or not a model ever answers.
    return this.ask(rt, body.id, tick).finally(() => { this.inFlight = false; });
  }

  private async ask(rt: WorldRuntime, bodyId: string, tick: number): Promise<void> {
    const body = rt.sim.bodies.find((b) => b.id === bodyId);
    if (!body || body.cause) return;
    this.asked++;
    try {
      const input = observe(rt.bodyWorld, body, tick);
      const prompt = willPrompt(input);
      const completion = await this.client!.complete(
        [{ role: 'system', content: prompt.system }, { role: 'user', content: prompt.user }],
        { json: true },
      );
      const verdict = parseIntention(jsonFromText(completion.content), { tick, x: body.x, y: body.y });
      const entry: JournalEntry = {
        tick,
        bodyId,
        model: completion.model,
        latencyMs: completion.latencyMs,
        via: completion.via,
        input,
        // The whole answer: the journal is state, and a replay must be able to
        // read exactly what was used.
        answer: completion.content,
        intention: verdict.intention,
        accepted: verdict.intention != null,
        reason: verdict.reason,
      };
      // The world may have moved on while the model was thinking: a body that
      // died is not given an intention, and an intention is stamped with the
      // tick it was *asked* at, so replay remains honest about the delay.
      const current = rt.sim.bodies.find((b) => b.id === bodyId);
      if (current && !current.cause && verdict.intention) {
        current.intent = verdict.intention;
        this.accepted++;
      } else if (verdict.intention) {
        entry.accepted = false;
        entry.reason = 'body-gone';
        this.refused++;
      } else {
        this.refused++;
      }
      rt.sim.journal.push(entry);
      this.lastError = null;
    } catch (err) {
      // No journal entry: no answer was used, so nothing happened. The body's
      // own reflexes are the fallback, and they cost the world nothing.
      this.lastError = err instanceof Error ? err.message.slice(0, 240) : String(err);
    }
  }
}
