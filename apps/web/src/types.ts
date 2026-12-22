import type { ConceptView, MaterialId } from '@ais/world';
import type { BodySheetView, BodyView, FrameInfo } from './render/world';

export type { BodySheetView, BodyView, ConceptView };

/**
 * A conversation in force between two inhabitants, as the wire carries it.
 *
 * It is the same record the server keeps in the state (`Talk`): two bodies, where
 * they stand, the minute the hold began and ends, and the lines if the words have
 * arrived. The screen reads it twice — when the words come they are drawn over
 * the heads, and while the hold lasts the map knows who is speaking with whom
 * from `talkWith` on each body, which is what the badges show.
 */
export interface TalkView {
  id: string;
  a: string;
  b: string;
  x: number;
  y: number;
  startedAt: number;
  until: number;
  topic: string;
  lines: Array<{ who: 'a' | 'b'; text: string }>;
  via: 'pending' | 'network' | 'fallback';
}

export interface SpawnPublic {
  x: number;
  y: number;
  biome: string;
  temperature: number;
  height: number;
  waterKind: string | null;
  waterDistance: number;
  mountainDistance: number;
  score: number;
}

export interface PublicWorld {
  id: string;
  name: string;
  seed: number;
  tick: number;
  speed: number;
  paused: boolean;
  spawn: SpawnPublic;
  /**
   * The band's clock, which is the world's one clock.
   *
   * `atMinutes` is the simulated minute the population has lived to, `lagMinutes`
   * how far the calendar is ahead of it and `skippedMinutes` how much of its own
   * life a fast-forward handed it without it living: all three are 0 since
   * session 83, because the calendar waits for the people who live it (see
   * `WORLD.SPEED_PRESETS`). The fields stay published so that a snapshot written
   * before that correction, or a host whose tick interval is longer than the
   * band can pay for, says so instead of hiding it. Null on a payload from a
   * server that predates it.
   */
  band?: { atMinutes: number; lagMinutes: number; skippedMinutes: number } | null;
}

export interface SessionUser {
  id: string;
  email: string;
  displayName: string;
  role: 'admin' | 'user';
  /** The master admin owns the game's own configuration (the model gateway). */
  master: boolean;
}

/** One model as the gateway panel sees it: never a key, only where one comes from. */
export interface LlmModelRow {
  id: string;
  baseUrl: string | null;
  /** True when the model (or its endpoint) carries a key of its own. */
  hasKey: boolean;
  /**
   * The secret a request to this model carries: its own endpoint's key, the
   * gateway's (only on the gateway), or nothing at all. The panel writes this,
   * it does not guess it.
   */
  keySource: 'own' | 'gateway' | 'none';
  keyMasked: string;
}

export interface LlmConfigView {
  baseUrl: string;
  apiKeySet: boolean;
  apiKeyMasked: string;
  timeoutMs: number;
  budgetPerMinute: number;
  maxTokens: number;
  jsonMode: boolean;
  chain: string[][];
  fastChain: string[][];
  visionChain: string[][];
  chainSpec: string;
  fastChainSpec: string;
  visionChainSpec: string;
  headers: Record<string, string>;
  models: LlmModelRow[];
}

export interface LlmMetricsView {
  enabled: boolean;
  chain: string[][];
  fastChain: string[][];
  visionChain: string[][];
  /** Provider surfaces the chains ask the gateway catalogue to expand. */
  surfaces: string[];
  calls: number;
  ok: number;
  failed: number;
  cacheHits: number;
  budgetWindow: number;
  breaker: 'closed' | 'open' | 'half';
  breakerUntil: number;
  lastModel: string | null;
  lastError: string | null;
  /**
   * Per-model health. `strikes` is how many sentences this model has earned: a
   * success ends the sentence without erasing the record, so a model that keeps
   * coming back to fail is benched for longer each time.
   */
  models: Record<string, {
    failures: number;
    successes: number;
    blacklistedUntil: number;
    ttlMs: number;
    reason: string;
    strikes?: number;
    lastFailureAt?: number;
  }>;
  catalogue: { models: number; chat: number; vision: number; fetchedAt: number | null; error: string | null };
  /** Surfaces resting because the provider refused everybody (credit or key). */
  refusedSurfaces: { surface: string; until: number; reason: string }[];
  /**
   * Ids the chain has learnt cannot serve a chat completion at all (a speech
   * model, a classifier, an id the gateway does not serve). Not a blacklist: a
   * capability this endpoint does not have, restated on every refusal.
   */
  unfit?: { id: string; until: number; reason: string }[];
  defaults: { chain: string; fastChain: string; visionChain: string };
}

