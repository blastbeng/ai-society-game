/**
 * The player in the world: one person from outside speaks to a body, or hands it
 * matter.
 *
 * This is S10's smallest complete unit and it keeps the rules that make the
 * sandbox a sandbox:
 *
 * - **no body is ever controlled.** Speech changes no decision: the answer is
 *   memory and history, and the only thing that moves the simulation is a gift —
 *   matter placed in a body's own stores, which the body then metabolises like
 *   any other food.
 * - **no model inside the tick.** The answer is asked here, in a request, and
 *   the simulation is never awaited; with the chain off the body layer answers
 *   from the body's own state (`fallbackSpeech`), and the line is logged either
 *   way.
 * - **every act is a record.** Each act is written to `world_actions` with who,
 *   when, on whom, what it produced and whether it can be undone; speech is also
 *   the body's memory of being addressed (`conversations`), and a gift is a
 *   chronicle event because matter entered the world.
 * - **the rules are physical and documented.** A line has a length, a hand
 *   carries a limited amount, the same body cannot be fed every minute, and a
 *   world may receive only so much food from outside in a day
 *   (`PLAYER.GIFT_BUDGET_KCAL_PER_DAY`). None of these limits the world: they
 *   limit the hand.
 */

import { PLAYER, WORLD, energyFraction, fatCapacity, glycogenCapacity, waterCapacity, waterCapacityForMass, type Body } from '@ais/world';
import { fallbackSpeech, parseSpeech, speechPrompt, type Exchange, type SpeechLang } from '@ais/world/speech';
import { observe } from '@ais/world/will';
import type { LlmClient } from '@ais/llm';
import type { Store, UserRow } from './db';
import type { WorldRuntime } from './sim';

/** A refusal the route turns into a status and a code the interface can show. */
export class PlayerError extends Error {
  readonly status: number;
  readonly code: string;
  readonly detail: Record<string, unknown>;

  constructor(status: number, code: string, detail: Record<string, unknown> = {}) {
    super(code);
    this.status = status;
    this.code = code;
    this.detail = detail;
  }
}

export interface SpeakResult {
  bodyId: string;
  said: string;
  answer: string;
  via: 'network' | 'fallback';
  model: string | null;
  tick: number;
  /** The reason a model's line was not used, when the fallback spoke instead. */
  reason: string | null;
}

export interface GiftResult {
  bodyId: string;
  kind: 'food' | 'water';
  /** What the body's stores actually took, in kcal or litres. */
  absorbed: number;
  unit: 'kcal' | 'l';
  tick: number;
  /** The body's stores after the act, so the sheet can show the change. */
  energy: number;
  water: number;
}

export interface PlayerDeps {
  store: Store;
  client: LlmClient | null;
  emit: (event: { kind: string; severity: number; data: Record<string, unknown> }, rt: WorldRuntime) => void;
  broadcast: (message: Record<string, unknown>) => void;
  /** Milliseconds, injectable so a test does not have to wait a minute. */
  now?: () => number;
}

/**
 * The real-time rate of the hand: how many acts one account may make in a real
 * minute. It lives in memory on purpose — a rate is a property of this process
 * and of the moment, never of the world (a snapshot that stored it would make
 * the world depend on how fast somebody clicked last year).
 */
export class PlayerActions {
  private readonly store: Store;
  private readonly client: LlmClient | null;
  private readonly emit: PlayerDeps['emit'];
  private readonly broadcast: PlayerDeps['broadcast'];
  private readonly now: () => number;
  private readonly window = new Map<string, number[]>();
  private readonly inFlight = new Set<string>();

  constructor(deps: PlayerDeps) {
    this.store = deps.store;
    this.client = deps.client;
    this.emit = deps.emit;
    this.broadcast = deps.broadcast;
    this.now = deps.now ?? (() => Date.now());
  }

  /** How many acts this account has left this minute, and when the window opens. */
  budget(userId: string): { left: number; perMinute: number } {
    const stamps = this.rateWindow(userId);
    return { left: Math.max(0, PLAYER.ACTIONS_PER_MINUTE - stamps.length), perMinute: PLAYER.ACTIONS_PER_MINUTE };
  }

  private rateWindow(userId: string): number[] {
    const now = this.now();
    const stamps = (this.window.get(userId) ?? []).filter((t) => now - t < 60_000);
    this.window.set(userId, stamps);
    return stamps;
  }

