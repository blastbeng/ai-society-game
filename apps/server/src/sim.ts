import {
  BODY, BodyWorld, DECAY, FIRE, WORLD, advanceFire, bodyView, burntAreaTiles, findSpawn, fireReach, freshWorldPolicy, maxLiveSpeedFor,
  blastHits, craterOf, fallFires, fallInBucket, fallSeverity, fallShift,
  faultFieldOf, faultHits, faultSeverity, faultShift, quakeInBucket,
  cutShiftOf, learningOf, normalizeBody, normalizeFire, normalizeStructure, normalizeWorldPolicy, poolCoverage, ruleSignature, spawnBand,
  stepBodies, stormForcings, stormInBucket, weatherAt, weatherCategory, windCompass, worldTime, heightWith,
  normalizeOrder, releaseOrders, stepOrders, type OrderEvent, type WorkOrder,
  keptCompany, releaseTalk, talkMinutes,
  type Body, type BodyEvent, type BodyView, type ClimateForcing, type FaunaMark, type Fire, type GroundShift, type PickMark,
  type SpawnPoint, type Structure, type Talk, type Technique, type Weather, type WeatherCategory,
 eruptionInBucket, eruptionSeverity, ventFires, ventFieldOf, ventHits, ventShift, ventSiteOf,
 CAMP, campOf, comersTo, currentCamp, foundedCamp, foundCamp, freeHands, holdersOf, nextPlace, noteStrain, openCamps, rehome,
 closeSettlement, normalizeSettlement, placeWord, settleAt, settlementOf,
 foundedPeople, holdersOfPeople, joinPeople, normalizePeople, peopleId, peopleOf, peopleOfCamp, splitPeople, type People,
 claimAt, claimOfCamp, closeClaim, normalizeClaim, newConflict, normalizeConflict, openConflictBetween, overlapOf,
 restingConflictBetween, PRESS, wronged,
 newPeopleConflict, notePeoplePress, normalizePeopleConflict, openPeopleConflictBetween, resolvePeopleConflict,
 carryPeopleConflict, peopleConflictLineage,
 type PeopleConflict,
 ACCORD, normalizeAccord, openAccordBetween, resolveAccord, wrongsLaidDown, type Accord,
 ageYearsAt, energyFraction,
 type Camp, type Claim, type Conflict, type ConflictResolution, type PlaceName, type Settlement,
} from '@ais/world';
import type { PolicyRecord } from '@ais/policy';
import { createHash } from 'node:crypto';
import type { Store, WorldRow } from './db';
import type { JournalEntry } from './deliberate';

export interface SimState {
  prevCategory: WeatherCategory;
  prevTemp: number;
  prevWind: number;
  wetRun: number;
  /** Soil moisture at the watched place, 0 = dust, 1 = saturated. */
  soil: number;
  /** Simulated minute of the last weather sample: the chronicle samples the
   *  field on simulated time, never on a count of real ticks. */
  lastSampleTick: number;
  lastEventAt: Record<string, number>;
  /**
   * The people of this world, in the snapshot: position, body, needs, history.
   * They are plain data on purpose — a reload continues the same lives, and the
   * state hash covers them. What is *not* stored is the sensing cache of
   * `BodyWorld`: it is a cache of a pure function of the seed.
   */
  bodies: Body[];
  /** Simulated minute of the last physiology step of the band. */
  lastBodyTick: number;
  /**
   * Simulated minutes the band has *not* lived because the calendar outran it.
   *
   * The world clock is a request for time; the band is stepped in physiology
   * slices (`BODY.MAX_STEP_MINUTES`) and a tick may pay for at most
   * `WORLD.BAND_SLICES_MAX` of them. Above that pace — some 320× on the shipped
   * tick — the remainder is skipped in this tick: the calendar, the weather and
   * the ground keep the whole advance, the band does not. It is a deliberate
   * limit of the population's fidelity at warp and not a silent truncation: the
   * number is in the snapshot, in the state digest and in `world.band` for any
   * screen that wants to say it, and `cohorts` (S7) is the unit that will
   * replace it with a real aggregate step. Zero at 1× and below the threshold.
   */
  bandSkipped: number;
  /**
   * The conversations in force at this minute — and *only* those: a conversation
   * whose hold ran out is history, and history is the chronicle, not the snapshot
   * (see `settleTalks`). They are state because the hold has to survive a reload
   * and because the map draws who is speaking with whom; the words in them are
   * state too, for the same reason, so a screen that opens in the middle of an
   * exchange sees what the two are saying instead of two bodies standing still for
   * no visible reason.
   */
  talks: Talk[];
  /**
   * The places the band has held, in the order it took them (S6).
   *
   * A place is a record with a lifetime — the ground, the minute it was taken,
   * the minute it was left — and it is state: a snapshot keeps it, the digest
   * covers it, and a reload continues the same place instead of founding a new
   * one from a body's anchor. Every place still held is open (`openCamps`); a
   * body follows its own (`campOf`), and the one a screen reports is
   * `currentCamp`. Since a world can hold more than one at once (session 119),
   * the closed ones are history the Codex can show beside the open grounds.
   *
   * A place is not a settlement, a territory or a name: those are the world's to
   * invent. It is the ground a group of people keeps its life on.
   */
  camps: Camp[];
  /**
   * The peoples: groups of living bodies that claim a shared origin, for as
   * long as somebody stands in them (S6).
   *
   * A camp is a place with a lifetime; a people outlives the places it holds.
   * The band is born in one people (`foundedPeople`) and every living body
   * stands in it (`Body.peopleId`); a place that splits on hunger founds a new
   * people off the one its leader stood in (`splitPeople`), and the goers —
   * not the stayers — stand in it from that minute. A people nobody living
   * stands in any more ends in `stepPeoples` and says so on the chronicle. No
   * name, no nation, no culture: the name is a word in the lexicons
   * (`peopleSignature` / `peopleWord`), and a grievance between two places of
   * two peoples is still only the record of a take (`Conflict.peopleA/B`).
   */
  peoples: People[];
  /**
   * The settlements: places that were founded with a measured site, a footprint
   * on the ground with its elevation levels, and the cause the world recorded
   * (S6, issue #10).
   *
   * One record per founded camp, in the order they were founded. Deliberately no
   * name, no type and no cost: the name is a word in the lexicons of the bodies
   * who say it (`settlementSignature` / `placeWord`), the kind is whatever the
   * world invents, and the founding is an event in the chronicle. State because
   * a snapshot keeps it and the digest covers it; a reload restores every body
   * to the ground its own record names.
   */
  settlements: Settlement[];
  /**
   * The ground every held place answers for (S6, issue #12).
   *
   * One claim per held place, laid when the place is taken and closed when it
   * is left: the disc a take on the ground is attributed against. State because
   * a snapshot keeps it and the digest covers it, and handed to the body layer
   * by reference so a take inside the tick reads the claim the save keeps.
   */
  claims: Claim[];
  /**
   * The grievances between places whose claims overlap (S6, issue #12).
   *
   * Each is an occasion with a cause in the ground: a body of one place took
   * food from the ground another place answers for. Kept here with its counts,
   * losses and how it ended, so the chronicle and a reload tell the same story.
   */
  conflicts: Conflict[];
  /**
   * The measured wrongs between two distinct peoples (S6, issue #27).
   *
   * A place-level grievance is tied to one overlap and ends with it; the wrongs
   * between the peoples that hold the two places outlive any one of them. One
   * open record per unordered pair of peoples, opened by the first take between
   * them, widened by every later grievance between them, and closed by a year
   * without a take (`PRESS.PEOPLE_QUIET_MINUTES`) or when one of the two
   * peoples is no more. No nation, no war, no treaty: the chronicle and a
   * reload tell the same measured story, and the digest covers it.
   */
  peopleConflicts: PeopleConflict[];
  /**
   * The accords between two peoples that laid their wrongs down (S6, issue
   * #27). A mind outside the tick (or the reflex when no model answers) opens
   * one over an open record of wrongs when it says yes; while it stands the
   * place-level grievance between the two peoples sends nobody to work the
   * overlap, and the next take of either on the other's ground breaks it. Kept
   * with how and when it ended (`kept`, `broken` or `ended`), so the chronicle
   * and a reload tell the same measured story; the digest covers it.
   */
  accords: Accord[];
  /**
   * Every deliberation whose answer was used, in order: the normalized input
   * the model was given, the answer, the intention it produced. It is state —
   * it is in the snapshot and in the digest — because a replay reads this
   * instead of a network, and the same seed plus the same journal is the same
   * world. Empty when no model ever answered, which is a valid world.
   */
  journal: JournalEntry[];
  /**
   * The Codex's memory of what has existed: one entry per *idea* the world has
   * produced, whoever held it. It is history, not knowledge — no body reads it,
   * no body learns from it, and a record that was lost is marked closed and
   * stays in the list. What it makes possible is the one thing a world without
   * an archive cannot see: that an idea was lost and came back, which is a
   * rediscovery and not a first invention.
   */
  codexHistory: CodexEntry[];
  /**
   * The perturbations of the air the world is under, placed by a hand from
   * outside (S10). They are state: a snapshot keeps them, the digest covers them
   * and a reload continues the same weather. They are also the *only* way the
   * player touches the sky — there is no weather script anywhere.
   */
  forcings: ClimateForcing[];
  /** The next perturbation's number, so an id is a function of the world's own
   *  history and never of a clock. */
  forceSeq: number;
  /**
   * The ground the world has moved (S10): bowls that went down and the same
   * matter laid downhill. They are state — a snapshot keeps them, the digest
   * covers them, the water and the walk are derived from them — and they are the
   * only way a hand from outside changes the shape of the planet.
   */
  ground: GroundShift[];
  /** The next shift's number, for the same reason as `forceSeq`. */
  groundSeq: number;
  /**
   * The fronts burning in this world (S10). They are state — a snapshot keeps
   * them, the digest covers them, the ground they burnt is derived from them —
   * and they are the only way a hand from outside sets the vegetation alight.
   * Nothing in the engine starts a fire.
   */
  fires: Fire[];
  /** The next fire's number, for the same reason as `forceSeq`. */
  fireSeq: number;
  /**
   * The ground the band has eaten (S0/S4). It is state, not a cache of the seed:
   * the biosphere is a flow — a patch gives what is standing on it and grows
   * back at its biome's pace — so the food a body senses on a tile it stripped
   * yesterday is a fact about the world's history, not about its geology. In the
   * snapshot, in the digest, and the object the body layer indexes, so the visit
   * a body pays for is the visit the state records.
   */
  foraged: PickMark[];
  /**
   * The herds the band has taken from (unit 2 of the real-world programme).
   *
   * Like `foraged`, it is the **change** only: the population of the planet is a
   * pure function of the seed, the territory cell and the minute (`herdAt`), so
   * what the state keeps is where the band has eaten, and the animals themselves
   * are derived — a world that is infinite cannot be stored as a list of its
   * animals. In the snapshot, in the digest and handed to the body layer by
   * reference, so a take inside the tick is a take the save keeps.
   */
  herds: FaunaMark[];
  /**
   * What the band has learned from living (S5): one network, shared by every
   * body, and the training pool its steps are drawn from.
   *
   * It is state — in the snapshot, in the digest, and handed to the body layer
   * on every tick — because the same seed plus the same outcomes must decide the
   * same lives on a replay. A world whose people have not lived enough yet has a
   * policy at its first weights (`steps: 0`), which is a policy, not a gap.
   */
  policy: PolicyRecord;
  /**
   * The heaps the band has raised (unit 3 of the real-world programme).
   *
   * Unlike `foraged` and `herds`, this is not the change of a derived field: a
   * structure is matter the world has *moved* — taken from the tiles around it
   * and piled where a body put it — so what was raised is state in the full
   * sense. It is in the snapshot, in the digest and handed to the body layer by
   * reference, so a heap finished inside the tick is a heap the save keeps, the
   * shelter it gives is read on the next look, and the reload stands it exactly
   * where the hands left it.
   *
   * There is no `kind` in the engine's sense here: `kindId` is the id of the
   * concept the world invented, which is all a `create` effect can carry.
   */
  structures: Structure[];
  /**
   * The requests a hand has written on the ground (session 149).
   *
   * They are state — in the snapshot, in the digest, handed to the body layer by
   * reference — because a request is a fact of the world's history: a body may
   * have taken it this tick and the ask may lapse in a fortnight. Nothing here
   * instructs a body, and a world nobody touches carries none.
   */
  orders: WorkOrder[];
  /** The next request's number, for the same reason as `forceSeq`. */
  orderSeq: number;
}

/** One idea the world has produced, whether or not anybody holds it now. */
export interface CodexEntry {
  /** What makes two records versions of one idea (see `ruleSignature`). */
  signature: string;
  /** The first record of it the world produced. */
  conceptId: string;
  kind: string;
  label: string;
  /** The minute the idea first appeared. */
  since: number;
  /** The minute it was lost, or null while somebody still holds it. */
  until: number | null;
  /** How many times the same idea has come back after being lost. */
  rediscoveries: number;
}

export interface SimEvent {
  kind: string;
  severity: number;
  data: Record<string, unknown>;
}

export interface WorldRuntime {
  row: WorldRow;
  spawn: SpawnPoint;
  sim: SimState;
  /** Tile/weather/water caches for the band; rebuilt from the seed on reload. */
  bodyWorld: BodyWorld;
  /**
   * The digest of the state **as it was last written** — the row the runtime was
   * opened from, then whatever each save put on disk.
   *
   * It is not rebuilt from the live state to answer a question, and it must not
   * be: the digest of a deep world is a hash over tens of megabytes of JSON, and
   * a screen asking the world how it is must never pay for it. Measured on the
   * deployed store at tick 69 183 (46.6 MB of state): `JSON.stringify` alone
   * **962 ms**, and the old digest another **1 626 ms**, because `${a}${state}${b}`
   * builds one 93 MB string that has to be flattened before it can be hashed.
   * Asked on every poll of `/api/world/state`, that is what took the container
   * past its 768 MB limit (session 93). Every save already builds the JSON, so
   * there the digest costs one pass over the string — 80 ms, no flatten.
   *
   * Empty only for a runtime nobody has opened (a world built in a test).
   */
  digest: string;
  /**
   * How many entries of the journal are rows of `decision_journal` — the whole
   * table's count, which is the world's committed journal.
   *
   * It is **not** the length of `sim.journal`: a boot reads the tail
   * (`WORLD.JOURNAL_TAIL_ENTRIES`), so the array is a window and this number is
   * the stream. Zero for a runtime opened without a store (a test), and for a
   * snapshot written before the split (its inline journal is the whole journal,
   * and the first save is the migration).
   */
  journalSaved: number;
  /**
   * How many entries of `sim.journal` were rows of the table when the runtime
   * was opened — the window's own cursor.
   *
   * A save appends `journal.slice(journalLoaded)` — the entries the world
   * produced since boot — and never re-writes the window it was opened with.
   * Equal to the array's length on a fresh runtime; a boot that reads a tail of
   * 128 of 12 967 holds `journalLoaded` = 128 and `journalSaved` = 12 967.
   */
  journalLoaded: number;
  /** The digest of the entries already written, carried forward by each save. */
  journalHash: string;
}

const SPAWN_CACHE = new Map<number, SpawnPoint>();

export function spawnFor(seed: number): SpawnPoint {
  const hit = SPAWN_CACHE.get(seed);
  if (hit) return hit;
  const spawn = findSpawn(seed);
  SPAWN_CACHE.set(seed, spawn);
  // The weak point of this world's own ground is found here, once, while the
  // world is being built: the search reads a few hundred places of the terrain
  // field, and a tick must never pay for it. It is a cache of a pure function of
  // the seed, so a replay reaches the same vent in the same place.
  ventSiteOf(seed, spawn);
  return spawn;
}