export interface LlmLogEntry {
  at: number;
  kind: 'ask' | 'probe';
  chain: 'primary' | 'fast' | 'vision' | 'probe';
  model: string | null;
  /** The chain this request generated, in the order it was tried. */
  tried: string[];
  ok: boolean;
  latencyMs: number;
  status: number | null;
  via: 'network' | 'cache' | 'none';
  reason: string | null;
}

/** The gateway's own answer about what it serves, and what each id can do. */
export interface LlmCatalogue {
  models: string[];
  /** Chat-capable ids: a surface expands to these in the text chains. */
  chat: string[];
  /** Ids the gateway declares vision-capable: a surface expands to these in the vision chain. */
  vision: string[];
  error: string | null;
  fetchedAt: number | null;
  source: string;
  /** A read smaller than the previous one: the gateway may still be loading. */
  warming?: boolean;
}

export interface LlmProbeResult {
  model: string;
  ok: boolean;
  latencyMs: number;
  answer: string | null;
  error: string | null;
  status: number | null;
}

export interface LlmPayload {
  config: LlmConfigView;
  /**
   * What the gateway is asked to do with its cache, published to the panel.
   *
   * `generation` is everything that speaks — a chat line, a talk between two
   * people, a deliberation — and it never reads or writes the cache; `catalogue`
   * is the model list, whose answer really is a function of the words.
   */
  cachePolicy: { generation: string; catalogue: string };
  metrics: LlmMetricsView;
  scope: { worlds: number; shared: boolean };
}

export interface Session {
  user: SessionUser;
  world: PublicWorld;
  mustChangePassword: boolean;
  totpEnabled: boolean;
  /** The owner of this world may rename it and reset it, and nothing more. */
  canAdmin: boolean;
}

export interface ChronicleEvent {
  id: number;
  tick: number;
  kind: string;
  severity: number;
  data: Record<string, unknown>;
}

/**
 * A decision taken together (S4), as the chronicle recorded it: what the group
 * had in common, what it decided, who decided, and whether a mind or the
 * group's own bodies agreed on it. It is history, not a task.
 */
export interface CollectiveView {
  tick: number;
  severity?: number;
  need?: string;
  depth?: number;
  action?: string;
  x?: number | null;
  y?: number | null;
  size?: number;
  members?: string[];
  diverged?: number;
  via?: 'model' | 'outcome';
  because?: string;
}

/** A perturbation of the air the world is under, as the state reports it. */
export type ClimateFieldView = 'temperature' | 'humidity' | 'precipitation' | 'wind';

export interface ForcingView {
  id: string;
  field: ClimateFieldView;
  /** The perturbation in the field's own unit: K, share, mm/h, m/s. */
  delta: number;
  x: number;
  y: number;
  /** Tiles it reaches; `null` is the whole planet. */
  radiusTiles: number | null;
  from: number;
  until: number;
  /** The account that placed it, for the one who may take it back. */
  by: string;
}

/**
 * Ground the world has moved, as the state reports it: a bowl that went down and
 * the same matter laid down downhill. The map derives its tiles from these, so a
 * moved hill is drawn where the water finds it.
 */
