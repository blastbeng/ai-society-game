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

import {
  BODY, COLLECTIVE, NAMING, ONTOLOGY, POLICY, TALK, WILL, agreedDecision, applyCollective, ageYearsAt, canRaise, collectiveCandidate,
  copyWord, curationInForce, failingNeedOf, factsOfBody, holdsSignature, knows, labelWorldBatch, leaderOf, leadsWith, nameIdea, nameText, openTalk,
  poolCoverage, proposeFromHistory, reflexChoices, ruleSignature, settlementSignature, standingOf, talkCandidate, windPaysForALee, wordIndex, worldTime,
  energyFraction, openCamps, openPeoples, peopleOf, peopleOfCamp, peopleSignature,
  ACCORD, accordDue, accordQuestion, accordRetryMinutes, brokenAccordsOn, latestAccordOnWrongs, newAccord,
  openAccordBetween, openPeopleConflicts, parseAccordAnswer, peopleConflictLineage,
  type Accord, type AccordReading, type PeopleConflict,
  type Body, type CollectiveCluster, type Lexeme, type People, type ReflexChoice, type Settlement, type Talk, type TalkLine, type Technique,
} from '@ais/world';
import { sampleId, type BatchCuration, type PolicyRecord } from '@ais/policy';
// The will lives behind its own entry point so that the browser bundle never
// carries the validator (zod) for a decision that is made on the server.
import {
  collectivePrompt, curationObservation, curationPrompt, inventionPrompt, observe, observeCollective, observeForInvention,
  parseConceptClaim, parseCuration, parseIntention, willPrompt,
  type Intention,
} from '@ais/world/will';
import {
  parseTalk, silentLine, talkPrompt, talkSide, type SpeechLang, type TalkContext, type TalkSide,
} from '@ais/world/speech';
import {
  conceptNamingPrompt, conditionsOfRule, inheritedParts, nameFor, namingPrompt, parseConceptWord, parseName,
  peopleNamingPrompt, reflexName, settlementNamingPrompt, type BandHabit, type PersonName, type PersonToName,
} from '@ais/world/naming';
import { LlmClient, LlmUnavailable, jsonFromText, type LlmMetrics } from '@ais/llm';
import type { MemoryStore } from '@ais/memory';
import { talkMemories } from './remember';
import { noteProduced, type SimEvent, type WorldRuntime } from './sim';

/** One answered deliberation, as it is persisted and replayed. */
export interface JournalEntry {
  tick: number;
  bodyId: string;
  /**
   * What was asked: an order for the next step (`intention`), an idea about one
   * of the body's own outcomes (`concept`), what a group of bodies should do
   * together (`collective`), what a mind should learn from next (`curate`), a
   * name or a word. Absent in a snapshot written before the open ontology
   * existed, where every entry was an intention.
   */
  kind?: 'intention' | 'concept' | 'collective' | 'name' | 'talk' | 'curate' | 'accord';
  /**
   * The minds a collective answer bound, when the question was asked of a group:
   * the seed body's own id is `bodyId`, the rest are here. Kept because replay
   * must know *who* decided together without re-deriving the group from a state
   * that has since moved.
   */
  members?: string[];
  /** The need the group had in common, in the body layer's own name for it. */
  need?: string;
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
  /**
   * What the two said, when the entry is an exchange a mind wrote: the lines as
   * they were delivered, in order. Nothing in the simulation ever reads this back
   * — a conversation changes no decision (`relation.keptCompany` is moved by the
   * minutes, not by the words) — but it is what the mind answered, and every
   * answer that was used belongs in the record that a replay reads instead of a
   * network. An exchange no mind answered is not here at all: its silence is
   * recomputed from the same state.
   */
  spoken?: TalkLine[];
  accepted: boolean;
  /** Why an answer was refused: `schema`, `half-a-place`, `too-far`, … */
  reason: string | null;
}

/**
 * What the world says about a question it could not have answered.
 *
 * A chain that ends unanswered has exactly one sentence to give — the minute's
 * requests are spent, no answer came within twenty seconds, every model in the
 * chain was cut off before it finished — and that sentence is what belongs in
 * the sheet. The per-model autopsy (`a/one: HTTP 500; b/two: timeout`) is a log
 * line, not a state: shown as "last error" it tells an operator that the gateway
 * is broken when what happened is that one model in the middle of a chain of six
 * was slow.
 */
function said(err: unknown): string {
  if (err instanceof LlmUnavailable) return err.summary.slice(0, 240);
  return err instanceof Error ? err.message.slice(0, 240) : String(err).slice(0, 240);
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
  /** How often the world looks for a group that must decide, in simulated minutes. */
  conveneMinutes: number;
  /** Groups that decided together, and the last minute one did. */
  convened: number;
  lastConveneTick: number | null;
  /** Answers a model gave for a group that the validator refused. */
  conveneRefused: number;
  /** How often the world asks for a name for somebody who has none. */
  nameMinutes: number;
  /** Bodies named since the world began, and names a validator refused. */
  named: number;
  refusedNames: number;
  lastNameTick: number | null;
  /** How often the world asks for a word for an idea nobody has named yet. */
  wordMinutes: number;
  /** How often the world lets two people speak, and how many exchanges it made. */
  talkMinutes: number;
  talked: number;
  lastTalkTick: number | null;
  /** Ideas named since the world began, and words a validator refused. */
  namedIdeas: number;
  refusedWords: number;
  lastNameConceptTick: number | null;
  /** How often the world asks for a word for an unnamed settlement. */
  placeMinutes: number;
  /** Settlements named since the world began, and place names a validator refused. */
  namedPlaces: number;
  refusedPlaces: number;
  lastNamePlaceTick: number | null;
  /** How often the world asks for a word for a people nobody has named yet. */
  peopleMinutes: number;
  /** Peoples named since the world began, and people names a validator refused. */
  namedPeoples: number;
  refusedPeoples: number;
  lastNamePeopleTick: number | null;
  /** How often the world asks whether two peoples lay their wrongs down (S6). */
  accordMinutes: number;
  /** Accords made since the world began, and questions refused or not due. */
  accordsMade: number;
  refusedAccords: number;
  lastAccordTick: number | null;
  /**
   * How often the world asks what its shared mind should learn from next (S5).
   *
   * The constitution's clause that the pipeline curating the training batch is
   * driven by the chain, made into a question: a model is shown the lives the band
   * has lived — each one a body, a minute, an act, the gain its own stores
   * measured, and how many times it has already been read — and decides which of
   * them the next step reads and how much each counts. It is asked outside the
   * tick; with the chain off, late or refusing, the world labels the batch from the
   * measured outcomes itself. `curatedBy` says which of the two the mind last read.
   */
  curateMinutes: number;
  /** Choices a model made that a step read. */
  curated: number;
  /** Choices refused: a sentence about lives the band never lived, or with no shape. */
  refusedCuration: number;
  lastCurateTick: number | null;
  /** Who the batch in force was chosen by: `reflex`, or the model that answered. */
  curatedBy: string | null;
  /** Share of the band's lived experience the shared mind has actually read. */
  coverage: number;
  /**
   * The council's own clock: how many questions are outstanding, how many the
   * real-time floor or the ceiling has held back since the process started, and
   * the floor itself. A world observed at 8192x shows its cost here.
   */
  outstanding: number;
  heldBack: number;
  minRealMs: number;
  maxInFlight: number;
  llm: LlmMetrics;
}

export interface DeliberatorOptions {
  client?: LlmClient | null;
  cadenceMinutes?: number;
  inventMinutes?: number;
  /** How often the world asks a group what to do (simulated minutes). */
  conveneMinutes?: number;
  /** How often the world asks for a name for somebody who has none. */
  namingMinutes?: number;
  /** How often the world asks for a word for an idea nobody has named yet. */
  wordMinutes?: number;
  /** How often the world asks for a word for a settlement nobody has named yet. */
  placeMinutes?: number;
  /** How often the world asks for a word for a people nobody has named yet. */
  peopleMinutes?: number;
  /** How often the world asks whether two peoples lay their wrongs down (S6). */
  accordMinutes?: number;
  /** How often the world lets two people who could speak do it, simulated minutes. */
  talkMinutes?: number;
  /** How often the world asks what its shared mind should learn from next, simulated minutes. */
  curateMinutes?: number;
  /** How long a silence buys before the question is asked again (simulated minutes). */
  curateRetryMinutes?: number;
  /**
   * The language the people of this world are *heard* in. The words are the
   * interface's translation of what the bodies say, exactly as the chronicle
   * translates the events it tells: the world's own invented words are never
   * translated, and a body has no language of its own to be faithful to.
   */
  talkLang?: SpeechLang;
  /**
   * Where an exchange that just happened is announced to the screens. An
   * interface concern only: the words are already in the state, in the chronicle
   * and in the journal, and a world with nobody watching says them to nobody.
   */
  broadcast?: (message: Record<string, unknown>) => void;
  /**
   * Where an idea that arrived from outside the tick goes into the chronicle.
   * The ticker owns the event store; the will must not reach into it, and the
   * world must still be able to say that something was invented — or that an
   * idea the world had lost has come back.
   */
  emit?: (event: SimEvent, rt: WorldRuntime) => void;
  /**
   * The least real time between two questions of the same kind, in milliseconds
   * (`WILL.MIN_REAL_MS`). A cadence is expressed in the world's own minutes; the
   * council that answers it is a finite resource on a wall clock, and without
   * this floor a world observed at 8192x asks on every tick — see the parameter
   * itself for the measurement that found it.
   */
  minRealMs?: number;
  /** How many questions of the whole will may be outstanding at once (`WILL.MAX_IN_FLIGHT`). */
  maxInFlight?: number;
  /**
   * Where what a body lived is written down, so that it can be recalled later.
   * The store is not state of the world and never enters the snapshot: it is the
   * mind's own record of the hours it has had, and a world with no store is a
   * world whose people remember nothing beyond their bonds — which is exactly
   * what the engine was before the store existed.
   */
  memory?: MemoryStore | null;
  /** The clock the floor is measured on. Injectable so a test need not sleep. */
  now?: () => number;
}

