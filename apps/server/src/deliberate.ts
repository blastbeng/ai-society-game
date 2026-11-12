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

import { BODY, ONTOLOGY, factsOfBody, nameIdea, proposeFromHistory, ruleSignature, type Lexeme, type Technique } from '@ais/world';
// The will lives behind its own entry point so that the browser bundle never
// carries the validator (zod) for a decision that is made on the server.
import {
  inventionPrompt, observe, observeForInvention, parseConceptClaim, parseIntention, willPrompt,
  type Intention,
} from '@ais/world/will';
import { LlmClient, jsonFromText, type LlmMetrics } from '@ais/llm';
import { noteProduced, type SimEvent, type WorldRuntime } from './sim';

/** One answered deliberation, as it is persisted and replayed. */
export interface JournalEntry {
  tick: number;
  bodyId: string;
  /**
   * What was asked: an order for the next step (`intention`) or an idea about
   * one of the body's own outcomes (`concept`). Absent in a snapshot written
   * before the open ontology existed, where every entry was an intention.
   */
  kind?: 'intention' | 'concept';
  model: string | null;
  latencyMs: number;
  via: 'network' | 'cache' | 'outcome';
  /** The normalized observation the model was given: replay reads this, not the world. */
  input: unknown;
  /** The raw answer. Kept because validation can be audited, never parsed again. */
  answer: string;
  intention: Intention | null;
  /** The record a concept answer produced, when it produced one. */
  technique?: Technique | null;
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
  /** How often the world asks for an idea, in simulated minutes. */
  inventMinutes: number;
  /** Hypotheses that became a record on a body, and claims that were refused. */
  invented: number;
  refusedClaims: number;
  lastInventTick: number | null;
  llm: LlmMetrics;
}

export interface DeliberatorOptions {
  client?: LlmClient | null;
  cadenceMinutes?: number;
  inventMinutes?: number;
  /**
   * Where an idea that arrived from outside the tick goes into the chronicle.
   * The ticker owns the event store; the will must not reach into it, and the
   * world must still be able to say that something was invented — or that an
   * idea the world had lost has come back.
   */
  emit?: (event: SimEvent, rt: WorldRuntime) => void;
}

export class Deliberator {
  private readonly client: LlmClient | null;
  private readonly cadence: number;
  private readonly inventCadence: number;
  private readonly emit: ((event: SimEvent, rt: WorldRuntime) => void) | null;
  private lastAskTick: number | null = null;
  private lastInventTick: number | null = null;
  private inFlight = false;
  private inventInFlight = false;
  private cursor = 0;
  private inventCursor = 0;
  private asked = 0;
  private accepted = 0;
  private refused = 0;
  private invented = 0;
  private refusedClaims = 0;
  private lastError: string | null = null;