export interface ShiftView {
  id: string;
  x: number;
  y: number;
  radiusTiles: number;
  dropM: number;
  spreadTiles: number;
  tick: number;
  /** The account that moved it, for the one who may take it back. */
  by: string;
  /**
   * The earth the act took and laid (`material.ts`). Absent on a record made
   * before the world knew what its ground was made of; such a record is read as
   * the earth of its own place, by the same rule the server reads it with.
   */
  material?: MaterialId;
  /** The ground the hand painted, when it painted one: flat `[x, y, …]` tiles. */
  cells?: number[];
  /** Which way the painted ground moved. Absent means the circle tool's `dig`. */
  mode?: 'dig' | 'raise' | 'level' | 'fill' | 'smooth' | 'pour' | 'drain';
  /** The plane a levelling or a filling worked to, metres, read at the act. */
  planeM?: number;
  /** How hard a rake took the relief away, 0..1. */
  strength?: number;
  /** The bias a rake took out of its own rake, metres, so it creates nothing. */
  biasM?: number;
  /** The matter the act moved, m³, measured at the act. */
  volumeM3?: number;
  /**
   * The water the act carried, when it carried water: a `pour` set a body down,
   * a `drain` took one away, and the ground under it is the ground it was.
   */
  pool?: {
    verb: 'pour' | 'drain';
    surfaceM: number;
    heldM3: number;
    spilledM3: number;
    removedM3: number;
    tookFromM?: number;
    rimM: number;
    bedM: number;
  };
}

/**
 * A front the world has burning, as the state reports it: a place, the wind at
 * ignition, the ground the head has crossed and the minute it went out. The map
 * derives its scar from these, so the burnt ground on the screen is the ground
 * the bodies forage on.
 */
/** One tile the band has taken from: the record of a meal, not of the seed. */
export interface PickMarkView {
  x: number;
  y: number;
  /** The simulated minute of the last take. */
  at: number;
  /** What is missing from the tile, 0..1 of what the biome can hold there. */
  picked: number;
}

/**
 * One herd the band has taken from: the record of a meal, like a `PickMark`.
 *
 * The animals themselves are not sent: they are a pure function of the seed,
 * the territory cell and the minute, so the browser derives the herd and the
 * state carries only what the band changed about it.
 */
export interface FaunaMarkView {
  cx: number;
  cy: number;
  /** The simulated minute of the last take. */
  at: number;
  /** What is missing from the herd, 0..1 of what the cell founds. */
  taken: number;
  /** What the take put in the body's hands, kcal. */
  kcal?: number;
}

/**
 * A mass of matter the band has raised, as the world holds it.
 *
 * The record says what stands there: the mass it holds and the bulk of the earth
 * that gave it (which fix the base it stands on), the height those give it, and
 * the ground its rule claimed (which is a claim, not its base). The heap is drawn
 * on the map from exactly these quantities (`render/structureart.ts`) — its own
 * base is the footprint, its metres are its height, the substance that gave most
 * of its mass is its colour — so the screen reads the same numbers the simulation
 * reads, never a word of its own. There is no `type` here because the
 * engine has no word for one: `kindId` is the id of the concept the world
 * invented, and a screen that named the heap would be naming something the world
 * has not named.
 */
export interface StructureView {
  id: string;
  kindId: string;
  ruleId: string;
  builderId: string;
  /** Centre of the footprint, in tiles. */
  x: number;
  y: number;
  /**
   * The ground the idea claimed, in tiles. The heap stands on its **own base**
   * inside it: the base is derived from `matterKg` and `densityKgM3`
   * (`heapBaseM`), never from this claim (session 143).
   */
  spanTiles: number;
  heightM: number;
  matterKg: number;
  /**
   * The bulk density the heap was raised from (kg/m³), weighted by each tile's
   * gift. The map derives the heap's own base from it and from its mass, so the
   * mound drawn on the screen is the mound the simulation shelters behind. Absent
   * on a payload from before the field existed reads at the substance's own bulk.
   */
  densityKgM3?: number;
  /**
   * What the heap is made of: the substance that gave most of its mass. The map
   * reads it for the heap's palette, so the sprite on the screen is the colour of
   * the earth that was lifted. Absent on a payload from before the field existed
   * reads as plain earth.
   */
  material?: string;
  /** The simulated minute it was finished. */
  since: number;
}