/** The state of a world that has lived nothing yet. Used on create and on reset. */
export function freshSimState(seed: number, spawn: SpawnPoint, tick: number): SimState {
  const w = weatherAt(seed, tick, spawn.x, spawn.y, spawn.height);
  const bodyWorld = new BodyWorld(seed);
  const bodies = spawnBand(seed, spawn, tick, bodyWorld);
  // The place the band holds at t=0 is the ground it was born on: founded, not
  // declared — and handed to every body, so no one is standing on another ground
  // than the one they call home.
  const camp = foundedCamp(spawn.x, spawn.y, tick);
  rehome(bodies, camp);
  // The band is born in one people: every living body stands in it from the
  // first minute, and it lasts for as long as somebody living stands in it.
  const people = foundedPeople(tick);
  joinPeople(bodies, people);
  // The place the band is born on is already a settlement: the ground was
  // measured and its footprint recorded, and the reason is that they were born
  // there. No name and no kind — those are the world's to invent.
  const settlement = settleAt(bodyWorld, camp, tick, { by: null, because: 'born', fromId: null });
  // The place the band was born on answers for its ground from the first minute:
  // a claim is a fact of geography, not a thing somebody declares.
  const claim = claimAt(camp, tick);
  return {
    prevCategory: weatherCategory(w),
    prevTemp: w.temperature,
    prevWind: w.windSpeed,
    wetRun: 0,
    soil: 0.5,
    lastSampleTick: tick,
    lastEventAt: {},
    bodies,
    camps: [camp],
    peoples: [people],
    settlements: [settlement],
    claims: [claim],
    // At t=0 there is one place, so there is no ground two places answer for
    // and nothing to resent: the first grievance is an occasion to be lived.
    conflicts: [],
    // One people at t=0: nobody has taken from another people's ground yet.
    peopleConflicts: [],
    // No wrongs between two peoples yet: nothing has been laid down.
    accords: [],
    lastBodyTick: tick,
    bandSkipped: 0,
    // Nobody has spoken to anybody yet: the first exchange of the world is one
    // the mechanism has to bring about.
    talks: [],
    journal: [],
    codexHistory: [],
    forcings: [],
    forceSeq: 1,
    ground: [],
    groundSeq: 1,
    fires: [],
    fireSeq: 1,
    // Nobody has eaten yet, so no ground is thinner: the world at t=0 is the
    // biosphere the seed grew.
    foraged: [],
    // And no herd has lost an animal: the animals at t=0 are the ones the ground
    // founds (`herdAt`), and the first take is the first mark.
    herds: [],
    // The band's policy at t=0: the seed's tabula rasa. Every body of the band
    // proposes from it, and the first quiet hour any of them lives changes it.
    policy: freshWorldPolicy(seed),
    // Nobody has raised anything yet: a heap is matter a body moved, and at t=0
    // no hand has moved any. The first one is a concept's first consequence.
    structures: [],
    // And nothing has been asked of the band by anybody outside: a request is
    // something a hand writes, never something the world starts with.
    orders: [],
    orderSeq: 1,
  };
}

export function createRuntime(row: WorldRow, store?: Store): WorldRuntime {
  const spawn = spawnFor(row.seed);
  const bodyWorld = new BodyWorld(row.seed);
  /**
   * The journal is a table, not a member of the snapshot (see `worlds.sim_state`).
   *
   * A boot reads only its **tail** (`WORLD.JOURNAL_TAIL_ENTRIES`), not the whole
   * history: the table is the record and is never truncated, but a world that has
   * lived for months must not cost its process the whole journal at start. The
   * deployed journal was 12 967 entries and 276 MB on 2026-12-05, and reading it
   * whole (then hashing it whole) put the container past its 1.28 GB ceiling on
   * every boot. What a save appends is `journal.slice(journalLoaded)`, and the
   * digest is folded from the table in pages — here, at the boot, so that a
   * runtime is coherent whoever opened it.
   *
   * A snapshot written before the split still carries the journal inline: the
   * table is empty and the inline array **is** the record. It is kept whole
   * (`journalLoaded` = 0) so the first save migrates every entry — and that is
   * the only case in which the runtime holds a journal larger than the tail.
   */
  const written = store ? store.countJournal(row.id) : 0;
  const tail = store ? store.readJournalTail(row.id, WORLD.JOURNAL_TAIL_ENTRIES) : [];
  let sim: SimState;
  try {
    const parsed = JSON.parse(row.sim_state || '{}') as Partial<SimState>;
    if (parsed.prevCategory && typeof parsed.prevTemp === 'number') {
      // A body saved by an older build is brought up to the current record
      // (stature, pregnancy, parentage) instead of being read as a half-object.
      const bodies = (Array.isArray(parsed.bodies) && parsed.bodies.length ? parsed.bodies : spawnBand(row.seed, spawn, row.tick, bodyWorld))
        .map((b) => normalizeBody(b, row.tick));
      /**
       * The place the band holds. A snapshot written before there were places
       * holds none: the ground is founded on load, at the anchor the bodies
       * already share, and from then on the place is what moves. Its minute is
       * the load's because the world does not invent a founding it did not see.
       */
      let camps: Camp[];
      if (Array.isArray(parsed.camps) && parsed.camps.length) {
        camps = parsed.camps.map((camp) => ({
          ...foundedCamp(
            typeof camp.x === 'number' ? camp.x : spawn.x,
            typeof camp.y === 'number' ? camp.y : spawn.y,
            typeof camp.since === 'number' ? camp.since : row.tick,
          ),
          until: typeof camp.until === 'number' ? camp.until : null,
          strainedSince: typeof camp.strainedSince === 'number' ? camp.strainedSince : null,
          thinSince: typeof camp.thinSince === 'number' ? camp.thinSince : null,
          calmSince: typeof camp.calmSince === 'number' ? camp.calmSince : null,
          sentAt: typeof camp.sentAt === 'number' ? camp.sentAt : null,
          // A place written before the ground was read on an interval has not been
          // read yet: it is read on the next tick instead of inheriting a look
          // nobody gave it.
          regardedAt: typeof camp.regardedAt === 'number' ? camp.regardedAt : 0,
        }));
      } else {
        const home = bodies[0];
        camps = [foundedCamp(home ? home.homeX : spawn.x, home ? home.homeY : spawn.y, row.tick)];
      }
      /**
       * The settlements of the places that were founded under this record. A
       * snapshot written before a place kept its site and footprint holds none:
       * the past is not invented, and the next founding records its own.
       */
      const settlements = Array.isArray(parsed.settlements)
        ? (parsed.settlements.map((s) => normalizeSettlement(s)).filter((s): s is Settlement => s != null))
        : [];
      /**
       * Every body keeps the ground its own place names — the place it holds,
       * not "the" place: since a world can hold more than one (session 119), a
       * boot that rehomed everybody onto the last open camp would walk half a
       * world's people across the country on every restart. A body whose place
       * is not in the record keeps the anchor it was saved with.
       */
      for (const body of bodies) {
        const home = campOf(camps, body.campId);
        if (!home) continue;
        body.homeX = home.x;
        body.homeY = home.y;
      }
      /**
       * The peoples of the bodies. A snapshot written before there were peoples
       * holds none: the band is born into one on load, at the load's minute,
       * because the world does not invent a parting it never saw. A body saved
       * without a people (or naming one the record does not hold) stands in the
       * people most of its place stands in, or in the first people the world has
       * — never in none while it lives.
       */
      let peoples: People[];
      if (Array.isArray(parsed.peoples) && parsed.peoples.length) {
        peoples = parsed.peoples.map((p) => normalizePeople(p)).filter((p): p is People => p != null);
      } else {
        const born = foundedPeople(row.tick);
        peoples = [born];
        joinPeople(bodies, born);
      }
      for (const body of bodies) {
        if (body.cause) continue;
        if (peopleOf(peoples, body.peopleId)) continue;
        const stand = peopleOfCamp(peoples, bodies, body.campId) ?? peoples[0] ?? null;
        body.peopleId = stand ? stand.id : null;
      }
      sim = {
        prevCategory: parsed.prevCategory,
        prevTemp: parsed.prevTemp,
        prevWind: parsed.prevWind ?? 0,
        wetRun: parsed.wetRun ?? 0,
        soil: parsed.soil ?? 0.5,
        // A snapshot written before sampling was time-based has no marker: it
        // samples on the next tick instead of inventing a backlog of fronts.
        lastSampleTick: parsed.lastSampleTick ?? row.tick,
        lastEventAt: parsed.lastEventAt ?? {},
        // A snapshot written before the band existed spawns it once, from the
        // seed: the same people, at the same places, as any other run of it.
        bodies,
        camps,
        peoples,
        settlements,
        // A snapshot written before places answered for ground holds no claim
        // and no grievance: the past is not invented, `ensureClaims` lays the
        // claims of the places still held on the first tick and the next take
        // on another place's ground is the first occasion.
        claims: Array.isArray(parsed.claims)
          ? (parsed.claims.map((c) => normalizeClaim(c)).filter((c): c is Claim => c != null))
          : [],
        conflicts: Array.isArray(parsed.conflicts)
          ? (parsed.conflicts.map((c) => normalizeConflict(c)).filter((c): c is Conflict => c != null))
          : [],
        // A snapshot written before two peoples kept a record of wrongs holds
        // none: the past is not invented, and the next take between two
        // peoples opens the first one.
        peopleConflicts: Array.isArray(parsed.peopleConflicts)
          ? (parsed.peopleConflicts.map((p) => normalizePeopleConflict(p)).filter((p): p is PeopleConflict => p != null))
          : [],
        // A snapshot written before two peoples could lay their wrongs down
        // holds no accord: the past is not invented, and the next question is
        // asked over a record of wrongs the world lives later.
        accords: Array.isArray(parsed.accords)
          ? (parsed.accords.map((a) => normalizeAccord(a)).filter((a): a is Accord => a != null))
          : [],
        lastBodyTick: parsed.lastBodyTick ?? row.tick,
        bandSkipped: typeof parsed.bandSkipped === 'number' && parsed.bandSkipped >= 0 ? parsed.bandSkipped : 0,
        // A snapshot written before people spoke to each other is a band in the
        // middle of no conversation: the past is not invented. A conversation
        // whose minute is over when the world comes back is not resumed.
        talks: Array.isArray(parsed.talks)
          ? parsed.talks.filter((t) => !!t && typeof t.until === 'number' && t.until > row.tick)
          : [],
        journal: tail.length
          ? (tail as JournalEntry[])
          : Array.isArray(parsed.journal) ? parsed.journal : [],
        // A snapshot written before the archive existed has one that starts
        // empty: the world does not invent a past of concepts it never saw.
        codexHistory: Array.isArray(parsed.codexHistory) ? parsed.codexHistory : [],
        // A snapshot written before a hand could push the air is a world under
        // no perturbation, which is what it was.
        forcings: Array.isArray(parsed.forcings) ? parsed.forcings : [],
        forceSeq: typeof parsed.forceSeq === 'number' ? parsed.forceSeq : 1,
        // A snapshot written before a hand could move the ground is a planet
        // nobody has moved, which is what it was.
        ground: Array.isArray(parsed.ground) ? parsed.ground : [],
        groundSeq: typeof parsed.groundSeq === 'number' ? parsed.groundSeq : 1,
        // A snapshot written before the ground could burn is a world where it
        // never did, which is what it was. A front written before it had sectors
        // is brought up to the record as the round fire it was.
        fires: Array.isArray(parsed.fires) ? parsed.fires.map((f) => normalizeFire(f)) : [],
        fireSeq: typeof parsed.fireSeq === 'number' ? parsed.fireSeq : 1,
        // A snapshot written before the ground could be eaten is a band that had
        // never eaten there: the past is not invented, and the first patch it
        // strips is its first mark.
        foraged: Array.isArray(parsed.foraged) ? parsed.foraged : [],
        // A snapshot written before the band could take game is a world where it
        // never had: the past is not invented, and the first herd it takes from
        // is its first mark.
        herds: Array.isArray(parsed.herds) ? parsed.herds : [],
        // A snapshot written before the band learned from its own life is a
        // band at its first weights: the past is not invented, and the next hour
        // it lives is its first experience.
        policy: normalizeWorldPolicy(parsed.policy, row.seed),
        // A snapshot written before a hand could raise a heap is a band that
        // never did: the past is not invented, and the first heap it raises is
        // its first record. A heap written by an older record is re-derived, so
        // its height is the matter it holds, not a number a save happened to
        // write.
        structures: Array.isArray(parsed.structures)
          ? (parsed.structures.map((s) => normalizeStructure(s)).filter((s): s is Structure => s != null))
          : [],
        // A snapshot written before a hand could ask for work carries no
        // request, which is what that world was. A request written by an older
        // record is read field by field and dropped if it names no place.
        orders: Array.isArray(parsed.orders)
          ? (parsed.orders.map((o) => normalizeOrder(o)).filter((o): o is WorkOrder => o != null))
          : [],
        orderSeq: typeof parsed.orderSeq === 'number' ? parsed.orderSeq : 1,
      };
    } else {
      sim = freshSimState(row.seed, spawn, row.tick);
    }
  } catch {
    sim = freshSimState(row.seed, spawn, row.tick);
  }
  // A heap raised before this build held its ledger but dug no hole: the ground
  // is brought up to the record by reading it, never by a flag day — every
  // structure with a ledger and no cut yet gets one now, deterministically, so a
  // legacy snapshot opens as the world it describes and not as one where a heap
  // stands on ground that never gave it.
  sim.ground = withStructureCuts(sim.ground, sim.structures);
  // A world loaded with a speed this host cannot live is answered with the pace
  // it can: the header must never advertise a fast-forward that the calendar
  // would have to run ahead of its people to keep (see `maxLiveSpeed`).
  row.speed = Math.min(row.speed, maxLiveSpeed());
  /**
   * The two cursors of the journal, and what each one means:
   *
   * - `journalLoaded` = how many entries of the array are already rows of the
   *   table (a booted tail: all of them; a legacy inline journal: none, and the
   *   first save is the migration);
   * - `journalSaved` = how many rows the table held when the runtime was opened.
   *
   * A save appends `journal.slice(journalLoaded)` — the entries the world
   * produced since the boot — and starts them at `seq = journalSaved`. The
   * digest is the caller's to complete (`openRuntime`): the chronicle's length is
   * part of it and a runtime does not count events.
   */
  const legacy = written === 0 && tail.length === 0
    && Array.isArray((sim as { journal?: unknown[] }).journal) && (sim.journal as unknown[]).length > 0;
  const runtime: WorldRuntime = {
    row,
    spawn,
    sim,
    bodyWorld,
    digest: '',
    journalSaved: written,
    journalLoaded: legacy ? 0 : tail.length,
    // The hash of the rows the boot did not read is folded from the table in
    // pages: 276 MB of journal never sits in memory as one string, and the
    // digest a save continues is the digest of the whole record.
    journalHash: store && written > 0 ? store.foldJournal(row.id, 0, written, journalDigestOf) : '',
  };
  /**
   * A runtime opened from a snapshot stands on the same world a runtime that
   * stepped to it stands on: the caches of the body layer are the records the
   * snapshot holds (the ground eaten, the heaps raised, the herds taken from,
   * the weather in force), not an empty world that only fills on the next tick.
   * Without this a reloaded world read its ground as untouched until the next
   * step, so a save and the runtime that opened it disagreed for one tick.
   */
  bodyWorld.setForcings(sim.forcings);
  bodyWorld.setShifts(sim.ground);
  bodyWorld.setFires(sim.fires);
  bodyWorld.setPicks(sim.foraged);
  ensureClaims(runtime);
  bodyWorld.setClaims(sim.claims);
  bodyWorld.setHerds(sim.herds);
  bodyWorld.setPolicy(sim.policy);
  bodyWorld.setStructures(sim.structures);
  releaseOrders(sim.orders, sim.bodies);
  bodyWorld.setOrders(sim.orders);
  bodyWorld.now = row.tick;
  return runtime;
}

const RATE: Record<string, number> = {
  rain: 180,
  snow: 180,
  storm: 240,
  fog: 180,
  clear: 180,
  frost: 720,
  heat: 720,
  wind: 360,
  flood: 1440,
  drought: 1440,
};

/** Minutes between two weather samples of the tick. */
const SAMPLE_MINUTES = 4;

const WET: WeatherCategory[] = ['rain', 'snow', 'storm', 'hail'];

function severityOf(w: Weather): number {
  return Math.max(0, Math.min(1, w.precipitation / 20 + w.windSpeed / 30 + w.fog * 0.35 + Math.max(0, Math.abs(w.temperature - 15) - 15) / 30));
}

/**
 * The physical chronicle. It is not authored: an event exists only when the
 * weather field actually changes in a way a person standing there would notice.
 */