  constructor(opts: DeliberatorOptions = {}) {
    this.client = opts.client ?? null;
    this.cadence = opts.cadenceMinutes ?? BODY.WILL_TICK_MINUTES;
    // Ideas are rarer than decisions: an invention is an experiment, and an
    // experiment needs an hour of the body's life to mean anything.
    this.inventCadence = opts.inventMinutes ?? BODY.WILL_TICK_MINUTES * 2;
    this.emit = opts.emit ?? null;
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
      inventMinutes: this.inventCadence,
      invented: this.invented,
      refusedClaims: this.refusedClaims,
      lastInventTick: this.lastInventTick,
      llm: this.client
        ? this.client.metrics()
        : {
          enabled: false, chain: [], fastChain: [], visionChain: [], surfaces: [],
          calls: 0, ok: 0, failed: 0, cacheHits: 0, budgetWindow: 0,
          breaker: 'closed', breakerUntil: 0, lastModel: null, lastError: null, models: {},
          catalogue: { models: 0, chat: 0, vision: 0, fetchedAt: null, error: null },
          refusedSurfaces: [],
          defaults: { chain: '', fastChain: '', visionChain: '' },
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
        kind: 'intention',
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

  /**
   * Ask for an idea, if it is time. Returns immediately, like `maybe()`.
   *
   * This is the second question the world asks: not "what do I do next" but
   * "is there something here I have not worked out". The answer is a *claim*
   * about a rule; it becomes a record on one body only after the interpreter
   * accepts it, and it is judged afterwards by trials in the world, never by
   * the model's confidence.
   *
   * With the gateway off the question is not asked, and the body's own measured
   * history proposes the hypothesis instead: same vocabulary, same validator,
   * same trials. The world keeps inventing without a network, and a world that
   * has measured nothing invents nothing.
   */
  maybeInvent(rt: WorldRuntime): Promise<void> | null {
    if (this.inventInFlight) return null;
    const tick = rt.row.tick;
    if (this.lastInventTick != null && tick - this.lastInventTick < this.inventCadence) return null;
    // Only a body that has actually measured an outcome can have an idea about
    // it: a hypothesis with no experience behind it is a guess about nothing.
    const able = rt.sim.bodies.filter(
      (b) => !b.cause && (b.baselines['forage.kcal']?.n ?? 0) >= ONTOLOGY.PROPOSE_MIN_REALISATIONS,
    );
    if (!able.length) return null;
    const body = able[this.inventCursor % able.length];
    this.inventCursor++;
    this.lastInventTick = tick;
    this.inventInFlight = true;
    // The caller is the ticker and it does not await this.
    return this.askConcept(rt, body.id, tick).finally(() => { this.inventInFlight = false; });
  }

  private async askConcept(rt: WorldRuntime, bodyId: string, tick: number): Promise<void> {
    const body = rt.sim.bodies.find((b) => b.id === bodyId);
    if (!body || body.cause) return;
    const input = observeForInvention(rt.bodyWorld, body, tick);
    let model: string | null = null;
    let answer = '';
    let via: 'network' | 'cache' | 'outcome' = 'outcome';
    let latencyMs = 0;
    let technique: Technique | null = null;
    let lexeme: Lexeme | null = null;
    let reason: string | null = null;

    if (this.client?.enabled) {
      try {
        const prompt = inventionPrompt(input);
        const completion = await this.client.complete(
          [{ role: 'system', content: prompt.system }, { role: 'user', content: prompt.user }],
          { json: true },
        );
        model = completion.model;
        answer = completion.content;
        via = completion.via;
        latencyMs = completion.latencyMs;
        const verdict = parseConceptClaim(jsonFromText(completion.content), {
          id: `${bodyId}:${Math.round(tick)}`,
          agent: bodyId,
          tick,
          place: { x: body.x, y: body.y },
          via: 'model',
          known: body.techniques.map((t) => t.concept.id),
        });
        technique = verdict.technique;
        lexeme = verdict.lexeme;
        reason = verdict.reason;
        this.lastError = null;
      } catch (err) {
        this.lastError = err instanceof Error ? err.message.slice(0, 240) : String(err);
      }
    }

    if (!technique) {
      const fallback = proposeFromHistory(body, factsOfBody(rt.bodyWorld, body, tick), tick);
      if (fallback.technique) {
        technique = fallback.technique;
        reason = null;
        // The proposer is deterministic in the body, the tick and the world, but
        // it is still journaled: the journal is what a replay reads, and a replay
        // must not have to run a mechanism a second time to know what happened.
        via = 'outcome';
      } else if (!reason) {
        reason = fallback.reason;
      }
    }

    if (!technique) {
      this.refusedClaims++;
      if (answer) {
        rt.sim.journal.push({
          tick, bodyId, kind: 'concept', model, latencyMs, via, input, answer,
          intention: null, technique: null, accepted: false, reason,
        });
      }
      return;
    }

    const current = rt.sim.bodies.find((b) => b.id === bodyId);
    if (!current || current.cause) return;
    current.techniques.push(technique);
    this.invented++;
    // The archive is the world's memory of what has existed: an idea is entered
    // once, and if the same idea had been lost, its return is a rediscovery and
    // not a first invention.
    const signature = ruleSignature(technique.rule);
    // A mind that named the idea leaves a word behind, and the word is a record
    // of its own: it can be said to somebody who already knows the trick, and it
    // drifts when it is repeated.
    if (lexeme) {
      nameIdea(current, {
        id: lexeme.id,
        signature,
        word: lexeme.word,
        kind: lexeme.kind,
        origin: lexeme.origin,
        tick,
      });
    }
    const lostAt = rt.sim.codexHistory.find((e) => e.signature === signature)?.until ?? null;
    const rediscovered = noteProduced(rt, {
      signature,
      conceptId: technique.concept.id,
      kind: lexeme?.kind || technique.concept.kind,
      label: lexeme?.word || technique.concept.label,
    }, tick, bodyId);
    this.emit?.({
      kind: 'technique',
      severity: rediscovered ? 0.4 : 0.35,
      data: {
        state: rediscovered ? 'rediscovered' : 'invented',
        bodyId,
        ruleId: technique.rule.id,
        conceptId: technique.concept.id,
        signature,
        word: lexeme?.word ?? '',
        kind: lexeme?.kind || technique.concept.kind,
        label: lexeme?.word || technique.concept.label,
        via,
        x: Math.round(technique.rule.origin.place.x * 10) / 10,
        y: Math.round(technique.rule.origin.place.y * 10) / 10,
        ...(rediscovered ? { rediscoveredFrom: rediscovered.conceptId, lostAt, since: rediscovered.since } : {}),
      },
    }, rt);
    rt.sim.journal.push({
      tick, bodyId, kind: 'concept', model, latencyMs, via, input, answer,
      intention: null, technique, accepted: true, reason: null,
    });
  }
}
