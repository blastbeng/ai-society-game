import { BODY, CAMP, COHORT, DECAY, FAUNA, FIRE, FLORA, MOURN, NORM, POLICY, SKILL, STORE, STRUCTURE, TALK, WORLD } from './params';
import { transmissions } from './transmit';
import { carriedDecisions } from './carry';
import { forgetPractices, holdsPractice, keepingNow, notePractice, practiceFor, practiceInReach, sharedPractice, type Practice } from './norm';
import { fadeStanding, noteFollow, type Follower, type Standing } from './lead';
import { clamp, hash2, hash4, hashId, mix3 } from './noise';
import { daylightFactor, localMinutesAt, moonEphemeris, moonIllumination, moonlightFactor, sunEphemeris } from './clock';
import { latitudeAt, levelOfHeight } from './terrain';
import { canStep, tileAt, type Tile } from './chunk';
import { weatherAt, type ClimateForcing, type Weather } from './weather';
import { heightWith, type GroundShift } from './ground';
import { groundFood } from './biomes';
import { bearingFactor } from './material';
import { burntAt, fireHeatAt, type Fire } from './fire';
import { lossAt, type PickMark } from './pick';
import { claimAtPoint, claimCovers, claimOfCamp, type Claim } from './claim';
import { spoilKcal } from './store';
import { normalizeSkills, noteSkill, skillFactor, skillLevel, skillViews, type Skill, type SkillView } from './skill';
import {
  FAUNA_SPECIES, catchableWithin, chargerWithin, faunaIndex, gameAt, grazeLoss, herdLand, herdsNear,
  predatorWithin, takeOf, threatAt, takenAt,
  type FaunaMark, type FaunaSpecies, type Herd, type HerdLand,
} from './fauna';
import { WaterReach, waterWithin, type WaterKind } from './waterreach';
import { BodyGrid, SENSE_RADIUS_TILES, perceive, type BodySignal, type PerceivedBody, type Posture } from './perception';
import type { Intention } from './will';
import {
  bondViews, blocked, decayBonds, exchange, fearOf, grieved, knows, nursed, normalizeBond, practiceKept, practiceMissed,
  roomBetween, sharedWarmth, updateAffect, warmthPreference, type Bond, type BondView,
} from './relation';
import {
  failingNeedOf, factsOf, fireTechniques, forgetTechniques, modifierFactor, noteOutcome, noteRaising, ruleSignature, settleTechniques, techniqueViews,
  trimEvidence,
  type ActiveEffect, type Baseline, type FactKey, type FactSheet, type Technique, type TechniqueView,
} from './ontology';
import {
  buildingTechniqueOf, labourKcalOf, leeIn, leePaysForItsHours, matterKgOf, planStructure, shelterIndexOf, workMinutesFor,
  type BuildRefusal, type Structure,
} from './structure';
import { answerOrder, lapseOrder, openOrderFor, takeOrder, type WorkOrder } from './orders';
import { forgetWord, type Lexeme } from './lexicon';
import { nameText, type PersonName } from './naming';
import { isProbeId, pruneCuration, sampleId, type PolicyRecord, type PolicySample } from '@ais/policy';
import {
  chooseDiscretionary, learningOf, newBodyPolicy, normalizeBodyPolicy, noteGain, recordSituation, settlePolicy,
  situationVector, trainBodyPolicy, trainPolicy, type BodyPolicyState, type LearningVerdict, type NeedsAt,
  type PolicyRollback, type PolicySituation,
} from './policy';

/**
 * The body of a human being with empty hands.
 *
 * This module is the *body*, not the mind. It owns physiology (glycogen, fat,
 * water, core temperature, fatigue, injury, health), the senses a body has
 * (what grows here, where water is, where the wind is broken) and the reflex
 * layer that keeps a body alive when nobody decides for it. The will — an LLM
 * deliberation outside the tick — arrives in S2 and orders the same primitive
 * actions; it never replaces this layer, which is its fallback.
 *
 * Nothing here is cultural and nothing here is authored: no word, no garment,
 * no role, no skill, no name. A body is a mammal with a metabolism, and what it
 * does is derived from its needs, its senses and the world around it.
 */

export type BodyAction = 'idle' | 'wander' | 'settle' | 'drink' | 'forage' | 'sleep' | 'shelter' | 'nurse' | 'mourn' | 'share' | 'repay' | 'build';

/**
 * How close a mourner must stand to the dead before it turns to them: the
 * standing distance plus the arrival radius the walk stops on. Without the
 * arrival radius the body walks to `MOURN.STAND_TILES`, stops `ARRIVE_TILES`
 * short of it, and the standing test never holds — the mourner stood facing
 * the way it came, never turning to the one lying there (session 174).
 */
const MOURN_STAND_WITHIN = MOURN.STAND_TILES + BODY.ARRIVE_TILES + 1e-6;

/**
 * A heap being raised: the errand of the construction capability (session 124).
 *
 * It is a *commitment*, not a hold: the work of a heap is hours, far longer than
 * one decision, so the errand outlives the step that started it and the body
 * returns to it whenever nothing is failing on it. What is being raised is on
 * the record the errand names (`ruleId`), never in this struct: the body knows
 * *where* and *how much of the work it has done*, and the ontology knows what
 * the idea is. A body whose record is forgotten mid-errand has nothing left to
 * raise, and the errand dies with the record.
 */
export interface Raising {
  /** The rule whose `create` effect the body is carrying out. */
  ruleId: string;
  /** The place of the heap, in tiles: the centre of the footprint. */
  x: number;
  y: number;
  /** Minutes of work put in so far. */
  worked: number;
  /** Minutes of work the heap asks for, fixed when the errand started. */
  minutes: number;
}

/**
 * The trial a finished heap opens on the rule that ordered it.
 *
 * Until session 128 a `create` rule won its trial when the ground accepted the
 * heap, so a rule could be adopted at a real cost in food with no measured
 * warmth in return. A trial now compares the two energies the act really has:
 * the metabolic fuel the hours cost, and the dry heat loss the heap's lee
 * actually spared the bodies standing in it over `STRUCTURE.LEE_TRIAL_DAYS`.
 * The verdict is the ontology's (`noteRaising`), and the body is never judged.
 */
export interface RaisingTrial {
  ruleId: string;
  /** The heap whose lee is being measured. */
  structureId: string;
  /** The minute the heap was finished and the window opened. */
  since: number;
  /** The minute the window closes and the two energies are compared. */
  until: number;
  /** The metabolic kcal the hours of labour cost this body, above resting. */
  costKcal: number;
  /** What the heap had already returned when the window opened. */
  savedAtStart: number;
}

/**
 * Standing by one of its own who has died — the body's answer to a death.
 *
 * It is a *hold* like a conversation, and for the same reasons: it expires by
 * itself, it is state (so a reload puts the mourner back where it stood), and it
 * is spent low in `decide`, under every need, so a thirsty or freezing body
 * leaves the dead to eat and drink. `of` names the person, not the record: when
 * the air has taken the record there is nothing left to stand by and the hold
 * ends.
 */
export interface Mourn {
  /** The dead person this body is standing by. */
  of: string;
  /** Where that person lies, in tiles — the place the death happened. */
  x: number;
  y: number;
  /** The simulated minute the grief was recognized. */
  startedAt: number;
  /** The simulated minute it ends, whether or not the body is still there. */
  until: number;
}
export type Sex = 'female' | 'male';

export interface Body {
  /** Deterministic identity inside the world: seed and ordinal, never a name. */
  id: string;
  /**
   * What this body is called, as it was said by whoever named it — or null while
   * nobody has named it. A name is a thing a mind says (see `naming.ts`): it is
   * not derived from the id, it is not a label the engine owns, and a world with
   * no model and nobody to speak keeps its people unnamed rather than numbering
   * them.
   */
  name: PersonName | null;
  /** Fractional tile coordinates. A body walks a continuous ground. */
  x: number;
  y: number;
  /** Terrace the feet stand on (simulation state, drawn as a vertical offset). */
  level: number;
  sex: Sex;
  /** Simulated minute of birth; negative for the band that already exists at t=0. */
  bornAt: number;
  /** Lifespan drawn per individual, in simulated minutes. */
  lifespan: number;
  /** Stature this body reached or will reach as an adult, metres. Heritable. */
  adultHeightM: number;
  /**
   * How much physical work the body has done lately, 0..1, with a time constant
   * of days. It is *not* strength: it is the load the body has been under, and
   * the lean mass a body shows is what that load built. A body that stops
   * working loses it again, which is why "muscular" is something a person *is
   * doing*, never something a mind declares.
   */
  activity: number;
  /** Tiles walked on `walkDay`: the load of the day the body is living through. */
  walked: number;
  /** The simulated day (integer) that `walked` belongs to. */
  walkDay: number;
  /** Leg length as a fraction of stature, ~0.44..0.55. Heritable. */
  legRatio: number;
  /** How far the body stoops, 0..1: it rises with age and with what it carries. */
  posture: number;
  /** Mass it reached or will reach as an adult, kg. Heritable. */
  adultMassKg: number;
  /** Current stature and mass: both follow the age of the body, every step. */
  heightM: number;
  massKg: number;
  /**
   * A pregnancy in progress: who fathered it and when it is due. The father may
   * be unknown (null) when no male was near enough to be identified, which is a
   * fact about the world and not a gap.
   */
  pregnant: { fatherId: string | null; conceivedAt: number; dueAt: number } | null;
  /**
   * Whose child this body is, for as long as it draws its food from her. When
   * the mother dies the body keeps the record: a body is its history.
   */
  motherId: string | null;
  /**
   * Who carries this body while it cannot walk. An infant is not a small adult
   * left in the open: a body of this age is in the arms of the body that holds
   * it, is where that body is, and is exposed to the sky only through the part
   * of its skin the carrier does not cover.
   */
  carriedBy: string | null;
  /**
   * The date this body's milk stops being the food of the child she bore: a
   * weaning age past the birth, written when the child arrives. It is how long
   * the child may draw, not how long the mother is out of the pool — the
   * amenorrhoea is read from her body (`amenorrhoeaOver`), because a mother whose
   * own store has come back ovulates again while the first child still nurses,
   * and one who never recovers waits for this date. Both facts are the body's,
   * and it is why a band's spacing answers its ground and not a constant.
   */
  nursingUntil: number | null;
  /** Glycogen store, kcal. Depletes in about a day; that is what hunger is. */
  energyKcal: number;
  /** Fat reserve, kcal. What starvation eats, over weeks. */
  fatKcal: number;
  /**
   * Food in the hands, kcal — a meal picked for a debt and not yet eaten (S4,
   * session 113).
   *
   * Until this unit matter changed hands only at the patch it grew on: a debt
   * could be settled only where a picker that owed somebody happened to gather
   * food with that body beside it. A body that owes and is not itself going
   * under now keeps part of its handful `in the hands`, and hands it over
   * wherever the two meet. It is a store like any other — taken out of the
   * meal that fed it, conserved to the calorie, and in the snapshot and the
   * digest — but it is **not** in a stomach: a body that falls under
   * `SHARE_RECEIVER_BELOW`, or that owes nobody any more, eats what it carries
   * before the step's metabolism is paid. A debt is a claim on food to spare,
   * never on a body that is going under.
   */
  handKcal: number;
  /**
   * Food kept beside the body, kcal — what a good day left over and the body did
   * not have to eat (S6, issue #11).
   *
   * Until this unit the meal that did not fit the stomach and could not be laid
   * down as fat was **destroyed**: a band whose reserve stood at capacity from
   * about the twentieth day threw every surplus of the world away. This is that
   * surplus, kept: a bundle beside the body, up to `STORE.MAX_KCAL`, conserved
   * like every other store (in the snapshot and in the digest), eaten before a
   * body has to walk hungry, and given away when it is more than the body needs
   * and somebody beside it is going under.
   *
   * It is **matter, not money**: it holds whatever the ground gave, because the
   * world has no goods — only what was picked. And it is not free to keep: the
   * air rots it (`storeSpoiledKcal`), by the same weather the sky and the soil
   * run on.
   */
  storeKcal: number;
  /**
   * What the air has taken out of `storeKcal` so far, kcal — the cost of keeping
   * instead of eating (S6).
   *
   * It is a **measurement** and not a balance: a running total of the loss a
   * measurement reads to prove that keeping costs something, kept on the body
   * exactly as `windKcal` keeps what the moving air took. It never enters a
   * decision and never feeds anybody.
   */
  storeSpoiledKcal: number;
  /** Body water, litres. */
  waterL: number;
  /** Core temperature, °C. */
  coreC: number;
  /** Sleep pressure, 0..1. */
  fatigue: number;
  /** Health, 0..1; death at 0. */
  health: number;
  /** Injury, 0..1; slows the body and is visible in its gait. */
  injury: number;
  /** Shared body warmth with the bodies around, 0..1. Derived every step. */
  crowding: number;
  /**
   * The heat the moving air takes from this body, in kcal per simulated day,
   * averaged over `BODY.WIND_MEASURE_MINUTES`.
   *
   * It is a **measurement**, not a mood: the dry heat loss the wind adds to what
   * the same air at rest would take, integrated by the same physiology that pays
   * for it (`metabolize`, one formula with three readers). A body defends its
   * core, so this is where the cold the world actually has shows up — a band can
   * pay hundreds of kcal a day for the wind and never cross the temperature at
   * which it counts as *cold* — and it is the quantity a lee is proposed from, and
   * the one that says a lee is not the answer in a world with no cold in it.
   */
  windKcal: number;
  /** Appearance, drawn once from the seed: tone indices, never an authored look. */
  skin: number;
  hair: number;
  hairStyle: number;
  build: number;
  /** Continuous behavioural dispositions in 0..1: how a body responds, not a type. */
  caution: number;
  endurance: number;
  /** A stable scan bearing, so that two bodies never search the same way. */
  bearing: number;

  /**
   * What this body had in mind at its last look: the bodies it saw or heard,
   * most urgent first. Perception is state — a body acts on what it perceived a
   * minute ago, not on a fresh survey of the whole band — and it is what the
   * inhabitant sheet shows. The senses themselves are not capped (see
   * `perception.ts`): this is the attention a mind can hold.
   */
  aware: PerceivedBody[];

  /**
   * What this body has learned about the others, from what happened between
   * them: one record per person it has actually met, directed (see
   * `relation.ts`). Bonds are state — they are in the snapshot and in the hash —
   * and they fade when nothing renews them, which is why the number of them
   * follows the people a body lives with and not the size of the world.
   */
  bonds: Record<string, Bond>;
  /**
   * The body's affect, as two continuous quantities rather than a list of
   * feelings: how far it is from what it needs (smoothed over hours, so it is
   * the day it has had) and how much harm it expects from what it can see.
   */
  distress: number;
  fear: number;
  /**
   * The will (S2): the last validated intention delivered from outside the tick,
   * or null. It orders one of the body's own primitive actions and stops
   * binding after `BODY.INTENT_MINUTES`; the reflexes above it are the body and
   * always have the last word when the body is failing.
   */
  intent: Intention | null;
  /**
   * The person a `share` errand is walking to, by id, or null (S4, session 115).
   *
   * It is the *object* of the action, kept beside the action exactly as
   * `founding` and `mourn.of` are: a mind names a hungry person, and the body
   * follows that person rather than the place they stood at when the order was
   * given. Cleared the minute the errand is over or another decision takes the
   * body somewhere else, so a stale name can never feed the wrong mouth. Runtime
   * state — in the snapshot and in the digest, never a rank.
   */
  shareOf: string | null;
  /**
   * The person a meal now in the hands was picked for, by id, or null (S4,
   * session 117).
   *
   * `handKcal` was born for a debt (session 113) and a creditor is chosen by the
   * account, not by a mind. A mind that named somebody to feed could only hand
   * out of the store it already carried, so an order given to a body with nothing
   * above its own floor died at `hasSomethingToGive`. When such an order is
   * accepted, the body gathers a meal and keeps part of the handful **for that
   * person**: this field is the name on the hands, and it is cleared the moment
   * the person is gone, is no longer failing, or the hands are empty, so a name
   * can never hold a meal hostage. Runtime state — in the snapshot and the
   * digest, never a rank and never a record of its own.
   */
  handFor: string | null;
  /**
   * What this body has worked out and holds (S2's open ontology): records of a
   * rule it can apply, each with its provenance, its trials and its evidence.
   * Knowledge is a property of a mind, not of the world: a record exists because
   * this body carries it, and it is forgotten when it is not used.
   */
  techniques: Technique[];
  /**
   * The words this body says for the ideas it holds (S3's lexicon). A word is
   * not a field of the record: it is a possession of a mind, it can be shown to
   * somebody who already knows the trick, and it is forgotten with the idea it
   * names.
   */
  lexicon: Lexeme[];
  /**
   * What this body remembers of the agreements it has taken part in (S4): the
   * places its people went, for the need they had in common, often enough that
   * the place is theirs. It is not knowledge of a rule — a practice names no
   * obligation and no custom — it is the memory of a place chosen together, and
   * it is what a band keeps after the thirty minutes of the agreement are over
   * (`norm.ts`). Forgotten when it is no longer taken part in, like everything
   * else a body carries.
   */
  practices: Practice[];
  /**
   * What this body has practised (S6, issue #11): the level it last wrote for a
   * primitive act, and the minute it last performed it. It is **capability and
   * not knowledge**: the task is the act itself (`BodyAction`), there is no list
   * of trades and nothing is named. It grows with every completed act and decays
   * as the days pass without one (`skill.ts`); the yield of the act and the
   * ranking of the ground it is taken from read the decayed level, and it is in
   * the snapshot and in the digest because it is the body's own history.
   */
  skills: Skill[];
  /**
   * The **distinct people** who have fallen in with this body's placed orders,
   * each with the minute it last did (S4, `lead.ts`). It is not a title or a
   * rank, and it is not a tally of events: one person following ten times is one
   * follower, because a leader everybody follows is nobody. A follower who has
   * not fallen in for a month stops counting, exactly like a practice. A body a
   * group keeps following is *presumed* when that group convenes next — its own
   * answer stands for the group instead of the majority — which is a shape a
   * decision grows, never a role anybody is given.
   */
  standing?: Standing | null;
  /**
   * What this body has learned from living (S5). The policy itself is one and
   * shared by the world (`BodyWorld.policy`), because the architecture is shared
   * and the *situations* are what differ; what belongs to the individual is its
   * own situation at the last discretionary act, the needs it had then, and the
   * running record of what its acts gave it — which is what makes "learning
   * demonstrated" a claim about a person and never about the world.
   */
  policy: BodyPolicyState | null;
  /** The rules in force on this body right now, with the trial they are paying for. */
  effects: ActiveEffect[];
  /** The body's own running mean of what an outcome gives it, per outcome. */
  baselines: Record<string, Baseline>;

  /**
   * Who this body is speaking with, and until when — a hold, not a verb.
   *
   * It is set outside the tick (see `talk.ts` and `Deliberator.maybeTalk`) and it
   * is *spent* here, at the bottom of `decide`, where a body does what it does
   * when nothing is failing: a body that is thirsty, cold, exhausted or hungry
   * walks away from a conversation without ever noticing it had one. The hold is
   * state: it is in the snapshot, it is in the digest, and a reload puts two
   * people back in the same conversation.
   */
  talk: { with: string; until: number } | null;
  /**
   * The death this body is standing by, or null — see `Mourn`.
   *
   * Opened the minute the grief is recognized (`grieved`), spent in `decide`
   * under every need, released when its minutes are over or when the air has
   * taken the record it was for. A body mourns one death at a time: while it
   * stands by this one, another death among its own is felt (the bond closes and
   * the distress rises) but not walked to.
   */
  mourn: Mourn | null;
  /**
   * Simulated minute at which the first of its people was seen to stand by this
   * body — set on the *dead* record, and the gate that makes one death one line
   * in the chronicle however many come to stand by it.
   */
  mournedAt: number | null;
  /**
   * Simulated minute of the last conversation this body took part in, so the
   * same two people do not spend the day saying the same thing. -1e6 for a body
   * that has never spoken: a number, not a null, so it sorts and serializes.
   */
  talkAt: number;
  action: BodyAction;
  /** True once the body has reached the spot where the action happens. */
  engaged: boolean;
  /** When the current action's effect completes (simulated minute). */
  actionUntil: number;
  /**
   * The heap this body is raising, or null. It is *state*: a body that has put
   * three hours into a windbreak and stops to drink resumes the same heap, and a
   * reload puts it back at the same minutes of work — a heap is not re-decided
   * from nothing or the labour would never finish.
   */
  raising: Raising | null;
  /**
   * The window in which the heap it finished is judged, or null. It is state
   * like the errand: a reload keeps the trial the body is in, so the fuel it
   * spent and the warmth the heap returned are never thrown away by a restart.
   */
  raisingTrial: RaisingTrial | null;
  goalX: number | null;
  goalY: number | null;
  lastDecision: number;
  /** Simulated minute of the last step that actually moved the body. */
  lastMoved: number;
  /**
   * Motion owed to the body but not yet walked, in tiles. A step buys a
   * distance, and a distance shorter than a tile is walked in the next step
   * rather than dropped — see `BODY.STEP_CARRY_MAX_TILES`.
   */
  stepCarry: number;
  /** Where the body returns when it has nothing to do. */
  homeX: number;
  homeY: number;
  /**
   * The place this body holds (`Camp.id`), or null when it holds none. The home
   * above is the place's ground: when the place moves, every holder's home
   * moves with it, which is what makes a band travel as one (S6).
   */
  campId: string | null;
  /**
   * The people this body stands in (`People.id`), or null when it stands in
   * none yet (a freshly built body before the world hands it one). A group that
   * outlives the place it holds (S6): it is inherited from the mother, it goes
   * with the one who carries a child, and it changes only when a parting founds
   * a people the body leaves with — never because the place moved.
   */
  peopleId: string | null;
  /**
   * A place this body was sent to make home and has not reached yet. The body
   * walks there and the place is founded when it arrives (`camp` event); the
   * errand expires after `CAMP.FOUNDING_LIMIT_MINUTES`, so a body that cannot
   * get through does not walk forever.
   */
  founding: { x: number; y: number; since: number } | null;
  /** Quantised facing, 0..7 clockwise from +x (east), for the 8 sprite directions. */
  facing: number;

  /** Cause of death, or null while alive. A body stays as history after it dies. */
  cause: 'dehydration' | 'starvation' | 'hypothermia' | 'hyperthermia' | 'injury' | 'age' | null;
  diedAt: number | null;
  /**
   * What the air has taken back of a dead body, 0..1 — 0 the minute it stopped,
   * 1 when nothing of it is left to draw.
   *
   * It is state and not a repaint: the rate is the air's own (warmth, wetness,
   * frost), so a body in a warm wet valley goes back to the ground in days and
   * one in frozen ground lasts a season. The body is still in the band while
   * there is something of it (the eyes read it, the sheet shows it, a memory can
   * point at it); when it is 1 the record leaves the state and only the
   * chronicle and the memories of the living still know it existed.
   *
   * Absent in a snapshot written before the dead decayed: read as 0, which is a
   * body that has not decayed yet — the honest reading of "it was not recorded".
   */
  decay?: number;
}

/** The part of a body another body or the client can perceive. */
export interface BodyView {
  id: string;
  /** The name others say, or null while nobody has named this body. */
  name: string | null;
  x: number;
  y: number;
  level: number;
  sex: Sex;
  ageYears: number;
  heightM: number;
  massKg: number;
  skin: number;
  hair: number;
  hairStyle: number;
  build: number;
  /** Flesh, lean mass, leg length and stoop: the shape of the person. */
  frame: number;
  muscle: number;
  legRatio: number;
  posture: number;
  facing: number;
  /** What the body is doing now; null for a corpse, which is doing nothing. */
  action: BodyAction | null;
  /**
   * Who this body is speaking with at this minute, or null.
   *
   * A conversation is not a `BodyAction`: the body is standing (`idle`) and
   * turned to the other one, and this field is what lets the map draw the
   * exchange and the sheet say who it is with, without a verb the body layer
   * would then have to know how to perform.
   */
  talkWith: string | null;
  /**
   * Whose death this body is standing by, or null — the person, not the record:
   * a panel or a badge that names it is naming somebody the world has a name
   * for, and the state of the hold itself stays in the simulation.
   */
  mournsFor: string | null;
  /**
   * Whom a `share` errand is for, or null — the person, never the place (S4,
   * session 115). A mind that saw somebody failing named that person, and the
   * body is walking to *them*; the sheet can say who, by the same door a mourned
   * person is named by. Nothing here is read by the engine: the simulation reads
   * `Body.shareOf`, and this is the view of it.
   */
  shareOf: string | null;
  /**
   * Whom the meal in the hands was picked for, or null (S4, session 117): the
   * person a mind named, when the order had to be carried out by gathering
   * first. A view of `Body.handFor`, read by nothing in the engine.
   */
  handFor: string | null;
  alive: boolean;
  cause: Body['cause'];
  /**
   * What the air has taken back of a dead body, 0..1. The map fades and sinks a
   * corpse with it and the sheet says it; a living body is always 0.
   */
  decay: number;
  /**
   * Whether the body is drawn on the ground — lying, or dead. It is `postureOf`
   * asked once, here, and read by everything that draws or picks a body: the
   * sprite, its shadow and its hit box must agree, and none of them should
   * re-derive "is it asleep" from the action. A sleeper still walking to its bed
   * is on its feet, and the drawing used to lay it down because it read the
   * intention instead of the posture (measured in the live world, 2026-11-21).
   */
  onGround: boolean;
  /** 0..1 fractions of capacity, for the sheet and the bars. */
  energy: number;
  reserve: number;
  /**
   * Food in the hands, kcal: a meal kept for a body this one owes and not yet
   * handed over (S4, session 113). It is a store beside the stomach and the
   * reserve, not a fraction of one, so the sheet prints it in kcal.
   */
  handKcal: number;
  /**
   * Food kept beside the body, kcal (S6): the surplus a good day left, which the
   * body eats from before it walks hungry and gives away when somebody beside it
   * is going under. A store beside the stomach and the reserve, not a fraction of
   * one, so the sheet prints it in kcal.
   */
  storeKcal: number;
  /**
   * What the air has taken out of the store so far, kcal (S6). It is the price of
   * keeping, printed so a player can see that a bundle in the heat is a bundle
   * that will not be there, and so a measurement can prove the cost.
   */
  storeSpoiledKcal: number;
  /**
   * What the moving air is taking from this body, kcal per simulated day, as
   * measured over `BODY.WIND_MEASURE_MINUTES` (`Body.windKcal`).
   *
   * It is a reading of the same physiology that charges the body for it, and the
   * sheet prints it because it is the number a heap of earth is raised for: a
   * player who sees "the wind costs her 300 kcal a day" has the whole reason for
   * the heap that appears at her feet, with no rule written anywhere.
   */
  windKcal: number;
  water: number;
  warmth: number;
  fatigue: number;
  health: number;
  injury: number;
  coreC: number;
  /** Minutes this body has lived in this world. */
  livedMinutes: number;
  /** Days of a pregnancy in progress, or null: a state, not a label. */
  pregnancyDays: number | null;
  /** Length of a human gestation, so the client never invents the denominator. */
  gestationDays: number;
  /** Mother's id while this body is young enough to nurse, else null. */
  motherId: string | null;
  /** Whether this body could conceive or father a child at this age and state. */
  fertile: boolean;
  /**
   * What this body had in front of it at its last look, most urgent first. The
   * sheet shows it because perception is the whole of a body's contact with the
   * others: nobody reacts to a person they never saw.
   */
  aware: BodyAwareness[];
  /** How far this body is from what it needs, 0..1, smoothed over hours. */
  distress: number;
  /** How much harm it expects from what it can see, 0..1. */
  fear: number;
  /**
   * What this body has learned from its own life (S5): the pre/post comparison
   * of what its own acts gave it, and the explicit verdict. "Learning not yet
   * demonstrated" is an answer, not an empty field — a body without enough
   * evidence is declared exactly that, never "learned".
   */
  learning: {
    acts: number;
    samples: number;
    first: number;
    recent: number;
    demonstrated: boolean;
    verdict: 'learning demonstrated' | 'learning not yet demonstrated';
  } | null;
  /** The will in force on this body, as the sheet shows it: an order, not a goal. */
  intent: {
    action: BodyAction;
    until: number;
    because: string;
    sharedBy: number;
    /** The need a shared decision was about, if it was one. */
    need: string | null;
    /** How many hands the order has passed through (S4), and from whom. */
    hops: number;
    carriedBy: string | null;
  } | null;
  /**
   * What this body has learned about the people it has met, strongest first.
   * The list is cut for the payload (`BOND_VIEW_MAX`) and `knows` says how many
   * records there are in all, so the sheet can never claim a body knows nobody
   * when it knows twenty.
   */
  bonds: BondView[];
  knows: number;
  /**
   * How many records this body has worked out.
   *
   * The records themselves are **not** on the live view (session 142): a mind
   * holds two hundred and fifty of them in this world, so shipping every mind's
   * list once a second was thousands of records and their JSON for a sheet that
   * is open on one body at most. The count stays here because it is a fact a
   * screen reads every second (the section header, whether there is anything to
   * fetch at all); the list is fetched when the sheet is opened
   * (`bodySheetView`, `GET /api/world/body/:id/sheet`).
   */
  techniqueCount: number;
  /** How many words this body says: the size of the lexicon it carries. */
  wordCount: number;
  /**
   * The places this body remembers going to with its people, most recently
   * taken part in first: a need, a verb, how often it has been agreed and where
   * the group went. The sheet shows them as what they are — *where these people
   * go when this need fails* — never as a custom, a law or an obligation, which
   * the world has not invented yet.
   */
  practices: Practice[];
  /**
   * What this body has learned by repeating an act (S6): the primitive act and
   * the level its practice stands at this minute, after what has been forgotten
   * since the last time it was performed. A body that has never repeated an act
   * has an empty list, which is the honest reading of "nothing practised yet".
   */
  skills: SkillView[];
}

/**
 * One body with everything its own sheet shows: the live view, plus the records
 * it has worked out.
 *
 * This is the view a selection asks for, never the view a running map reads:
 * the records are the heavy half of a mind (a rule's conditions, effects, cost,
 * evidence and transmission per idea), they change at the pace of invention and
 * not of the tick, and only one body is selected at a time.
 */
export interface BodySheetView extends BodyView {
  /**
   * What this body has worked out, with the trials that decided it. A record
   * with no word yet has an empty label: the world has not named it, and the
   * sheet says so instead of inventing a name.
   */
  techniques: TechniqueView[];
}

/** One body as another one perceived it: the geometry of the encounter. */
export interface BodyAwareness {
  id: string;
  /** Tiles. */
  distance: number;
  /** Radians in the world frame, from the perceiver. */
  bearing: number;
  posture: Posture;
  /** Loudness of a cry: 0 for a body that is not crying. */
  cry: number;
  kin: 'child' | 'mother' | null;
  /** True when it was heard and not seen. */
  heard: boolean;
}

export interface BodyEvent {
  /**
   * `camp` is a place being taken: a body that was sent to make a home has
   * arrived, and the world moves the band's place onto the ground it reached.
   */
  kind: 'death' | 'injury' | 'birth' | 'technique' | 'word' | 'mourn' | 'camp' | 'collective' | 'norm' | 'share' | 'structure' | 'press';
  bodyId: string;
  severity: number;
  data: Record<string, unknown>;
}

export interface BodyEnvironment {
  airC: number;
  windSpeed: number;
  /** Rain, snow and standing water on the skin, 0..1. */
  wetness: number;
  daylight: number;
  sunAltitude: number;
  /** Canopy overhead, 0..1: cuts the sun and some of the wind. */
  shade: number;
  /** Windbreak from canopy and relief, 0..1. */
  shelter: number;
  /**
   * The same windbreak from the ground alone, before the heaps: the reference a
   * measurement compares against, so the warmth a heap returns is the heap's.
   */
  wildShelter: number;
  /** What the heap that wins here breaks of the wind, 0..1. */
  builtShelter: number;
  /** The heap that wins here, or null: what the warmth of the lee belongs to. */
  leeId: string | null;
  /** Standing in water. */
  wading: boolean;
  waterDepth: number;
  /**
   * The flame front crossing this place, 0..1. It is the environment and not a
   * state of the body: the same air that is cold, wet or bright is, here and
   * now, also burning.
   */
  fireHeat: number;
}

/** A per-place summary of what a body's senses tell it, cached per tile. */
export interface LocalSense {
  /** Flora productivity of this tile in [0, ~1.4]; food is what grows. */
  food: number;
  /**
   * The share of the ground cover the herds standing here have grazed, 0..1.
   * It is already taken out of `food` — the meadow a herd is on is thinner for
   * the body too, never thin on the screen and full under the feet — and it is
   * kept so the map and the sheet can say why.
   */
  graze: number;
  /**
   * The meal one catchable animal within reach here is worth, kcal: 0 where
   * there is no small game. It is a *potential*, read by the decision to rank a
   * gathering place, never a promise the take has to honour.
   */
  game: number;
  canopy: number;
  /** The best windbreak here, whether a heap, a wood or a hillside, 0..1. */
  shelter: number;
  /**
   * The windbreak the ground itself gives (canopy, relief, a shrub, a boulder),
   * before any heap the band raised. It is kept apart from `shelter` because the
   * warmth a heap returns is the difference between the two, and a measurement
   * that cannot tell the wood from the heap would credit the heap with the wood.
   */
  wild: number;
  /** What the heaps the band raised break of the wind here, 0..1. */
  built: number;
  /** The heap whose lee is the one that wins here, or null when none does. */
  leeId: string | null;
  water: boolean;
  waterDepth: number;
  /** A bank: this tile is dry ground beside water a body can drink from. */
  waterNear: boolean;
  walkable: boolean;
}

/**
 * The runtime side of a band: deterministic tile/weather caches.
 *
 * These maps are *caches of a pure function* — evicting an entry costs a
 * recomputation and can never change the world, which is why the limits here
 * are caches and not caps on the simulated state (see the cap audit).
 */
export class BodyWorld {
  private tiles = new Map<string, Tile>();
  private locals = new Map<string, LocalSense>();
  /** The air, sampled on the sensing grid of `BODY.SENSE_CELL_TILES` per hour. */
  private cells = new Map<string, Weather>();
  /** The way round a wall a body has already worked out, keyed by body. */
  private routes = new Map<string, { goal: string; path: Array<{ x: number; y: number }> }>();
  /** Goals a body could not route, and the minute it may try them again. */
  private routeMiss = new Map<string, number>();
  /** Which water can be walked to, flooded once per block of ground. */
  water: WaterReach;
  /** Bounded answers of `waterWithin` (a pure function of seed, ground, place). */
  private waterWithinCache = new Map<string, boolean>();
  /** Sight lines already walked: a memo of a pure function, never state. */
  readonly losCache = new Map<string, boolean>();
  /**
   * The perturbations of the air the world is under (S10). They are state of the
   * *world*: the server hands them in from the snapshot and a replay hands in the
   * same ones, so the body layer reads the same air as the sky and the header and
   * never a second weather.
   */
  private forcings: readonly ClimateForcing[] = [];
  /**
   * The ground that has moved (S10). Like the perturbations of the air, this is
   * state of the *world*: the server hands it in from the snapshot and a replay
   * hands in the same records, so a body perceives, walks and drinks on the
   * same ground the map draws and the water fills.
   */
  private shifts: readonly GroundShift[] = [];
  /**
   * The fronts the world has burning (S10). They are state of the *world* — the
   * server hands them in from the snapshot and a replay hands in the same ones —
   * so the food a body senses, the canopy it shelters under and the heat that
   * burns it are the same fire the map draws and the chronicle records.
   */
  private fires: readonly Fire[] = [];
  /**
   * The ground the band has eaten (S0/S4). Like the fires, it is state the
   * *world* hands in — the server passes the list the snapshot holds, a replay
   * passes the same one — so the food a body senses is the food that is there.
   */
  private picks = new Map<string, PickMark>();
  /** The canonical list of the marks above: the same objects, for the state. */
  private pickList: PickMark[] = [];
  /**
   * The ground every held place answers for (S6, issue #12), handed in by
   * reference from the state: a take reads whether the tile stands in another
   * place's claim, so a grievance has a cause in the ground itself.
   */
  private claims: readonly Claim[] = [];
  /**
   * The herds the world holds (unit 2 of the real-world programme), as the
   * *change* only: a `FaunaMark` is a herd the band has taken from, exactly as a
   * `PickMark` is ground it has eaten. The population itself is a pure function
   * of the seed, the cell and the minute (`herdAt`), so it is never stored — the
   * world is infinite and a snapshot keeps what the world changed, not the world.
   *
   * Handed in by reference, like the picks: a take inside the tick is written to
   * the list the snapshot saves.
   */
  private herdMarks = new Map<string, FaunaMark>();
  private herdMarkList: FaunaMark[] = [];
  /** The ground each territory cell founds: a cache of `herdLand`, per cell. */
  private herdLandCache = new Map<string, HerdLand>();
  /** What stands around a block of ground, cached for `FAUNA.REFRESH_MINUTES`. */
  private herdBlocks = new Map<string, { tick: number; herds: Herd[] }>();
  /**
   * The masses of matter the band has raised (session 124).
   *
   * Handed in by reference like the picks and the herds: the server passes the
   * list the snapshot holds, a replay passes the same one, and a heap raised
   * inside the tick is written to the list the snapshot will save. The shelter a
   * heap gives is applied in `local()` at read time and never cached with the
   * ground, so a heap that appears changes what the next sense feels.
   */
  private structures: readonly Structure[] = [];
  /** The same heaps by id, so a trial or a warmth booking is one look-up. */
  private structureIds = new Map<string, Structure>();
  /**
   * The requests the hand has written on the ground (session 149), by reference:
   * a body that picks one up writes it where the snapshot will save it.
   */
  private orders: WorkOrder[] = [];
  /** The simulated minute the senses are read at: a scar regrows with it. */
  now = 0;
  /**
   * The policy the band proposes from (S5).
   *
   * It is **one and shared**, as the constitution requires: every body of the
   * world reads these weights and no body has its own. It is state of the
   * *world* — the server hands in the record the snapshot holds, a replay hands
   * in the same one — and `null` is a band that has no policy at all (the body
   * layer without S5), which is what every world built before this existed is
   * until it is given one.
   */
  policy: PolicyRecord | null = null;
  /**
   * Policies that were rolled back to their body's own checkpoint (S5).
   *
   * A queue of witnesses for the server's training journal, drained after every
   * tick: it is never read back by the simulation and never saved, because the
   * restored weights themselves are the state.
   */
  policyRollbacks: PolicyRollback[] = [];

  constructor(readonly seed: number) {
    // The flood walks the ground through the world's own tile cache: the tile
    // it reads is the tile the bodies walk on, cached once and shared.
    this.water = new WaterReach(seed, undefined, (x, y) => this.tile(x, y));
  }

  /** Take the world's policy. Comparison by reference, like the air and the ground. */
  setPolicy(policy: PolicyRecord | null | undefined): void {
    this.policy = policy ?? null;
  }

  /**
   * File one experience in the policy's training pool.
   *
   * The pool is a **training window**, not the world's memory: a mind keeps what
   * it can learn from, and the oldest sample leaves when the window is full.
   * Nothing about the world is lost by it — the chronicle is the record of what
   * happened, and the body's own situation and outcomes are kept whole on the
   * body.
   */
  learn(sample: PolicySample): void {
    const policy = this.policy;
    if (!policy) return;
    // An experience is its own key (`sampleId`): the same key filed again is
    // that one life written again, never a second experience of it. A copy that
    // re-closed the same open act used to flood the window with one key
    // (session 177: measured as a reload that dropped duplicate picks).
    const key = sampleId(sample);
    const at = policy.pool.findIndex((s) => sampleId(s) === key);
    if (at >= 0) {
      policy.pool[at] = sample;
      return;
    }
    policy.pool.push(sample);
    if (policy.pool.length > POLICY.POOL) {
      policy.pool.splice(0, policy.pool.length - POLICY.POOL);
      // Drop the picks of any label whose experiences have left the window:
      // otherwise the live world would keep promises its pool no longer holds,
      // and the digest would change the moment the world was reloaded.
      pruneCuration(policy);
    }
  }

  /**
   * Take the training steps the cadence makes due: the world's shared step,
   * then one personal step per body (S5, per-body checkpoint).
   *
   * The shared step reads lives across the band and writes the shared network;
   * a body's personal step reads only its own experiences and writes only its
   * own delta. The pool is scanned once for every body whose cadence is due,
   * and a rolled-back step is queued for the journal. Outside every body's
   * decision, as before.
   */
  trainIfDue(tick: number, bodies?: readonly Body[]): boolean {
    const policy = this.policy;
    if (!policy) return false;
    const step = trainPolicy(policy, tick);
    if (bodies) {
      const due: Array<{ body: Body; state: BodyPolicyState }> = [];
      for (const body of bodies) {
        if (body.cause || !body.policy) continue;
        if (tick - body.policy.trainedAt < POLICY.PERSONAL_TRAIN_EVERY_MINUTES) continue;
        due.push({ body, state: body.policy });
      }
      if (due.length) {
        const own = new Map<string, PolicySample[]>();
        for (const sample of policy.pool) {
          const list = own.get(sample.bodyId);
          if (list) list.push(sample);
          else own.set(sample.bodyId, [sample]);
        }
        for (const { body, state } of due) {
          const result = trainBodyPolicy(policy, state, body.id, tick, own.get(body.id) ?? []);
          if (result?.rollback) this.policyRollbacks.push(result.rollback);
        }
      }
    }
    return !!step && !step.rejected;
  }

  /**
   * Take the fronts the world has. The ground a fire crosses is no longer the
   * ground the seed gives, so the senses of every tile are dropped: a body that
   * kept the meadow it walked through an hour ago would forage in the ash.
   */
  setFires(fires: readonly Fire[] | undefined): void {
    const next = fires ?? [];
    if (next === this.fires) return;
    this.fires = next;
    this.locals.clear();
  }

  /**
   * What the fire has taken from this place, 0..1, at the minute being stepped.
   * The ground is read at the *tile* a caller means, which is the one resolution
   * every other reading of the ground uses.
   */
  burntHere(x: number, y: number): number {
    return this.fires.length ? burntAt(this.fires, Math.round(x), Math.round(y), this.now) : 0;
  }

  /**
   * Whether the flame front is crossing this place now, 0..1.
   *
   * The tile is the unit, and rounding here is a correctness fix and not a
   * convenience: the physiology reads the heat of the tile the body stands on
   * (`environmentFor` rounds before it asks), so a body two feet past the ring
   * on the plane was *burnt* by its tile while the reflex layer, asked about its
   * exact position, was told there was no fire under it and went on foraging.
   * That body cooked to death standing still in a flame front it could not see.
   * One tile, one answer: what burns a body is what the body is asked to flee.
   */
  heatHere(x: number, y: number): number {
    return this.fires.length ? fireHeatAt(this.fires, Math.round(x), Math.round(y), this.now) : 0;
  }

  /** The nearest running front, so a body that is burning can run the other way. */
  nearestFire(x: number, y: number): Fire | null {
    let best: Fire | null = null;
    let bestD = Infinity;
    for (const f of this.fires) {
      if (f.until != null && this.now >= f.until) continue;
      const d = Math.hypot(f.x - x, f.y - y);
      if (d < bestD) {
        bestD = d;
        best = f;
      }
    }
    return best;
  }

  /**
   * Take the ground the world has moved. Every cache here is a cache of the
   * ground, so a hill that moved invalidates all of them at once: a body that
   * kept the old tiles would walk on a landscape the water no longer agrees
   * with. Comparison by reference, like `setForcings`.
   */
  setShifts(shifts: readonly GroundShift[] | undefined): void {
    const next = shifts ?? [];
    if (next === this.shifts) return;
    this.shifts = next;
    this.tiles.clear();
    this.locals.clear();
    this.cells.clear();
    this.routes.clear();
    this.routeMiss.clear();
    this.losCache.clear();
    this.waterWithinCache.clear();
    // The herds stand on the ground: moved ground means moved animals, so the
    // cells and the blocks that found them are read again.
    this.herdLandCache.clear();
    this.herdBlocks.clear();
    this.water = new WaterReach(this.seed, next, (x, y) => this.tile(x, y));
  }

  /**
   * Take the perturbations of the moment. The air of an hour is cached; an air
   * that has been pushed is no longer the air of the seed, so the cache is
   * dropped when the set changes. The comparison is by reference: the state
   * replaces the array on every change and never mutates it in place.
   */
  setForcings(forcings: readonly ClimateForcing[] | undefined): void {
    const next = forcings ?? [];
    if (next === this.forcings) return;
    this.forcings = next;
    this.cells.clear();
  }

  /** The air at one point and one simulated minute: the one `weatherAt`. */
  airAt(tick: number, x: number, y: number): Weather {
    // The air above the ground this world has, not above the ground it would
    // have had: a body standing in a bowl the hand dug breathes the bowl's air.
    const height = this.shifts.length ? heightWith(this.seed, x, y, this.shifts) : undefined;
    return weatherAt(this.seed, tick, x, y, height, this.forcings);
  }

  /**
   * Take the ground the band has eaten. Comparison by reference, like the air and
   * the fires: the state replaces the list and the body layer indexes it, and the
   * objects in it are the ones the snapshot will write.
   */
  setPicks(picks: readonly PickMark[] | undefined): void {
    const next = (picks ?? []) as PickMark[];
    if (next === this.pickList) return;
    this.pickList = next;
    this.picks.clear();
    for (const m of next) this.picks.set(`${m.x},${m.y}`, m);
  }

  /**
   * The claims of the places the world holds (S6, issue #12). Handed in by
   * reference like the picks: the list the snapshot saves is the list a take
   * reads, so the claim a body stands in is the claim the state records.
   */
  setClaims(claims: readonly Claim[] | undefined): void {
    this.claims = claims ?? [];
  }

  /**
   * The claim of another place covering this tile, or null when none does — and
   * only on shared ground: the tile must also stand in the open claim of the
   * asker's own place. A take beyond the taker's own place's claim is not an
   * overlap of two claims, and is not a press between the two places (session
   * 163: opening a grievance on it measured an overlap of zero tiles and ended
   * it quiet at the first regard, with the two places more than two radii
   * apart).
   */
  claimOfOther(campId: string | null | undefined, x: number, y: number): Claim | null {
    if (!campId || !this.claims.length) return null;
    const own = claimOfCamp(this.claims, campId);
    if (!own || !claimCovers(own, x, y)) return null;
    return claimAtPoint(this.claims, x, y, campId);
  }

  /**
   * What is missing from this tile now, 0..1. The regrowth itself is `lossAt` in
   * `pick.ts`, shared with the map: the ground a body feels and the ground the
   * screen draws thin cannot be two different grounds.
   */
  pickedHere(x: number, y: number): number {
    if (!this.picks.size) return 0;
    const m = this.picks.get(`${x},${y}`);
    return m ? lossAt(m, this.now) : 0;
  }

  /**
   * Take what a gathering act takes from the tile the body stands on.
   *
   * The take is a **share of what is standing there at this minute**, so a patch
   * that has been picked three times is bare and the fourth meal on it is nothing
   * — which is the whole mechanism of a band that roams. Marks that have grown
   * back completely are dropped when the list is compacted: they can change no
   * sense anywhere, so keeping them would be memory of a meal the ground has
   * already forgotten (compaction, never a cap: the state keeps every mark that
   * still means something).
   */
  takeFrom(x: number, y: number, tick: number, campId?: string | null): void {
    const key = `${x},${y}`;
    const known = this.picks.get(key);
    // What the patch has already lost, 0..1: the take is a share of what is
    // standing at this minute, so it is applied to the part still there.
    const gone = known ? lossAt(known, tick) : 0;
    const picked = 1 - (1 - gone) * (1 - FLORA.TAKE_SHARE);
    // Who took last is the one fact that attributes a take on another place's
    // claim (S6, issue #12): a body with a home writes it, and a caller that
    // names none leaves the record as it was.
    const camp = campId ?? known?.camp ?? null;
    if (known) {
      known.picked = picked;
      known.at = tick;
      known.camp = camp;
    } else {
      const mark: PickMark = { x, y, at: tick, picked, camp };
      this.picks.set(key, mark);
      this.pickList.push(mark);
    }
    this.compactPicks(tick);
  }

  /** The marks the state carries, in the order they were made. */
  picksOf(): readonly PickMark[] {
    return this.pickList;
  }

  /**
   * Drop the marks that have grown back completely. It is compaction, not a cap:
   * a mark whose regrowth is complete changes no sense anywhere, and the list is
   * swept at most once an hour so the tick never pays for it twice.
   */
  private lastSweep = -Infinity;

  private compactPicks(tick: number): void {
    if (!this.pickList.length || tick - this.lastSweep < BODY.PICK_SWEEP_MINUTES) return;
    this.lastSweep = tick;
    const minutes = FLORA.REGROWTH_DAYS * WORLD.MINUTES_PER_DAY;
    let write = 0;
    for (const m of this.pickList) {
      if (tick - m.at >= minutes) {
        this.picks.delete(`${m.x},${m.y}`);
        continue;
      }
      this.pickList[write++] = m;
    }
    this.pickList.length = write;
  }

  /**
   * Take the herds the band has taken from. Comparison by reference, like the
   * picks: the state replaces the list and the body layer indexes it.
   */
  setHerds(marks: readonly FaunaMark[] | undefined): void {
    const next = (marks ?? []) as FaunaMark[];
    if (next === this.herdMarkList) return;
    this.herdMarkList = next;
    this.herdMarks = faunaIndex(next);
    // A herd that lost an animal is a different herd: every cached reading of
    // what stands where is dropped, so the next sense is the herd as it is.
    this.herdBlocks.clear();
  }

  /** The herd marks the state carries, in the order they were made. */
  herdsOf(): readonly FaunaMark[] {
    return this.herdMarkList;
  }

  /** Take the masses of matter standing in the world. Reference comparison, like the picks. */
  setStructures(structures: readonly Structure[] | undefined): void {
    this.structures = structures ?? [];
    this.structureIds = new Map(this.structures.map((s) => [s.id, s]));
  }

  /** The heaps the state carries. */
  structuresOf(): readonly Structure[] {
    return this.structures;
  }

  /**
   * The requests the hand has written on the ground (session 149).
   *
   * Handed in by reference, like the picks, the herds and the heaps: a body that
   * takes a request writes `takenBy` into the very list the snapshot saves, and a
   * heap that answers one writes its id there, so the world's answer to a hand is
   * never a second copy of the truth.
   */
  setOrders(orders: WorkOrder[] | undefined): void {
    this.orders = orders ?? [];
  }

  /** The requests the world carries, in the order they were written. */
  ordersOf(): readonly WorkOrder[] {
    return this.orders;
  }

  /**
   * The nearest request this body may answer, with the record of its own that
   * would answer it. `null` when there is no request in reach that this mind
   * knows how to do — the shape of the idea must already be in the body's own
   * hands, which is what makes the hand unable to invent anything.
   */
  offeredWork(body: Body, band: readonly Body[], tick: number): ReturnType<typeof openOrderFor> {
    if (this.orders.length === 0) return null;
    return openOrderFor(this.orders, body.techniques, body, band, tick);
  }

  /** Write the body that picked a request up. */
  takeOrder(orderId: string, bodyId: string, tick: number): void {
    takeOrder(this.orders, orderId, bodyId, tick);
  }

  /** A request nobody can answer here: the ground said no and the ask is over. */
  lapseOrder(orderId: string, tick: number): void {
    lapseOrder(this.orders, orderId, tick);
  }

  /** The heap that answered a request, written where the hand can read it. */
  answerOrder(bodyId: string, structure: Structure): WorkOrder | null {
    return answerOrder(this.orders, bodyId, structure);
  }

  /**
   * Record a heap the band has finished raising.
   *
   * It is written into the very list the snapshot holds (the caller passes the
   * array itself, never a copy), so the state and the senses cannot disagree
   * about whether the heap exists.
   */
  addStructure(structure: Structure): void {
    if (this.structures.includes(structure)) return;
    (this.structures as Structure[]).push(structure);
    this.structureIds.set(structure.id, structure);
  }

  /**
   * What the heaps standing in this world break of the wind here, 0..1.
   *
   * Read through the index (`shelterIndexOf`): a body asks this on every sense
   * of every step, and with the heaps in one list every sense read every heap the
   * world had ever raised — a band that builds got slower each day it lived
   * (measured, session 127). The index files each heap under the cells its lee
   * reaches, so a point asks the handful that can shelter it and the answer is
   * the same as the full walk, tile for tile.
   */
  builtShelterAt(x: number, y: number): number {
    if (!this.structures.length) return 0;
    const lee = leeIn(shelterIndexOf(this.structures), x, y);
    return lee ? lee.shelter : 0;
  }

  /**
   * The heap whose lee is the one that wins at this point, or null.
   *
   * The same index as `builtShelterAt`, keeping the heap: the warmth a point
   * receives belongs to the mass that broke the wind there, so the rule that
   * ordered that mass can be judged on what it returned.
   */
  leeAt(x: number, y: number): { structure: Structure; shelter: number } | null {
    return this.structures.length ? leeIn(shelterIndexOf(this.structures), x, y) : null;
  }

  /** The heap a record id names, or null: an id that outlives a list is read as gone. */
  structureOf(id: string): Structure | null {
    return this.structureIds.get(id) ?? null;
  }

  /**
   * Book the warmth a heap returned to a body standing in its lee, in kcal.
   *
   * It is a measurement on the heap, not a transfer: nothing moves from the
   * body to the heap and nothing is consumed. It is the other side of the trial
   * (`RaisingTrial`), and it is written on the structure for the same reason
   * the ledger is — the heap is the fact, and what it returned is part of it.
   */
  addLeeKcal(structureId: string, kcal: number): number {
    if (!(kcal > 0)) return 0;
    const structure = this.structureOf(structureId);
    if (!structure) return 0;
    structure.savedKcal += kcal;
    return structure.savedKcal;
  }

  /** The ground one cell founds, memoised: a pure function of the seed. */
  private landOf(cx: number, cy: number): HerdLand {
    const key = `${cx},${cy}`;
    let land = this.herdLandCache.get(key);
    if (!land) {
      land = herdLand(this.seed, cx, cy, this.shifts);
      this.herdLandCache.set(key, land);
      if (this.herdLandCache.size > FAUNA.BLOCK_CACHE) {
        const oldest = this.herdLandCache.keys().next().value as string;
        this.herdLandCache.delete(oldest);
      }
    }
    return land;
  }

  /**
   * What herds stand around a point now.
   *
   * One query shared by a body's senses, the map and the danger a body feels:
   * the animals a viewer sees and the animals a body can take are the same
   * animals, or the world would have two faunas. It is a cache of a pure
   * function, keyed by a block of ground and rebuilt when `REFRESH_MINUTES` of
   * simulated time have passed — the same pace at which a herd takes a step.
   */
  herdsHere(x: number, y: number): Herd[] {
    const g = FAUNA.SENSE_GRID_TILES;
    const gx = Math.floor(x / g);
    const gy = Math.floor(y / g);
    const key = `${gx},${gy}`;
    const hit = this.herdBlocks.get(key);
    if (hit && Math.abs(this.now - hit.tick) < FAUNA.REFRESH_MINUTES) return hit.herds;
    const cx = gx * g + g / 2;
    const cy = gy * g + g / 2;
    // The radius a block must answer for is the half-diagonal of the block plus
    // the farthest reach any reader has (a predator is felt at `THREAT_TILES`):
    // a tile in the block's corner is `g/√2` from its centre, and a cache that
    // answered only for `g/2` left the corners blind.
    // `landOf` is handed over as an arrow, never as a bare method: the query
    // calls it without a receiver, and `this.landOf` would arrive unbound (the
    // herd that could not be founded threw inside every sense — CI, session 123).
    const herds = herdsNear(
      this.seed, cx, cy, g * 0.7072 + FAUNA.THREAT_TILES, this.now, this.herdMarks, (a, b) => this.landOf(a, b),
    );
    this.herdBlocks.set(key, { tick: this.now, herds });
    if (this.herdBlocks.size > FAUNA.BLOCK_CACHE) {
      const oldest = this.herdBlocks.keys().next().value as string;
      this.herdBlocks.delete(oldest);
    }
    return herds;
  }

  /** What the herds standing here have grazed of the ground cover, 0..1, now. */
  grazedHere(x: number, y: number): number {
    return grazeLoss(this.herdsHere(x, y), x, y);
  }

  /** The meal one catchable animal within reach here is worth, kcal. */
  gameHere(x: number, y: number): number {
    return gameAt(this.herdsHere(x, y), x, y);
  }

  /** How much of a threat a predator is here, 0..1 (fear, before a bite). */
  threatHere(x: number, y: number): number {
    return threatAt(this.herdsHere(x, y), x, y);
  }

  /** The herd a body with empty hands could take one animal from, if any. */
  catchableHere(x: number, y: number, tiles: number): Herd | null {
    return catchableWithin(this.herdsHere(x, y), x, y, tiles);
  }

  /** The predator close enough to bite a body here, if any. */
  predatorHere(x: number, y: number, tiles: number): Herd | null {
    return predatorWithin(this.herdsHere(x, y), x, y, tiles);
  }

  /** The dangerous grazer whose ground is being worked here, if any. */
  chargerHere(x: number, y: number, tiles: number): Herd | null {
    return chargerWithin(this.herdsHere(x, y), x, y, tiles);
  }

  /**
   * Take small game from a herd.
   *
   * The matter leaves the herd and arrives, to the calorie, in the caller's
   * hands; the mark records what is missing and grows back at the herd's own
   * pace, exactly as a `PickMark` does for the ground. Grown-back marks are
   * swept like picks — compaction, never a cap.
   */
  takeHerd(herd: Herd, tick: number): number {
    const { taken, kcal } = takeOf(herd);
    const key = `${herd.cx},${herd.cy}`;
    const known = this.herdMarks.get(key);
    const gone = known ? takenAt(known, tick) : 0;
    // `taken` is a share of the herd as it stands now, which is what is left
    // after what already left it: the missing share compounds, it does not add.
    const missing = 1 - (1 - gone) * (1 - taken);
    if (known) {
      known.taken = missing;
      known.at = tick;
      known.kcal = kcal;
      this.compactHerds(tick);
    } else {
      const mark: FaunaMark = { cx: herd.cx, cy: herd.cy, at: tick, taken: missing, kcal };
      this.herdMarks.set(key, mark);
      this.herdMarkList.push(mark);
      this.compactHerds(tick);
    }
    // What stands there is smaller now: a reading taken before the take is a
    // reading of a herd that no longer exists.
    this.herdBlocks.clear();
    return kcal;
  }

  private lastHerdSweep = -Infinity;

  private compactHerds(tick: number): void {
    if (!this.herdMarkList.length || tick - this.lastHerdSweep < BODY.PICK_SWEEP_MINUTES) return;
    this.lastHerdSweep = tick;
    const minutes = FAUNA.HERD_REGROWTH_DAYS * WORLD.MINUTES_PER_DAY;
    let write = 0;
    for (const m of this.herdMarkList) {
      if (tick - m.at >= minutes) {
        this.herdMarks.delete(`${m.cx},${m.cy}`);
        continue;
      }
      this.herdMarkList[write++] = m;
    }
    this.herdMarkList.length = write;
  }

  routeFor(bodyId: string): { goal: string; path: Array<{ x: number; y: number }> } | null {
    return this.routes.get(bodyId) ?? null;
  }

  /** A goal that could not be routed is dropped for a while: a flood on every
   *  decision would cost the band more than the goal is worth. */
  routeBlockedUntil(bodyId: string): number {
    return this.routeMiss.get(bodyId) ?? -Infinity;
  }

  markRouteMiss(bodyId: string, tick: number): void {
    this.routeMiss.set(bodyId, tick + BODY.ROUTE_RETRY_MINUTES);
  }

  setRoute(bodyId: string, goal: string, path: Array<{ x: number; y: number }> | null): void {
    if (!path) {
      this.routes.delete(bodyId);
      return;
    }
    this.routes.set(bodyId, { goal, path });
    // Body ids are few compared with tiles; the map is bounded by the band.
    if (this.routes.size > 512) {
      const oldest = this.routes.keys().next().value as string;
      this.routes.delete(oldest);
    }
  }

  /**
   * A bounded breadth-first walk from one tile to another over ground the body
   * could actually cross: same rule as `moveToward` (no water past the wading
   * depth, no rise or drop past a step). It is how a body goes *around* a
   * terrace instead of standing against it for ever. Deterministic, and pure in
   * the world — the route is a cache of a walk, not a state of the world.
   */
  route(fromX: number, fromY: number, goalX: number, goalY: number): Array<{ x: number; y: number }> | null {
    if (fromX === goalX && fromY === goalY) return [];
    const startKey = `${fromX},${fromY}`;
    const prev = new Map<string, string>([[startKey, '']]);
    const queue: string[] = [startKey];
    let head = 0;
    const goalKey = `${goalX},${goalY}`;
    while (head < queue.length && prev.size < BODY.ROUTE_NODES) {
      const key = queue[head++];
      const comma = key.indexOf(',');
      const x = Number(key.slice(0, comma));
      const y = Number(key.slice(comma + 1));
      const here = this.tile(x, y);
      // The same eight directions the walking uses, with the same rule against
      // cutting a corner: a route that a body could not walk is not a route.
      for (const [dx, dy] of [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]] as const) {
        const nx = x + dx;
        const ny = y + dy;
        const nk = `${nx},${ny}`;
        if (prev.has(nk)) continue;
        const next = this.tile(nx, ny);
        // The same step the walking takes and the same one the water flood
        // takes: a diagonal is a step, because the ground is continuous and a
        // person walks the fall line of a slope.
        if (!canStep(here, next)) continue;
        prev.set(nk, key);
        if (nk === goalKey) {
          const path: Array<{ x: number; y: number }> = [];
          let cursor = nk;
          while (cursor && cursor !== startKey) {
            const c = cursor.indexOf(',');
            path.push({ x: Number(cursor.slice(0, c)), y: Number(cursor.slice(c + 1)) });
            cursor = prev.get(cursor) ?? '';
          }
          path.reverse();
          return path;
        }
        queue.push(nk);
      }
    }
    return null;
  }

  /**
   * The walk to the nearest bank a body can actually reach, a tile at a time.
   *
   * The terraced world can put a lake twenty tiles away behind a cliff, so
   * "nearest water" and "water I can walk to" are different questions; the
   * answer here is the flood of `WaterReach`, computed once per block of ground
   * and shared by every body in it, never a search per body and per thirst.
   */
  waterPath(fromX: number, fromY: number): Array<{ x: number; y: number }> | null {
    const path = this.water.path(fromX, fromY);
    if (path) return path;
    // Standing at the bank already: a body drinks where it is.
    return this.local(Math.round(fromX), Math.round(fromY)).waterNear ? [{ x: Math.round(fromX), y: Math.round(fromY) }] : null;
  }

  /**
   * Can a body drink within `steps` walking steps of a point? The bounded
   * question a place asks about its ground (`waterInReach`), answered without
   * flooding the shared disc the walkers read: same eight directions, same
   * `canStep`, same drink rule (`waterreach.ts`).
   */
  waterWithin(fromX: number, fromY: number, steps: number): boolean {
    const x = Math.round(fromX);
    const y = Math.round(fromY);
    const key = `${x},${y},${steps}`;
    const hit = this.waterWithinCache.get(key);
    if (hit !== undefined) return hit;
    const ok = waterWithin(this.seed, this.shifts, x, y, steps, (tx, ty) => this.tile(tx, ty));
    this.waterWithinCache.set(key, ok);
    if (this.waterWithinCache.size > BODY.WATER_WITHIN_CACHE) {
      const oldest = this.waterWithinCache.keys().next().value as string;
      this.waterWithinCache.delete(oldest);
    }
    return ok;
  }

  /**
   * The next tile a thirsty body should step on to get to water, from where it
   * stands. The walk is read off the flood, one tile at a time, and not from a
   * path remembered at the last decision: a body that has drifted off its path
   * must still be able to reach the bank it can see.
   */
  nextWaterStep(fromX: number, fromY: number): { x: number; y: number } | null {
    return this.water.stepTowards(fromX, fromY);
  }

  /** Which water that walk ends at, or null when none can be walked to. */
  waterKindHere(fromX: number, fromY: number): WaterKind | null {
    return this.water.waterKind(Math.round(fromX), Math.round(fromY));
  }

  /**
   * Water runs downhill. A body that can neither walk to a bank nor see one
   * follows the fall of the ground: every landscape on this planet drains into
   * a river, a lake or the sea, so descending is walking toward water. It is
   * what a thirsty animal does, and it needs no search at all.
   */
  downhill(fromX: number, fromY: number, steps = 10): { x: number; y: number } | null {
    let x = Math.round(fromX);
    let y = Math.round(fromY);
    const start = { x, y };
    let height = this.tile(x, y).height;
    for (let i = 0; i < steps; i++) {
      let best: { x: number; y: number; h: number } | null = null;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx;
        const ny = y + dy;
        const tile = this.tile(nx, ny);
        if (tile.water && tile.water.depth > BODY.WADE_DEPTH_M) continue;
        if (tile.height >= height - 0.05) continue;
        if (!best || tile.height < best.h) best = { x: nx, y: ny, h: tile.height };
      }
      if (!best) break;
      x = best.x;
      y = best.y;
      height = best.h;
    }
    return x === start.x && y === start.y ? null : { x, y };
  }

  /**
   * Where to walk when no bank can be reached from here but water is in sight.
   * A thirsty mammal heads for the water it can see and looks again from there:
   * the walk out of a place the flood cannot leave is a walk, not a search.
   */
  towardWater(fromX: number, fromY: number): { x: number; y: number; kind: WaterKind } | null {
    const x0 = Math.round(fromX);
    const y0 = Math.round(fromY);
    for (let r = 4; r <= BODY.SCAN_RADII[BODY.SCAN_RADII.length - 1]; r += 4) {
      for (let a = 0; a < BODY.SCAN_BEARINGS; a++) {
        const ang = (a / BODY.SCAN_BEARINGS) * Math.PI * 2;
        const x = Math.round(x0 + Math.cos(ang) * r);
        const y = Math.round(y0 + Math.sin(ang) * r);
        const tile = this.tile(x, y);
        if (!tile.water) continue;
        return { x: Math.round(x0 + Math.cos(ang) * 8), y: Math.round(y0 + Math.sin(ang) * 8), kind: tile.water.kind as WaterKind };
      }
    }
    return null;
  }

  tile(x: number, y: number): Tile {
    const key = `${x},${y}`;
    const hit = this.tiles.get(key);
    if (hit) return hit;
    const tile = tileAt(this.seed, x, y, this.shifts);
    this.tiles.set(key, tile);
    if (this.tiles.size > BODY.TILE_CACHE) {
      const oldest = this.tiles.keys().next().value as string;
      this.tiles.delete(oldest);
    }
    return tile;
  }

  /** One sample of the air at a cell centre, at the start of an hour. */
  private cell(hour: number, cx: number, cy: number): Weather {
    const key = `${hour},${cx},${cy}`;
    const hit = this.cells.get(key);
    if (hit) return hit;
    const x = cx * BODY.SENSE_CELL_TILES;
    const y = cy * BODY.SENSE_CELL_TILES;
    // Sampled at the ground of the cell itself, so the sample is a pure
    // function of seed, hour, cell and the perturbations in force — and never of
    // who is asking.
    const w = weatherAt(this.seed, hour * 60, x, y, undefined, this.forcings);
    this.cells.set(key, w);
    if (this.cells.size > BODY.WEATHER_CACHE) {
      const oldest = this.cells.keys().next().value as string;
      this.cells.delete(oldest);
    }
    return w;
  }

  /**
   * The air as a body senses it: the physical weather field on the sensing grid
   * (8 tiles) and the hour, interpolated in space and in time so that the air a
   * body feels is continuous. It is the same `weatherAt` that feeds the sky, the
   * header and the shadows, only read at a coarser resolution — never a second
   * weather model.
   */
  sensed(tick: number, x: number, y: number): Weather {
    const hours = tick / 60;
    const h0 = Math.floor(hours);
    const tf = hours - h0;
    const gx = x / BODY.SENSE_CELL_TILES;
    const gy = y / BODY.SENSE_CELL_TILES;
    const cx = Math.floor(gx);
    const cy = Math.floor(gy);
    const fx = gx - cx;
    const fy = gy - cy;
    const a = this.cell(h0, cx, cy);
    const b = this.cell(h0, cx + 1, cy);
    const c = this.cell(h0, cx, cy + 1);
    const d = this.cell(h0, cx + 1, cy + 1);
    const a2 = tf > 0 ? this.cell(h0 + 1, cx, cy) : a;
    const b2 = tf > 0 ? this.cell(h0 + 1, cx + 1, cy) : b;
    const c2 = tf > 0 ? this.cell(h0 + 1, cx, cy + 1) : c;
    const d2 = tf > 0 ? this.cell(h0 + 1, cx + 1, cy + 1) : d;
    const w00 = (1 - fx) * (1 - fy);
    const w10 = fx * (1 - fy);
    const w01 = (1 - fx) * fy;
    const w11 = fx * fy;
    const at = (pick: (w: Weather) => number): number =>
      ((pick(a) * w00 + pick(b) * w10 + pick(c) * w01 + pick(d) * w11) * (1 - tf))
      + ((pick(a2) * w00 + pick(b2) * w10 + pick(c2) * w01 + pick(d2) * w11) * tf);
    // The kind of precipitation is a label, not a quantity: it comes from the
    // cell that carries the most of what is falling, so rain never becomes snow
    // because of a weighted average.
    let heaviest = a;
    let most = a.precipitation;
    for (const corner of [b, c, d]) {
      if (corner.precipitation > most) {
        most = corner.precipitation;
        heaviest = corner;
      }
    }
    return {
      temperature: at((w) => w.temperature),
      humidity: at((w) => w.humidity),
      pressure: at((w) => w.pressure),
      cloud: at((w) => w.cloud),
      precipitation: at((w) => w.precipitation),
      precipKind: heaviest.precipKind,
      windSpeed: at((w) => w.windSpeed),
      windDir: heaviest.windDir,
      fog: at((w) => w.fog),
      visibility: at((w) => w.visibility),
      wetness: at((w) => w.wetness),
      instability: at((w) => w.instability),
      dewPoint: at((w) => w.dewPoint),
    };
  }

  local(x: number, y: number): LocalSense {
    const key = `${x},${y}`;
    let sense = this.locals.get(key);
    if (!sense) {
      sense = localSense(this, x, y);
      this.locals.set(key, sense);
      if (this.locals.size > BODY.LOCAL_CACHE) {
        const oldest = this.locals.keys().next().value as string;
        this.locals.delete(oldest);
      }
    }
    // What the band has eaten is applied over the ground the seed gives, never
    // cached with it: the same tile grows back while a body stands there, so the
    // pure sense stays the pure sense and the meal is read at the minute it is
    // read. A tile nobody has eaten costs nothing.
    const picked = this.picks.size ? this.pickedHere(x, y) : 0;
    // What the herds have grazed is applied for the same reason and read from
    // the same present: a herd is where it stands now, never a history.
    const grazed = this.grazedHere(x, y);
    const game = this.gameHere(x, y);
    // The lee of a heap the band raised is read at the same present, for the same
    // reason: a windbreak nobody has finished raising yet shelters nobody, and
    // the ground the seed gives is `localSense`'s own business.
    const lee = this.leeAt(x, y);
    const built = lee ? lee.shelter : 0;
    if (picked <= 0 && grazed <= 0 && game <= 0 && built <= 0) return sense;
    return {
      ...sense,
      food: sense.food * (1 - picked) * (1 - grazed),
      graze: grazed,
      game,
      // The best lee wins, whether it is a heap, a wood or a hillside: the body
      // does not care what breaks the wind, only that it is broken. The heap is
      // credited only when it is the one that wins: a wood that already breaks
      // more of the wind than the heap is the wood's lee, not the heap's.
      shelter: Math.max(sense.shelter, built),
      built,
      leeId: built > sense.shelter ? (lee?.structure.id ?? null) : null,
    };
  }

  /**
   * A place's reading of one tile of its ground: what grows there now, whether
   * a body can walk it, whether it is water, and the share already picked out.
   *
   * The same food and the same ground `local()` reports, taken from the tile
   * alone — without the canopy, the windbreak and the game a walking body
   * senses around itself. `heldGround()` samples a candidate ground at
   * seventeen points and reads none of what it does not ask; asking `local()`
   * for each point cost thirteen tile reads for canopy nobody read, and under
   * the ten-minute day a camp failing on a spent ground re-reads its whole
   * search field every `CAMP.RECONSIDER_MINUTES` — that scan was the whole
   * cost of a long run (session 174). One tile, one formula (`standingFood`),
   * the same answer.
   */
  groundHere(x: number, y: number): { food: number; picked: number; walkable: boolean; water: boolean } {
    const t = this.tile(x, y);
    const picked = this.pickedHere(x, y);
    const grazed = this.grazedHere(x, y);
    const depth = t.water ? t.water.depth : 0;
    return {
      food: standingFood(t, this.burntHere(x, y)) * (1 - picked) * (1 - grazed),
      picked,
      walkable: depth < BODY.WADE_DEPTH_M,
      water: !!t.water,
    };
  }
}

/**
 * What the ground itself gives to eat on a tile, before any picking or grazing:
 * the one formula a walking body's sense (`localSense`) and a place's reading of
 * its ground (`BodyWorld.groundHere`) both take their meal from.
 */
function standingFood(t: Tile, burnt: number): number {
  return groundFood(t.biome, t.moisture, !!t.water) * (1 - burnt);
}

/**
 * What grows here, how much canopy is overhead and where the wind is broken.
 * Flora productivity comes from the biome's own flora, through the one
 * `groundFood` the fire reads too — so the ground a band eats from and the
 * ground a fire crosses are the same biosphere, and a burnt meadow is barren
 * for both.
 */
function localSense(world: BodyWorld, x: number, y: number): LocalSense {
  const t = world.tile(x, y);
  let canopy = 0;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      if (i === 0 && j === 0) continue;
      const n = world.tile(x + i, y + j);
      if (n.tree) canopy += n.tree.scale;
      if (n.shrub) canopy += 0.18;
    }
  }
  canopy = clamp(canopy / 5, 0, 1);
  // A windbreak is canopy plus the relief upwind of this tile: a body under a
  // lee slope is sheltered from the same wind the field carries.
  const upwind = 6;
  const windward = Math.max(
    world.tile(x - upwind, y).height,
    world.tile(x + upwind, y).height,
    world.tile(x, y - upwind).height,
    world.tile(x, y + upwind).height,
  );
  const relief = clamp((windward - t.height) / 24, 0, 0.5);
  const depth = t.water ? t.water.depth : 0;
  let waterNear = false;
  if (!t.water) {
    for (let j = -1; j <= 1 && !waterNear; j++) {
      for (let i = -1; i <= 1; i++) {
        if (i === 0 && j === 0) continue;
        const n = world.tile(x + i, y + j);
        if (n.water && n.water.depth < BODY.DRINK_DEPTH_M) {
          waterNear = true;
          break;
        }
      }
    }
  }
  // What the fire has taken from this ground: food and canopy both, because a
  // burnt wood is neither a larder nor a windbreak. One scar, one sense.
  const burnt = world.burntHere(x, y);
  const green = 1 - burnt;
  const wild = clamp(canopy * 0.75 + relief + (t.shrub ? 0.1 : 0) + (t.rock ? 0.12 : 0), 0, 1);
  return {
    food: standingFood(t, burnt),
    // The herds are read at the minute they are read, never cached with the
    // ground (see `local`): the pure sense carries none of them.
    graze: 0,
    game: 0,
    canopy: canopy * green,
    shelter: wild,
    wild,
    // The ground alone shelters nobody with a heap: that is added by `local`
    // from the heaps standing in the world at the minute it is read.
    built: 0,
    leeId: null,
    water: !!t.water,
    waterDepth: depth,
    waterNear,
    walkable: depth < BODY.WADE_DEPTH_M,
  };
}

/** The air and ground a body is exposed to at this moment. */
export function environmentFor(world: BodyWorld, body: Body, tick: number): BodyEnvironment {
  const x = Math.round(body.x);
  const y = Math.round(body.y);
  const tile = world.tile(x, y);
  const w = world.sensed(tick, x, y);
  const local = world.local(x, y);
  const sun = sunEphemeris(localMinutesAt(tick, body.x), latitudeAt(body.y));
  const wading = !!tile.water && tile.water.depth <= BODY.WADE_DEPTH_M;
  const rain = w.precipKind === 'rain' || w.precipKind === 'storm';
  const falling = rain
    ? clamp(w.precipitation / 3, 0, 1)
    : w.precipKind === 'hail' ? 0.8 : w.precipKind === 'snow' ? 0.45 : 0;
  return {
    airC: w.temperature,
    windSpeed: w.windSpeed,
    // Standing in water wets the skin in proportion to how deep the body is:
    // drinking at the edge with wet ankles is not the same as wading a river.
    // A canopy keeps most of the rain off a body standing under it: the same
    // tree that shades the sun breaks the shower.
    wetness: clamp(wading
      ? Math.min(1, 0.15 + (tile.water?.depth ?? 0) / BODY.WADE_DEPTH_M)
      : falling * 0.9 * (1 - BODY.CANOPY_RAIN_CUT * local.canopy), 0, 1),
    daylight: daylightFactor(sun.altitude),
    sunAltitude: sun.altitude,
    shade: local.canopy,
    shelter: local.shelter,
    wildShelter: local.wild,
    builtShelter: local.built,
    leeId: local.leeId,
    wading,
    waterDepth: tile.water ? tile.water.depth : 0,
    // The front is read where the body stands, at the minute being stepped: a
    // body that walked into a fire this step is burnt this step.
    fireHeat: world.heatHere(x, y),
  };
}

/** Metabolic rate of the body's current activity, in watts. */
function metabolicW(body: Body): number {
  const bmrW = (BODY.BMR_KCAL_PER_KG_DAY * body.massKg * 4184) / 86400;
  // Travelling toward the place where an action happens is walking, whatever
  // the action will be: a body does not sleep its way to a windbreak.
  const travelling = !body.engaged && (body.action === 'drink' || body.action === 'forage' || body.action === 'sleep' || body.action === 'shelter' || body.action === 'repay' || body.action === 'build');
  const kind = travelling ? 'wander' : body.action;
  // Lifting earth is labour of the same order as digging for a meal: it is the
  // body's work rate (`ACTIVITY.work`), not a category of its own, because the
  // only thing that makes it cost what it costs is that it is work.
  const factor = kind === 'sleep' ? BODY.ACTIVITY.sleep
    : kind === 'wander' ? BODY.ACTIVITY.walk
      : kind === 'forage' || kind === 'drink' || kind === 'build' ? BODY.ACTIVITY.work
        : BODY.ACTIVITY.idle;
  return bmrW * factor;
}

export function glycogenCapacityForMass(massKg: number): number {
  return BODY.GLYCOGEN_KCAL_PER_KG * massKg;
}

export function fatCapacityForMass(massKg: number): number {
  return BODY.FAT_KCAL_PER_KG * massKg;
}

export function waterCapacityForMass(massKg: number): number {
  return BODY.WATER_CAPACITY_L_PER_KG * massKg;
}

export function glycogenCapacity(body: Body): number {
  return glycogenCapacityForMass(body.massKg);
}

export function fatCapacity(body: Body): number {
  return fatCapacityForMass(body.massKg);
}

export function waterCapacity(body: Body): number {
  return waterCapacityForMass(body.massKg);
}

/** Fraction of the glycogen store that is left. */
export function energyFraction(body: Body): number {
  return clamp(body.energyKcal / glycogenCapacity(body), 0, 1);
}

export function reserveFraction(body: Body): number {
  return clamp(body.fatKcal / fatCapacity(body), 0, 1);
}

/**
 * The glycogen fraction below which a body stops what it is doing to eat.
 *
 * A body with a full reserve eats when its store is under `FORAGE_PLAN_BELOW`;
 * a body whose fat has been spent eats while there is still room in it,
 * because hunger is the body's account of a deficit and not only of the last
 * meal. The loop has a resting point (`APPETITE_RESERVE_FULL`), so appetite is
 * a homeostat and never a ratchet.
 */
export function appetiteBelow(body: Body): number {
  const thin = clamp(1 - reserveFraction(body) / BODY.APPETITE_RESERVE_FULL, 0, 1);
  return BODY.FORAGE_PLAN_BELOW + (BODY.APPETITE_MAX_BELOW - BODY.FORAGE_PLAN_BELOW) * thin;
}

/**
 * How heavy the body *looks*, 0..1, read from its fat reserve.
 *
 * There is no "body type" in the state and there must not be: a body is as fat
 * as its reserve says. A body that eats well fills out, a body that starves goes
 * gaunt before it dies, and the same person looks different in a good year and a
 * bad one. The drawing reads this number; nothing in the world sets it.
 */
export function frameFraction(body: Body): number {
  const { gaunt, heavy } = BODY.FRAME_RESERVE;
  return clamp(0.05 + ((reserveFraction(body) - gaunt) / (heavy - gaunt)) * 0.95, 0.05, 1);
}

/**
 * How much lean mass the body shows, 0..1, read from the work it has done.
 *
 * Muscle is not a trait and not a decision: it is the record of a load carried
 * over days (see `noteEffort` and `advanceEffort`). A body that stops working loses
 * it again, which is the whole reason it is state. Starvation eats it too: a
 * body with no reserve cannot hold lean mass, so the same labourer looks hard
 * and thin in a famine and full in a good year.
 */
export function muscleFraction(body: Body): number {
  const fed = clamp(reserveFraction(body) / BODY.FRAME_RESERVE.lean, 0.2, 1);
  return clamp(0.22 + body.activity * 0.62 * fed + (body.build - 1) * 0.12, 0.05, 1);
}

/**
 * The load the body has been under, as a fraction of a hard day's walking.
 *
 * A body does not walk at a constant speed, so an average of the *instantaneous*
 * pace is meaningless: twenty minutes of walking and twenty hours of sitting
 * would average to the twenty minutes. What a body actually carries is the
 * distance of a day, so the state keeps the day's walk and settles it once per
 * simulated day, on `BODY.MUSCLE_TAU_DAYS`. A body that works hard for weeks
 * becomes a body that looks like it works; a single busy afternoon does not.
 */
export function noteEffort(body: Body, tick: number, tiles: number): void {
  rollEffortDays(body, dayOf(tick));
  body.walked += Math.abs(tiles);
}

/**
 * Close every day the body has lived since its walk was last settled. Called
 * once per step for every living body, so a day spent sitting still is a day of
 * rest and not a day nobody counted.
 */
export function advanceEffort(body: Body, tick: number): void {
  rollEffortDays(body, dayOf(tick));
}

function dayOf(tick: number): number {
  return Math.floor(tick / WORLD.MINUTES_PER_DAY);
}

function rollEffortDays(body: Body, day: number): void {
  if (!Number.isFinite(body.walkDay)) body.walkDay = day;
  if (!Number.isFinite(body.walked)) body.walked = 0;
  if (day <= body.walkDay) return;
  // The days that passed without a single step are rest days, and they settle on
  // the same constant: a body that stops working loses the load on its own time.
  const alpha = 1 - Math.exp(-(day - body.walkDay) / BODY.MUSCLE_TAU_DAYS);
  const perDay = body.walked / (day - body.walkDay);
  body.activity = clamp(
    body.activity + (perDay / BODY.LOAD_REF_TILES_PER_DAY - body.activity) * alpha,
    0,
    1,
  );
  body.walked = 0;
  body.walkDay = day;
}

export function waterFraction(body: Body): number {
  return clamp(body.waterL / waterCapacity(body), 0, 1);
}

/** Core temperature as a readable 0..1 warmth, with 37 °C at the top of comfort. */
export function warmthFraction(body: Body): number {
  return clamp((body.coreC - BODY.CORE_DEATH_LOW_C) / (BODY.TARGET_CORE_C - BODY.CORE_DEATH_LOW_C), 0, 1);
}

/**
 * What another body's eyes would read of this one: a figure of a certain
 * stature, standing or lying, hurt or whole, carrying or not, and — if it is an
 * infant in distress — a cry. Nothing here is a label: every field is a
 * quantity of the body, and the one relation (`kin`) is a fact of the world
 * recorded at a birth.
 */
export function signalOf(body: Body, tick: number): BodySignal {
  return {
    id: body.id,
    x: body.x,
    y: body.y,
    level: body.level,
    heightM: body.heightM,
    sex: body.sex,
    ageYears: ageYearsAt(body, tick),
    posture: postureOf(body),
    injury: body.injury,
    // A belly at the end of a pregnancy is visible under a garment; at the start
    // it is not, which is the difference between a body and a diagram.
    pregnancy: body.pregnant != null
      && (tick - body.pregnant.conceivedAt) / WORLD.MINUTES_PER_DAY >= BODY.PREGNANCY_VISIBLE_DAYS,
    cry: cryOf(body, tick),
    kin: null,
  };
}

/**
 * What a body is doing, as far as the eye can tell. A body on the ground is
 * distinguishable from one standing, and a dead body is not asleep.
 *
 * The order of the two tests is the whole point. Sleep is a *decision*, and a
 * body that has decided to sleep still has to walk to its bed: read in the other
 * order, every step of that walk was a body lying down and sliding over the
 * grass, and the sprite, the shadow and the hit box all drew it. The live world
 * of 2026-11-21 spent 3 953 steps with a "lying" body in motion, 2 339 of them
 * before it had arrived anywhere. A body is on its feet until it stops, whatever
 * it has decided to do when it gets there.
 */
export function postureOf(body: Body): Posture {
  if (body.cause) return 'dead';
  if (body.goalX != null && body.goalY != null && !body.engaged) return 'walking';
  if (body.action === 'sleep') return 'lying';
  return 'standing';
}


/**
 * How loud a body's cry is, 0..1.
 *
 * Only a body too young to say what is wrong cries, and the loudness is the
 * size of what is wrong with it: hunger, thirst, cold, pain. This is the one
 * signal that crosses a ridge, because it is sound — and it is what lets a
 * mother find a child she cannot see, without a single rule about mothers.
 */
export function cryOf(body: Body, tick: number): number {
  if (body.cause) return 0;
  if (ageDaysAt(body, tick) > BODY.CRY_UNTIL_DAYS) return 0;
  const hunger = clamp((1 - energyFraction(body)) / BODY.CRY_HUNGER_SPAN, 0, 1);
  const thirst = clamp((1 - waterFraction(body)) / BODY.CRY_THIRST_SPAN, 0, 1);
  const cold = clamp((BODY.TARGET_CORE_C - 0.8 - body.coreC) / 1.2, 0, 1);
  const pain = clamp(body.injury / BODY.CRY_PAIN_SPAN, 0, 1);
  return clamp(Math.max(hunger, thirst, cold, pain), 0, 1);
}

/**
 * One physiology step. Everything is a rate in real units integrated over the
 * simulated minutes that passed: the function is a pure function of the body,
 * the environment and the time step, so a replay integrates identically.
 */
export function metabolize(
  body: Body,
  env: BodyEnvironment,
  dtMinutes: number,
): { huddleW: number; leeKcal: number } {
  if (body.cause) return { huddleW: 0, leeKcal: 0 };
  const dtSeconds = dtMinutes * 60;
  // A flame front crossing the body: radiant heat, burns and fear. It is one
  // term of the same physiology step as the cold and the rain, not a second
  // model of damage: the burns go into `injury`, which the health loop that
  // already exists then drains, and the heat into the core the cold loop reads.
  if (env.fireHeat > 0) {
    body.coreC += FIRE.HEAT_C_PER_MIN * env.fireHeat * dtMinutes;
    body.injury = clamp(body.injury + FIRE.INJURY_PER_MIN * env.fireHeat * dtMinutes, 0, 1);
    body.fear = clamp(body.fear + FIRE.FEAR_PER_MIN * env.fireHeat * dtMinutes, 0, 1);
  }
  // A pregnancy is work the body does while it rests: it costs energy every day
  // on top of the mother's own rate, which is why a woman carrying a child eats
  // for two and why a lean season decides whether the band grows.
  const production = metabolicW(body) + (body.pregnant ? (BODY.PREGNANCY_KCAL_PER_DAY * 4184) / 86400 : 0);
  const cold = BODY.TARGET_CORE_C - body.coreC;
  // Heat is exchanged through the skin, and skin goes with the square of the
  // third power of mass: a small body loses less heat in absolute terms — but
  // it also has less mass to hold what it has, and both sides of that balance
  // are area-scaled here. Scaling only one of them is what froze the children
  // of the band while the adults were merely cold.
  const area = Math.pow(body.massKg / BODY.REFERENCE_MASS_KG, 2 / 3);
  // A carried infant loses heat through the share of its skin the carrier does
  // not cover, and it is out of the wind and out of the sun: without this a
  // newborn left to the night air cooled and died inside a day, which is what
  // the world did before the arms were modelled.
  const exposed = body.carriedBy ? BODY.CARRIED_EXPOSURE : 1;
  // Shivering: the body burns fuel to make heat, up to a documented maximum.
  const shivering = cold > 0.15 ? Math.min(BODY.SHIVER_MAX_W, 60 + cold * 190) * area : 0;
  // Sweating: the only way to lose heat above the set point, and it costs water.
  const sweat = body.coreC > BODY.SWEAT_ABOVE_C
    ? Math.min(BODY.SWEAT_MAX_W * area, (body.coreC - BODY.SWEAT_ABOVE_C) * 260 * area)
    : 0;
  // A windbreak removes wind, not heat: the body feels the air of its own lee.
  const windEff = body.carriedBy ? 0 : Math.max(0, env.windSpeed) * (1 - BODY.SHELTER_WIND_CUT * env.shelter);
  const wet = body.carriedBy ? 1 : 1 + BODY.WET_COUPLING * env.wetness;
  // Vasoconstriction cools the shell of the body in the cold, which is the
  // body's own defence: the same air costs it far less than a skin held at core.
  const coldStress = clamp((BODY.TARGET_CORE_C - body.coreC) / BODY.VASOCONSTRICTION_RANGE_C, 0, 1);
  const skin = body.coreC - BODY.SKIN_DELTA_C - BODY.VASOCONSTRICTION_C * coldStress;
  // The skin that touches another body is not losing heat to the air: a body in
  // a huddle is covered by the bodies of its own, and that cover is what the
  // band has instead of clothes or fire (see `BODY.HUDDLE_COVER`).
  const covered = area * exposed * (1 - BODY.HUDDLE_COVER * body.crowding);
  // **One formula, three readers.** The heat the skin loses to the air is a
  // function of the wind that reaches it, so it is written once — `dryAt` — and
  // read three times: as it is (what this body spends now), with the ground's own
  // shelter but no heap (the warmth a heap's trial books as its own, `leeW`), and
  // with no wind at all (the air at rest, which is the reference the wind's cost
  // is measured against). A second copy of this formula is how a measure and the
  // thing it measures drift apart.
  const dryAt = (windEffHere: number): number => {
    const w = 1 + BODY.WIND_COUPLING * Math.pow(windEffHere, 1.15);
    return BODY.DRY_LOSS_W_PER_K * covered * (skin - env.airC) * w * wet;
  };
  const dry = dryAt(windEff);
  // What the heap's lee spared this body, in watts: the dry heat loss it would
  // have suffered in the same air with the ground's own shelter and no heap.
  //
  // It is a counterfactual read off the same formula, never a second formula:
  // `windEffNoLee` is the wind with the heap taken out of `shelter`, so the
  // difference is exactly the heap's contribution and a wood or a hillside that
  // already broke more of the wind than the heap credits the heap with nothing.
  // The warmth belongs to the mass that broke the wind, so the caller books it
  // on `env.leeId` (`BodyWorld.addLeeKcal`), which is the trial of the rule that
  // ordered it (`STRUCTURE.LEE_TRIAL_DAYS`).
  const wild = env.wildShelter ?? env.shelter;
  const leeW = (() => {
    if (!env.leeId || body.carriedBy) return 0;
    return Math.max(0, dryAt(Math.max(0, env.windSpeed) * (1 - BODY.SHELTER_WIND_CUT * wild)) - dry);
  })();
  // **What the moving air costs this body**, in watts: the heat its skin loses to
  // the air it stands in, minus what the same air at rest would take from it.
  //
  // This is the cold a naked band actually has, and it is not the same thing as
  // its core falling: a body defends its core (it vasoconstricts, it shivers) and
  // pays for the wind in fuel long before its temperature crosses a threshold.
  // Measured on two seeds over 40 simulated days (session 146): on seed 1234 the
  // band is *cold-failing* in **1.05 %** of its body-minutes while the wind takes
  // a mean **279 kcal/day** from it — the fuel of a day of labour a heap costs
  // over its trial window — and on seed 7, a warm world, the same wind still takes
  // **97 kcal/day** while the condition that waited for a cold core never fired in
  // 1 000 days. So the burden is a measured quantity with a unit of its own, not a
  // rescaled core temperature, and it is what a lee is proposed from
  // (`ontology.ts`).
  const windTakenW = Math.max(0, dry - dryAt(0));
  // A body does not remember one gust: the burden is smoothed over
  // `WIND_MEASURE_MINUTES`, so a windy hour is a tendency and a windy day is a
  // reason. The weight is rational, not exponential, so the same inputs give the
  // same bits on every engine (`dt/(τ+dt)` is the first-order form of the same
  // decay, and a replay integrates it identically).
  if (Number.isFinite(body.windKcal)) {
    const takenKcalDay = (windTakenW * 86400) / 4184;
    body.windKcal += (takenKcalDay - body.windKcal) * (dtMinutes / (BODY.WIND_MEASURE_MINUTES + dtMinutes));
  } else {
    body.windKcal = 0;
  }
  const solar = BODY.SOLAR_GAIN_W * area * exposed
    * env.daylight
    * (1 - BODY.CANOPY_SOLAR_CUT * env.shade)
    * Math.max(0, Math.sin((env.sunAltitude * Math.PI) / 180));
  // Huddling is not a stove, it is an exchange of heat with the skin of the
  // neighbours over the very skin that loses heat to the air: it is therefore
  // area-scaled — a newborn pressed into a crowd gains a newborn's surface of
  // heat, not an adult's — and it flows only while the body's own skin is colder
  // than theirs, so a body already warm gains nothing from a neighbour. Without
  // both halves a small body in a crowded, warm band cooked itself within a day.
  const huddleSkin = BODY.TARGET_CORE_C - BODY.SKIN_DELTA_C;
  const huddle = Math.min(
    BODY.HUDDLE_MAX * area,
    BODY.HUDDLE_W * area * body.crowding * clamp((huddleSkin - skin) / BODY.HUDDLE_DRIVE_K, 0, 1),
  );
  const net = production + shivering + solar + huddle - dry - BODY.RESPIRATION_W * area - sweat;
  body.coreC += (net * dtSeconds) / (BODY.HEAT_CAPACITY_J_PER_KG_K * body.massKg);

  // Fuel: glycogen first, then the fat reserve. Shivering and sweating are part
  // of the metabolic cost; a cold body really does eat more.
  const burn = ((production + shivering + sweat * 0.15) * dtSeconds) / 4184;
  if (body.energyKcal >= burn) {
    body.energyKcal -= burn;
  } else {
    body.fatKcal -= burn - body.energyKcal;
    body.energyKcal = 0;
  }
  if (body.fatKcal < 0) body.fatKcal = 0;

  // Water: insensible loss plus sweat, higher in heat and on the move.
  const exertion = body.action === 'forage' || body.action === 'wander' || body.action === 'repay' || body.action === 'build' ? 1.35 : 1;
  const baseLoss = (BODY.WATER_LOSS_L_PER_KG_DAY * body.massKg * dtMinutes) / 1440;
  body.waterL -= baseLoss * exertion + (sweat * dtSeconds) / BODY.SWEAT_J_PER_L;
  if (body.waterL < 0) body.waterL = 0;

  // Sleep pressure: a night without sleep is a debt, not a mood.
  if (body.action === 'sleep') {
    body.fatigue = clamp(body.fatigue - dtMinutes / (BODY.SLEEP_HOURS * 60), 0, 1);
  } else {
    body.fatigue = clamp(body.fatigue + dtMinutes / (BODY.AWAKE_HOURS * 60), 0, 1);
  }

  // Health: only failures move it. Recovery is slow and only when nothing is wrong.
  //
  // Each failure is booked with its own name, and the body dies of the one that
  // is actually killing it: a body whose health drains away under a slow chill
  // is not dying of a bruise, and a chronicle that says so is lying about the
  // world (it reported hypothermia as an injury until the attributions were
  // summed separately).
  let decline = 0;
  let worst = 0;
  let deathCause: NonNullable<Body['cause']> = 'injury';
  const fails = (amount: number, kind: NonNullable<Body['cause']>) => {
    if (amount <= 0) return;
    decline += amount;
    if (amount > worst) {
      worst = amount;
      deathCause = kind;
    }
  };
  const water = waterFraction(body);
  if (body.coreC < BODY.HYPOTHERMIA_C) fails(BODY.HYPOTHERMIA_DECLINE_PER_H * (BODY.HYPOTHERMIA_C - body.coreC), 'hypothermia');
  if (body.coreC > BODY.HYPERTHERMIA_C) fails(BODY.HYPERTHERMIA_DECLINE_PER_H * (body.coreC - BODY.HYPERTHERMIA_C), 'hyperthermia');
  if (water < BODY.DEHYDRATION_BELOW) {
    fails((BODY.DEHYDRATION_DECLINE_PER_H * (BODY.DEHYDRATION_BELOW - water)) / BODY.DEHYDRATION_BELOW, 'dehydration');
  }
  if (body.fatKcal <= 0 && body.energyKcal <= 0) fails(BODY.STARVATION_DECLINE_PER_H, 'starvation');
  // A bruise is not a death sentence: only damage past a documented threshold
  // drains health. Below it the body carries the bruise and gets on with living.
  if (body.injury > BODY.INJURY_FAILS_ABOVE) fails(body.injury * 0.004, 'injury');
  if (decline > 0) {
    body.health = clamp(body.health - (decline * dtMinutes) / 60, 0, 1);
  } else if (body.health < 1) {
    body.health = clamp(body.health + (BODY.RECOVERY_PER_H * dtMinutes) / 60, 0, 1);
  }
  // The bruise heals on its own, faster in a body that is otherwise well: gating
  // this on health > 0.6 locked a band below that line into a slow death, because
  // a body could not heal its injury and so could not recover the health that the
  // injury was draining (the band died of accumulated stumbles on broken ground).
  if (body.injury > 0) {
    body.injury = clamp(body.injury - (dtMinutes / 6000) * (0.35 + 0.65 * body.health), 0, 1);
  }

  // Clamp the physical range so an extreme environment cannot produce a NaN.
  body.coreC = clamp(body.coreC, 20, 45);
  if (body.coreC <= BODY.CORE_DEATH_LOW_C) body.cause = 'hypothermia';
  else if (body.coreC >= BODY.CORE_DEATH_HIGH_C) body.cause = 'hyperthermia';
  else if (body.health <= 0) body.cause = deathCause;
  // The heat the huddle actually delivered, in watts, and the warmth the heap's
  // lee spared this body over the step, in kcal. Both are returned and not
  // recomputed: whoever asks whose skin it came from must not have a second copy
  // of the formula (see `relation.ts`), and the trial must be booked on the same
  // heat the body really kept.
  return body.cause
    ? { huddleW: 0, leeKcal: 0 }
    : { huddleW: huddle, leeKcal: (leeW * dtSeconds) / 4184 };
}

/** Where the sun is, and whether it is night, for the reflexes. */
function daylightAt(body: Body, tick: number): number {
  const sun = sunEphemeris(localMinutesAt(tick, body.x), latitudeAt(body.y));
  return daylightFactor(sun.altitude);
}

/** The moon over the body's own place, at its own local time. */
function moonlightAt(body: Body, tick: number): number {
  const moon = moonEphemeris(localMinutesAt(tick, body.x), latitudeAt(body.y));
  return moonlightFactor(moon.altitude, moonIllumination(tick));
}

/**
 * How far the eyes reach at this instant, 0..1 of the way from a dark night to
 * full day.
 *
 * The sun sets the floor of the day and the moon is read by the same
 * `moonlightFactor` the sky and the interface use: a full moon over the head
 * brings the eyes to twenty tiles, a new moon leaves the `SIGHT_NIGHT_TILES`
 * they had before there was a moon at all. This is the one place the darkness is
 * turned into a distance — nothing else in the world computes it.
 */
export function lightAt(body: Body, tick: number, daylight = daylightAt(body, tick)): number {
  const sun = clamp(daylight / BODY.SIGHT_DUSK_DAYLIGHT, 0, 1);
  const moon = moonlightAt(body, tick) * BODY.SIGHT_MOON_GAIN;
  return Math.max(sun, moon);
}

export function sightTilesOf(body: Body, tick: number, daylight = daylightAt(body, tick)): number {
  return BODY.SIGHT_NIGHT_TILES + (BODY.SIGHT_TILES - BODY.SIGHT_NIGHT_TILES) * lightAt(body, tick, daylight);
}

/**
 * A deterministic per-place answer for the reflex scan. Nothing here reads the
 * body's mood: a body looking for water is looking for water.
 */
function scan(
  world: BodyWorld,
  body: Body,
  test: (sense: LocalSense) => boolean,
  tick: number,
  originX = body.x,
  originY = body.y,
): { x: number; y: number; sense: LocalSense } | null {
  // What a practised hand makes of the same ground (S6): the plant half of the
  // meal is multiplied by the practiced factor, so a gatherer who has built the
  // skill ranks a meadow higher against game than a novice does — the decision
  // layer uses what the body has learned about its own act.
  const practiced = skillFactor(skillLevel(body.skills, 'forage', tick));
  for (const radius of BODY.SCAN_RADII) {
    let best: { x: number; y: number; sense: LocalSense; rank: number } | null = null;
    for (let i = 0; i < BODY.SCAN_BEARINGS; i++) {
      const angle = body.bearing + (i / BODY.SCAN_BEARINGS) * Math.PI * 2 + radius * 0.37;
      const x = Math.round(originX + Math.cos(angle) * radius);
      const y = Math.round(originY + Math.sin(angle) * radius);
      const sense = world.local(x, y);
      if (!test(sense)) continue;
      // Prefer the nearest, then the richest ground; the tie-break is the
      // body's own bearing, so two bodies choose differently. The two foods are
      // weighed in one currency — the meal an act is expected to put in the
      // mouth: plants by `FORAGE_KCAL_PER_PRODUCTIVITY`, game by the animal's
      // meal times the chance an act takes it. A separate bonus for game, in a
      // unit of its own, let a hare outrank a meadow five to one and the band
      // hunted itself thin (session 123; see `BODY.SCAN_KCAL_PER_TILE`).
      const meal = sense.food * BODY.FORAGE_KCAL_PER_PRODUCTIVITY * practiced + sense.game * FAUNA.CATCH_CHANCE;
      const rank = radius - meal / BODY.SCAN_KCAL_PER_TILE;
      if (!best || rank < best.rank) best = { x, y, sense, rank };
    }
    if (best) return { x: best.x, y: best.y, sense: best.sense };
  }
  return null;
}

/**
 * Whether ground can be worked for food here: plants worth picking **or** small
 * game worth taking.
 *
 * One predicate for the reflex scan, the will's order, the group's choice and
 * the walk's arrival (`atWorkHere`): a herd makes a patch a larder even where the
 * sward is thin, and four copies of that rule would be four different worlds.
 * Each food has its own floor — `BODY.EDIBLE_FOOD` of standing productivity,
 * `FAUNA.WORTH_HUNT_KCAL` of meat on the ground — because they are not the same
 * quantity: a picked patch beside a hare is not a place to stop for grass.
 */
export function workable(here: { walkable: boolean; food: number; game: number }): boolean {
  return here.walkable && (here.food > BODY.EDIBLE_FOOD || here.game >= FAUNA.WORTH_HUNT_KCAL);
}

/* -------------------------------------------------------------------------- */
/* Raising matter (session 124)                                                */
/* -------------------------------------------------------------------------- */

/**
 * The rings a body looks over for ground to raise a heap on, in tiles from where
 * it stands. Near first: a windbreak three steps away is worth more than a better
 * one across the meadow, and the search stops at the first ground that will hold.
 */
const RAISE_RINGS = [0, 1, 2, 3] as const;

/** The ground, as `planStructure` reads it: the one `world.tile`. */
function groundOf(world: BodyWorld): { tile(x: number, y: number): Tile } {
  return { tile: (x, y) => world.tile(x, y) };
}

/**
 * Whether the body must put the labour down and answer a need first.
 *
 * An errand of hours is not a seizure: the body that lifts earth for eight hours
 * is the same body that must drink, eat, get out of the wind and sleep, and those
 * four needs are checked here with the very thresholds the reflex layers use —
 * `THIRST_BELOW` for water, `HUNGER_BELOW` for fuel, `COLD_SEEK_BELOW_C` for the
 * core, `SLEEP_ABOVE` for the debt. Nothing is decided about the heap: the errand
 * is kept, with the minutes already paid in it, and the body returns to it when
 * nothing is failing.
 *
 * Measured (session 127, seed 1234, 1 000 days, the harness asking the world its
 * own questions): a band of 18 that worked out how to raise a windbreak piled 333
 * heaps and lost 11 of the 21 people who ever lived, three of them with the
 * glycogen store at zero — because the work of a heap never stopped for hunger or
 * for the cold reflex at 36.2 °C. The same run with nothing raised lost one.
 */
function labourFails(body: Body): boolean {
  return waterFraction(body) < BODY.THIRST_BELOW
    || energyFraction(body) < BODY.HUNGER_BELOW
    || body.coreC < BODY.COLD_SEEK_BELOW_C
    || body.fatigue > BODY.SLEEP_ABOVE;
}

/**
 * Where this body could raise this heap, or why it could not.
 *
 * The candidates are deterministic (its own tile, then rings around its bearing),
 * so two bodies standing in the same place do not all choose one spot, and a
 * replay chooses the same spot. Nothing here is a preference: it is the first
 * ground the world will accept, and the refusal of the last candidate is the
 * sentence the world said.
 *
 * **The heap goes where the body is cold.** The rule that asks for a windbreak
 * fires on the ground the body is standing on (`ground.shelter < SHELTER_MIN`,
 * the air moving), so raising it at its feet is the answer to the question it
 * asked — and it is what was measured to keep a band alive (session 143: moved
 * to the camp instead, seed 1234 raised one heap in 170 days and the whole band
 * of 18 died of hypothermia, against 12 alive at day 400 with the heaps standing
 * where the band was cold).
 *
 * What carpeted the spawn with grey ellipses was not the place but the *shape*:
 * a heap asked for over two or three tiles came out a five- to fifteen-centimetre
 * pancake metres wide, and because `shelterOf` weighs the lee by the heap's
 * height it broke almost none of the wind — so the rule kept firing every windy
 * morning and the band kept piling flat discs a stride apart. The shape is fixed
 * at its cause (`structureHeightM`: the heap stands on its own base), and the
 * repetition goes with it: a heap that really breaks the wind raises `shelter`
 * over the ground it stands on, which is the same `ground.shelter` the rule reads,
 * so the rule stops firing there on its own. Measured on the shipped world before
 * the fix: 122 heaps for 17 bodies, 119 of them under 30 cm (session 143).
 *
 * A guard that refused to raise inside the lee of a heap already standing was
 * written, measured and **rejected**: it is redundant with the fix above (the
 * rule no longer fires there) and it stopped the band raising the heaps it needed
 * (4 alive at day 180 against 12 at day 400 with no guard).
 */
function chooseRaising(
  world: BodyWorld,
  body: Body,
  technique: Technique,
  tick: number,
  site: { x: number; y: number } | null,
): { structure: Structure | null; refusal: BuildRefusal | null } {
  const ground = groundOf(world);
  if (site) return planStructure(ground, world.structuresOf(), technique, body.id, site.x, site.y, tick);
  let refusal: BuildRefusal = 'no-matter';
  for (const radius of RAISE_RINGS) {
    for (let i = 0; i < 8; i++) {
      const angle = body.bearing + radius * 0.37 + (i / 8) * Math.PI * 2;
      const x = Math.round(body.x + Math.cos(angle) * radius);
      const y = Math.round(body.y + Math.sin(angle) * radius);
      const plan = planStructure(ground, world.structuresOf(), technique, body.id, x, y, tick);
      if (plan.structure) return plan;
      refusal = plan.refusal;
    }
  }
  return { structure: null, refusal };
}

/**
 * Turn a raising into an errand: where the heap goes and how many hours it costs.
 *
 * The refusal is recorded as a realisation of the rule (`noteRaising`): an idea
 * that asks for a heap the ground cannot supply is measured against the world
 * and loses, which is how such an idea comes to be rejected. Nothing is decided
 * here about *whether* to build — that was the firing.
 */
function startRaising(
  world: BodyWorld,
  body: Body,
  tick: number,
  technique: Technique,
  site: { x: number; y: number } | null = null,
): boolean {
  const matterKg = matterKgOf(technique);
  if (matterKg <= 0) return false;
  const plan = chooseRaising(world, body, technique, tick, site);
  if (!plan.structure) {
    noteRaising(body, technique.rule.id, false, tick);
    return false;
  }
  body.raising = {
    ruleId: technique.rule.id,
    x: plan.structure.x,
    y: plan.structure.y,
    worked: 0,
    minutes: workMinutesFor(matterKg),
  };
  return true;
}

/**
 * The heap is finished: the matter is recorded in the world, or it is not.
 *
 * The plan is kept from the start of the errand, but the ground is read again at
 * the end: somebody may have raised a heap on the same ground in the hours this
 * body spent carrying earth, and two heaps cannot stand in one place. A failure
 * here is a real realisation too — the labour was spent and the heap does not
 * stand — and it is the rule that is measured, never the body.
 */
function completeBuild(world: BodyWorld, body: Body, tick: number): BodyEvent[] {
  const errand = body.raising;
  body.raising = null;
  body.action = 'idle';
  body.engaged = false;
  body.goalX = null;
  body.goalY = null;
  body.actionUntil = tick;
  if (!errand) return [];
  const technique = body.techniques.find((t) => t.rule.id === errand.ruleId && matterKgOf(t) > 0);
  if (!technique) return [];
  const plan = chooseRaising(world, body, technique, tick, { x: errand.x, y: errand.y });
  if (!plan.structure) {
    noteRaising(body, errand.ruleId, false, tick);
    return [];
  }
  const structure = plan.structure;
  world.addStructure(structure);
  // A request this body picked up is answered by the heap it just stood: the
  // hand reads on the record that its ask came to something, and the world says
  // so once, in the pass that closes its requests.
  world.answerOrder(body.id, structure);
  const events: BodyEvent[] = [];
  // A heap that was still on trial when the hands started this one is settled
  // first: one trial is one verdict, and a body does not carry two heaps' worth
  // of evidence at once (session 128).
  const prior = settleRaisingTrial(world, body, tick, false);
  if (prior) events.push(prior);
  // The fuel the hours cost, above resting: the other side of the trial. The
  // warmth the heap returns will be read at `until` from the heap itself.
  const trial: RaisingTrial = {
    ruleId: errand.ruleId,
    structureId: structure.id,
    since: tick,
    until: tick + STRUCTURE.LEE_TRIAL_MINUTES,
    costKcal: labourKcalOf(body.massKg, errand.minutes),
    savedAtStart: structure.savedKcal,
  };
  body.raisingTrial = trial;
  events.push({
    kind: 'structure',
    bodyId: body.id,
    // A heap is not an event of the same order as a birth or a death: it is a
    // fact of the ground, and the chronicle records it once, quietly.
    severity: 0.25,
    data: {
      structureId: structure.id,
      kindId: structure.kindId,
      ruleId: structure.ruleId,
      conceptId: structure.kindId,
      x: structure.x,
      y: structure.y,
      spanTiles: structure.spanTiles,
      heightM: Math.round(structure.heightM * 100) / 100,
      matterKg: structure.matterKg,
      minutes: Math.round(errand.minutes),
      costKcal: Math.round(trial.costKcal),
      trialUntil: Math.round(trial.until),
    },
  });
  return events;
}

/**
 * Close the heap trial a body is in, if it is due (or unconditionally, when a
 * new heap displaces it), and turn the two energies into the ontology's verdict.
 *
 * The warmth the heap returned is the difference between what the heap has
 * booked (`Structure.savedKcal`) and what it had already booked when the window
 * opened; the cost is the fuel its hours took. A heap that has not returned its
 * own cost in warmth is *not* a rule the world keeps: `noteRaising` records the
 * realisation and the ontology decides, exactly as it does for a refuse.
 *
 * A trial never outlives its builder and is never settled twice: the record is
 * cleared here, and a body that dies first leaves the heap standing with no
 * verdict, which is the truth — nobody measured it.
 */
function settleRaisingTrial(world: BodyWorld, body: Body, tick: number, dueOnly: boolean): BodyEvent | null {
  const trial = body.raisingTrial;
  if (!trial) return null;
  if (dueOnly && tick < trial.until) return null;
  body.raisingTrial = null;
  const structure = world.structureOf(trial.structureId);
  // A heap that is gone took no warmth with it (nothing removes one yet, but a
  // record that outlives its heap must not divide a NaN into a verdict).
  const saved = structure ? Math.max(0, structure.savedKcal - trial.savedAtStart) : 0;
  // The warmth is read as a **rate**: what the heap booked per day it stood,
  // against its labour spread over the life a heap is assumed to have. A heap is
  // a capital good and a three-day window does not repay a day of labour
  // (`leePaysForItsHours`, session 148); a displaced trial is never divided by
  // less than `STRUCTURE.MIN_WINDOW_DAYS`, which only lowers the rate it reads.
  const elapsedDays = Math.max(
    STRUCTURE.MIN_WINDOW_DAYS,
    (tick - trial.since) / WORLD.MINUTES_PER_DAY,
  );
  const worth = leePaysForItsHours(saved, trial.costKcal, elapsedDays);
  const settled = noteRaising(body, trial.ruleId, worth, tick);
  return {
    kind: 'structure',
    bodyId: body.id,
    // The verdict of a trial is quieter than the raising it judges, and as
    // frequent: one line per heap whose window closed.
    severity: 0.16,
    data: {
      state: worth ? 'worth-the-hours' : 'not-worth-the-hours',
      structureId: trial.structureId,
      ruleId: trial.ruleId,
      // Where the heap stands, so the chronicle can take a reader to it — the
      // same ground the raising was recorded on.
      ...(structure ? { x: structure.x, y: structure.y } : {}),
      savedKcal: Math.round(saved),
      costKcal: Math.round(trial.costKcal),
      windowDays: Math.round(elapsedDays * 10) / 10,
      lifeDays: STRUCTURE.LIFE_DAYS,
      adoption: settled?.state,
      changed: settled?.changed ?? false,
    },
  };
}

/**
 * The facts of one body at one instant, in the closed vocabulary of the open
 * ontology: what a rule's condition may read, and nothing else. It is built from
 * the same senses and the same physiology the reflexes use, so a record can
 * never know something the body does not.
 *
 * (The server also reads this to propose a hypothesis from a body's measured
 * history, which is why it is exported rather than private to the decision.)
 */
export function factsOfBody(world: BodyWorld, body: Body, tick: number): FactSheet {
  const air = world.sensed(tick, body.x, body.y);
  const here = world.local(Math.round(body.x), Math.round(body.y));
  return factsOf({
    water: waterFraction(body),
    energy: energyFraction(body),
    warmth: warmthFraction(body),
    coreC: body.coreC,
    fatigue: body.fatigue,
    injury: body.injury,
    health: body.health,
    distress: body.distress,
    fear: body.fear,
  }, air, here, daylightAt(body, tick), body.aware.length);
}

/**
 * The reflex layer: choose the next action from need, sense and body only.
 * Priority is survival first (water, warmth, fuel, rest), and is the same for
 * every body; what differs between individuals is what they sense, how far
 * they search, how cautious they are and how much reserve they keep before
 * acting — all continuous, all from their own state.
 */
/** The five numbers an act of this body is measured on when its window closes. */
function needsNow(body: Body): NeedsAt {
  return {
    energy: energyFraction(body),
    water: waterFraction(body),
    warmth: warmthFraction(body),
    fatigue: body.fatigue,
    injury: body.injury,
  };
}

/**
 * Close the act this body took last and file what it gave (S5).
 *
 * The experience is *this body's*: its situation, its act, the change in its own
 * stores, and the minute it happened. It goes to the shared training pool with
 * the body's id as its provenance, and the body's own statistics carry the
 * gain so that "learning demonstrated" can be asked of a person.
 */
function settleAct(world: BodyWorld, body: Body, tick: number, alive: boolean): void {
  const state = body.policy;
  if (!state) return;
  const sample = settlePolicy(state, needsNow(body), tick, alive);
  if (!sample) return;
  sample.bodyId = body.id;
  noteGain(state, sample.gain);
  world.learn(sample);
}

/**
 * What a body does with its time when nothing it needs is failing (S5): the one
 * tier of the decision the reflexes leave to the mind.
 *
 * The verb is proposed by the shared policy from *this body's* situation, and it
 * is only taken if the ground can actually support it: `forage` needs something
 * growing within reach, `shelter` needs a windbreak, and a verb that cannot be
 * taken at all falls back to the most probable one that can. Nothing is invented
 * here — the vocabulary is the body's own four quiet actions.
 *
 * Returns true when it ordered an action; false when the body has no policy or
 * nothing the policy proposed can be done where it stands, in which case the
 * caller's own fallback speaks.
 */
function chooseQuietly(world: BodyWorld, body: Body, tick: number, seen: ReturnType<typeof perceive>, needs: NeedsAt): boolean {
  const policy = world.policy;
  const state = body.policy;
  if (!policy || !state) return false;
  const here = world.local(Math.round(body.x), Math.round(body.y));
  const env = environmentFor(world, body, tick);
  const daylight = daylightAt(body, tick);
  const known = seen.all.filter((other) => other.posture !== 'dead');
  let trust = 0;
  let fear = 0;
  let company = 0;
  for (const other of known) {
    trust = Math.max(trust, warmthPreference(body, other.id));
    fear = Math.max(fear, fearOf(body, other.id));
    if (other.distance < BODY.HUDDLE_RADIUS_TILES) company++;
  }
  const leash = BODY.HOME_RADIUS_TILES * (0.45 + 0.35 * (1 - body.caution) + 0.3 * body.endurance);
  const drift = Math.hypot(body.x - body.homeX, body.y - body.homeY);
  const situation: PolicySituation = {
    water: needs.water,
    energy: needs.energy,
    reserve: reserveFraction(body),
    warmth: needs.warmth,
    fatigue: body.fatigue,
    injury: body.injury,
    health: body.health,
    daylight,
    night: daylight < BODY.NIGHT_DAYLIGHT ? 1 : 0,
    rain: env.wetness > 0.15 ? 1 : 0,
    airC: clamp((env.airC + 20) / 55, 0, 1),
    wind: clamp(env.windSpeed / 20, 0, 1),
    wetness: env.wetness,
    shade: env.shade,
    shelter: env.shelter,
    foodHere: clamp(here.food, 0, 1),
    waterHere: here.waterNear ? 1 : 0,
    drift: clamp(drift / Math.max(1, leash), 0, 1),
    known: clamp(known.length / 6, 0, 1),
    trust: clamp(trust, 0, 1),
    fear: clamp(fear, 0, 1),
    distress: clamp(body.distress, 0, 1),
    caution: clamp(body.caution, 0, 1),
    endurance: clamp(body.endurance, 0, 1),
    company: clamp(company / BODY.HUDDLE_SHARERS, 0, 1),
    techniques: clamp(body.techniques.length / 8, 0, 1),
    female: body.sex === 'female' ? 1 : 0,
    crowding: clamp(body.crowding, 0, 1),
  };
  const features = situationVector(situation);
  // The draw that makes a mind explore comes from the body's own identity and
  // the minute, never from a clock: the same world at the same minute proposes
  // the same thing.
  const u = hash2(hashId(body.id) ^ Math.imul(state.acts + 1, 0x9e3779b1), Math.round(tick), 3);
  const choice = chooseDiscretionary(policy, features, u, state.delta);
  // What the ground allows, in the order of the distribution: the proposed verb
  // first, then the others by how probable the mind held them.
  const order = choice.probs
    .map((p, i) => ({ p, i }))
    .sort((a, b) => b.p - a.p || a.i - b.i)
    .map((entry) => entry.i);
  if (order[0] !== choice.index) {
    order.splice(order.indexOf(choice.index), 1);
    order.unshift(choice.index);
  }
  for (const index of order) {
    const verb = POLICY_ACTION_ORDER[index];
    const taken = takeQuietVerb(world, body, tick, verb, here);
    if (!taken) continue;
    recordSituation(state, features, index, needs, tick);
    body.action = taken.action;
    body.goalX = taken.goalX;
    body.goalY = taken.goalY;
    body.actionUntil = tick + taken.minutes;
    if (verb === 'idle') {
      const watch = seen.nearest;
      if (watch) body.facing = facingToward(watch.bearing);
    }
    return true;
  }
  return false;
}

/**
 * The policy's verbs in the order the network was built for. It is a mapping
 * from an index to a primitive action of this file, not a table of behaviours:
 * each one is executed by the same branch of `stepBodies` it always was.
 */
const POLICY_ACTION_ORDER: readonly BodyAction[] = ['idle', 'wander', 'forage', 'shelter'];

/**
 * Do one of the quiet verbs where the body stands, or say it cannot be done.
 *
 * The three that need ground — a place to gather, a place out of the wind, a
 * place to walk to — are searched with the same `scan` and the same step the
 * reflexes use, so a proposal the policy makes is exactly as possible as a
 * reflex would be. `null` means "here, not now", and the caller tries the next
 * verb the mind held probable.
 */
function takeQuietVerb(
  world: BodyWorld,
  body: Body,
  tick: number,
  verb: BodyAction,
  here: { walkable: boolean; food: number; game: number; shelter: number; water: boolean },
): { action: BodyAction; goalX: number | null; goalY: number | null; minutes: number } | null {
  switch (verb) {
    case 'idle':
      return { action: 'idle', goalX: null, goalY: null, minutes: BODY.WANDER_MINUTES };
    case 'forage': {
      const spot = workable(here)
        ? { x: Math.round(body.x), y: Math.round(body.y) }
        : scan(world, body, workable, tick);
      if (!spot) return null;
      return { action: 'forage', goalX: spot.x, goalY: spot.y, minutes: BODY.DECISION_MINUTES };
    }
    case 'shelter': {
      const spot = here.shelter > BODY.SHELTER_MIN && !here.water
        ? { x: Math.round(body.x), y: Math.round(body.y) }
        : scan(world, body, (s) => s.shelter > BODY.SHELTER_MIN && !s.water, tick, body.homeX, body.homeY);
      if (!spot) return null;
      return { action: 'shelter', goalX: spot.x, goalY: spot.y, minutes: BODY.SHELTER_MINUTES };
    }
    case 'wander': {
      const roll = hash2(world.seed ^ 0x51ee1, Math.round(body.x * 3), Math.round(tick / BODY.DECISION_MINUTES));
      const leash = BODY.HOME_RADIUS_TILES * (0.45 + 0.35 * (1 - body.caution) + 0.3 * body.endurance);
      const angle = body.bearing + roll * Math.PI * 2;
      const r = 3 + roll * 6;
      return {
        action: 'wander',
        goalX: clamp(body.homeX + Math.cos(angle) * r, body.homeX - leash, body.homeX + leash),
        goalY: clamp(body.homeY + Math.sin(angle) * r, body.homeY - leash, body.homeY + leash),
        minutes: BODY.WANDER_MINUTES,
      };
    }
    default:
      return null;
  }
}

export function decide(world: BodyWorld, body: Body, tick: number, band: Body[] = [], grid?: BodyGrid<Body>): void {
  if (body.cause) return;
  // A reflex copy (`PROBE_ID_SUFFIX`) is a question about what this body would
  // do, never a life: it closes no act, files no experience and takes no
  // request. Everything the copy works out stays on the copy.
  const probe = isProbeId(body.id);
  body.lastDecision = tick;
  body.engaged = false;
  // A share errand's object belongs to the decision that opened it: any other
  // decision ends it here, and `pursueIntent` sets it again when the will's
  // order is still in force. A stale name must never feed the wrong mouth.
  body.shareOf = null;
  /**
   * First of all, look. Perception is not a detail of the decision: what a body
   * perceives *is* its world, and everything below is decided from what it saw
   * a moment ago. The grid is built once per step by `stepBodies` and shared by
   * the whole band, so that looking does not cost a comparison with a city.
   */
  const water = waterFraction(body);
  const energy = energyFraction(body);
  const daylight = daylightAt(body, tick);
  const night = daylight < BODY.NIGHT_DAYLIGHT;
  /**
   * An errand to a place comes before every reflex but thirst and hunger. It
   * outlives the intention that began it — an intention lasts `BODY.INTENT_MINUTES`
   * and a walk to another ground can take a day — so it is kept on the body, and
   * the body walks it by day until it arrives or the errand expires. At night it
   * stops and sleeps, and resumes at dawn: a band moves the way people move.
   *
   * Thirst and hunger come first (session 176). The gate read `energy` alone, so
   * a founder walked on with its water at zero and died of it — measured on seed
   * 7, 200 days, gateway off: the first two dead were walkers found at the bank
   * with `W=0.00` still set to `settle`. The founding stays armed while the body
   * drinks or eats, so the walk resumes from where it stopped.
   */
  if (body.founding && !night && energy > CAMP.HUNGRY_RESERVE && water >= BODY.THIRST_BELOW) {
    body.action = 'settle';
    body.goalX = body.founding.x;
    body.goalY = body.founding.y;
    body.engaged = false;
    body.actionUntil = tick + BODY.DECISION_MINUTES;
    return;
  }
  /**
   * The act this body took last is closed here, before it takes the next one,
   * with what it gave its own stores (S5). This is the only place an experience
   * is born: a body learns from what happened to it between two decisions, and
   * from nothing else.
   */
  const needs = needsNow(body);
  // A probe still carries the member's open act in its copy: closing it there
  // would file the same life again under a name nobody lives by (`learn` would
  // take it for a second experience), and the member closes its own once.
  if (!probe) settleAct(world, body, tick, true);
  // The eyes reach further by day than by night, and further under a full moon
  // than under a new one: the ears do not care about either.
  const sightTiles = sightTilesOf(body, tick, daylight);
  const seen = perceive(world, body, signalsAround(body, band, grid, tick), sightTiles);
  /**
   * What it *knew* before it looked, kept for a moment: a cold body at night
   * walks toward the group it was with at dusk, not toward a scene it can no
   * longer see. Memory of a look is not sight, and it is not social knowledge —
   * it is a place where somebody stood.
   */
  const remembered = body.aware;
  body.aware = seen.bodies;
  // A hold whose minutes are over is not a hold: it is dropped here, in the
  // look, so that the same body can answer another death in this very minute.
  // Left behind, an expired hold would be a body that mourned once in its life
  // and never again.
  if (body.mourn && body.mourn.until <= tick) body.mourn = null;
  // Grief is recognition, not sight: a body already on the ground is a body the
  // eyes read at any distance the eyes reach, and only the ones this body knew
  // are a loss. It happens once per body, and the bond it leaves stops moving.
  for (const other of seen.all) {
    if (other.posture !== 'dead' || !knows(body, other.id)) continue;
    // The first look that reads one of its own as dead is the minute the loss
    // happens for this body: the bond closes and the distress rises. What it does
    // about it is the hold below — a body that already stands by somebody does
    // not open a second one, and the grief it feels is not less for it.
    if (!grieved(body, other.id, tick) || body.mourn) continue;
    body.mourn = {
      of: other.id,
      x: other.x,
      y: other.y,
      startedAt: tick,
      until: tick + MOURN.MINUTES,
    };
  }
  const reachable: PerceivedBody[] = seen.all.slice();
  const seenIds = new Set(reachable.map((p) => p.id));
  for (const was of remembered) {
    if (seenIds.has(was.id)) continue;
    const distance = Math.hypot(was.x - body.x, was.y - body.y);
    if (distance > SENSE_RADIUS_TILES) continue;
    reachable.push({ ...was, distance, bearing: Math.atan2(was.y - body.y, was.x - body.x) });
  }
  const air = world.sensed(tick, body.x, body.y);
  const rainy = air.precipitation > 0.4;
  /**
   * A body standing in a flame front does not weigh its needs: it runs. The heat
   * is not a threat to be evaluated — the body is already burning — so it is the
   * first thing the reflex layer answers, before thirst, cold and rest.
   *
   * It runs for the *flank*, square to the head of the fire, on the side it is
   * already on. Running straight away from the ignition is running downwind,
   * which is the one direction in which a front is faster than a walking person:
   * the body that chose it was overtaken again a few minutes later, and again,
   * and burnt to death in a ring of flame it never left. A front's head is its
   * fastest part; its flanks are the way round it, and the ground past the flank
   * is already safe.
   */
  if (world.heatHere(body.x, body.y) > 0) {
    const front = world.nearestFire(body.x, body.y);
    // The head of a front is the direction its wind carries it, kept on the
    // record; older records that carry no unit heading fall back to a plane.
    const hx = front ? front.dx : 1;
    const hy = front ? front.dy : 0;
    const hlen = Math.hypot(hx, hy) || 1;
    // Which side of the head's axis the body is already on: it does not cross in
    // front of the flames to leave on the other one.
    const ox = front ? body.x - front.x : 0;
    const oy = front ? body.y - front.y : 0;
    const side = Math.sign((hx / hlen) * oy - (hy / hlen) * ox) || 1;
    /**
     * Which of the ways out the ground actually carries. The flank it is on is
     * the one it means to take, but a flank is a direction, not a promise: a
     * burnt body on a steep face covers a fifth of its walk, and a body that
     * keeps to its flank because the axis says so crawls until the fire has it.
     *
     * So each way out is costed by what the body would meet on it — the climb,
     * the loose earth, the wade and, above all, the flame — over a few samples
     * across the run. The ways are the two flanks (square to the head, the way
     * round a front), the radial out of the fire (the way out of a ring, where a
     * flank keeps the same distance), and back the way it came. Ties go to the
     * flank it is already on, so a body with open ground around it still does
     * not cross in front of the flames.
     */
    const wayCost = (wx: number, wy: number): number => {
      let cost = 0;
      for (let i = 1; i <= FIRE.ESCAPE_SAMPLES; i++) {
        const d = (FIRE.FLY_TILES * i) / FIRE.ESCAPE_SAMPLES;
        const px = body.x + wx * d;
        const py = body.y + wy * d;
        const ground = world.tile(Math.round(px), Math.round(py));
        if (ground.water) cost += FIRE.ESCAPE_WADE_COST;
        cost += Math.max(0, ground.slope - FIRE.ESCAPE_SLOPE_M) * FIRE.ESCAPE_SLOPE_COST;
        cost += (1 - bearingFactor(ground.material)) * FIRE.ESCAPE_GROUND_COST;
        cost += Math.min(1, world.heatHere(px, py)) * FIRE.ESCAPE_FIRE_COST;
      }
      return cost;
    };
    // Radially out of the fire, or the head's own direction when the record
    // carries no front to measure from.
    const rx = front ? body.x - front.x : Number.NaN;
    const ry = front ? body.y - front.y : Number.NaN;
    const rlen = Math.hypot(rx, ry);
    const ways: Array<{ x: number; y: number; cost: number }> = [
      { x: (-hy / hlen) * side, y: (hx / hlen) * side },
      { x: (-hy / hlen) * -side, y: (hx / hlen) * -side },
      ...(rlen > 0 ? [{ x: rx / rlen, y: ry / rlen }] : []),
      { x: -hx / hlen, y: -hy / hlen },
    ].map((w) => ({ ...w, cost: wayCost(w.x, w.y) }));
    const way = ways.reduce((best, w) => (w.cost < best.cost ? w : best));
    const ax = way.x;
    const ay = way.y;
    body.action = 'wander';
    body.goalX = Math.round(body.x + ax * FIRE.FLY_TILES);
    body.goalY = Math.round(body.y + ay * FIRE.FLY_TILES);
    body.actionUntil = tick + BODY.DECISION_MINUTES;
    return;
  }
  /**
   * Whom to be close to when warmth is what is wanted: only a body it can
   * perceive. A neighbour hidden behind a crest is not a huddle — the world has
   * an elevation field, and warmth is radiated at arm's length.
   *
   * Distance is what it costs to get there; the bonds are a small displacement of
   * that cost — a body it trusts is worth a few tiles, a body it fears is passed
   * over while another one is in reach. The weight is a fraction of the search
   * radius (`BOND_PREFERENCE_WEIGHT`), so a bond can bend the choice but never
   * scatter the huddle: being warm beside somebody it merely dislikes is still
   * better than freezing alone.
   */
  const warmestOther = (within: number): PerceivedBody | null => {
    const candidates = reachable.filter((o) => o.posture !== 'dead' && o.distance < within);
    if (!candidates.length) return null;
    // A body it is afraid of or holds a grudge against is passed over while there
    // is somebody else in reach — and taken anyway when there is not, because a
    // cold body beside somebody it dislikes is still a warmer body than none.
    const liked = (id: string): boolean => warmthPreference(body, id) >= -BODY.BOND_AVOID_ABOVE;
    const anyAcceptable = candidates.some((o) => liked(o.id));
    let best: { other: PerceivedBody; cost: number } | null = null;
    for (const other of candidates) {
      if (anyAcceptable && !liked(other.id)) continue;
      // What it costs to be beside this one: the walk, less what the bond is worth.
      const cost = other.distance / within - BODY.BOND_PREFERENCE_WEIGHT * warmthPreference(body, other.id);
      if (!best || cost < best.cost) best = { other, cost };
    }
    return best ? best.other : null;
  };
  /** Where to stand beside a perceived body: close, but not inside it. */
  const beside = (other: PerceivedBody): { x: number; y: number } => ({
    x: other.x - Math.cos(other.bearing) * BODY.PERSONAL_SPACE_TILES,
    y: other.y - Math.sin(other.bearing) * BODY.PERSONAL_SPACE_TILES,
  });
  /**
   * The place a decision taken together named, when it named the action this
   * body is about to take anyway (S4).
   *
   * An agreement is not an order to want something: thirst and cold are more
   * urgent than any company, and an intention never overrules them. What people
   * who are thirsty together *can* agree on is **where**: one pool, one bank,
   * one windbreak, reached by the ones who can walk there. So a shared
   * intention is read here, at the moment the reflex has already chosen the
   * verb, and it is used only if the ground is walkable and a way exists from
   * where the body stands. Otherwise nothing is used and the body goes where it
   * would have gone alone.
   */
  const sharedSpot = (action: BodyAction, need: FactKey): { x: number; y: number; path: Array<{ x: number; y: number }> } | null => {
    /**
     * The name on the ground, checked before it is walked to.
     *
     * A place is only useful if the work can be done on it: a bank that has run
     * dry, a patch that has been eaten bare, a tile a landslip has buried. The
     * agreement's *place* is a memory like any other, and a memory is not a
     * promise about the ground — the two actions that happen at a place rather
     * than on it are checked here, once, for the order and for the practice
     * alike (`atWorkHere` is the same predicate the feet use).
     */
    const placeFor = (x: number, y: number): { x: number; y: number; path: Array<{ x: number; y: number }> } | null => {
      const gx = Math.round(x);
      const gy = Math.round(y);
      if (!world.local(gx, gy).walkable) return null;
      if ((action === 'drink' || action === 'forage') && !atWorkHere(world, action, gx, gy)) return null;
      const path = world.route(Math.round(body.x), Math.round(body.y), gx, gy);
      if (!path) return null;
      return { x: gx, y: gy, path };
    };
    const intent = body.intent;
    if (intent && intent.sharedBy && intent.action === action && intent.x != null && intent.y != null && tick <= intent.until) {
      const spot = placeFor(intent.x, intent.y);
      if (spot) return spot;
    }
    /**
     * No order in force, and this body has been here before with its people
     * (S4): the practice is the same place, remembered instead of heard. The
     * same limits apply — the ground must still be walkable, the work must still
     * be doable there, and the place must be within `NORM.REACH_TILES`, so a
     * band that has moved looks for water where it now lives.
     */
    const practice = practiceFor(body.practices ?? [], need, action);
    if (!practice) return null;
    if (!practiceInReach(practice, body.x, body.y)) return null;
    return placeFor(practice.x, practice.y);
  };
  const seekShelter = (action: 'shelter' | 'sleep'): boolean => {
    // A place the group agreed on — or one this body's people have used often
    // enough to remember — if it is a windbreak the body could use: people who
    // are cold together get out of the wind in the same lee.
    const agreed = sharedSpot(action, 'body.coreC');
    if (agreed && !world.local(agreed.x, agreed.y).water && world.local(agreed.x, agreed.y).shelter > BODY.SHELTER_MIN) {
      world.setRoute(body.id, `${agreed.x},${agreed.y}`, agreed.path.length ? agreed.path : null);
      body.action = action;
      body.goalX = agreed.x;
      body.goalY = agreed.y;
      body.actionUntil = tick + (action === 'shelter' ? BODY.SHELTER_MINUTES : BODY.DECISION_MINUTES);
      return true;
    }
    // A body that is already cold does not go looking for scenery: heat is
    // shared, so the first thing it does is join the nearest of its own —
    // unless it is raining, because huddling with the soaked keeps nobody dry.
    // A body in distress seeks contact a little earlier: the hour it has had
    // moves the threshold, and it does so in the direction the body can feel.
    if (body.coreC < BODY.HUDDLE_BELOW_C + body.distress * BODY.BOND_DISTRESS_CONTACT_C && !rainy) {
      const near = warmestOther(BODY.HUDDLE_SEARCH_TILES);
      if (near) {
        const spot = beside(near);
        body.action = action;
        body.goalX = spot.x;
        body.goalY = spot.y;
        body.actionUntil = tick + BODY.SHELTER_MINUTES;
        return true;
      }
    }
    const spot = scan(world, body, (s) => s.shelter > BODY.SHELTER_MIN && !s.water, tick, body.homeX, body.homeY);
    if (!spot) {
      // No windbreak anywhere: naked people keep warm by keeping together. The
      // body walks to the one of its own it would rather be beside, which is
      // where the huddle is — a reflex of a mammal, not a custom.
      const near = warmestOther(BODY.HUDDLE_SEARCH_TILES);
      if (!near) return false;
      const nearSpot = beside(near);
      body.action = action;
      body.goalX = nearSpot.x;
      body.goalY = nearSpot.y;
      body.actionUntil = tick + BODY.SHELTER_MINUTES;
      return true;
    }
    body.action = action;
    body.goalX = spot.x;
    body.goalY = spot.y;
    body.actionUntil = tick + (action === 'shelter' ? BODY.SHELTER_MINUTES : BODY.DECISION_MINUTES);
    return true;
  };

  /**
   * 3b. The will (S2).
   *
   * A deliberation asked outside the tick has left an intention on this body.
   * It is an order to perform one of the body's *own* primitive actions, and it
   * is obeyed only here — after thirst, a cry, cold and sleep debt have already
   * had their say — because the reflexes are the body and the will is what the
   * body does when it is not failing.
   *
   * A place the legs cannot use, an action the body cannot perform (a body that
   * is not lactating cannot nurse) and an order that has expired are all
   * refused by falling through to the reflexes below: the will is never allowed
   * to make a body do something the body cannot do.
   */
  const pursueIntent = (): boolean => {
    const intent = body.intent;
    if (!intent) return false;
    if (tick > intent.until) {
      body.intent = null;
      return false;
    }
    const order = (action: BodyAction, gx: number | null, gy: number | null, minutes: number): boolean => {
      body.action = action;
      body.goalX = gx;
      body.goalY = gy;
      body.actionUntil = tick + Math.min(minutes, BODY.DECISION_MINUTES);
      return true;
    };
    // Where the will pointed, if it pointed anywhere and the ground there is
    // ground a body can stand on and use.
    const pointed = intent.x != null && intent.y != null
      ? { x: intent.x, y: intent.y, sense: world.local(Math.round(intent.x), Math.round(intent.y)) }
      : null;
    switch (intent.action) {
      case 'idle':
        return order('idle', null, null, intent.minutes);
      case 'drink': {
        const path = world.waterPath(body.x, body.y);
        if (path && path.length) {
          const end = path[path.length - 1];
          world.setRoute(body.id, `${end.x},${end.y}`, path.slice());
          return order('drink', end.x, end.y, intent.minutes);
        }
        const aim = world.towardWater(body.x, body.y) ?? world.downhill(body.x, body.y);
        if (!aim) return false;
        world.setRoute(body.id, `${aim.x},${aim.y}`, null);
        return order('drink', aim.x, aim.y, BODY.TRAVEL_LIMIT_MINUTES);
      }
      case 'forage': {
        // The mind names a place, not a plant: a ground worth working is the
        // body's own rule (`workable`), so an order to gather where a herd
        // stands is as valid as an order to gather where the sward is thick.
        const spot = pointed && workable(pointed.sense)
          ? { x: pointed.x, y: pointed.y }
          : scan(world, body, workable, tick);
        if (!spot) return false;
        return order('forage', spot.x, spot.y, intent.minutes);
      }
      case 'shelter':
        if (pointed && pointed.sense.walkable && !pointed.sense.water) {
          return order('shelter', pointed.x, pointed.y, intent.minutes);
        }
        return seekShelter('shelter');
      case 'sleep': {
        if (pointed && pointed.sense.walkable && !pointed.sense.water) {
          return order('sleep', pointed.x, pointed.y, intent.minutes);
        }
        const spot = scan(world, body, (sense) => sense.shelter > BODY.SHELTER_MIN && !sense.water, tick, body.homeX, body.homeY);
        return order('sleep', spot ? spot.x : body.homeX, spot ? spot.y : body.homeY, intent.minutes);
      }
      case 'wander': {
        let gx = intent.x;
        let gy = intent.y;
        if (gx == null || gy == null) {
          // No place named: the body walks out on its own bearing, so that the
          // same order never sends two different people to the same spot.
          const roll = hash2(world.seed ^ 0x9e37, Math.round(body.x * 3), Math.round(tick / BODY.DECISION_MINUTES));
          const angle = body.bearing + roll * Math.PI * 2;
          const r = 3 + roll * 6;
          gx = body.homeX + Math.cos(angle) * r;
          gy = body.homeY + Math.sin(angle) * r;
        }
        return order('wander', gx, gy, intent.minutes);
      }
      case 'settle': {
        // A place to live on: the will names the ground, the body walks to it,
        // and the place is founded when it gets there. Nobody is ordered to
        // follow — the place moves, and the place is what they come home to.
        //
        // A hungry body eats before it walks (session 176): the errand is the
        // place's, not a reason to starve. Without this gate a long `settle`
        // intent pre-empted fuel (step 4), so a walker kept `action: 'settle'`
        // at `E=0.00` for days (seed 7, 200 days, gateway off). Refusing here
        // falls through to fuel; the intent and the founding stay armed and the
        // walk resumes from where it ate.
        if (energy <= CAMP.HUNGRY_RESERVE) return false;
        if (!pointed || !pointed.sense.walkable || pointed.sense.water) return false;
        // The errand's clock starts when the body was first sent to that ground:
        // a body re-armed every decision keeps the same founding, so the
        // `FOUNDING_LIMIT_MINUTES` limit can actually run out on it.
        if (!body.founding
          || Math.round(body.founding.x) !== Math.round(pointed.x)
          || Math.round(body.founding.y) !== Math.round(pointed.y)) {
          body.founding = { x: pointed.x, y: pointed.y, since: tick };
        }
        world.setRoute(body.id, `${pointed.x},${pointed.y}`, null);
        return order('settle', pointed.x, pointed.y, intent.minutes);
      }
      case 'nurse': {
        if (!(body.nursingUntil != null && body.nursingUntil > tick)) return false;
        const child = band.find((other) => other.motherId === body.id && !other.carriedBy && !other.cause);
        const target = pointed ? { x: pointed.x, y: pointed.y } : child ? { x: child.x, y: child.y } : null;
        if (!target) return false;
        return order('nurse', target.x, target.y, intent.minutes);
      }
      case 'share': {
        // A meal given away (S4, sessions 114–115). A mind names the person to be
        // fed by their id (the observation has read every visible person's
        // condition), or by the place they stand at. When a person is named the
        // body walks to *that* person and hands the meal to them, never to a
        // nearer empty store: the choice of whom is the mind's, and the body's
        // rules (not failing itself, the other failing, matter conserved) are
        // still the body's. A named person who is gone is a sentence about
        // nobody, not an errand.
        const named = intent.of ? band.find((other) => other.id === intent.of && !other.cause) : null;
        if (intent.of && !named) {
          body.intent = null;
          return false;
        }
        // A mind may ask for the meal to be *gathered* for the person it named
        // (S4, session 117) instead of taken out of the giver's own store: the
        // body walks to a patch, keeps part of the handful in its hands for that
        // person and carries it to them. The gift is the same act and the choice
        // of whom is still the mind's; what changes is that the giver's reserve
        // is not opened to feed somebody else. The limits stay the body's: a
        // giver that is itself failing gathers for nobody, one pair of hands
        // carries one person's meal, and a person who is gone is not an errand.
        const handsForNamed = named != null && body.handFor === named.id && body.handKcal >= BODY.SHARE_MIN_KCAL;
        if (named && intent.pick && !handsForNamed) {
          // The hands already belong to somebody else's meal: this order cannot
          // be carried out now, and mixing two names in one pair of hands would
          // be a promise to nobody. It waits for hands that are free.
          if (body.handKcal >= BODY.SHARE_MIN_KCAL) return false;
          if (energyFraction(body) < BODY.SHARE_RECEIVER_BELOW) return false;
          const patch = scan(world, body, workable, tick);
          if (!patch) return false;
          body.shareOf = named.id;
          body.handFor = named.id;
          world.setRoute(body.id, `${patch.x},${patch.y}`, null);
          return order('forage', patch.x, patch.y, intent.minutes);
        }
        if (!hasSomethingToGive(body) && !handsForNamed) return false;
        const place = named ? { x: named.x, y: named.y } : pointed;
        if (!place) return false;
        body.shareOf = named ? named.id : null;
        // A route cached for a place is wrong for a person who moves; the walk
        // reads the goal afresh each step (`moveToward`), so the cache is cleared.
        world.setRoute(body.id, `${place.x},${place.y}`, null);
        return order('share', place.x, place.y, intent.minutes);
      }
      case 'build': {
        // The will points at a place and the body raises matter there — if it
        // holds a record that raises anything (the validator has already refused
        // the verb otherwise) and the ground will accept the heap. The errand is
        // the body's from here: the hours are its own, and it carries the heap to
        // the end whenever nothing is failing on it.
        const technique = buildingTechniqueOf(body.techniques);
        if (!technique) return false;
        const site = pointed && pointed.sense.walkable && !pointed.sense.water
          ? { x: pointed.x, y: pointed.y }
          : null;
        if (!startRaising(world, body, tick, technique, site)) return false;
        const errand = body.raising;
        if (!errand) return false;
        world.setRoute(body.id, `${errand.x},${errand.y}`, null);
        return order('build', errand.x, errand.y, intent.minutes);
      }
      default:
        return false;
    }
  };

  /**
   * 5c. The heap this body has committed itself to raising (session 124).
   *
   * A heap is hours of labour, so it cannot be an action re-decided every ten
   * minutes: the errand is held on the body and resumed here, under every need
   * and above company — a person finishing a windbreak before dark does not stop
   * to chat. But the needs are above the errand: the hands come down the step a
   * need fails (`labourFails`), and the heap waits with the minutes already paid
   * in it. A record forgotten mid-errand leaves nothing to raise, and the
   * errand dies with it rather than becoming a heap nobody can explain.
   */
  const pursueRaising = (): boolean => {
    const errand = body.raising;
    if (!errand) return false;
    const technique = body.techniques.find((t) => t.rule.id === errand.ruleId && matterKgOf(t) > 0);
    if (!technique) {
      body.raising = null;
      return false;
    }
    if (body.action !== 'build' || body.goalX !== errand.x || body.goalY !== errand.y) {
      body.action = 'build';
      body.goalX = errand.x;
      body.goalY = errand.y;
      body.engaged = false;
      body.actionUntil = tick + BODY.DECISION_MINUTES;
    }
    return true;
  };

  // 1. Thirst. Water has no substitute.
  if (water < BODY.THIRST_BELOW) {
    // Drink from the bank: a body walks to the edge and drinks there, it does
    // not wade into the current. If the nearest water is across a cliff, the
    // walk is the one it can actually make.
    //
    // A group that agreed on one bank drinks there together, if the way is
    // walkable from where this body stands: an agreement changes the place,
    // never the thirst. A body whose people have drunk at the same bank three
    // times walks there on its own, with no agreement in force (`norm.ts`).
    const agreed = sharedSpot('drink', 'body.water');
    if (agreed) {
      world.setRoute(body.id, `${agreed.x},${agreed.y}`, agreed.path.length ? agreed.path : null);
      body.action = 'drink';
      body.goalX = agreed.x;
      body.goalY = agreed.y;
      body.actionUntil = tick + BODY.DECISION_MINUTES;
      return;
    }
    const path = world.waterPath(body.x, body.y);
    if (path && path.length) {
      const end = path[path.length - 1];
      world.setRoute(body.id, `${end.x},${end.y}`, path.slice());
      body.action = 'drink';
      body.goalX = end.x;
      body.goalY = end.y;
      body.actionUntil = tick + BODY.DECISION_MINUTES;
      return;
    }
    // No bank can be walked to from this block, but water may still be in
    // sight: head for it and look again from the ground it can reach.
    const aim = world.towardWater(body.x, body.y) ?? world.downhill(body.x, body.y);
    if (aim) {
      world.setRoute(body.id, `${aim.x},${aim.y}`, null);
      body.action = 'drink';
      body.goalX = aim.x;
      body.goalY = aim.y;
      body.actionUntil = tick + BODY.TRAVEL_LIMIT_MINUTES;
      return;
    }
  }

  // 1b. A bank is where a body drinks its fill. One draught is what a mouth
  //     takes in `DRINK_MINUTES`, not what the body came for: under the
  //     ten-minute day a draught (`DRINK_L`) is about a dozen tiles of walking
  //     and lifting, so a body that left the bank the moment it was no longer
  //     below `THIRST_BELOW` turned back from anything farther the hour after
  //     it arrived. Measured in CI run 50609784012 (session 174): two lone
  //     builders given a heap 12–13 tiles from the bank carried 178/480 and
  //     200/480 minutes of labour for a whole day of clock and never finished
  //     it, each walk to the heap ending in a thirst that brought it back. A
  //     body on its feet at a bank therefore stays until its store is
  //     `DRINK_FILL_BELOW` full, one draught every `DRINK_MINUTES` as before
  //     (`completeAction` adds the water); the line is below 1 for the sip the
  //     two minutes between draughts take.
  if (water < BODY.DRINK_FILL_BELOW && atWorkHere(world, 'drink', body.x, body.y)) {
    world.setRoute(body.id, `${Math.round(body.x)},${Math.round(body.y)}`, null);
    body.action = 'drink';
    body.goalX = Math.round(body.x);
    body.goalY = Math.round(body.y);
    body.actionUntil = tick + BODY.DECISION_MINUTES;
    return;
  }

  // 2. A cry. A body lactating for a child hears it through the ground and goes
  //    to it: the milk is a reflex of her own body and the cry is what tells her
  //    where the child is. This is the first social act of the world and it is
  //    a mammal's, not a custom — nowhere in the code is there a rule about
  //    mothers, only a lactation and a sound.
  const cry = seen.cry;
  if (cry && cry.kin === 'child' && body.nursingUntil != null && body.nursingUntil > tick
    && cry.distance > BODY.NURSING_RANGE_TILES) {
    const child = band.find((b) => b.id === cry.id);
    if (child && !child.carriedBy) {
      body.action = 'nurse';
      body.goalX = child.x;
      body.goalY = child.y;
      body.actionUntil = tick + BODY.NURSE_MINUTES;
      return;
    }
  }

  // 3. Cold. This is the body's own thermostat, not a comfort preference: below
  //    this the shivering is spending reserves it may not have, and the body
  //    stops what it is doing to get out of the air.
  //
  //    But only while it has the fuel to pay for it. Shivering is the most
  //    expensive thing a body can do — five times its resting rate — and a day
  //    spent out of the wind costs a day of glycogen. A body that is cold *and*
  //    hungry eats first, because without fuel the warmth cannot be bought at
  //    all; the other order shelters through a cold spell and starves standing
  //    still (measured on seed 13, where the whole band did exactly that).
  if (body.coreC < BODY.COLD_SEEK_BELOW_C && energy > BODY.HUNGER_BELOW && seekShelter('shelter')) return;

  // 3. Sleep: at night, or when the debt is too large to carry. The windbreak
  //    doubles as the sleeping place, which is how a band keeps its warmth.
  if ((night && body.fatigue > BODY.SLEEP_AT_NIGHT_ABOVE) || body.fatigue > BODY.SLEEP_ABOVE) {
    // A group that agreed on where to lie down sleeps in the same lee — and
    // keeps sleeping there after the agreement is over, if it remembers it.
    const agreed = sharedSpot('sleep', 'body.fatigue');
    if (agreed && !world.local(agreed.x, agreed.y).water) {
      world.setRoute(body.id, `${agreed.x},${agreed.y}`, agreed.path.length ? agreed.path : null);
      body.action = 'sleep';
      body.goalX = agreed.x;
      body.goalY = agreed.y;
      body.actionUntil = tick + BODY.DECISION_MINUTES;
      return;
    }
    const spot = scan(world, body, (s) => s.shelter > BODY.SHELTER_MIN && !s.water, tick, body.homeX, body.homeY);
    // Sleeping in the open under rain is a way to die; without a windbreak the
    // body keeps looking for one instead of lying down in the water.
    if (rainy && !spot && seekShelter('shelter')) return;
    body.action = 'sleep';
    body.goalX = spot ? spot.x : body.homeX;
    body.goalY = spot ? spot.y : body.homeY;
    body.actionUntil = tick + BODY.DECISION_MINUTES;
    return;
  }

  /**
   * 3c. The rules this body has worked out (S2).
   *
   * A technique is effort spent *now*, out of the body's own store, in exchange
   * for more of what one of its own actions yields while the effect lasts. It is
   * weighed after the survival layers, because a hungry body does not
   * experiment: it eats. No record can order a step — a rule may change what
   * the body gets and what it pays, never what it does — so the vocabulary of
   * the reflexes stays the only vocabulary of the world.
   */
  if (energy > BODY.HUNGER_BELOW) {
    const fired = fireTechniques(body, factsOfBody(world, body, tick), tick);
    // A rule that raises matter is not an effect that lasts: firing it is the
    // *decision* to raise something, and what follows is the body's own labour.
    // The firing is turned into an errand here, where the mind is; everything
    // after it (where to stand, how many hours, what the earth gives) is the
    // body's and the ground's.
    const raising = fired.find((f) => f.creates > 0);
    if (raising && !body.raising) startRaising(world, body, tick, raising.technique);
  }

  // 3b. An order from the will, if one is in force and the body is not failing.
  if (pursueIntent()) return;

  /**
   * 3d. Work somebody asked for (session 149).
   *
   * The hand cannot build: all it can do is leave a request at a place, and this
   * is the only reader of one. It sits below the survival layers — a hungry or
   * cold body walks to its need first — and below the will, which is read just
   * above: a body with its own declared intent follows that, and only a body with
   * nothing failing and nothing of its own to do answers the ask. Then, if it
   * knows how to raise this shape of thing, is within `ORDER.SEEK_TILES` of the
   * place and is not already at work, it picks the request up and walks there —
   * because it chose to, from its own record, with its own hours.
   *
   * The ground is asked first (`planStructure`) so that a request the earth
   * cannot answer lapses instead of being counted as a loss of the band's rule:
   * what is measured by `noteRaising` must be the band's own idea, never a hand's
   * mistake. The body's copy of the record still supplies the mass and the
   * footprint — the request names a place and a shape, never a size.
   */
  if (energy > BODY.HUNGER_BELOW && !body.raising) {
    const offered = world.offeredWork(body, band, tick);
    if (offered) {
      const plan = planStructure(
        groundOf(world), world.structuresOf(), offered.technique, body.id,
        offered.order.x, offered.order.y, tick,
      );
      if (!plan.structure) {
        // A probe asks the ground on the member's behalf and leaves the request
        // exactly as it found it: no lap, no taker.
        if (!probe) world.lapseOrder(offered.order.id, tick);
      } else if (startRaising(world, body, tick, offered.technique, { x: offered.order.x, y: offered.order.y })) {
        if (!probe) world.takeOrder(offered.order.id, body.id, tick);
        // The errand `startRaising` wrote stands on the heap's own site, which the
        // plan above already read from the same ground and the same place: the
        // body walks to where the matter will stand, not to the point of the ask.
        const site = plan.structure;
        world.setRoute(body.id, `${site.x},${site.y}`, null);
        body.action = 'build';
        body.goalX = site.x;
        body.goalY = site.y;
        body.engaged = false;
        body.actionUntil = tick + BODY.DECISION_MINUTES;
        return;
      }
    }
  }

  // 4. Fuel. Hunger is the glycogen store, not the fat reserve: a body eats
  //    before it burns fat, and plans while it is still comfortable. Shivering
  //    burns fuel, so a cold body needs food as much as it needs a windbreak.
  // Hunger is the store *and* the reserve: a body that has spent its fat eats
  // while there is still room in it (see `appetiteBelow`). At night the plain
  // threshold is higher, and a thin body eats at night too.
  // A practised gatherer plans earlier (S6, issue #11): what a body has learned
  // about its own act raises the store fraction under which it decides to go
  // gathering while it still has reserve left, up to `SKILL.PLAN_THRESHOLD_GAIN`
  // at full practice (`SKILL.PLAN_THRESHOLD_GAIN` and `appetiteBelow`). At night
  // the cautious threshold is kept: darkness is a cost practice does not pay.
  const planBelow = Math.min(
    BODY.APPETITE_MAX_BELOW,
    appetiteBelow(body) + SKILL.PLAN_THRESHOLD_GAIN * skillLevel(body.skills, 'forage', tick),
  );
  const wantFood = energy < (night
    ? BODY.HUNGER_BELOW + (appetiteBelow(body) - BODY.FORAGE_PLAN_BELOW)
    : planBelow);
  if (wantFood) {
    // A group that agreed on where to eat walks there together, while that
    // ground still has food on it — remembered by the practice when nobody is
    // agreeing any more.
    const agreed = sharedSpot('forage', 'body.energy');
    if (agreed && atWorkHere(world, 'forage', agreed.x, agreed.y)) {
      world.setRoute(body.id, `${agreed.x},${agreed.y}`, agreed.path.length ? agreed.path : null);
      body.action = 'forage';
      body.goalX = agreed.x;
      body.goalY = agreed.y;
      body.actionUntil = tick + BODY.DECISION_MINUTES;
      return;
    }
    const spot = scan(world, body, workable, tick);
    if (spot) {
      body.action = 'forage';
      body.goalX = spot.x;
      body.goalY = spot.y;
      body.actionUntil = tick + BODY.DECISION_MINUTES;
      return;
    }
  }

  // 5. Cold but not in danger: out of the wind and the rain while there is
  //    nothing more urgent to do.
  if ((body.coreC < BODY.COLD_SEEK_BELOW_C || (rainy && body.coreC < BODY.TARGET_CORE_C)) && seekShelter('shelter')) return;

  /**
   * 5b. One of its own has died (`MOURN`).
   *
   * It is spent here, under every need and above company, because that is what
   * it is: a person who stands by a dead one does not do it instead of drinking.
   * Thirst, a cry, cold, sleep, hunger and the wind have all had their say above
   * this line; a body still standing here has nothing failing on it, and what it
   * does with the hour is go to the person it knew and stay there for a while.
   *
   * The grief is recognition and happened in the look above; this is the act that
   * answers it. When the air has taken the record there is nothing left to stand
   * by, and the hold ends because the world moved — never because a timer said so.
   */
  const mourning = body.mourn;
  if (mourning) {
    const dead = band.find((other) => other.id === mourning.of && other.cause);
    if (!dead) {
      body.mourn = null;
    } else {
      // The loss is kept felt for as long as the body stands there: the mood
      // otherwise drifts back to what the needs say within the hour.
      body.distress = Math.max(body.distress, MOURN.DISTRESS);
      body.action = 'mourn';
      body.actionUntil = Math.min(mourning.until, tick + BODY.DECISION_MINUTES);
      const apart = Math.hypot(dead.x - body.x, dead.y - body.y);
      if (apart <= MOURN_STAND_WITHIN) {
        body.goalX = null;
        body.goalY = null;
        body.engaged = true;
        body.facing = facingToward(Math.atan2(dead.y - body.y, dead.x - body.x));
      } else {
        // Where it stands: on the side it comes from, at the distance it stops
        // at — the mourner does not walk onto the person lying there.
        const dx = body.x - dead.x;
        const dy = body.y - dead.y;
        const len = Math.hypot(dx, dy) || 1;
        body.goalX = dead.x + (dx / len) * MOURN.STAND_TILES;
        body.goalY = dead.y + (dy / len) * MOURN.STAND_TILES;
      }
      return;
    }
  }

  // 5c. A heap in progress, when nothing is failing and nobody has died.
  if (pursueRaising()) return;

  /**
   * 6. Someone is speaking with this body (`talk.ts`).
   *
   * It is spent here, below the needs and above the quiet life, and that
   * placement is the whole of the rule: a conversation is what a body does when
   * nothing is wrong. Thirst, a cry, cold, sleep and hunger have all already had
   * their say above; a body that is needed elsewhere never reaches this line, and
   * it walks away from the conversation without a rule about leaving. What is left
   * is a body that stands where it is, turns its face to the one it is speaking
   * with, and listens — which is also what the map draws.
   *
   * It comes *before* the leash on purpose: drifting twenty metres from home is
   * not a reason to walk away from somebody mid-sentence, and a hold is bounded by
   * `TALK.MINUTES` in any case.
   */
  const holding = body.talk && body.talk.until > tick ? body.talk : null;
  if (holding) {
    const counterpart = band.find((other) => other.id === holding.with && !other.cause);
    const apart = counterpart ? Math.hypot(counterpart.x - body.x, counterpart.y - body.y) : Infinity;
    if (counterpart && apart <= TALK.LEAVE_TILES) {
      body.action = 'idle';
      body.goalX = null;
      body.goalY = null;
      body.engaged = true;
      body.actionUntil = Math.min(holding.until, tick + BODY.DECISION_MINUTES);
      // The listener looks at the speaker, and the speaker at the listener: two
      // bodies turned away from each other are two people thinking separately.
      body.facing = facingToward(Math.atan2(counterpart.y - body.y, counterpart.x - body.x));
      return;
    }
    // The other one died or walked off: the conversation is over for this body,
    // and it is over because the world moved, never because a minute expired.
    body.talk = null;
  }

  /**
   * 6b. A carried meal, taken to the one it is owed to (S4, session 116).
   *
   * The hands already keep part of a picked meal for a debt and hand it over
   * wherever the two meet (session 113), but nothing made the carrier *go* to the
   * creditor: the account was settled only when a forage happened to bring them
   * together, and a meal carried for somebody who was not standing by stayed in
   * the hands until chance. A body that owes, is not itself failing and has
   * nothing more urgent on it now turns its walk toward the one it owes — a
   * purpose it holds, carried out when the needs are quiet: below every need and
   * every social moment, above the idle hour.
   *
   * It invents nothing: the meal is still paid by the hand-over pass, from the
   * hands, through `exchange`, and the only thing that changes is where the body
   * walks. A creditor further than `HAND_SEEK_TILES` is not chased — the meal
   * waits in the hands for a meeting, exactly as before — so a bandmate who has
   * gone far is never a reason to abandon the ground a body lives on. Neither is
   * a creditor whose store is full: one that cannot take a mouthful is not walked
   * to, or the carrier would stand beside it re-deciding for as long as its own
   * store kept its room (the hand-over pass would refuse every step).
   */
  if (energy > BODY.SHARE_RECEIVER_BELOW && Math.max(0, body.handKcal) >= BODY.SHARE_MIN_KCAL) {
    // The person a mind named is walked to first (S4, session 117): the meal in
    // the hands was picked for them, and it is taken to them before any account
    // is served. The same three limits as the debt walk: only while that person
    // is a living body going under with room for a mouthful, and only within
    // `HAND_SEEK_TILES`, because a person who has gone far is not a reason to
    // abandon the ground a body lives on. A name that no longer means one is
    // dropped, and the hands are a debt's or the body's own again.
    if (body.handFor) {
      const named = band.find((other) => other.id === body.handFor && !other.cause && !other.carriedBy);
      const namedRoom = named ? glycogenCapacity(named) - named.energyKcal : 0;
      const needsIt = named != null && energyFraction(named) < BODY.SHARE_RECEIVER_BELOW;
      // A name that no longer means a living body going under is dropped. One
      // who has gone far or has no room is not: the meal waits in the hands for
      // the meeting, exactly as a debt's does — it is not thrown away because the
      // person walked off or is full for now.
      if (!needsIt) body.handFor = null;
      else if (namedRoom >= BODY.SHARE_MIN_KCAL && Math.hypot(named!.x - body.x, named!.y - body.y) <= BODY.HAND_SEEK_TILES) {
        body.action = 'share';
        body.shareOf = named!.id;
        body.goalX = named!.x;
        body.goalY = named!.y;
        body.engaged = false;
        body.actionUntil = tick + BODY.DECISION_MINUTES;
        return;
      }
    }
    const creditor = creditorOf(body, band);
    const room = creditor ? glycogenCapacity(creditor) - creditor.energyKcal : 0;
    if (
      creditor && room >= BODY.SHARE_MIN_KCAL
      && Math.hypot(creditor.x - body.x, creditor.y - body.y) <= BODY.HAND_SEEK_TILES
    ) {
      body.action = 'repay';
      body.goalX = creditor.x;
      body.goalY = creditor.y;
      body.engaged = false;
      body.actionUntil = tick + BODY.DECISION_MINUTES;
      return;
    }
  }

  // 7. Nothing is wrong: stay near the home range, and let the sun move the body.
  //    A cautious body keeps a shorter leash; an enduring one wanders further.
  const leash = BODY.HOME_RADIUS_TILES * (0.45 + 0.35 * (1 - body.caution) + 0.3 * body.endurance);
  const drift = Math.hypot(body.x - body.homeX, body.y - body.homeY);
  if (drift > leash) {
    body.action = 'wander';
    body.goalX = body.homeX;
    body.goalY = body.homeY;
    body.actionUntil = tick + BODY.WANDER_MINUTES;
    return;
  }

  /**
   * 8. The mind's own tier (S5).
   *
   * Everything above is a body keeping itself alive; this is what the same body
   * does with an hour in which nothing is failing. The shared policy proposes
   * one of the four quiet verbs from *this* body's situation — its stores, the
   * light, the air, what grows under its feet, the people it holds in mind and
   * what it feels toward them — and the proposal is carried out only where the
   * ground allows it. A band that has no policy keeps the fallback below, which
   * is the body layer as it was before this tier existed.
   */
  if (chooseQuietly(world, body, tick, seen, needs)) return;
  const roll = hash2(world.seed ^ 0x51ee1, Math.round(body.x * 3), Math.round(tick / BODY.DECISION_MINUTES));
  if (roll < 0.45) {
    body.action = 'idle';
    body.goalX = null;
    body.goalY = null;
    body.actionUntil = tick + BODY.WANDER_MINUTES;
    // A body with nothing to do looks at someone. Attention is a direction, and
    // the direction is visible: the sprite turns its face to the body it saw.
    const watch = seen.nearest;
    if (watch) body.facing = facingToward(watch.bearing);
  } else {
    const angle = body.bearing + roll * Math.PI * 2;
    const r = 3 + roll * 6;
    body.action = 'wander';
    body.goalX = clamp(body.homeX + Math.cos(angle) * r, body.homeX - leash, body.homeX + leash);
    body.goalY = clamp(body.homeY + Math.sin(angle) * r, body.homeY - leash, body.homeY + leash);
    body.actionUntil = tick + BODY.WANDER_MINUTES;
  }
}

/** The 8 sprite directions are octants clockwise from +x (east). */
export function facingToward(bearing: number): number {
  return ((Math.round(bearing / (Math.PI / 4)) % 8) + 8) % 8;
}

/**
 * The signals of the bodies within reach of this one's senses, with the facts
 * this body carries about each of them. `kin` is a record of the world — a
 * mother's id on a newborn — reported the way a posture is: perception says what
 * is there, not what it means.
 */
function signalsAround(body: Body, band: Body[], grid: BodyGrid<Body> | undefined, tick: number): BodySignal[] {
  const candidates = grid ? grid.around(body.x, body.y, SENSE_RADIUS_TILES) : band;
  const signals: BodySignal[] = [];
  for (const other of candidates) {
    if (other.id === body.id) continue;
    const signal = signalOf(other, tick);
    signal.kin = other.motherId === body.id ? 'child' : body.motherId === other.id ? 'mother' : null;
    signals.push(signal);
  }
  return signals;
}

/** How far a body can walk in one step, in tiles, through this ground. */
function stepDistance(body: Body, to: Tile, dtMinutes: number): number {
  let speed = BODY.WALK_MPS;
  if (to.water) speed *= BODY.WADE_SPEED;
  // The ground carries a foot as well as the legs do: sand gives, a bog holds,
  // snow drags (`MATERIALS` in `material.ts`). One number per substance, read
  // here and nowhere else, so the earth a hand lays is a fact a body walks on.
  speed *= bearingFactor(to.material);
  const slope = to.slope;
  if (slope > 1) speed *= Math.max(BODY.SLOPE_MIN_SPEED, 1 / (1 + BODY.SLOPE_SLOWDOWN * (slope - 1)));
  speed *= 1 - 0.55 * body.injury;
  return (speed * dtMinutes * 60) / WORLD.TILE_METRES;
}

/**
 * Whether a body standing here can do the work of its action: a bank under the
 * feet (or water shallow enough to stand in) for a drink, something that grows
 * for a forage. It is the one predicate both the walk and the action layer
 * read — the walk stops where it is true and the body works where it is true.
 * Two formulas for the same question is how a body reaches the bank and keeps
 * walking past it.
 */
export function atWorkHere(world: BodyWorld, action: BodyAction, x: number, y: number): boolean {
  const here = world.local(Math.round(x), Math.round(y));
  if (action === 'drink') return here.waterNear || (here.water && here.waterDepth <= BODY.DRINK_DEPTH_M);
  // Ground worth working is ground with plants on it *or* small game: a body
  // with empty hands can hunt where the sward is thin, and that is what makes a
  // herd a place to walk to instead of a thing to look at. One rule for the walk
  // and the choice (`workable`), never a second copy that drifts.
  if (action === 'forage') return workable(here);
  return false;
}

/**
 * The chance that a walk of `metres` over broken ground (`STUMBLE_SLOPE`) ends
 * in a stumble: the hazard is per metre walked, never per minute of clock, so
 * the length of a day cannot make the same ground more dangerous (D90).
 */
export function stumbleChance(metres: number): number {
  return BODY.STUMBLE_CHANCE_PER_METRE * metres;
}

/**
 * Walk toward the goal, a tile at a time, around walls rather than through
 * them. The body never enters water deeper than its wading depth and never
 * climbs a rise it could not step up: the elevation level is state, not a
 * drawing offset.
 *
 * The walk is made of substeps of at most one tile. A minute of walking covers
 * up to twenty tiles, and a single bound of that length would let a body cross
 * a cliff because only the far end of the jump were checked. A body crosses the
 * ground it walks on, one tile at a time, and the terrain that it meets is the
 * terrain it must go round.
 */
function moveToward(world: BodyWorld, body: Body, tick: number, dtMinutes: number, events: BodyEvent[], allowRoute = false): number {
  // Returns the simulated minutes the walk actually spent (at most `dtMinutes`):
  // a coarse slice (`stepCohort`) uses it to give the rest of the slice to the
  // act of work instead of losing it at the slice boundary.
  if (body.goalX == null || body.goalY == null) {
    body.stepCarry = 0;
    return 0;
  }
  /**
   * The walk ends where the work happens, not only at the place it was aimed
   * at. A body that reaches a bank on its way to a farther bank, or a patch of
   * food on its way to a better one, has arrived: the goal was a direction, and
   * the feet are the place (session 30's rule, read here as well).
   *
   * Without this the substep loop kept walking *past* the bank towards a goal
   * the water path had named earlier: the field then pulled the body back to
   * the tile it had just left, and a thirsty body oscillated between two tiles
   * 0.3 apart until it died, one step from water (measured on moved ground,
   * 2026-11-15: the body at (-3186.9,-1659.4) never drank in 400 simulated
   * minutes with `local(...).waterNear` true on the tile beside it).
   */
  const feetCanWork = (): boolean => body.action === 'drink' || body.action === 'forage'
    ? atWorkHere(world, body.action, body.x, body.y)
    : false;
  if (feetCanWork()) {
    body.stepCarry = 0;
    return 0;
  }
  const goalX = body.goalX;
  const goalY = body.goalY;
  // Arriving is standing on the place, not near it: the radius is the one the
  // arrival tests use, and it is smaller than half a tile so that the body is
  // rounded into the ground it named (see `BODY.ARRIVE_TILES`). With `REACH_TILES`
  // here the walk refused to take the last step while the drink accepted it as
  // arrived — the body stopped a tile short of the bank and died of thirst there.
  if (Math.hypot(goalX - body.x, goalY - body.y) <= BODY.ARRIVE_TILES) {
    // Arriving spends the motion: it is not banked towards the next goal.
    body.stepCarry = 0;
    return 0;
  }
  const hereTile = world.tile(Math.round(body.x), Math.round(body.y));
  /**
   * The distance this step buys, plus whatever the last step could not walk.
   * A step shorter than a tile is walked in the next step instead of being
   * dropped: at the server's pace (a twentieth of a simulated minute per tick)
   * a body on a slope takes two hundredths of a tile, and a threshold measured
   * in tiles meant it took none at all — the band froze on the terraces and
   * died of thirst beside water it could see (production, 2026-11-12).
   */
  let remaining = stepDistance(body, hereTile, dtMinutes) + body.stepCarry;
  body.stepCarry = 0;
  const goalKey = `${goalX},${goalY}`;
  let movedAny = false;
  /** The ground this step actually covered, in tiles: the only measure of a stumble. */
  let walkedTiles = 0;

  /** One substep of at most a tile, sliding along an axis when the line is blocked. */
  const slide = (tx: number, ty: number, step: number): boolean => {
    const dx = tx - body.x;
    const dy = ty - body.y;
    const d = Math.hypot(dx, dy);
    if (d < 1e-6) return false;
    const here = world.tile(Math.round(body.x), Math.round(body.y));
    for (const [vx, vy] of [[dx / d, dy / d], [dx / d, 0], [0, dy / d]] as const) {
      if (Math.hypot(vx, vy) < 1e-6) continue;
      const nx = body.x + vx * step;
      const ny = body.y + vy * step;
      const next = world.tile(Math.round(nx), Math.round(ny));
      // A cliff face is not a step: the body walks around it, because the
      // elevation it stands on is state. The rule is `canStep`, shared with the
      // water flood and the route search.
      if (!canStep(here, next)) continue;
      body.x = nx;
      body.y = ny;
      body.level = levelOfHeight(next.height);
      const angle = Math.atan2(vy, vx);
      body.facing = (Math.round(angle / (Math.PI / 4)) % 8 + 8) % 8;
      return true;
    }
    return false;
  };

  let substeps = 0;
  while (remaining > 1e-6 && substeps++ < BODY.STEP_SUBSTEPS_MAX) {
    // Reached a place the feet can use on the way: this is the arrival.
    if (feetCanWork()) {
      remaining = 0;
      break;
    }
    const left = Math.hypot(goalX - body.x, goalY - body.y);
    if (left <= BODY.ARRIVE_TILES) {
      remaining = 0;
      break;
    }
    let tx = goalX;
    let ty = goalY;
    /**
     * A thirsty body does not walk a remembered path: it walks *down the water
     * field*, one tile at a time, from wherever it now stands. The field counts
     * the steps left to a bank, so every step strictly lowers the count, and a
     * body that follows it cannot circle. That is the whole difference between
     * arriving and dying on the spot: the production band, whose bodies had a
     * good path at the moment they decided and lost it one terrace later, spent
     * fifty days sliding back and forth along a face with a river in sight.
     */
    if (body.action === 'drink') {
      const next = world.nextWaterStep(body.x, body.y);
      if (next && (next.x !== Math.round(body.x) || next.y !== Math.round(body.y))) {
        tx = next.x;
        ty = next.y;
      }
    }
    const route = world.routeFor(body.id);
    if (route && route.goal === goalKey && body.action !== 'drink') {
      // Follow the way round: drop the waypoints already reached.
      while (route.path.length && Math.hypot(route.path[0].x - body.x, route.path[0].y - body.y) < 0.6) route.path.shift();
      const toWay = route.path.length ? Math.hypot(route.path[0].x - body.x, route.path[0].y - body.y) : Infinity;
      if (toWay < 4) {
        // The first hop is judged from where the body actually stands: a body
        // that straddles a tile boundary can hold a route planned from the tile
        // it was *rounded* into, and that route can begin across a terrace
        // face. A waypoint further off is reached over the ground between, and
        // cannot be judged as one step.
        const here = world.tile(Math.round(body.x), Math.round(body.y));
        if (toWay < 1.5 && !canStep(here, world.tile(route.path[0].x, route.path[0].y))) {
          world.setRoute(body.id, goalKey, null);
          world.markRouteMiss(body.id, body.lastDecision);
        } else {
          tx = route.path[0].x;
          ty = route.path[0].y;
        }
      }
    }
    const step = Math.min(1, remaining, Math.hypot(tx - body.x, ty - body.y));
    // Standing on the aim point while the goal is still far: there is no step to
    // take, and a step of zero would spin here for ever.
    if (step < 1e-9) break;
    if (!slide(tx, ty, step)) {
      // A thirsty body walks down the water field (`nextWaterStep`), one tile
      // at a time, and the route branch above refuses `drink`: a path computed
      // here was never followed, so a thirsty body standing against a terrace
      // paid a bounded flood (`BODY.ROUTE_NODES`) on every substep for a path
      // it could not use. Under the ten-minute day a dry spell keeps bodies at
      // a terrace for hours (session 174).
      if (allowRoute && body.action !== 'drink' && body.lastDecision >= world.routeBlockedUntil(body.id)) {
        // Against a wall: work out the way round it once, then follow it. Only
        // for a goal that matters — a wanderer that meets a terrace simply turns
        // away instead of paying for a flood search.
        const path = world.route(Math.round(body.x), Math.round(body.y), Math.round(goalX), Math.round(goalY));
        world.setRoute(body.id, goalKey, path);
        if (!path) {
          world.markRouteMiss(body.id, body.lastDecision);
          break;
        }
        continue;
      }
      break;
    }
    remaining -= step;
    walkedTiles += step;
    movedAny = true;
    // Every tile walked is a load the body carried: this is the only thing that
    // makes a person look like someone who works, and it fades when they stop.
    noteEffort(body, tick, step);
    // The step may have landed the feet on the bank itself: stop here, before
    // the next substep aims at a goal on the other side of it.
    if (feetCanWork()) {
      remaining = 0;
      break;
    }
  }

  // What is left of the step is owed to the body, up to one tile: it walks it
  // when the ground allows it, and never more than that in one go.
  body.stepCarry = Math.min(remaining, BODY.STEP_CARRY_MAX_TILES);
  if (!movedAny) return 0;

  // Broken ground under a moving body is a real source of injury. The die is
  // thrown against the metres actually walked, never against the simulated
  // minutes the step took: read per minute, the same walk became 6× more
  // dangerous under the four-hour day and 144× under the ten-minute day, and
  // the seed 20260101 band died of falls it would have survived (D90).
  const walkedMetres = walkedTiles * WORLD.TILE_METRES;
  const slope = world.tile(Math.round(body.x), Math.round(body.y)).slope;
  if (slope > BODY.STUMBLE_SLOPE && walkedMetres > 0) {
    /**
     * The die is thrown per step of the world, not per decision: the roll used
     * to be a hash of the place *and the last decision*, so every tick spent on
     * the same slope threw the same number. A body unlucky in that hash was
     * injured on every tick it stood there — twenty times a simulated minute at
     * the server's pace — and died of bruises it never had. The tick is state,
     * so the die stays deterministic.
     */
    const roll = hash4(world.seed ^ 0xdead1, Math.floor(body.x * 4), Math.floor(body.y * 4), Math.floor(tick * 60));
    if (roll < stumbleChance(walkedMetres)) {
      const injury = BODY.STUMBLE_INJURY * (0.5 + roll * 8);
      body.injury = clamp(body.injury + injury, 0, 1);
      body.health = clamp(body.health - injury * 0.55, 0, 1);
      events.push({
        kind: 'injury',
        bodyId: body.id,
        severity: clamp(injury, 0, 1),
        data: { x: round(body.x, 1), y: round(body.y, 1), slope: round(slope, 2) },
      });
    }
  }
  // How long the walk took: the ground's own pace (`stepDistance` for one
  // minute), never a count of the world's steps.
  const perMinute = Math.max(1e-9, stepDistance(body, hereTile, 1));
  return Math.min(dtMinutes, walkedTiles / perMinute);
}

/**
 * A share of a just-picked meal, eaten by a body that is failing (S4).
 *
 * A gathering act yields a handful — a mean of 342 kcal in the world as it
 * stands — and the body that picked it eats it where it stands. This is the one
 * moment food is matter and not yet a store: if a body within
 * `BODY.SHARE_REACH_TILES` is under `BODY.SHARE_RECEIVER_BELOW` and has room in
 * its own store, part of the handful is eaten by that body instead. Nothing is
 * carried, nothing is stored and nothing is created: the giver simply eats less,
 * and the kcal that moved is the kcal the other one received.
 *
 * The choice of the body is physical, not social: the emptiest store in reach
 * takes it, ties settled by the band's own order — and the account moves the
 * *queue*, never the rule. A body this one owes is a mouth at
 * `BODY.SHARE_CREDITOR_BELOW` instead of `BODY.SHARE_RECEIVER_BELOW` (a debt is
 * a reason to feed somebody before they are failing), it never overtakes a
 * hungrier body, and above the failing threshold it is handed **at most what is
 * owed**: a payment, not a gift.
 *
 * What moves between the two bonds is `exchange` (S4, session 102): the kcal
 * given cancels what the giver owes first, so a debt can be paid and the picker
 * eats the rest of its own handful either way.
 */
function handOver(
  giver: Body, gainedKcal: number, tick: number, band: Body[],
): { given: number; paid: number; event: BodyEvent | null } | null {
  if (!(gainedKcal > 0)) return null;
  let eater: Body | null = null;
  let room = 0;
  let worst = Infinity;
  let accountKcal = 0;
  // A picker that is itself failing eats its own handful first: the claim of a
  // debt is a claim on a body that has food to spare, not on one that is going
  // under. A failing body in reach still takes its share — that rule is older
  // than the account and it is not about who owes whom.
  const selfFailing = energyFraction(giver) < BODY.SHARE_RECEIVER_BELOW;
  for (const other of band) {
    if (other === giver || other.cause || other.carriedBy) continue;
    if (Math.hypot(other.x - giver.x, other.y - giver.y) > BODY.SHARE_REACH_TILES) continue;
    // What this body owes the other, read off its own bond: an account, not a
    // feeling, and absent when the two have never exchanged matter.
    const account = giver.bonds[other.id];
    const owes = account && !account.dead ? Math.max(0, account.debtKcal) : 0;
    const below = owes > 0 && !selfFailing
      ? Math.max(BODY.SHARE_RECEIVER_BELOW, BODY.SHARE_CREDITOR_BELOW)
      : BODY.SHARE_RECEIVER_BELOW;
    const need = energyFraction(other);
    if (need >= below) continue;
    const space = Math.max(0, glycogenCapacity(other) - other.energyKcal);
    if (space < BODY.SHARE_MIN_KCAL) continue;
    // The emptiest store in reach takes it; a tie is the band's own order,
    // never chance. A debt buys a place in the queue, not a place ahead of a
    // hungrier body.
    if (need < worst) {
      worst = need;
      eater = other;
      room = space;
      accountKcal = owes;
    }
  }
  if (!eater) return null;
  let given = Math.min(gainedKcal * BODY.SHARE_FRACTION, BODY.SHARE_MAX_KCAL, room);
  // A body that is not failing was let into the queue by a debt: it is paid
  // what it is owed, and no more. A gift is for a body that is failing.
  if (accountKcal > 0 && worst >= BODY.SHARE_RECEIVER_BELOW) given = Math.min(given, accountKcal);
  if (given < BODY.SHARE_MIN_KCAL) return null;
  eater.energyKcal += given;
  // `given` is the exact number of kcal that moved: the picker eats what is
  // left, so the meal is conserved to the calorie. What it settles is the
  // account between the two, on both bonds at once.
  const settled = exchange(giver, eater, given, tick);
  return {
    given,
    paid: settled.paid,
    event: settled.occasion
      ? {
        kind: 'share',
        bodyId: giver.id,
        severity: 0.16,
        data: {
          otherId: eater.id,
          kcal: Math.round(given),
          ...(settled.paid >= 1 ? { repaid: Math.round(settled.paid) } : {}),
          x: round(giver.x, 1),
          y: round(giver.y, 1),
        },
      }
      : null,
  };
}

/**
 * Whether a body has anything to give away (S4, session 114).
 *
 * A body that is itself failing eats first, whatever a mind said: the gift the
 * will can order is matter out of a store that is not going under, exactly the
 * rule the reflex at a patch already follows (`handOver`'s `selfFailing`). So
 * the two layers cannot disagree about who is allowed to feed whom.
 */
function hasSomethingToGive(body: Body): boolean {
  if (energyFraction(body) < BODY.SHARE_RECEIVER_BELOW) return false;
  return body.energyKcal >= BODY.SHARE_MIN_KCAL;
}

/**
 * A meal handed over because a mind asked for it (S4, session 114).
 *
 * The reflex gives at the patch a handful was just picked from; this gives out
 * of the store the body already carries, which is why it is the one social act
 * that needed a will to exist: before it, matter could only ever move at the
 * minute it was gathered. What leaves the giver is what arrives in the eater —
 * `exchange` moves the account on both bonds, and the kcal are subtracted from
 * one store and added to the other, so nothing is created and nothing lost.
 *
 * Three limits, all of them the body's own and none of them the mind's:
 * the giver is not failing, the eater is (a gift is for a body that is going
 * under, not a transfer between two full ones), and the giver keeps
 * `SHARE_RECEIVER_BELOW` of its own store — it gives what it has above the
 * floor, never the floor itself.
 *
 * `targetId` is the person the mind named (session 115): when it is present only
 * that body is considered, so the world feeds whom the mind chose and never an
 * emptier mouth that happens to stand nearer. The three limits still hold, so a
 * named person who is no longer failing receives nothing.
 */
function giveFromStore(giver: Body, tick: number, band: Body[], targetId?: string): BodyEvent | null {
  if (!hasSomethingToGive(giver)) return null;
  let eater: Body | null = null;
  let room = 0;
  let worst = Infinity;
  for (const other of band) {
    if (other === giver || other.cause || other.carriedBy) continue;
    // A mind that named a person is obeyed on that person and no other: the
    // body does not silently feed a different mouth because it was emptier or
    // nearer. If the named person is not failing (any more), the errand ends
    // with nothing given — which is honest, and the `share` event says nothing
    // happened because nothing moved.
    if (targetId && other.id !== targetId) continue;
    if (Math.hypot(other.x - giver.x, other.y - giver.y) > BODY.SHARE_REACH_TILES) continue;
    const need = energyFraction(other);
    if (need >= BODY.SHARE_RECEIVER_BELOW) continue;
    const space = Math.max(0, glycogenCapacity(other) - other.energyKcal);
    if (space < BODY.SHARE_MIN_KCAL) continue;
    // The emptiest store in reach, ties broken by the band's own order.
    if (need < worst) {
      worst = need;
      eater = other;
      room = space;
    }
  }
  if (!eater) return null;
  const floor = glycogenCapacity(giver) * BODY.SHARE_RECEIVER_BELOW;
  const spare = Math.max(0, giver.energyKcal - floor);
  const given = Math.min(spare * BODY.SHARE_FRACTION, BODY.SHARE_MAX_KCAL, room);
  if (given < BODY.SHARE_MIN_KCAL) return null;
  giver.energyKcal -= given;
  eater.energyKcal += given;
  const settled = exchange(giver, eater, given, tick);
  if (!settled.occasion) return null;
  return {
    kind: 'share',
    bodyId: giver.id,
    severity: 0.16,
    data: {
      otherId: eater.id,
      kcal: Math.round(given),
      ...(settled.paid >= 1 ? { repaid: Math.round(settled.paid) } : {}),
      // Where the meal came from: out of a store a mind decided to open, not a
      // handful divided where it grew and not a debt carried in the hands.
      fromStore: 1,
      x: round(giver.x, 1),
      y: round(giver.y, 1),
    },
  };
}

/**
 * Hand part of what the body carries to somebody standing within reach (S4,
 * session 117).
 *
 * The one place a meal leaves the hands: a debt being paid, or a meal picked for
 * the person a mind named. What leaves one store is what arrives in the other
 * through `exchange`, at most `SHARE_MAX_KCAL` a step, never more than `owed`
 * (a debt's remainder; without limit for a named person) and never more than the
 * eater's store can hold. A payment cannot leave less than a mouthful in the
 * hands: a crumb is eaten, not carried. `keptFor` marks the event as a meal
 * picked for that person rather than a debt settled, so the record — and a
 * measurement reading it — can tell the two apart.
 */
function payFromHand(body: Body, tick: number, eater: Body, owed: number): BodyEvent | null {
  const hand = Math.max(0, body.handKcal);
  const room = Math.max(0, glycogenCapacity(eater) - eater.energyKcal);
  const given = Math.min(hand, room, owed, BODY.SHARE_MAX_KCAL);
  if (given < BODY.SHARE_MIN_KCAL) return null;
  const keptFor = body.handFor === eater.id ? 1 : 0;
  // A meal picked for a person is a gift, and a gift is for a body that is
  // going under: the debt's rule (pay at most what is owed, to a creditor that
  // may be fed) is not inherited by a name.
  if (keptFor && energyFraction(eater) >= BODY.SHARE_RECEIVER_BELOW) return null;
  body.handKcal = hand - given;
  if (body.handKcal < BODY.SHARE_MIN_KCAL) {
    const crumb = body.handKcal;
    body.handKcal = 0;
    // Nothing is kept for anybody any more: the hands are empty, and a name on
    // empty hands would only be a claim.
    if (keptFor) body.handFor = null;
    storeMeal(body, crumb);
  }
  eater.energyKcal += given;
  const settled = exchange(body, eater, given, tick);
  if (!settled.occasion) return null;
  return {
    kind: 'share',
    bodyId: body.id,
    severity: 0.16,
    data: {
      otherId: eater.id,
      kcal: Math.round(given),
      ...(settled.paid >= 1 ? { repaid: Math.round(settled.paid) } : {}),
      // Where the meal came from: out of the hands, not out of a patch. The
      // chronicle says the same sentence ("gave a meal back"), but a reader of
      // the record can tell a debt settled on the way from a handful divided
      // where it grew — and, since this session, a meal picked for a person a
      // mind named (`keptFor`) from a debt paid.
      fromHand: 1,
      ...(keptFor ? { keptFor: 1 } : {}),
      x: round(body.x, 1),
      y: round(body.y, 1),
    },
  };
}

/**
 * The body this one still owes the most, among the living — or null (S4).
 *
 * The account is read off the bonds this body already holds and never creates
 * one: a debt exists because matter moved, and a body that has never eaten from
 * another owes it nothing. Ties are settled by id, so the choice does not depend
 * on the order of the band, which a birth can change.
 *
 * A creditor is a body that can be handed something: a corpse is not owed, and
 * an infant in the arms of somebody else is not standing on its own feet.
 */
function creditorOf(body: Body, bodies: Body[]): Body | null {
  let best: Body | null = null;
  let most = 0;
  for (const id of Object.keys(body.bonds).sort()) {
    const bond = body.bonds[id];
    // A debt smaller than a mouthful is not a claim: the crumbs left by the
    // bond's own decay must not turn a body into a carrier that never eats what
    // it holds (S4, session 113).
    if (!bond || bond.dead || !(bond.debtKcal >= BODY.SHARE_MIN_KCAL) || !(bond.debtKcal > most)) continue;
    const other = bodies.find((b) => b.id === id);
    if (!other || other.cause || other.carriedBy) continue;
    most = bond.debtKcal;
    best = other;
  }
  return best;
}

/**
 * Whether this body is, at this minute, gathering the meal its hands are kept
 * for (S4, session 117).
 *
 * A name is put on the hands the moment the order for a gathered meal is taken
 * (`pursueIntent`), and the hands stay empty until the patch is actually picked.
 * "Empty hands carry no name" is true of a body walking to a person with
 * nothing to give; it is not true of a body standing on the ground, gathering
 * the meal, whose hands will hold what it picks at the end of the work. Without
 * this distinction the name was dropped on the very first step of every pick, so
 * the handful was kept for nobody and the errand ended with nothing gathered
 * (measured 2026-12-07: 0 meals delivered out of 3 named picks).
 *
 * The witness is the state the pick itself leaves: the name on the hands, the
 * same name on the errand, and the work in hand. Any of the three gone means the
 * gathering is over, and an empty hand is a claim no more.
 */
function gatheringFor(body: Body): boolean {
  return body.handFor != null && body.handFor === body.shareOf && body.action === 'forage';
}

/**
 * The part of a just-picked meal this body keeps in its hands: for the person a
 * mind named (S4, session 117), else for a debt (S4, session 113).
 *
 * It is `BODY.HAND_KEEP_FRACTION` of what is left of the handful after the
 * share taken at the patch, never more than the hands can hold, never more than
 * the unpaid debt, and never from a body that is itself going under: a hungry
 * body eats its own meal first, whatever it owes. The kcal returned leave the
 * meal that fed the body — nothing is created — and become the other's store
 * only when they are actually handed over.
 *
 * `sharedAtPatch` is whether the reflex already divided this handful with a
 * failing body standing on the patch. That matters for an account and not for a
 * name (S4, session 117): a debt is kept once and never twice out of one
 * handful, while a meal the mind asked to be *gathered for somebody* is that
 * person's claim on what the reflex left, and the half the picker gave away was
 * the picker's own generosity. Measured 2026-12-07 (seed 7, day 14): the name
 * survived the gather, but a neighbour took half the handful at the patch and
 * the named person got nothing at all — the order was defeated by a reflex.
 */
function keepFor(body: Body, available: number, bodies: Body[], sharedAtPatch: boolean): number {
  if (!(available > 0)) return 0;
  if (energyFraction(body) < BODY.SHARE_RECEIVER_BELOW) return 0;
  const hand = Math.max(0, body.handKcal);
  const room = Math.max(0, BODY.HAND_KCAL_MAX - hand);
  if (room < BODY.SHARE_MIN_KCAL) return 0;
  // The person a mind named comes before any account (S4, session 117): the
  // hands were filled for them, and a debt is served with what is not already
  // spoken for. A name that no longer means a living body going under is not a
  // claim on the hands, so it is dropped here and the meal goes where it would
  // have gone without it.
  if (body.handFor) {
    const named = bodies.find((other) => other.id === body.handFor && !other.cause && !other.carriedBy);
    const failing = named != null && energyFraction(named) < BODY.SHARE_RECEIVER_BELOW;
    if (!named || !failing) body.handFor = null;
    else {
      const kept = Math.min(available * BODY.HAND_KEEP_FRACTION, room);
      return kept >= BODY.SHARE_MIN_KCAL ? kept : 0;
    }
  }
  // A debt is matter owed on top of a handful already divided: it is kept once,
  // never twice, so a picking that has already fed somebody standing on the
  // patch owes nothing more out of the same meal.
  if (sharedAtPatch) return 0;
  const creditor = creditorOf(body, bodies);
  if (!creditor) return 0;
  const owed = Math.max(0, body.bonds[creditor.id].debtKcal - hand);
  const kept = Math.min(available * BODY.HAND_KEEP_FRACTION, room, owed);
  return kept >= BODY.SHARE_MIN_KCAL ? kept : 0;
}

/**
 * The meal a body is carrying, eaten by the body itself (S4, session 113).
 *
 * Food in the hands is not food in the stomach, and it is only bread for the
 * body carrying it when the debt has no claim on it any more: because the body
 * is going under, or because there is no living creditor left to hand it to. It
 * goes into the store exactly as a meal eaten at the patch does — glycogen
 * first, the surplus laid down as fat — so nothing is lost on the way to the
 * mouth. The step's metabolism is paid after this pass, which is what makes a
 * carried meal able to stand between a body and starvation.
 */
function eatFromHand(body: Body, bodies: Body[]): void {
  const hand = Math.max(0, body.handKcal);
  if (!(hand > 0)) return;
  const failing = energyFraction(body) < BODY.SHARE_RECEIVER_BELOW;
  if (!failing) {
    // A meal picked for somebody stays spoken for while that person is still a
    // living body going under (S4, session 117). A name that no longer means one
    // is not a claim on the carrier's food: it is dropped, and the hands are
    // then a debt's or the body's own, exactly as before.
    const named = body.handFor
      ? bodies.find((other) => other.id === body.handFor && !other.cause && !other.carriedBy)
      : null;
    if (named && energyFraction(named) < BODY.SHARE_RECEIVER_BELOW) return;
    body.handFor = null;
    if (creditorOf(body, bodies)) return;
  }
  body.handFor = null;
  body.handKcal = 0;
  storeMeal(body, hand);
}

/**
 * What a meal does that the stomach cannot hold (S6, issue #11).
 *
 * A handful larger than the room in the stomach used to go two ways: as much of
 * it as the reserve had room for became fat at `BODY.FAT_FROM_SURPLUS`, and the
 * rest **evaporated** — it was not eaten and nobody kept it. On the measured
 * runs of 2026-12-16 the reserve stands at its capacity from about the twentieth
 * day on every seed, so the part that evaporated was every surplus the world
 * produced.
 *
 * Now the matter that would not become fat is the body's own to keep: it goes
 * into the bundle beside it (`Body.storeKcal`), up to `STORE.MAX_KCAL`. The
 * arithmetic is still matter: turning food into fat keeps `BODY.FAT_FROM_SURPLUS`
 * of it and the difference is heat, so the fat laid down charges the surplus for
 * `asFat / BODY.FAT_FROM_SURPLUS` and the remainder is what can be kept. What is
 * beyond what a body can carry is not kept — it is the handful left on the
 * ground where it was picked, which is the world's limit on a *body* and never
 * on the world: a hundred bodies keep a hundred bundles.
 */
function layAside(body: Body, surplus: number): void {
  if (!(surplus > 0)) return;
  const spare = Math.max(0, fatCapacity(body) - body.fatKcal);
  const asFat = Math.min(spare, surplus * BODY.FAT_FROM_SURPLUS);
  body.fatKcal += asFat;
  const left = surplus - asFat / BODY.FAT_FROM_SURPLUS;
  const room = Math.max(0, STORE.MAX_KCAL - Math.max(0, body.storeKcal));
  if (left > 0 && room > 0) body.storeKcal += Math.min(room, left);
}

/**
 * Put a meal into the body's own stores: glycogen first, what does not fit laid
 * aside as fat and then kept (S4, session 113; S6).
 *
 * The one place a carried meal becomes the carrier's own, shared by the hands
 * eaten before starvation and by the crumb left after a payment that was larger
 * than the debt.
 */
function storeMeal(body: Body, kcal: number): void {
  const room = Math.max(0, glycogenCapacity(body) - body.energyKcal);
  const eaten = Math.min(kcal, room);
  body.energyKcal += eaten;
  layAside(body, kcal - eaten);
}

/**
 * A body eats out of what it has kept beside itself (S6, issue #11).
 *
 * This is what the store is *for*: a body under its own appetite
 * (`appetiteBelow`) takes a meal out of the bundle before the step's metabolism
 * is paid, so the food a good week left stands between the body and a bad one
 * instead of the body having to walk to a patch it may not reach. It takes one
 * meal (`STORE.MEAL_KCAL`) and never more than the stomach has room for: a body
 * that has kept a great deal is not a body that eats it all at once, and what it
 * takes leaves the bundle to the calorie.
 *
 * Returns the kcal eaten, which is what a measurement counts as fed from keeping.
 */
function eatFromStore(body: Body): number {
  const kept = Math.max(0, body.storeKcal);
  if (kept < STORE.MIN_KCAL) return 0;
  // The store is not eaten by a body that does not need it: appetite is the same
  // number the gathering plan is drawn from, so keeping can never become a way of
  // eating without working.
  if (energyFraction(body) >= appetiteBelow(body)) return 0;
  const room = Math.max(0, glycogenCapacity(body) - body.energyKcal);
  const mouthful = Math.min(kept, room, STORE.MEAL_KCAL);
  if (mouthful < STORE.MIN_KCAL) return 0;
  body.storeKcal = kept - mouthful;
  body.energyKcal += mouthful;
  return mouthful;
}

/**
 * What a body has kept beyond its own need, handed to somebody going under (S6).
 *
 * Until this unit matter moved between two bodies for one of two reasons: a
 * handful divided at the patch it grew on, or a debt carried in the hands. This
 * is the third, and it is the first the world has that is caused by a *surplus*:
 * a body with more kept than it lives on (`STORE.GIVE_ABOVE` of `STORE.MAX_KCAL`)
 * opens its bundle to the emptiest body in reach that is failing
 * (`BODY.SHARE_RECEIVER_BELOW`). A meal moves — `STORE.MEAL_KCAL` at most, never
 * more than the eater's stomach holds — and `exchange` is what moves it, so the
 * kcal leave one bundle, arrive in one stomach and change the account between the
 * two on both bonds. Nothing is created and nothing is lost.
 *
 * The rule is the body's, not a mind's: nobody ordered it, and the giver is not
 * failing itself and keeps everything up to its own share. A `share` event marks
 * it as `surplus`, so the chronicle can tell a gift out of what was kept from a
 * payment of what was owed.
 */
function giveFromSurplus(giver: Body, tick: number, band: Body[]): BodyEvent | null {
  const kept = Math.max(0, giver.storeKcal);
  const floor = STORE.MAX_KCAL * STORE.GIVE_ABOVE;
  const spare = kept - floor;
  if (spare < STORE.MIN_KCAL) return null;
  let eater: Body | null = null;
  let room = 0;
  let worst = Infinity;
  for (const other of band) {
    if (other === giver || other.cause || other.carriedBy) continue;
    if (Math.hypot(other.x - giver.x, other.y - giver.y) > BODY.SHARE_REACH_TILES) continue;
    const need = energyFraction(other);
    if (need >= BODY.SHARE_RECEIVER_BELOW) continue;
    const space = Math.max(0, glycogenCapacity(other) - other.energyKcal);
    if (space < STORE.MIN_KCAL) continue;
    // The emptiest stomach in reach takes it, ties broken by the band's order.
    if (need < worst) {
      worst = need;
      eater = other;
      room = space;
    }
  }
  if (!eater) return null;
  const given = Math.min(spare, STORE.MEAL_KCAL, BODY.SHARE_MAX_KCAL, room);
  if (given < STORE.MIN_KCAL) return null;
  giver.storeKcal = kept - given;
  eater.energyKcal += given;
  const settled = exchange(giver, eater, given, tick);
  if (!settled.occasion) return null;
  return {
    kind: 'share',
    bodyId: giver.id,
    severity: 0.16,
    data: {
      otherId: eater.id,
      kcal: Math.round(given),
      ...(settled.paid >= 1 ? { repaid: Math.round(settled.paid) } : {}),
      // Where the meal came from: out of what was kept, not out of a patch, the
      // hands or a store a mind decided to open.
      surplus: 1,
      x: round(giver.x, 1),
      y: round(giver.y, 1),
    },
  };
}

/** Finish an action that the body has been performing. */
function completeAction(world: BodyWorld, body: Body, tick: number, band: Body[]): BodyEvent[] {
  const events: BodyEvent[] = [];
  if (body.action === 'drink') {
    // Drinking is a physical act at a physical place: water has to be at hand.
    // A body that walked to an aim point and found dry ground has not drunk,
    // and must keep looking.
    //
    // The ground under the feet, and only that ground: water goes into a mouth
    // at the bank, not at a waypoint five metres inland. The waypoint used to be
    // accepted as well, which let a body that had stopped a step short of its aim
    // drink from a bank it was not standing on — and, when the aim was not a bank
    // at all, left it asking again and again with its water at zero until it died
    // (measured 2026-11-13: bodies dead of dehydration with `action: drink`).
    // The walk is what has to arrive, not the order (see `BODY.ARRIVE_TILES`).
    const atFeet = world.local(Math.round(body.x), Math.round(body.y));
    if (atFeet.waterNear || (atFeet.water && atFeet.waterDepth <= BODY.DRINK_DEPTH_M)) {
      body.waterL = Math.min(waterCapacity(body), body.waterL + BODY.DRINK_L);
    }
  } else if (body.action === 'forage') {
    // Gathering is done where the body stands, for the same reason drinking is:
    // the food is what grows under the feet, and a patch five metres away has not
    // been picked.
    const sense = world.local(Math.round(body.x), Math.round(body.y));
    // What the forage yields is the ground's product, multiplied by whatever a
    // rule this body holds and has paid for is changing right now (S2). The
    // yield is then *measured*: it is what makes the next candidate rule
    // decidable, and what a trial is judged on.
    //
    // Practice is the second multiplier (S6, issue #11): a hand that has
    // gathered every day for a season takes more from the same ground than a
    // hand that never has, by `skillFactor` of the level the skill holds at
    // this minute after what the days without gathering took back. At level
    // zero the factor is exactly 1, so a novice takes what the world gave
    // before this law existed.
    const practiced = skillFactor(skillLevel(body.skills, 'forage', tick));
    const factor = modifierFactor(body, 'forage.kcal', tick) * practiced;
    // Digging, gathering and carrying it back is work: more than walking.
    noteEffort(body, tick, BODY.FORAGE_LOAD_TILES);
    let gained = sense.food * BODY.FORAGE_KCAL_PER_PRODUCTIVITY * factor;
    // Small game standing on this ground (unit 2 of the real-world programme):
    // the same act, the same handful, and a meal that is meat. A body with empty
    // hands takes only what empty hands can take (`catchable`), the die is thrown
    // once per act and per body so two bodies at one place are not the same
    // hunter, and what leaves the herd arrives here to the calorie
    // (`world.takeHerd`), never conjured beside it.
    const prey = world.catchableHere(Math.round(body.x), Math.round(body.y), FAUNA.GRAZE_TILES);
    if (prey) {
      const roll = hash4(world.seed ^ 0xf3ad, hashId(body.id), Math.floor(tick), 5);
      if (roll < FAUNA.CATCH_CHANCE) gained += world.takeHerd(prey, tick);
    }
    // A body failing beside the picker eats first, out of the same handful: the
    // meal is divided at the patch it grew on, before it becomes anybody's store
    // (S4). What is left is the picker's, and what moved between the two bonds
    // is `exchange`'s business: a debt paid first, a debt created after.
    const handed = handOver(body, gained, tick, band);
    if (handed?.event) events.push(handed.event);
    let mine = gained - (handed ? handed.given : 0);
    // What is owed and cannot be handed over here is carried, not swallowed: a
    // meal picked where the creditor is not standing travels in the hands, and
    // the body eats the rest (S4, session 113). It leaves this meal exactly as a
    // share does, so the handful is still conserved to the calorie — and it is
    // only kept by a body that has enough of its own. What is kept is the
    // named person's share of the handful first, then a creditor's — and a debt
    // is not paid twice out of a meal that already fed somebody at the patch
    // (S4, session 117; see `keepFor`).
    const kept = keepFor(body, mine, band, handed != null);
    if (kept > 0) {
      body.handKcal += kept;
      mine -= kept;
    }
    // A meal fills the store the body carries through the day; what does not fit
    // is not thrown away, it is laid down as fat at the cost of turning it into a
    // reserve, and what the reserve cannot take is kept beside the body (S6).
    // This is the only way a reserve ever grows, and a reserve that can only fall
    // is a body that spends its fertility once (see `BODY.FAT_FROM_SURPLUS`);
    // only what fits is added — a reserve already above the capacity of *this*
    // body is never clamped down by a meal (mass follows age, so the capacity
    // moves under the store), because eating never makes a body thinner.
    const room = Math.max(0, glycogenCapacity(body) - body.energyKcal);
    const eaten = Math.min(mine, room);
    body.energyKcal += eaten;
    layAside(body, mine - eaten);
    body.waterL = Math.min(waterCapacity(body), body.waterL + BODY.FORAGE_WATER_L);
    // The ground gave what grew on it, and taking it costs the ground: the patch
    // a body has just eaten from is thinner the next time (S0/S4). The taker's
    // place is written on the mark, and a tile that stands in both the taker's
    // place and another place's claim is a wrong the world can count (S6, issue
    // #12): the event is the occasion, and the server turns it into the
    // grievance between the places over the shared ground they overlap on.
    const px = Math.round(body.x);
    const py = Math.round(body.y);
    world.takeFrom(px, py, tick, body.campId);
    if (gained > 0 && body.campId) {
      const claimed = world.claimOfOther(body.campId, px, py);
      if (claimed) {
        events.push({
          kind: 'press',
          bodyId: body.id,
          severity: 0.18,
          data: {
            against: claimed.campId,
            claimId: claimed.id,
            campId: body.campId,
            x: px,
            y: py,
            kcal: gained,
          },
        });
      }
    }
    // The act is the practice: one more forage closes its share of the gap to
    // mastery (`noteSkill`), whether the handful was kept, shared or eaten —
    // the hand learned where and how. An act that brought in nothing at all
    // teaches nothing, so standing on bare ground does not build a skill.
    if (gained > 0) body.skills = noteSkill(body.skills, 'forage', tick);
    // What the body *got* from the act is what it ate of it, not what the ground
    // gave: a handful shared is a smaller meal, and the trial of a rule about
    // gathering is judged on the meal. Sharing is therefore never free in the
    // measurement a body learns from.
    noteOutcome(body, 'forage.kcal', mine, tick);
    // A disturbed animal on the ground a body is working may charge it: an
    // injury with a physical cause, not a mood. The die is thrown per body and
    // per act, scaled by the animal's own danger and by how many stand there, so
    // a lone ibex is not a herd of bison. It is reflex only — no animal chooses
    // whom to charge until a fauna policy exists, and that is declared, not
    // hidden (see `project_vision.md`).
    const charger = world.chargerHere(Math.round(body.x), Math.round(body.y), FAUNA.DANGER_RADIUS_TILES);
    if (charger) {
      const traits = FAUNA_SPECIES[charger.species];
      const roll = hash4(world.seed ^ 0xc4a2, hashId(body.id), Math.floor(tick), 9);
      if (roll < traits.danger * charger.count * FAUNA.CHARGE_PER_MIN * BODY.FORAGE_MINUTES) {
        const harm = clamp(traits.danger * FAUNA.CHARGE_INJURY * (0.6 + roll * 12), 0, 1);
        body.injury = clamp(body.injury + harm, 0, 1);
        body.health = clamp(body.health - harm * 0.5, 0, 1);
        events.push({
          kind: 'injury',
          bodyId: body.id,
          severity: round(harm, 3),
          data: { cause: 'animal', x: round(body.x, 1), y: round(body.y, 1) },
        });
      }
    }
  }
  body.action = 'idle';
  body.engaged = false;
  body.goalX = null;
  body.goalY = null;
  body.actionUntil = tick + BODY.DECISION_MINUTES;
  return events;
}

/** Count the bodies close enough to share warmth with each one. */
function updateCrowding(bodies: Body[]): Map<string, string[]> {
  const sharers = new Map<string, string[]>();
  for (const body of bodies) {
    if (body.cause) {
      body.crowding = 0;
      continue;
    }
    const near: Array<{ id: string; d: number }> = [];
    for (const other of bodies) {
      if (other === body || other.cause) continue;
      const d = Math.hypot(other.x - body.x, other.y - body.y);
      if (d < BODY.HUDDLE_RADIUS_TILES) near.push({ id: other.id, d });
    }
    // A few neighbours already saturate the shared warmth of a huddle.
    body.crowding = Math.min(1, near.length / BODY.HUDDLE_SHARERS);
    // Whose skin that warmth came from: the nearest ones, in a fixed order so the
    // attribution is deterministic. This is what the bond is made of.
    near.sort((a, b) => a.d - b.d || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    sharers.set(body.id, near.slice(0, BODY.HUDDLE_SHARERS).map((n) => n.id));
  }
  return sharers;
}

/**
 * An expectation (S4): a shared practice kept together, or a companion missed.
 *
 * A practice became a cue in session 98 — a place a body walks to when a need
 * fails. This pass reads the *social* half, at most once an hour: who is
 * physically at the place their people use for the need they are failing, and
 * who of the bodies they already know was expected there and is not coming.
 *
 * - **Kept together**: two bodies that hold the same practice and are both at
 *   the place doing the verb in the same hour. The bond between them — which
 *   must already exist; an expectation is not how a stranger becomes known —
 *   gains a little trust. Being with your people is the whole reward.
 * - **Let down**: a body that came, and a body it knows that holds the same
 *   practice, fails the same need, stands within `NORM.REACH_TILES` of the place
 *   and is not on its way there. The one who came loses a little trust and lays
 *   down a little resentment. Nothing is taken from the one that stayed away and
 *   nothing is announced: it is a feeling, remembered and chronicled once a day.
 *
 * Read from position and action alone. No body is credited with a practice it
 * did not go and do, and no body is blamed for a need it was not failing.
 * Deterministic: bodies, bonds and practices are walked in the band's own order.
 */
export function applyPractices(world: BodyWorld, bodies: Body[], tick: number): BodyEvent[] {
  const events: BodyEvent[] = [];
  const byId = new Map<string, Body>();
  for (const body of bodies) byId.set(body.id, body);
  // Who is keeping a practice right now, and which one.
  const keepers = new Map<string, Practice>();
  for (const body of bodies) {
    if (body.cause || body.carriedBy) continue;
    const practice = keepingNow(body.practices ?? [], body.x, body.y, body.action);
    if (practice) keepers.set(body.id, practice);
  }
  if (!keepers.size) return events;
  // A body's failing need is read once per pass, never once per bond.
  const failing = new Map<string, FactKey | null>();
  const failingOf = (body: Body): FactKey | null => {
    const known = failing.get(body.id);
    if (known !== undefined) return known;
    const need = failingNeedOf(factsOfBody(world, body, tick));
    const fact = need ? need.fact : null;
    failing.set(body.id, fact);
    return fact;
  };
  const keeperList = [...keepers.entries()];
  // Kept together: unordered pairs, so a pair is credited once and not twice.
  for (let i = 0; i < keeperList.length; i++) {
    const [idA, pA] = keeperList[i];
    const a = byId.get(idA);
    if (!a) continue;
    for (let j = i + 1; j < keeperList.length; j++) {
      const [idB, pB] = keeperList[j];
      const b = byId.get(idB);
      if (!b) continue;
      const shared = sharedPractice([pA], [pB]);
      if (!shared) continue;
      const first = a.bonds[idB]?.keptAt == null || b.bonds[idA]?.keptAt == null;
      const keptA = practiceKept(a, idB, tick);
      const keptB = practiceKept(b, idA, tick);
      if ((keptA || keptB) && first) {
        events.push({
          kind: 'norm',
          bodyId: idA,
          severity: 0.12,
          data: {
            state: 'together',
            otherId: idB,
            need: shared.need,
            action: shared.action,
            x: round((pA.x + pB.x) / 2, 1),
            y: round((pA.y + pB.y) / 2, 1),
          },
        });
      }
    }
  }
  // Let down: a body that came, and one it knows that holds the same practice
  // and did not. Only bonds that already exist can carry an expectation.
  for (const [idK, p] of keeperList) {
    const k = byId.get(idK);
    if (!k) continue;
    for (const otherId of Object.keys(k.bonds)) {
      const m = byId.get(otherId);
      if (!m || m.cause || m.carriedBy) continue;
      // A body standing at the place is present, whatever verb it is between.
      const atPlace = Math.hypot(m.x - p.x, m.y - p.y) <= NORM.SHARE_TILES;
      if (atPlace) continue;
      const mp = keepers.get(otherId);
      // Both keeping the same place is 'together', never a miss.
      if (mp && mp.need === p.need && mp.action === p.action
        && Math.hypot(mp.x - p.x, mp.y - p.y) <= NORM.SHARE_TILES) continue;
      // The expectation must be shared: M holds the same practice.
      if (!sharedPractice(m.practices ?? [], [p])) continue;
      // …and M must need the same thing: a sated body is not letting anybody down.
      if (failingOf(m) !== p.need) continue;
      // …and be within reach of the place.
      const away = Math.hypot(m.x - p.x, m.y - p.y);
      if (away > NORM.REACH_TILES) continue;
      // …and not already on its way there: a body walking to the place has not missed it.
      if (m.action === p.action && m.goalX != null && m.goalY != null
        && Math.hypot(m.goalX - p.x, m.goalY - p.y) <= NORM.REACH_TILES) continue;
      if (!practiceMissed(k, otherId, tick)) continue;
      events.push({
        kind: 'norm',
        bodyId: k.id,
        severity: 0.2,
        data: {
          state: 'letdown',
          otherId,
          need: p.need,
          action: p.action,
          x: round(p.x, 1),
          y: round(p.y, 1),
          distance: round(away, 1),
        },
      });
    }
  }
  return events;
}

/**
 * The slow record of one body over a step: what is forgotten, how the body
 * grows and ages, and whether its own clock has run out. Returns false when the
 * body died on this step (death booked and chronicled).
 *
 * At full frequency this runs once per body-layer slice like the physiology; in
 * a cohort's coarse slice it runs once per slice for the whole group, which is
 * the granularity the cohort clock buys (S7, issue #13): forgetting, growth and
 * a lifespan are read on the clock of days, never of two minutes.
 */
function slowBody(
  world: BodyWorld,
  body: Body,
  tick: number,
  events: BodyEvent[],
  living: Set<string>,
): boolean {
  // What is no longer taken part in is forgotten, by the same clock that
  // forgets a bond and a rule. A practice nobody has gone to with the band for
  // a month is not a custom any more; it is a place this body used to know.
  const pruned = forgetPractices(body.practices ?? [], tick);
  if (pruned.forgotten.length) {
    body.practices = pruned.practices;
    for (const gone of pruned.forgotten) {
      events.push({
        kind: 'norm',
        bodyId: body.id,
        severity: 0.12,
        data: {
          state: 'forgotten',
          need: gone.need,
          action: gone.action,
          times: gone.times,
          x: round(gone.x, 1),
          y: round(gone.y, 1),
          keptFor: round((gone.lastAt - gone.since) / 1440, 1),
        },
      });
    }
  }
  // A lead nobody has taken for a month is not a lead any more: standing is
  // the living people following this body now, never a title (S4, `lead.ts`).
  body.standing = fadeStanding(body.standing ?? null, tick, living);
  // A body grows with the clock. Stature and mass are state, not a value
  // written once when the band was made: a child that never grew would keep
  // a newborn's surface per kilo and freeze in air an adult ignores.
  const age = ageYearsAt(body, tick);
  body.heightM = heightForAge(body.sex, age, body.adultHeightM);
  body.massKg = massForHeight(body.heightM, body.adultHeightM, body.adultMassKg, body.build);
  // The back bends with the years: the same person at twenty and at seventy
  // does not stand the same way, and the map draws what the state says.
  body.posture = Math.max(0, Math.min(0.85, (age - 34) / 46));
  // Age is a state, not a script: a body dies when its own clock runs out.
  if (tick - body.bornAt > body.lifespan) {
    body.cause = 'age';
    body.diedAt = tick;
    body.decay = 0;
    // A pregnancy does not outlive its mother.
    body.pregnant = null;
    // What it had in its hands goes with it, as its own store does: a corpse
    // is not a larder, and the world has no scavenging yet.
    body.handKcal = 0;
    body.handFor = null;
    body.storeKcal = 0;
    // The last act this body took still has an outcome, and it is the last one
    // it can teach: death closes the window it opened (S5).
    settleAct(world, body, tick, false);
    events.push(deathEvent(body, tick, 'age'));
    return false;
  }
  return true;
}

/**
 * One step of a body's physiology, over `dtMinutes` of simulated time at the
 * minute `tick`, in the air `env` the body stands in. Returns false when the
 * body died on this step (death booked and chronicled).
 *
 * Everything here is a rate integrated over the minutes that passed, and the
 * feedbacks in it — shivering and sweating answer the core temperature within
 * minutes — are honest only at `BODY.MAX_STEP_MINUTES` (2). That is why a
 * cohort's coarse slice sub-steps this at the body layer's own minutes instead
 * of integrating a 40-minute step in one explicit-Euler jump (session 189,
 * D103), and why the windows of the slice interleave it with the action
 * (`actBody`): a body that walked to a bank inside the slice drinks before the
 * minutes that follow are judged.
 */
function liveBody(
  world: BodyWorld,
  body: Body,
  tick: number,
  dtMinutes: number,
  env: BodyEnvironment,
  events: BodyEvent[],
  sharers: Map<string, string[]>,
  bodies: Body[],
): boolean {
  // Bread in the hands before the day's metabolism is paid: a carried meal
  // stands between the body and starvation when the debt no longer has a claim
  // on it (S4, session 113).
  eatFromHand(body, bodies);
  // What the body has kept is matter in the open, and the air takes part of it
  // (S6): the loss is charged first, on the same air the body is already
  // feeling, so a bundle that rotted is not a meal — and what it cost is kept
  // as the measurement it is.
  if (body.storeKcal > 0 && dtMinutes > 0) {
    const lost = spoilKcal(body.storeKcal, env.airC, dtMinutes);
    if (lost > 0) {
      body.storeKcal = Math.max(0, body.storeKcal - lost);
      body.storeSpoiledKcal += lost;
    }
  }
  // And then the body eats out of what is left before it has to walk: keeping
  // is only worth anything if the kept meal can be eaten (S6).
  eatFromStore(body);
  // The physiology answers with the heat the huddle actually delivered: that
  // number, split among the neighbours whose skin it came from, is the only
  // thing that makes one body trust another at this stage of the world.
  const injuryBefore = body.injury;
  const { huddleW, leeKcal } = metabolize(body, env, dtMinutes);
  // What the lee spared is booked on the heap that gave it: the measurement of
  // a heap is the heap's, however many bodies stood in it (session 128).
  if (leeKcal > 0 && env.leeId) world.addLeeKcal(env.leeId, leeKcal);
  if (body.cause) {
    body.diedAt = tick;
    body.decay = 0;
    // A pregnancy does not outlive its mother.
    body.pregnant = null;
    body.handKcal = 0;
    body.handFor = null;
    // What it had kept goes with it for the same reason: nothing scavenges a
    // corpse yet (S6).
    body.storeKcal = 0;
    settleAct(world, body, tick, false);
    events.push(deathEvent(body, tick, body.cause));
    return false;
  }
  // Burnt by a flame front: one event per burn, not one per step, because a
  // chronicle that repeats the same burn every two minutes is noise.
  if (env.fireHeat > 0 && injuryBefore <= 0.02 && body.injury > 0.02) {
    events.push({
      kind: 'injury',
      bodyId: body.id,
      severity: round(body.injury, 3),
      data: { cause: 'fire', x: round(body.x, 1), y: round(body.y, 1) },
    });
  }
  // Predators (unit 2 of the real-world programme). What a predator does to a
  // body is physical: it puts fear in it from a distance, and it bites what
  // comes within reach. The bite is thrown once per body per `BITE_MINUTES`
  // spent within reach — scaled by the animal's own danger and by how many
  // stand there — so a body beside a wolf is not mauled on every tick. Reflex
  // only: no predator chooses whom to stalk until a fauna policy exists, and
  // that is declared here rather than hidden.
  // One path for both readings: the methods wrap the same `herdsHere` the
  // senses and the map use, so fear and a bite can never come from two
  // different faunas.
  const threat = world.threatHere(body.x, body.y);
  if (threat > 0) body.fear = clamp(body.fear + threat * FAUNA.FEAR_PER_MIN * dtMinutes, 0, 1);
  const hunter = world.predatorHere(body.x, body.y, FAUNA.BITE_TILES);
  if (hunter) {
    const traits = FAUNA_SPECIES[hunter.species];
    const roll = hash4(world.seed ^ 0xb17e, hashId(body.id), Math.floor(tick * 60), 3);
    const perMinute = (traits.danger * Math.min(1, hunter.count / 2)) / FAUNA.BITE_MINUTES;
    if (roll < perMinute * dtMinutes) {
      const harm = clamp(traits.danger * FAUNA.BITE_INJURY * (0.6 + roll * 12), 0, 1);
      body.injury = clamp(body.injury + harm, 0, 1);
      body.health = clamp(body.health - harm * 0.5, 0, 1);
      body.fear = clamp(body.fear + 0.35, 0, 1);
      events.push({
        kind: 'injury',
        bodyId: body.id,
        severity: round(harm, 3),
        data: { cause: 'animal', bite: true, x: round(body.x, 1), y: round(body.y, 1) },
      });
    }
  }
  const heatKcal = (huddleW * dtMinutes * 60) / 4184;
  if (heatKcal > 0) {
    const ids = sharers.get(body.id) ?? [];
    if (ids.length) {
      const each = heatKcal / ids.length;
      for (const id of ids) sharedWarmth(body, id, each, tick);
    }
  }
  // The mood of a body is its own state and it is stepped like its physiology:
  // towards what its needs say, and down to nothing when nothing renews it.
  updateAffect(body, waterFraction(body), energyFraction(body), dtMinutes);
  // Recent work fades on its own time constant: a body that has stopped
  // labouring is not muscular for ever, and a starving body loses the load it
  // can no longer carry. This is why the shape on the map is a record of a
  // life and not a label on a body.
  advanceEffort(body, tick);
  // Forgetting: a bond nobody renewed fades, and what is left of nothing is
  // dropped. This is a mechanism of memory, not a limit on the world.
  decayBonds(body, tick, dtMinutes);
  return true;
}

/**
 * The record of one body at the end of a step: a rule whose window is over is
 * judged on what it produced above the body's own baseline, a heap whose trial
 * window has run out is judged on the warmth it really returned, and knowledge
 * nobody uses is forgotten with its word.
 */
function settleBody(world: BodyWorld, body: Body, tick: number, events: BodyEvent[]): void {
  // A rule whose window is over has been tested: what it produced above the
  // body's own baseline, minus what it cost, is what adopted or rejected it.
  for (const settled of settleTechniques(body, tick)) {
    if (!settled.changed) continue;
    events.push({
      kind: 'technique',
      bodyId: body.id,
      severity: settled.state === 'adopted' ? 0.35 : 0.22,
      data: {
        ruleId: settled.technique.rule.id,
        conceptId: settled.technique.concept.id,
        state: settled.state,
        realisations: settled.technique.rule.adoption.realisations,
        wins: settled.technique.rule.adoption.wins,
        losses: settled.technique.rule.adoption.losses,
        net: round(settled.net, 2),
        x: round(body.x, 1),
        y: round(body.y, 1),
      },
    });
  }
  // A heap whose trial window has run out is judged on the warmth it really
  // returned against the fuel its hours cost (session 128): adoption is no
  // longer "the ground accepted it", but "the lee was worth the hours".
  const trialVerdict = settleRaisingTrial(world, body, tick, true);
  if (trialVerdict) events.push(trialVerdict);
  // Knowledge that is not used is lost. Forgetting is the mechanism that keeps
  // a record proportional to the life that renews it, never a cap on the world.
  for (const gone of forgetTechniques(body, tick)) {
    const signature = ruleSignature(gone.rule);
    // A word is forgotten with the idea it names: nothing in this world speaks
    // for the sake of speaking, so a name with nothing to call is not kept.
    const word = forgetWord(body, signature, tick);
    events.push({
      kind: 'technique',
      bodyId: body.id,
      severity: 0.3,
      data: {
        ruleId: gone.rule.id,
        conceptId: gone.concept.id,
        state: 'forgotten',
        signature,
        // The name the body actually used, which is the lexeme's word.
        word: word?.word ?? gone.concept.label,
        kind: word?.kind ?? gone.concept.kind,
        x: round(body.x, 1),
        y: round(body.y, 1),
      },
    });
    if (word) {
      events.push({
        kind: 'word',
        bodyId: body.id,
        severity: 0.18,
        data: {
          state: 'forgotten',
          word: word.word,
          kind: word.kind,
          signature,
          x: round(body.x, 1),
          y: round(body.y, 1),
        },
      });
    }
  }
}

/**
 * One action window of a body's own minute: the decision when one is due, the
 * walk, the work, the completion of the act, the errand to a place.
 *
 * `tick` is the minute the window ends at and `dtMinutes` its length; at full
 * frequency both are the slice's own (`BODY.MAX_STEP_MINUTES` at most), and a
 * cohort's coarse slice calls this once per body-layer window inside the slice
 * (`stepSlice`), so a decision, an act or a walk sits at the same minute of
 * the world as it would at full frequency. `sliceFrom` is the minute the
 * cohort's slice opened (undefined at full frequency): with it a body decides
 * once per slice (D105).
 */
function actBody(
  world: BodyWorld,
  body: Body,
  tick: number,
  dtMinutes: number,
  events: BodyEvent[],
  bodies: Body[],
  grid: BodyGrid<Body>,
  sliceFrom?: number,
): void {
  // A decision that fires every two minutes would wipe a 25-minute forage —
  // or a drink already at the bank — before it finishes. The body re-decides
  // when it has nothing in progress, and is *woken* out of rest by an
  // emergency, but work in hand is finished first.
  const water = waterFraction(body);
  const fireHere = world.heatHere(body.x, body.y) > 0;
  const emergency = water < BODY.EMERGENCY_WATER_BELOW
    || body.coreC < BODY.COLD_SEEK_BELOW_C - 0.6
    || body.coreC > BODY.HOT_SEEK_ABOVE_C + 0.6
    // A fire under the feet is the shortest emergency there is: the reflex
    // layer is asked again on the same step, whatever the body was doing.
    || fireHere;
  const free = body.action === 'idle' || body.action === 'wander' || (body.action === 'shelter' && tick >= body.actionUntil);
  /**
   * Work in hand is finished before a body re-decides — except under fire: no
   * forage and no drink is worth standing in a flame front for.
   *
   * A body whose water is going is also woken out of a `forage` errand it is
   * not working at: work in hand for a forage is standing at the patch
   * (`engaged`, or on ground the act can be done from), and a walk toward a
   * patch — or standing beside one that had been eaten bare under it — is not
   * work in hand. Such a body was held in the errand with its last decision
   * hundreds of minutes old until `TRAVEL_LIMIT_MINUTES` or death (S7, issue
   * #13; D103, D105). A `drink` under way is the answer to thirst and is left
   * to walk; cold and heat keep the errand rule they had.
   */
  const thirsty = water < BODY.EMERGENCY_WATER_BELOW;
  const atWork = thirsty && body.action === 'forage'
    && (body.engaged || atWorkHere(world, body.action, body.x, body.y));
  const interrupt = emergency && (fireHere
    || (body.action !== 'drink' && body.action !== 'forage')
    || (thirsty && body.action === 'forage' && !atWork));
  /**
   * In a cohort's slice a body decides once per slice (S7, issue #13; D105).
   *
   * `stepCohort` lives a slice in windows of at most `BODY.MAX_STEP_MINUTES`,
   * so the body layer's own clock would ask a free body again every two
   * minutes — the repeated look at a dry ground (its water search) that made a
   * cohort cost what the full-frequency band cost. With `sliceFrom` set (the
   * minute the slice opened), a body that has already decided since the slice
   * opened keeps its spell until the next slice; a fire under the feet is the
   * one emergency that still breaks the spell at once. At full frequency
   * `sliceFrom` is undefined and nothing changes.
   */
  const heldSpell = (): boolean => sliceFrom !== undefined && body.lastDecision > sliceFrom;
  const mayLook = (): boolean => !heldSpell() || fireHere;
  if (tick - body.lastDecision >= BODY.DECISION_MINUTES
    && ((free || interrupt) && mayLook())) decide(world, body, tick, bodies, grid);

  const wasX = body.x;
  const wasY = body.y;
  // Working in place is not being stuck: only a body that is *travelling* and
  // getting nowhere needs breaking out.
  if (!body.engaged && tick - body.lastMoved >= BODY.STUCK_MINUTES) {
    // A body that cannot move is broken, not patient. It gives up the plan,
    // forgets the way round, and steps aside by reflex; a stuck band would
    // otherwise stand still until it starved, which is a defect and not fate.
    world.setRoute(body.id, '', null);
    const backX = body.x - (body.goalX ?? body.x);
    const backY = body.y - (body.goalY ?? body.y);
    // Square to the direction that failed, so the step is out of the trap.
    const away = (Math.abs(backX) + Math.abs(backY) < 1e-6 ? body.bearing : Math.atan2(backY, backX)) + Math.PI / 2;
    body.action = 'wander';
    body.engaged = false;
    body.goalX = body.x + Math.cos(away) * 3;
    body.goalY = body.y + Math.sin(away) * 3;
    body.actionUntil = tick + BODY.WANDER_MINUTES;
    body.lastMoved = tick;
  }

  if (body.action === 'drink' || body.action === 'forage') {
    if (!body.engaged) {
      // What counts is the ground under the feet, not a waypoint: a body that
      // reaches the bank drinks there, even if the last tile of the walk is
      // half a step further on. The predicate is the one the walk stops on
      // (`atWorkHere`), so the two layers cannot disagree about "arrived".
      const atWork = atWorkHere(world, body.action, body.x, body.y);
      // Standing near is not standing on: a body drinks and gathers where its
      // feet are, so the walk goes on until the ground under it is the ground
      // that can be used. Being "within reach" of the aim is a place to stop
      // walking *towards*, never a place to work from.
      if (atWork) {
        body.engaged = true;
        const work = body.action === 'drink' ? BODY.DRINK_MINUTES : BODY.FORAGE_MINUTES;
        body.actionUntil = tick + work;
      } else {
        moveToward(world, body, tick, dtMinutes, events, true);
        // A goal the body cannot reach is given up, not walked at forever.
        if (tick - body.lastDecision > BODY.TRAVEL_LIMIT_MINUTES) decide(world, body, tick, bodies, grid);
      }
    }
    if (body.engaged && tick >= body.actionUntil) {
      events.push(...completeAction(world, body, tick, bodies));
    }
  } else if (body.action === 'sleep' || body.action === 'shelter') {
    const gx = body.goalX ?? body.x;
    const gy = body.goalY ?? body.y;
    if (Math.hypot(gx - body.x, gy - body.y) > BODY.REACH_TILES) {
      moveToward(world, body, tick, dtMinutes, events, true);
      if (tick - body.lastDecision > BODY.TRAVEL_LIMIT_MINUTES) decide(world, body, tick, bodies, grid);
    } else {
      body.engaged = true;
      // Sleep ends when the debt is paid, or at first light for a light sleeper.
      const rested = body.fatigue <= BODY.WAKE_BELOW;
      const morning = body.action === 'sleep' && daylightAt(body, tick) > BODY.NIGHT_DAYLIGHT && body.fatigue < 0.35;
      // A body does not stay in the windbreak for ever: it stands there until
      // it is warm, or until the spell is over and it weighs its needs again.
      // A waking or a spell that ends inside a cohort slice is the body
      // layer's own clock, not a new decision: the body keeps its spell to the
      // slice's end (D105) and weighs its needs again on the next slice.
      const spellOver = body.action === 'shelter' && tick >= body.actionUntil;
      if ((rested || morning || spellOver) && !heldSpell()) decide(world, body, tick, bodies, grid);
    }
  } else if (body.action === 'nurse') {
    // A mother who answered a cry walks to the child she heard, and stays with
    // it while it feeds. The milk itself is transferred by `nurse`, one step at
    // a time, out of her own store: the action is the walk and the waiting.
    const child = nearestChild(bodies, body, tick);
    if (!child) {
      decide(world, body, tick, bodies, grid);
    } else if (Math.hypot(child.x - body.x, child.y - body.y) > BODY.NURSING_RANGE_TILES) {
      body.goalX = child.x;
      body.goalY = child.y;
      moveToward(world, body, tick, dtMinutes, events, true);
      if (tick - body.lastDecision > BODY.TRAVEL_LIMIT_MINUTES) decide(world, body, tick, bodies, grid);
    } else {
      body.engaged = true;
      body.goalX = child.x;
      body.goalY = child.y;
      body.facing = facingToward(Math.atan2(child.y - body.y, child.x - body.x));
      if (tick >= body.actionUntil) decide(world, body, tick, bodies, grid);
    }
  } else if (body.action === 'share') {
    // The walk to the person the will named, and the handing over (S4,
    // sessions 114–115). A person can move after the order was given, so the
    // goal is read afresh from that person's own position each step; a person
    // who is gone ends the errand instead of turning it into a gift to whoever
    // stands at the old place. The order is spent the moment the body gets
    // there: one mind asked for one meal, and a body that kept handing out food
    // because a sentence had once named somebody would be a rule nobody wrote.
    const named = body.shareOf ? bodies.find((other) => other.id === body.shareOf && !other.cause) : null;
    if (body.shareOf && !named) {
      // The person it was walking to is dead or gone: nothing to hand over.
      body.shareOf = null;
      body.intent = null;
      decide(world, body, tick, bodies, grid);
    } else {
      if (named) {
        body.goalX = named.x;
        body.goalY = named.y;
      }
      const gx = body.goalX ?? body.x;
      const gy = body.goalY ?? body.y;
      if (Math.hypot(gx - body.x, gy - body.y) > BODY.REACH_TILES) {
        moveToward(world, body, tick, dtMinutes, events, true);
        if (tick - body.lastDecision > BODY.TRAVEL_LIMIT_MINUTES) decide(world, body, tick, bodies, grid);
      } else {
        body.engaged = true;
        // A meal that was picked for this person is handed over first (S4,
        // session 117): the walk was made for the hands, and the store is not
        // opened for work it has already been done. A name that no longer
        // means a body going under receives nothing, which is the gift rule.
        const fromHand = named && body.handFor === named.id
          ? payFromHand(body, tick, named, Number.POSITIVE_INFINITY)
          : null;
        if (fromHand) events.push(fromHand);
        // A named person is obeyed on that person and no other; a place-only
        // order keeps the older rule (the emptiest mouth in reach there).
        const gift = fromHand ? null : giveFromStore(body, tick, bodies, body.shareOf ?? undefined);
        if (gift) events.push(gift);
        // Nothing is kept for a name that has recovered, and empty hands carry
        // no name: either way the hands are the body's own again.
        if (body.handFor === body.shareOf && (body.handKcal < BODY.SHARE_MIN_KCAL || !named || energyFraction(named) >= BODY.SHARE_RECEIVER_BELOW)) {
          body.handFor = null;
        }
        // Whether or not anybody there was failing, the errand is over: the
        // body weighs its own needs again from where it stands.
        body.shareOf = null;
        body.intent = null;
        decide(world, body, tick, bodies, grid);
      }
    }
  } else if (body.action === 'repay') {
    // The walk to the one it owes, and the wait while the hand-over pass pays
    // (S4, session 116). The creditor can move, so the goal is read afresh each
    // step from that body's own position. A creditor dead or gone, a body no
    // longer carrying anything, or a body that has itself fallen under the
    // floor all end the errand — nothing is chased and nothing is given from a
    // store. When within reach the body stays put and the post-step hand pass
    // (`exchange`) pays up to a share a step out of the hands; it leaves once
    // the hands are empty.
    const creditor = creditorOf(body, bodies);
    const carrying = Math.max(0, body.handKcal) >= BODY.SHARE_MIN_KCAL;
    // A creditor whose store has filled up since the decision cannot take the
    // meal, and standing beside it re-deciding would be a wait with no payment
    // in it: the errand ends and the body lives its own hour.
    const room = creditor ? glycogenCapacity(creditor) - creditor.energyKcal : 0;
    if (!creditor || !carrying || room < BODY.SHARE_MIN_KCAL || energyFraction(body) < BODY.SHARE_RECEIVER_BELOW) {
      decide(world, body, tick, bodies, grid);
    } else {
      body.goalX = creditor.x;
      body.goalY = creditor.y;
      if (Math.hypot(creditor.x - body.x, creditor.y - body.y) > BODY.REACH_TILES) {
        moveToward(world, body, tick, dtMinutes, events, true);
        if (tick - body.lastDecision > BODY.TRAVEL_LIMIT_MINUTES) decide(world, body, tick, bodies, grid);
      } else {
        body.engaged = true;
        if (tick >= body.actionUntil) decide(world, body, tick, bodies, grid);
      }
    }
  } else if (body.action === 'mourn') {
    // Standing by one of its own dead: the walk, the wait and the release are
    // one hold (`MOURN`). A mourner whose dead is gone — the air took the
    // record — decides again where it stands.
    const hold = body.mourn;
    const dead = hold ? bodies.find((other) => other.id === hold.of && other.cause) : undefined;
    if (!dead) {
      body.mourn = null;
      decide(world, body, tick, bodies, grid);
    } else if (Math.hypot(dead.x - body.x, dead.y - body.y) > MOURN_STAND_WITHIN) {
      const dx = body.x - dead.x;
      const dy = body.y - dead.y;
      const len = Math.hypot(dx, dy) || 1;
      body.goalX = dead.x + (dx / len) * MOURN.STAND_TILES;
      body.goalY = dead.y + (dy / len) * MOURN.STAND_TILES;
      moveToward(world, body, tick, dtMinutes, events, true);
      // A way it cannot walk is given up like any other: the ground is the ground.
      if (tick - body.lastDecision > BODY.TRAVEL_LIMIT_MINUTES) decide(world, body, tick, bodies, grid);
    } else {
      body.engaged = true;
      body.goalX = null;
      body.goalY = null;
      body.facing = facingToward(Math.atan2(dead.y - body.y, dead.x - body.x));
      if (tick >= body.actionUntil) decide(world, body, tick, bodies, grid);
    }
  } else if (body.action === 'build') {
    // The walk to the heap and the hours of lifting earth (session 124). The
    // work is accumulated in minutes of the body's own labour, never in steps:
    // a heap of nine tonnes is most of a day, and a body that stopped for water
    // comes back to the same heap with the same minutes already in it.
    const errand = body.raising;
    if (!errand) {
      decide(world, body, tick, bodies, grid);
    } else if (labourFails(body) && tick - body.lastDecision >= BODY.DECISION_MINUTES) {
      // The hands come down and the need is answered: the errand is not the
      // body's master (`labourFails`). Nothing is thrown away with it — the
      // minutes worked stay on the errand, and when the body is whole again the
      // heap is still there to be finished.
      decide(world, body, tick, bodies, grid);
    } else {
      body.goalX = errand.x;
      body.goalY = errand.y;
      if (Math.hypot(errand.x - body.x, errand.y - body.y) > STRUCTURE.REACH_TILES) {
        moveToward(world, body, tick, dtMinutes, events, true);
        if (tick - body.lastDecision > BODY.TRAVEL_LIMIT_MINUTES) {
          body.raising = null;
          decide(world, body, tick, bodies, grid);
        }
      } else {
        body.engaged = true;
        body.facing = facingToward(Math.atan2(errand.y - body.y, errand.x - body.x));
        const left = Math.max(0, errand.minutes - errand.worked);
        const done = Math.min(dtMinutes, left);
        if (done > 0) {
          errand.worked += done;
          // The load of lifting earth is the load of walking a distance with
          // it: the same book (`noteEffort`) that builds a body's lean mass,
          // so a body that raises heaps is a body that looks like it does.
          noteEffort(body, tick, STRUCTURE.WORK_LOAD_TILES * done);
        }
        if (errand.worked >= errand.minutes) events.push(...completeBuild(world, body, tick));
      }
    }
  } else if (body.action === 'wander' || body.action === 'settle') {
    // A body on its way to a place takes the way round a wall: the errand is
    // long and a river is not a reason to lose the band's ground.
    moveToward(world, body, tick, dtMinutes, events, body.action === 'settle');
    // A spell that ends inside a cohort slice waits for the next slice (D105);
    // a `settle` errand is not a free spell and keeps the body layer's clock.
    if (tick >= body.actionUntil && !(free && heldSpell())) decide(world, body, tick, bodies, grid);
  } else if (tick >= body.actionUntil && !(free && heldSpell())) {
    decide(world, body, tick, bodies, grid);
  }
  if (body.x !== wasX || body.y !== wasY) body.lastMoved = tick;
  /**
   * A body sent to a place: when it stands on it, the place is taken and the
   * world hands it to the band (the `camp` event). A body that cannot get
   * there gives the errand up after `CAMP.FOUNDING_LIMIT_MINUTES` — the band
   * keeps the place it has, and another ground is looked for later.
   */
  if (body.founding) {
    if (Math.hypot(body.founding.x - body.x, body.founding.y - body.y) <= CAMP.ARRIVE_TILES) {
      events.push({
        kind: 'camp',
        bodyId: body.id,
        severity: 0.5,
        data: {
          x: body.founding.x,
          y: body.founding.y,
          ofId: body.id,
          // Which errand this is: a ground looked for because the place was
          // failing, or the slow worn-ground errand that keeps the same people.
          because: body.intent?.action === 'settle' ? body.intent.because : null,
        },
      });
      body.founding = null;
      // The errand is over the minute the ground is reached: a body that kept
      // its `settle` intent would re-arm `founding` on its next decision and
      // arrive again every two minutes. Measured on seed 7 (session 161, run
      // 50198910594): two walkers of one band, each still holding its own
      // intent to a different ground, ping-ponged the whole place between the
      // two for three days — 2 591 foundings from one split.
      if (body.intent?.action === 'settle') body.intent = null;
    } else if (tick - body.founding.since > CAMP.FOUNDING_LIMIT_MINUTES) {
      body.founding = null;
      // A walker that cannot reach the ground gives the errand up — intent
      // and all — instead of keeping it alive until its own expiry.
      if (body.intent?.action === 'settle') body.intent = null;
      body.engaged = false;
      body.goalX = null;
      body.goalY = null;
      body.action = 'idle';
      body.actionUntil = tick;
    }
  }
}

/**
 * The air a cohort body feels on one body-layer window of a coarse slice.
 *
 * `environmentFor` reads the place — the tile, the canopy and windbreak of the
 * ground, the air of the hour, the fire on it — and that read is what the
 * cohort clock coarsens: the air is read where the body stands, once per tile
 * it stands on inside the slice. The sun costs a little arithmetic and no read
 * of the world, so it is refreshed every window: a body that works through
 * dawn feels the light arrive.
 */
function airFor(
  world: BodyWorld,
  body: Body,
  tick: number,
  cache: Map<string, BodyEnvironment>,
): BodyEnvironment {
  const key = `${Math.round(body.x)},${Math.round(body.y)}`;
  const known = cache.get(key);
  const sun = sunEphemeris(localMinutesAt(tick, body.x), latitudeAt(body.y));
  if (!known) {
    const env = environmentFor(world, body, tick);
    cache.set(key, env);
    return env;
  }
  return { ...known, daylight: daylightFactor(sun.altitude), sunAltitude: sun.altitude };
}

/**
 * One step of a whole band: physiology, action progress and movement. Returns
 * the physical events a person standing there would notice — a death, an injury.
 *
 * A slice is a length of **simulated time**, never a knob of the caller. The
 * body layer is honest at `BODY.MAX_STEP_MINUTES` — a body walks instead of
 * teleporting, and a decision fits inside the slice — so a longer slice is cut
 * into pieces of that length, in order, exactly as `stepBand` cuts a tick.
 * Without the cut the same seed lived a different life depending on how a
 * caller chose to chop the clock: a band stepped ten minutes at a time
 * conceived at day 110 on seed 20260101 where the world's own two-minute
 * slices conceive at day 21–25, so a test measured its own slicing and not the
 * people (session 123, the red `reproduction.test.ts`).
 */
export function stepBodies(world: BodyWorld, bodies: Body[], tick: number, dtMinutes: number): BodyEvent[] {
  if (dtMinutes > BODY.MAX_STEP_MINUTES) {
    const events: BodyEvent[] = [];
    // The world's clock starts at minute zero: a slice that reaches past it is
    // walked from the first minute that exists, not from a negative one.
    let at = Math.max(tick - dtMinutes, 0);
    while (tick - at > 1e-9) {
      const slice = Math.min(BODY.MAX_STEP_MINUTES, tick - at);
      at += slice;
      for (const e of stepSlice(world, bodies, at, slice)) events.push(e);
    }
    return events;
  }
  return stepSlice(world, bodies, tick, dtMinutes);
}

/**
 * One step of a cohort: the slice may be longer than `BODY.MAX_STEP_MINUTES`.
 *
 * A cohort is the people of a ground far from the world's current place (S7,
 * issue #13; `cohort.ts`), and the world lives them at a coarser clock than the
 * people around its current place — `COHORT.SLICE_MINUTES` instead of two
 * minutes. What coarsens is **when** the shared work of a step is done, never
 * **how** a minute of a body's life is lived (session 189, D103):
 *
 * - the shared passes of the step — crowding, the grid, nursing, transmission,
 *   carried orders, the spacing and hand-over passes — and each body's slow
 *   record (forgetting, growth, trials, a lifespan) run once per slice;
 * - inside the slice every body is stepped in windows of at most
 *   `BODY.MAX_STEP_MINUTES`, its physiology (`liveBody`) and then its action
 *   (`actBody`), so the temperature controller answers on the body layer's own
 *   clock, a walk to a bank or a patch arrives and works at its own minute, a
 *   working body completes its act and starts the next, and a walking body
 *   walks the same ground, tile for tile, as at full frequency;
 * - a free body — and a body the emergency would wake — decides once per
 *   slice, not every window (D105): the look at the same ground (a dry
 *   ground's water search) is paid once per slice, while a fire under the feet
 *   still breaks the spell at once;
 * - the air is read where the body stands (`airFor`): once per tile it stands
 *   on in the slice, the sun refreshed every window.
 *
 * `COHORT.ACTS_MAX` bounds the windows of one slice. The versions sessions 187
 * and 188 measured coarsened the life itself — work quantised to the slice,
 * then a whole slice of physiology in one explicit-Euler jump and a decision
 * delay up to one slice long — and the 20- and 40-minute arms died of
 * dehydration and thermal overshoot. The body layer's own `stepBodies` still
 * cuts every slice longer than two minutes for the people who live at full
 * frequency; that rule is unchanged.
 */
export function stepCohort(world: BodyWorld, bodies: Body[], tick: number, dtMinutes: number): BodyEvent[] {
  if (dtMinutes <= BODY.MAX_STEP_MINUTES) return stepSlice(world, bodies, tick, dtMinutes);
  return stepSlice(world, bodies, tick, dtMinutes, true);
}

/**
 * One slice of a band's life, at most `BODY.MAX_STEP_MINUTES` long — or, with
 * `coarse`, a cohort's slice lived in body-layer windows (see `stepCohort`).
 */
function stepSlice(
  world: BodyWorld,
  bodies: Body[],
  tick: number,
  dtMinutes: number,
  coarse = false,
): BodyEvent[] {
  // The minute the senses are read at. A scar regrows with it, so a body that
  // forages on ground that burnt a month ago finds it green again.
  world.now = tick;
  // Who is close enough to exchange heat with whom, computed once for the step:
  // the huddle counts it, and the bond is credited with the share that came from
  // each of those bodies.
  const sharers = updateCrowding(bodies);
  const events: BodyEvent[] = [];
  // Where everybody is, once per step: looking and spacing both query it, and
  // rebuilding it per body would be the cost of a city squared.
  // The dead are in it too: a body on the ground is something the eyes read.
  const grid = new BodyGrid<Body>(BODY.PERCEPTION_CELL_TILES);
  for (const body of bodies) grid.add(body);
  // A child eats before it walks: the milk is what the step is paid with, and a
  // mother pays it from her own store.
  nurse(bodies, tick, dtMinutes);
  // What one mind shows another, once the bodies are where they are. A record
  // that changes hands is a copy with its own trials and no evidence — see
  // `transmit.ts` — and it is the only way knowledge outlives the body that
  // worked it out.
  for (const learned of transmissions(bodies, tick, dtMinutes)) {
    // A rule and a word are two different things that can change hands, and the
    // chronicle says which one did: a lesson can give somebody the trick, the
    // name, or both.
    if (learned.technique) {
      events.push({
        kind: 'technique',
        bodyId: learned.to,
        severity: 0.28,
        data: {
          state: 'learned',
          mode: learned.mode,
          from: learned.from,
          ruleId: learned.technique.rule.id,
          conceptId: learned.technique.concept.id,
          signature: learned.signature,
          word: learned.word?.lexeme.word ?? '',
          kind: learned.word?.lexeme.kind ?? '',
          fidelity: round(learned.fidelity, 3),
          wordFidelity: learned.word ? round(learned.word.fidelity, 3) : 0,
          labelLost: learned.labelLost,
          // Where the lesson happened, not where the idea was first thought:
          // a copy is an event of this place, and the chronicle sends a reader
          // there. The rule's own origin place is on the record it copied.
          x: round(learned.place.x, 1),
          y: round(learned.place.y, 1),
        },
      });
    }
    if (learned.word) {
      events.push({
        kind: 'word',
        bodyId: learned.to,
        severity: 0.2,
        data: {
          state: 'learned',
          word: learned.word.lexeme.word,
          kind: learned.word.lexeme.kind,
          signature: learned.signature,
          from: learned.from,
          mode: learned.mode,
          fidelity: round(learned.word.fidelity, 3),
          // The place the word was said, not the place the word was made: a
          // name travelling is an event of the ground it crossed.
          x: round(learned.place.x, 1),
          y: round(learned.place.y, 1),
        },
      });
    }
  }
  // A decision is a thing done, and doing it is visible: a body that sees the
  // people who decided walk somewhere for the same reason falls in with them,
  // and can be followed in turn (`carry.ts`). This is how an order taken by a
  // group reaches bodies that were not there — no word, no messenger, no rank.
  for (const told of carriedDecisions(bodies, tick)) {
    /**
     * Falling in with an order is taking part in it: a body that saw its people
     * head for the same bank for the same reason remembers the bank (S4). That
     * is how a practice spreads through a band — not by being announced, but by
     * being done where somebody else could see it — and it is the same channel
     * the order travelled on, one hand at a time.
     */
    if (told.need) {
      for (const id of told.to) {
        const joiner = bodies.find((b) => b.id === id);
        if (!joiner || joiner.cause) continue;
        const noted = notePractice(joiner.practices ?? [], {
          need: told.need as FactKey,
          action: told.action,
          x: told.x,
          y: told.y,
          tick,
        });
        joiner.practices = noted.practices;
        if (noted.born) {
          const practice = noted.practices.find((p) => p.need === told.need && p.action === told.action)!;
          events.push({
            kind: 'norm',
            bodyId: joiner.id,
            severity: 0.22,
            data: {
              state: 'joined',
              need: practice.need,
              action: practice.action,
              times: practice.times,
              x: round(practice.x, 1),
              y: round(practice.y, 1),
              by: told.by,
              hops: told.hops,
            },
          });
        }
      }
    }
    // Being handed an order is not following it: the standing a body earns is
    // credited after the whole band has acted, and only for the bodies that
    // actually went where the order pointed (see the pass at the end of this
    // function). A hand that merely heard is still nobody's follower.
    events.push({
      kind: 'collective',
      bodyId: told.to[0],
      severity: 0.18,
      data: {
        state: 'carried',
        by: told.by,
        to: told.to,
        need: told.need ?? '',
        action: told.action,
        x: round(told.x, 1),
        y: round(told.y, 1),
        hops: told.hops,
        size: told.sharedBy,
        until: round(told.until, 1),
      },
    });
  }
  // The dead give the air back what they borrowed. It is one pass over the
  // bodies that have stopped, at the same pace as the physiology of the ones
  // that have not: a corpse is not an event of the chronicle, it is a state of
  // the ground, and it changes as slowly as the ground does.
  for (const body of bodies) {
    if (!body.cause) continue;
    const air = environmentFor(world, body, tick);
    body.decay = decayAfter(body.decay ?? 0, air, dtMinutes);
  }
  // Who is still here to be counted as a follower. A person who died is not
  // following anybody, whatever the clock says: the standing a body holds is a
  // headcount of the living, and a dead follower is dropped at the next pass
  // without waiting for the month to run out.
  const living = new Set(bodies.filter((b) => !b.cause).map((b) => b.id));
  if (coarse) {
    /**
     * A cohort's slice, lived at the body layer's own minutes (S7, issue #13;
     * session 189, D103).
     *
     * The cohort clock coarsens *when* a distant ground is asked — the shared
     * passes of the step (crowding, the grid, nursing, transmission, carried
     * orders, the spacing and hand-over passes) and each body's slow record
     * (forgetting, growth, trials) run once per slice — never *how* one minute
     * of a body's life is lived. Inside the slice every body is stepped in
     * windows of at most `BODY.MAX_STEP_MINUTES`, each window its physiology
     * and then its action (`slowBody`, `liveBody`, `actBody`), so:
     *
     * - the temperature controller answers on the body layer's own clock: the
     *   40-minute explicit-Euler jump that killed 9 of 18 on seed 7 is gone;
     * - a body that walks to a bank or a patch inside the slice arrives, works
     *   and drinks at its own minute instead of being judged over the whole
     *   slice before it moved;
     * - a free body — and a body an emergency would wake — decides once per
     *   slice (D105), not every two minutes: the repeated look at the same
     *   ground is paid once per slice, while a fire under the feet still
     *   breaks the spell at once;
     * - a walking body walks the ground the body layer walks, tile for tile,
     *   and an arrival falls at the window it really happens in.
     *
     * The air is read where the body stands (`airFor`): once per tile it
     * stands on in the slice, the sun refreshed every window. `COHORT.ACTS_MAX`
     * bounds the windows of one slice — a loop guard, never a cap on the world.
     */
    for (const body of bodies) {
      if (body.cause) continue;
      if (!slowBody(world, body, tick, events, living)) continue;
      settleBody(world, body, tick, events);
    }
    const air = new Map<string, BodyEnvironment>();
    // The minute the slice opened: a body that has already decided since then
    // keeps its spell to the slice's end (D105), so the free decision and the
    // ember of an emergency are paid once per slice and not every window.
    const opened = Math.max(tick - dtMinutes, 0);
    let from = opened;
    let guard = 0;
    while (tick - from > 1e-9) {
      // A malformed state (a slice far beyond any documented clock) must not
      // spin the tick: the guard ends the loop and the slice ends where it got.
      if (guard++ >= COHORT.ACTS_MAX) break;
      const step = Math.min(BODY.MAX_STEP_MINUTES, tick - from);
      const at = from + step;
      world.now = at;
      // Who stands where, once per window — the body layer builds the grid at
      // the same minute it hands its bodies their senses at full frequency.
      const windowGrid = new BodyGrid<Body>(BODY.PERCEPTION_CELL_TILES);
      for (const body of bodies) windowGrid.add(body);
      for (const body of bodies) {
        if (body.cause) continue;
        const env = airFor(world, body, at, air);
        if (!liveBody(world, body, at, step, env, events, sharers, bodies)) continue;
        // A body that cannot walk does not decide and does not wander: it is
        // in the arms that carry it (see `carry`, which runs after the step).
        if (body.carriedBy) continue;
        actBody(world, body, at, step, events, bodies, windowGrid, opened);
      }
      from = at;
    }
    world.now = tick;
  } else {
    for (const body of bodies) {
      if (body.cause) continue;
      if (!slowBody(world, body, tick, events, living)) continue;
      const env = environmentFor(world, body, tick);
      if (!liveBody(world, body, tick, dtMinutes, env, events, sharers, bodies)) continue;
      settleBody(world, body, tick, events);
      // A body that cannot walk does not decide and does not wander: it is in the
      // arms that carry it (see `carry`, which runs after the step).
      if (body.carriedBy) continue;
      actBody(world, body, tick, dtMinutes, events, bodies, grid);
    }
  }
  /**
   * A follower is a person who actually went where the lead pointed (S4,
   * `lead.ts`).
   *
   * `carry.ts` hands an order to every body that sees it happen and holds no
   * plan of its own, but being handed an order is not following it: the body
   * layer only *adopts* the shared place when its own reflex was about to take
   * that action and the ground can be walked to (`sharedSpot`). So the standing a
   * carrier earns is credited here, after the whole band has acted, and only for
   * a body whose own step took the order's action and place. One person is one
   * follower however many steps it walks behind the same order: the intent is
   * marked, and only a new order can count that person again.
   */
  for (const body of bodies) {
    if (body.cause || body.carriedBy) continue;
    const order = body.intent;
    if (!order || order.credited || !order.carriedBy || !order.sharedBy) continue;
    if (order.x == null || order.y == null || tick > order.until) continue;
    if (body.action !== order.action) continue;
    if (body.goalX !== Math.round(order.x) || body.goalY !== Math.round(order.y)) continue;
    const carrier = bodies.find((b) => b.id === order.carriedBy);
    if (!carrier || carrier.cause) continue;
    order.credited = true;
    carrier.standing = noteFollow(carrier.standing, [body.id], tick);
  }
  /**
   * A death is answered by the people who knew the dead, and the chronicle says
   * so once.
   *
   * The first body to come and stand by the one who died writes the line; the
   * ones who join it are on the map and in their own state, and a chronicle that
   * told every mourner would be a list of the living, not the record of a death.
   * The gate is `mournedAt` on the dead record: one death, one line, whatever
   * the size of the band, and a world reloaded mid-mourning does not write it
   * twice.
   */
  for (const dead of bodies) {
    if (!dead.cause || dead.mournedAt != null) continue;
    const mourner = bodies.find((other) => other.mourn && other.mourn.of === dead.id);
    if (!mourner) continue;
    dead.mournedAt = tick;
    events.push({
      kind: 'mourn',
      bodyId: mourner.id,
      severity: 0.3,
      data: {
        // The field is `deadId` and not `of` because it holds a person: the
        // chronicle resolves `…Id` fields to the name the world gave, and a
        // reader must never be shown the engine's key where a name exists.
        deadId: dead.id,
        cause: dead.cause,
        ageYears: round((tick - dead.bornAt) / WORLD.MINUTES_PER_YEAR, 2),
        x: round(dead.x, 1),
        y: round(dead.y, 1),
        level: dead.level,
      },
    });
  }
  // Last, and only once for the whole band: a birth appends a body, and a body
  // appended while the loop above is walking the array would be stepped twice.
  reproduce(world, bodies, tick, events);
  carry(bodies, tick);
  /**
   * An expectation is read once an hour (S4): who keeps a shared practice
   * together, and who a body expected there. It runs after everybody has moved
   * and before spacing, so a body is judged where it actually stands at the end
   * of the step, and it never runs twice for the same minute.
   */
  if (dtMinutes > 0 && (dtMinutes >= NORM.EXPECT_MINUTES
    || Math.floor(tick / NORM.EXPECT_MINUTES) !== Math.floor((tick - dtMinutes) / NORM.EXPECT_MINUTES))) {
    events.push(...applyPractices(world, bodies, tick));
  }
  // Bodies occupy volume: two of them cannot stand in the same place. This runs
  // after everybody has moved, so a step never puts a body inside another one.
  resolveSpacing(world, bodies, tick);
  /**
   * A meal carried for a debt is handed over where the two actually meet (S4,
   * session 113).
   *
   * A debt used to be payable only at the patch it was picked on: the picker had
   * to owe the body standing beside it at that minute. Now what is owed travels
   * in the hands, so the account is settled wherever the two are — after the
   * whole band has moved and been spaced, so a body pays from the ground it
   * stands on and the two cannot disagree about where that is. It is a share
   * and not a store: `SHARE_MAX_KCAL` per step at most, never more than is owed,
   * never more than the creditor's store can hold, and `exchange` is what moves
   * it, so what leaves the account is exactly the matter that reached the mouth.
   * The meal is the debtor's own, not a handful divided at a patch, so it is not
   * in competition with a hungrier body standing by: the only limits are what
   * is owed, what the creditor's store can hold, and a share per step.
   */
  for (const body of bodies) {
    if (body.cause || body.carriedBy) continue;
    // Empty hands carry no name: a meal that was picked for somebody and is
    // gone (eaten, handed over at the patch) leaves nothing to be kept for them.
    // The exception is the hands that are still gathering it: the name is put on
    // them before the handful exists, and dropping it there would make the pick
    // a promise to nobody (`gatheringFor`).
    if (body.handFor && body.handKcal < BODY.SHARE_MIN_KCAL && !gatheringFor(body)) body.handFor = null;
    const hand = Math.max(0, body.handKcal);
    if (hand < BODY.SHARE_MIN_KCAL) continue;
    // The person a meal was picked for comes first (S4, session 117); a name
    // that no longer means a living body going under is not a claim on the
    // hands, so it is dropped and the account is served as before.
    let named: Body | null = null;
    if (body.handFor) {
      named = bodies.find((other) => other.id === body.handFor && !other.cause && !other.carriedBy) ?? null;
      if (!named || energyFraction(named) >= BODY.SHARE_RECEIVER_BELOW) {
        body.handFor = null;
        named = null;
      }
    }
    const creditor = named ? null : creditorOf(body, bodies);
    const eater = named ?? creditor;
    if (!eater) continue;
    if (Math.hypot(eater.x - body.x, eater.y - body.y) > BODY.SHARE_REACH_TILES) continue;
    const owed = named ? Number.POSITIVE_INFINITY : Math.max(0, body.bonds[eater.id].debtKcal);
    const event = payFromHand(body, tick, eater, owed);
    if (event) events.push(event);
  }
  /**
   * What a body keeps beyond its own need is given to a body going under (S6,
   * issue #11).
   *
   * It runs after the whole band has been spaced, like the hand-over pass and for
   * the same reason: a gift goes to the body actually standing in reach at the end
   * of the step, not to one that was there when the giver decided. The giver is
   * not failing and never dips below `STORE.GIVE_ABOVE` of what it can carry — a
   * surplus is what is above the part a body lives on — and the eater is the
   * emptiest failing stomach in reach. Nothing here was ordered by a mind: it is
   * the first exchange the world has that a *surplus* caused, and the only one
   * that could not exist before this unit, because before it the surplus of the
   * world was destroyed.
   */
  for (const body of bodies) {
    if (body.cause || body.carriedBy) continue;
    const kept = Math.max(0, body.storeKcal);
    if (kept < STORE.GIVE_ABOVE * STORE.MAX_KCAL) continue;
    // A body under its own appetite eats first, whatever it has kept.
    if (energyFraction(body) < appetiteBelow(body)) continue;
    const event = giveFromSurplus(body, tick, bodies);
    if (event) events.push(event);
  }
  /**
   * The policy takes its step once the whole band has acted, never in the middle
   * of a decision: a body proposes with the weights of the minute it decided, and
   * the step is a function of the outcomes of the minutes that ended. It is one
   * step per `POLICY.TRAIN_EVERY_MINUTES`, local, deterministic and journaled,
   * and nothing in the world waits for it.
   */
  if (bodies.length) world.trainIfDue(tick, bodies);
  return events;
}

/** The child of this body that still draws its food from it, nearest first. */
function nearestChild(bodies: Body[], parent: Body, tick: number): Body | null {
  let near: Body | null = null;
  let nearD = Infinity;
  for (const other of bodies) {
    if (other.cause || other.motherId !== parent.id) continue;
    if (other.carriedBy) continue;
    if (ageDaysAt(other, tick) > BODY.WEAN_DAYS) continue;
    const d = Math.hypot(other.x - parent.x, other.y - parent.y);
    if (d < nearD && d <= BODY.CRY_HEAR_TILES) {
      nearD = d;
      near = other;
    }
  }
  return near;
}

/**
 * Two bodies cannot share the ground.
 *
 * The push is physical: bodies have volume and the closer two of them are, the
 * more they are inside each other. Each pair closer than `PERSONAL_SPACE_TILES`
 * is separated to exactly that distance, half each, and the move obeys the same
 * rules as walking (no deep water, no cliff face) — a body is never pushed into
 * a lake to make room. It is what keeps a band a group of people on the map
 * instead of one silhouette, and it changes nothing about their needs.
 */
function resolveSpacing(world: BodyWorld, bodies: Body[], tick: number): void {
  // A grid of its own: spacing asks about a metre, looking asks about a valley.
  const grid = new BodyGrid<Body>(BODY.GRID_CELL_TILES);
  for (const body of bodies) if (!body.cause && !body.carriedBy) grid.add(body);
  // A body that has learned to fear another gives it more room: the one visible
  // effect of a grudge, and it is a distance on the map, not a label in a panel.
  const widest = BODY.PERSONAL_SPACE_TILES * (1 + BODY.BOND_FEAR_SPACE);
  for (const body of bodies) {
    if (body.cause || body.carriedBy) continue;
    for (const other of grid.around(body.x, body.y, widest)) {
      if (other === body || other.cause || other.carriedBy) continue;
      // One resolution per pair, in an order that does not depend on the array:
      // the band can be reordered by a birth, the ids cannot.
      if (other.id < body.id) continue;
      const dx = other.x - body.x;
      const dy = other.y - body.y;
      const d = Math.hypot(dx, dy);
      const space = roomBetween(body, other.id, other, body.id);
      if (d >= space) continue;
      let ux: number;
      let uy: number;
      if (d < 1e-6) {
        // Exactly on top of each other: which way they part is a draw from their
        // own identities, so the push is deterministic and not a coin toss.
        const a = (hashId(body.id) % 6283) / 1000;
        ux = Math.cos(a);
        uy = Math.sin(a);
      } else {
        ux = dx / d;
        uy = dy / d;
      }
      const push = (space - d) / 2;
      if (shiftGround(world, body, -ux * push, -uy * push)) body.lastMoved = tick;
      if (shiftGround(world, other, ux * push, uy * push)) other.lastMoved = tick;
      // A body that is *going* somewhere and is pushed off its own heading has
      // been obstructed, and an obstructed way is the only harm one body does
      // another at t=0. A shove along the way, or a shove of a body that was
      // standing still, is two people touching: it teaches nothing.
      if (push >= BODY.BOND_BLOCK_MIN_TILES) {
        const refused = (a: Body, b: Body, awayX: number, awayY: number): void => {
          const gx = (a.goalX ?? a.x) - a.x;
          const gy = (a.goalY ?? a.y) - a.y;
          const travel = Math.hypot(gx, gy);
          if (a.engaged || travel < 1) return;
          const opposed = -((awayX * gx) + (awayY * gy)) / travel;
          if (opposed <= 0.5) return;
          // What is learned is that the way was blocked, not by how many
          // centimetres: a body on its way somewhere was put aside by that one.
          blocked(a, b.id, clamp((opposed - 0.5) * 2, 0, 1), tick);
        };
        refused(body, other, -ux, -uy);
        refused(other, body, ux, uy);
      }
    }
  }
}

/** Move a body a short way over the ground, if the ground allows it. */
function shiftGround(world: BodyWorld, body: Body, dx: number, dy: number): boolean {
  if (dx === 0 && dy === 0) return false;
  const here = world.tile(Math.round(body.x), Math.round(body.y));
  const nx = body.x + dx;
  const ny = body.y + dy;
  const next = world.tile(Math.round(nx), Math.round(ny));
  if (!canStep(here, next)) return false;
  body.x = nx;
  body.y = ny;
  body.level = levelOfHeight(next.height);
  return true;
}

function deathEvent(body: Body, tick: number, cause: NonNullable<Body['cause']>): BodyEvent {
  return {
    kind: 'death',
    bodyId: body.id,
    severity: clamp(1 - body.health, 0, 1),
    data: {
      cause,
      ageYears: round((tick - body.bornAt) / WORLD.MINUTES_PER_YEAR, 2),
      x: round(body.x, 1),
      y: round(body.y, 1),
      level: body.level,
      coreC: round(body.coreC, 1),
      water: round(waterFraction(body), 3),
      energy: round(energyFraction(body), 3),
    },
  };
}

/**
 * How much of a dead body the air has taken back after `dtMinutes`.
 *
 * One rate, three things the air decides: warmth speeds it (Q10), water speeds
 * it, frost stops it. It is a *rate*, integrated over the simulated minutes that
 * passed, so a replay decays the same body by the same amount and the state hash
 * covers it — and so a body left in a cold winter lasts the season it should.
 *
 * `decay` is what the caller had; the answer is clamped to 1, where nothing of
 * the body is left to see or to draw.
 */
export function decayAfter(
  decay: number,
  env: { airC: number; wetness: number },
  dtMinutes: number,
): number {
  const warmth = Math.pow(DECAY.Q10, (env.airC - DECAY.REFERENCE_C) / 10);
  const water = 1 + DECAY.MOISTURE_GAIN * Math.max(0, Math.min(1, env.wetness));
  // Frozen ground keeps what fell on it: below the frost line the rate is the
  // slow one, not zero — nothing in a world is exactly still.
  const frost = env.airC < 0 ? DECAY.FROST_SLOW : 1;
  const perDay = DECAY.RATE_PER_DAY * warmth * water * frost;
  // Clamped at both ends: the rate describes how much of a body is left, and a
  // value outside 0..1 is not a body (a negative hour, a stale snapshot).
  return Math.min(1, Math.max(0, decay + (perDay * dtMinutes) / WORLD.MINUTES_PER_DAY));
}

/** Growth: a human reaches adult height around sixteen and does not shrink. */
export function heightForAge(sex: Sex, ageYears: number, adultHeight: number): number {
  const t = clamp(ageYears / BODY.ADULT_AGE_YEARS, 0, 1);
  // A fast infant curve and a slower adolescent one, continuous at both ends.
  const growth = 0.3 + 0.7 * (t < 0.35
    ? Math.pow(t / 0.35, 0.7) * 0.62
    : 0.62 + 0.38 * Math.pow((t - 0.35) / 0.65, 0.85));
  return Math.max(BODY.HEIGHT_AT_BIRTH_M, adultHeight * growth);
}

/**
 * Mass of a body that stands at `heightM` and will stand at `adultHeightM`.
 *
 * A growing body is not a scaled photograph of its adult self: it is thinner,
 * and it starts at the mass it is born with. The curve is the allometric one
 * (mass ∝ height^2.2), so a child of a metre weighs what a child of a metre
 * weighs — which is what makes its 40 % of skin per kilo the thing that chills
 * it, and what the thermoregulation already reads.
 *
 * `build` is the frame the individual inherited — the same one the sprite and
 * the mass share. It belongs to the *adult* mass the body is heading for, not
 * to the mass it is born with: a newborn is a newborn whatever its frame, and
 * leaving the factor out of the recompute (as this function's callers did until
 * session 33) made a body lose or gain up to 10 % of its mass on its first tick.
 */
export function massForHeight(heightM: number, adultHeightM: number, adultMassKg: number, build = 1): number {
  const span = adultHeightM - BODY.HEIGHT_AT_BIRTH_M;
  const t = span > 1e-6 ? clamp((heightM - BODY.HEIGHT_AT_BIRTH_M) / span, 0, 1) : 1;
  return BODY.MASS_AT_BIRTH_KG + (adultMassKg * build - BODY.MASS_AT_BIRTH_KG) * Math.pow(t, BODY.MASS_HEIGHT_EXPONENT);
}

/** A body's age in simulated years, at this minute of the world. */
export function ageYearsAt(body: Body, tick: number): number {
  return (tick - body.bornAt) / WORLD.MINUTES_PER_YEAR;
}

/** A body's age in simulated days, at this minute: the clock of an infant. */
export function ageDaysAt(body: Body, tick: number): number {
  return (tick - body.bornAt) / WORLD.MINUTES_PER_DAY;
}

/**
 * Where a female body is in her ovarian cycle, in days. The cycle is counted
 * from the body's own birth, so it is a property of the individual and not of a
 * calendar — and two women in the same band are never in step.
 */
export function cycleDay(body: Body, tick: number): number {
  const days = (tick - body.bornAt) / WORLD.MINUTES_PER_DAY;
  return ((days % BODY.CYCLE_DAYS) + BODY.CYCLE_DAYS) % BODY.CYCLE_DAYS;
}

/** Whether a body is inside the window in which an ovum is viable. */
export function inFertileWindow(body: Body, tick: number): boolean {
  if (body.sex !== 'female') return false;
  const day = cycleDay(body, tick);
  return day >= BODY.OVULATION_DAY - BODY.OVULUM_VIABLE_DAYS && day <= BODY.OVULATION_DAY + BODY.OVULUM_VIABLE_DAYS;
}

/**
 * When the nursing that a body's `nursingUntil` records began: the weaning date
 * the record holds, minus the weaning age it was written with. It is derived and
 * never stored, because the date is what the world keeps and the birth is what
 * the date means.
 */
export function nursedSince(body: Body): number | null {
  if (body.nursingUntil == null) return null;
  return body.nursingUntil - BODY.WEAN_DAYS * WORLD.MINUTES_PER_DAY;
}

/**
 * Whether the amenorrhoea of a nursing body is over — read from her own body.
 *
 * A body that is not nursing is not amenorrhoeic. A nursing body's cycle returns
 * when the weaning comes (no more suckling) **or** when two things are true at
 * once: `AMENORRHOEA_MIN_DAYS` of nursing have passed and her fat reserve has
 * come back above `AMENORRHOEA_RESERVE`. The second half is why this is a
 * physiological state and not a calendar: a body in energy deficit does not
 * ovulate however long it nurses, so a band's food decides the interval and the
 * constant is only its floor.
 */
export function amenorrhoeaOver(body: Body, tick: number): boolean {
  if (body.nursingUntil == null) return true;
  if (tick >= body.nursingUntil) return true;
  const since = nursedSince(body);
  if (since == null) return true;
  if (tick - since < BODY.AMENORRHOEA_MIN_DAYS * WORLD.MINUTES_PER_DAY) return false;
  return reserveFraction(body) >= BODY.AMENORRHOEA_RESERVE;
}

/**
 * Whether a body could conceive or father a child *now*. It is derived, never
 * stored: age, health, reserve, an existing pregnancy and the body's own
 * lactational amenorrhoea are the whole rule. Nothing here knows about a pair, a
 * bond or a permission, because the world does not have them yet.
 */
export function fertileNow(body: Body, tick: number): boolean {
  if (body.cause || body.pregnant) return false;
  const age = ageYearsAt(body, tick);
  if (age < BODY.FERTILE_FROM_YEARS || age > BODY.FERTILE_TO_YEARS) return false;
  if (body.health < BODY.CONCEPTION_MIN_HEALTH) return false;
  if (body.sex === 'female') {
    if (reserveFraction(body) < BODY.CONCEPTION_MIN_RESERVE) return false;
    if (!amenorrhoeaOver(body, tick)) return false;
  }
  return true;
}

/** Pay a metabolic cost from the glycogen store and then from the fat. */
function spendEnergy(body: Body, kcal: number): number {
  const paid = Math.min(kcal, body.energyKcal + body.fatKcal);
  if (body.energyKcal >= paid) {
    body.energyKcal -= paid;
  } else {
    body.fatKcal = Math.max(0, body.fatKcal - (paid - body.energyKcal));
    body.energyKcal = 0;
  }
  return paid;
}

/** A child's tone, one step either way now and then: skin and hair are inherited. */
function inheritTone(parent: number, draw: number, steps = 4): number {
  const shift = draw < 0.08 ? -1 : draw > 0.92 ? 1 : 0;
  return ((parent + shift) % steps + steps) % steps;
}

/**
 * A body is born. Its stature, its mass, its build and its temperament are drawn
 * from both parents with a regression toward the mean (a very tall pair tends to
 * have tall children, not taller ones every generation) and a spread of its own;
 * its sex, its tonality and its lifespan are its own draw. Nothing is authored:
 * a child is a body like every other, with a mother and a past.
 *
 * The id carries the lineage — `mother.bornAt` and the minute of the birth — so
 * a world that has lived for centuries can still say whose child a person is by
 * reading the record, without a table of names.
 */
function makeChild(seed: number, mother: Body, father: Body | null, tick: number): Body {
  const id = `${mother.id}.${Math.round(tick)}`;
  const r = (n: number): number => hash4(seed ^ 0x5e2211, hashId(id), n, 11);
  const sex: Sex = r(1) < 0.5 ? 'female' : 'male';
  const fatherHeight = father ? father.adultHeightM : mother.adultHeightM + (BODY.ADULT_HEIGHT_M.male - BODY.ADULT_HEIGHT_M.female);
  const midHeight = (mother.adultHeightM + fatherHeight) / 2;
  const sexShift = BODY.ADULT_HEIGHT_M[sex] - (BODY.ADULT_HEIGHT_M.female + BODY.ADULT_HEIGHT_M.male) / 2;
  const meanHeight = (midHeight + sexShift) * (1 - BODY.INHERIT_REGRESSION) + BODY.ADULT_HEIGHT_M[sex] * BODY.INHERIT_REGRESSION;
  const adultHeightM = clamp(
    meanHeight + (r(2) - 0.5) * 2 * BODY.INHERIT_HEIGHT_SPREAD_M,
    BODY.ADULT_HEIGHT_M.female - 0.24,
    BODY.ADULT_HEIGHT_M.male + 0.24,
  );
  const fatherMass = father ? father.adultMassKg : mother.adultMassKg + (BODY.ADULT_MASS_KG.male - BODY.ADULT_MASS_KG.female);
  const midMass = (mother.adultMassKg + fatherMass) / 2;
  const massShift = BODY.ADULT_MASS_KG[sex] - (BODY.ADULT_MASS_KG.female + BODY.ADULT_MASS_KG.male) / 2;
  const meanMass = (midMass + massShift) * (1 - BODY.INHERIT_REGRESSION) + BODY.ADULT_MASS_KG[sex] * BODY.INHERIT_REGRESSION;
  const adultMassKg = Math.max(28, meanMass + (r(3) - 0.5) * 2 * BODY.INHERIT_MASS_SPREAD_KG);
  const build = clamp((mother.build + (father ? father.build : mother.build)) / 2 + (r(4) - 0.5) * 0.16, 0.82, 1.2);
  const midLegs = (mother.legRatio + (father ? father.legRatio : mother.legRatio)) / 2;
  const tone = r(5) < 0.5 ? mother : father ?? mother;
  const lifespan = (BODY.LIFESPAN_YEARS.min + r(6) * (BODY.LIFESPAN_YEARS.max - BODY.LIFESPAN_YEARS.min)) * WORLD.MINUTES_PER_YEAR;
  // A body is born on the growth law's own first point, not on a constant that
  // merely floors it. `HEIGHT_AT_BIRTH_M` is that floor, while the law's value at
  // age zero is 0.3 × the adult height — a centimetre or two above it. A newborn
  // that started at the floor therefore jumped onto the curve on its first
  // three-minute step (session 140): a discontinuity in the one quantity every
  // other one is derived from. Its mass comes out of the same law, so height and
  // mass agree from the first minute.
  const birthHeightM = heightForAge(sex, 0, adultHeightM);
  const birthMassKg = massForHeight(birthHeightM, adultHeightM, adultMassKg, build);
  return {
    id,
    // Nobody is born with a name: the people around it name it, and until then
    // the world says so instead of inventing one.
    name: null,
    // A child is born on its mother's ground, and holds her place until it is
    // old enough to walk to another one.
    campId: mother.campId,
    // And it is born into its mother's people: a parting is not something a
    // child does before it can walk.
    peopleId: mother.peopleId,
    founding: null,
    x: mother.x,
    y: mother.y,
    level: mother.level,
    sex,
    bornAt: tick,
    lifespan,
    adultHeightM,
    adultMassKg,
    heightM: birthHeightM,
    massKg: birthMassKg,
    pregnant: null,
    motherId: mother.id,
    carriedBy: mother.id,
    nursingUntil: null,
    energyKcal: glycogenCapacityForMass(birthMassKg),
    fatKcal: fatCapacityForMass(birthMassKg) * 0.5,
    // A newborn holds no food: nobody has picked anything for it yet, and
    // nothing has been kept beside it (S6).
    handKcal: 0,
    storeKcal: 0,
    storeSpoiledKcal: 0,
    waterL: waterCapacityForMass(birthMassKg) * 0.9,
    coreC: BODY.TARGET_CORE_C,
    fatigue: 0,
    health: 1,
    injury: 0,
    crowding: 0,
    // Nobody is born having paid for the wind: the measure starts at zero and the
    // physiology fills it in.
    windKcal: 0,
    skin: inheritTone(tone.skin, r(7)),
    hair: inheritTone(tone.hair, r(8)),
    hairStyle: r(9) < 0.5 ? tone.hairStyle : Math.floor(r(10) * 3),
    build,
    // A child inherits its parents' skeleton and is not a copy of either: the
    // spread is wide enough that siblings grow into visibly different adults.
    // Its fat and its muscle it will earn.
    activity: 0.2,
    walked: 0,
    walkDay: Math.floor(tick / WORLD.MINUTES_PER_DAY),
    legRatio: clamp(midLegs + (r(26) - 0.5) * 0.06, 0.42, 0.56),
    posture: 0,
    // Temperament is inherited in part and drawn in part: two siblings in the
    // same band are recognisable as siblings and never as the same person.
    caution: clamp((mother.caution + (father ? father.caution : mother.caution)) / 2 + (r(11) - 0.5) * 2 * BODY.INHERIT_TRAIT_SPREAD, 0, 1),
    endurance: clamp((mother.endurance + (father ? father.endurance : mother.endurance)) / 2 + (r(12) - 0.5) * 2 * BODY.INHERIT_TRAIT_SPREAD, 0, 1),
    bearing: r(13) * Math.PI * 2,
    // A newborn has perceived nothing yet: the first look is the first decision.
    aware: [],
    // Nobody is born knowing anybody: the bond to its mother is made by the milk
    // she gives, not declared at the birth.
    bonds: {},
    distress: 0,
    fear: 0,
    intent: null,
    // No share errand: a newborn has no mind's order to carry to anybody.
    shareOf: null,
    // And nothing picked for anybody: its hands are empty.
    handFor: null,
    // Nothing is inherited but a body: what a mind works out is not in the
    // blood, and this one has worked nothing out yet.
    techniques: [],
    lexicon: [],
    practices: [],
    // Nobody is born practised at anything, and the band at t=0 has repeated
    // no act yet: the first record is one the body earns (S6).
    skills: [],
    standing: null,
    effects: [],
    baselines: {},
    // A mind that has lived nothing: no proposal pending, nothing measured. It
    // starts learning from the first quiet hour it takes.
    policy: newBodyPolicy(),
    action: 'idle',
    engaged: false,
    actionUntil: tick,
    goalX: null,
    goalY: null,
    // Nobody is raising anything yet: a heap is an errand a body takes on. A
    // newborn inherits no errand, and neither does the band at t=0.
    raising: null,
    // No heap is on trial yet: the first trial opens when a heap is finished.
    raisingTrial: null,
    // A newborn is in no conversation and has never spoken: the first exchange
    // of its life is one the world has to bring about.
    talk: null,
    talkAt: -1e6,
    mourn: null,
    mournedAt: null,
    lastDecision: tick,
    lastMoved: tick,
    stepCarry: 0,
    homeX: mother.homeX,
    homeY: mother.homeY,
    facing: Math.floor(r(14) * 8),
    cause: null,
    diedAt: null,
    decay: 0,
  };
}

/**
 * The reproductive pass of one step: a pregnancy advances, a birth happens when
 * it is due, and a fertile pair that is together may conceive.
 *
 * Nothing in it decides *for* anybody. A pregnancy runs for its gestation and
 * ends in a body whatever the people around think of it; a conception is a
 * hazard of company during a fertile window; a birth costs the mother energy and
 * water, like any other physical act. If no male is within reach, no body is
 * conceived — and a band of a single sex quietly ends, which is a fact about the
 * world and not a rule of the game.
 */
function reproduce(world: BodyWorld, bodies: Body[], tick: number, events: BodyEvent[]): void {
  // 1. A pregnancy that is due becomes a body. It is done before the conception
  //    pass so that a mother cannot be pregnant twice in the same step, and over
  //    a copy of the band so that a newborn is not also read as a mother.
  for (const mother of bodies.slice()) {
    if (mother.cause || !mother.pregnant) continue;
    if (tick < mother.pregnant.dueAt) continue;
    const father = mother.pregnant.fatherId ? bodies.find((b) => b.id === mother.pregnant?.fatherId) ?? null : null;
    const child = makeChild(world.seed, mother, father, tick);
    mother.pregnant = null;
    mother.nursingUntil = tick + BODY.WEAN_DAYS * WORLD.MINUTES_PER_DAY;
    spendEnergy(mother, BODY.BIRTH_KCAL);
    mother.waterL = Math.max(0, mother.waterL - BODY.BIRTH_WATER_L);
    bodies.push(child);
    events.push({
      kind: 'birth',
      bodyId: child.id,
      severity: 0.2,
      data: {
        motherId: mother.id,
        fatherId: father ? father.id : null,
        sex: child.sex,
        heightM: round(child.heightM, 2),
        massKg: round(child.massKg, 2),
        adultHeightM: round(child.adultHeightM, 2),
        x: round(mother.x, 1),
        y: round(mother.y, 1),
        level: mother.level,
        motherHealth: round(mother.health, 2),
      },
    });
  }

  // 2. Conception: a fertile woman in her window, a fertile man within reach of
  //    her, and the hazard of the hour. The roll is a function of the two bodies
  //    and the hour of the world, so it is the same on a replay.
  for (let i = 0; i < bodies.length; i++) {
    const woman = bodies[i];
    if (woman.sex !== 'female' || !fertileNow(woman, tick) || !inFertileWindow(woman, tick)) continue;
    let father: Body | null = null;
    let best = Infinity;
    for (const man of bodies) {
      if (man === woman || man.sex !== 'male' || !fertileNow(man, tick)) continue;
      const d = Math.hypot(man.x - woman.x, man.y - woman.y);
      if (d < best && d <= BODY.MATING_DISTANCE_TILES) {
        best = d;
        father = man;
      }
    }
    if (!father) continue;
    const hour = Math.floor(tick / 60);
    const roll = hash4(world.seed ^ 0xc0ce17, hashId(woman.id), hashId(father.id), hour);
    if (roll >= BODY.CONCEPTION_HAZARD_PER_H) continue;
    woman.pregnant = { fatherId: father.id, conceivedAt: tick, dueAt: tick + BODY.GESTATION_DAYS * WORLD.MINUTES_PER_DAY };
  }
}

/**
 * The fraction of a day's milk a nursing body can give her older child now,
 * read from the pregnancy she carries.
 *
 * A body that carries nothing gives a full share. A body that conceived while
 * still nursing gives less each day the pregnancy runs, because progesterone and
 * oestrogen suppress the prolactin that makes milk: by term what she produces is
 * mostly colostrum for the child she carries, not milk for the one at her
 * breast. The yield runs linearly from 1 at conception to
 * `LACTATION_PREGNANCY_FLOOR` at `GESTATION_DAYS`. It is derived from the
 * pregnancy record, never stored; a body that is not pregnant (including the
 * same body on the step after she gives birth) is at 1.
 */
export function milkYield(body: Body, tick: number): number {
  if (!body.pregnant) return 1;
  const carried = (tick - body.pregnant.conceivedAt) / (BODY.GESTATION_DAYS * WORLD.MINUTES_PER_DAY);
  const progress = Math.max(0, Math.min(1, carried));
  return 1 - (1 - BODY.LACTATION_PREGNANCY_FLOOR) * progress;
}

/**
 * Nursing: a child too young to feed itself draws its food from its mother.
 *
 * The mother pays in calories and water — the cost of a lactation is real — and
 * a child whose mother is away, dead or empty gets nothing and lives on its own
 * reserves, which is how an infant dies when its mother does. It runs before the
 * bodies are metabolised, so the child starts the step with its milk in it.
 *
 * Since session 130 the overlap of a pregnancy and a lactation has a price: a
 * mother who conceives while still nursing gives less milk as the pregnancy
 * advances (`milkYield`), so the older child draws on its own store sooner —
 * the cost is the body's, not a constant's.
 */
function nurse(bodies: Body[], tick: number, dtMinutes: number): void {
  if (dtMinutes <= 0) return;
  const byId = new Map<string, Body>();
  for (const b of bodies) byId.set(b.id, b);
  const day = dtMinutes / WORLD.MINUTES_PER_DAY;
  // A mother whose own store has recovered can give birth again before the first
  // child is weaned, so two mouths can stand at one breast. There is no second
  // store and no milk made out of nothing: each child draws what its own store
  // holds, and every kcal of it is paid out of the mother's `energyKcal`/`fatKcal`
  // as any other transfer is — a tandem-nursing body simply eats for two or
  // spends her reserve, and the loop below is the same one it always was.
  for (const child of bodies) {
    if (child.cause || !child.motherId) continue;
    if (ageDaysAt(child, tick) > BODY.WEAN_DAYS) continue;
    const mother = byId.get(child.motherId);
    if (!mother || mother.cause) continue;
    if (Math.hypot(mother.x - child.x, mother.y - child.y) > BODY.NURSING_RANGE_TILES) continue;
    // What a lactating body gives in a day, as much of it as the child's store
    // will hold: milk is richer than what the child burns, because a child grows.
    // A pregnancy in progress lowers the yield (`milkYield`): the older child
    // gets less of what she can give, and the reason is her own body.
    const yieldNow = milkYield(mother, tick);
    const milk = Math.min(BODY.LACTATION_KCAL_PER_DAY * day * yieldNow, Math.max(0, glycogenCapacity(child) - child.energyKcal));
    // What she actually had to give, which is not always what was asked for: the
    // bond is credited with the matter that moved, never with an intention.
    const fed = milk > 0 ? spendEnergy(mother, milk) : 0;
    if (fed > 0) child.energyKcal += fed;
    const water = Math.min(BODY.LACTATION_WATER_L_PER_DAY * day * yieldNow, Math.max(0, waterCapacity(child) - child.waterL));
    const given = water > 0 ? Math.min(water, mother.waterL) : 0;
    if (given > 0) {
      mother.waterL -= given;
      child.waterL += given;
    }
    // Two records of one act: the child owes a store of energy it could not get
    // for itself, the mother is attached to the body she feeds. A cry answered is
    // the other half, and it is the first thing the world teaches anybody.
    if (fed > 0 || given > 0) {
      nursed(child, mother, child.id, fed, cryOf(child, tick) >= BODY.CRY_AUDIBLE, tick);
    } else if (cryOf(child, tick) >= BODY.CRY_AUDIBLE) {
      // Reached, and empty: the child is no longer alone even though the milk
      // did not come. Presence is what silences a cry.
      nursed(child, mother, child.id, 0, true, tick);
    }
  }
}

/**
 * A body too young to walk is carried by its mother: it stands where she stands,
 * and when she is gone or when the body can walk, it is on its own ground.
 */
function carry(bodies: Body[], tick: number): void {
  let any = false;
  for (const body of bodies) if (body.carriedBy) { any = true; break; }
  if (!any) return;
  const byId = new Map<string, Body>();
  for (const b of bodies) byId.set(b.id, b);
  for (const body of bodies) {
    const holderId = body.carriedBy;
    if (!holderId) continue;
    const holder = byId.get(holderId);
    if (body.cause || !holder || holder.cause || ageDaysAt(body, tick) > BODY.CARRY_UNTIL_DAYS) {
      body.carriedBy = null;
      continue;
    }
    // The place of a carried body is the place of the carrier, a step aside so
    // that two children of the same mother do not share one silhouette.
    const angle = (hashId(body.id) % 6283) / 1000;
    body.x = holder.x + Math.cos(angle) * BODY.CARRY_OFFSET_TILES;
    body.y = holder.y + Math.sin(angle) * BODY.CARRY_OFFSET_TILES;
    body.level = holder.level;
    body.bearing = holder.bearing;
    // A carried child stands where the carrier stands, and holds the carrier's
    // place: when the carrier is rehomed — a split, a whole move, or a ground
    // already held by another place — the child's camp follows with its anchor.
    // Without it the anchor moved with the mother while `campId` named the old
    // place, and a reload, which reads every body's anchor from the camp it
    // names, put the anchor back: the live world and its reload disagreed
    // (measured, seed 7, day 371, issue #12).
    body.homeX = holder.homeX;
    body.homeY = holder.homeY;
    body.campId = holder.campId;
    // A carried child stands in the carrier's people too: a parting takes the
    // carrier and the child with them, and the child's people must not name the
    // group it was carried away from.
    body.peopleId = holder.peopleId;
    body.action = 'idle';
    body.engaged = false;
    body.goalX = null;
    body.goalY = null;
  }
}

/**
 * The first band: a group of human beings with empty hands, at the spawn.
 *
 * `first` is the number the first body of this group is given, and it is what
 * lets a *later* band arrive: the world draws a person's sex, age, stature and
 * temperament from `(seed, index)`, so a group that starts at 0 would be the
 * same eighteen people as the first band — the same lives, relived. A caller
 * that brings newcomers passes the next free index and gets people this world
 * has never had, while the ids stay unique and readable.
 */
export function spawnBand(
  seed: number,
  spawn: { x: number; y: number },
  tick: number,
  world: BodyWorld,
  first = 0,
): Body[] {
  const bodies: Body[] = [];
  for (let i = 0; i < BODY.BAND_SIZE; i++) bodies.push(makeBody(seed, spawn, tick, first + i));
  for (const body of bodies) {
    // A member of the band cannot wake up somewhere it could never walk out of:
    // a scatter point inside a pocket of the terrain would starve it beside
    // water it cannot reach. Such a body starts with the others.
    if (world.water.distance(Math.round(body.x), Math.round(body.y)) < 0) {
      body.x = spawn.x;
      body.y = spawn.y;
    }
    // Nor does anybody wake standing in the water. The spawn itself is dry land
    // (`SPAWN_DRY_RADIUS_TILES`), so a scatter point the shore has taken is
    // answered with the ground the band was born on.
    if (world.tile(Math.round(body.x), Math.round(body.y)).water) {
      body.x = spawn.x;
      body.y = spawn.y;
    }
    const tile = world.tile(Math.round(body.x), Math.round(body.y));
    body.level = levelOfHeight(tile.height);
  }
  return bodies;
}

function makeBody(seed: number, spawn: { x: number; y: number }, tick: number, index: number): Body {
  // Every property of the body is drawn from the seed, its ordinal and the
  // property's own channel — and through `mix3`, not through an XOR of the three
  // into one accumulator: a seed of 2 and a seed of 3 used to give the same
  // eighteen draws up to a permutation (session 140), so a band was one of a
  // handful of templates rather than a sample of a population.
  const r = (n: number): number => mix3(seed ^ 0xb0d1e5, index, n);
  const sex: Sex = r(1) < 0.5 ? 'female' : 'male';
  // Ages spread over the whole range, with more adults than infants: a band is
  // a population, not a list of archetypes.
  const ageYears = BODY.AGE_MIN_YEARS + (BODY.AGE_MAX_YEARS - BODY.AGE_MIN_YEARS) * Math.pow(r(2), 1.35);
  const adultHeight = BODY.ADULT_HEIGHT_M[sex] + (r(3) - 0.5) * 2 * BODY.ADULT_HEIGHT_SPREAD_M;
  const heightM = heightForAge(sex, ageYears, adultHeight);
  const build = 0.86 + r(4) * 0.28;
  // What a body looks like is not drawn from a table of types: fatness is its fat
  // reserve and muscle is the work it has done (see `frameFraction` and
  // `muscleFraction`). Only the skeleton and the leg length are inherited.
  const legRatio = 0.44 + r(22) * 0.11;
  const adultMass = BODY.ADULT_MASS_KG[sex] + (r(5) - 0.5) * 2 * BODY.ADULT_MASS_SPREAD_KG;
  const massKg = massForHeight(heightM, adultHeight, adultMass, build);
  const angle = r(6) * Math.PI * 2;
  const radius = Math.sqrt(r(7)) * BODY.BAND_SCATTER_TILES;
  const x = Math.round(spawn.x + Math.cos(angle) * radius);
  const y = Math.round(spawn.y + Math.sin(angle) * radius);
  const lifespan = (BODY.LIFESPAN_YEARS.min + r(8) * (BODY.LIFESPAN_YEARS.max - BODY.LIFESPAN_YEARS.min)) * WORLD.MINUTES_PER_YEAR;
  return {
    id: `${(seed >>> 0).toString(36)}-${index}`,
    // A band arrives with empty hands and no names: who they are is what the
    // first naming act of the world will say, not what the seed wrote down.
    name: null,
    // A body's position is a point; the tile under it is the nearest lattice
    // point (`Math.round(x)`), and the map draws it at that lattice point's
    // centre. A body is therefore *inside* a tile after every arrival
    // (`ARRIVE_TILES` < 0.5). `x + 0.5` put the first band exactly on the corner
    // where four tiles meet, a point at which the read picks the higher index:
    // every spawned body perceived and worked the tile diagonally downhill of
    // the one it was drawn on, until its first walk landed it on a tile.
    x,
    y,
    level: 0,
    sex,
    bornAt: tick - ageYears * WORLD.MINUTES_PER_YEAR,
    lifespan,
    adultHeightM: adultHeight,
    adultMassKg: adultMass,
    heightM,
    massKg,
    pregnant: null,
    motherId: null,
    carriedBy: null,
    nursingUntil: null,
    energyKcal: glycogenCapacityForMass(massKg) * (0.55 + 0.4 * r(9)),
    fatKcal: fatCapacityForMass(massKg) * (0.6 + 0.4 * r(10)),
    // Nobody in the band owes anybody yet, so nobody is carrying anything back —
    // and a band at t=0 keeps nothing beside itself: the first surplus must be
    // picked, not granted (S6).
    handKcal: 0,
    storeKcal: 0,
    storeSpoiledKcal: 0,
    waterL: waterCapacityForMass(massKg) * 0.85,
    coreC: BODY.TARGET_CORE_C,
    fatigue: r(11) * 0.5,
    health: 1,
    injury: 0,
    crowding: 0,
    // Nobody is born having paid for the wind: the measure starts at zero and the
    // physiology fills it in.
    windKcal: 0,
    skin: Math.floor(r(12) * 4),
    hair: Math.floor(r(13) * 4),
    hairStyle: Math.floor(r(14) * 3),
    build,
    // The band has lived a few hours: nobody is a labourer yet.
    activity: 0.25 + r(20) * 0.3,
    walked: 0,
    walkDay: Math.floor(tick / WORLD.MINUTES_PER_DAY),
    legRatio,
    // A body standing straight is a body that has not been bent by years yet.
    posture: Math.max(0, Math.min(0.85, (ageYears - 34) / 46)) * (0.6 + r(23) * 0.7),
    caution: r(15),
    endurance: r(16),
    bearing: r(17) * Math.PI * 2,
    aware: [],
    // The band at t=0 does not know each other either: it has lived together for
    // the hours of its first day and nothing more. Whatever is in these records
    // is what the world puts there.
    bonds: {},
    distress: 0,
    fear: 0,
    intent: null,
    // Nobody is walking to feed a particular person: there is no mind's order in
    // the world yet, and a gift will be born from a reflex at a patch.
    shareOf: null,
    // Nothing is being kept for anybody: nobody has picked a meal for a person.
    handFor: null,
    // The open ontology is empty at t=0: nobody has worked anything out, no
    // rule is in force, and nothing has been measured yet — and nobody has a
    // word for anything.
    techniques: [],
    lexicon: [],
    practices: [],
    // Nobody is born practised at anything, and the band at t=0 has repeated
    // no act yet: the first record is one the body earns (S6).
    skills: [],
    standing: null,
    effects: [],
    baselines: {},
    policy: newBodyPolicy(),
    action: 'idle',
    engaged: false,
    actionUntil: tick,
    goalX: null,
    goalY: null,
    // Nobody is raising anything yet: a heap is an errand a body takes on. A
    // newborn inherits no errand, and neither does the band at t=0.
    raising: null,
    // No heap is on trial yet: the first trial opens when a heap is finished.
    raisingTrial: null,
    // Nobody has spoken to anybody yet: the band arrives wordless, and the first
    // conversation of the world is one the mechanism has to earn.
    talk: null,
    talkAt: -1e6,
    mourn: null,
    mournedAt: null,
    lastDecision: tick - r(18) * BODY.DECISION_MINUTES,
    lastMoved: tick,
    stepCarry: 0,
    // One home range for the band: people scatter, but they come back to the
    // same place — which is why they can find each other in the dark. The place
    // itself is founded by the world when the band is spawned (`camp.founded`),
    // which hands every body its `campId` and the same anchor.
    homeX: spawn.x,
    homeY: spawn.y,
    campId: null,
    peopleId: null,
    founding: null,
    facing: Math.floor(r(19) * 8),
    cause: null,
    diedAt: null,
    decay: 0,
  };
}

/** What the interface shows of a body's own learning: the numbers, rounded. */
function learningView(state: BodyPolicyState): NonNullable<BodyView['learning']> {
  const verdict: LearningVerdict = learningOf(state);
  return {
    acts: verdict.acts,
    samples: verdict.samples,
    first: round(verdict.first, 4),
    recent: round(verdict.recent, 4),
    demonstrated: verdict.demonstrated,
    verdict: verdict.verdict,
  };
}

/**
 * The client view of a body: what a person standing next to it could see. It is
 * derived from the state and never stored, so the wire format cannot drift out
 * of sync with the simulation.
 */
export function bodyView(body: Body, tick: number): BodyView {
  return {
    id: body.id,
    name: body.name ? nameText(body.name) : null,
    x: round(body.x, 3),
    y: round(body.y, 3),
    level: body.level,
    sex: body.sex,
    ageYears: round((tick - body.bornAt) / WORLD.MINUTES_PER_YEAR, 2),
    heightM: round(body.heightM, 2),
    massKg: round(body.massKg, 1),
    skin: body.skin,
    hair: body.hair,
    hairStyle: body.hairStyle,
    build: round(body.build, 3),
    frame: round(frameFraction(body), 3),
    muscle: round(muscleFraction(body), 3),
    legRatio: round(body.legRatio, 3),
    posture: round(body.posture, 3),
    facing: body.facing,
    // A corpse is not doing anything. The body keeps its last action and its
    // intent after death, so the sheet used to answer "Drinking" for a person
    // who had been lying on the ground for hours: the one lie that makes a
    // player believe the dead are still alive. A corpse has a cause, a place and
    // a decay; what is left of the person is `bonds`, `techniques` and
    // `livedMinutes`, and those stay.
    action: body.cause ? null : body.action,
    talkWith: !body.cause && body.talk && body.talk.until > tick ? body.talk.with : null,
    mournsFor: !body.cause && body.mourn && body.mourn.until > tick ? body.mourn.of : null,
    shareOf: !body.cause ? body.shareOf ?? null : null,
    handFor: !body.cause ? body.handFor ?? null : null,
    alive: !body.cause,
    cause: body.cause,
    decay: body.cause ? round(body.decay ?? 0, 3) : 0,
    onGround: postureOf(body) === 'lying' || postureOf(body) === 'dead',
    energy: round(energyFraction(body), 3),
    reserve: round(reserveFraction(body), 3),
    // What the body is carrying for somebody: a meal in the hands, in kcal.
    handKcal: Math.round(Math.max(0, body.handKcal)),
    // What it has kept beside itself, and what the air has already taken of it
    // (S6): two stores and a cost, in kcal.
    storeKcal: Math.round(Math.max(0, body.storeKcal)),
    storeSpoiledKcal: Math.round(Math.max(0, body.storeSpoiledKcal)),
    // The heat the moving air is taking from it, in kcal a day: the burden a lee
    // is raised against, printed as the measurement it is.
    windKcal: Math.round(Math.max(0, body.windKcal)),
    water: round(waterFraction(body), 3),
    warmth: round(warmthFraction(body), 3),
    fatigue: round(body.fatigue, 3),
    health: round(body.health, 3),
    injury: round(body.injury, 3),
    coreC: round(body.coreC, 2),
    livedMinutes: round(Math.max(0, tick - body.bornAt), 1),
    pregnancyDays: body.pregnant ? round((tick - body.pregnant.conceivedAt) / WORLD.MINUTES_PER_DAY, 1) : null,
    gestationDays: BODY.GESTATION_DAYS,
    motherId: body.motherId && ageDaysAt(body, tick) <= BODY.WEAN_DAYS ? body.motherId : null,
    fertile: !body.cause && fertileNow(body, tick),
    aware: (body.cause ? [] : body.aware).map((p) => ({
      id: p.id,
      distance: round(p.distance, 2),
      bearing: round(p.bearing, 3),
      posture: p.posture,
      cry: round(p.cry, 2),
      kin: p.kin,
      heard: p.heard,
    })),
    distress: body.cause ? 0 : round(body.distress, 2),
    fear: body.cause ? 0 : round(body.fear, 2),
    // The learning panel answers "is this person learning, and from what". A
    // corpse is not learning from anything, and its last probe is not evidence.
    learning: !body.cause && body.policy ? learningView(body.policy) : null,
    intent: !body.cause && body.intent
      ? {
        action: body.intent.action,
        until: round(body.intent.until, 1),
        because: body.intent.because,
        sharedBy: body.intent.sharedBy ?? 0,
        need: body.intent.need ?? null,
        hops: body.intent.hops ?? 0,
        carriedBy: body.intent.carriedBy ?? null,
      }
      : null,
    bonds: bondViews(body),
    knows: Object.keys(body.bonds).length,
    techniqueCount: body.techniques.length,
    wordCount: body.lexicon.length,
    // Most recently taken part in first, rounded the way the rest of the view is:
    // a practice is a place on the map and a count of hands, not a statistic.
    // Only the places this body actually *holds*: a note of one or two hands is
    // the world counting toward a practice, and the sheet that says "what it does
    // with its people" must not offer a place it has not yet made its own.
    practices: (body.practices ?? [])
      .filter(holdsPractice)
      .sort((a, b) => b.lastAt - a.lastAt || (a.need < b.need ? -1 : a.need > b.need ? 1 : a.action < b.action ? -1 : 1))
      .map((p) => ({
        need: p.need,
        action: p.action,
        times: p.times,
        since: round(p.since, 1),
        lastAt: round(p.lastAt, 1),
        x: round(p.x, 1),
        y: round(p.y, 1),
      })),
    // What the body has practised, at the level it stands this minute: a
    // practiced hand gathers better, and the sheet says how much better (S6).
    skills: skillViews(body.skills, tick),
  };
}

/**
 * The sheet of one body: the live view plus what it has worked out.
 *
 * Derived from the state like `bodyView`, and like it never stored. It exists as
 * its own function so that the heavy half of a mind has one place to be built
 * and one route that asks for it, and so that nothing can quietly put it back on
 * the per-second feed.
 */
export function bodySheetView(body: Body, tick: number): BodySheetView {
  return { ...bodyView(body, tick), techniques: techniqueViews(body) };
}

/**
 * One copy per shape, for a mind read back from a snapshot (`holdsSignature`).
 *
 * Two records of the same signature are versions of one thought, and a mind that
 * holds the shape twice does not know it twice: it carries the copy in every
 * save, every digest and every reload, and every copy fires on its own clock.
 * The records are left in the order they were written; what is removed is the
 * redundant copy. Which copy survives is fixed — the one the body is working on
 * (a live errand must not outlive its rule), then one already adopted, then the
 * first — so the same snapshot always comes back as the same world.
 */
function collapseTechniques(list: Technique[], working: string | null): Technique[] {
  if (list.length < 2) return list;
  const best = new Map<string, { technique: Technique; rank: number }>();
  for (const technique of list) {
    const signature = ruleSignature(technique.rule);
    const rank = (working !== null && technique.rule.id === working ? 2 : 0)
      + (technique.rule.adoption.state === 'adopted' ? 1 : 0);
    const held = best.get(signature);
    if (!held || rank > held.rank) best.set(signature, { technique, rank });
  }
  if (best.size === list.length) return list;
  const keep = new Set([...best.values()].map((v) => v.technique));
  return list.filter((t) => keep.has(t));
}

/**
 * Bring a body written by an older build up to the current record.
 *
 * A snapshot is a promise that a world continues: a body saved before growth
 * was state has no adult stature of its own, and one saved before reproduction
 * was state has no pregnancy. The migration does not invent a past — it derives
 * the stature the body must have had from the height it was drawn at, and it
 * leaves a woman not pregnant, which is the only honest reading of "unknown".
 */
export function normalizeBody(body: Body, tick: number): Body {
  // A body saved before the shape of a person was state has no frame, no lean
  // mass, no leg ratio and no stoop. They are derived from the identity, not
  // invented: the same saved body comes back looking the same way every reload.
  const h = hashId(body.id);
  // A body saved before work was state has no activity record. Its fat reserve
  // already says how well it has been eating; work it has not recorded starts at
  // the level of a body that walks and forages every day.
  // A body saved before the dead decayed has not decayed: 0 is the honest
  // reading of "it was not recorded", and it starts going back to the ground now.
  if (typeof body.decay !== 'number') body.decay = 0;
  // A snapshot written before food was carried has nothing in its hands: the
  // past is not invented, and the next meal it owes somebody it will carry.
  if (typeof body.handKcal !== 'number' || !Number.isFinite(body.handKcal) || body.handKcal < 0) body.handKcal = 0;
  // A snapshot written before a body kept anything beside itself kept nothing:
  // the past is not invented, and the next surplus it cannot use is the first
  // thing it lays down (S6). What the air had taken of no store is nothing.
  if (typeof body.storeKcal !== 'number' || !Number.isFinite(body.storeKcal) || body.storeKcal < 0) body.storeKcal = 0;
  if (typeof body.storeSpoiledKcal !== 'number' || !Number.isFinite(body.storeSpoiledKcal) || body.storeSpoiledKcal < 0) body.storeSpoiledKcal = 0;
  // A snapshot written before the wind was measured has no measure: 0 is the
  // honest reading of "it was not recorded", and the physiology fills it in from
  // the next step — the past is not invented, and no band acquires a burden it
  // never paid.
  if (typeof body.windKcal !== 'number' || !Number.isFinite(body.windKcal) || body.windKcal < 0) body.windKcal = 0;
  if (typeof body.activity !== 'number') body.activity = 0.45;
  if (typeof body.walked !== 'number') body.walked = 0;
  if (typeof body.walkDay !== 'number') body.walkDay = dayOf(tick);
  if (typeof body.legRatio !== 'number') body.legRatio = 0.44 + ((h >>> 19) % 1000) / 1000 * 0.11;
  if (typeof body.posture !== 'number') {
    const age = Math.max(0, (tick - body.bornAt) / WORLD.MINUTES_PER_YEAR);
    body.posture = Math.max(0, Math.min(0.85, (age - 34) / 46));
  }
  if (typeof body.adultHeightM !== 'number' || !(body.adultHeightM > 0)) {
    const age = Math.max(0, (tick - body.bornAt) / WORLD.MINUTES_PER_YEAR);
    // heightForAge is linear in the adult height, so the stature the body must
    // have had is the height it stands at divided by its growth fraction.
    const growth = heightForAge(body.sex, age, 1);
    body.adultHeightM = clamp(body.heightM / Math.max(0.3, growth), 1.3, 2.05);
  }
  if (typeof body.adultMassKg !== 'number' || !(body.adultMassKg > 0)) {
    const span = body.adultHeightM - BODY.HEIGHT_AT_BIRTH_M;
    const t = span > 1e-6 ? clamp((body.heightM - BODY.HEIGHT_AT_BIRTH_M) / span, 0, 1) : 1;
    body.adultMassKg = Math.max(28, BODY.MASS_AT_BIRTH_KG + (body.massKg - BODY.MASS_AT_BIRTH_KG) / Math.max(0.02, Math.pow(t, BODY.MASS_HEIGHT_EXPONENT)));
  }
  // A snapshot written before names existed is a band nobody has named yet: the
  // past is not invented, and the next naming cadence gives them their names.
  if (body.name === undefined) body.name = null;
  if (body.pregnant === undefined) body.pregnant = null;
  if (body.motherId === undefined) body.motherId = null;
  if (body.carriedBy === undefined) body.carriedBy = null;
  if (body.nursingUntil === undefined) body.nursingUntil = null;
  // A snapshot written before bodies perceived each other has no memory of a
  // look: it looks again at its next decision instead of inventing one.
  if (!Array.isArray(body.aware)) body.aware = [];
  // A snapshot written before the dead were mourned has nobody standing by
  // anybody, and no death that was answered: both are null, which is exactly
  // what a band that had not yet done either would read.
  if (body.mourn === undefined) body.mourn = null;
  if (body.mournedAt === undefined) body.mournedAt = null;
  // A snapshot written before bodies knew each other has no bonds and no mood.
  // The past is not invented: a body is introduced to the people it will meet
  // from now on, and it starts as calm as its physiology says it is.
  if (!body.bonds || typeof body.bonds !== 'object' || Array.isArray(body.bonds)) body.bonds = {};
  // A snapshot written before there were places holds none, and is on no errand:
  // the world founds its place on load (`sim.restore`), which hands it the id.
  if (body.campId === undefined) body.campId = null;
  // A snapshot written before there were peoples holds none: the world founds
  // its first people on load and hands it to the bodies that have none.
  if (body.peopleId === undefined) body.peopleId = null;
  if (body.founding === undefined) body.founding = null;
  for (const id of Object.keys(body.bonds)) body.bonds[id] = normalizeBond(id, body.bonds[id], tick);
  if (typeof body.distress !== 'number' || !Number.isFinite(body.distress)) body.distress = 0;
  if (typeof body.fear !== 'number' || !Number.isFinite(body.fear)) body.fear = 0;
  // A snapshot written before motion was carried has nothing owed to it: the
  // body starts its next step with the distance that step buys, and no more.
  if (typeof body.stepCarry !== 'number' || !Number.isFinite(body.stepCarry)) body.stepCarry = 0;
  // A snapshot written before the will existed has no order in force: the body
  // is given none, and its reflexes speak for it until a deliberation arrives.
  if (body.intent === undefined) body.intent = null;
  // A snapshot written before a mind could name the person to feed has no such
  // errand: the past is not invented, and the next order that names one sets it.
  if (body.shareOf === undefined) body.shareOf = null;
  // A snapshot written before a meal could be picked *for* somebody has no such
  // name on its hands: the past is not invented, and the next order that needs
  // one sets it.
  if (body.handFor === undefined) body.handFor = null;
  // A snapshot written before practices existed is a band that has agreed on
  // nothing: it remembers nothing, which is what a body with no agreement has
  // lived. The past is not invented, and the next agreement is noted normally.
  if (!Array.isArray(body.practices)) body.practices = [];
  // A snapshot written before practice was state is a band that has repeated
  // nothing: the past is not invented, and the first completed act is the first
  // record. A malformed list is healed to the valid records only, clamped and in
  // the one order every machine agrees on (a body is hashed, and two equal
  // states must hash equal).
  body.skills = normalizeSkills(body.skills);
  // A standing written before it counted *people* was a tally of follow-events
  // (`{ follows, lastAt }`), and a metric is not the past to preserve: the world
  // is not given a headcount it never took, so such a record starts empty and
  // its followers are counted from now on. A current record is kept, with its
  // malformed entries dropped and its ids in the one order every machine agrees
  // on (a body is hashed, and two equal states must hash equal).
  if (body.standing === undefined) {
    body.standing = null;
  } else if (body.standing) {
    const record = body.standing as Standing & { followers?: unknown; follows?: unknown };
    if (!Array.isArray(record.followers)) {
      body.standing = null;
    } else {
      record.followers = (record.followers as Follower[])
        .filter((f) => f && typeof f.id === 'string' && typeof f.at === 'number' && Number.isFinite(f.at))
        .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
      if (!record.followers.length) body.standing = null;
    }
  }
  // A snapshot written before people spoke to each other is a band in the middle
  // of no conversation and with nothing said: the past is not invented.
  if (body.talk === undefined) body.talk = null;
  if (typeof body.talkAt !== 'number' || !Number.isFinite(body.talkAt)) body.talkAt = -1e6;
  // A snapshot written before a hand could raise a heap is a body carrying no
  // errand: the past is not invented, and the first heap is one it starts. An
  // errand whose place or hours are not numbers is not an errand either — a
  // body mid-heap on a corrupt record would work at `NaN` minutes forever.
  const raising = body.raising as Partial<Raising> | null | undefined;
  if (!raising || typeof raising.ruleId !== 'string' || !Number.isFinite(raising.x) || !Number.isFinite(raising.y)
    || !Number.isFinite(raising.worked) || !Number.isFinite(raising.minutes) || (raising.minutes ?? 0) <= 0) {
    body.raising = null;
  } else {
    body.raising = {
      ruleId: raising.ruleId,
      x: Math.round(raising.x as number),
      y: Math.round(raising.y as number),
      worked: Math.max(0, Math.min(raising.worked as number, raising.minutes as number)),
      minutes: raising.minutes as number,
    };
  }
  // A trial is a measurement of a heap that still stood when the save was
  // written. A record that is not a window — or a cost that is not a number of
  // kcal — is not a trial, and a body from before the warmth was measured
  // judges nothing: the past is not invented.
  const trial = body.raisingTrial as Partial<RaisingTrial> | null | undefined;
  if (!trial || typeof trial.ruleId !== 'string' || typeof trial.structureId !== 'string'
    || !Number.isFinite(trial.since) || !Number.isFinite(trial.until)
    || !Number.isFinite(trial.costKcal) || (trial.costKcal ?? 0) < 0
    || !Number.isFinite(trial.savedAtStart)) {
    body.raisingTrial = null;
  } else {
    body.raisingTrial = {
      ruleId: trial.ruleId,
      structureId: trial.structureId,
      since: trial.since as number,
      until: trial.until as number,
      costKcal: Math.max(0, trial.costKcal as number),
      savedAtStart: Math.max(0, trial.savedAtStart as number),
    };
  }
  // A snapshot written before the open ontology has no records, no rule in
  // force and no measurement of its own. The past is not invented: a body
  // starts knowing nothing and learns from the next hour it lives.
  if (!Array.isArray(body.techniques)) body.techniques = [];
  // One idea, one copy (`holdsSignature`). A snapshot written before session 143
  // can hold the same shape several times in one mind — the invention door
  // appended a duplicate of something the body already knew, and the copies were
  // carried in every save, every digest and every reload. The mechanism no longer
  // writes them; a state that already holds them is read back as the mind it
  // describes, one copy per shape, with the copy the body is working on kept so a
  // live errand never outlives its rule. The choice is fixed (working copy, then
  // adopted, then the first) so a reload of the same snapshot is the same world.
  body.techniques = collapseTechniques(body.techniques, body.raising?.ruleId ?? null);
  // A record is not a log. A snapshot written before session 144 keeps 24
  // realisations of every record as its trail; nothing reads past the latest
  // `ONTOLOGY.EVIDENCE_KEEP`, so the rest is read back out of the state at load
  // instead of being carried in every save forever. The heal is deterministic —
  // the same snapshot loses the same entries — and it keeps the newest, which are
  // the ones the sheet shows. The trail stays the record's own measured history,
  // never the state of the world.
  for (const technique of body.techniques) trimEvidence(technique);
  // A snapshot written before words had a life of their own carries the name in
  // the record itself. The past is not invented: the body keeps saying that word
  // through the record, and only a lesson will give it a lexeme of its own.
  if (!Array.isArray(body.lexicon)) body.lexicon = [];
  if (!Array.isArray(body.effects)) body.effects = [];
  if (!body.baselines || typeof body.baselines !== 'object' || Array.isArray(body.baselines)) body.baselines = {};
  // A snapshot written before a body learned from its own life has no policy
  // state. The past is not invented: it starts with an empty situation and the
  // next quiet act it takes is its first experience.
  body.policy = normalizeBodyPolicy(body.policy);
  // A home range is a place, and a place is a tile. A snapshot written before
  // session 33 carries a home on the corner where four tiles meet, because the
  // band was spawned at `tile + 0.5`; it is snapped to the tile its own read
  // already picks, so the range a body comes back to is the ground it stands on.
  if (Number.isFinite(body.homeX)) body.homeX = Math.round(body.homeX);
  if (Number.isFinite(body.homeY)) body.homeY = Math.round(body.homeY);
  // The frame is a factor of the mass and of the drawn silhouette (0.82 … 1.2).
  // A body that carries none is drawn and weighed as an average frame rather
  // than as `NaN`, which would poison its energy budget at the first tick.
  if (!(body.build > 0) || !Number.isFinite(body.build)) body.build = 1;
  return body;
}

function round(v: number, digits: number): number {
  const m = 10 ** digits;
  return Math.round(v * m) / m;
}