export function detectEvent(seed: number, spawn: SpawnPoint, sim: SimState, tick: number): SimEvent | null {
  // The air at the spawn is the air above the ground the world has: a hill that
  // grew there (or a bowl a hand dug) changes the height the weather is read at.
  const spawnHeight = sim.ground.length
    ? heightWith(seed, spawn.x, spawn.y, sim.ground)
    : spawn.height;
  const w = weatherAt(seed, tick, spawn.x, spawn.y, spawnHeight, sim.forcings);
  const category = weatherCategory(w);
  const isWet = WET.includes(category);
  const wasWet = WET.includes(sim.prevCategory);
  let kind: string | null = null;

  if (category !== sim.prevCategory) {
    if (isWet && !wasWet) {
      kind = category === 'snow' ? 'snow' : category === 'storm' || category === 'hail' ? 'storm' : 'rain';
    } else if (category === 'fog' && sim.prevCategory !== 'fog') {
      kind = 'fog';
    } else if (!isWet && category !== 'fog' && (wasWet || sim.prevCategory === 'fog')) {
      kind = 'clear';
    }
  }

  const rateOk = (k: string): boolean => tick - (sim.lastEventAt[k] ?? -Infinity) >= (RATE[k] ?? 180);

  if (kind && rateOk(kind)) {
    sim.lastEventAt[kind] = tick;
    const data = {
      temperature: round(w.temperature, 1),
      precipitation: round(w.precipitation, 2),
      precipitationKind: w.precipKind,
      humidity: round(w.humidity, 3),
      pressure: round(w.pressure, 1),
      cloud: round(w.cloud, 3),
      windSpeed: round(w.windSpeed, 1),
      windFrom: windCompass(w.windDir),
      visibility: round(w.visibility, 2),
      category,
      place: { x: spawn.x, y: spawn.y, height: round(spawn.height, 1), biome: spawn.biome },
      clock: worldTime(tick),
    };
    const out: SimEvent = { kind, severity: round(severityOf(w), 3), data };
    sim.prevCategory = category;
    sim.prevTemp = w.temperature;
    sim.prevWind = w.windSpeed;
    sim.wetRun = w.precipitation > 14 ? sim.wetRun + 1 : 0;
    return out;
  }

  // Soil water is a real state with memory, not a reading: it integrates what
  // fell and what evaporated. A long dry spell is what a drought *is*.
  const previousSoil = sim.soil;
  const alpha = Math.min(1, SAMPLE_MINUTES / (WORLD.SOIL_MOISTURE_TAU_HOURS * 60));
  sim.soil = Math.max(0, Math.min(1, sim.soil + (w.wetness - sim.soil) * alpha));
  if (previousSoil >= 0.2 && sim.soil < 0.12 && rateOk('drought')) {
    sim.lastEventAt.drought = tick;
    sim.prevTemp = w.temperature;
    sim.prevCategory = category;
    return {
      kind: 'drought',
      severity: round(Math.min(1, (0.2 - sim.soil) / 0.2), 3),
      data: { soil: round(sim.soil, 3), temperature: round(w.temperature, 1), clock: worldTime(tick) },
    };
  }

  if (sim.prevTemp >= 0 && w.temperature < 0 && rateOk('frost')) {
    sim.lastEventAt.frost = tick;
    sim.prevTemp = w.temperature;
    sim.prevCategory = category;
    return { kind: 'frost', severity: round(Math.min(1, -w.temperature / 12), 3), data: { temperature: round(w.temperature, 1), clock: worldTime(tick) } };
  }
  if (sim.prevTemp < 32 && w.temperature >= 32 && rateOk('heat')) {
    sim.lastEventAt.heat = tick;
    sim.prevTemp = w.temperature;
    sim.prevCategory = category;
    return { kind: 'heat', severity: round(Math.min(1, (w.temperature - 30) / 14), 3), data: { temperature: round(w.temperature, 1), clock: worldTime(tick) } };
  }
  if (sim.prevWind < 18 && w.windSpeed >= 18 && rateOk('wind')) {
    sim.lastEventAt.wind = tick;
    sim.prevWind = w.windSpeed;
    sim.prevCategory = category;
    sim.prevTemp = w.temperature;
    return { kind: 'wind', severity: round(Math.min(1, w.windSpeed / 28), 3), data: { windSpeed: round(w.windSpeed, 1), windFrom: windCompass(w.windDir), clock: worldTime(tick) } };
  }
  if (w.precipitation > 14) sim.wetRun += 1;
  else sim.wetRun = 0;
  if (sim.wetRun >= 4 && rateOk('flood')) {
    sim.lastEventAt.flood = tick;
    sim.wetRun = 0;
    return {
      kind: 'flood',
      severity: round(Math.min(1, w.precipitation / 24), 3),
      data: { precipitation: round(w.precipitation, 2), windSpeed: round(w.windSpeed, 1), clock: worldTime(tick) },
    };
  }

  sim.prevCategory = category;
  sim.prevTemp = w.temperature;
  sim.prevWind = w.windSpeed;
  return null;
}

export interface StepResult {
  event: SimEvent | null;
  events: SimEvent[];
}

/**
 * One step of the fronts the world has burning.
 *
 * A fire is *not* a script: every sector of every front advances at the rate
 * the air and the ground under *its own head* allow (`advanceFire`), and a front
 * whose sectors are all stopped — rain, damp air, open water, bare ground — goes
 * out, which is a thing the weather did and not an entry in a table. The only
 * numbers written down here are the rules of the mechanism, and every one of
 * them is in `FIRE`.
 *
 * The band is not stepped here: the bodies read the fires through `BodyWorld`
 * on the same tick, so a body in the flame front of *this* minute is burnt in
 * this minute.
 */
function advanceFires(rt: WorldRuntime): SimEvent[] {
  if (rt.sim.fires.length === 0) return [];
  const out: SimEvent[] = [];
  const tick = rt.row.tick;
  const dtMinutes = simMinutesPerTick() * rt.row.speed;
  let changed = false;
  const fires = rt.sim.fires.map((fire) => {
    if (fire.until != null) return fire;
    const step = advanceFire(rt.row.seed, fire, tick, dtMinutes, rt.sim.forcings);
    const moved = step.fire.radii !== fire.radii;
    if (moved) changed = true;
    if (step.stopped == null) return step.fire;
    const areaTiles = burntAreaTiles(step.fire);
    out.push({
      kind: 'fire',
      // Severity is the chronicle's weight, not a cap: the ground a front has
      // taken is reported against one reference area and clamps at 1.
      severity: round(Math.min(1, areaTiles / FIRE.SEVERITY_AREA_TILES), 3),
      data: {
        state: 'out',
        // What stopped it: the ground or the air, read by the same mechanism
        // that ran it. Never a name chosen here.
        reason: step.stopped,
        at: { x: step.fire.x, y: step.fire.y },
        minutes: Math.round(tick - step.fire.tick),
        tiles: Math.round(areaTiles),
        reachTiles: round(fireReach(step.fire), 1),
        by: step.fire.by,
      },
    });
    return { ...step.fire, until: tick };
  });
  // A record outlives its flames only as long as its scar: `burntAt` gives the
  // ground back over `FIRE.REGROWTH_DAYS`, and after that the record draws
  // nothing and the ground it describes is the ground the seed gives again, so
  // dropping it loses nothing and a world of a thousand years does not carry
  // every fire it ever had. Replaced, never mutated: the body layer and the
  // browser compare that way.
  const grown = FIRE.REGROWTH_DAYS * WORLD.MINUTES_PER_DAY;
  const kept = fires.filter((fire) => fire.until == null || tick - fire.until <= grown);
  if (kept.length !== rt.sim.fires.length) changed = true;
  if (changed) rt.sim.fires = kept;
  return out;
}

/**
 * The storms the world raises itself.
 *
 * A storm is a perturbation of the air whose centre travels (`front.ts`), and
 * the world decides to raise one on the minute it crosses into a new bucket of
 * simulated time: `stormInBucket` is a pure function of the seed and that
 * bucket, so the weather a world meets is history and not a coincidence of when
 * the server happened to tick. The air of the place decides whether the bucket
 * carries one at all, which is why there is no list of disasters here and no
 * name of a weather: the numbers of the mechanism and the state of the sky.
 *
 * A world nobody plays has storms, and the chronicle says so: that is the point
 * of the mechanism, and the reason it is in the tick and not behind an act.
 */
function advanceStorms(rt: WorldRuntime, prevTick: number): SimEvent[] {
  const B = WORLD.STORM_BUCKET_MINUTES;
  const tick = rt.row.tick;
  const bucket = Math.floor(tick / B);
  if (Math.floor(prevTick / B) === bucket) return [];
  // Crossing into the bucket the clock has just entered: its own minute is the
  // one a storm is born on, so a replay that passes the same minute raises it.
  const storm = stormInBucket(rt.row.seed, bucket, rt.spawn);
  if (!storm) return [];
  // A storm already in the air (a reload, a paused world resumed) is not born
  // twice: the world's own weather cannot be doubled by how it was restarted.
  if (rt.sim.forcings.some((f) => f.system === storm.id)) return [];
  const records = stormForcings(storm);
  // Replaced, never mutated: the body layer and the browser compare by reference.
  rt.sim.forcings = [...rt.sim.forcings, ...records];
  const air = weatherAt(rt.row.seed, tick, storm.x, storm.y, undefined, rt.sim.forcings);
  return [{
    kind: 'storm',
    severity: round(Math.min(1, storm.strength), 3),
    data: {
      state: 'formed',
      at: { x: storm.x, y: storm.y },
      radiusTiles: Math.round(storm.radiusTiles),
      minutes: Math.round(storm.until - storm.from),
      strength: round(storm.strength, 3),
      windSpeed: round(air.windSpeed, 1),
      windFrom: windCompass(air.windDir),
      driftTilesPerHour: round(storm.driftTilesPerHour, 1),
      by: 'world',
      clock: worldTime(tick),
    },
  }];
}

/**
 * The ground the world strikes itself.
 *
 * A fall is matter, and the world already has matter (`fall.ts`): the impact
 * leaves a `GroundShift` — a bowl with its own ejecta laid downhill — some
 * `Fire`s where it threw something burning onto ground that can take it, and the
 * injuries of the bodies the blast reached. Nothing new enters the state: what
 * the fall leaves behind are records the world already keeps, and the crater,
 * the burnt ground and the wounds are read from them by everything else.
 *
 * It is decided on the bucket of simulated time the clock crosses into, from the
 * seed alone, so the world strikes the same ground at the same minute on a
 * replay. The world's own falls are bounded in energy (`FALL_WORLD_ENERGY_*`)
 * because a crater is derived from the seed's own field across its whole bowl
 * and the tick has fifty milliseconds; a hand calls a big one outside the tick.
 */
function advanceFalls(rt: WorldRuntime, prevTick: number): SimEvent[] {
  const B = WORLD.FALL_BUCKET_MINUTES;
  const tick = rt.row.tick;
  const bucket = Math.floor(tick / B);
  if (Math.floor(prevTick / B) === bucket) return [];
  const fall = fallInBucket(rt.row.seed, bucket, rt.spawn);
  if (!fall) return [];
  // The id is the bucket's: a world restored just before its own impact cannot
  // strike the same ground twice.
  const shiftId = `fall-${rt.row.seed.toString(36)}-${bucket}`;
  if (rt.sim.ground.some((s) => s.id === shiftId)) return [];
  const shift = fallShift(fall, shiftId);
  const fires = fallFires(rt.row.seed, fall, rt.sim.fireSeq);
  // Replaced, never mutated: the body layer, the renderer and the browser
  // compare these lists by content.
  rt.sim.ground = [...rt.sim.ground, shift];
  if (fires.length > 0) {
    rt.sim.fireSeq += fires.length;
    rt.sim.fires = [...rt.sim.fires, ...fires];
  }
  const hits = blastHits(fall, rt.sim.bodies);
  for (const hit of hits) {
    const body = rt.sim.bodies.find((b) => b.id === hit.bodyId);
    if (!body) continue;
    // The blast adds a wound and takes health; whether the body dies of it is
    // its own physiology's business, on the ticks that follow.
    body.injury = Math.min(1, body.injury + hit.injury);
    body.health = Math.max(0, body.health - hit.health);
  }
  const c = craterOf(fall.energyT);
  return [{
    kind: 'fall',
    severity: fallSeverity(fall.energyT),
    data: {
      at: { x: fall.x, y: fall.y },
      energyT: fall.energyT,
      radiusTiles: Math.round(c.radiusTiles),
      depthM: Math.round(c.depthM * 10) / 10,
      blastRadiusTiles: Math.round(c.blastRadiusTiles),
      hurt: hits.length,
      fires: fires.length,
      groundId: shift.id,
      by: 'world',
      clock: worldTime(tick),
    },
  }];
}

/**
 * The ground the world builds itself.
 *
 * An eruption is the third geometry of matter moving (`eruption.ts`): the record
 * it leaves in `rt.sim.ground` is a `GroundShift` like a bowl is, so the tiles,
 * the water, the walk and the drawing read it with no idea that a mountain came
 * up from below. What is new here is only *where* it happens — the world weighs
 * the places inside its reach and opens a vent only where **its own ground is
 * volcanic rock** — and that the ledger is open to depth: the record states what
 * came up and what went back down, so nothing is quietly invented.
 *
 * It is decided on the bucket of simulated time the clock crosses into, from the
 * seed alone. The world's own volumes are bounded (`ERUPT_WORLD_M3_*`) because a
 * cone is derived from the field across its whole footprint and the tick has
 * fifty milliseconds; a hand opens a bigger vent outside the tick.
 */
function advanceEruptions(rt: WorldRuntime, prevTick: number): SimEvent[] {
  const B = WORLD.ERUPT_BUCKET_MINUTES;
  const tick = rt.row.tick;
  const bucket = Math.floor(tick / B);
  if (Math.floor(prevTick / B) === bucket) return [];
  const eruption = eruptionInBucket(rt.row.seed, bucket, rt.spawn);
  if (!eruption) return [];
  // The id is the bucket's: a world restored just before its own eruption cannot
  // open the same vent twice.
  const shiftId = `vent-${rt.row.seed.toString(36)}-${bucket}`;
  if (rt.sim.ground.some((s) => s.id === shiftId)) return [];
  const shift = ventShift(eruption, rt.row.seed, shiftId);
  const field = ventFieldOf(shift);
  if (!field) return [];
  // Replaced, never mutated: the body layer, the renderer and the browser
  // compare these lists by content.
  rt.sim.ground = [...rt.sim.ground, shift];
  const fires = ventFires(rt.row.seed, shift, rt.sim.fireSeq);
  if (fires.length > 0) {
    rt.sim.fireSeq += fires.length;
    rt.sim.fires = [...rt.sim.fires, ...fires];
  }
  const hits = ventHits(field, rt.sim.bodies);
  for (const hit of hits) {
    const body = rt.sim.bodies.find((b) => b.id === hit.bodyId);
    if (!body) continue;
    // The mouth adds a wound and takes health; whether the body dies of it is its
    // own physiology's business, on the ticks that follow.
    body.injury = Math.min(1, body.injury + hit.injury);
    body.health = Math.max(0, body.health - hit.health);
  }
  return [{
    kind: 'vent',
    severity: eruptionSeverity(eruption.liftedM3),
    data: {
      at: { x: eruption.x, y: eruption.y },
      liftedM3: Math.round(eruption.liftedM3),
      returnedM3: Math.round(shift.vent?.returnedM3 ?? 0),
      coneM: Math.round(field.coneM),
      coneTiles: Math.round(field.coneTiles),
      craterM: Math.round(field.craterM),
      flowTiles: Math.round(field.flowTiles),
      hurt: hits.length,
      fires: fires.length,
      groundId: shift.id,
      by: 'world',
      clock: worldTime(tick),
    },
  }];
}

/**
 * The ground the world breaks itself.
 *
 * A rupture is the other geometry of matter moving (`fault.ts`): the record it
 * leaves in `rt.sim.ground` is a `GroundShift` like a bowl is, so the tiles, the
 * water, the walk and the drawing read it with no idea that it was a line. What
 * is new here is only *where* it happens: the world weighs the places inside its
 * reach and breaks the most broken of them, which is why its quakes are on the
 * ranges and a plain has none.
 *
 * It is decided on the bucket of simulated time the clock crosses into, from the
 * seed alone, so a replay breaks the same ground at the same minute. The world's
 * own throws are bounded (`FAULT_WORLD_THROW_*`) because a rupture is derived
 * from the seed's own field along its whole band and the tick has fifty
 * milliseconds; a hand raises a bigger one outside the tick.
 */