/**
 * A request a hand has left on the ground: matter asked for at a place, out of
 * an idea the band already holds.
 *
 * The record is the whole of the hand's power to build, and it is deliberately
 * less than a command. `signature` is the *idea* (the shape of a record the world
 * produced), so any holder's copy can answer it; `takenBy` is the body that picked
 * the work up of its own will, and `structureId` is the heap that answered it.
 * The map draws the ask where it stands, and whether anything is raised is the
 * band's business, never the screen's.
 */
export interface OrderView {
  id: string;
  /** The shape of the idea asked for: copies of it answer the ask. */
  signature: string;
  /** The record the hand pointed at, and the idea's id as the Codex showed it. */
  ruleId: string;
  conceptId: string;
  /** The account that asked. Never a body: the hand is not in the world. */
  authorId: string;
  /** The simulated minute it was written, and the minute it stops standing. */
  since: number;
  until: number;
  x: number;
  y: number;
  takenBy: string | null;
  takenAt: number | null;
  structureId: string | null;
}

export interface FireView {
  id: string;
  x: number;
  y: number;
  tick: number;
  /** Unit heading the flames run to, and the wind that set it. */
  dx: number;
  dy: number;
  windSpeed: number;
  /**
   * The radius each sector of the front has reached, in tiles, clockwise from
   * the heading. The scar is the polygon they trace, and it is derived here —
   * the browser never guesses a shape the simulation did not compute.
   */
  radii: number[];
  /** The minute it went out; null while it is still running. */
  until: number | null;
  /**
   * Bit `i` set means the flames of sector `i` are out: that head met water,
   * rock, bare ground or damp air and those flames are gone. The browser does
   * not draw the ring from this — it asks `fireHeatAt`, which already refuses a
   * spent sector — but the record of the front is the simulation's, so the
   * field is part of the contract it reads.
   */
  spent?: number;
  /** The account that lit it, for the one who may take it back. */
  by: string;
}

export interface WorldState {
  world: PublicWorld;
  bodies: BodyView[];
  /** Everything the world has worked out, folded out of the bodies that hold it. */
  codex: ConceptView[];
  /** The last decisions taken together, a page of the chronicle. */
  collectives?: CollectiveView[];
  /** The perturbations in force: the sky the browser draws is this sky. */
  forcings?: ForcingView[];
  /** The ground this world has moved: the browser's field is the server's. */
  ground?: ShiftView[];
  /** The fronts this world has: the scar the map tints is the scar that is real. */
  fires?: FireView[];
  /** The ground the band has eaten: what the map thins, and how far it has grown back. */
  foraged?: PickMarkView[];
  /** The herds the band has taken from: the animals on the map derive from these. */
  herds?: FaunaMarkView[];
  /**
   * The masses of matter the band has raised. This is state, not decoration: a
   * heap was taken from the tiles around it and piled where a body put it, and
   * the shelter it gives is what the body layer reads on the tick. `kindId` is
   * the id of the concept the world invented — the browser never carries a word
   * of its own for what a heap is.
   */
  structures?: StructureView[];
  /**
   * The requests a hand has left on the ground (session 149), and the world's
   * answer so far: written, taken by a body, or answered by a heap. State in the
   * full sense — the map draws the ask where it stands — and a world nobody has
   * touched carries none.
   */
  orders?: OrderView[];
  /**
   * The place the band holds, and the places it has left (S6). A place is the
   * ground a group keeps its life on: it is held from a minute to a minute, and
   * when it is left it becomes history the Codex can show.
   */
  place?: CampView | null;
  places?: CampView[];
  /** The distant cohorts open now and how many have closed (S7, issue #13). */
  cohorts?: CohortView[];
  cohortsClosed?: number;
  events: number;
  /**
   * The digest of the state **as the world last wrote it** — the row at boot,
   * then the last save. It is not rebuilt from the live state to answer a state
   * request: the state of a deep world is tens of megabytes, and hashing it on
   * every poll is what killed the deployed container (session 93). The live
   * digest is what the snapshot export carries.
   */
  digest: string;
  /** The one policy the band shares: how far it has learned and what it read. */
  policy?: {
    steps: number;
    hash: string;
    advantage: number;
    samples: number;
    trainedAt: number;
    acts: number;
    demonstrated: number;
    notYet: number;
    coverage: number;
    batch: {
      by: string;
      tick: number;
      picks: number;
      because: string;
      readAt: number | null;
    } | null;
    journal: number;
  } | null;
}