export class Deliberator {
  private readonly client: LlmClient | null;
  private readonly cadence: number;
  private readonly inventCadence: number;
  private readonly conveneCadence: number;
  private readonly namingCadence: number;
  private readonly wordCadence: number;
  private readonly placeCadence: number;
  private readonly peopleCadence: number;
  private readonly accordCadence: number;
  private readonly curateCadence: number;
  private readonly curateRetry: number;
  private readonly emit: ((event: SimEvent, rt: WorldRuntime) => void) | null;
  private readonly talkCadence: number;
  private readonly talkLang: SpeechLang;
  private readonly broadcast: ((message: Record<string, unknown>) => void) | null;
  private lastAskTick: number | null = null;
  private lastInventTick: number | null = null;
  private lastConveneTick: number | null = null;
  private inFlight = false;
  private inventInFlight = false;
  private conveneInFlight = false;
  private cursor = 0;
  private inventCursor = 0;
  private asked = 0;
  private accepted = 0;
  private refused = 0;
  private invented = 0;
  private refusedClaims = 0;
  private convened = 0;
  private conveneRefused = 0;
  private lastNameTick: number | null = null;
  private lastNameConceptTick: number | null = null;
  private lastNamePlaceTick: number | null = null;
  private lastNamePeopleTick: number | null = null;
  private nameInFlight = false;
  private wordInFlight = false;
  private placeInFlight = false;
  private peopleInFlight = false;
  private named = 0;
  private refusedNames = 0;
  private namedIdeas = 0;
  private refusedWords = 0;
  private namedPlaces = 0;
  private refusedPlaces = 0;
  private namedPeoples = 0;
  private refusedPeoples = 0;
  /** The last minute two peoples were asked to lay their wrongs down, and how many did. */
  private lastAccordTick: number | null = null;
  private accordInFlight = false;
  private accordsMade = 0;
  private refusedAccords = 0;
  /**
   * The last simulated minute each record of wrongs was put to the question.
   *
   * Runtime only, never state: it is the scheduler's own memory of whose turn
   * it is, beside `lastAccordTick`, and not something the world measures. A
   * pair that was asked waits while the records that were never asked, or
   * asked longer ago, have their turn (D93).
   */
  private readonly accordAskedAt = new Map<string, number>();
  private lastError: string | null = null;
  /** The last minute two people were let into a conversation, and how many. */
  private lastTalkTick: number | null = null;
  private talkInFlight = false;
  private talked = 0;
  /** Who is choosing what the shared mind learns from, and how often it was asked. */
  private lastCurateTick: number | null = null;
  /** What the next question must wait for: the cadence, or the shorter silence. */
  private curateWait = 0;
  private curateInFlight = false;
  private curated = 0;
  private refusedCuration = 0;
  /** The real clock the floor is measured on, and the floor itself. */
  private readonly minRealMs: number;
  private readonly maxInFlight: number;
  private readonly now: () => number;
  /** When each kind of question was last actually put to the council, by clock. */
  private readonly askedAt = new Map<string, number>();
  /** Where a body's hours are written down, if the deployment has a store. */
  private readonly memory: MemoryStore | null;
  /** How many questions of any kind are outstanding right now. */
  private outstanding = 0;
  /** Questions the floor or the ceiling held back, and how many were put. */
  private heldBack = 0;
  /**
   * Whether these two have spoken before, in this world's own memory of them.
   *
   * It is the bond's `spokeAt` and **not** its `lastAt`, and the difference is the
   * whole point: `lastAt` moves for every occasion a pair has ever had — a mother
   * carrying a child, an hour of shared shade in the cold, a way pushed past
   * somebody — so reading it would call two people who huddled through a night
   * *already spoken* the next morning, and their first conversation would never
   * reach the chronicle. `spokeAt` is written only by `keptCompany`, i.e. only by
   * a conversation kept to its end, and it is state like everything else: a
   * replay reads the same minute and says the same thing.
   */
  private spokenBefore(rt: WorldRuntime, a: string, b: string): boolean {
    const of = (from: string, to: string): number | undefined =>
      rt.sim.bodies.find((body) => body.id === from)?.bonds[to]?.spokeAt;
    return of(a, b) != null || of(b, a) != null;
  }

  constructor(opts: DeliberatorOptions = {}) {
    this.client = opts.client ?? null;
    this.cadence = opts.cadenceMinutes ?? BODY.WILL_TICK_MINUTES;
    // Ideas are rarer than decisions: an invention is an experiment, and an
    // experiment needs an hour of the body's life to mean anything.
    this.inventCadence = opts.inventMinutes ?? BODY.WILL_TICK_MINUTES * 2;
    // A group decides less often than a body: an agreement is about a place
    // several people walk to, and one every two simulated hours is already a
    // world in which people keep meeting.
    this.conveneCadence = opts.conveneMinutes ?? COLLECTIVE.CADENCE_MINUTES;
    // Names come first: a band with no words for its people is a band nobody can
    // speak about, so this is the shortest cadence in the engine.
    this.namingCadence = opts.namingMinutes ?? NAMING.CADENCE_MINUTES;
    this.wordCadence = opts.wordMinutes ?? NAMING.CONCEPT_CADENCE_MINUTES;
    this.placeCadence = opts.placeMinutes ?? NAMING.SETTLEMENT_CADENCE_MINUTES;
    this.peopleCadence = opts.peopleMinutes ?? NAMING.PEOPLE_CADENCE_MINUTES;
    // Whether two peoples lay their wrongs down is asked rarely: a wrong is a
    // question of weeks, and a question asked every hour would be asked over
    // almost the same record.
    this.accordCadence = opts.accordMinutes ?? ACCORD.CADENCE_MINUTES;
    // A conversation is the cheapest question the world asks and the most human:
    // two people standing near each other, asked what they say. It has its own
    // cadence, its own hold and its own silence.
    this.talkCadence = opts.talkMinutes ?? TALK.CADENCE_MINUTES;
    // What a mind learns from is chosen rarely: a batch is thirty-two hours of a
    // band's life, and a choice about it made every hour would be a choice about
    // almost nothing new. The world's own label fills every step in between.
    this.curateCadence = opts.curateMinutes ?? POLICY.CURATE_EVERY_MINUTES;
    this.curateRetry = opts.curateRetryMinutes ?? POLICY.CURATE_RETRY_MINUTES;
    this.talkLang = opts.talkLang ?? 'it';
    this.broadcast = opts.broadcast ?? null;
    this.emit = opts.emit ?? null;
    this.minRealMs = opts.minRealMs ?? WILL.MIN_REAL_MS;
    this.maxInFlight = opts.maxInFlight ?? WILL.MAX_IN_FLIGHT;
    this.now = opts.now ?? (() => Date.now());
    this.memory = opts.memory ?? null;
  }

  /**
   * May this kind of question be put to the council now?
   *
   * Two limits, both in real time and both about the council and never about the
   * world: the same kind of question not more often than `minRealMs`, and never
   * more than `maxInFlight` questions of any kind outstanding. A question the
   * gate holds back is not lost — the world will ask it again on a later turn,
   * because the cadence that decides *whether* to ask is the world's own clock
   * and it will still be due.
   */
  private gate(kind: string): boolean {
    if (this.outstanding >= this.maxInFlight) {
      this.heldBack++;
      return false;
    }
    const at = this.now();
    const last = this.askedAt.get(kind);
    if (this.minRealMs > 0 && last != null && at - last < this.minRealMs) {
      this.heldBack++;
      return false;
    }
    this.askedAt.set(kind, at);
    this.outstanding++;
    return true;
  }

  /** A question that was put to the council has ended, however it ended. */
  private settled(): void {
    this.outstanding = Math.max(0, this.outstanding - 1);
  }

  get enabled(): boolean {
    return !!this.client?.enabled;
  }

