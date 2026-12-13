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

import {
  FIRE, GROUND_MODES, ORDER, PLAYER, WORLD, brushCells, energyFraction, fatCapacity, fuelAt, glycogenCapacity,
  createEffectOf, matterKgOf, planStructure, ruleSignature, spanTilesOf, structureHeightM,
  groundBiasOf, groundPlaneOf, groundShapeOf, headOf, shiftVolumeM3,
  heightWith, ignitionRefusal, levelOfHeight, strokeTiles, tileAt, waterAt, waterCapacity, waterCapacityForMass,
  blastHits, craterOf, fallFires, fallSeverity, fallShift, stormForcings, weatherAt, weatherCategory, windCompass,
  faultFieldOf, faultHits, faultSeverity, faultShift, strikeAt,
  eruptionSeverity, ventFieldOf, ventFires, ventHits, ventShift,
  basinOf, isWaterMode, pourInto, drainFrom, poolLine,
  planetMaterialAt,
  type BasinReading, type BlastHit, type Body, type BrushShape, type ClimateField, type ClimateForcing,
  type Crater, type Eruption, type Fall,
  type FaultField, type FaultHit, type Fire, type GroundMode, type GroundShift, type MaterialId,
  type PoolLine, type Quake, type Storm, type Technique, type WorkOrder,
  type VentField, type VentHit, type WaterSample,
} from '@ais/world';
import {
  answersQuestion, fallbackSpeech, parseSpeech, speechPrompt, type Exchange, type SpeechLang,
} from '@ais/world/speech';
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

/** An ask: where the hand points, and which idea of the world's it asks for. */
export interface CommissionRequest {
  x: number;
  y: number;
  /** The concept id the Codex showed (or the rule id of a record holding it). */
  idea: string;
}