/**
 * One place, as the world holds it: the ground, when it was taken, when it was
 * left, and the world's own calendar for both (`sinceYear`/`sinceDay` are the
 * world's, not a day count the browser invented).
 */
export interface CampView {
  id: string;
  x: number;
  y: number;
  since: number;
  until: number | null;
  strainedSince: number | null;
  thinSince: number | null;
  calmSince: number | null;
  sentAt: number | null;
  /** The world's own calendar at the minute the ground was taken. */
  sinceYear: number;
  sinceDay: number;
  /** The world's calendar at the minute it was left, or null while held. */
  untilYear: number | null;
  untilDay: number | null;
  /** What the ground around the place reads as, measured when it was taken. */
  settlement?: SettlementView | null;
  /** The word the people have given the place, when they have given it one. */
  name?: PlaceNameView | null;
}

/** The physical readings of the ground around a place, measured not preferred. */
export interface SiteReadingView {
  fed: number;
  workable: number;
  fuel: number;
  shelter: number;
  picked: number;
  water: boolean;
  ford: number;
  windDir: number;
  windSpeed: number;
  samples: number;
}

/** One tile a settlement occupies, at the elevation level the state gives it. */
export interface FootTileView {
  x: number;
  y: number;
  level: number;
}

/**
 * A place that has become a settlement: the record the world made when the
 * ground was taken — who, where, when, why, the site it read and the footprint
 * it occupies. No type, no cost, no name is written here; the name is a word
 * the people made (`PlaceNameView`), never a label supplied by the engine.
 */
export interface SettlementView {
  id: string;
  campId: string;
  x: number;
  y: number;
  since: number;
  until: number | null;
  by: string | null;
  because: string;
  fromId: string | null;
  site: SiteReadingView;
  footprint: FootTileView[];
}

/** A word the world says for a place: how many minds hold it and from where. */
export interface PlaceNameView {
  signature: string;
  word: string;
  kind: string;
  holders: number;
  since: number;
  by: string;
  via: string;
}

export type { FrameInfo };

/** One line of a conversation: what was said to a body, and what it answered. */
export interface ExchangeView {
  tick: number;
  said: string;
  answer: string;
  /** `network` when a model answered, `fallback` when the body layer did. */
  via: 'network' | 'fallback' | string;
  model: string | null;
}

/**
 * One thing a body remembers, as its own store holds it: the minute of the
 * world, what kind of thing it was, who it was about, and the sentence in the
 * body's own terms. It is not a chronicle entry — the world's history is told
 * once, this is one body's share of it.
 */
export interface MemoryHit {
  id: string;
  at: number;
  kind: string;
  about: string | null;
  place: { x: number; y: number } | null;
  /**
   * The facts the memory is about, as short strings in the engine's vocabulary
   * (`{ name, cause, sex }`, `{ name, said }`). Absent on a row written before
   * they existed, whose `text` is then the only reading of it.
   */
  facts?: Record<string, string> | null;
  text: string;
  salience: number;
  provenance: string;
}

export interface SpeakView {
  bodyId: string;
  said: string;
  answer: string;
  via: 'network' | 'fallback';
  model: string | null;
  tick: number;
  reason: string | null;
}

export interface GiftView {
  bodyId: string;
  kind: 'food' | 'water';
  absorbed: number;
  unit: 'kcal' | 'l';
  tick: number;
  energy: number;
  water: number;
}