  /**
   * What the world answers through the chain, and what it answers without one.
   *
   * `policy` is the shared mind's own record: the two numbers about who curates a
   * training batch are read from the state rather than from a counter, because the
   * state is what the next step will actually read.
   */
  status(journal: number, policy: PolicyRecord | null = null): WillStatus {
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
      conveneMinutes: this.conveneCadence,
      convened: this.convened,
      lastConveneTick: this.lastConveneTick,
      conveneRefused: this.conveneRefused,
      nameMinutes: this.namingCadence,
      named: this.named,
      refusedNames: this.refusedNames,
      lastNameTick: this.lastNameTick,
      wordMinutes: this.wordCadence,
      talkMinutes: this.talkCadence,
      talked: this.talked,
      lastTalkTick: this.lastTalkTick,
      namedIdeas: this.namedIdeas,
      refusedWords: this.refusedWords,
      lastNameConceptTick: this.lastNameConceptTick,
      placeMinutes: this.placeCadence,
      namedPlaces: this.namedPlaces,
      refusedPlaces: this.refusedPlaces,
      lastNamePlaceTick: this.lastNamePlaceTick,
      peopleMinutes: this.peopleCadence,
      namedPeoples: this.namedPeoples,
      refusedPeoples: this.refusedPeoples,
      lastNamePeopleTick: this.lastNamePeopleTick,
      accordMinutes: this.accordCadence,
      accordsMade: this.accordsMade,
      refusedAccords: this.refusedAccords,
      lastAccordTick: this.lastAccordTick,
      curateMinutes: this.curateCadence,
      curated: this.curated,
      refusedCuration: this.refusedCuration,
      lastCurateTick: this.lastCurateTick,
      // The state answers this, not a counter: whoever chose the batch the mind
      // last read, and what share of the band's life that batch was drawn from.
      curatedBy: policy?.curation?.by ?? null,
      coverage: policy ? poolCoverage(policy) : 0,
      outstanding: this.outstanding,
      heldBack: this.heldBack,
      minRealMs: this.minRealMs,
      maxInFlight: this.maxInFlight,
      llm: this.client
        ? this.client.metrics()
        : {
          enabled: false, chain: [], fastChain: [], visionChain: [], surfaces: [],
          calls: 0, ok: 0, failed: 0, cacheHits: 0, budgetWindow: 0,
          // With no client there is no window to divide: the caps are zero
          // because nothing may be asked, not because a budget was chosen.
          budgetCap: { fast: 0, other: 0 }, deadlineMs: 0, reasoningFloor: 0,
          growSteps: 0, growCeiling: 0, growMinMs: 0,
          breaker: 'closed', breakerUntil: 0, lastModel: null, lastError: null, models: {},
          catalogue: { models: 0, chat: 0, vision: 0, fetchedAt: null, error: null },
          refusedSurfaces: [],
          unfit: [],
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
    // The world's own cadence said yes; the council's clock has the last word.
    if (!this.gate('ask')) return null;
    this.lastAskTick = tick;
    this.inFlight = true;
    // The caller is the ticker and it does not await this: the world keeps
    // going whether or not a model ever answers.
    return this.ask(rt, body.id, tick).finally(() => { this.inFlight = false; this.settled(); });
  }

  /**
   * Ask a group what to do together, if it is time and there is a group (S4).
   *
   * This is the third question the world asks, and the first that is not about
   * one body: several bodies stand within reach of each other with the same need
   * failing, and the answer binds all of them — a place they all walk to, for
   * the action they were going to take anyway. It is asked outside the tick like
   * the others, and with the gateway off the group still decides: it does what
   * most of its own bodies were about to do. The world never waits.
   */
  maybeConvene(rt: WorldRuntime): Promise<void> | null {
    if (this.conveneInFlight) return null;
    const tick = rt.row.tick;
    if (this.lastConveneTick != null && tick - this.lastConveneTick < this.conveneCadence) return null;
    const cluster = collectiveCandidate(rt.bodyWorld, rt.sim.bodies, tick);
    if (!cluster) return null;
    if (!this.gate('convene')) return null;
    this.lastConveneTick = tick;
    this.conveneInFlight = true;
    return this.convene(rt, cluster, tick).finally(() => { this.conveneInFlight = false; this.settled(); });
  }

  private async convene(rt: WorldRuntime, cluster: CollectiveCluster, tick: number): Promise<void> {
    // What each member's own body was about to do, before the group said
    // anything: the yardstick a model's answer is measured against.
    const choices: ReflexChoice[] = reflexChoices(rt.bodyWorld, cluster, tick, rt.sim.bodies);
    // The agreement that needs no language: what most of the group's own bodies
    // were about to do.
    const majority = agreedDecision(choices, cluster);
    let agreed = majority;
    let decision = agreed;
    // A group that has been following one of its own follows it again (S4,
    // `lead.ts`): the body with the most standing in the group has its own
    // placed answer carried for everyone instead of the majority's. It is still
    // one of the members' own reflexes — the world learns a *way of choosing*,
    // never a fact — and it is only used when no mind answered.
    let led: Body | null = null;
    let via: 'model' | 'outcome' = 'outcome';
    let journalVia: 'network' | 'cache' | 'outcome' = 'outcome';
    let model: string | null = null;
    let answer = '';
    let latencyMs = 0;
    let reason: string | null = null;

    if (this.client?.enabled) {
      try {
        const input = observeCollective(rt.bodyWorld, cluster, tick);
        const prompt = collectivePrompt(input);
        const completion = await this.client.complete(
          [{ role: 'system', content: prompt.system }, { role: 'user', content: prompt.user }],
          { json: true },
        );
        model = completion.model;
        answer = completion.content;
        latencyMs = completion.latencyMs;
        journalVia = completion.via;
        // `group: true` refuses the verbs that are one body's own — a gift is
        // matter from one store to one mouth, and a group cannot hand over what
        // it does not have as a group.
        const verdict = parseIntention(jsonFromText(completion.content), { tick, x: cluster.x, y: cluster.y, group: true });
        if (verdict.intention) {
          decision = {
            action: verdict.intention.action,
            x: verdict.intention.x,
            y: verdict.intention.y,
            minutes: verdict.intention.minutes,
            because: verdict.intention.because,
          };
          via = 'model';
        } else {
          reason = verdict.reason;
          this.conveneRefused++;
        }
        this.lastError = null;
      } catch (err) {
        this.lastError = said(err);
      }
    }

    // When no mind answered, the group is its own: it follows the one it has
    // been following, if it has one, and otherwise it decides by majority.
    if (via !== 'model') {
      const leader = leaderOf(cluster.members, tick);
      const leaderChoice = leader ? choices.find((c) => c.id === leader.id) ?? null : null;
      if (leader && leaderChoice && leadsWith(majority, leaderChoice)) {
        agreed = {
          action: leaderChoice.action,
          x: leaderChoice.x,
          y: leaderChoice.y,
          minutes: COLLECTIVE.INTENT_MINUTES,
          because: '',
        };
        decision = agreed;
        led = leader;
      }
    }

    if (!decision) return;
    // The world may have moved while the model was thinking: a member that died
    // is not a participant any more, and a group that is no longer a group does
    // not decide.
    const alive = cluster.members
      .map((member) => rt.sim.bodies.find((b) => b.id === member.id))
      .filter((b): b is (typeof rt.sim.bodies)[number] => !!b && !b.cause);
    if (alive.length < COLLECTIVE.MIN_MEMBERS) return;

    const { given, born } = applyCollective(alive, decision, tick, cluster.need.fact);
    this.convened++;
    // A place that has now been chosen often enough to be the band's own is
    // said once, for the group, and not once per body that crossed the line in
    // the same agreement: what the world learned is where these people go, not
    // that five of them learned it at the same minute (S4, `norm.ts`).
    if (born.length) {
      const place = born[0].practice;
      this.emit?.({
        kind: 'norm',
        severity: 0.26,
        data: {
          state: 'kept',
          need: place.need,
          action: place.action,
          times: place.times,
          bodies: born.map((b) => b.bodyId),
          x: Math.round(place.x * 10) / 10,
          y: Math.round(place.y * 10) / 10,
        },
      }, rt);
    }
    const diverged = choices.filter((c) => given.includes(c.id) && c.action !== decision.action).length;
    // An answer that came from a model is journaled: it is state, replay reads
    // it instead of a network, and a refusal is part of what happened. The
    // agreement with no model is a pure function of the state, so it needs no
    // journal — recomputing it on replay gives the same group and the same deed.
    if (model != null || reason != null) {
      rt.sim.journal.push({
        tick,
        bodyId: cluster.seed.id,
        kind: 'collective',
        members: given,
        need: cluster.need.fact,
        model,
        latencyMs,
        via: journalVia,
        input: { need: cluster.need.fact, depth: cluster.need.depth, members: given },
        answer,
        intention: decision === agreed
          ? null
          : { ...decision, issuedAt: tick, until: tick + COLLECTIVE.INTENT_MINUTES, sharedBy: given.length },
        accepted: via === 'model',
        reason,
      });
    }
    // The chronicle says so only when it is news: a group that was all going to
    // do the same thing anyway is not an event, a decision taken with a model
    // always is, and a group that followed one of its own is news too — it is
    // the world's own political form being born and changing hands.
    if (via === 'model' || diverged > 0 || led) {
      this.emit?.({
        kind: 'collective',
        severity: led ? 0.34 : 0.3,
        data: {
          state: 'decided',
          need: cluster.need.fact,
          depth: Math.round(cluster.need.depth * 100) / 100,
          action: decision.action,
          x: decision.x == null ? null : Math.round(decision.x * 10) / 10,
          y: decision.y == null ? null : Math.round(decision.y * 10) / 10,
          size: given.length,
          members: given,
          diverged,
          via,
          // Who the group followed, and with how much standing: the record of a
          // decision that was one person's answer carried by the rest, told so
          // that leadership is visible in history and not just in a tally.
          ledBy: led ? led.id : null,
          ledFollows: led ? standingOf(led, tick) : 0,
          because: decision.because,
        },
      }, rt);
    }
  }

  /**
   * Ask what the shared mind should learn from next, if it is time (S5).
   *
   * This is the only question that is not about a body, and the rarest of them all:
   * a mind is one network shared by the whole band, and which of the band's
   * lives the next training step reads decides what it becomes. The constitution
   * puts that pipeline on the chain — credit assignment, case priority, curriculum —
   * and forbids it from ever blocking a step: with the chain off, late or refusing,
   * `labelWorldBatch` chooses the batch from the measured outcomes, and the world
   * trains either way.
   *
   * Like the others it is asked outside the tick and never awaited. The answer, if
   * it comes, waits in the policy record for the next step to read it once.
   */
  /**
   * The questions of one turn of the ticker, in the order they get a slot.
   *
   * The rarest question is asked first, and the reason is measured: the live
   * world ran for forty-one simulated days with the will on and a chain that
   * answered, and the batch was never once curated by a model — `maybeCurate`
   * was the fourth question of the turn, behind two naming questions asked every
   * half second, and with `WILL.MAX_IN_FLIGHT` slots already taken it was held
   * back on every turn. A question asked once every twelve simulated hours must
   * win any slot that has just come free, and the questions that are re-asked on
   * every turn lose nothing by waiting one of them.
   */
  turn(rt: WorldRuntime, willTurn: boolean): void {
    // A paused world is not lived in: pause is an observation tool, and a
    // question opened while time stands still would name, invent or convene on
    // a frozen minute (and a restarted paused world would repeat the turn its
    // previous process had already asked). Nothing new is asked until it moves.
    if (rt.row.paused) return;
    void this.maybeCurate(rt);
    if (willTurn) {
      void this.maybe(rt);
      void this.maybeInvent(rt);
      void this.maybeConvene(rt);
      return;
    }
    // The questions about words are the oldest ones a band asks: "what do we
    // call you" and "what do we call this thing we have worked out". Both are
    // asked of a model outside the tick and both fall back to a reflex of the
    // world's own sounds, so a world with the gateway off still has people who
    // can be named and ideas that can be spoken of.
    void this.maybeName(rt);
    void this.maybeNameConcept(rt);
    void this.maybeNamePlace(rt);
    void this.maybeNamePeople(rt);
    // Whether two peoples that have wronged each other lay the wrongs down:
    // asked outside the tick, with the reflex reading only the measured wrongs
    // when no model answers (S6, #27).
    void this.maybeAccord(rt);
    // And the one that needs no model to be true: two people standing close
    // enough, with nothing failing on either of them, stop and turn to each
    // other. That much happens in the tick's own state before any word exists;
    // what they say is asked here, and arrives later, into history.
    void this.maybeTalk(rt);
  }

  maybeCurate(rt: WorldRuntime): Promise<void> | null {
    if (!this.client?.enabled || this.curateInFlight) return null;
    const tick = rt.row.tick;
    // A silence buys an hour, not the full twelve: a chain that was busy or a
    // gateway that was down at that minute must not cost the world a day of the
    // reflex labeling (it did, before this was measured on the live world).
    if (this.lastCurateTick != null && tick - this.lastCurateTick < this.curateWait) return null;
    // A mind with nothing in its pool has nothing to choose between; asking a model
    // to curate an empty window would be a question about nothing.
    if (rt.sim.policy.pool.length < POLICY.MIN_SAMPLES) return null;
    if (!this.gate('curate')) return null;
    this.lastCurateTick = tick;
    this.curateWait = this.curateCadence;
    this.curateInFlight = true;
    return this.curate(rt, tick).finally(() => { this.curateInFlight = false; this.settled(); });
  }

  private async curate(rt: WorldRuntime, tick: number): Promise<void> {
    const rec = rt.sim.policy;
    // The world's own labeling, asked first: it is the yardstick the answer is
    // shown beside and the choice the world makes if nobody answers.
    const reflex = labelWorldBatch(rec, tick);
    let curation: BatchCuration | null = null;
    let model: string | null = null;
    let answer = '';
    let latencyMs = 0;
    let via: 'network' | 'cache' | 'outcome' = 'outcome';
    let reason: string | null = null;
    /** What the gateway said when it said nothing: a silence is an outcome too. */
    let silence: string | null = null;
    const ids = new Set(rec.pool.map(sampleId));

    if (this.client?.enabled) {
      try {
        const input = curationObservation(rec, tick, reflex);
        const prompt = curationPrompt(input);
        const completion = await this.client.complete(
          [{ role: 'system', content: prompt.system }, { role: 'user', content: prompt.user }],
          // The room this question needs is its own: an answer that ranks a whole
          // batch is several hundred tokens of JSON, and the deployment's default
          // (LLM_MAX_TOKENS) cut every model off mid-answer — "truncated before
          // answering" on the live chain, measured 2026-11-26.
          { json: true, maxTokens: POLICY.CURATE_MAX_TOKENS },
        );
        model = completion.model;
        answer = completion.content;
        latencyMs = completion.latencyMs;
        via = completion.via;
        const verdict = parseCuration(jsonFromText(completion.content), {
          tick,
          by: completion.model,
          ids,
          batch: POLICY.BATCH,
          creditMin: POLICY.CREDIT_MIN,
          creditMax: POLICY.CREDIT_MAX,
        });
        if (verdict.curation) {
          curation = verdict.curation;
        } else {
          reason = verdict.reason;
          this.refusedCuration++;
        }
        this.lastError = null;
      } catch (err) {
        silence = said(err);
        this.lastError = silence;
      }
    }

    if (!curation) {
      // A refusal is part of what happened, and so is a silence, and both are
      // cheap to record: they are the only way to tell a world whose chain never
      // answered from one whose chain answered and was refused. The reflex batch
      // needs no journal — it is a pure function of the state, so a replay labels
      // the same one. Until this entry existed, a gateway that refused every
      // curation left no trace at all: the live world could not be read for the
      // difference, which is how a feature shipped dead stayed invisible.
      this.curateWait = this.curateRetry;
      rt.sim.journal.push({
        tick, bodyId: '', kind: 'curate', model, latencyMs, via,
        input: { pool: rec.pool.length, batch: POLICY.BATCH, reflex: reflex.picks.length },
        answer: silence ?? answer, intention: null, accepted: false,
        reason: reason ?? 'unavailable',
      });
      return;
    }

    // The band lived while the model was thinking: a choice about an experience the
    // pool has already let go is not a choice, so only the lives still there are
    // delivered. What is left is written into the record, where the next step finds
    // it and marks it read.
    const still = new Set(rt.sim.policy.pool.map(sampleId));
    const picks = curation.picks.filter((p) => still.has(p.id));
    if (!picks.length) {
      // Every life it named has already been let go by the window. That is an
      // answer the world cannot read, so it is recorded as such and never
      // counted as a curation: a counter that says the chain chose the batch
      // while the batch was the world's own label would be a false metric.
      rt.sim.journal.push({
        tick, bodyId: '', kind: 'curate', model, latencyMs, via,
        input: { pool: rec.pool.length, batch: POLICY.BATCH, reflex: reflex.picks.length, picked: 0 },
        answer, intention: null, accepted: false, reason: 'stale',
      });
      return;
    }
    this.curated++;
    rt.sim.policy.curation = { ...curation, picks };
    rt.sim.journal.push({
      tick, bodyId: '', kind: 'curate', model, latencyMs, via,
      input: { pool: rec.pool.length, batch: POLICY.BATCH, reflex: reflex.picks.length, picked: picks.length },
      answer, intention: null, accepted: true, reason: null,
    });
    // The chronicle says so when it is news: a mind that was told what to learn
    // from is an event in the world's own history, and the sheet shows who chose.
    this.emit?.({
      kind: 'curate',
      severity: 0.2,
      data: {
        state: 'curated',
        by: curation.by,
        picked: picks.length,
        pool: rt.sim.policy.pool.length,
        because: curation.because,
      },
    }, rt);
  }

  private async ask(rt: WorldRuntime, bodyId: string, tick: number): Promise<void> {
    const body = rt.sim.bodies.find((b) => b.id === bodyId);
    if (!body || body.cause) return;
    this.asked++;
    try {
      // The band is handed in so the observation reads each perceived person's
      // condition from the body the world steps (S4, session 115), and the ids
      // the observation carried are the only people a `share` may name.
      const input = observe(rt.bodyWorld, body, tick, rt.sim.bodies);
      const prompt = willPrompt(input);
      const completion = await this.client!.complete(
        [{ role: 'system', content: prompt.system }, { role: 'user', content: prompt.user }],
        { json: true },
      );
      const verdict = parseIntention(jsonFromText(completion.content), {
        tick, x: body.x, y: body.y, visible: input.others.map((o) => o.id),
        // A `build` is only a thing a body can want if a technique it holds says
        // what to raise: the same gate the reflex layer uses, so an intention the
        // tick cannot honour is refused here, where the journal can say why.
        canRaise: canRaise(body.techniques),
      });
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
        // Shown in the journal beside the intention, so it names a person, not
        // the physical record the engine holds.
        entry.reason = 'person-gone';
        this.refused++;
      } else {
        this.refused++;
      }
      rt.sim.journal.push(entry);
      this.lastError = null;
    } catch (err) {
      // No journal entry: no answer was used, so nothing happened. The body's
      // own reflexes are the fallback, and they cost the world nothing.
      this.lastError = said(err);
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
    /**
     * Who is asked, when several could be.
     *
     * A hypothesis is about a problem, so when somebody in the band has a need
     * failing the world asks *them*: the question goes round the ones who are
     * failing (never twice onto the same body in a row, so a body already in a
     * trial does not sit on the ask), and only when nobody is failing does the
     * cursor turn over the whole band and the subject become the idle curiosity
     * the proposer draws. A cold body is the case this was measured on: with the
     * cursor alone, of 2 878 asks on seed 1234 over 120 days only 16 landed on a
     * body whose failing need was cold, and the band never once raised a heap;
     * asked by problem, a cold body is asked whenever anyone is cold (410 of the
     * same 2 878 minutes), which is the state a lee is invented from.
     *
     * Since session 146 a body that **pays for the wind** is one of the ones with
     * a problem, even while none of its needs is failing: the burden a lee
     * answers is measured in kcal the air has taken (`Body.windKcal`), and it is
     * paid long before the core crosses the temperature at which the reflexes
     * count a body as cold. Without this the question about a lee would be asked
     * only in the rare minutes somebody is failing something else — which is the
     * defect that kept the heap off some seeds: the ask must reach the body that
     * can answer it.
     */
    const hurting = able.filter(
      (b) => failingNeedOf(factsOfBody(rt.bodyWorld, b, tick)) != null || windPaysForALee(b),
    );
    const pool = hurting.length ? hurting : able;
    const body = pool[this.inventCursor % pool.length];
    this.inventCursor++;
    if (!this.gate('invent')) return null;
    this.lastInventTick = tick;
    this.inventInFlight = true;
    // The caller is the ticker and it does not await this.
    return this.askConcept(rt, body.id, tick).finally(() => { this.inventInFlight = false; this.settled(); });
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
        this.lastError = said(err);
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
    const signature = ruleSignature(technique.rule);
    // One idea, one copy (`holdsSignature`): a mind that already holds this
    // shape does not gain a second copy of it. The transmission path has always
    // refused exactly that (only the word changes hands), and a duplicate is not
    // extra knowledge — it is the same idea paid for twice, with every copy
    // firing on its own clock and two live windows of one modifier multiplying
    // each other. The claim is journaled as refused, so a replay sees the same
    // world and a screen can say why nothing new was written.
    if (holdsSignature(current, signature)) {
      this.refusedClaims++;
      if (answer) {
        rt.sim.journal.push({
          tick, bodyId, kind: 'concept', model, latencyMs, via, input, answer,
          intention: null, technique: null, accepted: false, reason: 'known-idea',
        });
      }
      return;
    }
    current.techniques.push(technique);
    this.invented++;
    // The archive is the world's memory of what has existed: an idea is entered
    // once, and if the same idea had been lost, its return is a rediscovery and
    // not a first invention.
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
        // What kind of consequence the record has — a change to what an act
        // yields, or matter raised on the ground. It is read by the metrics and
        // by the chronicle, and it names no content: it is the shape of the
        // effect, not a word for a thing.
        effect: technique.rule.then.some((e) => e.op === 'create') ? 'create' : 'modifier',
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
  /* ------------------------------------------------------------------------ */
  /* Naming (S2/S3): the sounds a world puts on its people and its ideas      */
  /* ------------------------------------------------------------------------ */

  /**
   * Ask for the names of the people who have none, if it is time.
   *
   * A name is the first thing a band needs and the last thing the engine may
   * decide: the question is asked of a model (outside the tick, like every other
   * question), the answer is validated by the same gates a record passes, and
   * with the chain off the reflex speaks instead — a name of the band's own
   * sounds, marked as such, that a child may inherit from its mother. Nothing
   * here writes a name into the code.
   */
  maybeName(rt: WorldRuntime): Promise<void> | null {
    if (this.nameInFlight) return null;
    const tick = rt.row.tick;
    if (this.lastNameTick != null && tick - this.lastNameTick < this.namingCadence) return null;
    const unnamed = rt.sim.bodies.filter((b) => !b.cause && !b.name);
    if (!unnamed.length) return null;
    if (!this.gate('name')) return null;
    this.lastNameTick = tick;
    this.nameInFlight = true;
    return this.nameBand(rt, unnamed, tick).finally(() => { this.nameInFlight = false; this.settled(); });
  }

  /**
   * Who says the name of whom.
   *
   * The namer is a real person of the band and not the engine: the mother of a
   * newborn while she lives, else the father the world recorded, else the oldest
   * adult that already has a name, and — in a band nobody has named yet — the
   * band itself, which is what `'band'` means. Provenance is not decoration: the
   * sheet can say who called this person by that name, and a replay keeps it.
   */
  private namerOf(rt: WorldRuntime, body: { id: string; motherId: string | null; pregnant?: unknown }): string {
    const living = rt.sim.bodies.filter((b) => !b.cause);
    const mother = body.motherId ? living.find((b) => b.id === body.motherId && b.name) : null;
    if (mother) return mother.id;
    const youngest = living
      .filter((b) => b.name && b.id !== body.id)
      .sort((a, b) => ageYearsAt(a, rt.row.tick) - ageYearsAt(b, rt.row.tick));
    return youngest.length ? youngest[youngest.length - 1].id : 'band';
  }

  private async nameBand(rt: WorldRuntime, unnamed: Array<WorldRuntime['sim']['bodies'][number]>, tick: number): Promise<void> {
    const living = rt.sim.bodies.filter((b) => !b.cause);
    const batch = unnamed.slice(0, NAMING.QUESTION_PEOPLE);
    const byId = new Map(living.map((b) => [b.id, b]));
    const habit: BandHabit = {
      names: living
        .filter((b) => b.name)
        .slice(-NAMING.HABIT_EXAMPLES)
        .map((b) => ({
          id: b.id,
          name: nameText(b.name),
          sex: b.sex,
          ageYears: Math.round(ageYearsAt(b, tick) * 10) / 10,
          shared: b.name && b.motherId && byId.get(b.motherId)?.name
            ? b.name.parts.filter((p) => byId.get(b.motherId!)!.name!.parts.includes(p))
            : [],
        })),
    };
    const people: PersonToName[] = batch.map((b) => {
      const kin: PersonToName['kin'] = [];
      const mother = b.motherId ? byId.get(b.motherId) : undefined;
      if (mother) kin.push({ id: mother.id, relation: 'mother', name: mother.name ? nameText(mother.name) : null });
      if (b.pregnant?.fatherId) {
        const father = byId.get(b.pregnant.fatherId);
        if (father) kin.push({ id: father.id, relation: 'father', name: father.name ? nameText(father.name) : null });
      }
      for (const other of living) {
        if (other.pregnant?.fatherId === b.id) kin.push({ id: other.id, relation: 'child', name: other.name ? nameText(other.name) : null });
        if (other.motherId === b.id) kin.push({ id: other.id, relation: 'child', name: other.name ? nameText(other.name) : null });
      }
      return { id: b.id, sex: b.sex, ageYears: Math.round(ageYearsAt(b, tick) * 10) / 10, kin };
    });

    const taken: string[] = living.map((b) => (b.name ? nameText(b.name) : '')).filter(Boolean);
    const applied: Array<{ bodyId: string; name: string }> = [];
    let model: string | null = null;
    let answer = '';
    let via: 'model' | 'reflex' = 'reflex';
    let reason: string | null = null;

    if (this.client?.enabled) {
      try {
        const prompt = namingPrompt({ people, habit, lang: 'en' });
        // A naming answer is a batch, and a batch needs room: see
        // `NAMING.ANSWER_TOKENS`. Measured on this deployment, the default budget
        // was spent thinking and the whole band came back named by the reflex.
        const completion = await this.client.complete(
          [{ role: 'system', content: prompt.system }, { role: 'user', content: prompt.user }],
          { json: true, maxTokens: NAMING.ANSWER_TOKENS },
        );
        model = completion.model;
        answer = completion.content;
        const parsed = jsonFromText(completion.content);
        for (const body of batch) {
          const verdict = parseName(nameFor(parsed, body.id), { taken });
          if (!verdict.parts) { this.refusedNames++; reason = verdict.reason; continue; }
          this.giveName(rt, body, verdict.parts, this.namerOf(rt, body), 'model', tick);
          taken.push(verdict.parts.join(' '));
          applied.push({ bodyId: body.id, name: verdict.parts.join(' ') });
        }
        if (applied.length) { via = 'model'; reason = null; }
        this.lastError = null;
      } catch (err) {
        this.lastError = said(err);
        reason = this.lastError;
      }
    }

    // Whoever the model did not name is named by the reflex: the equivalent
    // fallback, marked as one, so a world without a chain is still a world whose
    // people can be spoken of — and a child may share a sound with its mother
    // because a sound is inherited the way a face is.
    for (const body of batch) {
      if (body.name) continue;
      const parts = this.reflexParts(rt, body, taken);
      this.giveName(rt, body, parts, this.namerOf(rt, body), 'reflex', tick);
      taken.push(parts.join(' '));
      applied.push({ bodyId: body.id, name: parts.join(' ') });
    }
    if (!applied.length) return;
    this.named += applied.length;
    this.emit?.({
      kind: 'name',
      severity: 0.2,
      data: {
        state: 'named',
        via,
        count: applied.length,
        names: applied,
        model,
        x: batch[0] ? Math.round(batch[0].x * 10) / 10 : null,
        y: batch[0] ? Math.round(batch[0].y * 10) / 10 : null,
      },
    }, rt);
    rt.sim.journal.push({
      tick,
      bodyId: batch[0].id,
      kind: 'name',
      model,
      latencyMs: 0,
      via: via === 'model' ? 'network' : 'outcome',
      input: { people: people.map((p) => p.id), names_in_use: habit.names.map((n) => n.name) },
      answer,
      intention: null,
      accepted: via === 'model',
      reason,
    });
  }

  /** The sounds of a name when no mind was there to make one. */
  private reflexParts(rt: WorldRuntime, body: WorldRuntime['sim']['bodies'][number], taken: string[]): string[] {
    const mother = body.motherId ? rt.sim.bodies.find((b) => b.id === body.motherId) : undefined;
    const inherited = inheritedParts(mother?.name ?? null);
    if (inherited.length) {
      // A sound of the mother's name is the first word, and a new sound the
      // second: the child is recognisable as hers and is still its own person.
      const rest = reflexName(`${body.id}:${Math.round(rt.row.tick)}`, taken);
      const combined = parseName([...inherited, ...rest], { taken });
      if (combined.parts) return combined.parts;
      const alone = parseName(inherited, { taken });
      if (alone.parts) return alone.parts;
    }
    return reflexName(body.id, taken);
  }

  private giveName(
    rt: WorldRuntime,
    body: WorldRuntime['sim']['bodies'][number],
    parts: string[],
    agent: string,
    via: 'model' | 'reflex',
    tick: number,
  ): void {
    body.name = { parts, since: tick, by: { agent, via } } satisfies PersonName;
  }

  /**
   * Ask for a word for an idea the band holds and has never named.
   *
   * Naming an idea is a group act, so the question is asked of the people who
   * hold it and the word is adopted by them: the one who speaks it first says it
   * out loud (`nameIdea`), and everybody else holding the same idea and standing
   * within earshot hears it (`copyWord`, which drifts like any other word). Two
   * groups that never met keep two words for the same thing, and the Codex shows
   * both — that is a divergence, not a defect.
   */
  maybeNameConcept(rt: WorldRuntime): Promise<void> | null {
    if (this.wordInFlight) return null;
    const tick = rt.row.tick;
    if (this.lastNameConceptTick != null && tick - this.lastNameConceptTick < this.wordCadence) return null;
    const living = rt.sim.bodies.filter((b) => !b.cause);
    // One idea, grouped by signature: the holders are the group that names it.
    const groups = new Map<string, { signature: string; holders: Array<WorldRuntime['sim']['bodies'][number]>; technique: Technique }>();
    for (const body of living) {
      // The words this mind already says, in one pass: the scan below walks
      // every record it holds, and asking `wordFor` per record rescans the same
      // lexicon for each one (see `wordIndex`).
      const named = wordIndex(body);
      for (const technique of body.techniques) {
        if (technique.rule.until != null) continue;
        // A record nobody has done is a guess; a word is for a thing the band
        // does. The bar is the transmission bar, so an idea that is still being
        // tried out is named only once it is in use.
        if (technique.rule.adoption.realisations < ONTOLOGY.TRANSMIT_MIN_REALISATIONS) continue;
        const signature = ruleSignature(technique.rule);
        if (named.has(signature)) continue;
        const held = groups.get(signature);
        if (held) held.holders.push(body);
        else groups.set(signature, { signature, holders: [body], technique });
      }
    }
    if (!groups.size) return null;
    // The idea with the most holders, then the oldest: naming is a use, not a
    // whim, and the widest-held unnamed idea is the one a band would say first.
    const group = [...groups.values()].sort((a, b) =>
      b.holders.length - a.holders.length
      || a.technique.rule.since - b.technique.rule.since
      || (a.signature < b.signature ? -1 : 1))[0];
    if (!this.gate('word')) return null;
    this.lastNameConceptTick = tick;
    this.wordInFlight = true;
    return this.nameIdeaOf(rt, group, tick).finally(() => { this.wordInFlight = false; this.settled(); });
  }

  private async nameIdeaOf(
    rt: WorldRuntime,
    group: { signature: string; holders: Array<WorldRuntime['sim']['bodies'][number]>; technique: Technique },
    tick: number,
  ): Promise<void> {
    // The one who says it is whoever last did the thing: a word is put on
    // something by somebody who was doing it, not by a committee of one.
    const speaker = [...group.holders].sort((a, b) =>
      (b.techniques.find((t) => ruleSignature(t.rule) === group.signature)?.rule.lastUsed ?? 0)
      - (a.techniques.find((t) => ruleSignature(t.rule) === group.signature)?.rule.lastUsed ?? 0))[0];
    if (!speaker) return;
    const used = new Set<string>();
    for (const body of group.holders) for (const lexeme of body.lexicon) if (lexeme.until == null) used.add(lexeme.word);
    const taken = [...used];
    const bandWords = new Map<string, { word: string; kind: string; holders: number }>();
    for (const body of rt.sim.bodies) {
      for (const lexeme of body.lexicon) {
        if (lexeme.until != null || !lexeme.word) continue;
        const held = bandWords.get(lexeme.word);
        if (held) held.holders++;
        else bandWords.set(lexeme.word, { word: lexeme.word, kind: lexeme.kind, holders: 1 });
      }
    }
    const words = [...bandWords.values()].sort((a, b) => b.holders - a.holders || (a.word < b.word ? -1 : 1));

    let model: string | null = null;
    let answer = '';
    let via: 'model' | 'reflex' = 'reflex';
    let word: string | null = null;
    let kind = '';
    let reason: string | null = null;

    if (this.client?.enabled) {
      try {
        const prompt = conceptNamingPrompt({
          idea: {
            signature: group.signature,
            kind: group.technique.concept.kind,
            conditions: conditionsOfRule(group.technique.rule.when),
            effects: group.technique.rule.then,
            cost: group.technique.rule.cost,
            holders: group.holders.length,
            held_by: group.holders.slice(0, NAMING.QUESTION_PEOPLE).map((b) => ({
              id: b.id,
              name: b.name ? nameText(b.name) : null,
              ageYears: Math.round(ageYearsAt(b, tick) * 10) / 10,
              sex: b.sex,
              shares_a_sound_with: b.name ? [] : [],
            })),
          },
          words: words.slice(0, NAMING.HABIT_EXAMPLES),
          lang: 'en',
        });
        const completion = await this.client.complete(
          [{ role: 'system', content: prompt.system }, { role: 'user', content: prompt.user }],
          { json: true, maxTokens: NAMING.ANSWER_TOKENS },
        );
        model = completion.model;
        answer = completion.content;
        const verdict = parseConceptWord(jsonFromText(completion.content), { taken });
        if (verdict.word) { word = verdict.word; kind = verdict.kind; via = 'model'; }
        else { reason = verdict.reason; this.refusedWords++; }
        this.lastError = null;
      } catch (err) {
        this.lastError = said(err);
        reason = this.lastError;
      }
    }
    if (!word) {
      // No mind, no invented word: the reflex says a sound of the band's own,
      // marked as a reflex, so the archive can tell an invented word from a
      // fallen-back one for ever.
      word = reflexName(group.signature, taken).join(' ');
      reason = reason ?? 'no-model';
      this.refusedWords++;
    }
    const named = nameIdea(speaker, {
      id: `${speaker.id}:${Math.round(tick)}:w`,
      signature: group.signature,
      word,
      kind,
      origin: { agent: speaker.id, tick, place: { x: speaker.x, y: speaker.y }, via: via === 'model' ? 'model' : 'outcome' },
      tick,
    });
    if (!named) return;
    this.namedIdeas++;
    // The band hears it: everybody holding the same idea within earshot adopts
    // it, with the loss of hearing it (the word drifts like any other word).
    const heard: string[] = [];
    for (const body of group.holders) {
      if (body.id === speaker.id) continue;
      if (Math.hypot(body.x - speaker.x, body.y - speaker.y) > NAMING.SPREAD_TILES) continue;
      const copied = copyWord(named, body, {
        id: `${body.id}:${Math.round(tick)}:w`,
        tick,
        place: { x: speaker.x, y: speaker.y },
        via: 'teaching',
      }, Math.floor(tick / ONTOLOGY.TRANSMIT_CHECK_MINUTES));
      if (copied) heard.push(body.id);
    }
    this.emit?.({
      kind: 'word',
      severity: 0.25,
      data: {
        state: 'named',
        signature: group.signature,
        word: named.word,
        kind: named.kind,
        holders: group.holders.length,
        heardBy: heard.length,
        bodyId: speaker.id,
        via,
        model,
        x: Math.round(speaker.x * 10) / 10,
        y: Math.round(speaker.y * 10) / 10,
        because: typeof (jsonFromText(answer) as { because?: unknown } | null)?.because === 'string'
          ? (jsonFromText(answer) as { because: string }).because.slice(0, 200)
          : null,
      },
    }, rt);
    rt.sim.journal.push({
      tick,
      bodyId: speaker.id,
      kind: 'name',
      model,
      latencyMs: 0,
      via: via === 'model' ? 'network' : 'outcome',
      input: { signature: group.signature, holders: group.holders.map((b) => b.id) },
      answer,
      intention: null,
      accepted: via === 'model',
      reason,
    });
  }

  /**
   * Ask for a word for a settlement nobody has named yet (S6, issue #10).
   *
   * A place's name is a word a mind says: the band holding the ground names it,
   * one of them says it out loud (`nameIdea`) and the other holders within
   * earshot adopt it (`copyWord`, with the same loss as any spoken word). The
   * signature is the place's own identity (`place:${campId}`), never a label in
   * the engine: two places held by two bands may be called by two words.
   *
   * Only held settlements are named, and only when some living holder has no
   * word for it yet; a place left behind keeps whatever it was named.
   */
  maybeNamePlace(rt: WorldRuntime): Promise<void> | null {
    if (this.placeInFlight) return null;
    const tick = rt.row.tick;
    if (this.lastNamePlaceTick != null && tick - this.lastNamePlaceTick < this.placeCadence) return null;
    const living = rt.sim.bodies.filter((b) => !b.cause);
    const groups: Array<{ settlement: Settlement; signature: string; holders: Array<WorldRuntime['sim']['bodies'][number]> }> = [];
    for (const settlement of openCamps(rt.sim.camps)) {
      const known = rt.sim.settlements.find((s) => s.campId === settlement.id);
      if (!known || known.until !== null) continue;
      const signature = settlementSignature(known.campId);
      const holders = living.filter((body) => body.campId === known.campId && !wordIndex(body).has(signature));
      if (holders.length) groups.push({ settlement: known, signature, holders });
    }
    if (!groups.length) return null;
    // The place with the most people who still have no word for it, then the
    // oldest: the world names the ground it has lived on longest first.
    const group = groups.sort((a, b) =>
      b.holders.length - a.holders.length
      || a.settlement.since - b.settlement.since
      || (a.settlement.id < b.settlement.id ? -1 : 1))[0];
    if (!this.gate('place')) return null;
    this.lastNamePlaceTick = tick;
    this.placeInFlight = true;
    return this.namePlaceOf(rt, group, tick).finally(() => { this.placeInFlight = false; this.settled(); });
  }

  private async namePlaceOf(
    rt: WorldRuntime,
    group: { settlement: Settlement; signature: string; holders: Array<WorldRuntime['sim']['bodies'][number]> },
    tick: number,
  ): Promise<void> {
    // The one who says it: the body that led the founding if it still stands on
    // the ground and has no word yet, otherwise whoever has the most left.
    const speaker = [...group.holders].sort((a, b) => {
      const led = (b.id === group.settlement.by ? 1 : 0) - (a.id === group.settlement.by ? 1 : 0);
      if (led) return led;
      const energy = energyFraction(b) - energyFraction(a);
      if (Math.abs(energy) > 1e-9) return energy;
      return a.id < b.id ? -1 : 1;
    })[0];
    if (!speaker) return;
    const { taken, words } = this.bandWords(rt);

    let model: string | null = null;
    let answer = '';
    let via: 'model' | 'reflex' = 'reflex';
    let word: string | null = null;
    let kind = '';
    let reason: string | null = null;

    if (this.client?.enabled) {
      try {
        const prompt = settlementNamingPrompt({
          place: {
            signature: group.signature,
            x: group.settlement.x,
            y: group.settlement.y,
            heldMinutes: Math.max(0, Math.round(tick - group.settlement.since)),
            holders: group.holders.length,
            site: group.settlement.site,
            held_by: group.holders.slice(0, NAMING.QUESTION_PEOPLE).map((b) => ({
              id: b.id,
              name: b.name ? nameText(b.name) : null,
              ageYears: Math.round(ageYearsAt(b, tick) * 10) / 10,
              sex: b.sex,
            })),
          },
          words: words.slice(0, NAMING.HABIT_EXAMPLES),
          lang: 'en',
        });
        const completion = await this.client.complete(
          [{ role: 'system', content: prompt.system }, { role: 'user', content: prompt.user }],
          { json: true, maxTokens: NAMING.ANSWER_TOKENS },
        );
        model = completion.model;
        answer = completion.content;
        const verdict = parseConceptWord(jsonFromText(completion.content), { taken });
        if (verdict.word) { word = verdict.word; kind = verdict.kind; via = 'model'; }
        else { reason = verdict.reason; this.refusedPlaces++; }
        this.lastError = null;
      } catch (err) {
        this.lastError = said(err);
        reason = this.lastError;
      }
    }
    if (!word) {
      // No mind, no invented word: the reflex says a sound of the band's own,
      // marked as the reflex, so the archive can tell an invented word from a
      // fallen-back one for ever.
      word = reflexName(group.signature, taken).join(' ');
      reason = reason ?? 'no-model';
      this.refusedPlaces++;
    }
    const named = nameIdea(speaker, {
      id: `${speaker.id}:${Math.round(tick)}:p`,
      signature: group.signature,
      word,
      kind,
      origin: { agent: speaker.id, tick, place: { x: group.settlement.x, y: group.settlement.y }, via: via === 'model' ? 'model' : 'outcome' },
      tick,
    });
    if (!named) return;
    this.namedPlaces++;
    // The band hears it: everybody holding the place within earshot adopts it,
    // with the loss of hearing it (the word drifts like any other word).
    const heard: string[] = [];
    for (const body of group.holders) {
      if (body.id === speaker.id) continue;
      if (Math.hypot(body.x - speaker.x, body.y - speaker.y) > NAMING.SPREAD_TILES) continue;
      const copied = copyWord(named, body, {
        id: `${body.id}:${Math.round(tick)}:p`,
        tick,
        place: { x: speaker.x, y: speaker.y },
        via: 'teaching',
      }, Math.floor(tick / ONTOLOGY.TRANSMIT_CHECK_MINUTES));
      if (copied) heard.push(body.id);
    }
    const because = typeof (jsonFromText(answer) as { because?: unknown } | null)?.because === 'string'
      ? (jsonFromText(answer) as { because: string }).because.slice(0, 200)
      : null;
    this.emit?.({
      kind: 'word',
      severity: 0.25,
      data: {
        state: 'named',
        scope: 'place',
        signature: group.signature,
        campId: group.settlement.campId,
        place: { x: group.settlement.x, y: group.settlement.y },
        word: named.word,
        kind: named.kind,
        holders: group.holders.length,
        heardBy: heard.length,
        bodyId: speaker.id,
        via,
        model,
        x: Math.round(speaker.x * 10) / 10,
        y: Math.round(speaker.y * 10) / 10,
        because,
      },
    }, rt);
    rt.sim.journal.push({
      tick,
      bodyId: speaker.id,
      kind: 'name',
      model,
      latencyMs: 0,
      via: via === 'model' ? 'network' : 'outcome',
      input: { scope: 'place', signature: group.signature, campId: group.settlement.campId, holders: group.holders.map((b) => b.id) },
      answer,
      intention: null,
      accepted: via === 'model',
      reason,
    });
  }

  /**
   * Every word the band says right now: the taken sounds, and the words by how
   * many living lexicons hold them (most used first), for the naming questions
   * to show a model the habit it must fit.
   */
  private bandWords(rt: WorldRuntime): { taken: string[]; words: Array<{ word: string; kind: string; holders: number }> } {
    const used = new Set<string>();
    const wordCount = new Map<string, { word: string; kind: string; holders: number }>();
    for (const body of rt.sim.bodies) {
      for (const lexeme of body.lexicon) {
        if (lexeme.until != null || !lexeme.word) continue;
        used.add(lexeme.word);
        const held = wordCount.get(lexeme.word);
        if (held) held.holders++;
        else wordCount.set(lexeme.word, { word: lexeme.word, kind: lexeme.kind, holders: 1 });
      }
    }
    const words = [...wordCount.values()].sort((a, b) => b.holders - a.holders || (a.word < b.word ? -1 : 1));
    return { taken: [...used], words };
  }

  /**
   * Ask for a word for a people nobody in it has named yet (S6).
   *
   * A people's name is a word a mind says: one of the living bodies that stand
   * in it says it out loud (`nameIdea`) and the others within earshot adopt it
   * (`copyWord`, with the same loss as any spoken word), like a place's name.
   * The signature is the people's own identity (`peopleSignature`), never a
   * label in the engine: two peoples may be called by two words, and a people
   * nobody has named keeps no word.
   *
   * Only peoples somebody living stands in are asked about, and only while some
   * holder has no word for it yet; a people that ended keeps whatever it was
   * called.
   */
  maybeNamePeople(rt: WorldRuntime): Promise<void> | null {
    if (this.peopleInFlight) return null;
    const tick = rt.row.tick;
    if (this.lastNamePeopleTick != null && tick - this.lastNamePeopleTick < this.peopleCadence) return null;
    const living = rt.sim.bodies.filter((b) => !b.cause);
    const groups: Array<{ people: People; signature: string; holders: Array<WorldRuntime['sim']['bodies'][number]> }> = [];
    for (const people of openPeoples(rt.sim.peoples)) {
      const signature = peopleSignature(people.id);
      const holders = living.filter((body) => body.peopleId === people.id && !wordIndex(body).has(signature));
      if (holders.length) groups.push({ people, signature, holders });
    }
    if (!groups.length) return null;
    // The people with the most holders who still have no word for it, then the
    // oldest: the world names the people it has lived in longest first.
    const group = groups.sort((a, b) =>
      b.holders.length - a.holders.length
      || a.people.since - b.people.since
      || (a.people.id < b.people.id ? -1 : 1))[0];
    if (!this.gate('people')) return null;
    this.lastNamePeopleTick = tick;
    this.peopleInFlight = true;
    return this.namePeopleOf(rt, group, tick).finally(() => { this.peopleInFlight = false; this.settled(); });
  }

  private async namePeopleOf(
    rt: WorldRuntime,
    group: { people: People; signature: string; holders: Array<WorldRuntime['sim']['bodies'][number]> },
    tick: number,
  ): Promise<void> {
    // The one who says it: the body that led the parting if it stands in the
    // people and has no word yet, otherwise whoever has the most left.
    const speaker = [...group.holders].sort((a, b) => {
      const led = (b.id === group.people.by ? 1 : 0) - (a.id === group.people.by ? 1 : 0);
      if (led) return led;
      const energy = energyFraction(b) - energyFraction(a);
      if (Math.abs(energy) > 1e-9) return energy;
      return a.id < b.id ? -1 : 1;
    })[0];
    if (!speaker) return;
    const { taken, words } = this.bandWords(rt);
    const x = Math.round(group.holders.reduce((sum, b) => sum + b.x, 0) / group.holders.length);
    const y = Math.round(group.holders.reduce((sum, b) => sum + b.y, 0) / group.holders.length);
    const parent = peopleOf(rt.sim.peoples, group.people.fromId);
    let grounds = 0;
    for (const camp of openCamps(rt.sim.camps)) {
      if (peopleOfCamp(rt.sim.peoples, rt.sim.bodies, camp.id)?.id === group.people.id) grounds++;
    }

    let model: string | null = null;
    let answer = '';
    let via: 'model' | 'reflex' = 'reflex';
    let word: string | null = null;
    let kind = '';
    let reason: string | null = null;

    if (this.client?.enabled) {
      try {
        const prompt = peopleNamingPrompt({
          people: {
            signature: group.signature,
            x,
            y,
            togetherMinutes: Math.max(0, Math.round(tick - group.people.since)),
            holders: group.holders.length,
            grounds,
            partedFrom: parent ? { id: parent.id, minutesAgo: Math.max(0, Math.round(tick - parent.since)) } : null,
            standing: group.holders.slice(0, NAMING.QUESTION_PEOPLE).map((b) => ({
              id: b.id,
              name: b.name ? nameText(b.name) : null,
              ageYears: Math.round(ageYearsAt(b, tick) * 10) / 10,
              sex: b.sex,
            })),
          },
          words: words.slice(0, NAMING.HABIT_EXAMPLES),
          lang: 'en',
        });
        const completion = await this.client.complete(
          [{ role: 'system', content: prompt.system }, { role: 'user', content: prompt.user }],
          { json: true, maxTokens: NAMING.ANSWER_TOKENS },
        );
        model = completion.model;
        answer = completion.content;
        const verdict = parseConceptWord(jsonFromText(completion.content), { taken });
        if (verdict.word) { word = verdict.word; kind = verdict.kind; via = 'model'; }
        else { reason = verdict.reason; this.refusedPeoples++; }
        this.lastError = null;
      } catch (err) {
        this.lastError = said(err);
        reason = this.lastError;
      }
    }
    if (!word) {
      // No mind, no invented word: the reflex says a sound of the band's own,
      // marked as the reflex, so the archive can tell an invented word from a
      // fallen-back one for ever.
      word = reflexName(group.signature, taken).join(' ');
      reason = reason ?? 'no-model';
      this.refusedPeoples++;
    }
    const named = nameIdea(speaker, {
      id: `${speaker.id}:${Math.round(tick)}:pe`,
      signature: group.signature,
      word,
      kind,
      origin: { agent: speaker.id, tick, place: { x, y }, via: via === 'model' ? 'model' : 'outcome' },
      tick,
    });
    if (!named) return;
    this.namedPeoples++;
    // The people hear it: everybody standing in it within earshot adopts it,
    // with the loss of hearing it (the word drifts like any other word).
    const heard: string[] = [];
    for (const body of group.holders) {
      if (body.id === speaker.id) continue;
      if (Math.hypot(body.x - speaker.x, body.y - speaker.y) > NAMING.SPREAD_TILES) continue;
      const copied = copyWord(named, body, {
        id: `${body.id}:${Math.round(tick)}:pe`,
        tick,
        place: { x: speaker.x, y: speaker.y },
        via: 'teaching',
      }, Math.floor(tick / ONTOLOGY.TRANSMIT_CHECK_MINUTES));
      if (copied) heard.push(body.id);
    }
    const because = typeof (jsonFromText(answer) as { because?: unknown } | null)?.because === 'string'
      ? (jsonFromText(answer) as { because: string }).because.slice(0, 200)
      : null;
    this.emit?.({
      kind: 'word',
      severity: 0.25,
      data: {
        state: 'named',
        scope: 'people',
        signature: group.signature,
        people: group.people.id,
        place: { x, y },
        word: named.word,
        kind: named.kind,
        holders: group.holders.length,
        heardBy: heard.length,
        bodyId: speaker.id,
        via,
        model,
        x: Math.round(speaker.x * 10) / 10,
        y: Math.round(speaker.y * 10) / 10,
        because,
      },
    }, rt);
    rt.sim.journal.push({
      tick,
      bodyId: speaker.id,
      kind: 'name',
      model,
      latencyMs: 0,
      via: via === 'model' ? 'network' : 'outcome',
      input: { scope: 'people', signature: group.signature, people: group.people.id, holders: group.holders.map((b) => b.id) },
      answer,
      intention: null,
      accepted: via === 'model',
      reason,
    });
  }

  /**
   * Let two peoples that have wronged each other lay the wrongs down, if it is
   * time (S6, issue #27). Returns immediately; nothing in the tick waits on it.
   *
   * The candidate is an open record of wrongs between two peoples that both
   * still stand. It is not asked while an accord between them stands, nor
   * again over the same wrongs once it was kept — only after a new take, or
   * after a wait following a broken one that doubles with each accord over
   * the same wrongs laid down and broken, from `ACCORD.RETRY_MINUTES` up to
   * `ACCORD.MAX_RETRY_MINUTES` (`accordRetryMinutes`, D94). With a model, the
   * answer decides; with the gateway off, `accordDue` reads only the measured
   * minutes and kcal each side has lost. A yes writes the accord into the
   * state and the chronicle, and the tick's own rules (no errand to the shared
   * ground while it stands; a take breaks it) do the rest.
   *
   * With the gateway off, a record the reflex does not measure due is not a
   * question: putting it would spend the cadence on a certain refusal. And
   * among the records that are questions, the one asked longest ago (never
   * asked first) goes first — an older pair whose losses never grew used to
   * hold the slot on every cadence and starve every other due pair (D93).
   */
  maybeAccord(rt: WorldRuntime): Promise<void> | null {
    if (this.accordInFlight) return null;
    const tick = rt.row.tick;
    if (this.lastAccordTick != null && tick - this.lastAccordTick < this.accordCadence) return null;
    const open = new Set(openPeoples(rt.sim.peoples).map((people) => people.id));
    const askable = openPeopleConflicts(rt.sim.peopleConflicts)
      .filter((wrong) => open.has(wrong.a) && open.has(wrong.b) && this.accordAskable(rt, wrong, tick));
    // A mind may lay wrongs down before the reflex would, so with a model every
    // askable record is a question; without one, only the due records are.
    const wrongs = this.client?.enabled ? askable : askable.filter((wrong) => accordDue(wrong, tick));
    if (!wrongs.length) return null;
    const lastAsked = (wrong: PeopleConflict): number => this.accordAskedAt.get(wrong.id) ?? -1;
    const wrong = wrongs.sort((a, b) =>
      lastAsked(a) - lastAsked(b) || a.since - b.since || (a.id < b.id ? -1 : 1))[0]!;
    if (!this.gate('accord')) return null;
    this.lastAccordTick = tick;
    this.accordAskedAt.set(wrong.id, tick);
    this.accordInFlight = true;
    return this.accordFor(rt, wrong, tick).finally(() => { this.accordInFlight = false; this.settled(); });
  }

  /** Whether the wrongs between two peoples may be put to the question again. */
  private accordAskable(rt: WorldRuntime, wrong: PeopleConflict, tick: number): boolean {
    if (openAccordBetween(rt.sim.accords, wrong.a, wrong.b)) return false;
    // The accord that bears on these wrongs is the latest one made between the
    // two peoples or over this record or any record it carries on: a wronged
    // ground that parted carried its wrongs, and the accord broken over them
    // was broken on that minute.
    const lineage = peopleConflictLineage(rt.sim.peopleConflicts, wrong);
    const latest: Accord | null = latestAccordOnWrongs(rt.sim.accords, wrong, lineage);
    if (!latest || latest.wrongs === null || !lineage.includes(latest.wrongs)) return true;
    if (latest.resolved?.kind === 'broken') {
      // Each accord over these wrongs that was laid down and then broken
      // doubles the wait before the question is put again (D94).
      const retry = accordRetryMinutes(brokenAccordsOn(rt.sim.accords, wrong, lineage));
      return latest.until != null && tick - latest.until >= retry;
    }
    // Kept or ended: the same wrongs are not asked again until a new take has
    // happened since the accord closed.
    return latest.until != null && wrong.lastWrongAt > latest.until;
  }

  private async accordFor(rt: WorldRuntime, wrong: PeopleConflict, tick: number): Promise<void> {
    const reading = this.accordReading(rt, wrong, tick);
    if (!reading) return;
    let model: string | null = null;
    let answer = '';
    let via: 'model' | 'reflex' = 'reflex';
    let yes = false;
    let because: string | null = null;
    let reason: string | null = null;

    if (this.client?.enabled) {
      try {
        const prompt = accordQuestion({ wrongs: reading, lang: 'en' });
        const completion = await this.client.complete(
          [{ role: 'system', content: prompt.system }, { role: 'user', content: prompt.user }],
          { json: true, maxTokens: ACCORD.ANSWER_TOKENS },
        );
        model = completion.model;
        answer = completion.content;
        const verdict = parseAccordAnswer(jsonFromText(completion.content));
        if (verdict.accord != null) { yes = verdict.accord; because = verdict.because; via = 'model'; }
        else { reason = verdict.reason; this.refusedAccords++; }
        this.lastError = null;
      } catch (err) {
        this.lastError = said(err);
        reason = this.lastError;
      }
    }
    if (via !== 'model') {
      // No mind answered: the reflex reads only what the world measured. A
      // "not due" is not a decision written into the journal — nothing moved.
      yes = accordDue(wrong, tick);
      reason = reason ?? (yes ? 'no-model' : 'not-due');
      if (!yes) this.refusedAccords++;
    }
    if (via === 'model' || yes) {
      rt.sim.journal.push({
        tick,
        bodyId: reading.spokesA.id,
        kind: 'accord',
        model,
        latencyMs: 0,
        via: via === 'model' ? 'network' : 'outcome',
        input: {
          wrongs: wrong.id,
          peopleA: wrong.a,
          peopleB: wrong.b,
          heldForMinutes: reading.heldForMinutes,
          grievances: reading.grievances,
          places: reading.places,
          takesA: reading.takesA,
          takesB: reading.takesB,
          lossA: reading.lossA,
          lossB: reading.lossB,
          involved: reading.involved,
          holdersA: reading.holdersA,
          holdersB: reading.holdersB,
          spokesA: reading.spokesA.id,
          spokesB: reading.spokesB.id,
        },
        answer,
        intention: null,
        accepted: via === 'model',
        reason,
      });
    }
    if (!yes) return;
    const record = newAccord(wrong.a, wrong.b, tick, {
      wrongs: wrong.id,
      by: reading.spokesA.id,
      with: reading.spokesB.id,
    });
    rt.sim.accords.push(record);
    this.accordsMade++;
    this.emit?.({
      kind: 'accord',
      severity: 0.4,
      data: {
        phase: 'made',
        accord: record.id,
        peopleA: record.a,
        peopleB: record.b,
        wrongs: wrong.id,
        by: record.by,
        with: record.with,
        grievances: reading.grievances,
        camps: reading.places,
        takes: reading.takesA + reading.takesB,
        loss: reading.lossA + reading.lossB,
        via,
        model,
        because,
        clock: worldTime(tick),
      },
    }, rt);
  }

  /** What the world measures of the wrongs and the two peoples, for the question. */
  private accordReading(rt: WorldRuntime, wrong: PeopleConflict, tick: number): AccordReading | null {
    const living = rt.sim.bodies.filter((b) => !b.cause);
    const holdersA = living.filter((b) => b.peopleId === wrong.a);
    const holdersB = living.filter((b) => b.peopleId === wrong.b);
    if (!holdersA.length || !holdersB.length) return null;
    const spokeA = this.spokesbody(holdersA, tick);
    const spokeB = this.spokesbody(holdersB, tick);
    if (!spokeA || !spokeB) return null;
    const asSpoke = (b: Body) => ({
      id: b.id,
      name: b.name ? nameText(b.name) : null,
      ageYears: Math.round(ageYearsAt(b, tick) * 10) / 10,
      sex: b.sex,
    });
    return {
      peopleA: wrong.a,
      peopleB: wrong.b,
      heldForMinutes: Math.max(0, Math.round(tick - wrong.since)),
      grievances: wrong.grievances.length,
      places: wrong.camps.length,
      takesA: wrong.pressesA,
      takesB: wrong.pressesB,
      lossA: Math.round(wrong.lossA),
      lossB: Math.round(wrong.lossB),
      involved: wrong.involved.length,
      holdersA: holdersA.length,
      holdersB: holdersB.length,
      spokesA: asSpoke(spokeA),
      spokesB: asSpoke(spokeB),
    };
  }

  /** Who speaks for a people: an adult with the most left, or whoever still lives. */
  private spokesbody(holders: readonly Body[], tick: number): Body | null {
    if (!holders.length) return null;
    const adult = holders.filter((b) => ageYearsAt(b, tick) >= BODY.ADULT_AGE_YEARS);
    const pool = adult.length ? adult : holders;
    return [...pool].sort((a, b) => {
      const energy = energyFraction(b) - energyFraction(a);
      if (Math.abs(energy) > 1e-9) return energy;
      return a.id < b.id ? -1 : 1;
    })[0] ?? null;
  }

  /**
   * Let two people who could speak do it, if it is time. Returns immediately.
   *
   * This is the one question the world asks that is not about a body: two bodies
   * are standing within arm's reach of each other on the same terrace with
   * nothing failing on either of them, and the world lets them stop and turn to
   * each other for ten measured minutes (`TALK.MINUTES`).
   *
   * **Who talks is decided before any model is asked, and it is state**: the
   * hold, the facing and the minute they began are opened here, synchronously,
   * as a pure function of where those two are and how they are. A replay opens
   * exactly the same conversation at exactly the same minute. What arrives later
   * is only *what was said*, which the simulation never reads back — which is
   * why a slow chain cannot change the world, and a chain that never answers
   * leaves a conversation that still happened and still moved the bond.
   */
  maybeTalk(rt: WorldRuntime): Promise<void> | null {
    // A paused world is not lived in. Opening a hold would stop two bodies and
    // start minutes that cannot pass, so nothing is opened until time moves again.
    if (rt.row.paused) return null;
    if (this.talkInFlight) return null;
    const tick = rt.row.tick;
    if (this.lastTalkTick != null && tick - this.lastTalkTick < this.talkCadence) return null;
    const pair = talkCandidate(rt.sim.bodies, tick);
    if (!pair) return null;
    // The hold itself is ordinary world behaviour and costs nothing; it is the
    // words that are asked of the council, and a conversation opened without
    // them would be two people standing silently. So the whole question waits
    // with the others when the council is busy.
    if (!this.gate('talk')) return null;
    this.lastTalkTick = tick;
    this.talkInFlight = true;
    this.talked++;
    // The exchange is already true of the world before a single word exists: two
    // people stopped, turned, and stayed. `openTalk` writes the hold on both
    // bodies; the body layer will keep them there only while nothing else pulls.
    const first = !this.spokenBefore(rt, pair.a.id, pair.b.id);
    const talk = openTalk(pair.a, pair.b, tick, pair.topic);
    // Replaced, never mutated: the browser and the runtime compare by reference.
    rt.sim.talks = [...rt.sim.talks, talk];
    // The caller is the ticker and it does not await this: the world keeps going
    // whether or not a model ever answers.
    return this.converse(rt, talk, first).finally(() => { this.talkInFlight = false; this.settled(); });
  }

  private async converse(rt: WorldRuntime, talk: Talk, first: boolean): Promise<void> {
    const tick = talk.startedAt;
    const a = rt.sim.bodies.find((body) => body.id === talk.a);
    const b = rt.sim.bodies.find((body) => body.id === talk.b);
    if (!a || !b) return;
    // Two compressed views of the two people, and one moment shared between
    // them: the weather and the ground are the same for both, so they are asked
    // once (`TalkContext`) instead of twice inside each side.
    const sides = {
      a: { ...talkSide(a, b, tick), who: 'A' as const },
      b: { ...talkSide(b, a, tick), who: 'B' as const },
    };
    const seen = observe(rt.bodyWorld, a, tick);
    const ctx: TalkContext = {
      topic: talk.topic,
      clock: seen.clock,
      air: {
        category: seen.air.category,
        temperatureC: seen.air.temperatureC,
        precipitation: seen.air.precipitation,
        windMps: seen.air.windMps,
      },
      ground: { biome: seen.ground.biome, food: seen.ground.food },
      lines: TALK.LINES_MAX,
      lang: this.talkLang,
      first,
    };
    const input = { topic: talk.topic, first, a: sides.a, b: sides.b, clock: ctx.clock, air: ctx.air, ground: ctx.ground };

    let lines: TalkLine[] = [];
    let via: 'network' | 'fallback' = 'fallback';
    let model: string | null = null;
    let answer = '';
    let latencyMs = 0;
    let reason: string | null = null;

    if (this.client?.enabled) {
      try {
        const prompt = talkPrompt(sides, ctx);
        const completion = await this.client.complete(
          [{ role: 'system', content: prompt.system }, { role: 'user', content: prompt.user }],
          // The fast chain: these are two people standing in front of each
          // other, not a deliberation, and one exchange is one short answer.
          // Never from a cache: the gateway answers a semantically equal prompt
          // with the sentence it gave the last pair, and two people who have
          // never met would say the same thing on the same afternoon.
          { chain: 'fast', json: true, maxTokens: TALK.ANSWER_TOKENS, deadlineMs: TALK.ANSWER_DEADLINE_MS, cache: 'fresh' },
        );
        model = completion.model;
        answer = completion.content;
        latencyMs = completion.latencyMs;
        const parsed = parseTalk(completion.content);
        // The verdict is recorded against the model, so the chain learns which
        // of its models can hold the role of a person and offers the others last.
        this.client.noteAnswer(completion.model, parsed.lines.length > 0);
        if (parsed.lines.length) {
          lines = parsed.lines;
          via = 'network';
          this.lastError = null;
        } else {
          reason = parsed.reason ?? 'empty';
        }
      } catch (err) {
        this.lastError = said(err);
        reason = this.lastError;
      }
    } else {
      reason = 'no client';
    }

    if (!lines.length) {
      // No mind, but not a refusal: the two people still stood together, and the
      // world says what it sees of them — a dry throat, a hand pointing at the
      // water — one line each, alternating like a real exchange.
      const saidBy: TalkLine[] = [
        { who: 'a', text: silentLine(a, tick, talk.topic, this.talkLang) },
        { who: 'b', text: silentLine(b, tick, talk.topic, this.talkLang) },
      ];
      lines = saidBy[0].text === saidBy[1].text ? saidBy.slice(0, 1) : saidBy;
    }
    this.deliverTalk(rt, talk, { lines, via, model, input, answer, latencyMs, reason, first });
  }

  /**
   * Put an exchange where it belongs: in the live record while the hold lasts, in
   * the journal and the chronicle for ever, and on the screens if anybody is
   * looking.
   *
   * The three destinations are deliberately separate. The state is what the bodies
   * are doing and it stops when the ten minutes stop, because a conversation that
   * is over is not something a body is still in. The journal is replay, so it
   * keeps the whole answer and the whole normalized input. The chronicle is the
   * world's own history, and it keeps what a person reading it would be told.
   */
  private deliverTalk(
    rt: WorldRuntime,
    talk: Talk,
    out: {
      lines: TalkLine[];
      via: 'network' | 'fallback';
      model: string | null;
      input: unknown;
      answer: string;
      latencyMs: number;
      reason: string | null;
      first: boolean;
    },
  ): void {
    const tick = talk.startedAt;
    // The hold may already be over at high speed: the words are still history and
    // still belong in the chronicle, but a finished conversation is not resumed.
    if (rt.sim.talks.some((t) => t.id === talk.id)) {
      rt.sim.talks = rt.sim.talks.map((t) => (t.id === talk.id ? { ...t, lines: out.lines, via: out.via } : t));
    }
    // The journal is the answer of a mind, like every other entry in it: it exists
    // so that a replay reads a record instead of a network. A conversation that no
    // mind answered is not an answer — the bodies' silence is a pure function of
    // their state, and a replay computes it again — so it is **not** journaled.
    // That keeps a world with the gateway off identical in its state, and it keeps
    // the snapshot from carrying a kilobyte of observation per exchange for words
    // the simulation never reads.
    if (out.via === 'network') {
      rt.sim.journal.push({
        tick,
        bodyId: talk.a,
        kind: 'talk',
        members: [talk.a, talk.b],
        model: out.model,
        latencyMs: out.latencyMs,
        via: 'network',
        input: out.input,
        answer: out.answer,
        intention: null,
        spoken: out.lines,
        accepted: true,
        reason: null,
      });
    }
    // The chronicle says so only when it is news — the same rule the collective
    // decision follows. Two people who have already spoken to each other talking
    // again is the most ordinary thing in a band: it moves their bond, it shows on
    // the screen while it lasts, and it is not an event. The first exchange is,
    // because it is how a stranger stops being one. Without this the chronicle of
    // a band of eighteen gains seventy lines a day and buries what the world
    // invented, and the count of talk entries would grow with time instead of
    // with the number of people who met.
    if (out.first) {
      this.emit?.({
        kind: 'talk',
        severity: TALK.SEVERITY_FIRST,
        data: {
          state: 'spoke',
          bodyId: talk.a,
          withId: talk.b,
          topic: talk.topic,
          first: true,
          // The lines as they were delivered — a mind's, or the bodies' silence
          // reported in the world's own vocabulary. The chronicle tells them; the
          // simulation never reads them again.
          spoken: out.lines,
          via: out.via,
          model: out.model,
          at: talk.startedAt,
          x: Math.round(talk.x * 10) / 10,
          y: Math.round(talk.y * 10) / 10,
          clock: worldTime(tick),
        },
      }, rt);
    }
    this.rememberTalk(rt, talk, out);
    // An interface concern only: with nobody watching, the words are said to
    // nobody and the world is exactly the same.
    this.broadcast?.({
      type: 'talk',
      talk: {
        id: talk.id,
        a: talk.a,
        b: talk.b,
        x: talk.x,
        y: talk.y,
        startedAt: talk.startedAt,
        until: talk.until,
        topic: talk.topic,
        lines: out.lines,
        via: out.via,
      },
      at: tick,
    });
  }

  /**
   * What the two of them keep of an exchange, in their own stores.
   *
   * Both sides remember it, and each in the first person: the same sentences
   * seen from either end of the conversation, with the name of the other one and
   * the minute and the place. The store is a mind's, not the world's — it is not
   * in the snapshot and the digest never sees it — and the words in it are what
   * the interface heard, which is the same convention the chronicle follows for
   * the events it tells.
   *
   * Only a conversation that produced something is written down: the silence of
   * two bodies with nothing to say is a fact of the body layer and needs no
   * record. A failed write must never stop the world.
   */
  private rememberTalk(
    rt: WorldRuntime,
    talk: Talk,
    out: { lines: TalkLine[]; first: boolean; via: 'network' | 'fallback' },
  ): void {
    if (!this.memory) return;
    const said = out.lines
      .map((line) => line.text.trim())
      .filter((text) => text.length > 0)
      .join(' / ')
      .slice(0, 400);
    if (!said) return;
    const a = rt.sim.bodies.find((body) => body.id === talk.a);
    const b = rt.sim.bodies.find((body) => body.id === talk.b);
    if (!a || !b) return;
    const records = talkMemories(
      rt.row.id,
      talk.startedAt,
      { x: talk.x, y: talk.y },
      a,
      b,
      said,
      out.first,
      out.via === 'network' ? 'talk' : 'talk-silence',
    );
    if (!records.length) return;
    try {
      this.memory.rememberAll(records);
    } catch { /* a memory that cannot be written must not stop the world */ }
  }
}