  private spend(userId: string): void {
    const stamps = this.rateWindow(userId);
    if (stamps.length >= PLAYER.ACTIONS_PER_MINUTE) {
      throw new PlayerError(429, 'RATE_LIMITED', { perMinute: PLAYER.ACTIONS_PER_MINUTE });
    }
    stamps.push(this.now());
  }

  private body(rt: WorldRuntime, bodyId: string): Body {
    const body = rt.sim.bodies.find((b) => b.id === bodyId);
    if (!body) throw new PlayerError(404, 'BODY_NOT_FOUND', { bodyId });
    return body;
  }

  /**
   * Speak to one body.
   *
   * The words are the player's, the answer is the body's — and when no model
   * answers, the body layer says what the body does instead, which is why the
   * conversation exists with the gateway off.
   */
  async speak(rt: WorldRuntime, user: UserRow, bodyId: string, words: string, lang: SpeechLang): Promise<SpeakResult> {
    const body = this.body(rt, bodyId);
    if (body.cause) throw new PlayerError(409, 'BODY_DEAD', { bodyId });
    const said = String(words ?? '').replace(/\s+/g, ' ').trim();
    if (!said) throw new PlayerError(400, 'INVALID_INPUT', { field: 'words' });
    if (said.length > PLAYER.SPEAK_MAX_CHARS) {
      throw new PlayerError(400, 'WORDS_TOO_LONG', { max: PLAYER.SPEAK_MAX_CHARS });
    }
    const tick = rt.row.tick;
    const last = this.store.lastActionTick(rt.row.id, bodyId, 'speak');
    if (last != null && tick - last < PLAYER.SPEAK_COOLDOWN_MINUTES) {
      throw new PlayerError(429, 'TOO_SOON', { minutes: Math.ceil(PLAYER.SPEAK_COOLDOWN_MINUTES - (tick - last)) });
    }
    // One question at a time per body: two answers racing would interleave the
    // transcript of a single conversation.
    if (this.inFlight.has(`${rt.row.id}:${bodyId}`)) throw new PlayerError(429, 'TOO_SOON', { minutes: 0 });
    this.spend(user.id);

    const heard: Exchange[] = this.store.listConversations(rt.row.id, bodyId, PLAYER.SPEECH_MEMORY)
      .map((c) => ({ tick: c.tick, words: c.said, answer: c.answer, via: c.via === 'network' ? 'network' : 'fallback', model: c.model }));

    let answer: string | null = null;
    let via: 'network' | 'fallback' = 'fallback';
    let model: string | null = null;
    let reason: string | null = null;

    const key = `${rt.row.id}:${bodyId}`;
    this.inFlight.add(key);
    try {
      if (this.client) {
        try {
          const prompt = speechPrompt(observe(rt.bodyWorld, body, tick), { words: said, heard, lang });
          const completion = await this.client.complete(
            [{ role: 'system', content: prompt.system }, { role: 'user', content: prompt.user }],
            // The fast chain: somebody is waiting for this line, and a body's
            // one sentence is not a deliberation.
            { chain: 'fast', maxTokens: 160 },
          );
          // The instruction goes back in, so a line that merely repeats the
          // order (what a small model does instead of playing the person) is
          // refused as an echo and the body answers as its state says.
          const parsed = parseSpeech(completion.content, `${prompt.system}\n${prompt.user}`);
          if (parsed.answer) {
            answer = parsed.answer;
            via = 'network';
            model = completion.model;
          } else {
            reason = parsed.reason;
          }
        } catch (err) {
          // The chain is off, slow or broken: the world does not care and the
          // body answers as its state says. Nothing was written, so nothing is
          // journaled as a model's answer.
          reason = err instanceof Error ? err.message : String(err);
        }
      } else {
        reason = 'no client';
      }
      if (!answer) answer = fallbackSpeech(rt.bodyWorld, body, tick, lang);

      this.store.insertConversation(rt.row.id, bodyId, user.id, tick, said, answer, model, via);
      const actionId = this.store.insertWorldAction(
        rt.row.id, user.id, tick, 'speak', bodyId,
        { words: said, lang }, { answer, via, model, reason }, false,
      );
      this.store.audit(rt.row.id, user.id, 'player.speak', { bodyId, words: said, answer, via, model, actionId });
      // Every screen shows the bubble over the head of the body that answered:
      // the words are in the world now, and a player looking at the map sees the
      // conversation where it happened.
      this.broadcast({ type: 'speech', bodyId, said, answer, via, at: tick });
      return { bodyId, said, answer, via, model, tick, reason };
    } finally {
      this.inFlight.delete(key);
    }
  }