function advanceFaults(rt: WorldRuntime, prevTick: number): SimEvent[] {
  const B = WORLD.FAULT_BUCKET_MINUTES;
  const tick = rt.row.tick;
  const bucket = Math.floor(tick / B);
  if (Math.floor(prevTick / B) === bucket) return [];
  const quake = quakeInBucket(rt.row.seed, bucket, rt.spawn);
  if (!quake) return [];
  // The id is the bucket's: a world restored just before its own rupture cannot
  // break the same ground twice.
  const shiftId = `fault-${rt.row.seed.toString(36)}-${bucket}`;
  if (rt.sim.ground.some((s) => s.id === shiftId)) return [];
  const shift = faultShift(quake, shiftId);
  const field = faultFieldOf(shift);
  if (!field) return [];
  // Replaced, never mutated: the body layer, the renderer and the browser
  // compare these lists by content.
  rt.sim.ground = [...rt.sim.ground, shift];
  const hits = faultHits(field, rt.sim.bodies);
  for (const hit of hits) {
    const body = rt.sim.bodies.find((b) => b.id === hit.bodyId);
    if (!body) continue;
    // The jolt adds a wound and takes health; whether the body dies of it is its
    // own physiology's business, on the ticks that follow.
    body.injury = Math.min(1, body.injury + hit.injury);
    body.health = Math.max(0, body.health - hit.health);
  }
  return [{
    kind: 'quake',
    severity: faultSeverity(quake.throwM, quake.lengthTiles),
    data: {
      at: { x: quake.x, y: quake.y },
      throwM: round(quake.throwM, 2),
      lengthTiles: round(quake.lengthTiles, 1),
      widthTiles: round(field.widthTiles, 1),
      bearingDeg: round((quake.bearing * 180) / Math.PI, 0),
      hurt: hits.length,
      groundId: shift.id,
      by: 'world',
      clock: worldTime(tick),
    },
  }];
}

/**
 * One server tick. It advances the simulated clock by a *fraction* of a minute:
 * at 1x that fraction is SIM_MINUTES_PER_REAL_SECOND × the interval, so one
 * simulated day lasts exactly WORLD.REAL_SECONDS_PER_DAY of real time (ten
 * minutes, one simulated hour = 25 real seconds at 1x) and 1x / 2x / 4x / 8x
 * all mean the same thing whatever the interval is.
 */
/**
 * A conversation whose minute is over: the two bodies are released, and what the
 * encounter was *worth* to them is written down.
 *
 * This is the deterministic half of the mechanism, and it is the half that does
 * not need a model at all: the bond moves because two people stood within arm's
 * reach of each other for ten measured minutes, never because of what a model
 * wrote (`relation.keptCompany`). A world with the gateway off keeps exactly the
 * same bonds, and a body that died mid-sentence leaves no debt behind.
 */
function settleTalks(rt: WorldRuntime): void {
  if (!rt.sim.talks.length) return;
  const tick = rt.row.tick;
  const live: Talk[] = [];
  for (const talk of rt.sim.talks) {
    if (talk.until > tick) {
      live.push(talk);
      continue;
    }
    const a = rt.sim.bodies.find((body) => body.id === talk.a);
    const b = rt.sim.bodies.find((body) => body.id === talk.b);
    if (a && b && !a.cause && !b.cause) keptCompany(a, b, Math.round(talkMinutes(talk)), tick);
    if (a) releaseTalk(a, talk);
    if (b) releaseTalk(b, talk);
  }
  // Replaced, never mutated: the browser compares the lists it is sent.
  if (live.length !== rt.sim.talks.length) rt.sim.talks = live;
}

export function stepRuntime(rt: WorldRuntime): SimEvent[] {
  if (rt.row.paused) return [];
  const prevTick = rt.row.tick;
  /**
   * The one clock may not outrun the people who live it. A tick advances the
   * calendar by at most what the band can be stepped through
   * (`WORLD.BAND_MINUTES_PER_TICK`): the rest of the request is not owed to
   * anybody, because a year the band did not live is a year that did not happen
   * to it — and every one of its ages, pregnancies and deaths is read off the
   * same clock. Above the band's capacity the world's answer to a faster request
   * is `maxLiveSpeed`, which the world's own speed is snapped to when it is set;
   * this line is the guarantee even if the interval or an old snapshot asks for
   * more (see the dated decision in `project_vision.md`, session 83).
   */
  const asked = simMinutesPerTick() * rt.row.speed;
  rt.row.tick += Math.min(asked, WORLD.BAND_MINUTES_PER_TICK);
  const out: SimEvent[] = [];
  // A conversation that ran out before anybody decided anything: the two bodies
  // are free again, and what it did to their bond is recorded before the band
  // takes its next step.
  settleTalks(rt);
  // A perturbation whose time is over has no effect at all — `forcingAt` returns
  // zero outside its window — so the tick drops the record instead of carrying a
  // dead number for ever. This is an expiry, not a truncation: nothing that is
  // still acting on the world is removed, and the chronicle keeps what happened.
  let expired = false;
  for (const f of rt.sim.forcings) if (f.until <= rt.row.tick) { expired = true; break; }
  if (expired) rt.sim.forcings = rt.sim.forcings.filter((f) => f.until > rt.row.tick);
  // The world raises its own weather before anybody reads the sky: the storm of
  // this minute is in force for the fire, the soil and the bodies of this minute.
  out.push(...advanceStorms(rt, prevTick));
  // And it strikes its own ground, rarely: the bowl, the fires and the wounds of
  // an impact are the same records a hand's act writes, so everything that walks,
  // drinks, burns or is drawn reads them without knowing who called them down.
  out.push(...advanceFalls(rt, prevTick));
  // And it breaks its own ground, where the ground was already broken: a
  // rupture is a `GroundShift` like a bowl, so the scarp is drawn, walked and
  // wetted by machinery that never learns there was an earthquake.
  out.push(...advanceFaults(rt, prevTick));
  // And it builds its own ground, where its own ground is volcanic: a vent is a
  // `GroundShift` like a bowl, so the cone is drawn, walked and wetted by the
  // machinery that never learns a mountain came up from below.
  out.push(...advanceEruptions(rt, prevTick));
  // The band breathes the air of the world, perturbations included: handed in
  // once per tick, and the body layer sees the same weather as the sky.
  out.push(...advanceFires(rt));
  rt.bodyWorld.setForcings(rt.sim.forcings);
  // The band stands on the ground the world has, moved hills included: handed in
  // once per tick, so the tiles, the water and the air above them are one world.
  rt.bodyWorld.setShifts(rt.sim.ground);
  // The fronts the world has: the ground a body forages on, the canopy it
  // shelters under and the heat that burns it are read from these records.
  rt.bodyWorld.setFires(rt.sim.fires);
  // The ground the band has eaten: handed in by reference, like the fires, so a
  // take inside the tick is written to the list the snapshot saves — the world
  // cannot eat a patch and forget that it did.
  rt.bodyWorld.setPicks(rt.sim.foraged);
  // Every held place answers for its ground before the band walks the tick: the
  // claims are handed in by reference, so a take inside the tick is checked
  // against the very list the snapshot saves (S6, issue #12).
  ensureClaims(rt);
  rt.bodyWorld.setClaims(rt.sim.claims);
  // The herds the band has taken from, handed in the same way: the animals the
  // senses read and the map draws are derived from the seed, and the only thing
  // the world keeps about them is what was taken.
  rt.bodyWorld.setHerds(rt.sim.herds);
  // The band decides from the policy the snapshot holds (S5): the same weights
  // the digest covers, so a replay decides the same lives. A training step taken
  // inside the tick mutates this very record, which is why it is handed in by
  // reference and saved with the world.
  rt.bodyWorld.setPolicy(rt.sim.policy);
  // The heaps the band has raised, handed in by reference like the picks and the
  // herds: the shelter a body reads on its next look is the shelter of the heap
  // a body finished this tick, and what a finish writes goes into the very list
  // the snapshot saves.
  rt.bodyWorld.setStructures(rt.sim.structures);
  // And the requests a hand has left on the ground, by reference for the same
  // reason: a body that picks one up writes it where the snapshot saves it, and
  // a body that finds the ground cannot take it lapses it there. A request whose
  // taker has put the work down stands again before anybody looks at it, so a
  // hand's ask is never held by a body that is no longer carrying it.
  releaseOrders(rt.sim.orders, rt.sim.bodies);
  rt.bodyWorld.setOrders(rt.sim.orders);
  rt.bodyWorld.now = rt.row.tick;
  out.push(...stepBand(rt));
  // Sample the weather every SAMPLE_MINUTES of simulated time: enough to catch
  // fronts, cheap enough to stay far from the 50 ms tick budget. A faster world
  // speed samples more often in real time because it *is* moving faster.
  const due = rt.row.tick - rt.sim.lastSampleTick >= SAMPLE_MINUTES;
  if (due) {
    rt.sim.lastSampleTick = rt.row.tick;
    const event = detectEvent(rt.row.seed, rt.spawn, rt.sim, rt.row.tick);
    if (event) out.push(event);
  }
  return out;
}

/**
 * Add the cut a heap left, when a heap that has just been finished is on the
 * ground and its hole is not yet in the elevation field.
 *
 * A heap is matter lifted off the tiles around it (`structure.taken`), so the
 * ground those tiles lost must go down by exactly what the heap holds — the same
 * fact in the elevation field, so the tiles, the water, the slope a body climbs
 * and the air above the new height all agree with the mass standing next to
 * them. It is idempotent: a structure whose cut is already in the field adds
 * nothing, so a reload that re-emits the event or a replay that runs the same
 * tick twice cannot dig the same ground twice.
 */
function applyStructureCut(rt: WorldRuntime, structureId: string): void {
  const structure = rt.sim.structures.find((s) => s.id === structureId);
  if (!structure) return;
  const id = `cut:${structure.id}`;
  if (rt.sim.ground.some((s) => s.id === id)) return;
  const cut = cutShiftOf(structure);
  if (!cut) return;
  // A new array, never a mutation in place: the body layer and the browser both
  // compare the ground list by identity. The band is handed the new field at once
  // so the rest of this tick walks on the ground the heap really stands on.
  rt.sim.ground = [...rt.sim.ground, cut];
  rt.bodyWorld.setShifts(rt.sim.ground);
}

/**
 * The ground a snapshot holds, brought up to the record by reading it.
 *
 * A world written before heaps dug holes carries structures with a ledger and an
 * elevation field that never heard of them. Every such structure gets its cut
 * here, once, in ledger order — deterministic, and idempotent on a ground that
 * already has one.
 */
function withStructureCuts(
  ground: readonly GroundShift[],
  structures: readonly Structure[],
): GroundShift[] {
  if (structures.length === 0) return ground as GroundShift[];
  const have = new Set(ground.map((s) => s.id));
  let out: GroundShift[] | null = null;
  for (const structure of structures) {
    const id = `cut:${structure.id}`;
    if (have.has(id)) continue;
    const cut = cutShiftOf(structure);
    if (!cut) continue;
    if (!out) out = [...ground];
    out.push(cut);
    have.add(id);
  }
  return out ?? (ground as GroundShift[]);
}

/**
 * Physiology step of the band, at the pace of the simulated clock.
 *
 * The body layer is deterministic and pure in the seed, the tick and its own
 * state, so the band lives at the pace of the clock whatever the server
 * interval is: it advances by the simulated time the tick advanced, cut into
 * slices of at most `BODY.MAX_STEP_MINUTES`. It never reads the wall clock and
 * never waits on anything.
 *
 * A tick pays for at most `WORLD.BAND_SLICES_MAX` slices (8 × 2 minutes at the
 * constants of this build), and that budget is also the bound of the clock
 * (`WORLD.BAND_MINUTES_PER_TICK`): the tick never hands the band more time than
 * these slices cover, so this loop always covers what it is given and the
 * remainder is zero. Handing the band nine-day slices is not a coarser world but
 * a dead one — every body would starve in the same instant, because no decision
 * fits inside the slice — so the answer to a faster request is a slower
 * calendar, not a band that skips its own life. `bandSkipped` stays a field of
 * the state because an old snapshot or a longer tick interval can still owe the
 * band minutes; when that happens they are counted here and reported in
 * `world.band` rather than hidden.
 */
function stepBand(rt: WorldRuntime): SimEvent[] {
  const out: SimEvent[] = [];
  // The band lives in the same time as the clock: it is stepped by exactly what
  // the tick advanced, in slices of at most `MAX_STEP_MINUTES`. At 1× that is
  // 0.6 simulated minutes per tick and a third of a metre of walking (1.35 m per
  // real second over the 250 ms tick), which is a step and not a teleport.
  let remaining = rt.row.tick - rt.sim.lastBodyTick;
  let guard = 0;
  while (remaining > 1e-6 && guard < WORLD.BAND_SLICES_MAX) {
    const dt = Math.min(BODY.MAX_STEP_MINUTES, remaining);
    guard++;
    rt.sim.lastBodyTick += dt;
    remaining -= dt;
    const events: BodyEvent[] = stepBodies(rt.bodyWorld, rt.sim.bodies, rt.sim.lastBodyTick, dt);
    const slice: SimEvent[] = [];
    for (const e of events) {
      // A place being taken is not a line in the chronicle but a change of
      // state: the band's ground moves on this minute, so the next slice is
      // already walked toward the new home.
      if (e.kind === 'camp') {
        takePlace(rt, e, rt.sim.lastBodyTick, out);
        continue;
      }
      // A take on another place's ground is an occasion between two places,
      // not a line of the chronicle of what happens to one body: the server
      // opens or feeds the grievance and the grievance speaks on its own clock.
      if (e.kind === 'press') {
        takePress(rt, e, rt.sim.lastBodyTick, out);
        continue;
      }
      // A heap that has just been finished digs its hole now, inside the same
      // slice the body finished it: the ground goes down where the matter was
      // taken, so the shelter the body reads next is the shelter of a heap the
      // ground really gave it. The event is still written to the chronicle below.
      // A `structure` line is either a heap that now stands or the verdict of a
      // heap's trial (`data.state`). Only a heap that stands digs its hole; a
      // verdict names a heap whose cut is already on the ground.
      if (e.kind === 'structure' && typeof e.data.state !== 'string') {
        const structureId = typeof e.data.structureId === 'string' ? e.data.structureId : null;
        if (structureId) applyStructureCut(rt, structureId);
      }
      slice.push({
        kind: e.kind,
        severity: e.severity,
        data: { ...e.data, bodyId: e.bodyId, clock: worldTime(rt.sim.lastBodyTick) },
      });
    }
    // What the chronicle will say happened to an idea — born, copied, lost — is
    // read here, once, from the events themselves: the archive is fed by the
    // world's own history and never by a second calculation of it.
    settleCodex(rt, slice, rt.sim.lastBodyTick);
    out.push(...slice);
  }
  // What the slices did not cover is the band's debt at warp: the clock keeps
  // it (the calendar has already lived it) and the band does not. Counted, not
  // hidden — `world.band.skippedMinutes` is where a screen or a test reads it.
  const unpaid = rt.row.tick - rt.sim.lastBodyTick;
  if (unpaid > 1e-6) {
    rt.sim.bandSkipped += unpaid;
    rt.sim.lastBodyTick = rt.row.tick;
  }
  // A body the air has taken back entirely leaves the state: there is nothing
  // left to draw, to perceive or to visit. It is not a truncation of history —
  // the death is in the chronicle and in the memories of everybody who was
  // there — it is matter returning to the ground, and the record of it stops
  // being a body. The replacement is a new array, never a mutation in place:
  // the body layer and the browser both compare by identity.
  const gone = rt.sim.bodies.filter((b) => b.cause && (b.decay ?? 0) >= DECAY.GONE_AT);
  if (gone.length) rt.sim.bodies = rt.sim.bodies.filter((b) => !(b.cause && (b.decay ?? 0) >= DECAY.GONE_AT));
  // Every place the world holds, read once per tick after the band has lived it:
  // a strain is a duration and not an instant, and another ground is looked for
  // at most every `CAMP.RECONSIDER_MINUTES`. A place nobody holds is left.
  stepCamp(rt, out);
  // The peoples nobody living stands in any more close after the band has
  // lived the tick: a people outlives the places it holds, and ends only when
  // its last living holder is gone.
  stepPeoples(rt, out);
  // The grievances between places whose ground overlaps, read once per tick
  // after the band has lived it: an overlap spent or gone quiet ends here, and
  // a place that resents sends its own people to work the ground (S6, #12).
  stepConflict(rt, out);
  // The wrongs between two peoples, read after the places have had their say:
  // a record opened by a take closes when a year passes without one or when
  // one of the two peoples is no more (S6, #27).
  stepPeopleConflicts(rt, out);
  // The wrongs a record still holds keep the two peoples' places at their
  // shared ground once it has rested: a grievance between places is one
  // occasion, a record of wrongs outlives it (S6, #27).
  pressForWrongs(rt);
  // The accords between two peoples, read after the wrongs have been closed:
  // one whose peoples still stand closes `kept` when it has lasted its life,
  // and one whose people is no more closes `ended` (S6, #27).
  stepAccords(rt, out);
  // The requests the hand wrote: one that a heap has answered, and one nobody
  // took in time. Closed here, after the band has lived the tick, so the answer
  // to a hand is said once and by one reader.
  const orders = stepOrders(rt.sim.orders, rt.sim.lastBodyTick);
  if (orders.kept.length !== rt.sim.orders.length) rt.sim.orders = orders.kept;
  for (const e of orders.events) out.push(orderEvent(e));
  return out;
}