export interface PlayerView {
  budget: { left: number; perMinute: number };
  limits: {
    speakMaxChars: number;
    speakCooldownMinutes: number;
    giftKcal: number;
    giftWaterL: number;
    giftCooldownMinutes: number;
    giftBudgetKcalPerDay: number;
    forceTempMaxK: number;
    forceHumidityMax: number;
    forcePrecipMaxMmH: number;
    forceWindMaxMps: number;
    forceRadiusMinTiles: number;
    forceRadiusMaxTiles: number;
    forceRadiusTiles: number;
    forceMinutesMin: number;
    forceMinutesMax: number;
    forceMinutes: number;
    forceActiveMax: number;
    forceOverlapTiles: number;
    shiftRadiusMinTiles: number;
    shiftRadiusMaxTiles: number;
    shiftRadiusTiles: number;
    shiftDepthMinM: number;
    shiftDepthMaxM: number;
    shiftDepthM: number;
    shiftSpreadMinTiles: number;
    shiftSpreadMaxTiles: number;
    shiftSpreadTiles: number;
    shiftCooldownMinutes: number;
    shiftBudgetM3PerDay: number;
    /** What the world has already moved today: the budget is a rate, not a wall. */
    shiftSpentTodayM3: number;
    brushRadiusMinTiles: number;
    brushRadiusMaxTiles: number;
    brushRadiusTiles: number;
    brushStrokeMaxTiles: number;
    brushReachTiles: number;
    brushMaxTiles: number;
    /** The two brushes, and the sizes the tool offers itself. */
    brushShapes: Array<'disc' | 'square'>;
    groundPresets: Array<{
      id: string;
      mode: 'dig' | 'raise' | 'level' | 'fill' | 'smooth' | 'pour' | 'drain';
      radiusTiles: number;
      depthM: number;
      spreadTiles: number;
    }>;
    /** The water the same hand may carry: the volumes it offers itself. */
    waterPresets: Array<{ id: string; verb: 'pour' | 'drain'; volumeM3: number }>;
    waterVolumeMinM3: number;
    waterVolumeMaxM3: number;
    waterVolumeM3: number;
    fireCooldownMinutes: number;
    fireOverlapTiles: number;
    fireActiveMax: number;
    fireMaxPerDay: number;
  };
}

/** What lighting a fire produced: the record and the air it will burn in. */
export interface FireLitView {
  fire: FireView;
  fuel: number;
  windSpeed: number;
  humidity: number;
  category: string;
}

/** What the air will be at full strength, so the act is seen before it is made. */
export interface AirSummary {
  temperature: number;
  cloud: number;
  precipitation: number;
  category: string;
}

export interface ForceView {
  forcing: ForcingView;
  before: AirSummary;
  after: AirSummary;
}

/** What moving the ground did: the heights, the levels and the moved volume. */
/** What the water did to the ground an act moved (`basinOf` on the server). */
export interface BasinView {
  sampled: number;
  areaM2: number;
  wetShare: number;
  floodedShare: number;
  drainedShare: number;
  maxDepthM: number;
  surfaceM: number | null;
  kind: 'sea' | 'lake' | 'river' | null;
  volumeM3: number;
}

export interface GroundView {
  shift: ShiftView;
  before: { height: number; level: number };
  after: { height: number; level: number };
  deposit: { x: number; y: number; height: number };
  volumeM3: number;
  /**
   * The earth the act took and laid: what the hand dug out of the ground and
   * what now lies where it fell. `null` for a water act, which moves no ground.
   */
  earth: MaterialId | null;
  /** The other half of the outcome: what the water did. */
  water: BasinView;
  waterAtCentre: {
    before: { kind: 'sea' | 'lake' | 'river' | null; depth: number };
    after: { kind: 'sea' | 'lake' | 'river' | null; depth: number };
  };
}

/** One era's label: only counts of what the world's own record holds (S7, issue #13). */
export interface EraLabelView {
  generation: number;
  births: number;
  deaths: number;
  ideas: number;
  ideasLost: number;
  ideasRediscovered: number;
  placesFounded: number;
  peoplesFounded: number;
}