export interface CommissionResult {
  order: WorkOrder;
  /** What the idea would raise, read from the record and from the earth. */
  plan: { matterKg: number; spanTiles: number; heightM: number };
  tick: number;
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

/**
 * Where the hand moves ground: a round bowl (the first tool) or a painted
 * footprint (the brush), how deep, how far the matter is laid.
 */
export interface GroundRequest {
  x: number;
  y: number;
  /** Tiles from the centre to the rim of the bowl. Omitted means the default. */
  radiusTiles?: number;
  /** Metres the painted ground drops (dig) or rises (raise). */
  depthM?: number;
  /** Tiles the removed matter is laid over downhill. Omitted means the default. */
  spreadTiles?: number;
  /**
   * The path the hand dragged, flat `[x0, y0, x1, y1, …]` in tiles. When it is
   * present the act is **painted**: the footprint is the path grown by
   * `brushRadius`, and `radiusTiles` is derived from it.
   */
  stroke?: number[];
  /** Tiles the brush is wide. Omitted means the default. */
  brushRadius?: number;
  /** Which of the two brushes the hand holds. Omitted means `disc`. */
  shape?: BrushShape;
  /** Which way the painted ground moves. Omitted means `dig`. */
  mode?: GroundMode;
  /** How hard a `smooth` takes the relief away, 0..1. Omitted means the default. */
  strength?: number;
  /**
   * Metres cubed of water a `pour` sets down or a `drain` takes away. It is the
   * hand's quantity; where the water stands is the ground's answer.
   */
  volumeM3?: number;
}

/** The moved ground as the interface and the chronicle see it. */
export interface GroundResult {
  shift: GroundShift;
  /** The ground at the centre, before and after — the act's verifiable outcome. */
  before: { height: number; level: number };
  after: { height: number; level: number };
  /** Where the removed matter came to rest, and how high it stands now. */
  deposit: { x: number; y: number; height: number };
  volumeM3: number;
  /**
   * The earth the act took and laid — one name for what the ground of that place
   * was made of, stated in the outcome as the height is. `null` for a water act,
   * which moves water and leaves the ground under it as it was.
   */
  earth: MaterialId | null;
  /**
   * What the water did to the ground the act moved, read from the hydrology the
   * world already had plus the record just written (`basin.ts`). It is the
   * *outcome* of the act as much as the height is: a hand that sinks a hollow
   * has made a lake, and a hand that lays ground into a lake has taken it away.
   */
  water: BasinReading;
  /** The water at the centre, before and after — the other half of the outcome. */
  waterAtCentre: {
    before: { kind: WaterSample['kind']; depth: number };
    after: { kind: WaterSample['kind']; depth: number };
  };
}

/** Where the hand sets the ground alight. */
export interface FireRequest {
  x: number;
  y: number;
}

/**
 * What lighting a fire produced: the record, and the physical facts the hand can
 * be shown before it acts — what grows there, which way the flames will run and
 * what the air is doing. The front's *size* is not among them: that is decided
 * by the world, tick after tick, and a number here would be a promise no hand
 * can make.
 */
export interface FireResult {
  fire: Fire;
  fuel: number;
  windSpeed: number;
  humidity: number;
  category: string;
}

/** What the hand may push, how hard, how far and for how long. */
export interface ForceRequest {
  field: ClimateField;
  delta: number;
  x: number;
  y: number;
  /** Tiles; `null` is the whole planet. Omitted means the documented default. */
  radiusTiles?: number | null;
  minutes?: number;
}

/** The perturbation as the interface shows it, with what the air will be. */
export interface ForceResult {
  forcing: ClimateForcing;
  /** The air at the centre when the perturbation is at full strength. */
  before: { temperature: number; cloud: number; precipitation: number; category: string };
  after: { temperature: number; cloud: number; precipitation: number; category: string };
}

/**
 * A fall a hand calls down: where it strikes and how much energy it brings. The
 * rest — crater, ejecta, blast, ignitions — is derived, never chosen.
 */
export interface MeteorRequest {
  x: number;
  y: number;
  /** Tonnes of TNT equivalent. */
  energyT?: number;
}

/** What a fall produced: the record, the ground it moved, the fires, the wounded. */
export interface MeteorResult {
  fall: Fall;
  shift: GroundShift;
  fires: Fire[];
  crater: Crater;
  hits: BlastHit[];
}

/** A rupture a hand raises: where, how hard and how long. */
export interface QuakeRequest {
  x: number;
  y: number;
  throwM?: number;
  lengthTiles?: number;
}

/**
 * What breaking the ground produced: the quake, the record it became, its
 * geometry and the bodies the jolt reached. The strike is *not* in the request:
 * a hand says where and how hard, and the grain of the ground says which way
 * the line runs — the same division of labour a storm has with the wind.
 */
export interface QuakeResult {
  quake: Quake;
  shift: GroundShift;
  field: FaultField;
  hits: FaultHit[];
}

/** An eruption a hand opens: where, and how much matter comes up. */
export interface EruptRequest {
  x: number;
  y: number;
  /** Metres cubed of matter the vent brings to the surface. */
  liftedM3?: number;
}

/**
 * What opening a vent produced: the eruption, the record it became, its geometry
 * and the bodies the mouth reached. The cone, the hollow and the apron are *not*
 * in the request: a hand says how much matter comes up, and the volume and the
 * fall line of the ground say the rest.
 */
export interface EruptResult {
  eruption: Eruption;
  shift: GroundShift;
  field: VentField;
  fires: Fire[];
  hits: VentHit[];
}

/** A storm a hand raises: where, how hard, how wide and for how long. */
export interface StormRequest {
  x: number;
  y: number;
  strength?: number;
  radiusTiles?: number;
  minutes?: number;
}

/**
 * What raising a storm produced: the system, the records it became and the air
 * at its centre before and after. The way it will go is the wind's answer, read
 * at the moment of the act — a hand gives a storm its strength, never its path.
 */
export interface StormResult {
  storm: Storm;
  forcings: ClimateForcing[];
  before: { temperature: number; cloud: number; precipitation: number; category: string };
  after: { temperature: number; cloud: number; precipitation: number; category: string };
}

const CLIMATE_FIELDS: readonly ClimateField[] = ['temperature', 'humidity', 'precipitation', 'wind'];

/** A number the interface and the chronicle can read, never a float tail. */
function round(v: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

/** The ceiling of one act, in the field's own unit. */
const FORCE_MAX: Record<ClimateField, number> = {
  temperature: PLAYER.FORCE_TEMP_MAX_K,
  humidity: PLAYER.FORCE_HUMIDITY_MAX,
  precipitation: PLAYER.FORCE_PRECIP_MAX_MM_H,
  wind: PLAYER.FORCE_WIND_MAX_MPS,
};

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
  /**
   * When each hand last asked for work, in simulated minutes. A limit of the
   * *hand* (`ORDER.COOLDOWN_MINUTES`), kept in memory beside the real-time rate:
   * nothing in the world is limited by it, and a world nobody touches has none.
   */
  private readonly lastAsk = new Map<string, number>();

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
    // What a model said when its line was refused. It never reaches the player —
    // it is the model speaking, not the body — but it has to be readable
    // somewhere, because "the chat answers with a reflex" was diagnosed this
    // session from a record that held only the *reason* and not the line.
    let draft: string | null = null;

    const key = `${rt.row.id}:${bodyId}`;
    this.inFlight.add(key);
    try {
      if (this.client) {
        const prompt = speechPrompt(observe(rt.bodyWorld, body, tick, rt.sim.bodies), { words: said, heard, lang });
        // The lines this body already said, which it may not say again: a person
        // answers, a recording repeats. They are the body's own memory of the
        // conversation, not the world's history of it.
        const already = heard.map((h) => h.answer);
        // A model that answered but played the wrong role is not asked twice:
        // the second attempt goes to a *different* model, because the question is
        // fine and the model is the problem.
        const avoid: string[] = [];
        // The first line that was valid but answered nothing. It is a real line of
        // a real mind, so it is not thrown away: it is held, and kept only if no
        // other model answers what was asked.
        let silent: { answer: string; model: string } | null = null;
        for (let attempt = 0; attempt < PLAYER.SPEAK_MAX_ATTEMPTS && !answer; attempt++) {
          try {
            const completion = await this.client.complete(
              [{ role: 'system', content: prompt.system }, { role: 'user', content: prompt.user }],
              // The fast chain: somebody is waiting for this line, and a body's
              // one sentence is not a deliberation. Both numbers are measured
              // (`PLAYER.SPEAK_ANSWER_TOKENS`, `PLAYER.SPEAK_ANSWER_DEADLINE_MS`):
              // 320 tokens cut every reasoning model off mid-thought — the cheap
              // cloud model needs 383 to say one sentence — and 20 s of deadline
              // were spent on the head of the chain before the cheap model at its
              // end was ever asked.
              {
                chain: 'fast',
                maxTokens: PLAYER.SPEAK_ANSWER_TOKENS,
                // A conversation is not a lookup: the gateway's semantic cache
                // would answer the phrasing with the sentence it gave whoever
                // asked something like it before (see `CachePolicy`).
                cache: 'fresh',
                deadlineMs: PLAYER.SPEAK_ANSWER_DEADLINE_MS,
                avoid,
              },
            );
            // The instruction goes back in, so a line that merely repeats the
            // order (what a small model does instead of playing the person) is
            // refused as an echo and the body answers as its state says. What is
            // compared is the **instruction**, never the observation: the
            // observation is the body's own state, and a good line speaks about
            // exactly that — a person who says "I am looking for something to eat"
            // while looking for something to eat is not echoing anybody.
            const parsed = parseSpeech(completion.content, prompt.instruction, { previous: already });
            // A courtesy answering a question about water is not an answer — seen
            // live from the same 7B model that answers the same body's English
            // question with the body's own cold night. The test is mechanical (see
            // `answersQuestion`) and it decides only *which mind* answers: a valid
            // line that says nothing is held, and another model is asked.
            const answered = parsed.answer != null && answersQuestion(said, parsed.answer);
            // The verdict is recorded against the model, so the chain learns
            // which of its models can hold a role and offers the others last.
            this.client.noteAnswer(completion.model, answered);
            if (parsed.answer && answered) {
              answer = parsed.answer;
              via = 'network';
              model = completion.model;
              reason = null;
            } else {
              if (parsed.answer) {
                silent ??= { answer: parsed.answer, model: completion.model };
                reason = 'unanswered';
              } else {
                reason = parsed.reason;
              }
              draft = completion.content.replace(/\s+/g, ' ').trim().slice(0, 240);
              avoid.push(completion.model);
            }
          } catch (err) {
            // The chain is off, slow or broken: the world does not care and the
            // body answers as its state says. Nothing was written, so nothing is
            // journaled as a model's answer. The *code* travels with the sentence,
            // because "no model answered" and "the budget for this minute is gone"
            // are two different evenings for whoever is watching.
            reason = err instanceof Error ? err.message : String(err);
            break;
          }
        }
        // No mind answered the question. The first line that at least spoke is
        // better than a reflex, and it is shown with the provenance of the chain:
        // what the player reads is what the world's minds said, verbatim.
        if (!answer && silent) {
          answer = silent.answer;
          via = 'network';
          model = silent.model;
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
      this.store.audit(rt.row.id, user.id, 'player.speak', {
        bodyId, words: said, answer, via, model, actionId,
        ...(reason ? { reason } : {}),
        ...(draft ? { draft } : {}),
      });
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

  /**
   * Ask the band for work: matter raised where the hand points, out of an idea
   * the world already has.
   *
   * This is the whole of the hand's power to build, and it is deliberately less
   * than a command. The hand names **a record the world produced** — a concept id
   * the Codex shows, with a `create` effect `body.ts` already knows how to turn
   * into an errand — and a place; what it gets back is a **request** standing on
   * the ground for `ORDER.LIFE_DAYS`. Whether anything is raised is the band's:
   * a body that holds that shape of idea, that hears the request within
   * `ORDER.SEEK_TILES`, and that has nothing failing on it, walks over and does
   * the hours. An idea nobody invented cannot be asked for (404 `NO_IDEA`), a
   * record that raises nothing cannot either (409 `NOT_A_RAISING`), and ground
   * the earth will not take is refused here with the reason it gave
   * (`NO_GROUND` + the refusal code), so no request is written that the world
   * could never answer.
   *
   * Everything is journaled: a `world_actions` row with the outcome the world
   * measured, an audit line, and a chronicle event — the request is a fact of the
   * world's history, and its answer (`raised` / `expired`) is said by the pass
   * that closes it (`sim.ts`).
   */
  commission(rt: WorldRuntime, user: UserRow, req: CommissionRequest): CommissionResult {
    const x = Math.round(Number(req.x));
    const y = Math.round(Number(req.y));
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      throw new PlayerError(400, 'INVALID_INPUT', { field: 'place' });
    }
    const idea = String(req.idea ?? '');
    if (!idea) throw new PlayerError(400, 'INVALID_INPUT', { field: 'idea' });
    const tick = rt.row.tick;

    // The idea must be one the world has already produced. The record is looked
    // for in the hands that hold it — living bodies first, so the request is one
    // somebody can actually answer — and a record that exists but raises nothing
    // is a different answer from an idea nobody ever had.
    let record: Technique | null = null;
    let held = false;
    for (const body of rt.sim.bodies) {
      for (const technique of body.techniques) {
        // The idea is an idea, not one copy of it. The Codex shows a **signature**
        // (the shape of the record, `ruleSignature`), and any holder's copy —
        // however it drifted, whatever it is called — answers to the same ask; a
        // caller may still name one particular record (its rule id) or the
        // concept, and all three name the same thing.
        if (
          technique.rule.id !== idea
          && technique.concept.id !== idea
          && ruleSignature(technique.rule) !== idea
        ) continue;
        held = true;
        if (!createEffectOf(technique)) continue;
        if (!body.cause) return this.writeOrder(rt, user, technique, x, y, tick);
        record = record ?? technique;
      }
    }
    if (!held) throw new PlayerError(404, 'NO_IDEA', { idea });
    if (!record) throw new PlayerError(409, 'NOT_A_RAISING', { idea });
    return this.writeOrder(rt, user, record, x, y, tick);
  }

  /** The ask itself: refused where it cannot land, written where it can. */
  private writeOrder(
    rt: WorldRuntime, user: UserRow, technique: Technique, x: number, y: number, tick: number,
  ): CommissionResult {
    const standing = rt.sim.orders.filter((o) => o.structureId == null);
    if (standing.length >= ORDER.STANDING_MAX) {
      throw new PlayerError(429, 'TOO_MANY_ORDERS', { max: ORDER.STANDING_MAX });
    }
    // One hand asks at a time: a cooldown in simulated minutes, kept beside the
    // rate limit the other acts pay. It lives in memory because it limits the
    // *hand* and never the world, exactly like `ACTIONS_PER_MINUTE`.
    const last = this.lastAsk.get(user.id);
    if (last != null && tick - last < ORDER.COOLDOWN_MINUTES) {
      throw new PlayerError(429, 'TOO_SOON', {
        minutes: Math.ceil(ORDER.COOLDOWN_MINUTES - (tick - last)),
      });
    }
    // The ground answers before the request is written: the plan is the same
    // `planStructure` a body would ask, read here with the hand's own signature
    // as the builder, so the preview and the errand cannot disagree about what
    // the earth will take.
    const plan = planStructure(
      { tile: (tx, ty) => tileAt(rt.row.seed, tx, ty, rt.sim.ground) },
      rt.sim.structures,
      technique,
      `hand:${user.id}`,
      x,
      y,
      tick,
    );
    if (!plan.structure) {
      throw new PlayerError(409, 'NO_GROUND', { x, y, refusal: plan.refusal ?? 'no-effect' });
    }
    this.spend(user.id);
    const order: WorkOrder = {
      id: `order:${rt.sim.orderSeq++}`,
      signature: ruleSignature(technique.rule),
      ruleId: technique.rule.id,
      conceptId: technique.concept.id,
      authorId: user.id,
      since: tick,
      until: tick + ORDER.LIFE_MINUTES,
      x,
      y,
      takenBy: null,
      takenAt: null,
      structureId: null,
    };
    rt.sim.orders.push(order);
    this.lastAsk.set(user.id, tick);
    const outcome = {
      orderId: order.id,
      idea: technique.concept.id,
      signature: order.signature,
      x,
      y,
      matterKg: Math.round(matterKgOf(technique)),
      spanTiles: spanTilesOf(technique),
      heightM: Math.round(structureHeightM(matterKgOf(technique), plan.structure.densityKgM3) * 100) / 100,
      until: order.until,
      standing: standing.length + 1,
      reversible: true,
    };
    const actionId = this.store.insertWorldAction(
      rt.row.id, user.id, tick, 'commission', null,
      { idea: technique.concept.id, x, y }, outcome, true,
    );
    this.store.audit(rt.row.id, user.id, 'player.commission', {
      idea: technique.concept.id, x, y, orderId: order.id, actionId,
    });
    this.emit({
      kind: 'order',
      severity: 0.1,
      data: {
        orderId: order.id, state: 'written', x, y, idea: technique.concept.id,
        matterKg: outcome.matterKg, until: order.until, by: user.display_name,
        bodyId: null,
      },
    }, rt);
    this.broadcast({ type: 'order', order, at: tick });
    return {
      order,
      plan: { matterKg: outcome.matterKg, spanTiles: outcome.spanTiles, heightM: outcome.heightM },
      tick,
    };
  }

  /**
   * Take an ask back. Only its author (or an administrator), and only while no
   * heap has answered it: matter that stands cannot be asked away.
   */
  cancelOrder(rt: WorldRuntime, user: UserRow, id: string): { id: string; tick: number } {
    const order = rt.sim.orders.find((o) => o.id === id);
    if (!order) throw new PlayerError(404, 'ORDER_NOT_FOUND', { id });
    if (order.authorId !== user.id && user.role !== 'admin') throw new PlayerError(403, 'NOT_YOURS', { id });
    if (order.structureId != null) throw new PlayerError(409, 'ORDER_ANSWERED', { id });
    rt.sim.orders = rt.sim.orders.filter((o) => o.id !== id);
    rt.bodyWorld.setOrders(rt.sim.orders);
    const tick = rt.row.tick;
    const actionId = this.store.insertWorldAction(
      rt.row.id, user.id, tick, 'unorder', null, { id }, { id, removed: true }, false,
    );
    this.store.audit(rt.row.id, user.id, 'player.unorder', { id, actionId });
    this.broadcast({ type: 'order', removed: id, at: tick });
    return { id, tick };
  }

  /** The requests the world still carries, oldest first. */
  ordersOf(rt: WorldRuntime): WorkOrder[] {
    return rt.sim.orders;
  }

  /**
   * Push the air of a place: a difference of temperature, humidity,
   * precipitation or wind, over a disc of ground (or the planet), for a time.
   *
   * The act is physical and parametric and it writes **state**: the perturbation
   * enters the snapshot, the digest, the sky, the header, the shadows, the soil
   * and the air a body breathes — through the one `weatherAt`, never through a
   * weather script and never through a name for a weather. It costs a rate, it
   * has a ceiling in the field's own unit, the same air cannot be pushed twice
   * while the first push is in force, and it can be taken back (the air is the
   * seed's again when the record is dropped or when it ends).
   */
  force(rt: WorldRuntime, user: UserRow, req: ForceRequest): ForceResult {
    const field = req.field;
    if (!CLIMATE_FIELDS.includes(field)) throw new PlayerError(400, 'INVALID_INPUT', { field: 'field' });
    const delta = Number(req.delta);
    if (!Number.isFinite(delta) || Math.abs(delta) < 1e-6) throw new PlayerError(400, 'INVALID_INPUT', { field: 'delta' });
    const ceiling = FORCE_MAX[field];
    if (Math.abs(delta) > ceiling) throw new PlayerError(400, 'FORCE_TOO_STRONG', { max: ceiling });
    const tick = rt.row.tick;

    const global = req.radiusTiles === null;
    const radiusTiles = global
      ? null
      : Math.round(Number(req.radiusTiles ?? PLAYER.FORCE_RADIUS_TILES));
    if (radiusTiles !== null && (!Number.isFinite(radiusTiles) || radiusTiles < PLAYER.FORCE_RADIUS_MIN_TILES || radiusTiles > PLAYER.FORCE_RADIUS_MAX_TILES)) {
      throw new PlayerError(400, 'FORCE_RADIUS', { min: PLAYER.FORCE_RADIUS_MIN_TILES, max: PLAYER.FORCE_RADIUS_MAX_TILES });
    }
    const minutes = Math.round(Number(req.minutes ?? PLAYER.FORCE_MINUTES));
    if (!Number.isFinite(minutes) || minutes < PLAYER.FORCE_MINUTES_MIN || minutes > PLAYER.FORCE_MINUTES_MAX) {
      throw new PlayerError(400, 'FORCE_DURATION', { min: PLAYER.FORCE_MINUTES_MIN, max: PLAYER.FORCE_MINUTES_MAX });
    }

    const x = Math.round(Number(req.x));
    const y = Math.round(Number(req.y));
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new PlayerError(400, 'INVALID_INPUT', { field: 'place' });

    const live = rt.sim.forcings.filter((f) => f.until > tick);
    if (live.length >= PLAYER.FORCE_ACTIVE_MAX) throw new PlayerError(429, 'FORCE_BUSY', { active: live.length });
    // The same air, pushed twice at once, would be two numbers for one wind. The
    // refusal ends when the first perturbation does.
    const overlap = live.find((f) => f.field === field
      && Math.hypot(f.x - x, f.y - y) < PLAYER.FORCE_OVERLAP_TILES
      && (f.radiusTiles === null || radiusTiles === null
        || Math.hypot(f.x - x, f.y - y) < f.radiusTiles + radiusTiles));
    if (overlap) throw new PlayerError(429, 'FORCE_ALREADY', { id: overlap.id, field: overlap.field, minutes: Math.ceil(overlap.until - tick) });

    this.spend(user.id);

    const record: ClimateForcing = {
      id: `air-${rt.sim.forceSeq}`,
      field, delta, x, y, radiusTiles,
      from: tick,
      until: tick + minutes,
      by: user.id,
    };
    rt.sim.forceSeq += 1;
    // Replaced, never mutated: the body layer compares the array by reference to
    // know that the air of an hour is no longer the air of the seed.
    rt.sim.forcings = [...rt.sim.forcings, record];

    // What the air will be at full strength, so the act has a verifiable outcome
    // and the interface can show it before anything is drawn.
    const at = tick + Math.min(WORLD.FORCE_RAMP_MINUTES, minutes * 0.25);
    const summarise = (list: readonly ClimateForcing[]) => {
      const w = weatherAt(rt.row.seed, at, x, y, undefined, list);
      return { temperature: round(w.temperature, 1), cloud: round(w.cloud, 3), precipitation: round(w.precipitation, 2), category: weatherCategory(w) };
    };
    const before = summarise([]);
    const after = summarise(rt.sim.forcings);

    const actionId = this.store.insertWorldAction(
      rt.row.id, user.id, tick, 'force', null,
      { field, delta, x, y, radiusTiles, minutes }, { ...record, before, after }, true,
    );
    this.store.audit(rt.row.id, user.id, 'player.force', { field, delta, x, y, radiusTiles, minutes, actionId });
    // The air of the world is not what it would have been: that is history.
    this.emit({
      kind: 'climate',
      severity: round(Math.min(1, Math.abs(delta) / ceiling), 3),
      data: {
        field, delta, radiusTiles, until: record.until,
        place: { x, y },
        before, after,
        by: user.display_name,
      },
    }, rt);
    this.broadcast({ type: 'climate', forcing: record, at: tick });
    return { forcing: record, before, after };
  }

  /**
   * Raise a storm: one act that gives the air a strength, a radius and a life.
   *
   * The storm is not a weather script. It is four perturbations of the same air
   * — wind, rain, damp, cold — sharing one centre that **travels** with the wind
   * of the place (`front.ts`), so the mechanism is the one a hand already had
   * plus motion, and the sky that follows is derived by the same `weatherAt`
   * that draws an untouched planet. The path is not the hand's to choose: the
   * wind at the place decides it, and the act reports the numbers the world gave.
   *
   * Every field of the storm is a record in the snapshot and in the digest, so a
   * replay meets the same weather; the act costs a rate, has a ceiling in each
   * field's own unit, and can be taken back as a system (all four at once).
   */
  storm(rt: WorldRuntime, user: UserRow, req: StormRequest): StormResult {
    const tick = rt.row.tick;
    const x = Math.round(Number(req.x));
    const y = Math.round(Number(req.y));
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new PlayerError(400, 'INVALID_INPUT', { field: 'place' });

    const strength = Number(req.strength ?? PLAYER.STORM_STRENGTH);
    if (!Number.isFinite(strength) || strength < PLAYER.STORM_STRENGTH_MIN || strength > PLAYER.STORM_STRENGTH_MAX) {
      throw new PlayerError(400, 'STORM_STRENGTH', { min: PLAYER.STORM_STRENGTH_MIN, max: PLAYER.STORM_STRENGTH_MAX });
    }
    const radiusTiles = Math.round(Number(req.radiusTiles ?? PLAYER.STORM_RADIUS_TILES));
    if (!Number.isFinite(radiusTiles) || radiusTiles < PLAYER.STORM_RADIUS_MIN_TILES || radiusTiles > PLAYER.STORM_RADIUS_MAX_TILES) {
      throw new PlayerError(400, 'STORM_RADIUS', { min: PLAYER.STORM_RADIUS_MIN_TILES, max: PLAYER.STORM_RADIUS_MAX_TILES });
    }
    const minutes = Math.round(Number(req.minutes ?? PLAYER.STORM_MINUTES));
    if (!Number.isFinite(minutes) || minutes < PLAYER.STORM_MINUTES_MIN || minutes > PLAYER.STORM_MINUTES_MAX) {
      throw new PlayerError(400, 'STORM_DURATION', { min: PLAYER.STORM_MINUTES_MIN, max: PLAYER.STORM_MINUTES_MAX });
    }
    const away = Math.hypot(x - rt.spawn.x, y - rt.spawn.y);
    if (away > PLAYER.STORM_REACH_TILES) {
      throw new PlayerError(400, 'STORM_TOO_FAR', { max: PLAYER.STORM_REACH_TILES, tiles: Math.round(away) });
    }
    // The hand's own budget: the storms the world raises are not the hand's and
    // do not spend its room, which is why this counts only what a hand placed.
    const mine = rt.sim.forcings.filter((f) => f.until > tick && f.by !== 'world');
    if (mine.length >= PLAYER.FORCE_ACTIVE_MAX) throw new PlayerError(429, 'FORCE_BUSY', { active: mine.length });

    this.spend(user.id);

    // Where it goes is the air's answer, read now: downwind, at the pace the
    // wind gives it. A hand that wants a storm to sit still pushes a field.
    const air = weatherAt(rt.row.seed, tick, x, y, undefined, rt.sim.forcings);
    const aloft = Math.max(WORLD.STORM_DRIFT_FLOOR_TILES_H, air.windSpeed * WORLD.STORM_DRIFT_TILES_PER_MPS_H);
    const drift = Math.min(WORLD.STORM_DRIFT_MAX_TILES_H, aloft);
    const storm: Storm = {
      id: `storm-${rt.sim.forceSeq}`,
      x, y,
      from: tick,
      until: tick + minutes,
      radiusTiles,
      strength: round(strength, 3),
      driftTilesPerHour: round(drift, 2),
      bearing: air.windDir + Math.PI,
      by: user.display_name,
    };
    rt.sim.forceSeq += 1;
    const records = stormForcings(storm);
    rt.sim.forcings = [...rt.sim.forcings, ...records];

    const at = tick + Math.min(WORLD.FORCE_RAMP_MINUTES, minutes * 0.25);
    const summarise = (list: readonly ClimateForcing[]) => {
      const w = weatherAt(rt.row.seed, at, x, y, undefined, list);
      return {
        temperature: round(w.temperature, 1),
        cloud: round(w.cloud, 3),
        precipitation: round(w.precipitation, 2),
        category: weatherCategory(w),
      };
    };
    const before = summarise(rt.sim.forcings.filter((f) => f.system !== storm.id));
    const after = summarise(rt.sim.forcings);

    const actionId = this.store.insertWorldAction(
      rt.row.id, user.id, tick, 'storm', null,
      { x, y, strength, radiusTiles, minutes },
      {
        system: storm.id,
        driftTilesPerHour: storm.driftTilesPerHour,
        bearing: round(storm.bearing, 3),
        windFrom: windCompass(air.windDir),
        before, after,
      },
      true,
    );
    this.store.audit(rt.row.id, user.id, 'player.storm', {
      x, y, strength, radiusTiles, minutes, system: storm.id, actionId,
    });
    // The sky of the world is not what it would have been: that is history, and
    // the world's own record of it reads the same fields a birth does.
    this.emit({
      kind: 'storm',
      severity: round(Math.min(1, strength), 3),
      data: {
        state: 'formed',
        at: { x, y },
        radiusTiles,
        minutes,
        strength: storm.strength,
        windSpeed: round(air.windSpeed, 1),
        windFrom: windCompass(air.windDir),
        driftTilesPerHour: storm.driftTilesPerHour,
        by: user.display_name,
      },
    }, rt);
    for (const record of records) this.broadcast({ type: 'climate', forcing: record, at: tick });
    return { storm, forcings: records, before, after };
  }

  /**
   * Call down a fall: matter from outside the world, which does what matter does.
   *
   * The act's one number is the energy; the crater, the ejecta, the blast and
   * the ring that can take a spark are derived from it (`fall.ts`), never chosen.
   * What it leaves behind are records the world already keeps — a `GroundShift`
   * and some `Fire`s, with the same ids a hand's own acts would use — so the
   * crater is walkable, wettable, drawn and **reversible through
   * `/api/world/ground/:id`**, and the fires burn on their own terms: taking the
   * bowl back puts the ground right again, it does not put out a fire (that has
   * its own record and its own route, because a fire is not the crater).
   *
   * The bodies the blast reached carry the wound: the act reports how many, and
   * whether any of them dies is their own physiology's business on the ticks
   * that follow.
   */
  meteor(rt: WorldRuntime, user: UserRow, req: MeteorRequest): MeteorResult {
    const x = Math.round(Number(req.x));
    const y = Math.round(Number(req.y));
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new PlayerError(400, 'INVALID_INPUT', { field: 'place' });
    const energyT = Number(req.energyT ?? PLAYER.FALL_ENERGY_T);
    if (!Number.isFinite(energyT) || energyT < PLAYER.FALL_ENERGY_MIN_T || energyT > PLAYER.FALL_ENERGY_MAX_T) {
      throw new PlayerError(400, 'FALL_ENERGY', { min: PLAYER.FALL_ENERGY_MIN_T, max: PLAYER.FALL_ENERGY_MAX_T });
    }
    const away = Math.hypot(x - rt.spawn.x, y - rt.spawn.y);
    if (away > PLAYER.FALL_REACH_TILES) {
      throw new PlayerError(400, 'FALL_TOO_FAR', { max: PLAYER.FALL_REACH_TILES, tiles: Math.round(away) });
    }
    const tick = rt.row.tick;
    this.spend(user.id);

    const fall: Fall = { x, y, tick, energyT: round(energyT, 1), by: user.display_name };
    const shift: GroundShift = fallShift(fall, `ground-${rt.sim.groundSeq}`);
    rt.sim.groundSeq += 1;
    const fires = fallFires(rt.row.seed, fall, rt.sim.fireSeq);
    if (fires.length > 0) {
      rt.sim.fireSeq += fires.length;
      rt.sim.fires = [...rt.sim.fires, ...fires];
    }
    rt.sim.ground = [...rt.sim.ground, shift];

    const hits = blastHits(fall, rt.sim.bodies);
    for (const hit of hits) {
      const body = rt.sim.bodies.find((b) => b.id === hit.bodyId);
      if (!body) continue;
      body.injury = Math.min(1, body.injury + hit.injury);
      body.health = Math.max(0, body.health - hit.health);
    }
    const crater = craterOf(fall.energyT);

    const actionId = this.store.insertWorldAction(
      rt.row.id, user.id, tick, 'meteor', null,
      { x, y, energyT: fall.energyT },
      {
        shiftId: shift.id,
        radiusTiles: round(crater.radiusTiles, 2),
        depthM: round(crater.depthM, 1),
        blastRadiusTiles: round(crater.blastRadiusTiles, 2),
        fires: fires.map((f) => f.id),
        hurt: hits.length,
        worst: hits.reduce((worst, h) => Math.max(worst, h.injury), 0),
      },
      // Reversible where it is physical: the ground comes back, the fire does not.
      true,
    );
    this.store.audit(rt.row.id, user.id, 'player.meteor', {
      x, y, energyT: fall.energyT, shiftId: shift.id, fires: fires.length, hurt: hits.length, actionId,
    });
    this.emit({
      kind: 'fall',
      severity: fallSeverity(fall.energyT),
      data: {
        at: { x, y },
        energyT: fall.energyT,
        radiusTiles: Math.round(crater.radiusTiles),
        depthM: Math.round(crater.depthM * 10) / 10,
        blastRadiusTiles: Math.round(crater.blastRadiusTiles),
        hurt: hits.length,
        fires: fires.length,
        groundId: shift.id,
        by: user.display_name,
      },
    }, rt);
    this.broadcast({ type: 'ground', shift, at: tick });
    for (const fire of fires) this.broadcast({ type: 'fire', fire, at: tick });
    return { fall, shift, fires, crater, hits };
  }

  /**
   * Break the ground: a **line** of it that moves, one side down and the other
   * up by the same amount (`fault.ts`).
   *
   * The hand chooses where, how hard and how long, and nothing else: the strike
   * is the grain of the ground at that point, read from the relief exactly as
   * the wind of a place decides where a storm goes. What it leaves behind is a
   * `GroundShift` with a line in it — the same record the dragged brush writes —
   * so the scarp is walkable, wettable, drawn and **reversible through
   * `/api/world/ground/:id`**, and the bodies the jolt reached carry the wound.
   */
  quake(rt: WorldRuntime, user: UserRow, req: QuakeRequest): QuakeResult {
    const x = Math.round(Number(req.x));
    const y = Math.round(Number(req.y));
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new PlayerError(400, 'INVALID_INPUT', { field: 'place' });
    const throwM = Number(req.throwM ?? PLAYER.FAULT_THROW_M);
    if (!Number.isFinite(throwM) || throwM < PLAYER.FAULT_THROW_MIN_M || throwM > PLAYER.FAULT_THROW_MAX_M) {
      throw new PlayerError(400, 'FAULT_THROW', {
        min: PLAYER.FAULT_THROW_MIN_M, max: PLAYER.FAULT_THROW_MAX_M,
      });
    }
    const lengthTiles = Number(req.lengthTiles ?? PLAYER.FAULT_LENGTH_TILES);
    if (
      !Number.isFinite(lengthTiles)
      || lengthTiles < PLAYER.FAULT_LENGTH_MIN_TILES
      || lengthTiles > PLAYER.FAULT_LENGTH_MAX_TILES
    ) {
      throw new PlayerError(400, 'FAULT_LENGTH', {
        min: PLAYER.FAULT_LENGTH_MIN_TILES, max: PLAYER.FAULT_LENGTH_MAX_TILES,
      });
    }
    const away = Math.hypot(x - rt.spawn.x, y - rt.spawn.y);
    if (away > PLAYER.FAULT_REACH_TILES) {
      throw new PlayerError(400, 'FAULT_TOO_FAR', { max: PLAYER.FAULT_REACH_TILES, tiles: Math.round(away) });
    }
    const tick = rt.row.tick;
    this.spend(user.id);

    const quake: Quake = {
      x,
      y,
      bearing: strikeAt(rt.row.seed, x, y),
      lengthTiles: round(lengthTiles, 1),
      throwM: round(throwM, 2),
      tick,
      by: user.display_name,
    };
    const shift = faultShift(quake, `ground-${rt.sim.groundSeq}`);
    rt.sim.groundSeq += 1;
    rt.sim.ground = [...rt.sim.ground, shift];
    const field = faultFieldOf(shift);
    if (!field) throw new PlayerError(400, 'INVALID_INPUT', { field: 'fault' });

    const hits = faultHits(field, rt.sim.bodies);
    for (const hit of hits) {
      const body = rt.sim.bodies.find((b) => b.id === hit.bodyId);
      if (!body) continue;
      body.injury = Math.min(1, body.injury + hit.injury);
      body.health = Math.max(0, body.health - hit.health);
    }
    const bearingDeg = round((quake.bearing * 180) / Math.PI, 0);

    const actionId = this.store.insertWorldAction(
      rt.row.id, user.id, tick, 'quake', null,
      { x, y, throwM: quake.throwM, lengthTiles: quake.lengthTiles },
      {
        shiftId: shift.id,
        bearingDeg,
        widthTiles: round(field.widthTiles, 2),
        halfTiles: round(field.halfTiles, 1),
        hurt: hits.length,
        worst: hits.reduce((worst, h) => Math.max(worst, h.injury), 0),
      },
      // Reversible where it is physical: the ground goes back, a wound does not.
      true,
    );
    this.store.audit(rt.row.id, user.id, 'player.quake', {
      x, y, throwM: quake.throwM, lengthTiles: quake.lengthTiles,
      bearingDeg, shiftId: shift.id, hurt: hits.length, actionId,
    });
    this.emit({
      kind: 'quake',
      severity: faultSeverity(quake.throwM, quake.lengthTiles),
      data: {
        at: { x, y },
        throwM: quake.throwM,
        lengthTiles: quake.lengthTiles,
        widthTiles: round(field.widthTiles, 1),
        bearingDeg,
        hurt: hits.length,
        groundId: shift.id,
        by: user.display_name,
      },
    }, rt);
    this.broadcast({ type: 'ground', shift, at: tick });
    return { quake, shift, field, hits };
  }

  /**
   * Open a vent: matter that **arrives** as well as leaves (`eruption.ts`).
   *
   * The hand chooses where and how much comes up, and nothing else: the cone's
   * radius follows the cube root of the volume, its height is that volume over
   * the lattice sum of its own footprint, the summit hollow is cut out of the
   * cone's own top and the apron runs down the fall line of the ground. What it
   * leaves behind is a `GroundShift` with a vent in it — the same record the
   * dragged brush and the rupture write — so a mountain that came up from below
   * is walkable, wettable, drawn and **reversible through
   * `/api/world/ground/:id`**, and the bodies at the mouth carry the wound.
   *
   * The ledger is stated and not hidden: the record carries the matter that came
   * up and the matter that went back down, because this is the one geometry
   * whose books are open to the planet's interior.
   */
  erupt(rt: WorldRuntime, user: UserRow, req: EruptRequest): EruptResult {
    const x = Math.round(Number(req.x));
    const y = Math.round(Number(req.y));
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new PlayerError(400, 'INVALID_INPUT', { field: 'place' });
    const liftedM3 = Number(req.liftedM3 ?? PLAYER.ERUPT_M3);
    if (!Number.isFinite(liftedM3) || liftedM3 < PLAYER.ERUPT_M3_MIN || liftedM3 > PLAYER.ERUPT_M3_MAX) {
      throw new PlayerError(400, 'ERUPT_VOLUME', {
        min: PLAYER.ERUPT_M3_MIN, max: PLAYER.ERUPT_M3_MAX,
      });
    }
    const away = Math.hypot(x - rt.spawn.x, y - rt.spawn.y);
    if (away > PLAYER.ERUPT_REACH_TILES) {
      throw new PlayerError(400, 'ERUPT_TOO_FAR', { max: PLAYER.ERUPT_REACH_TILES, tiles: Math.round(away) });
    }
    const tick = rt.row.tick;
    this.spend(user.id);

    const eruption: Eruption = {
      x, y, liftedM3: round(liftedM3, 0), tick, by: user.display_name,
    };
    const shift = ventShift(eruption, rt.row.seed, `ground-${rt.sim.groundSeq}`);
    rt.sim.groundSeq += 1;
    rt.sim.ground = [...rt.sim.ground, shift];
    const field = ventFieldOf(shift);
    if (!field) throw new PlayerError(400, 'INVALID_INPUT', { field: 'vent' });

    const fires = ventFires(rt.row.seed, shift, rt.sim.fireSeq);
    if (fires.length > 0) {
      rt.sim.fireSeq += fires.length;
      rt.sim.fires = [...rt.sim.fires, ...fires];
    }
    const hits = ventHits(field, rt.sim.bodies);
    for (const hit of hits) {
      const body = rt.sim.bodies.find((b) => b.id === hit.bodyId);
      if (!body) continue;
      body.injury = Math.min(1, body.injury + hit.injury);
      body.health = Math.max(0, body.health - hit.health);
    }

    const actionId = this.store.insertWorldAction(
      rt.row.id, user.id, tick, 'erupt', null,
      { x, y, liftedM3: eruption.liftedM3 },
      {
        shiftId: shift.id,
        coneM: round(field.coneM, 2),
        coneTiles: round(field.coneTiles, 2),
        craterM: round(field.craterM, 2),
        returnedM3: round(shift.vent?.returnedM3 ?? 0, 1),
        flowTiles: round(field.flowTiles, 2),
        fires: fires.map((f) => f.id),
        hurt: hits.length,
        worst: hits.reduce((worst, h) => Math.max(worst, h.injury), 0),
      },
      // Reversible where it is physical: the ground goes back, a wound does not.
      true,
    );
    this.store.audit(rt.row.id, user.id, 'player.erupt', {
      x, y, liftedM3: eruption.liftedM3, shiftId: shift.id, fires: fires.length, hurt: hits.length, actionId,
    });
    this.emit({
      kind: 'vent',
      severity: eruptionSeverity(eruption.liftedM3),
      data: {
        at: { x, y },
        liftedM3: eruption.liftedM3,
        returnedM3: round(shift.vent?.returnedM3 ?? 0, 1),
        coneM: round(field.coneM, 1),
        coneTiles: round(field.coneTiles, 1),
        craterM: round(field.craterM, 1),
        flowTiles: round(field.flowTiles, 1),
        hurt: hits.length,
        fires: fires.length,
        groundId: shift.id,
        by: user.display_name,
      },
    }, rt);
    this.broadcast({ type: 'ground', shift, at: tick });
    for (const fire of fires) this.broadcast({ type: 'fire', fire, at: tick });
    return { eruption, shift, field, fires, hits };
  }

  /**
   * Take a perturbation back before its time: the air returns to what the seed
   * gives it. Only the hand that placed it, or an administrator, may do this.
   *
   * An id may name one field record or a whole storm (`system`): taking a storm
   * back drops the four fields it is made of, because half a storm is a wind
   * with no rain in it — a weather that never happened.
   */
  revoke(rt: WorldRuntime, user: UserRow, id: string): { id: string; tick: number; removed: number } {
    const hits = rt.sim.forcings.filter((f) => f.id === id || f.system === id);
    if (hits.length === 0) throw new PlayerError(404, 'FORCING_NOT_FOUND', { id });
    if (hits.some((f) => f.by !== user.id) && user.role !== 'admin') throw new PlayerError(403, 'NOT_YOURS', { id });
    rt.sim.forcings = rt.sim.forcings.filter((f) => f.id !== id && f.system !== id);
    const tick = rt.row.tick;
    const system = hits.find((f) => f.system)?.system ?? null;
    const actionId = this.store.insertWorldAction(
      rt.row.id, user.id, tick, 'unforce', null,
      { id }, { id, removed: true, records: hits.length, system }, false,
    );
    this.store.audit(rt.row.id, user.id, 'player.unforce', { id, records: hits.length, system, actionId });
    this.broadcast({ type: 'climate', removed: id, system, at: tick });
    return { id, tick, removed: hits.length };
  }

  /** The perturbations in force, and the ones whose time is over but not yet swept. */
  forcings(rt: WorldRuntime): ClimateForcing[] {
    return rt.sim.forcings.filter((f) => f.until > rt.row.tick);
  }

  /**
   * Move the ground: matter leaves a bowl and is laid down downhill.
   *
   * The act writes **state** — the record enters the snapshot and the digest,
   * and the elevation field every reader uses is the planet's plus this bowl —
   * so the tiles, the water, the slope a body climbs and the air above the new
   * height all change with it. Matter is conserved (`ground.ts`), there is no
   * border where the moved ground meets the untouched ground, the direction is
   * the planet's own downhill, and the act can be taken back, which is what
   * makes it a record and not a scar.
   */
  moveGround(rt: WorldRuntime, user: UserRow, req: GroundRequest): GroundResult {
    let x = Math.round(Number(req.x));
    let y = Math.round(Number(req.y));
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new PlayerError(400, 'INVALID_INPUT', { field: 'place' });
    const mode: GroundMode = GROUND_MODES.includes(req.mode as GroundMode) ? (req.mode as GroundMode) : 'dig';
    // A levelling, a filling and a smoothing have no depth: how far they move
    // that ground is a property of the ground, not of a slider. The other two
    // are the hand's depth, and it is checked.
    const reads = mode === 'level' || mode === 'fill' || mode === 'smooth';
    // The two water verbs move water and no ground: there is no depth to give
    // and no heap to lay, and the quantity they take is a volume, below.
    const waterMode = isWaterMode(mode);
    const depthM = reads || waterMode ? 0 : Number(req.depthM ?? PLAYER.SHIFT_DEPTH_M);
    if (!reads && !waterMode
      && (!Number.isFinite(depthM) || depthM < PLAYER.SHIFT_DEPTH_MIN_M || depthM > PLAYER.SHIFT_DEPTH_MAX_M)) {
      throw new PlayerError(400, 'SHIFT_DEPTH', { min: PLAYER.SHIFT_DEPTH_MIN_M, max: PLAYER.SHIFT_DEPTH_MAX_M });
    }
    const strength = mode === 'smooth' ? Number(req.strength ?? PLAYER.BRUSH_STRENGTH) : 0;
    if (mode === 'smooth'
      && (!Number.isFinite(strength) || strength < PLAYER.BRUSH_STRENGTH_MIN || strength > PLAYER.BRUSH_STRENGTH_MAX)) {
      throw new PlayerError(400, 'BRUSH_STRENGTH', {
        min: PLAYER.BRUSH_STRENGTH_MIN, max: PLAYER.BRUSH_STRENGTH_MAX,
      });
    }
    const spreadTiles = waterMode ? 0 : Math.round(Number(req.spreadTiles ?? PLAYER.SHIFT_SPREAD_TILES));
    if (!waterMode && (!Number.isFinite(spreadTiles)
      || spreadTiles < PLAYER.SHIFT_SPREAD_MIN_TILES || spreadTiles > PLAYER.SHIFT_SPREAD_MAX_TILES)) {
      throw new PlayerError(400, 'SHIFT_SPREAD', { min: PLAYER.SHIFT_SPREAD_MIN_TILES, max: PLAYER.SHIFT_SPREAD_MAX_TILES });
    }

    // A stroke is the footprint; without one the act is the circle tool's bowl,
    // which is what every record older than the brush is read as.
    let cells: number[] | undefined;
    let radiusTiles = Math.round(Number(req.radiusTiles ?? PLAYER.SHIFT_RADIUS_TILES));
    if (req.stroke !== undefined) {
      if (!Array.isArray(req.stroke) || req.stroke.length < 2 || req.stroke.length % 2 !== 0
        || req.stroke.length / 2 > PLAYER.BRUSH_STROKE_MAX_TILES) {
        throw new PlayerError(400, 'BRUSH_STROKE', { maxTiles: PLAYER.BRUSH_STROKE_MAX_TILES });
      }
      const samples: number[] = [];
      for (const v of req.stroke) {
        const n = Number(v);
        if (!Number.isFinite(n)) throw new PlayerError(400, 'BRUSH_STROKE', { maxTiles: PLAYER.BRUSH_STROKE_MAX_TILES });
        samples.push(Math.round(n));
      }
      const brushRadius = Math.round(Number(req.brushRadius ?? PLAYER.BRUSH_RADIUS_TILES));
      if (!Number.isFinite(brushRadius)
        || brushRadius < PLAYER.BRUSH_RADIUS_MIN_TILES || brushRadius > PLAYER.BRUSH_RADIUS_MAX_TILES) {
        throw new PlayerError(400, 'BRUSH_RADIUS', {
          min: PLAYER.BRUSH_RADIUS_MIN_TILES, max: PLAYER.BRUSH_RADIUS_MAX_TILES,
        });
      }
      // The path is the hand's; the place of the act is where the hand began.
      x = samples[0];
      y = samples[1];
      for (let i = 0; i < samples.length; i += 2) {
        if (Math.hypot(samples[i] - x, samples[i + 1] - y) > PLAYER.BRUSH_REACH_TILES) {
          throw new PlayerError(400, 'BRUSH_REACH', { maxTiles: PLAYER.BRUSH_REACH_TILES });
        }
      }
      const shape: BrushShape = req.shape === 'square' ? 'square' : 'disc';
      cells = brushCells(strokeTiles(samples), brushRadius, shape);
      if (cells.length < 2 || cells.length / 2 > PLAYER.BRUSH_MAX_TILES) {
        throw new PlayerError(400, 'BRUSH_AREA', { maxTiles: PLAYER.BRUSH_MAX_TILES });
      }
      // How wide the act is, for the cooldown's own question ("is this the same
      // ground?") and for the circle-shaped deposit search.
      let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
      for (let i = 0; i < cells.length; i += 2) {
        if (cells[i] < minX) minX = cells[i];
        if (cells[i] > maxX) maxX = cells[i];
        if (cells[i + 1] < minY) minY = cells[i + 1];
        if (cells[i + 1] > maxY) maxY = cells[i + 1];
      }
      radiusTiles = Math.max(1, Math.round(Math.hypot(maxX - minX, maxY - minY) / 2));
    } else if (!Number.isFinite(radiusTiles)
      || radiusTiles < PLAYER.SHIFT_RADIUS_MIN_TILES || radiusTiles > PLAYER.SHIFT_RADIUS_MAX_TILES) {
      throw new PlayerError(400, 'SHIFT_RADIUS', { min: PLAYER.SHIFT_RADIUS_MIN_TILES, max: PLAYER.SHIFT_RADIUS_MAX_TILES });
    }

    const tick = rt.row.tick;
    // **The hand may work on wet ground, and the world says what the water did.**
    //
    // This used to be a refusal: matter was taken only from ground a hand could
    // stand on. The refusal was defensible and it made two of the four things a
    // hand most wants to do with water impossible — deepening a bed and taking a
    // lake away — so it was replaced by measurement rather than by permission.
    //
    // Nothing about the water is decided here. `waterAt` is the one reader of
    // the field every other part of the world uses; the act reports what the
    // water was at its centre before and the hydrology of `basinOf` reports what
    // the whole of its ground holds after. A hand that sinks a hollow has made a
    // lake because the water arrived, not because a mode said `lake`.
    const here = tileAt(rt.row.seed, x, y, rt.sim.ground);
    let wetBefore = 0;
    if (cells) {
      for (let i = 0; i < cells.length; i += 2) {
        if (waterAt(rt.row.seed, cells[i], cells[i + 1], undefined, rt.sim.ground).kind) wetBefore++;
      }
    } else if (here.water) {
      wetBefore = 1;
    }
    // The material of one slide is still settling while the next begins.
    // Water does not settle: the cooldown exists because the material of one
    // slide is still moving while the next begins, and a body of water set down
    // is where it is at once. The budget still binds both, and so does the
    // world's answer about the ground.
    const last = this.store.lastPlaceActionTick(rt.row.id, 'shift', x, y, radiusTiles + PLAYER.SHIFT_OVERLAP_TILES, tick);
    if (!waterMode && last != null && tick - last < PLAYER.SHIFT_COOLDOWN_MINUTES) {
      throw new PlayerError(429, 'TOO_SOON', { minutes: Math.ceil(PLAYER.SHIFT_COOLDOWN_MINUTES - (tick - last)) });
    }

    // The three verbs that read the ground cannot be painted on nothing: there
    // is no plane to level, no hollow to fill and no relief to rake in a place
    // nobody pointed at.
    if ((reads || waterMode) && !cells) throw new PlayerError(400, 'GROUND_NEEDS_STROKE', { mode });

    // The water is measured before it is written, on the ground as it stands:
    // a pour that the bowl cannot hold is a hand that poured water away, and a
    // drain with nothing to drain does not exist. Neither is a mode the world
    // grants or forbids — both are what `pool.ts` measured.
    let pool: PoolLine | undefined;
    let movedM3 = 0;
    if (waterMode && cells) {
      const volumeM3 = Number(req.volumeM3 ?? PLAYER.WATER_VOLUME_M3);
      if (!Number.isFinite(volumeM3)
        || volumeM3 < PLAYER.WATER_VOLUME_MIN_M3 || volumeM3 > PLAYER.WATER_VOLUME_MAX_M3) {
        throw new PlayerError(400, 'WATER_VOLUME', {
          min: PLAYER.WATER_VOLUME_MIN_M3, max: PLAYER.WATER_VOLUME_MAX_M3,
        });
      }
      if (mode === 'pour') {
        const poured = pourInto(rt.row.seed, rt.sim.ground, cells, volumeM3);
        // A basin wider than the tool carries is a sea: the hand would be
        // pouring water into water, and the record would be hundreds of
        // thousands of tiles. The refusal says which body it found.
        if (poured.capped) throw new PlayerError(409, 'BASIN_TOO_WIDE', { maxTiles: PLAYER.POUR_MAX_TILES });
        if (poured.heldM3 <= 0) {
          throw new PlayerError(409, 'NO_CONTAINER', {
            rimM: round(poured.rimM, 1), bedM: round(poured.bedM, 1), spilledM3: poured.spilledM3,
          });
        }
        pool = poolLine('pour', poured);
        movedM3 = poured.heldM3 + poured.spilledM3;
        // The water stands over the **basin**, not over the brush: the record
        // keeps the ground the water covers, which is what the map draws and
        // what the bodies drink from.
        cells = poured.cells;
      } else {
        const drained = drainFrom(rt.row.seed, rt.sim.ground, cells, volumeM3);
        if (!drained) throw new PlayerError(409, 'NO_WATER', { mode });
        pool = poolLine('drain', drained);
        movedM3 = drained.removedM3;
        cells = drained.cells;
      }
    }

    // The earth this act takes — read from the ground as it stands *before* the
    // act, where the hand works. It is what the hand digs out and what it lays
    // at the end of the run: a causeway is the earth of the bank it was cut
    // from, and a basin dug into clay is clay. A water act moves no ground, so
    // it takes no earth.
    const earthTaken = waterMode ? null : planetMaterialAt(rt.row.seed, x, y, rt.sim.ground);
    const probe: GroundShift = {
      id: `ground-${rt.sim.groundSeq}`,
      x, y, radiusTiles, dropM: depthM, spreadTiles, tick, by: user.id,
      ...(earthTaken ? { material: earthTaken } : {}),
      ...(cells ? { cells, mode } : {}),
      ...(pool ? { pool } : {}),
      ...(reads && cells && mode !== 'smooth'
        ? { planeM: groundPlaneOf(mode, rt.row.seed, rt.sim.ground, cells) ?? undefined }
        : {}),
      ...(mode === 'smooth' && cells
        ? {
          strength,
          biasM: groundBiasOf(rt.row.seed, rt.sim.ground, cells),
        }
        : {}),
    };
    // How much matter the act moves, on the ground as it stands: the same
    // measurement the map promised before the hand pressed, so the budget and
    // the preview cannot disagree.
    // The matter a water act spends is the water it moved, and the ground it
    // moved is nothing: the budget is of matter, whichever state it is in.
    probe.volumeM3 = waterMode ? movedM3 : shiftVolumeM3(rt.row.seed, rt.sim.ground, probe);
    const shape = groundShapeOf(rt.row.seed, probe);
    const dayStart = Math.floor(tick / WORLD.MINUTES_PER_DAY) * WORLD.MINUTES_PER_DAY;
    const spent = this.store.shiftedVolumeSince(rt.row.id, dayStart);
    const left = PLAYER.SHIFT_BUDGET_M3_PER_DAY - spent;
    if (left <= 0 || shape.volumeM3 > left) {
      throw new PlayerError(429, 'BUDGET_SPENT', { left: Math.max(0, Math.round(left)), volumeM3: Math.round(shape.volumeM3) });
    }
    this.spend(user.id);

    const beforeHeight = heightWith(rt.row.seed, x, y, rt.sim.ground);
    // The ground as it stands *before* the act: the water report reads the
    // hydrology of this field plus this one record, which is exactly what the
    // world will have one line below.
    const prior = rt.sim.ground;
    // Replaced, never mutated: the body layer compares by reference to know that
    // the ground of the band is no longer the ground of the seed.
    rt.sim.ground = [...prior, probe];
    rt.sim.groundSeq += 1;
    rt.bodyWorld.setShifts(rt.sim.ground);

    const afterHeight = heightWith(rt.row.seed, x, y, rt.sim.ground);
    const depositX = Math.round(shape.depositX);
    const depositY = Math.round(shape.depositY);
    const waterThence = waterAt(rt.row.seed, x, y, undefined, rt.sim.ground);
    const outcome: GroundResult = {
      shift: probe,
      before: { height: round(beforeHeight, 1), level: levelOfHeight(beforeHeight) },
      after: { height: round(afterHeight, 1), level: levelOfHeight(afterHeight) },
      deposit: { x: depositX, y: depositY, height: round(heightWith(rt.row.seed, depositX, depositY, rt.sim.ground), 1) },
      volumeM3: Math.round(shape.volumeM3),
      // What was taken and what is now lying there: the same earth, stated once.
      earth: earthTaken,
      water: basinOf(rt.row.seed, prior, probe),
      waterAtCentre: {
        before: { kind: here.water?.kind ?? null, depth: round(here.water?.depth ?? 0, 2) },
        after: { kind: waterThence.kind, depth: round(waterThence.depth, 2) },
      },
    };
    const painted = cells ? { tiles: cells.length / 2, mode } : {};
    const actionId = this.store.insertWorldAction(
      rt.row.id, user.id, tick, 'shift', null,
      {
        x, y, radiusTiles, depthM, spreadTiles, ...(cells ? { cells, mode } : {}),
        ...(earthTaken ? { material: earthTaken } : {}),
        ...(pool ? { volumeM3: round(movedM3, 0) } : {}),
        ...(probe.planeM != null ? { planeM: round(probe.planeM, 2) } : {}),
        ...(mode === 'smooth' ? { strength, biasM: round(probe.biasM ?? 0, 3) } : {}),
      }, outcome, true,
    );
    this.store.audit(rt.row.id, user.id, 'player.shift', {
      x, y, radiusTiles, depthM, spreadTiles, ...painted, volumeM3: outcome.volumeM3,
      ...(earthTaken ? { material: earthTaken } : {}),
      ...(probe.planeM != null ? { planeM: round(probe.planeM, 2) } : {}), actionId,
    });
    // The shape of the planet is not what it would have been: that is history.
    this.emit({
      kind: 'ground',
      severity: round(Math.min(1, shape.volumeM3 / PLAYER.SHIFT_BUDGET_M3_PER_DAY), 3),
      data: {
        place: { x, y },
        before: outcome.before,
        after: outcome.after,
        deposit: outcome.deposit,
        volumeM3: outcome.volumeM3,
        // What the ground there is made of, in the chronicle as in the record: a
        // causeway of sand and a pit dug into clay are not the same event.
        earth: outcome.earth,
        ...painted,
        // The water is part of what happened, not a decoration on the report: a
        // hollow that filled and a lake that was taken away are both events of
        // the world, and a chronicle that recorded only the heights would say
        // the ground moved and leave out why it matters.
        water: {
          kind: outcome.water.kind,
          floodedShare: round(outcome.water.floodedShare, 3),
          drainedShare: round(outcome.water.drainedShare, 3),
          maxDepthM: outcome.water.maxDepthM,
          surfaceM: outcome.water.surfaceM,
        },
        wetBefore,
        // A water act says what the water became, in the record's own numbers:
        // how much stands, how much ran off, how much was taken and from what.
        ...(pool
          ? {
            pool: {
              verb: pool.verb,
              heldM3: pool.heldM3,
              spilledM3: pool.spilledM3,
              removedM3: pool.removedM3,
              surfaceM: round(pool.surfaceM, 1),
              tookFromM: pool.tookFromM == null ? null : round(pool.tookFromM, 1),
            },
          }
          : {}),
        by: user.display_name,
      },
    }, rt);
    this.broadcast({ type: 'ground', shift: probe, at: tick });
    return outcome;
  }

  /**
   * Take a moved ground back before the world builds anything on it: the planet
   * is the seed's again. Only the hand that moved it, or an administrator.
   */
  unmoveGround(rt: WorldRuntime, user: UserRow, id: string): { id: string; tick: number } {
    const record = rt.sim.ground.find((g) => g.id === id);
    if (!record) throw new PlayerError(404, 'SHIFT_NOT_FOUND', { id });
    // A cut is not the hand's to take back: it is the hole a heap left, and the
    // matter is standing in the heap. Putting the ground back would create it a
    // second time; the heap is what has to go, and only by the world's own means.
    if (record.cut) throw new PlayerError(409, 'SHIFT_NOT_HAND', { id });
    if (record.by !== user.id && user.role !== 'admin') throw new PlayerError(403, 'NOT_YOURS', { id });
    rt.sim.ground = rt.sim.ground.filter((g) => g.id !== id);
    rt.bodyWorld.setShifts(rt.sim.ground);
    const tick = rt.row.tick;
    const actionId = this.store.insertWorldAction(rt.row.id, user.id, tick, 'unshift', null, { id }, { id, removed: true }, false);
    this.store.audit(rt.row.id, user.id, 'player.unshift', { id, actionId });
    this.broadcast({ type: 'ground', removed: id, at: tick });
    return { id, tick };
  }

  /** The ground this world has moved, oldest first. */
  groundMoved(rt: WorldRuntime): GroundShift[] {
    return rt.sim.ground;
  }

  /**
   * Set the ground of a place alight.
   *
   * The hand gives the world a spark and nothing else: where it lands, which way
   * the wind will carry it and how far it gets are the world's own business
   * (`spreadRate` reads the air and the ground, tick after tick). What the hand
   * cannot do is light wet ground, ground that carries nothing to burn, ground
   * under water, or the same ground twice in a day — and every refusal names the
   * reason instead of failing silently.
   */
  lightFire(rt: WorldRuntime, user: UserRow, req: FireRequest): FireResult {
    const x = Math.round(Number(req.x));
    const y = Math.round(Number(req.y));
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new PlayerError(400, 'INVALID_INPUT', { field: 'place' });
    const tick = rt.row.tick;
    const refusal = ignitionRefusal(rt.row.seed, tick, x, y);
    if (refusal) throw new PlayerError(409, refusal, { x, y });
    const running = this.fires(rt).filter((f) => f.until == null).length;
    if (running >= PLAYER.FIRE_ACTIVE_MAX) {
      throw new PlayerError(429, 'TOO_MANY_FIRES', { max: PLAYER.FIRE_ACTIVE_MAX });
    }
    const last = this.store.lastPlaceActionTick(rt.row.id, 'fire', x, y, PLAYER.FIRE_OVERLAP_TILES, tick);
    if (last != null && tick - last < PLAYER.FIRE_COOLDOWN_MINUTES) {
      throw new PlayerError(429, 'TOO_SOON', { minutes: Math.ceil(PLAYER.FIRE_COOLDOWN_MINUTES - (tick - last)) });
    }
    const dayStart = Math.floor(tick / WORLD.MINUTES_PER_DAY) * WORLD.MINUTES_PER_DAY;
    const today = this.store.firesSince(rt.row.id, dayStart);
    if (today >= PLAYER.FIRE_MAX_PER_DAY) {
      throw new PlayerError(429, 'BUDGET_SPENT', { left: 0, max: PLAYER.FIRE_MAX_PER_DAY });
    }
    this.spend(user.id);

    const head = headOf(rt.row.seed, tick, x, y);
    const fire: Fire = {
      id: `fire-${rt.sim.fireSeq}`,
      x, y, tick,
      dx: head.dx, dy: head.dy,
      windSpeed: head.windSpeed,
      // A spark is a front of no reach yet: every sector starts at `SPARK_TILES`
      // and grows only over ground that carries a flame.
      radii: new Array(FIRE.SECTORS).fill(FIRE.SPARK_TILES),
      until: null,
      by: user.id,
    };
    // Replaced, never mutated: the body layer and the browser compare by content.
    rt.sim.fires = [...rt.sim.fires, fire];
    rt.sim.fireSeq += 1;
    rt.bodyWorld.setFires(rt.sim.fires);

    const air = weatherAt(rt.row.seed, tick, x, y, undefined, rt.sim.forcings);
    const outcome: FireResult = {
      fire,
      fuel: round(fuelAt(rt.row.seed, x, y), 3),
      windSpeed: round(air.windSpeed, 1),
      humidity: round(air.humidity, 2),
      category: weatherCategory(air),
    };
    const actionId = this.store.insertWorldAction(
      rt.row.id, user.id, tick, 'fire', null,
      { x, y }, outcome, true,
    );
    this.store.audit(rt.row.id, user.id, 'player.fire', {
      x, y, fuel: outcome.fuel, windSpeed: outcome.windSpeed, humidity: outcome.humidity, actionId,
    });
    // The ground is alight: that is history, whoever was watching.
    this.emit({
      kind: 'fire',
      severity: 0.35,
      data: {
        state: 'lit',
        at: { x, y },
        fuel: outcome.fuel,
        windSpeed: outcome.windSpeed,
        humidity: outcome.humidity,
        by: user.display_name,
      },
    }, rt);
    this.broadcast({ type: 'fire', fire, at: tick });
    return outcome;
  }

  /**
   * Put a fire out before its time, or take back one that has already gone:
   * the ground the record had burnt is the ground the seed gives again. Only the
   * hand that lit it, or an administrator, may do this.
   */
  extinguish(rt: WorldRuntime, user: UserRow, id: string): { id: string; tick: number } {
    const record = rt.sim.fires.find((f) => f.id === id);
    if (!record) throw new PlayerError(404, 'FIRE_NOT_FOUND', { id });
    if (record.by !== user.id && user.role !== 'admin') throw new PlayerError(403, 'NOT_YOURS', { id });
    rt.sim.fires = rt.sim.fires.filter((f) => f.id !== id);
    rt.bodyWorld.setFires(rt.sim.fires);
    const tick = rt.row.tick;
    const actionId = this.store.insertWorldAction(rt.row.id, user.id, tick, 'unfire', null, { id }, { id, removed: true }, false);
    this.store.audit(rt.row.id, user.id, 'player.unfire', { id, actionId });
    this.broadcast({ type: 'fire', removed: id, at: tick });
    return { id, tick };
  }

  /** The fronts this world has, burning or out: the browser draws what it reads. */
  fires(rt: WorldRuntime): Fire[] {
    return rt.sim.fires;
  }

  /** The conversation with one body, oldest first: what it remembers of being addressed. */
  conversation(rt: WorldRuntime, bodyId: string, limit = 20): Array<{ tick: number; said: string; answer: string; via: string; model: string | null }> {
    return this.store.listConversations(rt.row.id, bodyId, limit)
      .map((c) => ({ tick: c.tick, said: c.said, answer: c.answer, via: c.via, model: c.model }));
  }
}