/** What the chronicle says of a request the world has finished with. */
function orderEvent(e: OrderEvent): SimEvent {
  return {
    kind: 'order',
    severity: e.kind === 'raised' ? 0.15 : 0.05,
    data: {
      orderId: e.orderId,
      state: e.kind,
      structureId: e.structureId,
      bodyId: e.takenBy,
      x: e.x,
      y: e.y,
      since: e.since,
      minutes: Math.round(e.minutes),
      clock: worldTime(e.since),
    },
  };
}

/**
 * The place the band holds, and the day it stops feeding them (S6).
 *
 * This is the *reflex* of the group, not its mind: it measures the ground and
 * the bodies, and when the band has been hungry for `CAMP.PATIENCE_MINUTES` it
 * hands one body the errand of walking to the nearest ground that would feed
 * them better. The errand is written into the same `intent` channel a
 * deliberation uses — the body layer cannot tell them apart, and does not need
 * to — so the world keeps moving when no model answers, and a deliberation that
 * says `settle` on its own takes the same road.
 *
 * Nothing here is forced: the body walks, the place moves when it arrives, and
 * everybody else follows because the ground they call home has moved under them.
 *
 * **Every open place is regarded on its own clock** (session 119). A world can
 * hold more than one place, and each has its own ground, its own strain and its
 * own patience; one place failing says nothing about another, and a single
 * record would have made the second place invisible to the mechanism that keeps
 * the first alive.
 */
function stepCamp(rt: WorldRuntime, out: SimEvent[]): void {
  const tick = rt.sim.lastBodyTick;
  for (const camp of openCamps(rt.sim.camps)) regardCamp(rt, camp, tick, out);
}

/** One place, read on its own clock: the strain, the patience, the errand. */
function regardCamp(rt: WorldRuntime, camp: Camp, tick: number, out: SimEvent[]): void {
  // An hour is enough resolution for a strain that lasts days, and the ground is
  // sampled on the same field the bodies forage from: looking every tick would
  // spend the tick on an answer that cannot have changed. The interval is kept in
  // the record — `tick % 60` on a clock that advances in hundredths of a minute
  // is never even, which left the ground unread for the whole run.
  if (tick - camp.regardedAt < CAMP.REGARD_MINUTES) return;
  camp.regardedAt = tick;
  const strain = noteStrain(rt.bodyWorld, camp, rt.sim.bodies, tick);
  if (!strain.holders) {
    // Nobody holds the ground any more: the place is left, and it is history.
    camp.until = tick;
    camp.strainedSince = null;
    camp.thinSince = null;
    camp.calmSince = null;
    closeSettlement(rt.sim.settlements, camp.id, tick);
    // A place nobody holds no longer answers for its ground.
    closeClaim(rt.sim.claims, camp.id, tick);
    out.push({
      kind: 'camp',
      severity: 0.4,
      data: { phase: 'left', x: camp.x, y: camp.y, since: camp.since, heldMinutes: Math.round(tick - camp.since), clock: worldTime(tick) },
    });
    return;
  }
  if (!strain.failing) {
    // The ground is worn — eaten past `FRESH_PICKED`, still feeding everybody
    // and not spent. After `THIN_PATIENCE_MINUTES` the grown bodies with no
    // small child in care set out for a fresh ground, and the ones carrying a
    // child keep the worn one: the same people holds two grounds without
    // parting. Nobody is hungry enough to make this an emergency, so the
    // patience is longer and the errand asks only for a ground as well fed as
    // this one, not better (`nextPlace` margin 0). A worn ground whose grown
    // holders are all free hands has nobody to keep it open: it stays whole
    // until the hunger or spent path moves it (session 173 — the whole-move
    // branch churned a fresh camp every few days on seed 7).
    if (!strain.worn) return;
    if (camp.thinSince === null || tick - camp.thinSince < CAMP.THIN_PATIENCE_MINUTES) return;
    if (camp.sentAt !== null && tick - camp.sentAt < CAMP.RECONSIDER_MINUTES) return;
    const holders = holdersOf(camp, rt.sim.bodies);
    const free = freeHands(holders, rt.sim.bodies, tick);
    if (free.length < CAMP.SPLIT_MIN_HOLDERS) return;
    const stayers = holders.filter((body) => !free.includes(body));
    if (!stayers.some((body) => ageYearsAt(body, tick) >= BODY.ADULT_AGE_YEARS)) return;
    let mover: Body | null = null;
    for (const body of free) {
      if (!mover || energyFraction(body) > energyFraction(mover)) mover = body;
    }
    if (!mover) return;
    camp.sentAt = tick;
    const site = nextPlace(rt.bodyWorld, camp, 0);
    if (!site) return;
    mover.intent = {
      action: 'settle',
      x: site.x,
      y: site.y,
      minutes: CAMP.FOUNDING_LIMIT_MINUTES,
      because: 'camp:thin',
      issuedAt: tick,
      until: tick + CAMP.FOUNDING_LIMIT_MINUTES,
    };
    out.push({
      kind: 'camp',
      severity: 0.4,
      data: {
        phase: 'set-out',
        because: 'thin',
        from: { x: camp.x, y: camp.y },
        to: site,
        by: mover.id,
        distance: Math.round(Math.hypot(site.x - camp.x, site.y - camp.y)),
        hungry: Math.round(strain.hungry * 100) / 100,
        fed: Math.round(strain.fed * 100) / 100,
        picked: Math.round(strain.picked * 100) / 100,
        spent: strain.spent,
        holders: strain.holders,
        clock: worldTime(tick),
      },
    });
    return;
  }
  // Hunger is an emergency, a spent ground is a season turning: the two have
  // their own patience, and the band does not break camp for a thin afternoon.
  const patience = strain.hungry >= CAMP.HUNGRY_SHARE ? CAMP.PATIENCE_MINUTES : CAMP.SPENT_PATIENCE_MINUTES;
  if (tick - (camp.strainedSince ?? tick) < patience) return;
  if (camp.sentAt !== null && tick - camp.sentAt < CAMP.RECONSIDER_MINUTES) return;
  // One look at the horizon, then patience again even if nothing was found: a
  // band that searched the whole country this morning does not search it again
  // this afternoon.
  camp.sentAt = tick;
  const site = nextPlace(rt.bodyWorld, camp);
  if (!site) return;
  // Whoever has the most left goes: the walk is the price of the new ground, and
  // the band follows the place, not the person. Children are not sent.
  let mover: Body | null = null;
  for (const body of rt.sim.bodies) {
    if (body.campId !== camp.id || body.cause) continue;
    if (ageYearsAt(body, tick) < BODY.ADULT_AGE_YEARS) continue;
    if (!mover || energyFraction(body) > energyFraction(mover)) mover = body;
  }
  if (!mover) return;
  mover.intent = {
    action: 'settle',
    x: site.x,
    y: site.y,
    minutes: CAMP.FOUNDING_LIMIT_MINUTES,
    because: 'camp:ground',
    issuedAt: tick,
    until: tick + CAMP.FOUNDING_LIMIT_MINUTES,
  };
  out.push({
    kind: 'camp',
    severity: 0.5,
    data: {
      phase: 'set-out',
      because: 'ground',
      from: { x: camp.x, y: camp.y },
      to: site,
      by: mover.id,
      distance: Math.round(Math.hypot(site.x - camp.x, site.y - camp.y)),
      hungry: Math.round(strain.hungry * 100) / 100,
      fed: Math.round(strain.fed * 100) / 100,
      picked: Math.round(strain.picked * 100) / 100,
      spent: strain.spent,
      holders: strain.holders,
      clock: worldTime(tick),
    },
  });
}

/**
 * Close the peoples nobody living stands in any more (S6).
 *
 * A people outlives the places it holds: when a camp closes its holders move
 * on (`rehome`) and the people stays. It ends only when no living body stands
 * in it any more — the last holder is dead and gone — and that minute is said
 * on the chronicle: the end of a group is history, not a silent disappearance.
 */
function stepPeoples(rt: WorldRuntime, out: SimEvent[]): void {
  const tick = rt.sim.lastBodyTick;
  const alive = new Set<string>();
  for (const body of rt.sim.bodies) {
    if (body.cause || !body.peopleId) continue;
    alive.add(body.peopleId);
  }
  for (const people of rt.sim.peoples) {
    if (people.until !== null || alive.has(people.id)) continue;
    people.until = tick;
    out.push({
      kind: 'people',
      severity: 0.45,
      data: {
        phase: 'ended',
        people: people.id,
        origin: people.origin,
        fromId: people.fromId,
        lastedMinutes: Math.round(tick - people.since),
        clock: worldTime(tick),
      },
    });
  }
}

/* -------------------------------------------------------------------------- */
/* Claims and grievances between places (S6, issue #12)                        */
/* -------------------------------------------------------------------------- */

/** Every open place that answers for no ground yet is given its claim now. */
function ensureClaims(rt: WorldRuntime): void {
  const tick = rt.sim.lastBodyTick;
  for (const camp of openCamps(rt.sim.camps)) {
    if (claimOfCamp(rt.sim.claims, camp.id)) continue;
    rt.sim.claims.push(claimAt(camp, tick));
  }
}

/**
 * A body took food from ground another place answers for (S6, issue #12).
 *
 * The occasion opens a grievance between the two places when there was none, or
 * feeds the one already open: the take is counted on the side that made it and
 * the calories are the loss of the side whose claim it was. A pair whose last
 * grievance ended `exhausted` opens no new one until `PRESS.REST_MINUTES` has
 * passed — the ground is still picked out and has to grow back — though the
 * take still wrongs the bodies that saw it. The bodies of the wronged place that
 * stood close enough feel it themselves — a bond hurt by a measured take and
 * nothing else — and the chronicle hears of it once, on the minute the grievance
 * began. Nothing here moves or hurts anybody: what a place does about it is the
 * gathering errand its own people are given in `stepConflict`, and whatever
 * those bodies then do is the bodies' own.
 */
function takePress(rt: WorldRuntime, event: BodyEvent, tick: number, out: SimEvent[]): void {
  const campB = typeof event.data.campId === 'string' ? event.data.campId : null;
  const campA = typeof event.data.against === 'string' ? event.data.against : null;
  if (!campA || !campB || campA === campB) return;
  const kcal = typeof event.data.kcal === 'number' && Number.isFinite(event.data.kcal) ? event.data.kcal : 0;
  if (kcal <= 0) return;
  const holder = campOf(rt.sim.camps, campA);
  const home = campOf(rt.sim.camps, campB);
  if (!holder || holder.until !== null || !home || home.until !== null) return;
  const x = typeof event.data.x === 'number' ? event.data.x : Math.round(holder.x);
  const y = typeof event.data.y === 'number' ? event.data.y : Math.round(holder.y);
  // A take between two peoples that have an open accord breaks it on this
  // minute: the wrong is still counted below like any other take, and the
  // peoples' own places may go back to working the shared ground. When the
  // wronged ground was held by a people that had laid its wrongs down, the
  // ground then parts from that people (`partWrongedPlace`, S6, issue #27):
  // the wrong is counted on the record between the two peoples first, as it
  // stood at the minute of the take, and the parting follows it.
  const wrongedPeople = peopleOfCamp(rt.sim.peoples, rt.sim.bodies, campA);
  const takerPeople = peopleOfCamp(rt.sim.peoples, rt.sim.bodies, campB);
  let brokenAgainst: People | null = null;
  let brokenBy: string | null = null;
  if (wrongedPeople && takerPeople && wrongedPeople.id !== takerPeople.id) {
    const accord = openAccordBetween(rt.sim.accords, wrongedPeople.id, takerPeople.id);
    if (accord && resolveAccord(accord, 'broken', tick, event.bodyId, Math.round(kcal))) {
      brokenAgainst = wrongedPeople;
      brokenBy = takerPeople.id;
      out.push({
        kind: 'accord',
        severity: 0.5,
        data: {
          phase: 'broken',
          accord: accord.id,
          peopleA: accord.a,
          peopleB: accord.b,
          wrongs: accord.wrongs,
          by: accord.by,
          with: accord.with,
          taker: event.bodyId,
          takerPeople: takerPeople.id,
          wrongedPeople: wrongedPeople.id,
          x: Math.round(x),
          y: Math.round(y),
          kcal: Math.round(kcal),
          since: accord.since,
          duration: Math.round(tick - accord.since),
          clock: worldTime(tick),
        },
      });
    }
  }
  const partIfBroken = (): void => {
    if (brokenAgainst) partWrongedPlace(rt, brokenAgainst, holder, brokenBy, tick, out);
  };
  let conflict = openConflictBetween(rt.sim.conflicts, campA, campB);
  if (!conflict) {
    const claimA = claimOfCamp(rt.sim.claims, campA);
    const claimB = claimOfCamp(rt.sim.claims, campB);
    if (!claimA || !claimB) {
      partIfBroken();
      return;
    }
    if (restingConflictBetween(rt.sim.conflicts, campA, campB, tick)) {
      // The shared ground ended `exhausted` and its flora has not grown back
      // yet: the take still wrongs those close enough to see it, but no new
      // occasion opens on the same spent lens (session 164, D80).
      wrongedNear(rt, campA, x, y, event.bodyId, tick);
      partIfBroken();
      return;
    }
    const overlap = overlapOf(rt.bodyWorld, claimA, claimB);
    // The peoples the two places are held by, read off the living bodies that
    // stand on them: a grievance between two places of two peoples is recorded
    // as one, and the record names both sides (S6).
    const heldByA = peopleOfCamp(rt.sim.peoples, rt.sim.bodies, campA);
    const heldByB = peopleOfCamp(rt.sim.peoples, rt.sim.bodies, campB);
    conflict = newConflict(campA, campB, claimA, claimB, overlap, tick, {
      a: heldByA ? heldByA.id : null,
      b: heldByB ? heldByB.id : null,
    });
    rt.sim.conflicts.push(conflict);
    out.push({
      kind: 'conflict',
      severity: 0.5,
      data: {
        phase: 'grievance',
        conflict: conflict.id,
        campA,
        campB,
        peopleA: conflict.peopleA,
        peopleB: conflict.peopleB,
        claimA: claimA.id,
        claimB: claimB.id,
        a: { x: Math.round(holder.x), y: Math.round(holder.y) },
        b: { x: Math.round(home.x), y: Math.round(home.y) },
        x: conflict.x,
        y: conflict.y,
        tiles: conflict.tiles,
        by: event.bodyId,
        kcal: Math.round(kcal),
        clock: worldTime(tick),
      },
    });
  }
  if (campB === conflict.b) {
    conflict.pressesB += 1;
    conflict.lossA += kcal;
  } else {
    conflict.pressesA += 1;
    conflict.lossB += kcal;
  }
  conflict.lastPressAt = tick;
  if (!conflict.involved.includes(event.bodyId)) conflict.involved.push(event.bodyId);
  // The wronged bodies that stood close enough to know it: the bond moves by
  // what the world measured, and by nothing a mind declared.
  wrongedNear(rt, campA, x, y, event.bodyId, tick);
  // When the two places are held by two different peoples, the take is also
  // counted on the record between those peoples, which outlives any one
  // overlap (S6, issue #27).
  notePeopleWrong(rt, conflict, campA, campB, x, y, kcal, event.bodyId, tick, out);
  // The take that broke the accord is counted first and the wronged ground
  // parts from its people after it: a place that has borne the wrong no longer
  // stands in the people that laid the wrongs down.
  partIfBroken();
}