  /**
   * Hand matter to one body: food (energy, then fat) or water.
   *
   * What the body cannot hold is not created — a hand that pours a litre into a
   * full skin pours it on the ground — so a gift can be refused for being
   * useless, and the refusal says so.
   */
  gift(rt: WorldRuntime, user: UserRow, bodyId: string, kind: 'food' | 'water', amount?: number): GiftResult {
    const body = this.body(rt, bodyId);
    if (body.cause) throw new PlayerError(409, 'BODY_DEAD', { bodyId });
    const tick = rt.row.tick;
    const max = kind === 'food' ? PLAYER.GIFT_KCAL_MAX : PLAYER.GIFT_WATER_L_MAX;
    const wanted = Number.isFinite(amount) && (amount as number) > 0
      ? Math.min(max, Number(amount))
      : kind === 'food' ? PLAYER.GIFT_KCAL : PLAYER.GIFT_WATER_L;

    const last = this.store.lastActionTick(rt.row.id, bodyId, 'gift');
    if (last != null && tick - last < PLAYER.GIFT_COOLDOWN_MINUTES) {
      throw new PlayerError(429, 'TOO_SOON', { minutes: Math.ceil(PLAYER.GIFT_COOLDOWN_MINUTES - (tick - last)) });
    }

    if (kind === 'food') {
      const dayStart = Math.floor(tick / WORLD.MINUTES_PER_DAY) * WORLD.MINUTES_PER_DAY;
      const spent = this.store.giftedKcalSince(rt.row.id, dayStart);
      const left = PLAYER.GIFT_BUDGET_KCAL_PER_DAY - spent;
      if (left <= 0) throw new PlayerError(429, 'BUDGET_SPENT', { kcal: PLAYER.GIFT_BUDGET_KCAL_PER_DAY });
      if (wanted > left) throw new PlayerError(429, 'BUDGET_SPENT', { left });
    }
    this.spend(user.id);

    let absorbed = 0;
    if (kind === 'food') {
      const roomEnergy = Math.max(0, glycogenCapacity(body) - body.energyKcal);
      const intoEnergy = Math.min(roomEnergy, wanted);
      body.energyKcal += intoEnergy;
      absorbed = intoEnergy;
      // The surplus is laid down as fat, up to the body's own capacity: the same
      // rule a meal follows, so a gift is food and not a cheat code.
      const roomFat = Math.max(0, fatCapacity(body) - body.fatKcal);
      const intoFat = Math.min(roomFat, wanted - intoEnergy);
      body.fatKcal += intoFat;
      absorbed += intoFat;
      if (absorbed <= 1e-6) throw new PlayerError(409, 'BODY_FULL', { bodyId, kind });
    } else {
      const room = Math.max(0, waterCapacity(body) - body.waterL);
      absorbed = Math.min(room, wanted);
      if (absorbed <= 1e-6) throw new PlayerError(409, 'BODY_FULL', { bodyId, kind });
      body.waterL += absorbed;
    }

    const outcome = {
      absorbed,
      absorbedKcal: kind === 'food' ? absorbed : 0,
      unit: kind === 'food' ? 'kcal' : 'l',
      energy: energyFraction(body),
      water: Math.max(0, Math.min(1, body.waterL / waterCapacityForMass(body.massKg))),
      // A gift that has been eaten cannot be taken back: the record says so.
      reversible: false,
    };
    const actionId = this.store.insertWorldAction(
      rt.row.id, user.id, tick, 'gift', bodyId, { kind, amount: wanted }, outcome, false,
    );
    this.store.audit(rt.row.id, user.id, 'player.gift', { bodyId, kind, amount: wanted, absorbed, actionId });
    // Matter entered the world: that is a fact of its history, not a chat line.
    this.emit({
      kind: 'gift',
      severity: 0.05,
      data: { bodyId, kind, absorbed, unit: outcome.unit, by: user.display_name },
    }, rt);
    this.broadcast({ type: 'gift', bodyId, kind, absorbed, unit: outcome.unit, at: tick });
    return {
      bodyId,
      kind,
      absorbed,
      unit: outcome.unit as 'kcal' | 'l',
      tick,
      energy: outcome.energy,
      water: outcome.water,
    };
  }

  /** The conversation with one body, oldest first: what it remembers of being addressed. */
  conversation(rt: WorldRuntime, bodyId: string, limit = 20): Array<{ tick: number; said: string; answer: string; via: string; model: string | null }> {
    return this.store.listConversations(rt.row.id, bodyId, limit)
      .map((c) => ({ tick: c.tick, said: c.said, answer: c.answer, via: c.via, model: c.model }));
  }
}