/** One era of the world's own history, as `/api/world/eras` serves it. */
export interface EraRecordView {
  index: number;
  since: number;
  until: number | null;
  minutes: number;
  open: boolean;
  label: EraLabelView;
}

/**
 * The world's own eras as `/api/world/eras` exports them: a generation opens an
 * era and its label is composed of the world's own counts, never a calendar.
 */
export interface EraHistoryView {
  format: string;
  provenance: {
    world: string;
    seed: number;
    source: string;
    kinds: string[];
    tick: number;
    firstTick: number | null;
    lastTick: number | null;
    minutes: number;
  };
  eras: EraRecordView[];
  totals: Omit<EraLabelView, 'generation'>;
  deepestGeneration: number;
}

/** One word a people says for one signature (S7, issue #13). */
export interface PeopleWordView {
  signature: string;
  word: string;
  kind: string;
  holders: number;
}

export interface PeoplePracticeView {
  need: string;
  action: string;
  holders: number;
}

export interface PeoplePlaceView {
  id: string;
  x: number;
  y: number;
  since: number;
  word: string;
}

export interface PeopleMakingView {
  kindId: string;
  count: number;
}

/** What one open group of living people holds, as `/api/world/peoples` reads it. */
export interface PeopleProfileView {
  id: string;
  since: number;
  called: string;
  holders: number;
  words: PeopleWordView[];
  distinctWords: number;
  ideas: string[];
  practices: PeoplePracticeView[];
  places: PeoplePlaceView[];
  making: PeopleMakingView[];
}

/** How two groups of people compare, field by field. */
export interface PeoplePairView {
  a: string;
  b: string;
  wordsA: number;
  wordsB: number;
  sharedSignatures: number;
  namedAlike: number;
  namedDifferently: number;
  wordsOnlyA: number;
  wordsOnlyB: number;
  lexiconDiffers: boolean;
  ideasShared: number;
  ideasOnlyA: number;
  ideasOnlyB: number;
  practicesShared: number;
  practicesOnlyA: number;
  practicesOnlyB: number;
  makingOnlyA: number;
  makingOnlyB: number;
  doingDiffers: boolean;
  differs: boolean;
}

/**
 * The groups of living people and what they hold as `/api/world/peoples`
 * exports them: read off the state, never authored, with a pair-by-pair
 * comparison so two runs compare field by field.
 */
export interface PeoplesView {
  format: string;
  provenance: { world: string; seed: number; source: string; tick: number };
  openPeoples: number;
  peoples: PeopleProfileView[];
  pairs: PeoplePairView[];
  distinguishable: number;
}

/**
 * One distant cohort (S7, issue #13): the people of a ground farther than
 * `COHORT.WATCH_TILES` from the world's current place, lived at the cohort
 * clock. The record is the place and the clock; the count is read off the
 * living bodies whose own place it is.
 */
export interface CohortView {
  id: string;
  campId: string;
  since: number;
  lastStepTick: number;
  people: number;
  x: number | null;
  y: number | null;
  sinceClock: string;
  clock: string;
}

/** One reading's summary over the recorded climate samples (S7, issue #13). */
export interface ClimateReadingView {
  min: number | null;
  max: number | null;
  mean: number | null;
  samples: number;
}

/**
 * The world's climate history as `/api/world/climate` exports it: the summary
 * of every climate event the chronicle holds, with its provenance, and one page
 * of the record. The same shape for every seed, so two runs compare directly.
 */
export interface ClimateHistoryView {
  format: string;
  provenance: {
    world: string;
    seed: number;
    source: string;
    kinds: string[];
    tick: number;
    firstTick: number | null;
    lastTick: number | null;
    minutes: number;
  };
  counts: Record<string, number>;
  total: number;
  metrics: {
    temperatureC: ClimateReadingView;
    precipitationMmH: ClimateReadingView;
    windMs: ClimateReadingView;
  };
  events: ChronicleEvent[];
  page: { total: number; limit: number; cursor: number | null; hasMore: boolean; filter: string };
}