/**
 * The wronged place parts from the people that laid its wrongs down (S6, issue
 * #27).
 *
 * A take by another people broke the accord over the wrongs on a ground the
 * other people held (`takePress`): the holders of that ground who stood in the
 * wronged people no longer stand in it. Nobody is moved and the ground stays
 * occupied — the part is a people's, not a place's: a new people is founded
 * over those holders off the old one, its cause the wrong the world measured,
 * and the chronicle hears the parting like any other (`phase: 'split'`,
 * `cause: 'wrong'`). A people that still holds another ground goes on holding
 * it; when the wronged ground was its only one, nobody living stands in the
 * old people any more and `stepPeoples` closes it later in the same tick.
 *
 * Who leads the parting is chosen the way a people's spokesbody is: the adult
 * holder with the most left, ties to the smaller id (any holder when no adult
 * stands on the ground). A people id already taken on this minute is never
 * handed out twice — the next candidate leads instead, and with none the
 * parting waits for another minute.
 *
 * When the old people is left with nobody standing in it, the wrongs between it
 * and the people that took from the ground are carried on by the new people
 * (`carryPeopleConflict`): the record follows the ground that bore the wrong,
 * the chronicle hears `phase: 'carried'`, and the old record closes `ended` in
 * the same tick. A people that still holds another ground keeps its record.
 */
function partWrongedPlace(
  rt: WorldRuntime,
  wrongedPeople: People,
  place: Camp,
  takerPeopleId: string | null,
  tick: number,
  out: SimEvent[],
): void {
  const parters = holdersOf(place, rt.sim.bodies).filter((body) => body.peopleId === wrongedPeople.id);
  if (!parters.length) return;
  const adults = parters.filter((body) => ageYearsAt(body, tick) >= BODY.ADULT_AGE_YEARS);
  const pool = adults.length ? adults : parters;
  const order = [...pool].sort((a, b) => {
    const energy = energyFraction(b) - energyFraction(a);
    if (Math.abs(energy) > 1e-9) return energy;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  let leader: Body | null = null;
  for (const body of order) {
    if (!peopleOf(rt.sim.peoples, peopleId(tick, body.id))) {
      leader = body;
      break;
    }
  }
  if (!leader) return;
  // The ground was not given up and none was taken: the place stays where it
  // is, held by the people that stood on it and parted.
  const people = splitPeople(wrongedPeople, leader.id, place.id, place.id, 'wrong', tick);
  rt.sim.peoples.push(people);
  joinPeople(parters, people);
  const stayed = holdersOfPeople(wrongedPeople, rt.sim.bodies).length;
  out.push({
    kind: 'people',
    severity: 0.6,
    data: {
      phase: 'split',
      people: people.id,
      fromPeople: wrongedPeople.id,
      from: { x: Math.round(place.x), y: Math.round(place.y) },
      to: { x: Math.round(place.x), y: Math.round(place.y) },
      cause: people.cause,
      by: leader.id,
      movers: parters.length,
      stayed,
      clock: worldTime(tick),
    },
  });
  // The wrongs of the ground do not die with the people that laid the accord
  // down for it: when the wronged people is left with nobody standing in it,
  // the new people that holds the ground carries its wrongs on — the same
  // minute of the first wrong, the same grievances, places, takes and calories
  // (S6, issue #27). `stepPeopleConflicts` closes the old record `ended` in
  // this same tick; the carried one stands.
  if (stayed === 0 && takerPeopleId) {
    const record = openPeopleConflictBetween(rt.sim.peopleConflicts, wrongedPeople.id, takerPeopleId);
    const carried = record ? carryPeopleConflict(record, wrongedPeople.id, people.id, tick) : null;
    if (record && carried) {
      rt.sim.peopleConflicts.push(carried);
      out.push({
        kind: 'people-conflict',
        severity: 0.4,
        data: {
          phase: 'carried',
          peopleConflict: carried.id,
          peopleA: carried.a,
          peopleB: carried.b,
          wrongs: record.id,
          fromPeople: wrongedPeople.id,
          by: leader.id,
          x: Math.round(place.x),
          y: Math.round(place.y),
          grievances: carried.grievances.length,
          camps: carried.camps.length,
          pressesA: carried.pressesA,
          pressesB: carried.pressesB,
          lossA: Math.round(carried.lossA),
          lossB: Math.round(carried.lossB),
          since: carried.since,
          clock: worldTime(tick),
        },
      });
    }
  }
}

/**
 * Count a take on the record of wrongs between the two peoples it was between.
 *
 * The record is opened by the first take between two distinct peoples and one
 * record stays open per unordered pair: a later take — whether in the same
 * grievance or in a new place-level grievance after the first one closed —
 * feeds the same record. The chronicle hears of the opening once and of each
 * new grievance that joins it; a take inside a grievance already counted only
 * moves the numbers.
 */
function notePeopleWrong(
  rt: WorldRuntime,
  conflict: Conflict,
  wrongedCamp: string,
  takerCamp: string,
  x: number,
  y: number,
  kcal: number,
  bodyId: string,
  tick: number,
  out: SimEvent[],
): void {
  // Which peoples the take was between is read off the living bodies that hold
  // the two places at this minute, not off the pair the grievance captured
  // when it opened (`Conflict.peopleA/B`, kept as provenance): a whole move
  // keeps its people, but a ground can part from its people after a broken
  // accord, and the wrong from then on is between the peoples that stand on
  // the two places now.
  const takerPeople = peopleOfCamp(rt.sim.peoples, rt.sim.bodies, takerCamp)?.id ?? null;
  const wrongedPeople = peopleOfCamp(rt.sim.peoples, rt.sim.bodies, wrongedCamp)?.id ?? null;
  if (!takerPeople || !wrongedPeople || takerPeople === wrongedPeople) return;
  const taker = peopleOf(rt.sim.peoples, takerPeople);
  const wrongedP = peopleOf(rt.sim.peoples, wrongedPeople);
  if (!taker || taker.until !== null || !wrongedP || wrongedP.until !== null) return;
  let record = openPeopleConflictBetween(rt.sim.peopleConflicts, takerPeople, wrongedPeople);
  let opened = false;
  if (!record) {
    record = newPeopleConflict(takerPeople, wrongedPeople, conflict.id, wrongedCamp, takerCamp, tick);
    rt.sim.peopleConflicts.push(record);
    opened = true;
  }
  const added = notePeoplePress(record, takerPeople, wrongedPeople, kcal, conflict.id, wrongedCamp, takerCamp, bodyId, tick);
  if (!opened && !added) return;
  out.push({
    kind: 'people-conflict',
    severity: opened ? 0.55 : 0.45,
    data: {
      phase: opened ? 'open' : 'spread',
      peopleConflict: record.id,
      peopleA: record.a,
      peopleB: record.b,
      takerPeople,
      wrongedPeople,
      conflict: conflict.id,
      campA: wrongedCamp,
      campB: takerCamp,
      x,
      y,
      by: bodyId,
      kcal: Math.round(kcal),
      grievances: record.grievances.length,
      camps: record.camps.length,
      pressesA: record.pressesA,
      pressesB: record.pressesB,
      lossA: Math.round(record.lossA),
      lossB: Math.round(record.lossB),
      since: record.since,
      clock: worldTime(tick),
    },
  });
}

/**
 * Close the records of wrongs between two peoples (S6, issue #27).
 *
 * Read once per tick after the places have had their say. A record closes
 * `ended` when one of the two peoples is no more — the other stands alone —
 * and `quiet` when a year has passed without a take either way
 * (`PRESS.PEOPLE_QUIET_MINUTES`). A closed record is kept: the wrongs are
 * history and the chronicle and a reload tell the same story.
 */
function stepPeopleConflicts(rt: WorldRuntime, out: SimEvent[]): void {
  const tick = rt.sim.lastBodyTick;
  for (const record of rt.sim.peopleConflicts) {
    if (record.until !== null) continue;
    const a = peopleOf(rt.sim.peoples, record.a);
    const b = peopleOf(rt.sim.peoples, record.b);
    const goneA = !a || a.until !== null;
    const goneB = !b || b.until !== null;
    let how: 'quiet' | 'ended' | null = null;
    let stays: string | null = null;
    if (goneA || goneB) {
      stays = goneA && goneB ? null : goneA ? record.b : record.a;
      how = 'ended';
    } else if (tick - record.lastWrongAt >= PRESS.PEOPLE_QUIET_MINUTES) {
      how = 'quiet';
    }
    if (!how) continue;
    if (!resolvePeopleConflict(record, how, tick, stays)) continue;
    out.push({
      kind: 'people-conflict',
      severity: how === 'ended' ? 0.35 : 0.25,
      data: {
        phase: 'closed',
        peopleConflict: record.id,
        peopleA: record.a,
        peopleB: record.b,
        how,
        stays,
        grievances: record.grievances.length,
        camps: record.camps.length,
        pressesA: record.pressesA,
        pressesB: record.pressesB,
        lossA: Math.round(record.lossA),
        lossB: Math.round(record.lossB),
        involved: record.involved.length,
        since: record.since,
        duration: Math.round(tick - record.since),
        clock: worldTime(tick),
      },
    });
  }
}

/**
 * The wrongs between two peoples keep their places at the shared ground (S6,
 * issue #27).
 *
 * A grievance between places is one occasion: it ends when the shared ground is
 * picked out, rests while the flora grows back, and of itself opens nothing
 * new afterwards. A record of wrongs between two peoples outlives the occasion,
 * so while it stands — and the two peoples laid nothing down in an accord that
 * held — each of their places whose claims still overlap is sent to the shared
 * ground on the grievance cadence, with the same gathering errand a resentful
 * place already gives (`sendPresser`), once the ground has rested and while no
 * occasion between the pair is open (that one sends its own). Nothing is
 * forced: the bodies walk, gather and decide, and a take opens the next
 * occasion and joins the same record (`notePeopleWrong`).
 */
function pressForWrongs(rt: WorldRuntime): void {
  const tick = rt.sim.lastBodyTick;
  for (const record of rt.sim.peopleConflicts) {
    if (record.until !== null) continue;
    if (tick - record.sentAt < PRESS.SEND_EVERY_MINUTES) continue;
    const a = peopleOf(rt.sim.peoples, record.a);
    const b = peopleOf(rt.sim.peoples, record.b);
    if (!a || a.until !== null || !b || b.until !== null) continue;
    if (openAccordBetween(rt.sim.accords, record.a, record.b)) continue;
    if (wrongsLaidDown(rt.sim.accords, record, peopleConflictLineage(rt.sim.peopleConflicts, record))) continue;
    const camps = openCamps(rt.sim.camps).map((camp) => ({
      camp,
      people: peopleOfCamp(rt.sim.peoples, rt.sim.bodies, camp.id)?.id ?? null,
    }));
    const campsA = camps.filter((c) => c.people === record.a).map((c) => c.camp);
    const campsB = camps.filter((c) => c.people === record.b).map((c) => c.camp);
    if (!campsA.length || !campsB.length) continue;
    // One look per cadence, whether or not anyone can be sent: the record does
    // not spend the tick measuring the same spent or resting ground.
    record.sentAt = tick;
    for (const campA of campsA) {
      for (const campB of campsB) {
        const claimA = claimOfCamp(rt.sim.claims, campA.id);
        const claimB = claimOfCamp(rt.sim.claims, campB.id);
        if (!claimA || claimA.until !== null || !claimB || claimB.until !== null) continue;
        if (openConflictBetween(rt.sim.conflicts, campA.id, campB.id)) continue;
        if (restingConflictBetween(rt.sim.conflicts, campA.id, campB.id, tick)) continue;
        const overlap = overlapOf(rt.bodyWorld, claimA, claimB);
        if (overlap.tiles <= 0 || overlap.picked >= PRESS.SPENT_PICKED || !overlap.workable) continue;
        sendPresser(rt, campA.id, overlap.workable.x, overlap.workable.y, tick);
        sendPresser(rt, campB.id, overlap.workable.x, overlap.workable.y, tick);
      }
    }
  }
}

/**
 * Close the accords between two peoples (S6, issue #27).
 *
 * Read once per tick after the wrongs between peoples have been closed. An
 * accord closes `ended` when one of the two peoples is no more — the other
 * stands alone — and `kept` when it has stood for `ACCORD.LIFE_MINUTES`. A
 * broken accord is closed by `takePress` on the minute of the take that broke
 * it. Every closed record is kept: the chronicle and a reload tell the same
 * measured story.
 */
function stepAccords(rt: WorldRuntime, out: SimEvent[]): void {
  const tick = rt.sim.lastBodyTick;
  for (const record of rt.sim.accords) {
    if (record.until !== null) continue;
    const a = peopleOf(rt.sim.peoples, record.a);
    const b = peopleOf(rt.sim.peoples, record.b);
    const goneA = !a || a.until !== null;
    const goneB = !b || b.until !== null;
    let how: 'kept' | 'ended' | null = null;
    let by: string | null = null;
    if (goneA || goneB) {
      by = goneA && goneB ? null : goneA ? record.b : record.a;
      how = 'ended';
    } else if (tick - record.since >= ACCORD.LIFE_MINUTES) {
      how = 'kept';
    }
    if (!how) continue;
    if (!resolveAccord(record, how, tick, by, 0)) continue;
    out.push({
      kind: 'accord',
      severity: how === 'ended' ? 0.35 : 0.3,
      data: {
        phase: how,
        accord: record.id,
        peopleA: record.a,
        peopleB: record.b,
        wrongs: record.wrongs,
        by: record.by,
        with: record.with,
        stays: by,
        since: record.since,
        duration: Math.round(tick - record.since),
        clock: worldTime(tick),
      },
    });
  }
}

/** The bodies of the wronged place near enough to a take feel it on their own bond. */
function wrongedNear(rt: WorldRuntime, campA: string, x: number, y: number, takerId: string, tick: number): void {
  for (const body of rt.sim.bodies) {
    if (body.cause || body.campId !== campA || body.id === takerId) continue;
    const dist = Math.hypot(body.x - x, body.y - y);
    if (dist >= PRESS.WITNESS_TILES) continue;
    wronged(body, takerId, 1 - dist / PRESS.WITNESS_TILES, tick);
  }
}

/**
 * The grievances between places, read once per tick after the band has lived.
 *
 * A place that closed gives up its ground; a grievance whose side is gone ends
 * as `yielded` — the other holds the ground — without a blow. An open one is
 * measured on its own clock: an overlap with no workable ground, or picked out
 * past `PRESS.SPENT_PICKED`, or gone without a take for `PRESS.QUIET_MINUTES`,
 * ends here by the ground's own state or by time. While it lasts, each side is
 * sent to work the overlap every `PRESS.SEND_EVERY_MINUTES`: an ordinary
 * gathering errand (`intent` with `forage` on the best workable point), never a
 * command to hurt anybody.
 */
function stepConflict(rt: WorldRuntime, out: SimEvent[]): void {
  const tick = rt.sim.lastBodyTick;
  ensureClaims(rt);
  for (const claim of rt.sim.claims) {
    if (claim.until !== null) continue;
    const camp = campOf(rt.sim.camps, claim.campId);
    if (camp && camp.until === null) continue;
    claim.until = tick;
  }
  for (const conflict of rt.sim.conflicts) {
    if (conflict.until !== null) continue;
    const campA = campOf(rt.sim.camps, conflict.a);
    const campB = campOf(rt.sim.camps, conflict.b);
    const claimA = rt.sim.claims.find((c) => c.id === conflict.claimA) ?? null;
    const claimB = rt.sim.claims.find((c) => c.id === conflict.claimB) ?? null;
    const goneA = !campA || campA.until !== null || !claimA || claimA.until !== null;
    const goneB = !campB || campB.until !== null || !claimB || claimB.until !== null;
    if (goneA || goneB) {
      const stays = goneA && goneB ? null : goneA ? conflict.b : conflict.a;
      resolveConflict(conflict, 'yielded', tick, stays, rt, out);
      continue;
    }
    if (tick - conflict.regardedAt < PRESS.REGARD_MINUTES) continue;
    conflict.regardedAt = tick;
    const overlap = overlapOf(rt.bodyWorld, claimA, claimB);
    conflict.x = overlap.x;
    conflict.y = overlap.y;
    conflict.tiles = overlap.tiles;
    if (overlap.tiles <= 0) {
      resolveConflict(conflict, 'quiet', tick, null, rt, out);
      continue;
    }
    if (overlap.picked >= PRESS.SPENT_PICKED) {
      resolveConflict(conflict, 'exhausted', tick, null, rt, out);
      continue;
    }
    if (tick - conflict.lastPressAt >= PRESS.QUIET_MINUTES) {
      resolveConflict(conflict, 'quiet', tick, null, rt, out);
      continue;
    }
    if (!overlap.workable) continue;
    // Two peoples that have laid their wrongs down stop sending their own to
    // work the shared ground while the accord stands, and for as long as the
    // wrongs the accord held over are not taken again (S6, #27). `sentAt` is
    // not moved, so the errands resume when the accord is broken or the wrongs
    // are alive again.
    const heldA = peopleOfCamp(rt.sim.peoples, rt.sim.bodies, conflict.a);
    const heldB = peopleOfCamp(rt.sim.peoples, rt.sim.bodies, conflict.b);
    if (heldA && heldB && heldA.id !== heldB.id) {
      if (openAccordBetween(rt.sim.accords, heldA.id, heldB.id)) continue;
      const wrongs = openPeopleConflictBetween(rt.sim.peopleConflicts, heldA.id, heldB.id);
      if (wrongs && wrongsLaidDown(rt.sim.accords, wrongs, peopleConflictLineage(rt.sim.peopleConflicts, wrongs))) continue;
    }
    if (tick - conflict.sentAt < PRESS.SEND_EVERY_MINUTES) continue;
    conflict.sentAt = tick;
    sendPresser(rt, conflict.a, overlap.workable.x, overlap.workable.y, tick);
    sendPresser(rt, conflict.b, overlap.workable.x, overlap.workable.y, tick);
  }
}

/** Send one of a place's own people to gather at the overlap, if anyone can go. */
function sendPresser(rt: WorldRuntime, campId: string, x: number, y: number, tick: number): void {
  let pick: Body | null = null;
  for (const body of rt.sim.bodies) {
    if (body.campId !== campId || body.cause) continue;
    if (ageYearsAt(body, tick) < BODY.ADULT_AGE_YEARS) continue;
    if (body.intent) continue;
    if (energyFraction(body) < PRESS.MIN_ENERGY) continue;
    if (!pick || energyFraction(body) > energyFraction(pick)) pick = body;
  }
  if (!pick) return;
  pick.intent = {
    action: 'forage',
    x,
    y,
    minutes: PRESS.ERRAND_MINUTES,
    because: 'claim:press',
    issuedAt: tick,
    until: tick + PRESS.ERRAND_MINUTES,
  };
}

/** Close a grievance and say how it ended, with what it cost each side. */
function resolveConflict(
  conflict: Conflict,
  outcome: ConflictResolution,
  tick: number,
  stays: string | null,
  rt: WorldRuntime,
  out: SimEvent[],
): void {
  if (conflict.until !== null) return;
  conflict.until = tick;
  conflict.resolved = { kind: outcome, at: tick, by: stays };
  const campA = campOf(rt.sim.camps, conflict.a);
  const campB = campOf(rt.sim.camps, conflict.b);
  out.push({
    kind: 'conflict',
    severity: outcome === 'exhausted' ? 0.35 : 0.25,
    data: {
      phase: 'resolved',
      conflict: conflict.id,
      campA: conflict.a,
      campB: conflict.b,
      peopleA: conflict.peopleA,
      peopleB: conflict.peopleB,
      claimA: conflict.claimA,
      claimB: conflict.claimB,
      a: campA ? { x: Math.round(campA.x), y: Math.round(campA.y) } : { x: conflict.x, y: conflict.y },
      b: campB ? { x: Math.round(campB.x), y: Math.round(campB.y) } : { x: conflict.x, y: conflict.y },
      x: conflict.x,
      y: conflict.y,
      tiles: conflict.tiles,
      how: outcome,
      stays,
      pressesA: conflict.pressesA,
      pressesB: conflict.pressesB,
      lossA: Math.round(conflict.lossA),
      lossB: Math.round(conflict.lossB),
      involved: conflict.involved.length,
      since: conflict.since,
      duration: Math.round(tick - conflict.since),
      clock: worldTime(tick),
    },
  });
}

/**
 * The errand is answered when its ground is taken: the body stands on it, or
 * another walker of the same errand reached it first, so the `settle` intent
 * and the founding that carries it are spent. Leaving them armed made a body
 * re-found its own ground every decision and, with two walkers of one place
 * aiming at two grounds, move the whole band back and forth between them
 * (measured, seed 7, 400 days, run 50198910594: 2 591 foundings from one
 * split). The walk is over; whatever the body does next it decides itself.
 */
function endSettleErrand(body: Body, tick: number): void {
  if (body.intent?.action === 'settle') body.intent = null;
  body.founding = null;
  if (body.action === 'settle') {
    body.action = 'idle';
    body.goalX = null;
    body.goalY = null;
    body.actionUntil = tick;
  }
}

/**
 * A body has arrived where it was sent: the ground is taken, and the people who
 * take it are handed it on the same minute.
 *
 * **Who takes it is not "everybody"** (session 119, `comersTo`). A ground that
 * was spent is taken by the whole place — nothing on it feeds anyone any more —
 * and the old ground closes at this minute. A ground looked for because the
 * place was failing *some* of its mouths is taken by those mouths, by the body
 * that walked the errand and by the children of those who go: the fed holders
 * keep the old ground, which stays open in the record, and that is a split. In
 * both cases nobody is teleported — they walk, over the days it takes, because
 * the ground their home names is now there.
 */
function takePlace(rt: WorldRuntime, event: BodyEvent, tick: number, out: SimEvent[]): void {
  const x = Number(event.data.x);
  const y = Number(event.data.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  const mover = rt.sim.bodies.find((body) => body.id === event.bodyId) ?? null;
  const from = campOf(rt.sim.camps, mover ? mover.campId : null);
  if (from && Math.round(from.x) === Math.round(x) && Math.round(from.y) === Math.round(y)) {
    // The body walked to the ground its own place already holds: nothing moves,
    // and the chronicle is not told about a change that did not happen.
    if (mover) endSettleErrand(mover, tick);
    return;
  }
  // A ground another place already holds is not taken twice: the body that
  // walked there moves onto that place and nothing is founded. Two records on
  // one tile would be two places for one ground.
  const held = rt.sim.camps.find((camp) => camp.until === null
    && Math.round(camp.x) === Math.round(x) && Math.round(camp.y) === Math.round(y));
  if (held) {
    if (mover) {
      rehome([mover], held);
      endSettleErrand(mover, tick);
    }
    return;
  }
  const errand = event.data.because === 'camp:thin' ? 'thin' : 'ground';
  if (errand === 'thin' && !mover) return;
  const living = rt.sim.bodies.filter((body) => !body.cause);
  const came = mover
    ? comersTo(rt.bodyWorld, from, mover, rt.sim.bodies, tick, errand)
    : { goers: living, split: false, spent: false, because: 'whole' as const };
  if (came.goers.length === 0) {
    // A worn-ground errand called off — the ground recovered, the walker is
    // not one of the free hands, or too few could go: the walk is over and
    // nothing is founded. No place is closed and nobody changes ground.
    if (mover) endSettleErrand(mover, tick);
    return;
  }
  let camp: Camp;
  if (came.split) {
    // The old ground stays open for the people it is still feeding: the new one
    // is opened beside it, never over it.
    camp = foundedCamp(x, y, tick);
    rt.sim.camps.push(camp);
  } else {
    camp = foundCamp(rt.sim.camps, from, x, y, tick);
  }
  rehome(came.goers, camp);
  // A place that splits on hunger founds a new people off the one its leader
  // stood in: the goers — not the stayers — stand in it from this minute, and
  // the group that parted is named by its cause (S6). A place that moved whole
  // keeps its people: a group outlives the ground it holds. The parent is read
  // before joining, while the leader still names it.
  let parent: People | null = null;
  let people: People | null = null;
  // Only a hunger split founds a new people: a place that parted on hunger is
  // a group that parted. A worn ground that sends its free hands founds a
  // second ground for the *same* people — nobody parts, so both places stay in
  // the people they already stand in.
  if (came.split && came.because === 'hunger') {
    parent = mover ? peopleOf(rt.sim.peoples, mover.peopleId) : null;
    people = splitPeople(
      parent,
      event.bodyId ?? null,
      from ? from.id : null,
      camp.id,
      'hunger',
      tick,
    );
    rt.sim.peoples.push(people);
    joinPeople(came.goers, people);
  }
  // The new place answers for its own ground from this minute (S6, issue #12):
  // the claim is laid with the place, and the old claim is given up when the old
  // place closes with the move.
  if (!claimOfCamp(rt.sim.claims, camp.id)) rt.sim.claims.push(claimAt(camp, tick));
  // The errand is answered when its ground is taken: the comers and the other
  // walkers of the same place heading for this ground spend their `settle`
  // intent. Leaving it armed made walkers re-found their own ground and, with
  // two of them aiming at two grounds, move the whole band back and forth
  // (measured, seed 7, 400 days, run 50198910594: 2 591 foundings from one
  // split). A split's stayers keep the old ground and with it their own errands
  // to other grounds; only the walk to *this* ground is over.
  for (const body of came.goers) endSettleErrand(body, tick);
  if (from) {
    for (const body of rt.sim.bodies) {
      if (body.campId !== from.id || body.intent?.action !== 'settle') continue;
      if (body.intent.x == null || body.intent.y == null) continue;
      if (Math.round(body.intent.x) === Math.round(x) && Math.round(body.intent.y) === Math.round(y)) {
        endSettleErrand(body, tick);
      }
    }
  }
  // The place is founded as a settlement on the same minute: its site is read
  // on the ground (what was measured before the band walked) and its footprint
  // is the dry walkable ground it occupies, tile by tile with its level. The
  // old ground closes with its own record when the place moved whole; when the
  // band split, the old ground stays open for those it still feeds.
  const settlement = settleAt(rt.bodyWorld, camp, tick, {
    by: event.bodyId ?? null,
    because: came.because,
    fromId: from ? from.id : null,
  });
  rt.sim.settlements.push(settlement);
  if (!came.split && from) {
    closeSettlement(rt.sim.settlements, from.id, tick);
    closeClaim(rt.sim.claims, from.id, tick);
  }
  let lowLevel = 0;
  let highLevel = 0;
  if (settlement.footprint.length) {
    lowLevel = Math.min(...settlement.footprint.map((t) => t.level));
    highLevel = Math.max(...settlement.footprint.map((t) => t.level));
  }
  out.push({
    kind: 'camp',
    severity: 0.6,
    data: {
      phase: 'taken',
      x: camp.x,
      y: camp.y,
      from: from ? { x: from.x, y: from.y } : null,
      fromId: from ? from.id : null,
      distance: from ? Math.round(Math.hypot(x - from.x, y - from.y)) : 0,
      holders: holdersOf(camp, rt.sim.bodies).length,
      moved: came.goers.length,
      stayed: came.split ? holdersOf(from, rt.sim.bodies).length : 0,
      split: came.split,
      because: came.because,
      by: event.bodyId ?? null,
      tick: Math.round(tick),
      settlementId: settlement.id,
      site: settlement.site,
      footprint: { tiles: settlement.footprint.length, lowLevel, highLevel },
      clock: worldTime(tick),
    },
  });
  if (people) {
    out.push({
      kind: 'people',
      severity: 0.55,
      data: {
        phase: 'split',
        people: people.id,
        fromPeople: parent ? parent.id : null,
        from: from ? { x: from.x, y: from.y } : null,
        to: { x: camp.x, y: camp.y },
        cause: people.cause,
        by: event.bodyId ?? null,
        movers: came.goers.length,
        stayed: from ? holdersOf(from, rt.sim.bodies).length : 0,
        clock: worldTime(tick),
      },
    });
  }
}

/** Is anybody still holding this idea, other than the body named? */
function heldNow(rt: WorldRuntime, signature: string, exceptBodyId = ''): boolean {
  return rt.sim.bodies.some((body) => body.id !== exceptBodyId
    && !body.cause
    && body.techniques.some((t) => t.rule.until == null && ruleSignature(t.rule) === signature));
}

/**
 * An idea appeared in the world, in a mind that did not have it before.
 *
 * Returns the closed entry when this is a *rediscovery* — the same idea, after
 * the world had lost it — and null when it is a first invention or one more
 * holder of something already alive. Nothing is ever removed from the archive:
 * a lost idea stays there as history, which is what makes the return of one
 * visible at all.
 */
export function noteProduced(
  rt: WorldRuntime,
  record: { signature: string; conceptId: string; kind: string; label: string },
  tick: number,
  exceptBodyId = '',
): CodexEntry | null {
  const entry = rt.sim.codexHistory.find((e) => e.signature === record.signature);
  if (!entry) {
    rt.sim.codexHistory.push({
      signature: record.signature,
      conceptId: record.conceptId,
      kind: record.kind,
      label: record.label,
      since: tick,
      until: null,
      rediscoveries: 0,
    });
    return null;
  }
  if (entry.until == null) return null;
  if (heldNow(rt, entry.signature, exceptBodyId)) {
    // Somebody never lost it: the archive was closed by a body that forgot
    // while another held the same idea. Reopen silently, this is not a return.
    entry.until = null;
    return null;
  }
  entry.until = null;
  entry.rediscoveries += 1;
  return entry;
}

/** The last body holding an idea forgot it: the world has lost it, for now. */
export function noteLost(rt: WorldRuntime, record: { signature: string; conceptId: string; kind: string; label: string }, tick: number): CodexEntry | null {
  const entry = rt.sim.codexHistory.find((e) => e.signature === record.signature);
  if (!entry) {
    rt.sim.codexHistory.push({
      signature: record.signature,
      conceptId: record.conceptId,
      kind: record.kind,
      label: record.label,
      since: tick,
      until: tick,
      rediscoveries: 0,
    });
    return null;
  }
  if (heldNow(rt, entry.signature)) return null;
  entry.until = tick;
  return entry;
}

/**
 * Fold one slice of body events into the archive, and say so in the chronicle
 * when a record that had been lost has come back.
 */
function settleCodex(rt: WorldRuntime, events: SimEvent[], tick: number): void {
  for (const event of events) {
    if (event.kind !== 'technique') continue;
    const data = event.data as Record<string, unknown>;
    const signature = typeof data.signature === 'string' ? data.signature : null;
    const conceptId = typeof data.conceptId === 'string' ? data.conceptId : null;
    if (!signature || !conceptId) continue;
    // The archive keeps the name the idea was born with. A transmission event
    // carries the word that was actually said (`word`) and no birth name; a
    // fabrication carries both. The first non-empty one is the etymology.
    const record = {
      signature,
      conceptId,
      kind: typeof data.kind === 'string' ? data.kind : '',
      label: typeof data.label === 'string' && data.label
        ? data.label
        : typeof data.word === 'string' ? data.word : '',
    };
    if (data.state === 'forgotten') {
      noteLost(rt, record, tick);
      continue;
    }
    if (data.state !== 'learned') continue;
    const stillHeld = heldNow(rt, signature, typeof data.bodyId === 'string' ? data.bodyId : '');
    const lostAt = rt.sim.codexHistory.find((e) => e.signature === signature)?.until ?? null;
    const rediscovered = noteProduced(rt, record, tick, typeof data.bodyId === 'string' ? data.bodyId : '');
    if (rediscovered) {
      data.state = 'rediscovered';
      data.rediscoveredFrom = rediscovered.conceptId;
      data.lostAt = lostAt;
      data.since = rediscovered.since;
    } else if (stillHeld) {
      // One more holder of an idea that never went away.
      data.state = 'learned';
    }
  }
}

/** The band as the client sees it: what a person standing next to them sees. */
export function bodiesView(rt: WorldRuntime): BodyView[] {
  return rt.sim.bodies.map((b) => bodyView(b, rt.row.tick));
}

/**
 * A place as the client sees it: the record, with the world's own dates on it.
 *
 * The dates are formatted on the server because the calendar is the world's
 * (`worldTime`), not a day count the browser could invent; the map and the
 * chronicle then show a place with the same date as the sky does.
 */
export function placeView(
  camp: Camp | null,
  settlement: Settlement | null = null,
  name: PlaceName | null = null,
): (Camp & {
  sinceYear: number; sinceDay: number; untilYear: number | null; untilDay: number | null;
  settlement: Settlement | null;
  name: PlaceName | null;
}) | null {
  if (!camp) return null;
  const since = worldTime(camp.since);
  const until = camp.until === null ? null : worldTime(camp.until);
  return {
    ...camp,
    sinceYear: since.year,
    sinceDay: since.dayOfYear,
    untilYear: until ? until.year : null,
    untilDay: until ? until.dayOfYear : null,
    settlement,
    name,
  };
}

/** The settlement record of a camp, read straight off the runtime's state. */
export function placeSettlementOf(rt: WorldRuntime, campId: string): Settlement | null {
  return settlementOf(rt.sim.settlements, campId);
}

/** The word the world has given a place, read off the lexicons of its people. */
export function placeNameOf(rt: WorldRuntime, campId: string): PlaceName | null {
  return placeWord(rt.sim.bodies, campId);
}

/**
 * What the band's policy is doing, as a fact about the world and never a score.
 *
 * The numbers are the mechanism's own: how many training steps have really
 * changed the weights, the digest of those weights, the spread of what the last
 * batch's acts gave, how many experiences the pool holds, and — per body — how
 * many of them have enough evidence to be called learning and how many are
 * honestly "not yet demonstrated".
 */
export function policySummary(rt: WorldRuntime): {
  steps: number;
  hash: string;
  advantage: number;
  samples: number;
  trainedAt: number;
  acts: number;
  demonstrated: number;
  notYet: number;
  /** Share of the pool the policy has actually read, 0..1. */
  coverage: number;
  /** Bodies whose own experiences have taken at least one personal step (S5). */
  personal: number;
  /** Personal steps refused and rolled back to the body's own checkpoint. */
  rollbacks: number;
  /** The batch in force or last read: who chose it, out of what, and why. */
  batch: {
    by: string;
    tick: number;
    picks: number;
    because: string;
    readAt: number | null;
  } | null;
} {
  let demonstrated = 0;
  let notYet = 0;
  let acts = 0;
  let personal = 0;
  let rollbacks = 0;
  for (const body of rt.sim.bodies) {
    if (!body.policy) continue;
    acts += body.policy.acts;
    if (body.policy.delta.steps > 0) personal++;
    rollbacks += body.policy.delta.rollbacks;
    const verdict = learningOf(body.policy);
    if (verdict.demonstrated) demonstrated++;
    else if (verdict.samples > 0) notYet++;
  }
  return {
    steps: rt.sim.policy.steps,
    hash: rt.sim.policy.hash,
    advantage: round(rt.sim.policy.advantage, 4),
    samples: rt.sim.policy.pool.length,
    trainedAt: round(rt.sim.policy.trainedAt, 1),
    acts,
    demonstrated,
    notYet,
    coverage: round(poolCoverage(rt.sim.policy), 3),
    personal,
    rollbacks,
    batch: rt.sim.policy.curation
      ? {
          by: rt.sim.policy.curation.by,
          tick: round(rt.sim.policy.curation.tick, 1),
          picks: rt.sim.policy.curation.picks.length,
          because: rt.sim.policy.curation.because,
          readAt: rt.sim.policy.curation.readAt === null ? null : round(rt.sim.policy.curation.readAt, 1),
        }
      : null,
  };
}

export function tickIntervalMs(): number {
  return WORLD.TICK_INTERVAL_MS;
}

/** Simulated minutes advanced by one tick at 1x. */
export function simMinutesPerTick(): number {
  return (tickIntervalMs() / 1000) * WORLD.SIM_MINUTES_PER_REAL_SECOND;
}

/**
 * The fastest rung of the ladder this host can actually live, as a stored
 * speed: the largest preset whose minutes-per-tick fit inside what one tick may
 * pay for the band (`WORLD.BAND_MINUTES_PER_TICK`).
 *
 * At the 250 ms default and the ten-minute day that is 16× (9.6 minutes a
 * tick); 32× would ask for 19.2 and be refused. The rule lives in
 * `maxLiveSpeedFor` (`packages/world/src/params.ts`) so the interface builds
 * the same ladder the server accepts. It is not a cap on the world and not a
 * cap on the state: it is the pace at which the calendar and the people keep
 * the same time, and it is what a request for more is answered with, so no
 * header ever advertises a fast-forward that only skips lives. Cohorts (S7)
 * will raise it by letting a distant population be lived at a coarser grain.
 */
export function maxLiveSpeed(): number {
  return maxLiveSpeedFor(tickIntervalMs());
}

/** Real seconds one simulated day takes at 1x — the documented pace of the world. */
export function realSecondsPerDay(): number {
  return (WORLD.MINUTES_PER_DAY / simMinutesPerTick()) * (tickIntervalMs() / 1000);
}

/**
 * The world as the interface reads it: the calendar, and the band's own clock.
 *
 * `band.atMinutes` is the minute the band has actually lived to (it equals the
 * calendar below warp and falls behind it above the band's capacity), and
 * `band.skippedMinutes` is everything it never lived because a fast-forward
 * outran it. Both are state, not decoration: the interface can say "the band is
 * behind the calendar" instead of showing a silent lie.
 */
export function publicWorld(row: WorldRow, spawn: SpawnPoint, sim?: SimState): Record<string, unknown> {
  const band = sim
    ? {
      atMinutes: sim.lastBodyTick,
      lagMinutes: Math.max(0, row.tick - sim.lastBodyTick),
      skippedMinutes: sim.bandSkipped,
    }
    : null;
  return {
    id: row.id,
    name: row.name,
    seed: row.seed,
    tick: row.tick,
    speed: row.speed,
    paused: !!row.paused,
    spawn,
    band,
  };
}

/**
 * The world's digest: seed, clock, speed, paused, the hot state, the journal,
 * the chronicle's length — 16 hex characters.
 *
 * It is computed **in pieces**, because the state is not one string any more.
 * The journal is the largest part of a deep world (42 MB of 46.6 MB at tick
 * 69 504, measured) and it is append-only: it lives in its own table and is
 * written once per entry, so its digest is carried forward as a hash of the
 * entries already written (`journalDigest`). The hot state — bodies, weather,
 * camps, the policy — is what a save writes every time, and what the digest
 * walks.
 *
 * Two consequences, both deliberate:
 *
 * - the digest of a 46 MB world is no longer a 1.4 s hash of 46 MB, it is a
 *   hash of the 4 MB hot state plus the entries appended since the last save;
 * - the digest is the same value whether it is computed by the save that wrote
 *   the state or by the boot that read it back, because both hash the same
 *   bytes in the same order (see `digest.test.ts`).
 *
 * `stateDigest` is the pure form, for a caller holding the whole state in hand
 * (a test, an export): it splits the state the same way the save does.
 */
export function journalDigest(prev: string, entries: ReadonlyArray<unknown>): string {
  return foldJournal(prev, entries.map((entry) => JSON.stringify(entry)));
}

/**
 * The same fold over the rows as they are written — one JSON string per entry —
 * which is what a boot folds in pages straight from the table, without ever
 * parsing it. The serializer is the only difference: the JSON of a parsed entry
 * is the row.
 */
export function journalDigestOf(prev: string, entries: ReadonlyArray<string>): string {
  return foldJournal(prev, entries);
}

/**
 * A fold, not a hash of a concatenation: `h := sha256(h | entry | '\n')`.
 *
 * The journal is written a few entries at a time, so the digest of the entries
 * already on disk has to be a value a later save can *continue from*. A single
 * hash of all the bytes cannot be continued — the bytes are not kept in memory
 * — while a fold can: folding the tail onto the value the head folded to is
 * the same fold, and the journal hash of a world does not depend on how many
 * saves it took to write it. One small hash per entry (~1 µs measured) is the
 * price of that property.
 */
function foldJournal(prev: string, entries: ReadonlyArray<string>): string {
  let hash = prev;
  for (const entry of entries) {
    const step = createHash('sha256');
    step.update(hash);
    step.update(entry);
    step.update('\n');
    hash = step.digest('hex');
  }
  return hash;
}

/** The state a save writes every time: the state without its append-only journal. */
export function hotState(sim: SimState): SimState {
  return { ...sim, journal: [] };
}

/**
 * How many entries the world's journal has: the rows already written plus the
 * ones this runtime produced since it was opened.
 *
 * The window in memory is not the journal — a boot holds only its tail — so a
 * counter that means "the journal's length" (the will panel, a metric) reads
 * this and never `rt.sim.journal.length`, which after a boot is 128 of 12 967.
 */
export function journalTotal(rt: WorldRuntime): number {
  const written = rt.journalSaved ?? 0;
  return written + Math.max(0, rt.sim.journal.length - (rt.journalLoaded ?? 0));
}

/**
 * The journal bookkeeping of a world that is new.
 *
 * A reset deletes `decision_journal` for the world, so the stream the runtime is
 * holding restarts at its first entry with no history behind it. A runtime that
 * kept the old `journalSaved` would number the new journal from the dead world's
 * count, and one that kept the old `journalHash` would hash the new world
 * together with the record of the old one — a digest that changed the moment the
 * process reopened. The counters are the table's, so they are reset with it.
 */
export function resetJournal(rt: WorldRuntime): void {
  rt.sim.journal = [];
  rt.journalSaved = 0;
  rt.journalLoaded = 0;
  rt.journalHash = '';
}

/**
 * The journal hash of the *live* state: the table's hash continued by the
 * entries the runtime produced and has not written yet.
 *
 * A save writes that hash (`applySavedWorld`); an export that hashes the state
 * in hand needs the same value, and a boot's `journalHash` alone covers only
 * what was on disk when the runtime was opened.
 */
export function liveJournalHash(rt: WorldRuntime): string {
  const start = rt.journalLoaded ?? 0;
  const fresh = start < rt.sim.journal.length ? rt.sim.journal.slice(start) : [];
  return fresh.length ? journalDigest(rt.journalHash || '', fresh) : rt.journalHash || '';
}

export function digestOf(row: WorldRow, hotJson: string, journalHash: string, eventCount: number): string {
  const hash = createHash('sha256');
  hash.update(`${row.seed}|${row.tick.toFixed(3)}|${row.speed}|${row.paused}|`);
  hash.update(hotJson);
  hash.update(`|${journalHash}|${eventCount}`);
  return hash.digest('hex').slice(0, 16);
}

/**
 * The digest of a whole state, journal included: the pure form of `digestOf`.
 *
 * A string is read as a *hot* state — the form the row holds — and carries no
 * journal: a caller that has the entries in hand passes the object.
 *
 * A runtime holds only the *tail* of the journal (`WORLD.JOURNAL_TAIL_ENTRIES`):
 * the digest of that runtime is the one it carries (`journalHash`, folded from
 * the whole table at boot and continued by every save), and a caller holding the
 * runtime passes `liveJournalHash(rt)` for the live state or `rt.journalHash`
 * for what was written. The four-argument form stays exact for whoever holds the
 * whole journal in hand (a test, an export); folding the tail alone would hash a
 * different world.
 */
export function stateDigest(row: WorldRow, sim: SimState | string, eventCount: number, journalHash?: string): string {
  if (typeof sim === 'string') return digestOf(row, sim, journalHash ?? journalDigest('', []), eventCount);
  const journal = Array.isArray(sim.journal) ? sim.journal : [];
  return digestOf(row, JSON.stringify(hotState(sim)), journalHash ?? journalDigest('', journal), eventCount);
}

function round(v: number, digits: number): number {
  const m = 10 ** digits;
  return Math.round(v * m) / m;
}

/** The band of a world that has lived nothing yet: a fresh group at the spawn. */
export function freshBodies(seed: number, spawn: SpawnPoint, tick: number): Body[] {
  return spawnBand(seed, spawn, tick, new BodyWorld(seed));
}

/** Test helper: run the physical chronicle forward from a tick without a DB. */
export function simulateDays(seed: number, startTick: number, days: number): SimEvent[] {
  const spawn = spawnFor(seed);
  const sim = freshSimState(seed, spawn, startTick);
  const events: SimEvent[] = [];
  const end = startTick + days * WORLD.MINUTES_PER_DAY;
  for (let tick = startTick; tick < end; tick += 4) {
    const e = detectEvent(seed, spawn, sim, tick);
    if (e) events.push(e);
  }
  return events;
}

/**
 * The interval a save is given, from how fast the process is actually writing.
 *
 * The controller is one line of arithmetic and one rule: **the card is the
 * constraint, not the size of the world.** `rateBytesPerMs` is measured over a
 * trailing window of the bytes the process has handed to the block device
 * (`/proc/self/io`), so it counts the snapshot, the journal entries, the
 * chronicle's rows and the WAL's own copies — everything that wears the card.
 * Against `budgetBytesPerDay` it gives a ratio, and the interval follows it by at
 * most a doubling or a halving per save: a world writes faster than the budget,
 * so it is written less often; it writes slower, so it is written more often;
 * never faster than the floor, never later than the ceiling.
 *
 * A ratio rather than a solved interval on purpose. A save's own cost is one of
 * the terms the rate is made of (twice the interval, half the state writes), so
 * the loop is a negative feedback that settles; and a single expensive event — the
 * migration of a pre-split snapshot, a checkpoint after a long stall — can only
 * move the interval one step, instead of pinning it at the ceiling for hours the
 * way an average of the per-save cost did (measured: one 134 MB migration save
 * made a per-save average read 19 GB/day for the rest of the process's life).
 */
export function nextSaveIntervalMs(
  previous: number,
  rateBytesPerMs: number,
  budgetBytesPerDay: number,
  floorMs: number,
  ceilMs: number,
): number {
  const floor = Math.max(0, floorMs);
  const ceil = Math.max(floor, ceilMs);
  const prev = Math.min(ceil, Math.max(floor, previous || floor));
  const target = budgetBytesPerDay / 86_400_000;
  if (!(rateBytesPerMs > 0) || !(target > 0)) return prev;
  const ratio = Math.min(2, Math.max(0.5, rateBytesPerMs / target));
  return Math.min(ceil, Math.max(floor, Math.round(prev * ratio)));
}

/** Persist runtime state with the world row so a restart continues the same history. */
export function prepareSave(rt: WorldRuntime): WorldRow {
  return { ...rt.row, sim_state: JSON.stringify(rt.sim) };
}

/**
 * Write the world, and keep the digest of what was written.
 *
 * This is the one door a save goes through in the server, so the digest a screen
 * reads is always the digest of the last state on disk (see `WorldRuntime.digest`).
 * The JSON is built once here — the save needs it — and the digest is one pass
 * over that string instead of a walk of the object.
 */
export function applySavedWorld(store: Store, rt: WorldRuntime): void {
  const total = rt.sim.journal.length;
  /**
   * The entries the world produced since the runtime was opened. The tail the
   * boot read is already rows of the table, so the save writes
   * `journal.slice(journalLoaded)` and starts them at the table's own count
   * (`journalSaved`): no row is appended twice, and a tail of 128 on a table of
   * 12 967 does not renumber the world from 128.
   *
   * Once the array grows past twice the tail, it is cut back to the last tail —
   * the entries dropped are rows already, and `journalHash` has already folded
   * them. What a runtime keeps in memory is thus bounded by
   * `WORLD.JOURNAL_TAIL_ENTRIES`, and the table keeps every entry.
   */
  const start = rt.journalLoaded ?? 0;
  const fresh = start < total ? rt.sim.journal.slice(start) : [];
  /**
   * The snapshot is the hot state: the journal is *not* in it. As a member of
   * this JSON it was 42 MB of 46.6 MB rewritten on every save — measured at 556
   * MB/min of SD-card writes on the deployed world, session 93 — while being the
   * one part of the state that never changes once an entry is written. It has its
   * own table now, and a save appends only the entries it does not have.
   */
  const saved = { ...rt.row, sim_state: JSON.stringify(hotState(rt.sim)) };
  store.saveWorld(saved);
  if (fresh.length) {
    store.appendJournal(saved.id, (rt.journalSaved ?? 0), fresh, Date.now());
    rt.journalHash = journalDigest(rt.journalHash || '', fresh);
    rt.journalSaved = (rt.journalSaved ?? 0) + fresh.length;
  }
  if (total > WORLD.JOURNAL_TAIL_ENTRIES * 2) {
    const keep = Math.min(WORLD.JOURNAL_TAIL_ENTRIES, total);
    rt.sim.journal.splice(0, total - keep);
    rt.journalLoaded = keep;
  } else {
    rt.journalLoaded = total;
  }
  rt.digest = digestOf(saved, saved.sim_state, rt.journalHash || '', store.countEvents(saved.id));
}
